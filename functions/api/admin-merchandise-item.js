import { adminFlag } from "./admin-view.js";
import { readyMerchColumns } from "../lib/merch-columns.js";
import { cleanMerchImage } from "../../merch-image.js";

// EDIT ONE MERCHANDISE ITEM (admin only): its info and its photos.
// GET tells the pages whether to show the edit buttons. PUT saves the parts that are sent. POST adds a new item.
// DELETE removes an item for good; without "confirm" it only says how many members have it.

const cleanText = (value, max) =>
  String(value ?? "").replace(/[ \t]+/g, " ").trim().slice(0, max);

function cleanDetails(input) {
  const line = (key, max = 200) => cleanText(input?.[key], max).replace(/\s*\n+\s*/g, " ");
  const year = String(input?.release_year ?? "").trim();
  // a barcode is kept as typed, like "9 770028 636161 29"
  const barcode = line("barcode", 60);
  const limited = String(input?.limited_quantity ?? "").replace(/[,\s]/g, "");

  if (!line("name")) return { error: "Name can't be empty." };
  if (!line("category")) return { error: "Category can't be empty." };
  if (year && !/^(19|20)\d{2}$/.test(year)) return { error: "Release Year should look like 2009." };
  if (limited && !/^[1-9]\d{0,8}$/.test(limited)) return { error: "Limited to should be a number, like 500." };

  if (barcode && (!/^[0-9A-Za-z][0-9A-Za-z -]*$/.test(barcode) || barcode.replace(/[ -]/g, "").length < 6 || barcode.length > 40)) {
    return { error: "Barcode should be the numbers under the bars, like 9 770028 636161 29." };
  }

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
      creditUrl,
      barcode || null
    ]
  };
}

// A list of pictures (links or files in the project), or the first problem found.
function cleanImages(input, max = 20) {
  if (!Array.isArray(input)) return { error: "Could not read the pictures." };
  if (input.length > max) return { error: `Add up to ${max} pictures at a time.` };
  const paths = [];
  for (const entry of input) {
    const image = cleanMerchImage(entry);
    if (image.error) return image;
    paths.push(image.path);
  }
  return { paths };
}

// Photos: the ids to keep, in order, and the ids to remove. Together they must be exactly
// the photos the item has now, so an out-of-date page can't remove anything by accident.
// "add" is new pictures, placed in the order as "n0", "n1"...; "swap" is { photo id: new picture }.
function cleanPhotos(input) {
  const order = input?.order;
  const remove = input?.remove;
  const bad = { error: "Could not read the photos. Refresh the page and try again." };

  if (!Array.isArray(order) || !Array.isArray(remove)) return bad;

  const added = cleanImages(input.add ?? []);
  if (added.error) return added;

  const ids = [...order, ...remove].filter(Number.isInteger);
  const fresh = order.filter(entry => !Number.isInteger(entry));
  if (fresh.length !== added.paths.length || !added.paths.every((path, index) => fresh.includes("n" + index))) return bad;
  if (!remove.every(Number.isInteger) || new Set(ids).size !== ids.length || !(ids.length + fresh.length) || ids.length > 100) return bad;

  const swap = [];
  for (const [id, value] of Object.entries(input.swap || {})) {
    if (!order.includes(Number(id))) return bad;
    const image = cleanMerchImage(value);
    if (image.error) return image;
    swap.push([Number(id), image.path]);
  }

  return { order, remove, ids, add: added.paths, swap };
}

// ADD A NEW ITEM: its info, its pictures and its tags.
async function addItem(env, body) {
  const details = cleanDetails(body.details);
  if (details.error) return details;
  const images = cleanImages(body.images ?? []);
  if (images.error) return images;
  await readyMerchColumns(env);

  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const slug = details.values[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "item";
  let id = `new-${day}-${slug}`;
  for (let copy = 2; await env.DB.prepare("SELECT id FROM merchandise WHERE id = ?").bind(id).first(); copy++) id = `new-${day}-${slug}-${copy}`;

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO merchandise (
        name, category, subcategory, authenticity, release_year, tour_or_album, manufacturer, exclusive_to,
        limited_quantity, description, notes, photo_credit_username, photo_credit_type, photo_credit_url, barcode, id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(...details.values, id),
    ...images.paths.map((path, index) =>
      env.DB.prepare("INSERT INTO merchandise_images (merchandise_id, image_path, caption, sort_order) VALUES (?, ?, NULL, ?)").bind(id, path, index + 1))
  ]);
  return { id };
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

  if (request.method === "POST") {
    try {
      const result = await addItem(env, await request.json().catch(() => ({})));
      return Response.json(result.error ? { error: result.error } : { success: true, id: result.id }, { status: result.error ? 400 : 200 });
    } catch (error) {
      console.error("Merchandise item add error:", error);
      return Response.json({ error: "Could not add the item." }, { status: 500 });
    }
  }

  if (request.method === "DELETE") {
    try {
      const body = await request.json().catch(() => ({}));
      const id = String(body.merchandise_id || "").trim();
      const item = id && await env.DB.prepare("SELECT id, name FROM merchandise WHERE id = ?").bind(id).first();
      if (!item) return Response.json({ error: "Item not found." }, { status: 404 });

      if (body.confirm !== true) {
        const count = async table => (await env.DB.prepare(`SELECT COUNT(DISTINCT user_id) AS total FROM ${table} WHERE merchandise_id = ?`).bind(id).first())?.total || 0;
        return Response.json({ owned: await count("user_merchandise"), wanted: await count("user_wantlist") });
      }

      // everything that points at the item goes with it, all together or not at all.
      // The picture files themselves stay in the project.
      await env.DB.batch([
        ...["user_profile_showcase", "user_wantlist", "user_merchandise", "merchandise_tag_assignments", "merchandise_images"]
          .map(table => env.DB.prepare(`DELETE FROM ${table} WHERE merchandise_id = ?`).bind(id)),
        env.DB.prepare("DELETE FROM merchandise WHERE id = ?").bind(id)
      ]);
      return Response.json({ success: true });
    } catch (error) {
      console.error("Merchandise item delete error:", error);
      return Response.json({ error: "Could not delete the item. Nothing was removed." }, { status: 500 });
    }
  }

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
    if (photos?.error) return Response.json({ error: photos.error }, { status: 400 });

    const item = await env.DB.prepare("SELECT id FROM merchandise WHERE id = ?").bind(itemId).first();
    if (!item) return Response.json({ error: "Item not found." }, { status: 404 });

    const changes = [];

    if (details) {
      await readyMerchColumns(env);
      changes.push(env.DB.prepare(`
        UPDATE merchandise SET
          name = ?, category = ?, subcategory = ?, authenticity = ?, release_year = ?,
          tour_or_album = ?, manufacturer = ?, exclusive_to = ?, limited_quantity = ?,
          description = ?, notes = ?,
          photo_credit_username = ?, photo_credit_type = ?, photo_credit_url = ?, barcode = ?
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
      for (const [id, path] of photos.swap) {
        changes.push(env.DB.prepare("UPDATE merchandise_images SET image_path = ? WHERE id = ? AND merchandise_id = ?").bind(path, id, itemId));
      }
      photos.order.forEach((id, index) => {
        if (!Number.isInteger(id)) {
          changes.push(env.DB.prepare("INSERT INTO merchandise_images (merchandise_id, image_path, caption, sort_order) VALUES (?, ?, NULL, ?)").bind(itemId, photos.add[Number(id.slice(1))], index + 1));
          return;
        }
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
