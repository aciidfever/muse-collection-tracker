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
