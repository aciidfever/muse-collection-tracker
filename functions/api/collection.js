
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

// LOAD THE SIGNED-IN USER'S COLLECTION
export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);

    const result = await env.DB.prepare(`
      SELECT
        uc.edition_id,
        uc.quantity,
        uc.notes,
        uc.copy_number,
        uc.added_at,
        e.release_id,
        e.format,
        e.edition_name,
        e.edition_description,
        e.subcategory,
        e.limited_quantity,
        e.region,
        e.catalog_number,
        r.title AS release_title,
        r.category AS release_category,
        r.subcategory AS release_type,
        r.release_date,
        CASE
          WHEN r.id = 'will-of-the-people' THEN 'images/wotp.jpg'
          ELSE 'images/' || r.id || '.jpg'
        END AS release_image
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
      { error: error.message === "Please sign in first."
          ? error.message
          : "Could not load your collection." },
      { status: error.message === "Please sign in first." ? 401 : 500 }
    );
  }
}

// ADD OR UPDATE AN ITEM IN THE COLLECTION
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id;
    const quantity = body.quantity;
    const notes = body.notes ?? "";

    if (
      typeof editionId !== "string" ||
      !editionId.trim() ||
      editionId.length > 100 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 999 ||
      typeof notes !== "string" ||
      notes.length > 1000
    ) {
      return Response.json(
        { error: "Please check your item details." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      INSERT INTO user_collection
        (user_id, edition_id, quantity, notes)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, edition_id)
      DO UPDATE SET
        quantity = excluded.quantity,
        notes = excluded.notes
    `).bind(userId, editionId, quantity, notes).run();

    return Response.json({
      success: true,
      message: "Item saved to your collection."
    });

  } catch (error) {
    console.error("Collection save error:", error);

    return Response.json(
      { error: error.message === "Please sign in first."
          ? error.message
          : "Could not save this item." },
      { status: error.message === "Please sign in first." ? 401 : 500 }
    );
  }
}

// UPDATE ONLY THE PERSONAL COPY NUMBER
export async function onRequestPatch({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id;
    const copyNumber = body.copy_number;

    if (
      typeof editionId !== "string" ||
      !editionId.trim() ||
      editionId.length > 100 ||
      (copyNumber !== null &&
        (!Number.isInteger(copyNumber) || copyNumber < 1))
    ) {
      return Response.json(
        { error: "Please enter a valid copy number." },
        { status: 400 }
      );
    }

    const edition = await env.DB.prepare(`
      SELECT edition_name, edition_description, subcategory, limited_quantity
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
      /numbered/i.test(edition.edition_description || "") ||
      /\bnumbered\b/i.test(edition.subcategory || "");

    if (!isNumbered) {
      return Response.json(
        { error: "Copy numbers are only available for numbered editions." },
        { status: 400 }
      );
    }

    if (
      copyNumber !== null &&
      edition.limited_quantity !== null &&
      edition.limited_quantity !== undefined &&
      copyNumber > edition.limited_quantity
    ) {
      return Response.json(
        { error: `The copy number cannot exceed ${edition.limited_quantity}.` },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      INSERT INTO user_collection
        (user_id, edition_id, quantity, notes, copy_number)
      VALUES (?, ?, 1, '', ?)
      ON CONFLICT(user_id, edition_id)
      DO UPDATE SET
        copy_number = excluded.copy_number
    `).bind(userId, editionId, copyNumber).run();

    return Response.json({
      success: true,
      message: "Copy number saved."
    });

  } catch (error) {
    console.error("Copy number update error:", error);

    return Response.json(
      { error: error.message === "Please sign in first."
          ? error.message
          : "Could not save the copy number." },
      { status: error.message === "Please sign in first." ? 401 : 500 }
    );
  }
}

// REMOVE AN ITEM FROM THE SIGNED-IN USER'S COLLECTION
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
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
      { error: error.message === "Please sign in first."
          ? error.message
          : "Could not remove this item." },
      { status: error.message === "Please sign in first." ? 401 : 500 }
    );
  }
}
