// Every unofficial edition in the archive, for the Unofficials page.
// Nothing is copied: fakes and bootlegs of real releases are the same edition as on that
// release's own page, so Own, Want, photos and details always match in both places.
// Releases that only exist as unofficials have the category "Unofficials".
import { adminFlag } from "./admin-view.js";

// set to false to open the page to everyone
const ADMIN_ONLY = false;

const IS_UNOFFICIAL = `(
  releases.category = 'Unofficials'
  OR editions.subcategory LIKE '%unofficial%'
  OR editions.edition_name LIKE '%unofficial%'
  OR editions.edition_description LIKE '%unofficial%'
)`;

export async function onRequestGet({ request, env }) {
  try {
    if (ADMIN_ONLY && !(await adminFlag(request))) {
      return Response.json({ error: "This page is not open yet." }, { status: 403 });
    }

    const [editions, images] = await Promise.all([
      env.DB.prepare(`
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
          releases.category AS release_category,
          releases.subcategory AS release_type
        FROM editions
        JOIN releases ON editions.release_id = releases.id
        WHERE ${IS_UNOFFICIAL}
        ORDER BY releases.release_date, releases.title, editions.format, editions.region
      `).all(),
      env.DB.prepare(`
        SELECT edition_images.edition_id, edition_images.image_path, edition_images.sort_order
        FROM edition_images
        JOIN editions ON edition_images.edition_id = editions.id
        JOIN releases ON editions.release_id = releases.id
        WHERE ${IS_UNOFFICIAL}
        ORDER BY edition_images.sort_order, edition_images.id
      `).all()
    ]);

    return Response.json({
      editions: (editions.results || []).map(edition => ({
        ...edition,
        images: (images.results || []).filter(image => image.edition_id === edition.id)
      }))
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load unofficials:", error);

    return Response.json(
      { error: "Could not load the unofficials." },
      { status: 500 }
    );
  }
}
