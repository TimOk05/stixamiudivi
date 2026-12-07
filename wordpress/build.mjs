// From the repository root: node wordpress/build.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const target = path.join(root, "outputs", "stihamiudivi.zip");
fs.mkdirSync(path.dirname(target), { recursive: true });
const stage = fs.mkdtempSync(path.join(path.dirname(target), "build-"));
const slug = "stihamiudivi";
const theme = path.join(stage, slug);
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sections = {
  hero: "Первый экран", verse: "Авторские стихи", "poetic-menu": "Поэтическое меню",
  works: "Работы", presentation: "Оформление", "art-hearts": "Арт-сердца", stories: "Истории",
  guarantees: "Гарантии", process: "Этапы работы", reviews: "Отзывы",
  price: "Прайс и оплата", order: "Заказ", contacts: "Контакты",
};
const fields = {};
const galleries = {};
const styles = [...html.matchAll(/<link rel="stylesheet" href="public\/([^"?]+)(?:\?[^"]*)?">/g)].map(m => m[1]);
const assets = new Set([...html.matchAll(/="public\/([^"?#]+)(?:\?[^"]*)?"/g)].map(m => m[1]));

function extract(pattern, source = html) {
  const found = source.match(pattern);
  if (!found) throw new Error("Missing expected markup: " + pattern);
  return found[1];
}

function textControl(section, key, label, value, type) {
  fields[key] = { section, label, value, type };
  return "<?php stihi_text( '" + key + "' ); ?>";
}

function makeEditable(markup, section) {
  let count = 0;
  const prices = [...markup.matchAll(/<div class="price-option-body">\s*<h3>([^<]+)<\/h3>/g)].map(m => m[1]);
  // Only match leaf copy. Buttons, contact links, galleries and nested UI keep their original markup.
  return markup.replace(/<(h[123]|p|li)(\s[^>]*|)>((?:[^<>]|<br\s*\/?>|<\/?(?:em|strong)>)+)<\/\1>/g, (tag, name, attrs, value) => {
    const key = section + "_" + ++count;
    if (attrs.includes('"price-option-amount"')) {
      const label = prices.shift();
      if (!label) throw new Error("Unmatched price");
      return tag.replace(/<strong>([^<]+)<\/strong>/, (_, amount) =>
        "<strong>" + textControl(section, key, label + " · цена, BYN", amount, "text") + "</strong>");
    }
    const plain = value.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
    const label = plain.length > 72 ? plain.slice(0, 69) + "…" : plain;
    return "<" + name + attrs + ">" + textControl(section, key, label, value, "textarea") + "</" + name + ">";
  });
}

function galleryTemplate(body, type) {
  const id = type === "works" ? "works-gallery" : "reviews-gallery";
  const pattern = new RegExp('(<div[^>]* id="' + id + '"[^>]*>)([\\s\\S]*?)(</div>)');
  if (!pattern.test(body)) throw new Error("Missing gallery: " + id);
  return body.replace(pattern, (_, open, contents, close) => {
    galleries[type] = [...contents.matchAll(/<button\b([^>]+)>/g)].map(([, attrs]) => {
      const prefix = type === "works" ? "work" : "review";
      const source = extract(new RegExp('data-' + prefix + '-src="public/([^"]+)"'), attrs);
      const alt = extract(new RegExp('data-' + prefix + '-alt="([^"]*)"'), attrs);
      const work = type === "works" ? Number(extract(/data-work="(\d+)"/, attrs)) : 1;
      return { source, alt, work };
    });
    if (!galleries[type].length) throw new Error("Empty gallery: " + id);
    return open + "\n<?php stihi_gallery( '" + type + "' ); ?>\n" + close;
  });
}

try {
  fs.cpSync(path.join(here, "theme"), theme, { recursive: true });
  let body = extract(/<body>([\s\S]+?)<script src="public\/site\.js/);
  body = galleryTemplate(galleryTemplate(body, "works"), "reviews");
  body = body.replace(/<section\b([^>]*)>([\s\S]*?)<\/section>/g, (tag, attrs, inner) => {
    const section = attrs.match(/ id="([^"]+)"/)?.[1] || (attrs.includes('"hero"') ? "hero" : "verse");
    if (!(section in sections)) throw new Error("Unmapped section: " + section);
    return "<section" + attrs + ">" + makeEditable(inner, section) + "</section>";
  });
  body = body.replace(/="public\/([^"]+)"/g, (_, asset) =>
    '="<?php echo esc_url( get_theme_file_uri( \'public/' + asset + '\' ) ); ?>"');
  fs.writeFileSync(path.join(theme, "landing.php"), "<?php defined( 'ABSPATH' ) || exit; ?>\n" + body);
  const content = {
    title: extract(/<title>([^<]+)<\/title>/),
    description: extract(/<meta name="description" content="([^"]+)"/),
    og_title: extract(/<meta property="og:title" content="([^"]+)"/),
    og_description: extract(/<meta property="og:description" content="([^"]+)"/),
    styles, sections, fields, galleries,
  };
  fs.writeFileSync(path.join(theme, "content.json"), JSON.stringify(content, null, 2));
  // The formatter carousel constructs these URLs in site.js.
  for (const file of fs.readdirSync(path.join(root, "public", "formatting"))) assets.add("formatting/" + file);
  for (const asset of assets) {
    const output = path.join(theme, "public", asset);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(path.join(root, "public", asset), output);
  }
  const archive = path.join(stage, slug + ".zip");
  if (process.platform === "win32") {
    execFileSync("tar.exe", ["-a", "-cf", archive, "-C", stage, slug]);
  } else {
    execFileSync("zip", ["-q", "-r", archive, slug], { cwd: stage });
  }
  fs.renameSync(archive, target);
  console.log(target, fs.statSync(target).size, "bytes");
} finally {
  fs.rmSync(stage, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 });
}
