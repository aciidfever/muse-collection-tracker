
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

  if (!token) {
    throw new Error("Please sign in first.");
  }

  return verifyClerkToken(token, new URL(request.url).origin);
}

function errorResponse(error, message) {
  const authError = [
    "Please sign in first.",
    "Invalid token",
    "Invalid token algorithm",
    "Could not load signing keys",
    "Signing key not found",
    "Authentication failed"
  ].includes(error.message);

  console.error("Wantlist API error:", error);

  return Response.json(
    {
      error: authError
        ? "Please sign in again."
        : message
    },
    {
      status: authError ? 401 : 500
    }
  );
}

// LOAD THE SIGNED-IN USER'S WANTLIST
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
        e.label,
        r.id AS release_id,
        r.title AS release_title,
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
        m.release_year,
        m.tour_or_album,
        m.manufacturer,
        m.exclusive_to,
        'merchandise' AS item_type
      FROM user_wantlist w
      JOIN merchandise m ON m.id = w.merchandise_id
      WHERE w.user_id = ?
      ORDER BY m.name COLLATE NOCASE
    `).bind(userId).all();

    const collection = [
      ...(editions.results || []),
      ...(merchandise.results || [])
    ];

    return Response.json({
      authenticated: true,
      wantlist: collection
    });

  } catch (error) {
    return errorResponse(error, "Could not load your Wantlist.");
  }
}

// ADD AN ITEM TO THE WANTLIST
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id || null;
    const merchandiseId = body.merchandise_id || null;
    const notes = body.notes ?? "";

    if (
      (editionId === null) === (merchandiseId === null) ||
      (editionId !== null &&
        (typeof editionId !== "string" ||
         !editionId.trim() ||
         editionId.length > 100)) ||
      (merchandiseId !== null &&
        (typeof merchandiseId !== "string" ||
         !merchandiseId.trim() ||
         merchandiseId.length > 100)) ||
      typeof notes !== "string" ||
      notes.length > 1000
    ) {
      return Response.json(
        { error: "Please provide one valid item and valid notes." },
        { status: 400 }
      );
    }

    if (editionId) {
      const item = await env.DB.prepare(`
        SELECT id FROM editions WHERE id = ?
      `).bind(editionId).first();

      if (!item) {
        return Response.json(
          { error: "Music edition not found." },
          { status: 404 }
        );
      }

      await env.DB.prepare(`
        INSERT OR IGNORE INTO user_wantlist
          (user_id, edition_id, notes)
        VALUES (?, ?, ?)
      `).bind(userId, editionId, notes).run();

    } else {
      const item = await env.DB.prepare(`
        SELECT id FROM merchandise WHERE id = ?
      `).bind(merchandiseId).first();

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
    return errorResponse(error, "Could not add this item to your Wantlist.");
  }
}

// REMOVE AN ITEM OR MOVE IT INTO YOUR COLLECTION
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id || null;
    const merchandiseId = body.merchandise_id || null;
    const moveToCollection = body.move_to_collection === true;

    if (
      (editionId === null) === (merchandiseId === null) ||
      (editionId !== null &&
        (typeof editionId !== "string" ||
         !editionId.trim() ||
         editionId.length > 100)) ||
      (merchandiseId !== null &&
        (typeof merchandiseId !== "string" ||
         !merchandiseId.trim() ||
         merchandiseId.length > 100))
    ) {
      return Response.json(
        { error: "Please provide one valid item." },
        { status: 400 }
      );
    }

    const entry = await env.DB.prepare(`
      SELECT id FROM user_wantlist
      WHERE user_id = ?
      AND ${
        editionId ? "edition_id = ?" : "merchandise_id = ?"
      }
    `).bind(userId, editionId || merchandiseId).first();

    if (!entry) {
      return Response.json(
        { error: "Item not found in your Wantlist." },
        { status: 404 }
      );
    }

    if (moveToCollection) {
      if (editionId) {
        await env.DB.prepare(`
          INSERT OR IGNORE INTO user_collection
            (user_id, edition_id, quantity, notes)
          VALUES (?, ?, 1, '')
        `).bind(userId, editionId).run();

      } else {
        await env.DB.prepare(`
          INSERT OR IGNORE INTO user_merchandise
            (user_id, merchandise_id, quantity, notes)
          VALUES (?, ?, 1, '')
        `).bind(userId, merchandiseId).run();
      }
    }

    await env.DB.prepare(`
      DELETE FROM user_wantlist
      WHERE user_id = ? AND id = ?
    `).bind(userId, entry.id).run();

    return Response.json({
      success: true,
      message: moveToCollection
        ? "Item moved to your collection."
        : "Item removed from your Wantlist."
    });

  } catch (error) {
    return errorResponse(error, "Could not update your Wantlist.");
  }
}
