const editor = document.querySelector("#stihi-gallery-editor");
const rows = editor.querySelector("tbody");
const template = document.querySelector("#stihi-gallery-row");

function selectPhotos(row) {
  const frame = wp.media({
    title: row ? "Заменить фотографию" : "Добавить фотографии",
    button: { text: "Использовать" },
    library: { type: "image" },
    multiple: !row,
  });
  frame.on("select", () => {
    let work = Math.max(0, ...Array.from(rows.querySelectorAll('[data-field="work"]'), input => Number(input.value)));
    for (const photo of frame.state().get("selection").toJSON()) {
      const target = row || template.content.querySelector("tr").cloneNode(true);
      target.dataset.source = String(photo.id);
      target.querySelector("img").src = photo.sizes?.thumbnail?.url || photo.url;
      const alt = target.querySelector('[data-field="alt"]');
      alt.value = photo.alt || (row && alt.value) || photo.title || "";
      if (!row) {
        const number = target.querySelector('[data-field="work"]');
        if (number) number.value = ++work;
        rows.append(target);
      }
    }
  });
  frame.open();
}

editor.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const row = button.closest("tr");
  switch (button.dataset.action) {
    case "add": selectPhotos(null); break;
    case "replace": selectPhotos(row); break;
    case "up": row.previousElementSibling?.before(row); break;
    case "down": row.nextElementSibling?.after(row); break;
    case "remove": row.remove(); break;
  }
});

editor.addEventListener("submit", () => {
  editor.elements.items.value = JSON.stringify(Array.from(rows.rows, row => ({
    source: row.dataset.source,
    alt: row.querySelector('[data-field="alt"]').value,
    work: Number(row.querySelector('[data-field="work"]')?.value || 1),
  })));
});
