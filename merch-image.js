/* Where a merchandise picture lives. Used by the pages and by the server, so both agree.
   A picture is either a link to another website (https://...) or a file in this project
   (images/merch/...). Links to this site or to the project on GitHub become the file. */
const OWN_FILE = /^https:\/\/(?:muse-collection-tracker\.pages\.dev|github\.com\/aciidfever\/muse-collection-tracker\/(?:blob|raw)\/[^/]+|raw\.githubusercontent\.com\/aciidfever\/muse-collection-tracker\/(?:refs\/heads\/)?[^/]+)\/(images\/[^?#]+)/i;

export function cleanMerchImage(input) {
  let text = String(input ?? "").trim().replace(/^["'<]+|["'>]+$/g, "");
  if (!text) return { error: "Paste an image link first." };

  const own = text.match(OWN_FILE);
  if (own) {
    try { text = decodeURIComponent(own[1]); } catch (error) { text = own[1]; }
  }

  if (/^https?:\/\//i.test(text)) {
    if (/^http:/i.test(text)) return { error: "The link should start with https://" };
    let link;
    try { link = new URL(text); } catch (error) { return { error: "That link doesn't look right." }; }
    if (link.href.length > 1000) return { error: "That link is too long." };
    return { path: link.href, linked: true };
  }

  const path = text.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!/^images\/[^?#<>"]+\.(jpe?g|png|webp|gif|avif)$/i.test(path) || path.split("/").includes("..") || path.length > 500) {
    return { error: "Use a link that starts with https:// or a file like images/merch/Posters/cover.jpg" };
  }
  return { path, linked: false };
}

export const isLinkedImage = path => /^https?:\/\//i.test(String(path || ""));

// true when the browser can really show the picture (a link to a web page, or a blocked one, can't)
export const pictureLoads = path => new Promise(done => {
  const image = new Image();
  const timer = setTimeout(() => done(false), 15000);
  image.onload = () => { clearTimeout(timer); done(image.naturalWidth > 0); };
  image.onerror = () => { clearTimeout(timer); done(false); };
  image.src = path;
});

// for the add forms: checks every line that was pasted, and says what is wrong with the ones that won't work
export const checkPictureLines = text => Promise.all([...new Set(text.split(/\n+/).map(line => line.trim()).filter(Boolean))].map(async line => {
  const image = cleanMerchImage(line);
  if (image.error) return image;
  if (await pictureLoads(image.path)) return image;
  return { error: image.linked ? "Won't show here. The site may block it, or this is a page, not a picture." : "Not on the site yet. After uploading, wait a few minutes." };
}));

export const pictureFigures = (found, escapeHTML) => found.map((image, index) => image.error
  ? `<figure class="bad"><div class="none" aria-hidden="true">!</div><figcaption>Line ${index + 1}: ${escapeHTML(image.error)}</figcaption></figure>`
  : `<figure><img src="${escapeHTML(image.path)}" alt="Picture ${index + 1}"><figcaption>${index ? `Picture ${index + 1}` : "Cover"}, ${image.linked ? "linked" : "on your site"}</figcaption></figure>`).join("");
