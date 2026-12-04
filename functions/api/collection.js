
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
        uc.notes,
        uc.added_at,
        e.release_id,
        e.format,
        e.edition_name,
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
