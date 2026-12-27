// The text shown beside each page on magazine.html. Everyone can read it, only an admin can change it.
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/interviews.js";

const MAX_TEXT = 20000;
const bad = (error, status = 400) => Response.json({ error }, { status });
const signedIn = async request => { try { return await getUserId(request); } catch { return null; } };
// magazine ids come from /magazines.js, and a page is known by its picture's file name
const magazineId = value => typeof value === "string" && value.length <= 200 && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(value) ? value : null;
const pageName = value => typeof value === "string" && /^[\w-]{1,80}\.(jpe?g|png|webp)$/i.test(value) ? value : null;

export const ensureTable = env => env.DB.prepare(`CREATE TABLE IF NOT EXISTS magazine_text (
  magazine_id TEXT NOT NULL,
  page TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (magazine_id, page)
)`).run();

export async function onRequestGet({ request, env }) {
  try {
    const id = magazineId(new URL(request.url).searchParams.get("magazine_id"));
    if (!id) return bad("Magazine not found.", 404);
    await ensureTable(env);
    const viewer = await signedIn(request);
    const { results } = await env.DB.prepare("SELECT page, content FROM magazine_text WHERE magazine_id = ?").bind(id).all();
    return Response.json({
      text: Object.fromEntries((results || []).map(row => [row.page, row.content])),
      can_edit: Boolean(viewer) && isAdmin(viewer)
    });
  } catch (error) {
    console.error("MAGAZINE TEXT GET ERROR:", error);
    return bad("Could not load the text.", 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const userId = await signedIn(request);
    if (!userId) return bad("Please sign in first.", 401);
    if (!isAdmin(userId)) return bad("Only an admin can change this.", 403);

    let body;
    try { body = await request.json(); } catch { return bad("Invalid request body."); }
    const id = magazineId(body?.magazine_id);
    const page = pageName(body?.page);
    if (!id || !page) return bad("Page not found.", 404);
    if (typeof body.content !== "string") return bad("Invalid request body.");
    const content = body.content.trim();
    if (content.length > MAX_TEXT) return bad(`The text can be up to ${MAX_TEXT.toLocaleString("en-GB")} characters.`);

    await ensureTable(env);
    // saving an empty box removes the text
    await (content
      ? env.DB.prepare(`INSERT INTO magazine_text (magazine_id, page, content) VALUES (?, ?, ?)
          ON CONFLICT (magazine_id, page) DO UPDATE SET content = excluded.content, updated_at = CURRENT_TIMESTAMP`).bind(id, page, content)
      : env.DB.prepare("DELETE FROM magazine_text WHERE magazine_id = ? AND page = ?").bind(id, page)
    ).run();
    return Response.json({ content });
  } catch (error) {
    console.error("MAGAZINE TEXT PUT ERROR:", error);
    return bad("Could not save the text.", 500);
  }
}
