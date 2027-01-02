import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/admins.js";
import { cleanCredits } from "../lib/credits.js";
import { CREATE_CREDITS, MISC } from "../lib/misc-photos.js";

// MOVE GALLERY PHOTOS TO ANOTHER ALBUM (admin only). PUT { photo_ids: [1, 2], collection_id: 5 }
// SET WHO UPLOADED PHOTOS, only in the Misc Photos section. PUT { photo_ids: [1, 2], upload_credit: [{ name, type, url }] }; an empty list removes it
// Comments and reactions belong to the photo itself, so they move along with it.
const fail = (error, status) => Response.json({ error }, { status });

export async function onRequestPut({ request, env }) {
  let userId = null;
  try { userId = await getUserId(request); } catch {}
  if (!isAdmin(userId)) return fail("Only admins can change gallery photos.", 403);

  try {
    const body = await request.json().catch(() => ({}));
    const ids = Array.isArray(body.photo_ids) ? [...new Set(body.photo_ids.map(Number))] : [];
    const target = Number(body.collection_id);

    if (!ids.length || ids.length > 200 || !ids.every(id => Number.isSafeInteger(id) && id > 0)) return fail("Pick between 1 and 200 photos.", 400);

    if (body.upload_credit !== undefined) {
      const { credits, error } = cleanCredits(body.upload_credit);
      if (error) return fail(error, 400);

      const list = JSON.stringify(ids);
      const found = await env.DB.prepare(
        `${MISC} SELECT COUNT(*) AS total FROM gallery_photos WHERE id IN (SELECT value FROM json_each(?)) AND collection_id IN (SELECT id FROM misc)`
      ).bind(list).first();
      if (Number(found?.total) !== ids.length) return fail("Only photos in Misc Photos can have an upload credit.", 400);

      await env.DB.batch([
        env.DB.prepare(CREATE_CREDITS),
        credits.length
          ? env.DB.prepare("INSERT OR REPLACE INTO gallery_upload_credits (photo_id, credits) SELECT value, ? FROM json_each(?)").bind(JSON.stringify(credits), list)
          : env.DB.prepare("DELETE FROM gallery_upload_credits WHERE photo_id IN (SELECT value FROM json_each(?))").bind(list)
      ]);
      return Response.json({ success: true, upload_credit: credits });
    }

    if (!Number.isSafeInteger(target) || target < 1) return fail("Pick an album.", 400);

    const album = await env.DB.prepare("SELECT id, title FROM gallery_collections WHERE id = ?").bind(target).first();
    if (!album) return fail("That album could not be found.", 404);

    // photos in an album that holds other albums would never be shown
    const inside = await env.DB.prepare("SELECT id FROM gallery_collections WHERE parent_id = ? LIMIT 1").bind(target).first();
    if (inside) return fail("Photos can't go straight into an album that has other albums inside. Pick one of the albums in it.", 400);

    const result = await env.DB.prepare(
      "UPDATE gallery_photos SET collection_id = ? WHERE id IN (SELECT value FROM json_each(?))"
    ).bind(target, JSON.stringify(ids)).run();

    return Response.json({ success: true, moved: result.meta?.changes ?? ids.length, collection: album });
  } catch (error) {
    console.error("Could not move photos:", error);
    return fail("That could not be saved. Please try again.", 500);
  }
}
