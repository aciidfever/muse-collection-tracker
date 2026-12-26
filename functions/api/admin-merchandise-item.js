import { adminFlag } from "./admin-view.js";

// EDIT ONE MERCHANDISE ITEM (admin only): its info and its photos.
// GET tells the item page whether to show the edit buttons. PUT saves the parts that are sent.

const cleanText = (value, max) =>
  String(value ?? "").replace(/[ \t]+/g, " ").trim().slice(0, max);

function cleanDetails(input) {
  const line = (key, max = 200) => cleanText(input?.[key], max).replace(/\s*\n+\s*/g, " ");
  const year = String(input?.release_year ?? "").trim();
  const limited = String(input?.limited_quantity ?? "").replace(/[,\s]/g, "");

  if (!line("name")) return { error: "Name can't be empty." };
  if (!line("category")) return { error: "Category can't be empty." };
  if (year && !/^(19|20)\d{2}$/.test(year)) return { error: "Release Year should look like 2009." };
  if (limited && !/^[1-9]\d{0,8}$/.test(limited)) return { error: "Limited to should be a number, like 500." };

  // photo credit: nothing typed means no credit line on the page
  const creditName = line("photo_credit_username", 100).replace(/^@/, "");
  let creditType = null;
  let creditUrl = null;

  if (creditName) {
    creditType = input?.photo_credit_type === "social" ? "social" : input?.photo_credit_type === "none" ? "none" : "profile";
    if (creditType === "social") {
      creditUrl = String(input?.photo_credit_url ?? "").trim();
      if (!/^https:\/\/\S+$/i.test(creditUrl) || creditUrl.length > 300) return { error: "The credit link should start with https://" };
    }
  }

  return {
    values: [
      line("name"),
      line("category", 100),
      line("subcategory", 100) || null,
      line("authenticity", 60) || "Official",
      year ? Number(year) : null,
      line("tour_or_album") || null,
      line("manufacturer") || null,
      line("exclusive_to") || null,
      limited ? Number(limited) : null,
      cleanText(input?.description, 3000) || null,
      cleanText(input?.notes, 3000) || null,
      creditName || null,
      creditType,
      creditUrl
    ]
  };
}

// Photos: the ids to keep, in order, and the ids to remove. Together they must be exactly
// the photos the item has now, so an out-of-date page can't remove anything by accident.
function cleanPhotos(input) {
  const order = input?.order;
  const remove = input?.remove;

  if (!Array.isArray(order) || !Array.isArray(remove)) return null;

  const ids = [...order, ...remove];
  if (!ids.length || ids.length > 100 || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) return null;

  return { order, remove, ids };
}

// Tags: the ids to keep on this item, plus brand new tags to create (name and colour).
async function saveTags(env, itemId, input) {
  const ids = Array.isArray(input?.ids) ? input.ids : [];
  const create = Array.isArray(input?.create) ? input.create : [];
  if (ids.length > 50 || create.length > 20) return { error: "That is too many tags." };

  const existing = (await env.DB.prepare("SELECT id, name FROM merchandise_tags").all()).results || [];
  const known = new Map(existing.map(tag => [String(tag.id), tag]));
  const chosen = [];

  for (const id of ids) {
    const tag = known.get(String(id));
    if (!tag) return { error: "One of those tags no longer exists. Refresh the page and try again." };
    if (!chosen.includes(tag.id)) chosen.push(tag.id);
  }

  const columns = (await env.DB.prepare("PRAGMA table_info(merchandise_tags)").all()).results || [];
  const idColumn = columns.find(column => column.name === "id");
  const numericId = !idColumn || /INT/i.test(idColumn.type || "");

  for (const entry of create) {
    const name = cleanText(entry?.name, 40).replace(/\s*\n+\s*/g, " ");
    const color = /^#[0-9a-f]{6}$/i.test(entry?.color || "") ? entry.color : "#deddd9";
    if (!name) continue;

    const match = existing.find(tag => String(tag.name).toLowerCase() === name.toLowerCase());
    if (match) {
      if (!chosen.includes(match.id)) chosen.push(match.id);
      continue;
    }

    let newId;
    if (numericId) {
      const result = await env.DB.prepare("INSERT INTO merchandise_tags (name, color) VALUES (?, ?)").bind(name, color).run();
      newId = result.meta?.last_row_id;
    } else {
      newId = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO merchandise_tags (id, name, color) VALUES (?, ?, ?)").bind(newId, name, color).run();
    }
    existing.push({ id: newId, name });
    chosen.push(newId);
  }

  const changes = [env.DB.prepare("DELETE FROM merchandise_tag_assignments WHERE merchandise_id = ?").bind(itemId)];
  for (const tagId of chosen) {
    changes.push(env.DB.prepare("INSERT INTO merchandise_tag_assignments (merchandise_id, tag_id) VALUES (?, ?)").bind(itemId, tagId));
  }
  await env.DB.batch(changes);
  return {};
}

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });

  const isAdmin = await adminFlag(request);

  if (request.method === "GET") {
    let tags = [];
    if (isAdmin) {
      try {
        tags = (await env.DB.prepare("SELECT id, name, color FROM merchandise_tags ORDER BY name COLLATE NOCASE").all()).results || [];
      } catch (error) {
        console.error("Could not load tags:", error);
      }
    }
    return Response.json({ admin: Boolean(isAdmin), tags }, { headers: { "Cache-Control": "no-store" } });
  }

  if (!isAdmin) return Response.json({ error: "Unauthorized" }, { status: 403 });
  if (request.method !== "PUT") return Response.json({ error: "Method not allowed" }, { status: 405 });

  try {
    const body = await request.json().catch(() => ({}));
    const itemId = String(body.merchandise_id || "").trim();
    const details = body.details !== undefined ? cleanDetails(body.details) : null;
    const hasPhotos = body.photos !== undefined;
    const photos = hasPhotos ? cleanPhotos(body.photos) : null;

    const hasTags = body.tags !== undefined;

    if (!itemId || (!details && !hasPhotos && !hasTags)) {
      return Response.json({ error: "Nothing to save." }, { status: 400 });
    }
    if (details?.error) return Response.json({ error: details.error }, { status: 400 });
    if (hasPhotos && !photos) {
      return Response.json({ error: "Could not read the photos. Refresh the page and try again." }, { status: 400 });
    }

    const item = await env.DB.prepare("SELECT id FROM merchandise WHERE id = ?").bind(itemId).first();
    if (!item) return Response.json({ error: "Item not found." }, { status: 404 });

    const changes = [];

    if (details) {
      changes.push(env.DB.prepare(`
        UPDATE merchandise SET
          name = ?, category = ?, subcategory = ?, authenticity = ?, release_year = ?,
          tour_or_album = ?, manufacturer = ?, exclusive_to = ?, limited_quantity = ?,
          description = ?, notes = ?,
          photo_credit_username = ?, photo_credit_type = ?, photo_credit_url = ?
        WHERE id = ?
      `).bind(...details.values, itemId));
    }

    if (photos) {
      const current = (await env.DB.prepare("SELECT id FROM merchandise_images WHERE merchandise_id = ?").bind(itemId).all()).results || [];

      if (current.length !== photos.ids.length || !current.every(image => photos.ids.includes(image.id))) {
        return Response.json({ error: "The photos changed since you opened this page. Refresh it and try again." }, { status: 409 });
      }

      // only the link to the photo goes; the file itself stays in the image library
      for (const id of photos.remove) {
        changes.push(env.DB.prepare("DELETE FROM merchandise_images WHERE id = ? AND merchandise_id = ?").bind(id, itemId));
      }
      photos.order.forEach((id, index) => {
        changes.push(env.DB.prepare("UPDATE merchandise_images SET sort_order = ? WHERE id = ? AND merchandise_id = ?").bind(index + 1, id, itemId));
      });
    }

    if (changes.length) await env.DB.batch(changes);

    if (hasTags) {
      const result = await saveTags(env, itemId, body.tags);
      if (result.error) return Response.json({ error: result.error }, { status: 400 });
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error("Merchandise item save error:", error);
    return Response.json({ error: "Could not save the changes." }, { status: 500 });
  }
}
