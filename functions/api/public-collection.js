import { adminFlag } from "./admin-view.js";

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    if (!username) {
      return Response.json(
        { error: "A username is required." },
        { status: 400 }
      );
    }

    // Only allow collections belonging to public profiles.
    const profile = await env.DB.prepare(`
      SELECT user_id, username, is_public
      FROM user_profiles
      WHERE username = ? COLLATE NOCASE
    `).bind(username).first();

    const isAdmin = await adminFlag(request);

    if (!profile || (Number(profile.is_public) !== 1 && !isAdmin)) {
      return Response.json(
        { error: "This profile is private or does not exist." },
        { status: 404 }
      );
    }

    // Load owned music editions.
    const musicResult = await env.DB.prepare(`
      SELECT
        uc.edition_id,
        uc.quantity,
        uc.added_at,
        e.release_id,
        e.format,
        e.edition_name,
        e.edition_description,
        e.region,
        e.catalog_number,
        r.title AS release_title,
        r.category AS release_category,
        CASE
          WHEN r.id = 'will-of-the-people'
          THEN 'images/wotp.jpg'
          ELSE 'images/' || r.id || '.jpg'
        END AS release_image
      FROM user_collection uc
      JOIN editions e ON e.id = uc.edition_id
      JOIN releases r ON r.id = e.release_id
      WHERE uc.user_id = ?
      ORDER BY r.title, e.format, e.edition_name
    `).bind(profile.user_id).all();

    // Load owned merchandise.
    const merchandiseResult = await env.DB.prepare(`
      SELECT
        um.merchandise_id,
        um.quantity,
        m.name,
        m.category,
        m.subcategory,
        m.authenticity,
        m.description,
        m.release_year,
        m.tour_or_album,
        (
          SELECT mi.image_path
          FROM merchandise_images mi
          WHERE mi.merchandise_id = m.id
          ORDER BY mi.sort_order, mi.id
          LIMIT 1
        ) AS image
      FROM user_merchandise um
      JOIN merchandise m ON m.id = um.merchandise_id
      WHERE um.user_id = ?
      ORDER BY m.category, m.name
    `).bind(profile.user_id).all();

    return Response.json({
      username: profile.username,
      music: musicResult.results || [],
      merchandise: merchandiseResult.results || []
    });

  } catch (error) {
    console.error("Public collection error:", error);

    return Response.json(
      { error: "Unable to load this collection." },
      { status: 500 }
    );
  }
}
