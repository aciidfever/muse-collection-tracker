/* EDIT PHOTOS (admin only): put pictures in order, remove, add or swap them. Used by merchandise-item.html and magazine.html.
   photos is a list of { id, src, alt }. save gets { list, add, removed }: the pictures in their new order, and which are new or gone.
   extra is more fields for the form, shown under the pictures (the photo credit on edition.html).
   A swapped picture has swapped: true and "was", where it came from before. */
import { cleanMerchImage, isLinkedImage, pictureLoads } from "/merch-image.js?v=2";

window.openPhotoEditor = ({ area, photos, extra = "", close, save }) => {
  let list = [...photos];
  let removed = [];
  let moving = null;

  area.innerHTML = `
    <section class="ed-panel">
      <h2>Edit photos</h2>
      <p>Drag the photos into the order you want. The first one is the cover. Swap changes where a picture comes from, like a link for your own picture on GitHub.</p>
      <form id="ed-photos-form">
        <ul class="ed-photo-grid" id="ed-photo-grid"></ul>
        <div class="ed-photo-from" id="ed-photo-from" hidden>
          <label for="ed-photo-link" id="ed-photo-from-title"></label>
          <input type="text" id="ed-photo-link" placeholder="https://... or images/merch/..." autocomplete="off" spellcheck="false">
          <p class="copy-number-status" id="ed-photo-from-status" role="status"></p>
          <img id="ed-photo-preview" alt="Preview of the new picture" hidden>
          <div class="ed-track-buttons">
            <button type="button" class="ed-count" id="ed-photo-from-cancel">Not now</button>
            <button type="button" class="ed-count ed-track-save" id="ed-photo-from-use">Use this picture</button>
          </div>
        </div>
        ${extra}
        <p class="copy-number-status" id="ed-photos-status" role="status"></p>
        <div class="ed-track-buttons">
          <button type="button" class="ed-count" id="ed-photos-cancel">Cancel</button>
          <button type="button" class="ed-count" id="ed-photos-add">Add picture</button>
          <button type="button" class="ed-count" id="ed-photos-undo" hidden>Undo remove</button>
          <button type="submit" class="ed-count ed-track-save">Save</button>
        </div>
      </form>
    </section>
  `;

  const grid = document.getElementById("ed-photo-grid");
  const status = document.getElementById("ed-photos-status");
  const undo = document.getElementById("ed-photos-undo");
  const saveButton = area.querySelector("[type=submit]");

  const draw = () => {
    grid.innerHTML = list.map((photo, index) => `
      <li class="ed-photo-item" draggable="true" data-id="${photo.id}">
        <img src="${escapeHTML(photo.src)}" alt="${escapeHTML(photo.alt)}">
        ${isLinkedImage(photo.src) ? `<span class="ed-photo-linked">Linked</span>` : ""}
        <div class="ed-photo-tools">
          <button type="button" data-act="left" aria-label="Move photo ${index + 1} earlier" title="Move earlier" ${index ? "" : "disabled"}>←</button>
          <button type="button" data-act="remove" aria-label="Remove photo ${index + 1}" title="Remove">×</button>
          <button type="button" data-act="right" aria-label="Move photo ${index + 1} later" title="Move later" ${index < list.length - 1 ? "" : "disabled"}>→</button>
        </div>
        <button type="button" class="ed-photo-swap" data-swap aria-label="Swap photo ${index + 1}">Swap picture</button>
      </li>
    `).join("");
    undo.hidden = !removed.length;
    status.className = "copy-number-status";
    const count = (number, what) => number ? `${number} ${number === 1 ? "photo" : "photos"} will be ${what}` : "";
    const notes = [count(removed.length, "removed"), count(list.filter(photo => photo.fresh).length, "added"), count(list.filter(photo => photo.swapped).length, "swapped")].filter(Boolean);
    status.textContent = notes.length ? `${notes.join(", ")} when you save.` : "";
  };

  // ADD OR SWAP: paste a link or a file in the project, check that it shows, then use it
  const from = document.getElementById("ed-photo-from");
  const fromInput = document.getElementById("ed-photo-link");
  const fromStatus = document.getElementById("ed-photo-from-status");
  const fromPreview = document.getElementById("ed-photo-preview");
  const fromUse = document.getElementById("ed-photo-from-use");
  let swapping = null;
  let freshCount = 0;
  let checkNumber = 0;

  const fromSay = (text, isError) => {
    fromStatus.className = "copy-number-status" + (isError ? " error" : "");
    fromStatus.textContent = text;
  };
  const openFrom = photo => {
    swapping = photo;
    document.getElementById("ed-photo-from-title").textContent = photo ? `New picture for photo ${list.indexOf(photo) + 1}` : "Picture to add";
    fromInput.value = "";
    fromPreview.hidden = true;
    fromSay("");
    from.hidden = false;
    fromInput.focus();
  };
  const checkFrom = async () => {
    const mine = ++checkNumber;
    const image = cleanMerchImage(fromInput.value);
    fromPreview.hidden = true;
    if (image.error) { fromSay(fromInput.value.trim() ? image.error : "", true); return null; }
    fromSay("Checking the picture...");
    const works = await pictureLoads(image.path);
    if (mine !== checkNumber) return null;
    if (!works) {
      fromSay(image.linked ? "That picture won't show here. The other site may block it, or the link may be a page instead of a picture." : "That file isn't on the site yet. If you just uploaded it, wait a few minutes and try again.", true);
      return null;
    }
    fromPreview.src = image.path;
    fromPreview.hidden = false;
    fromSay(image.linked ? "Linked picture: it stays on the other site." : "This picture is on your site.");
    return image;
  };
  let checkTimer;
  fromInput.addEventListener("input", () => { clearTimeout(checkTimer); checkTimer = setTimeout(checkFrom, 500); });
  const useFrom = async () => {
    clearTimeout(checkTimer);
    fromUse.disabled = true;
    if (!fromInput.value.trim()) fromSay("Paste an image link first.", true);
    const image = await checkFrom();
    fromUse.disabled = false;
    if (!image) return;
    if (swapping) list = list.map(photo => photo === swapping ? { ...photo, src: image.path, was: photo.was ?? photo.src, swapped: !photo.fresh } : photo);
    else list.push({ id: "f" + freshCount++, src: image.path, alt: "New picture", caption: "", fresh: true });
    from.hidden = true;
    draw();
  };
  fromUse.addEventListener("click", useFrom);
  fromInput.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); useFrom(); } });
  document.getElementById("ed-photo-from-cancel").addEventListener("click", () => { checkNumber++; from.hidden = true; });
  document.getElementById("ed-photos-add").addEventListener("click", () => { if (!saveButton.disabled) openFrom(null); });

  grid.addEventListener("click", event => {
    const swapButton = event.target.closest("[data-swap]");
    if (swapButton && !saveButton.disabled) {
      openFrom(list.find(photo => String(photo.id) === swapButton.closest("li").dataset.id));
      return;
    }
    const button = event.target.closest("[data-act]");
    if (!button || saveButton.disabled) return;
    const id = button.closest("li").dataset.id;
    const from = list.findIndex(photo => String(photo.id) === id);
    const act = button.dataset.act;
    const [photo] = list.splice(from, 1);
    document.getElementById("ed-photo-from").hidden = true;

    if (act === "remove") removed.push({ photo, from });
    else list.splice(from + (act === "left" ? -1 : 1), 0, photo);

    draw();
    const item = [...grid.children].find(li => li.dataset.id === id);
    const next = item && [item.querySelector(`[data-act="${act}"]`), item.querySelector('[data-act="remove"]')].find(el => !el.disabled);
    (next || undo).focus();
  });

  undo.addEventListener("click", () => {
    const { photo, from } = removed.pop();
    list.splice(Math.min(from, list.length), 0, photo);
    draw();
  });

  grid.addEventListener("dragstart", event => {
    moving = event.target.closest(".ed-photo-item");
    if (!moving || saveButton.disabled) { event.preventDefault(); moving = null; return; }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", moving.dataset.id);
    setTimeout(() => moving?.classList.add("moving"), 0);
  });
  grid.addEventListener("dragover", event => {
    if (!moving) return;
    event.preventDefault();
    const over = event.target.closest(".ed-photo-item");
    if (!over || over === moving) return;
    const items = [...grid.children];
    const box = over.getBoundingClientRect();
    const past = event.clientX > box.left + box.width / 2;
    const forward = items.indexOf(over) > items.indexOf(moving);
    const sameRow = over.offsetTop === moving.offsetTop;
    if (forward && (past || !sameRow)) over.after(moving);
    else if (!forward && (!past || !sameRow)) over.before(moving);
  });
  grid.addEventListener("drop", event => { if (moving) event.preventDefault(); });
  grid.addEventListener("dragend", () => {
    if (!moving) return;
    moving = null;
    const order = [...grid.children].map(item => item.dataset.id);
    list.sort((a, b) => order.indexOf(String(a.id)) - order.indexOf(String(b.id)));
    draw();
  });

  document.getElementById("ed-photos-cancel").addEventListener("click", close);

  document.getElementById("ed-photos-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    saveButton.disabled = true;
    undo.hidden = true;
    status.className = "copy-number-status";
    status.textContent = "Saving...";

    try {
      await save({ list, add: list.filter(photo => photo.fresh), removed: removed.map(({ photo }) => photo).filter(photo => !photo.fresh) });
    } catch (error) {
      console.error("Photos save error:", error);
      status.className = "copy-number-status error";
      status.textContent = error.message;
      undo.hidden = !removed.length;
      saveButton.disabled = false;
    }
  });

  draw();
};
