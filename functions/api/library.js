// Books added with a site update. Each one is saved to the database the first time the library loads after the update,
// so it gets comments like every other item.
const NEW_ITEMS = [
  {
    id: "muse-guitar-songbook",
    name: "Muse: The Guitar Songbook",
    category: "Books",
    release_year: 2013,
    description: "A guitar tab book of Muse's best-known songs, published by Faber Music.",
    notes: null,
    image: { image_path: "images/library/muse-guitar-songbook/cover.jpg", caption: "Muse: The Guitar Songbook cover" }
  }
];

async function addNewItem(env, item) {
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO library_items (id, name, category, release_year, description, is_test) VALUES (?, ?, ?, ?, ?, 0)")
        .bind(item.id, item.name, item.category, item.release_year, item.description),
      env.DB.prepare("INSERT INTO library_images (library_item_id, image_path, caption, sort_order, device) VALUES (?, ?, ?, 1, 'desktop')")
        .bind(item.id, item.image.image_path, item.image.caption)
    ]);
  } catch (error) {
    // the item still shows this time, and saving is tried again on the next load
    console.error("LIBRARY ADD ITEM ERROR:", error);
  }
}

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

    for (const item of NEW_ITEMS) {
      if (items[item.id]) continue;
      await addNewItem(env, item);
      const { image, ...details } = item;
      items[item.id] = { ...details, images: [{ ...image, id: 0, sort_order: 1, device: "desktop" }] };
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
