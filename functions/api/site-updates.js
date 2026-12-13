
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

// Replace this with the same admin Clerk user ID
// already used in your admin-tags.js file.
const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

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

async function requireAdmin(request) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) {
    throw new Error("Please sign in first.");
  }

  const userId = await verifyClerkToken(
    token,
    new URL(request.url).origin
  );

  if (userId !== ADMIN_USER_ID) {
    throw new Error("You are not authorized.");
  }

  return userId;
}

// GET SITE UPDATES

export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(`
      SELECT id, title, content, created_at
      FROM site_updates
      ORDER BY created_at DESC, id DESC
      LIMIT 20
    `).all();

    return Response.json({
      updates: result.results || []
    });

  } catch (error) {
    console.error("Site updates error:", error);

    return Response.json(
      { error: "Could not load site updates." },
      { status: 500 }
    );
  }
}

// CREATE SITE UPDATE

export async function onRequestPost({ request, env }) {
  try {
    await requireAdmin(request);

    const body = await request.json();

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const content =
      typeof body.content === "string" ? body.content.trim() : "";

    if (!title || title.length > 120) {
      return Response.json(
        { error: "Titles must be between 1 and 120 characters." },
        { status: 400 }
      );
    }

    if (!content || content.length > 5000) {
      return Response.json(
        { error: "Updates must be between 1 and 5000 characters." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      INSERT INTO site_updates (title, content)
      VALUES (?, ?)
    `).bind(title, content).run();

    return Response.json({
      success: true,
      message: "Site update published."
    });

  } catch (error) {
    console.error("Create site update error:", error);

    const status =
      error.message === "Please sign in first." ? 401 :
      error.message === "You are not authorized." ? 403 : 500;

    return Response.json(
      { error: error.message || "Could not publish update." },
      { status }
    );
  }
}

// DELETE SITE UPDATE

export async function onRequestDelete({ request, env }) {
  try {
    await requireAdmin(request);

    const url = new URL(request.url);
    const id = Number(url.searchParams.get("id"));

    if (!Number.isInteger(id) || id <= 0) {
      return Response.json(
        { error: "Invalid update." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM site_updates
      WHERE id = ?
    `).bind(id).run();

    return Response.json({
      success: true,
      message: "Site update deleted."
    });

  } catch (error) {
    console.error("Delete site update error:", error);

    const status =
      error.message === "Please sign in first." ? 401 :
      error.message === "You are not authorized." ? 403 : 500;

    return Response.json(
      { error: error.message || "Could not delete update." },
      { status }
    );
  }
}
