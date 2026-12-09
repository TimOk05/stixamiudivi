// Compare the theme on a test WordPress installation with the original static site.
// CHROME_BIN optionally selects the local Chromium executable.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

const [original, wordpress] = process.argv.slice(2);
assert(original && wordpress, "Pass URLs for the static site and the WordPress installation.");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "stihi-chrome-"));
const chrome = spawn(process.env.CHROME_BIN || "google-chrome", [
  "--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
const endpoint = new Promise((resolve, reject) => {
  chrome.once("error", reject);
  chrome.once("exit", code => reject(new Error("Chromium exited: " + code)));
  createInterface({ input: chrome.stderr }).on("line", line => {
    const url = line.match(/DevTools listening on (ws:\/\/[^/]+)/);
    if (url) resolve(url[1].replace("ws:", "http:"));
  });
});
let ws;
try {
  const targets = await (await fetch(await endpoint + "/json/list")).json();
  ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await once(ws, "open");
  let sequence = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const reply = JSON.parse(event.data);
    if (reply.method === "Runtime.exceptionThrown") {
      console.error(reply.params.exceptionDetails.exception?.description || reply.params.exceptionDetails.text);
    }
    if (!pending.has(reply.id)) return;
    const {resolve, reject} = pending.get(reply.id);
    pending.delete(reply.id);
    if (reply.error) reject(new Error(reply.error.message)); else resolve(reply.result);
  };
  function call(method, params = {}) {
    const id = ++sequence;
    const done = new Promise((resolve, reject) => pending.set(id, {resolve, reject}));
    ws.send(JSON.stringify({ id, method, params }));
    return done;
  }
  async function evaluate(expression) {
    const reply = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || expression);
    return reply.result.value;
  }
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.enable");
  await call("Network.setBlockedURLs", { urls: ["*://docs.google.com/*"] });
  await call("Emulation.setEmulatedMedia", { features: [{name:"prefers-reduced-motion", value:"reduce"}] });
  const snapshot = async (url) => {
    await call("Page.navigate", { url });
    for (let i = 0; i < 200; i++) {
      if (await evaluate("location.href === " + JSON.stringify(url) + " && document.readyState === 'complete' && document.querySelectorAll('.presentation-tile').length === 34")) break;
      if (i === 199) {
        const state = await evaluate("({url:location.href,state:document.readyState,title:document.title,heading:document.querySelector('h1')?.textContent,tiles:document.querySelectorAll('.presentation-tile').length,scripts:[...document.scripts].map(s=>s.src).filter(Boolean)})");
        throw new Error("Page did not finish loading: " + JSON.stringify(state));
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return evaluate(`(async () => {
      await document.querySelector(".hero-portrait img").decode();
      const local = value => value.replace(/^.*?public\\//, "public/");
      const nodes = [...document.querySelectorAll("main,main *,header,header *,body>footer,body>footer *,dialog,dialog *")];
      return nodes.map(el => {
        const attrs = Object.fromEntries([...el.attributes].map(a => [a.name, local(a.value)]).sort());
        const rect = el.getBoundingClientRect();
        return [el.localName, attrs, [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).filter(Boolean), Math.round(rect.width), Math.round(rect.height)];
      });
    })()`);
  };
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    const baseline = await snapshot(original);
    const before = (await call("Page.captureScreenshot")).data;
    const actual = await snapshot(wordpress);
    assert.equal(actual.length, baseline.length);
    for (const [i, node] of actual.entries()) assert.deepEqual(node, baseline[i], "Different element at " + i + " (" + node[0] + ")");
    assert.ok((await call("Page.captureScreenshot")).data === before, "First-screen screenshots differ at width " + width);
    if (width === 1440) {
      const cards = await evaluate(`Array.from(document.querySelectorAll(".works-grid .work-card"), card => {
        const { top, height } = card.getBoundingClientRect();
        return { top, height };
      })`);
      assert.equal(cards.length, 3);
      assert.ok(cards[0].height > 0 && cards.every(card => card.top === cards[0].top && card.height === cards[0].height), "Desktop work photos must line up");
    }
    assert.equal(await evaluate(`(async () => {
      const button = document.querySelector(".bank-details .payment-copy");
      let copied;
      navigator.clipboard.writeText = async value => { copied = value; };
      button.click();
      return copied === button.querySelector("strong").textContent.replace(/\\s/g, "");
    })()`), true, "The bank card button must copy the displayed number");
    assert.equal(await evaluate(`(async () => {
      document.querySelector(".works-gallery-tile").click();
      const img = document.querySelector("#works-dialog-image"); await img.decode();
      const workOpened = document.querySelector("#works-dialog").open;
      document.querySelector(".works-dialog-close").click();
      document.querySelector(".review-tile").click();
      await document.querySelector("#review-dialog-image").decode();
      const reviewOpened = document.querySelector("#review-dialog").open;
      document.querySelector(".review-dialog-close").click();
      document.querySelector(".presentation-tile").click();
      await img.decode();
      const formattingOpened = document.querySelector("#works-dialog").open;
      document.querySelector(".works-dialog-close").click();
      document.querySelector("#callback-trigger").click();
      const phone = document.querySelector("#callback-phone");
      phone.value = "+375291234567"; phone.dispatchEvent(new Event("input"));
      return workOpened && reviewOpened && formattingOpened && document.querySelector("#callback-dialog").open &&
        new URL(document.querySelector("[data-callback-draft]").href).searchParams.get("text").includes(phone.value);
    })()`), true);
    console.log("Matched DOM, layout and first-screen screenshot; passed gallery and callback checks at", width, "x", height);
  }
} finally {
  ws?.close();
  if (chrome.exitCode === null) {
    const ended = once(chrome, "exit");
    chrome.kill();
    await ended;
  }
  try {
    fs.rmSync(profile, {recursive: true, force: true, maxRetries: 5});
  } catch (error) {
    if (error.code !== "ENOTEMPTY") throw error;
    console.warn("Chromium is still closing its temporary profile.");
  }
}
