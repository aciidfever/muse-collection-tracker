import { notifyUser } from "../lib/push.js";
import { adminFlag } from "./admin-view.js";

const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function verifyClerkToken(token, expectedOrigin) {
  const parts = token.split(".");

  if (parts.length !== 3) {
    throw new Error("Invalid token.");
  }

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

  if (!response.ok) {
    throw new Error("Could not verify sign-in.");
  }

  const jwks = await response.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);

  if (!jwk) {
    throw new Error("Signing key not found.");
  }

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
    typeof claims.exp !== "number" ||
    claims.exp <= now ||
    (claims.nbf && claims.nbf > now)
  ) {
    throw new Error("Your sign-in session is invalid or expired.");
  }

  if (claims.azp) {
    let origin;

    try {
      origin = new URL(claims.azp).origin;
    } catch {
      throw new Error("Invalid authorized origin.");
    }

    if (origin !== expectedOrigin) {
      throw new Error("Authorized origin mismatch.");
    }
  }

  return claims.sub;
}

async function getUserId(request) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!token) {
    throw new Error("Please sign in first.");
  }

  return verifyClerkToken(token, new URL(request.url).origin);
}

function errorResponse(error) {
  console.error("FOLLOWS API ERROR:", error);

  const status = error.message === "Please sign in first."
    ? 401
    : 500;

  return Response.json(
    {
      error: status === 401
        ? error.message
        : "Could not process follow request."
    },
    { status }
  );
}


async function whoIs(env, userId) {
  try {
    const r = await env.DB.prepare(`SELECT username, display_name FROM user_profiles WHERE user_id = ?`).bind(userId).first();
    return r ? (r.display_name || r.username) : "Someone";
  } catch (e) { return "Someone"; }
}

// CHECK FOLLOW STATUS, DASHBOARD COUNTS, AND MEMBER LISTS
export async function onRequestGet({ request, env }) {
  try {
    const currentUserId = await getUserId(request);
    const url = new URL(request.url);

    // DASHBOARD FOLLOWING AND FOLLOWER COUNTS
    if (url.searchParams.get("summary") === "1") {
      const [followingResult, followersResult] = await Promise.all([
        env.DB.prepare(`
          SELECT COUNT(*) AS total
          FROM user_follows
          WHERE follower_id = ?
        `).bind(currentUserId).first(),

        env.DB.prepare(`
          SELECT COUNT(*) AS total
          FROM user_follows
          WHERE following_id = ?
        `).bind(currentUserId).first()
      ]);

      return Response.json({
        following: Number(followingResult?.total || 0),
        followers: Number(followersResult?.total || 0)
      });
    }

    // EVERY PUBLIC MEMBER (MEMBERS TAB)
    if (url.searchParams.get("list") === "all") {
      const adminSeesAll = await adminFlag(request);

      const [people, allTags] = await Promise.all([
        env.DB.prepare(`
          SELECT user_id, username, display_name, avatar_url, bio
          FROM user_profiles
          WHERE (is_public = 1 OR ? = 1)
          AND username IS NOT NULL
          AND username != ''
          ORDER BY LOWER(username) ASC
          LIMIT 1000
        `).bind(adminSeesAll).all(),

        env.DB.prepare(`
          SELECT user_id, tag_name, tag_color, sort_order
          FROM user_profile_tags
          ORDER BY sort_order ASC, id ASC
        `).all()
      ]);

      const tagsByUser = {};

      for (const tag of allTags.results || []) {
        (tagsByUser[tag.user_id] ||= []).push({
          tag_name: tag.tag_name,
          tag_color: tag.tag_color,
          sort_order: tag.sort_order
        });
      }

      return Response.json({
        success: true,
        type: "all",
        members: (people.results || []).map(member => ({
          username: member.username,
          display_name: member.display_name,
          avatar_url: member.avatar_url,
          bio: member.bio,
          tags: tagsByUser[member.user_id] || []
        }))
      });
    }

    // FOLLOWING AND FOLLOWER MEMBER LISTS
    const listType = url.searchParams.get("list");

    if (listType === "following" || listType === "followers") {
      let members;

      if (listType === "following") {
        members = await env.DB.prepare(`
          SELECT
            p.user_id,
            p.username,
            p.display_name,
            p.avatar_url,
            p.bio,
            f.created_at
          FROM user_follows f
          JOIN user_profiles p
            ON p.user_id = f.following_id
          WHERE f.follower_id = ?
          AND p.is_public = 1
          ORDER BY f.created_at DESC
        `).bind(currentUserId).all();

      } else {
        members = await env.DB.prepare(`
          SELECT
            p.user_id,
            p.username,
            p.display_name,
            p.avatar_url,
            p.bio,
            f.created_at
          FROM user_follows f
          JOIN user_profiles p
            ON p.user_id = f.follower_id
          WHERE f.following_id = ?
          AND p.is_public = 1
          ORDER BY f.created_at DESC
        `).bind(currentUserId).all();
      }

      const profiles = await Promise.all(
        (members.results || []).map(async member => {
          const tags = await env.DB.prepare(`
            SELECT tag_name, tag_color, sort_order
            FROM user_profile_tags
            WHERE user_id = ?
            ORDER BY sort_order ASC, id ASC
          `).bind(member.user_id).all();

          return {
            username: member.username,
            display_name: member.display_name,
            avatar_url: member.avatar_url,
            bio: member.bio,
            tags: tags.results || []
          };
        })
      );

      return Response.json({
        success: true,
        type: listType,
        members: profiles
      });
    }

    // NORMAL PROFILE FOLLOW STATUS
    const username = url.searchParams.get("username");

    if (!username) {
      return Response.json(
        { error: "A username is required." },
        { status: 400 }
      );
    }

    const member = await env.DB.prepare(`
      SELECT user_id
      FROM user_profiles
      WHERE username = ?
      AND (is_public = 1 OR ? = 1)
    `).bind(username, await adminFlag(request)).first();

    if (!member) {
      return Response.json(
        { error: "Profile not found." },
        { status: 404 }
      );
    }

    const following = currentUserId !== member.user_id
      ? await env.DB.prepare(`
          SELECT id
          FROM user_follows
          WHERE follower_id = ?
          AND following_id = ?
        `).bind(currentUserId, member.user_id).first()
      : null;

    return Response.json({
      following: Boolean(following),
      is_self: currentUserId === member.user_id
    });

  } catch (error) {
    return errorResponse(error);
  }
}

// FOLLOW A MEMBER
export async function onRequestPost({ request, env }) {
  try {
    const currentUserId = await getUserId(request);
    const body = await request.json();
    const username = body.username;

    if (typeof username !== "string" || !username.trim()) {
      return Response.json(
        { error: "A username is required." },
        { status: 400 }
      );
    }

    const member = await env.DB.prepare(`
      SELECT user_id
      FROM user_profiles
      WHERE username = ?
      AND (is_public = 1 OR ? = 1)
    `).bind(username.trim(), await adminFlag(request)).first();

    if (!member) {
      return Response.json(
        { error: "Profile not found." },
        { status: 404 }
      );
    }

    if (currentUserId === member.user_id) {
      return Response.json(
        { error: "You cannot follow yourself." },
        { status: 400 }
      );
    }

    const added = await env.DB.prepare(`
      INSERT OR IGNORE INTO user_follows (
        follower_id,
        following_id
      )
      VALUES (?, ?)
    `).bind(currentUserId, member.user_id).run();

    if (added?.meta?.changes > 0) {
      await notifyUser(env, member.user_id, { title: "New follower", body: `${await whoIs(env, currentUserId)} started following you.`, url: "/dashboard-v2.html" });
    }

    return Response.json({
      success: true,
      following: true
    });

  } catch (error) {
    return errorResponse(error);
  }
}

// UNFOLLOW A MEMBER
export async function onRequestDelete({ request, env }) {
  try {
    const currentUserId = await getUserId(request);
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    if (!username) {
      return Response.json(
        { error: "A username is required." },
        { status: 400 }
      );
    }

    const member = await env.DB.prepare(`
      SELECT user_id
      FROM user_profiles
      WHERE username = ?
    `).bind(username).first();

    if (!member) {
      return Response.json(
        { error: "Profile not found." },
        { status: 404 }
      );
    }

    if (currentUserId === member.user_id) {
      return Response.json(
        { error: "You cannot unfollow yourself." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM user_follows
      WHERE follower_id = ?
      AND following_id = ?
    `).bind(currentUserId, member.user_id).run();

    return Response.json({
      success: true,
      following: false
    });

  } catch (error) {
    return errorResponse(error);
  }
}
