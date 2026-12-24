// Star ratings for albums, singles and EPs: 1 to 5 stars in half steps, one rating per member.
// Saved as half stars (2 to 10), so 4.5 stars is 9. The table is created the first time it is needed.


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

async function ensureTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS album_ratings (
      user_id TEXT NOT NULL,
      release_id TEXT NOT NULL,
      half_stars INTEGER NOT NULL CHECK (half_stars BETWEEN 2 AND 10),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, release_id)
    )
  `).run();
}

const isReleaseId = value =>
  typeof value === "string" && value.trim() !== "" && value.length <= 100;

async function getSummary(env, releaseId, userId) {
  const totals = await env.DB.prepare(`
    SELECT COUNT(*) AS count, AVG(half_stars) AS average
    FROM album_ratings
    WHERE release_id = ?
  `).bind(releaseId).first();

  const mine = userId
    ? await env.DB.prepare(`
        SELECT half_stars FROM album_ratings WHERE user_id = ? AND release_id = ?
      `).bind(userId, releaseId).first()
    : null;

  return {
    count: totals?.count || 0,
    average: totals?.count ? Math.round(totals.average * 5) / 10 : null,
    mine: mine ? mine.half_stars / 2 : null
  };
}

function handleError(error, message) {
  console.error(message, error);
  const signedOut = error.message === "Please sign in first.";
  return Response.json(
    { error: signedOut ? error.message : message },
    { status: signedOut ? 401 : 500 }
  );
}

// ANYONE CAN SEE THE AVERAGE; SIGNED-IN MEMBERS ALSO GET THEIR OWN RATING
export async function onRequestGet({ request, env }) {
  try {
    const releaseId = new URL(request.url).searchParams.get("release_id");

    if (!isReleaseId(releaseId)) {
      return Response.json({ error: "Invalid album." }, { status: 400 });
    }

    const userId = request.headers.get("Authorization") ? await getUserId(request) : null;

    await ensureTable(env);
    return Response.json(await getSummary(env, releaseId, userId));
  } catch (error) {
    return handleError(error, "Could not load ratings.");
  }
}

// ADD OR CHANGE A RATING
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    const releaseId = body.release_id;
    const halfStars = typeof body.rating === "number" ? body.rating * 2 : NaN;

    if (!isReleaseId(releaseId) || !Number.isInteger(halfStars) || halfStars < 2 || halfStars > 10) {
      return Response.json(
        { error: "Please choose between 1 and 5 stars." },
        { status: 400 }
      );
    }

    const release = await env.DB.prepare("SELECT id FROM releases WHERE id = ?").bind(releaseId).first();

    if (!release) {
      return Response.json({ error: "Album not found." }, { status: 404 });
    }

    await ensureTable(env);
    await env.DB.prepare(`
      INSERT INTO album_ratings (user_id, release_id, half_stars)
      VALUES (?, ?, ?)
      ON CONFLICT (user_id, release_id)
      DO UPDATE SET half_stars = excluded.half_stars, updated_at = CURRENT_TIMESTAMP
    `).bind(userId, releaseId, halfStars).run();

    return Response.json(await getSummary(env, releaseId, userId));
  } catch (error) {
    return handleError(error, "Could not save your rating.");
  }
}

// REMOVE A RATING
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const { release_id: releaseId } = await request.json();

    if (!isReleaseId(releaseId)) {
      return Response.json({ error: "Invalid album." }, { status: 400 });
    }

    await ensureTable(env);
    await env.DB.prepare(`
      DELETE FROM album_ratings WHERE user_id = ? AND release_id = ?
    `).bind(userId, releaseId).run();

    return Response.json(await getSummary(env, releaseId, userId));
  } catch (error) {
    return handleError(error, "Could not remove your rating.");
  }
}
