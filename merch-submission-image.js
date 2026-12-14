
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;
const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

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

    if (userId !== ADMIN_USER_ID) {
      return new Response("Forbidden.", { status: 403 });
    }

    if (!env.DB || !env.MERCH_SUBMISSIONS) {
      return new Response("Image storage is not configured.", {
        status: 500
      });
    }

    const url = new URL(request.url);
    const key = url.searchParams.get("key");

    if (
      !key ||
      !/^submissions\/[a-f0-9-]+\/[a-f0-9-]+\.(gif|png|jpg|webp)$/i.test(key)
    ) {
      return new Response("Image not found.", { status: 404 });
    }

    const imageRecord = await env.DB.prepare(`
      SELECT id
      FROM merch_submission_images
      WHERE image_path = ?
    `).bind(key).first();

    if (!imageRecord) {
      return new Response("Image not found.", { status: 404 });
    }

    const object = await env.MERCH_SUBMISSIONS.get(key);

    if (!object) {
      return new Response("Image not found.", { status: 404 });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "private, no-store");

    return new Response(object.body, { headers });

  } catch (error) {
    console.error("Merch submission image error:", error);

    const isAuthError = error.message === "Please sign in first.";

    return new Response(
      isAuthError ? error.message : "Could not load submission image.",
      { status: isAuthError ? 401 : 500 }
    );
  }
}
