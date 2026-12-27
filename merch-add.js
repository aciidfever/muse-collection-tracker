/* ADD MERCH (admin only): the form on the merchandise page. It checks each picture in the browser first,
   then the server adds the item. Uses the lists already loaded by merchandise.html. */
import { cleanMerchImage, pictureLoads } from "/merch-image.js?v=1";

const row = document.getElementById("add-merch-row");
const panel = document.getElementById("add-merch");
const linkedButton = document.getElementById("add-merch-linked");
const FIELDS = ["name", "category", "subcategory", "authenticity", "release_year", "tour_or_album", "description", "manufacturer",
  "exclusive_to", "limited_quantity", "barcode", "notes", "photo_credit_username", "photo_credit_type", "photo_credit_url"];
const field = name => document.getElementById("add-" + name);
let checkedFor = "";
let checks = 0;
let pictures = [];

window.setupAddMerch = async account => {
  const user = account.user?.id || "";
  if (user === checkedFor) return;
  checkedFor = user;
  let admin = false;
  if (user) {
    try {
      const response = await fetch("/api/admin-merchandise-item", { headers: { Authorization: `Bearer ${await getFreshToken() || await account.session.getToken()}` } });
      admin = response.ok && (await response.json()).admin === true;
    } catch (error) {
      console.error("Admin check error:", error);
    }
    if (checkedFor !== user) return;
  }
  row.hidden = !admin;
  if (!admin) { panel.hidden = true; panel.innerHTML = ""; onlyLinked = false; }
  showLinked = admin;
  await merchandiseReady;
  drawLinked();
  if (merchandiseLoaded) renderMerchandise();
};

function drawLinked() {
  const count = merchandiseItems.filter(hasLinkedPicture).length;
  if (!count) onlyLinked = false;
  linkedButton.hidden = !count;
  linkedButton.setAttribute("aria-pressed", String(onlyLinked));
  linkedButton.textContent = `Linked pictures (${count})`;
}

linkedButton.addEventListener("click", () => {
  onlyLinked = !onlyLinked;
  drawLinked();
  renderMerchandise();
});

document.getElementById("add-merch-open").addEventListener("click", () => {
  if (panel.hidden) openForm();
  else field("links").focus();
});

const options = list => list.map(value => `<option value="${escapeHTML(value)}"></option>`).join("");

function openForm(keep = {}) {
  const albums = [...new Set(merchandiseItems.map(item => item.tour_or_album).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const categories = [...categoryButtons].map(button => button.dataset.category).filter(name => name !== "All");
  const text = (name, label, hint = "", extra = "") => `<div><label for="add-${name}">${label}</label><input type="text" id="add-${name}" placeholder="${escapeHTML(hint)}" maxlength="200" autocomplete="off" ${extra}></div>`;

  panel.innerHTML = `
    <h2>Add merch</h2>
    <p>Paste image links, or files you've already uploaded to GitHub. You can swap a picture later on the item's own page.</p>
    <form id="add-form" novalidate>
      <div class="add-merch-fields">
        <div class="wide">
          <label for="add-links">Pictures (one on each line, the first is the cover)</label>
          <textarea id="add-links" placeholder="https://example.com/picture.jpg&#10;images/merch/Posters/Tour Posters/cover.jpg" spellcheck="false"></textarea>
          <div class="add-merch-pictures" id="add-pictures" aria-live="polite"></div>
        </div>
        <div class="wide"><label for="add-name">Name</label><input type="text" id="add-name" maxlength="200" autocomplete="off" placeholder="Showbiz tour t-shirt"></div>
        <div><label for="add-category">Category</label><select id="add-category"><option value="">Choose one</option>${categories.map(name => `<option>${escapeHTML(name)}</option>`).join("")}</select></div>
        ${text("subcategory", "Subcategory", "T-Shirts", 'list="add-subs"')}<datalist id="add-subs"></datalist>
        <div><label for="add-authenticity">Authenticity</label><select id="add-authenticity"><option>Official</option><option>Unofficial</option><option>Bootleg</option></select></div>
        ${text("tour_or_album", "Album / Tour", "The Resistance", 'list="add-albums"')}<datalist id="add-albums">${options(albums)}</datalist>
        ${text("release_year", "Release Year", "2009", 'inputmode="numeric"')}
        <div class="wide"><label for="add-description">Description</label><textarea id="add-description" maxlength="3000"></textarea></div>
      </div>
      <details>
        <summary>More details</summary>
        <div class="add-merch-fields">
          ${text("manufacturer", "Manufacturer", "Giant")}
          ${text("exclusive_to", "Exclusive to", "Japan")}
          ${text("limited_quantity", "Limited to", "500", 'inputmode="numeric"')}
          ${text("barcode", "Barcode", "9 770028 636161 29")}
          ${text("photo_credit_username", "Photo credit", "Leave empty for no credit")}
          <div><label for="add-photo_credit_type">Credit links to</label><select id="add-photo_credit_type"><option value="none">Nothing, just the name</option><option value="profile">Their Muse Archive profile</option><option value="social">A social link</option></select></div>
          ${text("photo_credit_url", "Social link", "https://instagram.com/name")}
          <div class="wide"><label for="add-notes">Notes</label><textarea id="add-notes" maxlength="3000"></textarea></div>
        </div>
      </details>
      <p id="add-status" role="status"></p>
      <div class="add-merch-buttons">
        <button type="submit" class="album-chip">Add item</button>
        <button type="button" class="album-chip" id="add-cancel">Cancel</button>
      </div>
    </form>
  `;
  pictures = [];
  panel.hidden = false;

  const fillSubs = () => {
    document.getElementById("add-subs").innerHTML = options(merchandiseSubcategories.filter(sub => sub.category === field("category").value).map(sub => sub.name));
  };
  field("category").value = keep.category || (selectedCategory === "All" ? "" : selectedCategory);
  field("subcategory").value = keep.subcategory || (selectedSubcategory === "All" ? "" : selectedSubcategory);
  fillSubs();
  field("category").addEventListener("change", () => { field("subcategory").value = ""; fillSubs(); });

  let timer;
  field("links").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(checkPictures, 500); });
  document.getElementById("add-cancel").addEventListener("click", () => { checks++; panel.hidden = true; panel.innerHTML = ""; });
  document.getElementById("add-form").addEventListener("submit", event => { event.preventDefault(); clearTimeout(timer); save(); });
  field("links").focus();
}

async function checkPictures() {
  const mine = ++checks;
  const lines = [...new Set(field("links").value.split(/\n+/).map(line => line.trim()).filter(Boolean))];
  const found = await Promise.all(lines.map(async line => {
    const image = cleanMerchImage(line);
    if (image.error) return image;
    if (await pictureLoads(image.path)) return image;
    return { error: image.linked ? "Won't show here. The site may block it, or this is a page, not a picture." : "Not on the site yet. After uploading, wait a few minutes." };
  }));
  if (mine !== checks || panel.hidden) return null;
  pictures = found;
  document.getElementById("add-pictures").innerHTML = found.map((image, index) => image.error
    ? `<figure class="bad"><div class="none" aria-hidden="true">!</div><figcaption>Line ${index + 1}: ${escapeHTML(image.error)}</figcaption></figure>`
    : `<figure><img src="${escapeHTML(image.path)}" alt="Picture ${index + 1}"><figcaption>${index ? `Picture ${index + 1}` : "Cover"}, ${image.linked ? "linked" : "on your site"}</figcaption></figure>`).join("");
  return found;
}

async function save() {
  const status = document.getElementById("add-status");
  const button = panel.querySelector("[type=submit]");
  const say = (text, isError) => { status.className = isError ? "error" : ""; status.textContent = text; };
  if (button.disabled) return;
  if (!field("name").value.trim()) { say("Give it a name first.", true); return field("name").focus(); }
  if (!field("category").value) { say("Choose a category.", true); return field("category").focus(); }

  button.disabled = true;
  say("Checking the pictures...");
  try {
    const found = await checkPictures();
    if (!found) return say("");
    if (found.some(image => image.error)) return say("Fix or remove the pictures marked with ! first.", true);

    say("Adding...");
    const response = await fetch("/api/admin-merchandise-item", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getFreshToken()}` },
      body: JSON.stringify({ details: Object.fromEntries(FIELDS.map(name => [name, field(name).value])), images: found.map(image => image.path) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not add the item.");

    const name = field("name").value.trim();
    const keep = { category: field("category").value, subcategory: field("subcategory").value };
    await loadMerchandise();
    merchNote.textContent = "";
    drawLinked();
    openForm(keep);
    const done = document.getElementById("add-status");
    done.append("Added ");
    const link = Object.assign(document.createElement("a"), { href: `merchandise-item.html?id=${encodeURIComponent(result.id)}`, textContent: name });
    link.style.color = "var(--red-glow)";
    done.append(link, ". You can add another one now.");
  } catch (error) {
    console.error("Add merch error:", error);
    say(error.message, true);
  } finally {
    button.disabled = false;
  }
}
