import { isAdmin, isOwner, OWNER_ID } from "../lib/admins.js";

const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;


function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeJwtPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function verifyToken(token, request) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const header = decodeJwtPart(parts[0]);
    const payload = decodeJwtPart(parts[1]);

    if (header.alg !== "RS256" || !header.kid) return null;

    const jwksResponse = await fetch(JWKS_URL);
    if (!jwksResponse.ok) return null;

    const jwks = await jwksResponse.json();
    const keyData = jwks.keys.find(key => key.kid === header.kid);
    if (!keyData) return null;

    const publicKey = await crypto.subtle.importKey(
      "jwk",
      keyData,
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

    if (!valid) return null;
    if (payload.iss !== CLERK_ISSUER) return null;
    if (!payload.sub) return null;
    if (payload.exp <= Date.now() / 1000) return null;
    if (payload.nbf && payload.nbf > Date.now() / 1000) return null;
    if (payload.azp && payload.azp !== new URL(request.url).origin) return null;

    return payload.sub;
  } catch {
    return null;
  }
}

async function requireAdmin(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";

  if (!token) return null;

  const userId = await verifyToken(token, request);
  return isAdmin(userId) ? userId : null;
}

function avatarKeyFrom(urlValue, requestUrl) {
  try {
    const url = new URL(urlValue, requestUrl);

    if (
      url.origin !== new URL(requestUrl).origin ||
      url.pathname !== "/api/avatar"
    ) return null;

    return url.searchParams.get("key") || null;
  } catch {
    return null;
  }
}

async function count(env, table, column, userId) {
  try {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS total FROM ${table} WHERE ${column} = ?`
    ).bind(userId).first();

    return Number(row?.total || 0);
  } catch {
    return 0;
  }
}

// ADMIN: look up a member, find unused profiles, delete a profile
export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const adminId = await requireAdmin(request);

  if (!adminId) {
    return Response.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const url = new URL(request.url);

    if (request.method === "GET") {
      // Profiles with no collection, wantlist, cards, bio or pictures.
      if (url.searchParams.get("unused") === "1") {
        const result = await env.DB.prepare(`
          SELECT p.user_id, p.username, p.display_name, p.updated_at
          FROM user_profiles p
          WHERE p.user_id != ?
          AND COALESCE(p.bio, '') = ''
          AND COALESCE(p.avatar_url, '') = ''
          AND COALESCE(p.banner_url, '') = ''
          AND NOT EXISTS (SELECT 1 FROM user_collection WHERE user_id = p.user_id)
          AND NOT EXISTS (SELECT 1 FROM user_merchandise WHERE user_id = p.user_id)
          AND NOT EXISTS (SELECT 1 FROM user_wantlist WHERE user_id = p.user_id)
          AND NOT EXISTS (SELECT 1 FROM user_pack_cards WHERE user_id = p.user_id)
          AND NOT EXISTS (SELECT 1 FROM user_profile_showcase WHERE user_id = p.user_id)
          ORDER BY p.updated_at ASC
          LIMIT 200
        `).bind(OWNER_ID).all();

        return Response.json({ success: true, profiles: result.results || [] });
      }

      const username = String(url.searchParams.get("username") || "").trim();

      if (!username) {
        return Response.json({ error: "A username is required." }, { status: 400 });
      }

      const member = await env.DB.prepare(`
        SELECT user_id, username, display_name, bio, avatar_url, is_public, updated_at
        FROM user_profiles
        WHERE LOWER(username) = LOWER(?)
      `).bind(username).first();

      if (!member) {
        return Response.json({ error: "No profile has that username." }, { status: 404 });
      }

      const [music, merch, wants, cards, followers] = await Promise.all([
        count(env, "user_collection", "user_id", member.user_id),
        count(env, "user_merchandise", "user_id", member.user_id),
        count(env, "user_wantlist", "user_id", member.user_id),
        count(env, "user_pack_cards", "user_id", member.user_id),
        count(env, "user_follows", "following_id", member.user_id)
      ]);

      return Response.json({
        success: true,
        member: {
          user_id: member.user_id,
          username: member.username,
          display_name: member.display_name,
          bio: member.bio,
          avatar_url: member.avatar_url,
          is_public: member.is_public,
          updated_at: member.updated_at
        },
        counts: { music, merch, wants, cards, followers }
      });
    }

    if (request.method === "DELETE") {
      const body = await request.json();
      const userId = String(body.user_id || "").trim();

      if (!userId) {
        return Response.json({ error: "A member is required." }, { status: 400 });
      }

      if (userId === adminId) {
        return Response.json({ error: "You can't delete your own profile here." }, { status: 400 });
      }

      if (isAdmin(userId) && !isOwner(adminId)) {
        return Response.json({ error: "Only the site owner can delete an admin's profile." }, { status: 403 });
      }

      const member = await env.DB.prepare(`
        SELECT username, avatar_url, banner_url
        FROM user_profiles
        WHERE user_id = ?
      `).bind(userId).first();

      if (!member) {
        return Response.json({ error: "Profile not found." }, { status: 404 });
      }

      await env.DB.batch([
        env.DB.prepare("DELETE FROM user_profile_tags WHERE user_id = ?").bind(userId),
        env.DB.prepare("DELETE FROM user_profile_showcase WHERE user_id = ?").bind(userId),
        env.DB.prepare("DELETE FROM user_profile_decorations WHERE user_id = ?").bind(userId),
        env.DB.prepare("DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?").bind(userId, userId),
        env.DB.prepare("DELETE FROM user_profile_comments WHERE profile_user_id = ? OR commenter_user_id = ?").bind(userId, userId),
        env.DB.prepare("DELETE FROM user_profiles WHERE user_id = ?").bind(userId)
      ]);

      // Optionally keep the name from being taken again.
      let reserved = false;

      if (body.reserve === true && member.username) {
        try {
          await env.DB.prepare(`
            INSERT OR IGNORE INTO reserved_usernames (username, note)
            VALUES (?, ?)
          `).bind(String(member.username).toLowerCase(), "Removed by admin").run();

          reserved = true;
        } catch (reserveError) {
          console.error("Could not reserve username:", reserveError.message);
        }
      }

      // Best-effort cleanup of their uploaded pictures.
      if (env.AVATARS) {
        for (const value of [member.avatar_url, member.banner_url]) {
          const key = avatarKeyFrom(value || "", request.url);

          if (!key) continue;

          try {
            const object = await env.AVATARS.get(key);

            if (object?.customMetadata?.owner === userId) {
              await env.AVATARS.delete(key);
            }
          } catch (cleanupError) {
            console.error("Picture cleanup error:", cleanupError.message);
          }
        }
      }

      return Response.json({
        success: true,
        username: member.username,
        reserved
      });
    }

    return Response.json({ error: "Method not allowed" }, { status: 405 });

  } catch (error) {
    console.error("ADMIN PROFILES ERROR:", error);

    return Response.json(
      { error: "Could not process that request." },
      { status: 500 }
    );
  }
}
