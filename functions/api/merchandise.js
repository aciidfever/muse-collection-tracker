
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);

    const category = url.searchParams.get("category");
    const subcategory = url.searchParams.get("subcategory");

    // GET MERCHANDISE SUBCATEGORIES
    const subcategoryResult = await env.DB.prepare(`
      SELECT
        id,
        name,
        category
      FROM merchandise_subcategories
      WHERE category != 'Main'
      ORDER BY
        CASE category
          WHEN 'Shirts' THEN 1
          WHEN 'Jackets' THEN 2
          WHEN 'Hats' THEN 3
          WHEN 'Accessories' THEN 4
          WHEN 'Collectibles' THEN 5
          WHEN 'Books & Magazines' THEN 6
          WHEN 'Posters' THEN 7
          WHEN 'Other' THEN 8
          ELSE 9
        END,
        name COLLATE NOCASE
    `).all();

    // GET MERCHANDISE ITEMS
    let query = `
      SELECT
        id,
        name,
        category,
        subcategory,
        authenticity,
        description,
        release_year,
        tour_or_album,
        manufacturer,
        exclusive_to,
        limited_quantity,
        notes,
        photo_credit_username,
        photo_credit_type,
        photo_credit_url
      FROM merchandise
    `;

    const conditions = [];
    const bindings = [];

    if (category && category !== "All") {
      conditions.push("category = ?");
      bindings.push(category);
    }

    if (subcategory && subcategory !== "All") {
      conditions.push("subcategory = ?");
      bindings.push(subcategory);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }

    query += ` ORDER BY name COLLATE NOCASE`;

    // rowid is the order items were added, so the page can show the newest first
    let result;
    try {
      result = await env.DB
        .prepare(query.replace("SELECT\n        id,", "SELECT\n        rowid AS added_order,\n        id,"))
        .bind(...bindings)
        .all();
    } catch (error) {
      result = await env.DB
        .prepare(query)
        .bind(...bindings)
        .all();
    }

    // GET IMAGES AND TAGS FOR EACH ITEM
    const merchandise = await Promise.all(
      (result.results || []).map(async item => {
        const [images, tags] = await Promise.all([
          env.DB.prepare(`
            SELECT
              id,
              image_path,
              caption,
              sort_order
            FROM merchandise_images
            WHERE merchandise_id = ?
            ORDER BY sort_order, id
          `)
            .bind(item.id)
            .all(),

          env.DB.prepare(`
            SELECT
              t.id,
              t.name,
              t.color
            FROM merchandise_tag_assignments a
            JOIN merchandise_tags t
              ON t.id = a.tag_id
            WHERE a.merchandise_id = ?
            ORDER BY t.name COLLATE NOCASE
          `)
            .bind(item.id)
            .all()
        ]);

        return {
          ...item,
          images: images.results || [],
          tags: tags.results || []
        };
      })
    );

    // RETURN ITEMS AND SUBCATEGORIES
    return Response.json({
      merchandise,
      subcategories: subcategoryResult.results || []
    });

  } catch (error) {
    console.error("Could not load merchandise:", error);

    return new Response(
      JSON.stringify({
        error: "Unable to load merchandise.",
        details: error.message
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  }
}
