/* PHOTO AND TRANSCRIPT CREDITS, used by magazine.html and the add form on magazines.html. Each can name several people.
   A credit is { name, type: "none" | "profile" | "social", url }. Ones saved before there could be several are not in a list. */
const CREDITS = [["photo_credit", "Photo credit"], ["transcript_credit", "Transcript credit"]];
const creditList = saved => [saved || []].flat().filter(credit => credit.name);

// "Photo credit: one, two and three", linked to their profiles or social pages
function creditLine(label, saved) {
  const names = creditList(saved).map(({ name, type, url }) => {
    const link = type === "profile" ? `user.html?username=${encodeURIComponent(name)}`
      : type === "social" && /^https:\/\/\S+$/i.test(url || "") ? url : "";
    return link ? `<a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">${escapeHTML(name)}</a>` : escapeHTML(name);
  });
  if (!names.length) return "";
  const last = names.pop();
  return `<p class="credit">${label}: ${names.length ? `${names.join(", ")} and ` : ""}${last}</p>`;
}

function creditRow(label, credit = {}) {
  const type = credit.type || "profile";
  const choices = [["profile", "Their Muse Archive profile"], ["social", "A social link"], ["none", "Nothing, just the name"]];
  return `
    <div class="credit-row">
      <label>${label}<input type="text" data-credit="name" maxlength="100" autocomplete="off" placeholder="Leave empty for no credit" value="${escapeHTML(credit.name || "")}"></label>
      <label>Credit links to<select data-credit="type">${choices.map(([value, text]) => `<option value="${value}"${value === type ? " selected" : ""}>${text}</option>`).join("")}</select></label>
      <button type="button" class="credit-remove" aria-label="Remove this ${label.toLowerCase()}" title="Remove">&times;</button>
      <label class="credit-url"${type === "social" ? "" : " hidden"}>Social link<input type="text" data-credit="url" maxlength="300" autocomplete="off" placeholder="https://instagram.com/name" value="${escapeHTML(credit.url || "")}"></label>
    </div>`;
}

const creditFields = (field, label, saved) => `
  <div class="credits" data-credits="${field}" data-label="${label}">
    ${(creditList(saved).length ? creditList(saved) : [{}]).map(credit => creditRow(label, credit)).join("")}
    <button type="button" class="credit-add">+ Add another ${label.toLowerCase()}</button>
  </div>`;

// what is typed in the form, as { photo_credit: [...], transcript_credit: [...] }
const readCredits = form => Object.fromEntries([...form.querySelectorAll("[data-credits]")].map(box => [box.dataset.credits,
  [...box.querySelectorAll(".credit-row")].map(row => Object.fromEntries([...row.querySelectorAll("[data-credit]")].map(input => [input.dataset.credit, input.value.trim()]))).filter(credit => credit.name)]));

document.addEventListener("change", event => {
  if (event.target.dataset.credit === "type") event.target.closest(".credit-row").querySelector(".credit-url").hidden = event.target.value !== "social";
});
document.addEventListener("click", event => {
  const box = event.target.closest(".credits");
  if (!box) return;
  if (event.target.closest(".credit-add")) {
    event.target.closest(".credit-add").insertAdjacentHTML("beforebegin", creditRow(box.dataset.label));
    [...box.querySelectorAll('[data-credit="name"]')].pop().focus();
  }
  if (event.target.closest(".credit-remove")) {
    event.target.closest(".credit-row").remove();
    if (!box.querySelector(".credit-row")) box.insertAdjacentHTML("afterbegin", creditRow(box.dataset.label));
    box.querySelector(".credit-add").focus();
  }
});
