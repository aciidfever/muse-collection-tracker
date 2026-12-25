import { adminFlag } from "./admin-view.js";

// EDIT AN EDITION (admin only): its Additional Info and its songs and times.
// GET tells the edition page whether to show the edit buttons. PUT saves the parts that are sent.
const TIME = /^\d{1,3}:[0-5]\d(:[0-5]\d)?$/;

function cleanTracks(list) {
  if (!Array.isArray(list) || list.length > 100) return null;

  const tracks = [];

  for (const item of list) {
    const title = String(item?.title ?? "").trim();
    const length = String(item?.length ?? "").trim();

    if (!title && !length) continue;
    if (!title || title.length > 200) return null;
    if (length && !TIME.test(length)) return null;

    tracks.push(length ? { title, length } : { title });
  }

  return tracks;
}

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const isAdmin = await adminFlag(request);

  if (request.method === "GET") {
    return Response.json({ admin: Boolean(isAdmin) }, { headers: { "Cache-Control": "no-store" } });
  }

  if (!isAdmin) {
    return Response.json({ error: "Unauthorized" }, { status: 403 });
  }

  if (request.method !== "PUT") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const editionId = String(body.edition_id || "").trim();
    const hasTracks = body.tracks !== undefined;
    const hasInfo = body.info !== undefined;
    const tracks = hasTracks ? cleanTracks(body.tracks) : null;
    const info = String(body.info ?? "").trim();

    if (!editionId || (!hasTracks && !hasInfo)) {
      return Response.json({ error: "Nothing to save." }, { status: 400 });
    }

    if (info.length > 5000) {
      return Response.json({ error: "Additional Info can have up to 5,000 characters." }, { status: 400 });
    }

    if (hasTracks && !tracks) {
      return Response.json(
        { error: "Each song needs a name, and times should look like 3:03." },
        { status: 400 }
      );
    }

    const edition = await env.DB.prepare("SELECT id FROM editions WHERE id = ?").bind(editionId).first();

    if (!edition) {
      return Response.json({ error: "Edition not found." }, { status: 404 });
    }

    const changes = [];

    if (hasTracks) {
      await env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS edition_tracklists (
          edition_id TEXT PRIMARY KEY,
          tracks TEXT NOT NULL,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `).run();

      changes.push(env.DB.prepare(`
        INSERT INTO edition_tracklists (edition_id, tracks)
        VALUES (?, ?)
        ON CONFLICT(edition_id) DO UPDATE SET
          tracks = excluded.tracks,
          updated_at = CURRENT_TIMESTAMP
      `).bind(editionId, JSON.stringify(tracks)));
    }

    if (hasInfo) {
      changes.push(env.DB.prepare("UPDATE editions SET notes = ? WHERE id = ?").bind(info || null, editionId));
    }

    // both or neither, so a tracklist can't get lost halfway
    await env.DB.batch(changes);

    return Response.json({ success: true, tracks, info });
  } catch (error) {
    console.error("Edition save error:", error);
    return Response.json({ error: "Could not save the changes." }, { status: 500 });
  }
}
