
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category");

    let query = `
      SELECT
        id,
        image_url,
        caption,
        category,
        photo_date,
        sort_order
      FROM gallery_photos
    `;

    let statement;

    if (category && category !== "All") {
      query += `
        WHERE category = ?
      `;
      statement = env.DB.prepare(
        query + " ORDER BY sort_order, photo_date DESC, id DESC"
      ).bind(category);
    } else {
      statement = env.DB.prepare(
        query + " ORDER BY sort_order, photo_date DESC, id DESC"
      );
    }

    const result = await statement.all();

    return Response.json({
      photos: result.results || []
    });

  } catch (error) {
    console.error("Could not load gallery:", error);

    return Response.json(
      { error: "Could not load gallery photos." },
      { status: 500 }
    );
  }
}
