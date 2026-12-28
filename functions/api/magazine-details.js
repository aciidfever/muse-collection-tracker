// Changes an admin makes to a magazine's title, date, issue, text and credits on magazine.html.
// The originals stay in /magazines.js; only the parts that were changed are kept here.
// PUT with "details" saves the words, PUT with "photos" the pictures and their order. POST adds a new magazine
// (all of it is kept here, marked "added") and DELETE (site owner only) removes one that was added.
import { getUserId } from "../lib/clerk.js";
import { ALBUMS, isAdmin } from "../lib/interviews.js";
import { isOwner } from "../lib/admins.js";
import { cleanBarcode } from "../lib/barcode.js";
import { cleanMerchImage } from "../../merch-image.js";
import { ensureTable as ensureTextTable } from "./magazine-text.js";
import { ensureTable as ensureCommentTable } from "./magazine-comments.js";

const bad = (error, status = 400) => Response.json({ error }, { status });
const signedIn = async request => { try { return await getUserId(request); } catch { return null; } };
const magazineId = value => typeof value === "string" && value.length <= 200 && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(value) ? value : null;

// "2009", "2009-09" or "2009-09-19"
function realDate(value) {
  const [, year, month, day] = /^(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$/.exec(value) || [];
  if (!year || year < 1990 || year > 2100) return false;
  if (!month) return true;
  if (month < 1 || month > 12) return false;
  return !day || (day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate());
}

const LIMITS = { magazine: 120, issue: 30, title: 300, facts: 300 };

// who to thank, a list for the photos and one for the transcript. Each is { name, type: "none" | "profile" | "social", url }. No name means no credit
function cleanCredit(sent) {
  const name = String(sent?.name ?? "").trim().replace(/^@/, "");
  if (!name) return {};
  if (name.length > 100) return { error: "That credit is too long (100 characters at most)." };
  const type = ["profile", "social"].includes(sent.type) ? sent.type : "none";
  if (type !== "social") return { credit: { name, type } };
  const url = String(sent.url ?? "").trim();
  if (!/^https:\/\/\S+$/i.test(url) || url.length > 300) return { error: "The credit link should start with https://" };
  return { credit: { name, type, url } };
}

const MEMBERS = ["Matt Bellamy", "Dom Howard", "Chris Wolstenholme"];
const pageName = value => typeof value === "string" && /^[\w-]{1,80}\.(jpe?g|png|webp)$/i.test(value);

// the words of a magazine: only the parts that were sent, or the first problem found
function cleanDetails(sent, limits = LIMITS) {
  const details = {};
  if (!sent || typeof sent !== "object") return { details };
  for (const [field, limit] of Object.entries(limits)) {
    if (sent[field] === undefined) continue;
    if (typeof sent[field] !== "string" || sent[field].trim().length > limit) return { error: `That text is too long (${limit} characters at most).` };
    details[field] = sent[field].trim();
  }
  if (details.magazine === "") return { error: "Please give it a title." };
  if (sent.date !== undefined) {
    if (typeof sent.date !== "string" || !realDate(sent.date)) return { error: "That date isn't a real date." };
    details.date = sent.date;
  }
  if (sent.about !== undefined) details.about = Boolean(sent.about);
  if (sent.barcode !== undefined) {
    const { barcode, error } = cleanBarcode(sent.barcode);
    if (error) return { error };
    details.barcode = barcode;
  }
  if (sent.album !== undefined) {
    if (sent.album !== "" && !ALBUMS.includes(sent.album)) return { error: "Pick an album from the list." };
    details.album = sent.album;
  }
  if (sent.members !== undefined) {
    if (!Array.isArray(sent.members) || !sent.members.every(name => MEMBERS.includes(name))) return { error: "Pick members from the list." };
    details.members = MEMBERS.filter(name => sent.members.includes(name));
  }
  for (const field of ["photo_credit", "transcript_credit"]) {
    const people = [sent[field] ?? []].flat();
    if (people.length > 20) return { error: "Credit up to 20 people." };
    const credits = people.map(cleanCredit);
    const problem = credits.find(({ error }) => error);
    if (problem) return problem;
    const named = credits.map(({ credit }) => credit).filter(Boolean);
    if (named.length) details[field] = named;
  }
  return { details };
}

// pictures are links to other websites or files in the project
function cleanPictures(sent) {
  if (!Array.isArray(sent) || sent.length > 60) return { error: "Add up to 60 pictures." };
  const paths = [];
  for (const entry of sent) {
    const image = cleanMerchImage(entry);
    if (image.error) return image;
    if (paths.includes(image.path)) return { error: "The same picture is in there twice." };
    paths.push(image.path);
  }
  return { paths };
}

const ensureTable = env => env.DB.prepare(`CREATE TABLE IF NOT EXISTS magazine_details (
  magazine_id TEXT PRIMARY KEY,
  details TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
)`).run();

const readRow = async (env, id) => {
  const row = await env.DB.prepare("SELECT details FROM magazine_details WHERE magazine_id = ?").bind(id).first();
  return row ? JSON.parse(row.details) : {};
};
const writeRow = (env, id, details) => Object.keys(details).length
  ? env.DB.prepare(`INSERT INTO magazine_details (magazine_id, details) VALUES (?, ?)
      ON CONFLICT (magazine_id) DO UPDATE SET details = excluded.details, updated_at = CURRENT_TIMESTAMP`).bind(id, JSON.stringify(details))
  : env.DB.prepare("DELETE FROM magazine_details WHERE magazine_id = ?").bind(id);

// PICTURES: "was" is the list the page showed, so an out-of-date page can't undo newer changes.
// "now" is the new list, or null for the one in magazines.js. "moved" is [old name, new name] of swapped pages, so their text goes along.
async function savePhotos(env, id, sent) {
  const stored = await readRow(env, id);
  if (stored.images && JSON.stringify(stored.images) !== JSON.stringify(sent?.was)) return { error: "The photos changed since you opened this page. Refresh it and try again.", status: 409 };
  const { images, ...details } = stored;
  if (sent?.now !== null || stored.added) {
    const { paths, error } = cleanPictures(sent?.now);
    if (error) return { error };
    details.images = paths;
  }
  const moved = Array.isArray(sent.moved) ? sent.moved : [];
  if (moved.length > 60 || !moved.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(pageName))) return { error: "Could not read the photos. Refresh the page and try again." };

  const changes = [writeRow(env, id, details)];
  if (moved.length) {
    await ensureTextTable(env);
    const { results } = await env.DB.prepare("SELECT page, content FROM magazine_text WHERE magazine_id = ?").bind(id).all();
    const text = new Map((results || []).map(row => [row.page, row.content]));
    if (moved.some(([from]) => text.has(from))) {
      const touched = JSON.stringify([...new Set(moved.flat())]);
      changes.push(env.DB.prepare("DELETE FROM magazine_text WHERE magazine_id = ? AND page IN (SELECT value FROM json_each(?))").bind(id, touched));
      for (const [from, to] of moved) {
        if (text.has(from)) changes.push(env.DB.prepare("INSERT INTO magazine_text (magazine_id, page, content) VALUES (?, ?, ?)").bind(id, to, text.get(from)));
      }
    }
  }
  await env.DB.batch(changes);
  return { details };
}

export async function onRequestGet({ request, env }) {
  try {
    await ensureTable(env);
    const viewer = await signedIn(request);
    const { results } = await env.DB.prepare("SELECT magazine_id, details FROM magazine_details").all();
    return Response.json({
      edits: Object.fromEntries((results || []).map(row => [row.magazine_id, JSON.parse(row.details)])),
      can_edit: Boolean(viewer) && isAdmin(viewer),
      can_delete: isOwner(viewer)
    });
  } catch (error) {
    console.error("MAGAZINE DETAILS GET ERROR:", error);
    return bad("Could not load the magazine details.", 500);
  }
}

// signed in as the admin, with a readable body, or the answer to send back
async function adminRequest(request) {
  const userId = await signedIn(request);
  if (!userId) return { refuse: bad("Please sign in first.", 401) };
  if (!isAdmin(userId)) return { refuse: bad("Only an admin can change this.", 403) };
  try {
    const body = await request.json();
    if (body && typeof body === "object") return { body, userId };
  } catch {}
  return { refuse: bad("Invalid request body.") };
}

export async function onRequestPut({ request, env }) {
  try {
    const { refuse, body } = await adminRequest(request);
    if (refuse) return refuse;
    const id = magazineId(body.magazine_id);
    if (!id) return bad("Magazine not found.", 404);
    await ensureTable(env);

    if (body.photos !== undefined) {
      const saved = await savePhotos(env, id, body.photos);
      return saved.error ? bad(saved.error, saved.status) : Response.json(saved);
    }

    const { details, error } = cleanDetails(body.details);
    if (error) return bad(error);
    // the pictures, and what was filled in when it was added, stay as they are
    const stored = await readRow(env, id);
    for (const field of ["images", "added", "writer", "pageNumbers", "front"]) {
      if (stored[field] !== undefined) details[field] = stored[field];
    }
    if (stored.added && !(details.magazine && details.date)) return bad("It needs a title and a date.");
    await writeRow(env, id, details).run();
    return Response.json({ details });
  } catch (error) {
    console.error("MAGAZINE DETAILS PUT ERROR:", error);
    return bad("Could not save the changes.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const { refuse, body } = await adminRequest(request);
    if (refuse) return refuse;
    const { details, error } = cleanDetails(body.details, { ...LIMITS, writer: 120, pageNumbers: 60 });
    if (error) return bad(error);
    if (!details.magazine || !details.date) return bad("It needs a title and a date.");
    const { paths, error: pictureError } = cleanPictures(body.images ?? []);
    if (pictureError) return bad(pictureError);

    const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const words = `${details.magazine} ${details.date}`.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120).replace(/-$/, "");
    await ensureTable(env);
    const taken = new Set((await env.DB.prepare("SELECT magazine_id FROM magazine_details").all()).results.map(row => row.magazine_id));
    let id = `new-${day}-${words}`;
    for (let copy = 2; taken.has(id); copy++) id = `new-${day}-${words}-${copy}`;

    await writeRow(env, id, { ...details, front: Boolean(body.details.front), added: true, images: paths }).run();
    return Response.json({ id });
  } catch (error) {
    console.error("MAGAZINE DETAILS POST ERROR:", error);
    return bad("Could not add the magazine.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const { refuse, body, userId } = await adminRequest(request);
    if (refuse) return refuse;
    if (!isOwner(userId)) return bad("Only the site owner can delete a magazine.", 403);
    const id = magazineId(body.magazine_id);
    await ensureTable(env);
    if (!id || !(await readRow(env, id)).added) return bad("Only magazines that were added on the site can be deleted here.", 404);
    await ensureTextTable(env);
    await ensureCommentTable(env);
    // the picture files themselves stay in the project
    await env.DB.batch(["magazine_text", "magazine_comments", "magazine_details"].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE magazine_id = ?`).bind(id)));
    return Response.json({ success: true });
  } catch (error) {
    console.error("MAGAZINE DETAILS DELETE ERROR:", error);
    return bad("Could not delete the magazine. Nothing was removed.", 500);
  }
}
