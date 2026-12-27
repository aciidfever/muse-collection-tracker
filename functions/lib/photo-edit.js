// Saving what the photo editor (/photo-editor.js) sends. Used for merchandise items and for editions of albums and singles.
import { cleanMerchImage } from "../../merch-image.js";

// A list of pictures (links or files in the project), or the first problem found.
export function cleanImages(input, max = 20) {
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
// the photos it has now, so an out-of-date page can't remove anything by accident.
// "add" is new pictures, placed in the order as "n0", "n1"...; "swap" is { photo id: new picture }.
export function cleanPhotos(input) {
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

// the database changes for those photos, or the reason they can't be made
export async function photoChanges(env, table, ownerColumn, ownerId, photos) {
  const current = (await env.DB.prepare(`SELECT id FROM ${table} WHERE ${ownerColumn} = ?`).bind(ownerId).all()).results || [];

  if (current.length !== photos.ids.length || !current.every(image => photos.ids.includes(image.id))) {
    return { error: "The photos changed since you opened this page. Refresh it and try again." };
  }

  const changes = [];
  // only the link to the photo goes; the file itself stays in the image library
  for (const id of photos.remove) {
    changes.push(env.DB.prepare(`DELETE FROM ${table} WHERE id = ? AND ${ownerColumn} = ?`).bind(id, ownerId));
  }
  for (const [id, path] of photos.swap) {
    changes.push(env.DB.prepare(`UPDATE ${table} SET image_path = ? WHERE id = ? AND ${ownerColumn} = ?`).bind(path, id, ownerId));
  }
  photos.order.forEach((id, index) => {
    changes.push(Number.isInteger(id)
      ? env.DB.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ? AND ${ownerColumn} = ?`).bind(index + 1, id, ownerId)
      : env.DB.prepare(`INSERT INTO ${table} (${ownerColumn}, image_path, caption, sort_order) VALUES (?, ?, NULL, ?)`).bind(ownerId, photos.add[Number(id.slice(1))], index + 1));
  });
  return { changes };
}
