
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

// LOAD THE SIGNED-IN USER'S MERCHANDISE COLLECTION
export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);

    const result = await env.DB.prepare(`
      SELECT
        um.merchandise_id,
        um.quantity,
        um.notes,
        um.added_at,
        m.name,
        m.category,
        m.subcategory,
        m.authenticity,
        m.description,
        m.release_year,
        m.tour_or_album,
        m.manufacturer,
        m.exclusive_to,
        m.limited_quantity
      FROM user_merchandise um
      JOIN merchandise m
        ON m.id = um.merchandise_id
      WHERE um.user_id = ?
      ORDER BY m.name COLLATE NOCASE
    `).bind(userId).all();

    const collection = result.results || [];

    for (const item of collection) {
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
      collection
    });

  } catch (error) {
    console.error("Merchandise collection loading error:", error);

    return Response.json(
      {
        error: error.message === "Please sign in first."
          ? error.message
          : "Could not load your merchandise collection."
      },
      {
        status: error.message === "Please sign in first." ? 401 : 500
      }
    );
  }
}

// ADD OR UPDATE A MERCHANDISE ITEM
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const merchandiseId = body.merchandise_id;
    const quantity = body.quantity;
    const notes = body.notes ?? "";

    if (
      typeof merchandiseId !== "string" ||
      !merchandiseId.trim() ||
      merchandiseId.length > 100 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 999 ||
      typeof notes !== "string" ||
      notes.length > 1000
    ) {
      return Response.json(
        { error: "Please check your merchandise details." },
        { status: 400 }
      );
    }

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
      INSERT INTO user_merchandise
        (user_id, merchandise_id, quantity, notes)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, merchandise_id)
      DO UPDATE SET
        quantity = excluded.quantity,
        notes = excluded.notes
    `).bind(userId, merchandiseId, quantity, notes).run();

    return Response.json({
      success: true,
      message: "Merchandise saved to your collection."
    });

  } catch (error) {
    console.error("Merchandise collection save error:", error);

    return Response.json(
      {
        error: error.message === "Please sign in first."
          ? error.message
          : "Could not save this merchandise item."
      },
      {
        status: error.message === "Please sign in first." ? 401 : 500
      }
    );
  }
}

// REMOVE A MERCHANDISE ITEM
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    const merchandiseId = body.merchandise_id;

    if (
      typeof merchandiseId !== "string" ||
      !merchandiseId.trim() ||
      merchandiseId.length > 100
    ) {
      return Response.json(
        { error: "Invalid merchandise item." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM user_merchandise
      WHERE user_id = ? AND merchandise_id = ?
    `).bind(userId, merchandiseId).run();

    return Response.json({
      success: true,
      message: "Merchandise removed from your collection."
    });

  } catch (error) {
    console.error("Merchandise collection removal error:", error);

    return Response.json(
      {
        error: error.message === "Please sign in first."
          ? error.message
          : "Could not remove this merchandise item."
      },
      {
        status: error.message === "Please sign in first." ? 401 : 500
      }
    );
  }
}
