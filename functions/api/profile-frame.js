import { adminFlag } from "./admin-view.js";

const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function getUserId(request) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) throw new Error("Please sign in first.");

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token.");

  const header = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[0]))
  );

  const claims = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[1]))
  );

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid token.");
  }

  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error("Could not load signing keys.");

  const jwks = await response.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);

  if (!jwk) throw new Error("Signing key not found.");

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
    (claims.azp && claims.azp !== new URL(request.url).origin)
  ) {
    throw new Error("Authentication failed.");
  }

  return claims.sub;
}

const FRAMES = new Set([
  "gold", "silver", "rainbow", "candy", "ice",
  "red", "orange", "yellow", "green", "blue", "purple",
  "pink", "white", "black", "fire",
  "pride", "trans", "bi", "pan", "lesbian", "nonbinary", "ace", "gay", "aro", "soundwave", "signalblack"
]);

async function ensureTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS user_profile_frames (
      user_id TEXT PRIMARY KEY,
      frame TEXT NOT NULL
    )
  `).run();
}

export async function onRequestGet({ request, env }) {
  try {
    await ensureTable(env);
    const url = new URL(request.url);
    const username = url.searchParams.get("username");
    const usernames = url.searchParams.get("usernames");
    let userId;

    if (usernames) {
      const names = [...new Set(usernames.split(",").map(n => n.trim()).filter(Boolean))].slice(0, 60);
      const isAdmin = await adminFlag(request);
      const frames = {};

      if (names.length) {
        const marks = names.map(() => "?").join(",");
        const rows = await env.DB.prepare(`
          SELECT p.username AS username, f.frame AS frame
          FROM user_profiles p
          JOIN user_profile_frames f ON f.user_id = p.user_id
          WHERE p.username IN (${marks})
            AND (p.is_public = 1 OR ? = 1)
        `).bind(...names, isAdmin).all();

        for (const row of rows.results || []) {
          if (FRAMES.has(row.frame)) frames[row.username] = row.frame;
        }
      }

      return Response.json({ frames });
    }

    if (username) {
      const isAdmin = await adminFlag(request);
      const profile = await env.DB.prepare(`
        SELECT user_id FROM user_profiles
        WHERE username = ? AND (is_public = 1 OR ? = 1)
      `).bind(username, isAdmin).first();

      if (!profile) return Response.json({ frame: "" });
      userId = profile.user_id;
    } else {
      userId = await getUserId(request);
    }

    const row = await env.DB.prepare(
      `SELECT frame FROM user_profile_frames WHERE user_id = ?`
    ).bind(userId).first();

    return Response.json({ frame: row && FRAMES.has(row.frame) ? row.frame : "" });
  } catch (error) {
    console.error("Frame load error:", error);
    return Response.json({ frame: "" });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    const frame = String(body.frame || "");

    await ensureTable(env);

    if (!frame) {
      await env.DB.prepare(
        `DELETE FROM user_profile_frames WHERE user_id = ?`
      ).bind(userId).run();
      return Response.json({ success: true, frame: "" });
    }

    if (!FRAMES.has(frame)) {
      return Response.json({ error: "Unknown frame." }, { status: 400 });
    }

    await env.DB.prepare(`
      INSERT INTO user_profile_frames (user_id, frame) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET frame = excluded.frame
    `).bind(userId, frame).run();

    return Response.json({ success: true, frame });
  } catch (error) {
    console.error("Frame save error:", error);
    return Response.json(
      { error: error.message || "Could not save your frame." },
      { status: 400 }
    );
  }
}
