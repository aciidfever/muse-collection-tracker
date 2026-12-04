
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const releaseId = url.searchParams.get("release_id");

    if (!releaseId) {
      return Response.json(
        { error: "An album ID is required." },
        { status: 400 }
      );
    }

    const album = await env.DB.prepare(`
      SELECT id, title, release_date
      FROM releases
      WHERE id = ? AND category = ?
    `)
      .bind(releaseId, "Studio albums")
      .first();

    if (!album) {
      return Response.json(
        { error: "Album not found." },
        { status: 404 }
      );
    }

    const result = await env.DB.prepare(`
      SELECT
        id,
        release_id,
        format,
        edition_name,
        subcategory,
        region,
        catalog_number,
        notes
      FROM editions
      WHERE release_id = ?
      ORDER BY format, edition_name, region
    `)
      .bind(releaseId)
      .all();

    return Response.json({
      album,
      editions: result.results || []
    });

  } catch (error) {
    console.error("Could not load editions:", error);

    return Response.json(
      { error: "Could not load editions." },
      { status: 500 }
    );
  }
}
