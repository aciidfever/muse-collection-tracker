
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function getUserId(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) throw new Error("Please sign in first.");

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token.");

  const header = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[0]))
  );

  const claims = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[1]))
  );

  if (header.alg !== "RS256") throw new Error("Invalid token.");

  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error("Could not verify sign-in.");

  const jwks = await response.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);

  if (!jwk) throw new Error("Signing key not found.");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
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
  const expectedOrigin = new URL(request.url).origin;

  if (
    !valid ||
    claims.iss !== CLERK_ISSUER ||
    !claims.sub ||
    !claims.exp ||
    claims.exp <= now ||
    (claims.nbf && claims.nbf > now) ||
    (claims.azp && claims.azp !== expectedOrigin)
  ) {
    throw new Error("Authentication failed.");
  }

  return claims.sub;
}

export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);

    if (!env.DB) {
      return Response.json(
        { success: false, error: "Database is not configured." },
        { status: 500 }
      );
    }

    const result = await env.DB.prepare(`
      SELECT
        s.id,
        s.name,
        s.category,
        s.subcategory,
        s.authenticity,
        s.description,
        s.release_year,
        s.tour_or_album,
        s.manufacturer,
        s.exclusive_to,
        s.limited_quantity,
        s.notes,
        s.status,
        s.submitted_at,
        s.reviewed_at,
        s.admin_note,
        (
          SELECT COUNT(*)
          FROM merch_submission_images i
          WHERE i.submission_id = s.id
        ) AS image_count
      FROM merch_submissions s
      WHERE s.user_id = ?
      ORDER BY s.submitted_at DESC
    `).bind(userId).all();

    return Response.json({
      success: true,
      submissions: result.results || []
    });

  } catch (error) {
    console.error("My merchandise submissions error:", error);

    const isAuthError = error.message === "Please sign in first.";

    return Response.json(
      {
        success: false,
        error: isAuthError
          ? error.message
          : "Could not load your submissions."
      },
      { status: isAuthError ? 401 : 500 }
    );
  }
}
