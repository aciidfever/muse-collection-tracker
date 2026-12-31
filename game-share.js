// "Share to other apps" for the games: a picture of the result, and a link that lets friends play the game themselves.
// Websites can't post straight into Instagram, so there the picture goes through the phone's own share menu (or is saved) and the link is copied.
import { esc } from "/setlist-songs.js?v=3";

// false hides every "Share to other apps" button (both games). Set it to true to bring them back
export const SHARE_OUT = false;

const WIDTH = 1080, HEIGHT = 1350;
const ICONS = {
  x: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.5z"/></svg>`,
  facebook: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.6 21v-8.2h2.8l.4-3.2h-3.2v-2c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.8V21z"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/></svg>`,
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3"/></svg>`,
  save: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m-4.5-4L12 15.5 16.5 11M5 20h14"/></svg>`,
  more: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`
};

/* ---------- drawing ---------- */

const loadImage = src => new Promise(resolve => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => resolve(null); image.src = src; });

// writes one line, smaller if it would not fit
function line(ctx, text, x, y, size, font, width, color, align = "left") {
  ctx.fillStyle = color; ctx.textAlign = align;
  for (let s = size; ; s -= 1) {
    ctx.font = font.replace("SIZE", `${s}px`);
    if (s <= 14 || ctx.measureText(text).width <= width) break;
  }
  ctx.fillText(text, x, y);
}
const TITLE = '700 SIZE "Playfair Display", serif', BODY = '500 SIZE "DM Sans", sans-serif', BOLD = '700 SIZE "DM Sans", sans-serif', PAPER = '600 SIZE Oswald, "Arial Narrow", sans-serif';

async function canvas(path, invite) {
  await Promise.all([TITLE, BODY, BOLD, PAPER].map(font => document.fonts.load(font.replace("SIZE", "40px")).catch(() => {})));
  const el = document.createElement("canvas");
  el.width = WIDTH; el.height = HEIGHT;
  const ctx = el.getContext("2d");
  ctx.fillStyle = "#050505"; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#e90029"; ctx.fillRect(0, HEIGHT - 110, WIDTH, 110);
  line(ctx, invite, 50, HEIGHT - 60, 32, BOLD, WIDTH - 100, "#fff");
  line(ctx, `${location.host}/${path.replace(".html", "")}`, 50, HEIGHT - 24, 26, BODY, WIDTH - 100, "#fff");
  return { el, ctx };
}

export async function setlistPicture(setlist) {
  const { el, ctx } = await canvas("dream-setlist.html", "What would your dream Muse setlist be?");
  const x = 90, y = 70, w = WIDTH - 180, h = HEIGHT - 110 - 130;
  ctx.fillStyle = "#f3f1ec"; ctx.fillRect(x, y, w, h);
  for (const [cx, turn] of [[x + 20, -.42], [x + w - 20, .42]]) { ctx.save(); ctx.translate(cx, y + 6); ctx.rotate(turn); ctx.fillStyle = "#2b2b2d"; ctx.fillRect(-90, -24, 180, 48); ctx.restore(); }
  let at = y + 118;
  line(ctx, (setlist.name || "Muse").toUpperCase(), x + 60, at, 62, PAPER, w - 120, "#111");
  if (setlist.place) { at += 44; line(ctx, setlist.place.toUpperCase(), x + 60, at, 30, PAPER, w - 120, "#555"); }
  at += 26;
  const rows = setlist.main.length + setlist.encore.length + (setlist.encore.length ? 1.6 : 0);
  const step = Math.min(58, (y + h - 34 - at) / rows);
  const songs = list => { for (const song of list) { at += step; line(ctx, song.toUpperCase(), x + 60, at, Math.min(40, step * .76), PAPER, w - 120, "#111"); } };
  songs(setlist.main);
  if (setlist.encore.length) {
    at += step * 1.3; line(ctx, "Encore", x + 60, at, Math.min(28, step * .62), PAPER, 300, "#111");
    ctx.fillStyle = "#111"; ctx.fillRect(x + 60, at + step * .16, w - 120, 4); at += step * .3;
    songs(setlist.encore);
  }
  return el;
}

// songs: [{ title, release, cover }], best first
export async function rankingPicture(songs) {
  const { el, ctx } = await canvas("muse-sorter.html", "What's your favorite Muse song?");
  const shown = songs.slice(0, 10);
  const [logo, ...covers] = await Promise.all([loadImage("/images/sorter/logo.png"), ...shown.map(song => song.cover ? loadImage(song.cover) : null)]);
  if (logo) ctx.drawImage(logo, 50, 50, 420, 420 * logo.height / logo.width);
  line(ctx, songs.length > 1 ? `My top ${shown.length}` : "My number one", WIDTH - 50, 108, 48, TITLE, 480, "#E8E5E2", "right");

  const art = (image, x, y, size) => { ctx.fillStyle = "#1a1a1a"; ctx.fillRect(x, y, size, size); if (image) ctx.drawImage(image, x, y, size, size); };
  art(covers[0], 50, 170, 330);
  line(ctx, "1", 420, 262, 64, BOLD, 100, "#E33B48");
  line(ctx, shown[0].title, 420, 356, 66, TITLE, WIDTH - 470, "#fff");
  line(ctx, shown[0].release, 420, 408, 30, BODY, WIDTH - 470, "#A5A5AE");

  const step = Math.min(78, 690 / Math.max(1, shown.length - 1));
  shown.slice(1).forEach((song, i) => {
    const y = 532 + i * step;
    line(ctx, String(i + 2), 104, y + 44, 34, BOLD, 60, "#E33B48", "right");
    art(covers[i + 1], 130, y, 64);
    line(ctx, song.title, 218, y + 30, 32, BOLD, WIDTH - 268, "#E8E5E2");
    line(ctx, song.release, 218, y + 58, 22, BODY, WIDTH - 268, "#A5A5AE");
  });
  return el;
}

/* ---------- the share window ---------- */

// text: what the post says. path: the game's page. picture(): draws the picture. file: its name when saved
export async function openShare({ text, path, picture, file }) {
  document.querySelector(".share-box")?.remove();
  const url = new URL(path, location.origin).href;
  const box = document.createElement("dialog");
  box.className = "share-box";
  box.setAttribute("aria-label", "Share");
  const web = address => `href="${esc(address)}" target="_blank" rel="noopener noreferrer"`;
  box.innerHTML = `
    <div class="share-head"><h2>Share it</h2><button type="button" class="share-close" aria-label="Close">✕</button></div>
    <div class="share-body">
      <div class="share-picture"><p>Making your picture...</p></div>
      <div>
        <p class="share-text">${esc(text)}</p>
        <div class="share-apps">
          <a ${web(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`)}>${ICONS.x}X (Twitter)</a>
          <a ${web(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)}>${ICONS.facebook}Facebook</a>
          <button type="button" data-do="instagram" disabled>${ICONS.instagram}Instagram</button>
          <button type="button" data-do="save" disabled>${ICONS.save}Save picture</button>
          <button type="button" data-do="link">${ICONS.link}Copy link</button>
          <button type="button" data-do="more" hidden>${ICONS.more}More apps</button>
        </div>
        <p class="share-note" role="status"></p>
      </div>
    </div>`;
  document.body.append(box);
  const note = message => { box.querySelector(".share-note").textContent = message; };
  const button = name => box.querySelector(`[data-do=${name}]`);
  let source = "";
  const close = () => { box.close(); };
  box.addEventListener("close", () => { if (source) URL.revokeObjectURL(source); box.remove(); });
  box.querySelector(".share-close").addEventListener("click", close);
  box.addEventListener("click", event => { if (event.target === box) close(); });
  box.showModal();

  const copy = async () => { try { await navigator.clipboard.writeText(url); return true; } catch (error) { return false; } };
  button("link").addEventListener("click", async () => note(await copy() ? "Link copied." : `Copy this link: ${url}`));

  let blob = null;
  try { const drawn = await picture(); blob = await new Promise(resolve => drawn.toBlob(resolve, "image/png")); } catch (error) { console.error("Could not make the picture:", error); }
  if (!blob) { box.querySelector(".share-picture").innerHTML = "<p>The picture could not be made. You can still share the link.</p>"; return; }

  source = URL.createObjectURL(blob);
  box.querySelector(".share-picture").innerHTML = `<img src="${source}" alt="The picture that will be shared">`;
  const image = new File([blob], file, { type: "image/png" });
  const phone = matchMedia("(pointer: coarse)").matches && Boolean(navigator.canShare && navigator.canShare({ files: [image] }));
  const download = () => { const a = document.createElement("a"); a.href = source; a.download = file; a.click(); };

  button("save").disabled = button("instagram").disabled = false;
  button("save").addEventListener("click", () => { download(); note("Picture saved."); });
  button("instagram").addEventListener("click", async () => {
    const copied = copy();   // both have to start from the same tap
    if (phone) {
      try { await navigator.share({ files: [image] }); } catch (error) { if (error.name !== "AbortError") download(); }
      note(await copied ? "Link copied. Paste it into a link sticker on your story, or into your caption." : `Add this link to your story: ${url}`);
    } else {
      download();
      note(`Picture saved${await copied ? " and link copied" : ""}. Post the picture on Instagram, then add the link to your story or caption.`);
    }
  });
  if (phone) {
    button("more").hidden = false;
    button("more").addEventListener("click", () => navigator.share({ files: [image], text: `${text} ${url}` }).catch(() => {}));
  }
}
