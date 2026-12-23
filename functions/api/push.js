import { notifyUser } from "../lib/push.js";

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

  const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));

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
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Please sign in first.");
  return verifyClerkToken(token, new URL(request.url).origin);
}


const clean = (v, n = 600) => String(v || "").slice(0, n);

// GET: is this person's phone/browser signed up for notifications?  GET ?key=1 not needed: the public key is built into the site.
export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);
    const endpoint = new URL(request.url).searchParams.get("endpoint");
    const row = endpoint ? await env.DB.prepare(`SELECT 1 AS ok FROM push_subscriptions WHERE endpoint = ? AND user_id = ?`).bind(endpoint, userId).first() : null;
    return Response.json({ success: true, subscribed: !!row, configured: !!env.VAPID_PRIVATE_KEY });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: /sign in|Authentication|token/i.test(error.message) ? 401 : 500 });
  }
}

// POST { action: "subscribe", subscription } | { action: "unsubscribe", endpoint } | { action: "test" }
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    if (body.action === "subscribe") {
      const s = body.subscription || {};
      const endpoint = clean(s.endpoint, 1000), p256dh = clean(s.keys && s.keys.p256dh, 200), auth = clean(s.keys && s.keys.auth, 100);
      if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) throw new Error("That notification sign-up looks incomplete. Please try again.");
      await env.DB.prepare(`
        INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
      `).bind(endpoint, userId, p256dh, auth).run();
      // keep each person to their 10 newest devices
      await env.DB.prepare(`
        DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint NOT IN (
          SELECT endpoint FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10)
      `).bind(userId, userId).run();
      return Response.json({ success: true });
    }

    if (body.action === "unsubscribe") {
      await env.DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?`).bind(clean(body.endpoint, 1000), userId).run();
      return Response.json({ success: true });
    }

    if (body.action === "test") {
      if (!env.VAPID_PRIVATE_KEY) throw new Error("Notifications aren't switched on on the server yet.");
      await notifyUser(env, userId, { title: "Muse Archive", body: "Notifications are on. You'll hear about gifts and trades here.", url: "/packs/" });
      return Response.json({ success: true });
    }

    throw new Error("Unknown action.");
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: /sign in|Authentication|token/i.test(error.message) ? 401 : 400 });
  }
}
