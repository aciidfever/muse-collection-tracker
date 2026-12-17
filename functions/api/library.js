
export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(`
      SELECT
        library_items.id,
        library_items.name,
        library_items.category,
        library_items.release_year,
        library_items.description,
        library_items.notes,
        library_images.id AS image_id,
        library_images.image_path,
        library_images.caption,
        library_images.sort_order,
        library_images.device
      FROM library_items
      LEFT JOIN library_images
        ON library_items.id = library_images.library_item_id
      WHERE library_items.is_test = 0
      ORDER BY
        CASE library_items.category
          WHEN 'Books' THEN 1
          WHEN 'Magazines' THEN 2
          WHEN 'Tour Programmes' THEN 3
          ELSE 4
        END,
        library_items.name,
        CASE library_images.device
          WHEN 'desktop' THEN 1
          WHEN 'mobile' THEN 2
          ELSE 3
        END,
        library_images.sort_order
    `).all();

    const items = {};

    for (const row of result.results || []) {
      if (!items[row.id]) {
        items[row.id] = {
          id: row.id,
          name: row.name,
          category: row.category,
          release_year: row.release_year,
          description: row.description,
          notes: row.notes,
          images: []
        };
      }

      if (row.image_id) {
        items[row.id].images.push({
          id: row.image_id,
          image_path: row.image_path,
          caption: row.caption,
          sort_order: row.sort_order,
          device: row.device || "desktop"
        });
      }
    }

    return Response.json({
      items: Object.values(items)
    });

  } catch (error) {
    return Response.json({
      error: "Failed to load library items.",
      details: error.message
    }, { status: 500 });
  }
}
