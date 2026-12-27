/* ADD MAGAZINE (admin only): the form on magazines.html. Works like merch-add.js: each picture is checked in the browser first,
   then the server saves the magazine. Uses the list and helpers already loaded by magazines.html. */
import { checkPictureLines, pictureFigures } from "/merch-image.js?v=2";

const row = $("add-row");
const panel = $("add-panel");
const linkedButton = $("add-linked");
const field = name => $("add-" + name);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let checks = 0;

async function setup(clerk) {
  let checkedFor;
  const refresh = async () => {
    const user = clerk?.user?.id || null;
    if (user === checkedFor) return;
    checkedFor = user;
    let admin = false;
    try { admin = Boolean(user) && (await api("/api/magazine-details")).can_edit; } catch (error) { console.error("Admin check error:", error); }
    if (checkedFor !== user) return;
    row.hidden = !admin;
    showLinkedLabels = admin;
    if (!admin) { closeForm(); onlyLinked = false; }
    drawLinked();
    render();
  };
  refresh();
  clerk?.addListener(refresh);
}
clerkReady.then(setup);

function drawLinked() {
  const count = MAGAZINES.filter(item => item.images.some(isLinkedPicture)).length;
  if (!count) onlyLinked = false;
  linkedButton.hidden = !count;
  linkedButton.setAttribute("aria-pressed", String(onlyLinked));
  linkedButton.textContent = `Linked pictures (${count})`;
}

linkedButton.addEventListener("click", () => {
  onlyLinked = !onlyLinked;
  drawLinked();
  filterChanged();
});

$("add-open").addEventListener("click", () => {
  if (panel.hidden) openForm();
  else field("links").focus();
});

function closeForm() {
  checks++;
  panel.hidden = true;
  panel.innerHTML = "";
}

function openForm() {
  const text = (name, label, hint = "", extra = "") => `<div><label for="add-${name}">${label}</label><input type="text" id="add-${name}" placeholder="${escapeHTML(hint)}" autocomplete="off" ${extra}></div>`;
  const credit = (name, label) => `
          ${text(name + "_name", label, "Leave empty for no credit", 'maxlength="100"')}
          <div><label for="add-${name}_type">Credit links to</label><select id="add-${name}_type"><option value="none">Nothing, just the name</option><option value="profile">Their Muse Archive profile</option><option value="social">A social link</option></select></div>
          ${text(name + "_url", "Social link", "https://instagram.com/name", 'maxlength="300"')}`;

  panel.innerHTML = `
    <h2>Add magazine</h2>
    <p>Paste image links, or files you've already uploaded to GitHub. You can swap a picture or change the order later on the magazine's own page.</p>
    <form id="add-form" novalidate>
      <div class="add-merch-fields">
        <div class="wide">
          <label for="add-links">Pictures (one on each line, the first is the cover)</label>
          <textarea id="add-links" placeholder="https://example.com/cover.jpg&#10;images/merch/Books & Magazines/Magazines/NME 19 September 2009/page-1.jpg" spellcheck="false"></textarea>
          <div class="add-merch-pictures" id="add-pictures" aria-live="polite"></div>
        </div>
        <div class="wide"><label for="add-magazine">Magazine</label><input type="text" id="add-magazine" maxlength="120" autocomplete="off" placeholder="Kerrang!" list="add-names"></div>
        <datalist id="add-names">${[...new Set(MAGAZINES.map(item => item.magazine))].sort().map(name => `<option value="${escapeHTML(name)}"></option>`).join("")}</datalist>
        ${text("day", "Day", "19", 'inputmode="numeric" maxlength="2"')}
        <div><label for="add-month">Month</label><select id="add-month"><option value="">None</option>${MONTHS.map((name, i) => `<option value="${i + 1}">${name}</option>`).join("")}</select></div>
        ${text("year", "Year", "2009", 'inputmode="numeric" maxlength="4"')}
        <div class="wide checks"><label><input type="checkbox" id="add-about"> The date is a guess</label><label><input type="checkbox" id="add-front"> Muse on the front cover</label></div>
        <div class="wide"><label for="add-title">Text below the date</label><input type="text" id="add-title" maxlength="300" autocomplete="off" placeholder="Muse on their new album"></div>
        ${text("issue", "Issue number", "1274", 'maxlength="30"')}
        ${text("barcode", "Barcode", "9 770028 636161 29", 'maxlength="40"')}
        <div><label for="add-album">Album</label><select id="add-album"><option value="">None</option>${MAGAZINE_ALBUMS.map(name => `<option>${escapeHTML(name)}</option>`).join("")}</select></div>
      </div>
      <details>
        <summary>More details</summary>
        <div class="add-merch-fields">
          <div class="wide"><label>Only about</label><div class="checks">${MAGAZINE_MEMBERS.map(name => `<label><input type="checkbox" name="members" value="${name}"> ${name}</label>`).join("")}</div></div>
          <div class="wide"><label for="add-writer">Written by</label><input type="text" id="add-writer" maxlength="120" autocomplete="off"></div>
          <div class="wide"><label for="add-pageNumbers">Page number</label><input type="text" id="add-pageNumbers" maxlength="60" autocomplete="off" placeholder="24-27"></div>
          ${credit("photo_credit", "Photo credit")}
          ${credit("transcript_credit", "Transcript credit")}
        </div>
      </details>
      <p id="add-status" role="status"></p>
      <div class="add-merch-buttons">
        <button type="submit" class="album-chip">Add magazine</button>
        <button type="button" class="album-chip" id="add-cancel">Cancel</button>
      </div>
    </form>
  `;
  panel.hidden = false;

  let timer;
  field("links").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(checkPictures, 500); });
  $("add-cancel").addEventListener("click", closeForm);
  $("add-form").addEventListener("submit", event => { event.preventDefault(); clearTimeout(timer); save(); });
  field("links").focus();
}

async function checkPictures() {
  const mine = ++checks;
  const found = await checkPictureLines(field("links").value);
  if (mine !== checks || panel.hidden) return null;
  $("add-pictures").innerHTML = pictureFigures(found, escapeHTML);
  return found;
}

async function save() {
  const status = $("add-status");
  const button = panel.querySelector("[type=submit]");
  const say = (text, isError) => { status.className = isError ? "error" : ""; status.textContent = text; };
  const value = name => field(name).value.trim();
  const stop = (text, name) => { say(text, true); field(name).focus(); };
  if (button.disabled) return;
  if (!value("magazine")) return stop("Which magazine is it?", "magazine");
  if (!/^\d{4}$/.test(value("year"))) return stop("The year should look like 2009.", "year");
  if (value("day") && !/^\d{1,2}$/.test(value("day"))) return stop("The day should be a number, like 19.", "day");
  if (value("day") && !value("month")) return stop("Please pick a month too, or leave the day empty.", "month");

  button.disabled = true;
  say("Checking the pictures...");
  try {
    const found = await checkPictures();
    if (!found) return say("");
    if (found.some(image => image.error)) return say("Fix or remove the pictures marked with ! first.", true);

    say("Adding...");
    const two = text => text.padStart(2, "0");
    const credit = name => ({ name: value(name + "_name"), type: value(name + "_type"), url: value(name + "_url") });
    const { id } = await api("/api/magazine-details", {
      method: "POST",
      body: JSON.stringify({
        details: {
          ...Object.fromEntries(["magazine", "title", "issue", "barcode", "album", "pageNumbers", "writer"].map(name => [name, value(name)])),
          date: [value("year"), value("month") && two(value("month")), value("day") && two(value("day"))].filter(Boolean).join("-"),
          about: field("about").checked, front: field("front").checked,
          members: [...panel.querySelectorAll("[name=members]:checked")].map(box => box.value),
          photo_credit: credit("photo_credit"), transcript_credit: credit("transcript_credit")
        },
        images: found.map(image => image.path)
      })
    });

    await loadMagazineEdits();
    drawLinked();
    render();
    openForm();
    const added = MAGAZINES.find(item => item.id === id);
    const link = Object.assign(document.createElement("a"), { href: `magazine.html?id=${encodeURIComponent(id)}`, textContent: added ? `${added.magazine}, ${added.when}` : "the magazine" });
    link.style.color = "var(--red-glow)";
    $("add-status").append("Added ", link, ". You can add another one now.");
  } catch (error) {
    console.error("Add magazine error:", error);
    say(error.message, true);
  } finally {
    button.disabled = false;
  }
}
