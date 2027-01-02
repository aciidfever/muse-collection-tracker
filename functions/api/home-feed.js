import { adminOnlyAlbums } from "../lib/misc-photos.js";
// Public data for the home page: newest members, newest merch and today's gallery pictures.

function seededRandom(seed) {
  let a = 0;
  for (let i = 0; i < seed.length; i++) a = (a * 31 + seed.charCodeAt(i)) >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function onRequestGet({ env }) {
  try {
    const membersResult = await env.DB.prepare(`
      SELECT username, display_name, avatar_url
      FROM user_profiles
      WHERE is_public = 1
        AND username IS NOT NULL
        AND username != ''
      ORDER BY datetime(created_at) DESC, rowid DESC
      LIMIT 8
    `).all();

    const merchResult = await env.DB.prepare(`
      SELECT
        m.id,
        m.name,
        m.category,
        (
          SELECT image_path
          FROM merchandise_images
          WHERE merchandise_id = m.id
          ORDER BY sort_order, id
          LIMIT 1
        ) AS image
      FROM merchandise m
      ORDER BY m.id DESC
      LIMIT 8
    `).all();

    const photoResult = await env.DB.prepare(`
      SELECT id, image_url, caption, collection_id
      FROM gallery_photos
      ORDER BY id
    `).all();

    // Same pictures all day (UTC), a new selection every day.
    const today = new Date().toISOString().slice(0, 10);
    const random = seededRandom(today);
    const hidden = await adminOnlyAlbums(env);
    const photos = (photoResult.results || []).filter(photo => !hidden.has(Number(photo.collection_id)));

    for (let i = photos.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [photos[i], photos[j]] = [photos[j], photos[i]];
    }

    return Response.json(
      {
        members: membersResult.results || [],
        merch: merchResult.results || [],
        photos: photos.slice(0, 6)
      },
      { headers: { "Cache-Control": "public, max-age=300" } }
    );
  } catch (error) {
    console.error("Could not load home feed:", error);
    return Response.json({ error: "Could not load the home page feed." }, { status: 500 });
  }
}
