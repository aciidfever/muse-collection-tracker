import { adminFlag } from "./admin-view.js";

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

async function getUserId(request) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) throw new Error("Please sign in first.");

  return verifyClerkToken(token, new URL(request.url).origin);
}

function errorResponse(error, message) {
  console.error("Profile decorations API error:", error);

  if (error.message === "Please sign in first.") {
    return Response.json({ error: error.message }, { status: 401 });
  }

  return Response.json({ error: message }, { status: 500 });
}

// GET AVAILABLE DECORATIONS AND USER SELECTIONS

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    if (username) {
      const isAdmin = await adminFlag(request);

      const profile = await env.DB.prepare(`
        SELECT user_id
        FROM user_profiles
        WHERE username = ?
        AND (is_public = 1 OR ? = 1)
      `).bind(username, isAdmin).first();

      if (!profile) {
        return Response.json(
          { error: "Profile not found." },
          { status: 404 }
        );
      }

      const result = await env.DB.prepare(`
        SELECT
          d.id,
          d.name,
          d.type,
          d.image_path
        FROM profile_decorations d
        JOIN user_profile_decorations ud
          ON ud.decoration_id = d.id
        WHERE ud.user_id = ?
        AND d.active = 1
        ORDER BY d.type, d.sort_order, d.name
      `).bind(profile.user_id).all();

      return Response.json({
        decorations: result.results || []
      });
    }

    const userId = await getUserId(request);

    const available = await env.DB.prepare(`
      SELECT id, name, type, image_path
      FROM profile_decorations
      WHERE active = 1
      ORDER BY type, sort_order, name
    `).all();

    const selected = await env.DB.prepare(`
      SELECT decoration_id
      FROM user_profile_decorations
      WHERE user_id = ?
    `).bind(userId).all();

    return Response.json({
      available: available.results || [],
      selected: (selected.results || []).map(
        item => item.decoration_id
      )
    });

  } catch (error) {
    return errorResponse(error, "Could not load decorations.");
  }
}

// ADD A DECORATION

export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    const decorationId = body.decoration_id;

    if (
      typeof decorationId !== "string" ||
      !decorationId.trim()
    ) {
      return Response.json(
        { error: "Invalid decoration." },
        { status: 400 }
      );
    }

    const decoration = await env.DB.prepare(`
      SELECT id
      FROM profile_decorations
      WHERE id = ?
      AND active = 1
    `).bind(decorationId).first();

    if (!decoration) {
      return Response.json(
        { error: "Decoration not found." },
        { status: 404 }
      );
    }

    await env.DB.prepare(`
      INSERT OR IGNORE INTO user_profile_decorations (
        user_id,
        decoration_id
      )
      VALUES (?, ?)
    `).bind(userId, decorationId).run();

    return Response.json({ success: true });

  } catch (error) {
    return errorResponse(error, "Could not add decoration.");
  }
}

// REMOVE A DECORATION

export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const url = new URL(request.url);
    const decorationId = url.searchParams.get("id");

    if (!decorationId) {
      return Response.json(
        { error: "Decoration ID is required." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM user_profile_decorations
      WHERE user_id = ?
      AND decoration_id = ?
    `).bind(userId, decorationId).run();

    return Response.json({ success: true });

  } catch (error) {
    return errorResponse(error, "Could not remove decoration.");
  }
}
