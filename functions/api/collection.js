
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

// LOAD THE SIGNED-IN USER'S COLLECTION
export async function onRequestGet({ request, env }) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return Response.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }

  try {
    const userId = await verifyClerkToken(
      token,
      new URL(request.url).origin
    );

    const result = await env.DB.prepare(`
      SELECT
        uc.edition_id,
        uc.quantity,
        uc.copy_number,
        uc.notes,
        uc.added_at,
        e.release_id,
        e.format,
        e.edition_name,
        e.edition_description,
        e.limited_quantity,
        e.region,
        e.catalog_number,
        r.title AS release_title,
        r.category AS release_category,
        r.release_date
      FROM user_collection uc
      JOIN editions e ON e.id = uc.edition_id
      JOIN releases r ON r.id = e.release_id
      WHERE uc.user_id = ?
      ORDER BY r.title, e.edition_name
    `).bind(userId).all();

    return Response.json({
      authenticated: true,
      collection: result.results || []
    });

  } catch (error) {
    console.error("Collection loading error:", error);

    return Response.json(
      { error: "Could not load your collection." },
      { status: 500 }
    );
  }
}

// SAVE AN ITEM TO THE SIGNED-IN USER'S COLLECTION
export async function onRequestPost({ request, env }) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return Response.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }

  try {
    const userId = await verifyClerkToken(
      token,
      new URL(request.url).origin
    );

    const body = await request.json();

    const editionId = body.edition_id;
    const quantity = body.quantity;
    const notes = body.notes ?? "";
    const copyNumber = body.copy_number ?? null;

    if (
      typeof editionId !== "string" ||
      !editionId.trim() ||
      editionId.length > 100 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 999 ||
      typeof notes !== "string" ||
      notes.length > 1000 ||
      (
        copyNumber !== null &&
        (!Number.isInteger(copyNumber) || copyNumber < 1)
      )
    ) {
      return Response.json(
        { error: "Please check your item details." },
        { status: 400 }
      );
    }

    // Check whether this edition is numbered
    const edition = await env.DB.prepare(`
      SELECT
        edition_name,
        edition_description,
        limited_quantity
      FROM editions
      WHERE id = ?
    `).bind(editionId).first();

    if (!edition) {
      return Response.json(
        { error: "Edition not found." },
        { status: 404 }
      );
    }

    const isNumbered =
      /numbered/i.test(edition.edition_name || "") ||
      /numbered/i.test(edition.edition_description || "");

    if (copyNumber !== null && !isNumbered) {
      return Response.json(
        { error: "Copy numbers are only available for numbered editions." },
        { status: 400 }
      );
    }

    if (
      copyNumber !== null &&
      edition.limited_quantity !== null &&
      copyNumber > edition.limited_quantity
    ) {
      return Response.json(
        { error: "Your copy number exceeds the limited quantity." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      INSERT INTO user_collection
        (user_id, edition_id, quantity, copy_number, notes)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, edition_id)
      DO UPDATE SET
        quantity = excluded.quantity,
        copy_number = excluded.copy_number,
        notes = excluded.notes
    `).bind(
      userId,
      editionId,
      quantity,
      copyNumber,
      notes
    ).run();

    return Response.json({
      success: true,
      message: "Item saved to your collection."
    });

  } catch (error) {
    console.error("Collection save error:", error);

    return Response.json(
      { error: "Could not save this item." },
      { status: 500 }
    );
  }
}

// REMOVE AN ITEM FROM THE SIGNED-IN USER'S COLLECTION
export async function onRequestDelete({ request, env }) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return Response.json(
      { error: "Please sign in first." },
      { status: 401 }
    );
  }

  try {
    const userId = await verifyClerkToken(
      token,
      new URL(request.url).origin
    );

    const body = await request.json();
    const editionId = body.edition_id;

    if (
      typeof editionId !== "string" ||
      !editionId.trim() ||
      editionId.length > 100
    ) {
      return Response.json(
        { error: "Invalid edition." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM user_collection
      WHERE user_id = ? AND edition_id = ?
    `).bind(userId, editionId).run();

    return Response.json({
      success: true,
      message: "Item removed from your collection."
    });

  } catch (error) {
    console.error("Collection removal error:", error);

    return Response.json(
      { error: "Could not remove this item." },
      { status: 500 }
    );
  }
}
