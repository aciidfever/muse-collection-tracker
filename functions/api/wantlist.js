
export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);

    const editions = await env.DB.prepare(`
      SELECT
        w.id AS wantlist_id,
        w.edition_id,
        w.notes,
        w.added_at,
        e.edition_name,
        e.format,
        e.region,
        e.catalog_number,
        e.edition_description,
        e.label,
        r.id AS release_id,
        r.title AS release_title,
        'edition' AS item_type
      FROM user_wantlist w
      JOIN editions e ON e.id = w.edition_id
      JOIN releases r ON r.id = e.release_id
      WHERE w.user_id = ?
      ORDER BY r.title COLLATE NOCASE, e.edition_name COLLATE NOCASE
    `).bind(userId).all();

    const merchandise = await env.DB.prepare(`
      SELECT
        w.id AS wantlist_id,
        w.merchandise_id,
        w.notes,
        w.added_at,
        m.name,
        m.category,
        m.subcategory,
        m.authenticity,
        m.description,
        m.release_year,
        m.tour_or_album,
        m.manufacturer,
        m.exclusive_to,
        m.limited_quantity,
        'merchandise' AS item_type
      FROM user_wantlist w
      JOIN merchandise m ON m.id = w.merchandise_id
      WHERE w.user_id = ?
      ORDER BY m.name COLLATE NOCASE
    `).bind(userId).all();

    const merchandiseItems = merchandise.results || [];

    for (const item of merchandiseItems) {
      const imageResult = await env.DB.prepare(`
        SELECT image_path, caption, sort_order
        FROM merchandise_images
        WHERE merchandise_id = ?
        ORDER BY sort_order ASC, id ASC
      `).bind(item.merchandise_id).all();

      item.images = imageResult.results || [];
    }

    return Response.json({
      authenticated: true,
      wantlist: [
        ...(editions.results || []),
        ...merchandiseItems
      ]
    });

  } catch (error) {
    return errorResponse(error, "Could not load your Wantlist.");
  }
}
