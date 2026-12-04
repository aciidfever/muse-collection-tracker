
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);

    const editionId = url.searchParams.get("edition_id");
    const releaseId = url.searchParams.get("release_id");

    // Load one specific edition
    if (editionId) {
      const edition = await env.DB.prepare(`
        SELECT
          editions.id,
          editions.release_id,
          editions.format,
          editions.edition_name,
          editions.subcategory,
          editions.label,
          editions.region,
          editions.catalog_number,
          editions.notes,
          releases.title AS album_title,
          releases.release_date AS album_release_date
        FROM editions
        JOIN releases
          ON editions.release_id = releases.id
        WHERE editions.id = ?
      `)
        .bind(editionId)
        .first();

      if (!edition) {
        return Response.json(
          { error: "Edition not found." },
          { status: 404 }
        );
      }

      const imagesResult = await env.DB.prepare(`
        SELECT id, image_path, caption, sort_order
        FROM edition_images
        WHERE edition_id = ?
        ORDER BY sort_order, id
      `)
        .bind(editionId)
        .all();

      return Response.json({
        edition,
        images: imagesResult.results || []
      });
    }

    // Load all editions belonging to an album
    if (releaseId) {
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
          label,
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
    }

    return Response.json(
      { error: "An edition ID or album ID is required." },
      { status: 400 }
    );

  } catch (error) {
    console.error("Could not load editions:", error);

    return Response.json(
      { error: "Could not load editions." },
      { status: 500 }
    );
  }
}
