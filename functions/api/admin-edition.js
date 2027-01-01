import { adminFlag } from "./admin-view.js";
import { cleanPhotos, photoChanges } from "../lib/photo-edit.js";
import { cleanCredits } from "../lib/credits.js";

// EDIT AN EDITION (admin only): its details, its Additional Info, its songs and times, its photos and who took them.
// GET tells the edition page whether to show the edit buttons. PUT saves the parts that are sent.
const TIME = /^\d{1,3}:[0-5]\d(:[0-5]\d)?$/;

function cleanTracks(list) {
  if (!Array.isArray(list) || list.length > 150) return null;

  const tracks = [];

  for (const item of list) {
    const title = String(item?.title ?? "").trim();
    const length = String(item?.length ?? "").trim();

    if (!title && !length) continue;
    if (!title || title.length > 200) return null;
    if (length && !TIME.test(length)) return null;

    tracks.push(length ? { title, length } : { title });
  }

  // the number of the first song, when the list doesn't begin at 1
  const start = Number(list[0]?.start);
  if (tracks.length && Number.isInteger(start) && start > 1 && start < 1000) tracks[0].start = start;

  return tracks;
}

// The boxes on the edition page. "|" keeps the parts of subcategory apart (see edition-info.js).
function cleanDetails(input) {
  const text = (key, max = 300) => String(input?.[key] ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim().slice(0, max);
  const limited = String(input?.limited ?? "").replace(/[,\s]/g, "");

  if (!text("title") || !text("format")) return { error: "Title and Format can't be empty." };
  if (limited && !/^[1-9]\d{0,8}$/.test(limited)) return { error: "Limited to should be a number, like 999." };

  return {
    values: [
      text("format", 100),
      text("details") || null,
      `${text("type", 60)} | ${text("edition")} | ${text("title")}`,
      text("label") || null,
      text("region", 100) || null,
      text("barcode", 60) || null,
      limited ? Number(limited) : null,
      text("exclusive") || null
    ]
  };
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

    const details = body.details !== undefined ? cleanDetails(body.details) : null;

    const hasPhotos = body.photos !== undefined;
    const photos = hasPhotos ? cleanPhotos(body.photos) : null;

    const credit = body.photo_credit !== undefined ? cleanCredits(body.photo_credit) : null;

    if (!editionId || (!hasTracks && !hasInfo && !details && !hasPhotos && !credit)) {
      return Response.json({ error: "Nothing to save." }, { status: 400 });
    }

    if (details?.error) {
      return Response.json({ error: details.error }, { status: 400 });
    }

    if (photos?.error) {
      return Response.json({ error: photos.error }, { status: 400 });
    }

    if (credit?.error) {
      return Response.json({ error: credit.error }, { status: 400 });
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

    if (details) {
      changes.push(env.DB.prepare(`
        UPDATE editions SET
          format = ?, edition_description = ?, subcategory = ?, label = ?,
          region = ?, catalog_number = ?, limited_quantity = ?, exclusive_to = ?
        WHERE id = ?
      `).bind(...details.values, editionId));
    }

    if (photos) {
      const result = await photoChanges(env, "edition_images", "edition_id", editionId, photos);
      if (result.error) return Response.json({ error: result.error }, { status: 409 });
      changes.push(...result.changes);
    }

    if (credit) {
      await env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS edition_photo_credits (
          edition_id TEXT PRIMARY KEY,
          credits TEXT NOT NULL,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `).run();

      changes.push(credit.credits.length
        ? env.DB.prepare(`
            INSERT INTO edition_photo_credits (edition_id, credits)
            VALUES (?, ?)
            ON CONFLICT(edition_id) DO UPDATE SET
              credits = excluded.credits,
              updated_at = CURRENT_TIMESTAMP
          `).bind(editionId, JSON.stringify(credit.credits))
        : env.DB.prepare("DELETE FROM edition_photo_credits WHERE edition_id = ?").bind(editionId));
    }

    // all or nothing, so a tracklist can't get lost halfway
    await env.DB.batch(changes);

    return Response.json({ success: true, tracks, info });
  } catch (error) {
    console.error("Edition save error:", error);
    return Response.json({ error: "Could not save the changes." }, { status: 500 });
  }
}
