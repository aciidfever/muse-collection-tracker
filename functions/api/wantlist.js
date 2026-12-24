
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function verifyClerkToken(token, expectedOrigin) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");

  const header = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[0]))
  );

  const claims = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[1]))
  );

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid token algorithm");
  }

  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error("Could not load signing keys");

  const jwks = await response.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);

  if (!jwk) throw new Error("Signing key not found");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["verify"]
  );

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeBase64Url(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  );

  const now = Math.floor(Date.now() / 1000);

  if (
    !valid ||
    claims.iss !== CLERK_ISSUER ||
    !claims.sub ||
    !claims.exp ||
    claims.exp <= now ||
    (claims.nbf && claims.nbf > now) ||
    (claims.azp && claims.azp !== expectedOrigin)
  ) {
    throw new Error("Authentication failed");
  }

  return claims.sub;
}

async function getUserId(request) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) throw new Error("Please sign in first.");

  return verifyClerkToken(token, new URL(request.url).origin);
}

function handleError(error, message) {
  console.error(message, error);

  const unauthenticated = error.message === "Please sign in first.";

  return Response.json(
    {
      error: unauthenticated
        ? error.message
        : message
    },
    {
      status: unauthenticated ? 401 : 500
    }
  );
}

// LOAD WANTLIST
export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);

    const editions = await env.DB.prepare(`
      SELECT
        w.id AS wantlist_id,
        w.edition_id,
        w.notes,
        w.added_at,
        e.edition_name,
        e.format,
        e.region,
        e.catalog_number,
        e.edition_description,
        e.subcategory,
        e.label,
        r.id AS release_id,
        r.title AS release_title,
        r.category AS release_category,
        r.subcategory AS release_type,
        CASE
          WHEN r.id = 'will-of-the-people' THEN 'images/wotp.jpg'
          ELSE 'images/' || r.id || '.jpg'
        END AS release_image,
        'edition' AS item_type
      FROM user_wantlist w
      JOIN editions e ON e.id = w.edition_id
      JOIN releases r ON r.id = e.release_id
      WHERE w.user_id = ?
      ORDER BY r.title COLLATE NOCASE, e.edition_name COLLATE NOCASE
    `).bind(userId).all();

    const merchandise = await env.DB.prepare(`
      SELECT
        w.id AS wantlist_id,
        w.merchandise_id,
        w.notes,
        w.added_at,
        m.name,
        m.category,
        m.subcategory,
        m.authenticity,
        m.description,
        m.release_year,
        m.tour_or_album,
        m.manufacturer,
        m.exclusive_to,
        m.limited_quantity,
        'merchandise' AS item_type
      FROM user_wantlist w
      JOIN merchandise m ON m.id = w.merchandise_id
      WHERE w.user_id = ?
      ORDER BY m.name COLLATE NOCASE
    `).bind(userId).all();

    const merchandiseItems = merchandise.results || [];

    for (const item of merchandiseItems) {
      const imageResult = await env.DB.prepare(`
        SELECT image_path, caption, sort_order
        FROM merchandise_images
        WHERE merchandise_id = ?
        ORDER BY sort_order ASC, id ASC
      `).bind(item.merchandise_id).all();

      item.images = imageResult.results || [];
    }

    return Response.json({
      authenticated: true,
      wantlist: [
        ...(editions.results || []),
        ...merchandiseItems
      ]
    });

  } catch (error) {
    return handleError(error, "Could not load your Wantlist.");
  }
}

// ADD ITEM TO WANTLIST
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id;
    const merchandiseId = body.merchandise_id;

    const validEdition =
      typeof editionId === "string" &&
      editionId.trim() &&
      editionId.length <= 100;

    const validMerchandise =
      typeof merchandiseId === "string" &&
      merchandiseId.trim() &&
      merchandiseId.length <= 100;

    if (Boolean(validEdition) === Boolean(validMerchandise)) {
      return Response.json(
        { error: "Please select one valid item." },
        { status: 400 }
      );
    }

    const notes = body.notes ?? "";

    if (typeof notes !== "string" || notes.length > 1000) {
      return Response.json(
        { error: "Invalid notes." },
        { status: 400 }
      );
    }

    if (validEdition) {
      const item = await env.DB.prepare(
        "SELECT id FROM editions WHERE id = ?"
      ).bind(editionId).first();

      if (!item) {
        return Response.json(
          { error: "Edition not found." },
          { status: 404 }
        );
      }

      await env.DB.prepare(`
        INSERT OR IGNORE INTO user_wantlist
          (user_id, edition_id, notes)
        VALUES (?, ?, ?)
      `).bind(userId, editionId, notes).run();

    } else {
      const item = await env.DB.prepare(
        "SELECT id FROM merchandise WHERE id = ?"
      ).bind(merchandiseId).first();

      if (!item) {
        return Response.json(
          { error: "Merchandise item not found." },
          { status: 404 }
        );
      }

      await env.DB.prepare(`
        INSERT OR IGNORE INTO user_wantlist
          (user_id, merchandise_id, notes)
        VALUES (?, ?, ?)
      `).bind(userId, merchandiseId, notes).run();
    }

    return Response.json({
      success: true,
      message: "Item added to your Wantlist."
    });

  } catch (error) {
    return handleError(error, "Could not add item to your Wantlist.");
  }
}

// REMOVE ITEM OR MOVE IT TO COLLECTION
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id;
    const merchandiseId = body.merchandise_id;

    const validEdition =
      typeof editionId === "string" &&
      editionId.trim() &&
      editionId.length <= 100;

    const validMerchandise =
      typeof merchandiseId === "string" &&
      merchandiseId.trim() &&
      merchandiseId.length <= 100;

    if (Boolean(validEdition) === Boolean(validMerchandise)) {
      return Response.json(
        { error: "Please select one valid item." },
        { status: 400 }
      );
    }

    const moveToCollection = body.move_to_collection === true;

    if (validEdition) {
      const item = await env.DB.prepare(`
        SELECT id FROM user_wantlist
        WHERE user_id = ? AND edition_id = ?
      `).bind(userId, editionId).first();

      if (!item) {
        return Response.json(
          { error: "Wantlist item not found." },
          { status: 404 }
        );
      }

      if (moveToCollection) {
        await env.DB.prepare(`
          INSERT OR IGNORE INTO user_collection
            (user_id, edition_id)
          VALUES (?, ?)
        `).bind(userId, editionId).run();
      }

      await env.DB.prepare(`
        DELETE FROM user_wantlist
        WHERE user_id = ? AND edition_id = ?
      `).bind(userId, editionId).run();

    } else {
      const item = await env.DB.prepare(`
        SELECT id FROM user_wantlist
        WHERE user_id = ? AND merchandise_id = ?
      `).bind(userId, merchandiseId).first();

      if (!item) {
        return Response.json(
          { error: "Wantlist item not found." },
          { status: 404 }
        );
      }

      if (moveToCollection) {
        await env.DB.prepare(`
          INSERT OR IGNORE INTO user_merchandise
            (user_id, merchandise_id, quantity)
          VALUES (?, ?, 1)
        `).bind(userId, merchandiseId).run();
      }

      await env.DB.prepare(`
        DELETE FROM user_wantlist
        WHERE user_id = ? AND merchandise_id = ?
      `).bind(userId, merchandiseId).run();
    }

    return Response.json({
      success: true,
      message: moveToCollection
        ? "Item moved to My Collection."
        : "Item removed from your Wantlist."
    });

  } catch (error) {
    return handleError(error, "Could not update your Wantlist.");
  }
}
