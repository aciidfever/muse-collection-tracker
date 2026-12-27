import { readyMerchColumns } from "../lib/merch-columns.js";
import { addMagazineMerch } from "../lib/magazine-merch.js";
import { addMagazineBarcodes } from "../lib/magazine-barcodes.js";


export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);

    await addMagazineMerch(env);
    let barcode = true;
    try {
      await readyMerchColumns(env);
      await addMagazineBarcodes(env);
    } catch (error) {
      barcode = false; // the page still loads, just without barcodes
      console.error("Could not add the barcode column:", error);
    }

    const category = url.searchParams.get("category");
    const subcategory = url.searchParams.get("subcategory");
    const itemId = url.searchParams.get("id");

    // GET MERCHANDISE SUBCATEGORIES
    const subcategoryPromise = itemId ? Promise.resolve({ results: [] }) : env.DB.prepare(`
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
        ${barcode ? "barcode," : ""}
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

    if (itemId) {
      conditions.push("id = ?");
      bindings.push(itemId);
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

    // GET ALL THE IMAGES AND TAGS IN TWO QUERIES (not two per item, which was slow)
    const rows = result.results || [];
    const oneItem = rows.length === 1 && itemId ? rows[0].id : null;

    const [imageResult, tagResult] = await Promise.all([
      env.DB.prepare(`
        SELECT merchandise_id, id, image_path, caption, sort_order
        FROM merchandise_images
        ${oneItem ? "WHERE merchandise_id = ?" : ""}
        ORDER BY sort_order, id
      `).bind(...(oneItem ? [oneItem] : [])).all(),

      env.DB.prepare(`
        SELECT a.merchandise_id, t.id, t.name, t.color
        FROM merchandise_tag_assignments a
        JOIN merchandise_tags t
          ON t.id = a.tag_id
        ${oneItem ? "WHERE a.merchandise_id = ?" : ""}
        ORDER BY t.name COLLATE NOCASE
      `).bind(...(oneItem ? [oneItem] : [])).all()
    ]);

    const imagesByItem = new Map();
    for (const { merchandise_id, ...image } of imageResult.results || []) {
      if (!imagesByItem.has(merchandise_id)) imagesByItem.set(merchandise_id, []);
      imagesByItem.get(merchandise_id).push(image);
    }

    const tagsByItem = new Map();
    for (const { merchandise_id, ...tag } of tagResult.results || []) {
      if (!tagsByItem.has(merchandise_id)) tagsByItem.set(merchandise_id, []);
      tagsByItem.get(merchandise_id).push(tag);
    }

    const merchandise = rows.map(item => ({
      ...item,
      images: imagesByItem.get(item.id) || [],
      tags: tagsByItem.get(item.id) || []
    }));

    // RETURN ITEMS AND SUBCATEGORIES
    return Response.json({
      merchandise,
      subcategories: (await subcategoryPromise).results || []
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
