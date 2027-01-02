
import { isMiscAlbum, uploadCredits } from "../lib/misc-photos.js";

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category");
    const collectionId = url.searchParams.get("collection_id");

    // photo.html: one photo and the rest of its album
    const photoId = Number(url.searchParams.get("photo_id"));

    if (url.searchParams.has("photo_id")) {
      const photo = Number.isSafeInteger(photoId) && photoId > 0
        ? await env.DB.prepare("SELECT * FROM gallery_photos WHERE id = ?").bind(photoId).first()
        : null;

      if (!photo) {
        return Response.json({ error: "Photo not found." }, { status: 404 });
      }

      if (!photo.collection_id) {
        return Response.json({ collection: null, photos: [photo] });
      }

      const collection = await env.DB.prepare(
        "SELECT id, title, parent_id FROM gallery_collections WHERE id = ?"
      ).bind(photo.collection_id).first();

      const album = await env.DB.prepare(
        "SELECT * FROM gallery_photos WHERE collection_id = ? ORDER BY photo_date ASC, sort_order ASC, id ASC"
      ).bind(photo.collection_id).all();

      const photos = album.results || [];

      // photos in the Misc Photos section also say who uploaded them
      const misc = await isMiscAlbum(env, photo.collection_id);
      if (misc) {
        const credits = await uploadCredits(env, photo.collection_id);
        photos.forEach(item => { item.upload_credit = credits[item.id] || []; });
      }

      return Response.json({ collection, photos, misc });
    }

    // Load all collections, including their parent IDs
    const collectionsResult = await env.DB.prepare(`
      SELECT
        gallery_collections.id,
        gallery_collections.title,
        gallery_collections.description,
        gallery_collections.sort_order,
        gallery_collections.parent_id,
        (
          SELECT gallery_photos.image_url
          FROM gallery_photos
          WHERE gallery_photos.collection_id = gallery_collections.id
          ORDER BY gallery_photos.sort_order, gallery_photos.id
          LIMIT 1
        ) AS cover_image,
        (
          SELECT COUNT(*)
          FROM gallery_photos
          WHERE gallery_photos.collection_id = gallery_collections.id
        ) AS photo_count
      FROM gallery_collections
ORDER BY
  CAST(gallery_collections.title AS INTEGER) ASC,
  gallery_collections.sort_order ASC,
  gallery_collections.id ASC    `).all();

    // Load photos
    let query = `
      SELECT
        id,
        image_url,
        caption,
        category,
        photo_date,
        sort_order,
        collection_id
      FROM gallery_photos
    `;

    const conditions = [];
    const values = [];

    if (collectionId) {
      conditions.push("collection_id = ?");
      values.push(collectionId);
    }

    if (category && category !== "All") {
      conditions.push("category = ?");
      values.push(category);
    }

    if (conditions.length) {
      query += " WHERE " + conditions.join(" AND ");
    }

query += " ORDER BY photo_date ASC, sort_order ASC, id ASC";
    
    let statement = env.DB.prepare(query);

    if (values.length) {
      statement = statement.bind(...values);
    }

    const photosResult = await statement.all();

    return Response.json({
      collections: collectionsResult.results || [],
      photos: photosResult.results || []
    });

  } catch (error) {
    console.error("Could not load gallery:", error);

    return Response.json(
      {
        error: "Could not load gallery.",
        details: error?.message || String(error)
      },
      { status: 500 }
    );
  }
}
