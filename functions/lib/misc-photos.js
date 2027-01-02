// UPLOAD CREDITS: who shared each photo in the gallery's Misc Photos section. Only photos in that section have one.
// Credits are saved per photo as a list of { name, type, url } (see credits.js), in a table made with the first save.
export const CREATE_CREDITS = "CREATE TABLE IF NOT EXISTS gallery_upload_credits (photo_id INTEGER PRIMARY KEY, credits TEXT NOT NULL)";

// "misc" = every album inside the top-level collection titled Misc Photos
export const MISC = `WITH RECURSIVE misc(id) AS (
  SELECT id FROM gallery_collections WHERE parent_id IS NULL AND LOWER(TRIM(title)) = 'misc photos'
  UNION SELECT c.id FROM gallery_collections c JOIN misc ON c.parent_id = misc.id
)`;

export const isMiscAlbum = async (env, albumId) =>
  Boolean(await env.DB.prepare(`${MISC} SELECT id FROM misc WHERE id = ?`).bind(albumId).first());

// { photo id: credits } for an album
export async function uploadCredits(env, albumId) {
  try {
    const rows = await env.DB.prepare(
      "SELECT u.photo_id, u.credits FROM gallery_upload_credits u JOIN gallery_photos p ON p.id = u.photo_id WHERE p.collection_id = ?"
    ).bind(albumId).all();
    return Object.fromEntries((rows.results || []).map(row => [row.photo_id, JSON.parse(row.credits)]));
  } catch (error) {
    if (!/no such table/i.test(error.message)) console.error("Could not read the upload credits:", error);
    return {};
  }
}

// ADMIN-ONLY ALBUMS: an album titled "Unsure" in Misc Photos (and anything inside it) is only ever sent to admins.
// Gives the ids of those albums. If this can't be read the gallery fails to load, rather than showing them.
export async function adminOnlyAlbums(env) {
  const rows = await env.DB.prepare(`${MISC}, hidden(id) AS (
    SELECT c.id FROM gallery_collections c JOIN misc ON misc.id = c.id WHERE LOWER(TRIM(c.title)) = 'unsure'
    UNION SELECT c.id FROM gallery_collections c JOIN hidden ON c.parent_id = hidden.id
  ) SELECT id FROM hidden`).all();
  return new Set((rows.results || []).map(row => Number(row.id)));
}
