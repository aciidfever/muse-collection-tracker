
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category");

    if (!category) {
      return Response.json(
        { error: "A collection category is required." },
        { status: 400 }
      );
    }

    const result = await env.DB.prepare(`
      SELECT
        id,
        title,
        category,
        release_date,
        subcategory
      FROM releases
      WHERE category = ?
      ORDER BY release_date ASC, title ASC
    `)
      .bind(category)
      .all();

    return Response.json(result.results || []);

  } catch (error) {
    console.error("Could not load releases:", error);

    return Response.json(
      { error: "Could not load releases." },
      { status: 500 }
    );
  }
}
