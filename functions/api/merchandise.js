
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

    return Response.json(result.results);

  } catch (error) {
    return Response.json(
      { error: "Unable to load merchandise." },
      { status: 500 }
    );
  }
}
