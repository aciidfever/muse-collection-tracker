
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);

    const editionId = url.searchParams.get("edition_id");
    const releaseId = url.searchParams.get("release_id");
    const subcategoryId = url.searchParams.get("subcategory_id");

    async function getEditionSubcategories(id) {
      const result = await env.DB.prepare(`
        SELECT
          subcategories.id,
          subcategories.name,
          subcategories.category
        FROM edition_subcategories
        JOIN subcategories
          ON edition_subcategories.subcategory_id = subcategories.id
        WHERE edition_subcategories.edition_id = ?
        ORDER BY subcategories.category, subcategories.name
      `)
        .bind(id)
        .all();

      return result.results || [];
    }

    async function getEditionImages(id) {
      const result = await env.DB.prepare(`
        SELECT id, image_path, caption, sort_order
        FROM edition_images
        WHERE edition_id = ?
        ORDER BY sort_order, id
      `)
        .bind(id)
        .all();

      return result.results || [];
    }

    // The saved songs and times, or null when only the notes have them
    async function getEditionTracks(id) {
      try {
        const row = await env.DB.prepare(
          "SELECT tracks FROM edition_tracklists WHERE edition_id = ?"
        ).bind(id).first();

        const tracks = row ? JSON.parse(row.tracks) : null;
        return Array.isArray(tracks) ? tracks : null;
      } catch {
        return null; // no tracklists have been saved yet
      }
    }

    // Who to thank for the photos
    async function getPhotoCredit(id) {
      try {
        const row = await env.DB.prepare(
          "SELECT credits FROM edition_photo_credits WHERE edition_id = ?"
        ).bind(id).first();

        const credits = row ? JSON.parse(row.credits) : [];
        return Array.isArray(credits) ? credits : [];
      } catch {
        return []; // no credits have been saved yet
      }
    }

    // Load one specific edition
    if (editionId) {
      const edition = await env.DB.prepare(`
        SELECT
          editions.id,
          editions.release_id,
          editions.format,
          editions.edition_name,
          editions.edition_description,
          editions.limited_quantity,
          editions.exclusive_to,
          editions.subcategory,
          editions.label,
          editions.region,
          editions.catalog_number,
          editions.notes,
          releases.title AS album_title,
          releases.release_date AS album_release_date,
          releases.release_year AS release_year,
          releases.category AS release_category,
          releases.subcategory AS release_type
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

      edition.subcategories =
        await getEditionSubcategories(editionId);

      edition.tracks = await getEditionTracks(editionId);
      edition.photo_credit = await getPhotoCredit(editionId);

      const images = await getEditionImages(editionId);

      return Response.json({
        edition,
        images
      });
    }

    // Load all editions belonging to an album
    if (releaseId) {
      const album = await env.DB.prepare(`
  SELECT id, title, release_date, category, subcategory
  FROM releases
  WHERE id = ?
`)
  .bind(releaseId)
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
          edition_description,
          limited_quantity,
          exclusive_to,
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

      const editions = await Promise.all(
        (result.results || []).map(async (edition) => ({
          ...edition,
          subcategories:
            await getEditionSubcategories(edition.id),
          images:
            await getEditionImages(edition.id)
        }))
      );

      return Response.json({
        album,
        editions
      });
    }

    // Load all editions belonging to a subcategory
    if (subcategoryId) {
      const result = await env.DB.prepare(`
        SELECT
          editions.id,
          editions.release_id,
          editions.format,
          editions.edition_name,
          editions.edition_description,
          editions.limited_quantity,
          editions.exclusive_to,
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
        WHERE EXISTS (
          SELECT 1
          FROM edition_subcategories
          WHERE edition_subcategories.edition_id = editions.id
            AND edition_subcategories.subcategory_id = ?
        )
        ORDER BY releases.title, editions.format, editions.region
      `)
        .bind(subcategoryId)
        .all();

      const editions = await Promise.all(
        (result.results || []).map(async (edition) => ({
          ...edition,
          subcategories:
            await getEditionSubcategories(edition.id),
          images:
            await getEditionImages(edition.id)
        }))
      );

      return Response.json({
        subcategory: subcategoryId,
        editions
      });
    }

    return Response.json(
      {
        error: "An edition ID, album ID or subcategory ID is required."
      },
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
