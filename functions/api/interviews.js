// Interviews: the list on interviews.html and the video on interview.html.
// GET           -> { interviews: [...] }
// GET ?id=ID    -> { interview }
// POST / PUT / DELETE ?id=ID -> add, edit or remove one (admin only)
import { getUserId } from "../lib/clerk.js";
import { ensureInterviewTables, isAdmin, readVideo, ALBUMS, MEMBERS } from "../lib/interviews.js";

const bad = (error, status = 400) => Response.json({ error }, { status });

function shape(row) {
  return {
    id: row.id,
    title: row.title,
    source: row.source,
    description: row.description,
    year: row.year,
    album: row.album,
    members: String(row.members || "").split("|").filter(Boolean),
    video_type: row.video_type,
    video_ref: row.video_ref,
    video_url: row.video_url
  };
}

function clean(body) {
  const text = (value, max) => String(value ?? "").trim().slice(0, max);

  const title = text(body.title, 200);
  if (!title) return { error: "Please add a title." };

  const video = readVideo(body.video_url);
  if (!video) return { error: "That video link isn't supported. Use a YouTube, Vimeo or Dailymotion link, or a direct link to an .mp4 or .webm file." };

  const year = Number(body.year);
  if (!Number.isInteger(year) || year < 1994 || year > new Date().getFullYear() + 1) {
    return { error: "Please enter the year of the interview (1994 or later)." };
  }

  const album = text(body.album, 100);
  if (album && !ALBUMS.includes(album)) return { error: "Please pick an album from the list." };

  const picked = Array.isArray(body.members) ? body.members : [];
  const members = MEMBERS.filter(name => picked.includes(name));
  if (!members.length) return { error: "Please pick who is in the interview." };

  return {
    values: [
      title, text(body.source, 120) || null, text(body.description, 2000) || null,
      year, album || null, members.join("|"),
      video.type, video.ref, video.url
    ]
  };
}

async function requireAdmin(request) {
  let userId;
  try { userId = await getUserId(request); } catch { return bad("Please sign in first.", 401); }
  return isAdmin(userId) ? null : bad("Admins only.", 403);
}

export async function onRequestGet({ request, env }) {
  try {
    await ensureInterviewTables(env);
    const id = new URL(request.url).searchParams.get("id");

    if (id !== null) {
      const row = await env.DB.prepare("SELECT * FROM interviews WHERE id = ?").bind(Number(id) || 0).first();
      return row ? Response.json({ interview: shape(row) }) : bad("Interview not found.", 404);
    }

    const result = await env.DB.prepare("SELECT * FROM interviews ORDER BY year DESC, id DESC").all();
    return Response.json({ interviews: (result.results || []).map(shape) });
  } catch (error) {
    console.error("INTERVIEWS GET ERROR:", error);
    return bad("Could not load interviews.", 500);
  }
}

async function save(request, env, id) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;

    let body;
    try { body = await request.json(); } catch { return bad("Invalid request body."); }

    const { error, values } = clean(body || {});
    if (error) return bad(error);

    await ensureInterviewTables(env);

    if (id === null) {
      const added = await env.DB.prepare(`
        INSERT INTO interviews (title, source, description, year, album, members, video_type, video_ref, video_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(...values).run();
      return Response.json({ success: true, id: added.meta.last_row_id }, { status: 201 });
    }

    const updated = await env.DB.prepare(`
      UPDATE interviews
      SET title = ?, source = ?, description = ?, year = ?, album = ?, members = ?, video_type = ?, video_ref = ?, video_url = ?
      WHERE id = ?
    `).bind(...values, id).run();
    return updated.meta.changes ? Response.json({ success: true, id }) : bad("Interview not found.", 404);
  } catch (error) {
    console.error("INTERVIEWS SAVE ERROR:", error);
    return bad("Could not save the interview.", 500);
  }
}

const idFrom = request => Number(new URL(request.url).searchParams.get("id")) || 0;

export const onRequestPost = ({ request, env }) => save(request, env, null);
export const onRequestPut = ({ request, env }) => save(request, env, idFrom(request));

export async function onRequestDelete({ request, env }) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;

    await ensureInterviewTables(env);
    const id = idFrom(request);
    const [, removed] = await env.DB.batch([
      env.DB.prepare("DELETE FROM interview_comments WHERE interview_id = ?").bind(id),
      env.DB.prepare("DELETE FROM interviews WHERE id = ?").bind(id)
    ]);
    return removed.meta.changes ? Response.json({ success: true }) : bad("Interview not found.", 404);
  } catch (error) {
    console.error("INTERVIEWS DELETE ERROR:", error);
    return bad("Could not delete the interview.", 500);
  }
}
