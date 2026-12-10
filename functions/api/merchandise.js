
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category");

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
        notes
      FROM merchandise
    `;

    const bindings = [];

    if (category && category !== "All") {
      query += ` WHERE category = ?`;
      bindings.push(category);
    }

    query += ` ORDER BY name COLLATE NOCASE`;

    const result = await env.DB
      .prepare(query)
      .bind(...bindings)
      .all();

    const merchandise = await Promise.all(
      (result.results || []).map(async item => {
        const images = await env.DB.prepare(`
          SELECT id, image_path, caption, sort_order
          FROM merchandise_images
          WHERE merchandise_id = ?
          ORDER BY sort_order, id
        `)
          .bind(item.id)
          .all();

        return {
          ...item,
          images: images.results || []
        };
      })
    );

    return Response.json(merchandise);

  } catch (error) {
    console.error("Could not load merchandise:", error);

    return Response.json(
      { error: "Unable to load merchandise." },
      { status: 500 }
    );
  }
}
