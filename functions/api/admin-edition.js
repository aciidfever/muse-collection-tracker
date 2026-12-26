import { adminFlag } from "./admin-view.js";

// EDIT AN EDITION (admin only): its details, its Additional Info, its songs and times, and its photos.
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

// Photos: the ids to keep, in order, and the ids to remove. Together they must be exactly
// the photos the edition has now, so an out-of-date page can't remove anything by accident.
function cleanPhotos(input) {
  const order = input?.order;
  const remove = input?.remove;

  if (!Array.isArray(order) || !Array.isArray(remove)) return null;

  const ids = [...order, ...remove];
  if (!ids.length || ids.length > 100 || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) return null;

  return { order, remove, ids };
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

    if (!editionId || (!hasTracks && !hasInfo && !details && !hasPhotos)) {
      return Response.json({ error: "Nothing to save." }, { status: 400 });
    }

    if (details?.error) {
      return Response.json({ error: details.error }, { status: 400 });
    }

    if (hasPhotos && !photos) {
      return Response.json({ error: "Could not read the photos. Refresh the page and try again." }, { status: 400 });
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
      const current = (await env.DB.prepare("SELECT id FROM edition_images WHERE edition_id = ?").bind(editionId).all()).results || [];

      if (current.length !== photos.ids.length || !current.every(image => photos.ids.includes(image.id))) {
        return Response.json({ error: "The photos changed since you opened this page. Refresh it and try again." }, { status: 409 });
      }

      // only the link to the photo goes; the file itself stays in the image library
      for (const id of photos.remove) {
        changes.push(env.DB.prepare("DELETE FROM edition_images WHERE id = ? AND edition_id = ?").bind(id, editionId));
      }
      photos.order.forEach((id, index) => {
        changes.push(env.DB.prepare("UPDATE edition_images SET sort_order = ? WHERE id = ? AND edition_id = ?").bind(index + 1, id, editionId));
      });
    }

    // all or nothing, so a tracklist can't get lost halfway
    await env.DB.batch(changes);

    return Response.json({ success: true, tracks, info });
  } catch (error) {
    console.error("Edition save error:", error);
    return Response.json({ error: "Could not save the changes." }, { status: 500 });
  }
}
