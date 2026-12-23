import { notifyUser } from "../lib/push.js";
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
  console.error("Profile comments API error:", error);

  if (error.message === "Please sign in first.") {
    return Response.json({ error: error.message }, { status: 401 });
  }

  return Response.json({ error: message }, { status: 500 });
}

async function getPublicProfile(env, username, request) {
  const isAdmin = request ? await adminFlag(request) : 0;

  return env.DB.prepare(`
    SELECT user_id, username
    FROM user_profiles
    WHERE username = ?
    AND (is_public = 1 OR ? = 1)
  `).bind(username, isAdmin).first();
}


async function whoIs(env, userId) {
  try {
    const r = await env.DB.prepare(`SELECT username, display_name FROM user_profiles WHERE user_id = ?`).bind(userId).first();
    return r ? (r.display_name || r.username) : "Someone";
  } catch (e) { return "Someone"; }
}

// LOAD COMMENTS

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    if (!username) {
      return Response.json(
        { error: "Username is required." },
        { status: 400 }
      );
    }

    const profile = await getPublicProfile(env, username, request);

    if (!profile) {
      return Response.json(
        { error: "Profile not found." },
        { status: 404 }
      );
    }

    let viewerUserId = null;

    if (request.headers.get("Authorization")) {
      viewerUserId = await getUserId(request);
    }

    const result = await env.DB.prepare(`
      SELECT
        c.id,
        c.comment,
        c.created_at,
        c.commenter_user_id,
        p.username,
        p.display_name,
        p.avatar_url
      FROM user_profile_comments c
      JOIN user_profiles p
        ON p.user_id = c.commenter_user_id
      WHERE c.profile_user_id = ?
      ORDER BY c.created_at DESC, c.id DESC
    `).bind(profile.user_id).all();

    const comments = (result.results || []).map(comment => ({
      id: comment.id,
      comment: comment.comment,
      created_at: comment.created_at,
      username: comment.username,
      display_name: comment.display_name,
      avatar_url: comment.avatar_url,
      can_delete: Boolean(
        viewerUserId &&
        (
          viewerUserId === comment.commenter_user_id ||
          viewerUserId === profile.user_id
        )
      )
    }));

    return Response.json({ comments });

  } catch (error) {
    return errorResponse(error, "Could not load comments.");
  }
}

// POST A COMMENT
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const username = body.username;
    const comment = body.comment;

    if (typeof username !== "string") {
      return Response.json(
        { error: "Invalid profile." },
        { status: 400 }
      );
    }

    if (
      typeof comment !== "string" ||
      !comment.trim() ||
      comment.trim().length > 500
    ) {
      return Response.json(
        { error: "Comments must be between 1 and 500 characters." },
        { status: 400 }
      );
    }

    const profile = await getPublicProfile(env, username, request);

    if (!profile) {
      return Response.json(
        { error: "Profile not found." },
        { status: 404 }
      );
    }

    const commenter = await env.DB.prepare(`
      SELECT username
      FROM user_profiles
      WHERE user_id = ?
    `).bind(userId).first();

    if (!commenter) {
      return Response.json(
        { error: "Please create a profile before commenting." },
        { status: 400 }
      );
    }

    await env.DB.prepare(`
      INSERT INTO user_profile_comments (
        profile_user_id,
        commenter_user_id,
        comment
      )
      VALUES (?, ?, ?)
    `).bind(
      profile.user_id,
      userId,
      comment.trim()
    ).run();

    if (profile.user_id !== userId) {
      await notifyUser(env, profile.user_id, { title: "New comment", body: `${await whoIs(env, userId)} commented on your profile.`, url: "/dashboard-v2.html" });
    }

    return Response.json({
      success: true,
      message: "Comment posted."
    });

  } catch (error) {
    return errorResponse(error, "Could not post comment.");
  }
}

// DELETE A COMMENT
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const url = new URL(request.url);
    const commentId = Number(url.searchParams.get("id"));

    if (!Number.isInteger(commentId) || commentId <= 0) {
      return Response.json(
        { error: "Invalid comment." },
        { status: 400 }
      );
    }

    const comment = await env.DB.prepare(`
      SELECT
        c.id,
        c.commenter_user_id,
        c.profile_user_id
      FROM user_profile_comments c
      WHERE c.id = ?
    `).bind(commentId).first();

    if (!comment) {
      return Response.json(
        { error: "Comment not found." },
        { status: 404 }
      );
    }

    if (
      comment.commenter_user_id !== userId &&
      comment.profile_user_id !== userId
    ) {
      return Response.json(
        { error: "You cannot delete this comment." },
        { status: 403 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM user_profile_comments
      WHERE id = ?
    `).bind(commentId).run();

    return Response.json({
      success: true,
      message: "Comment deleted."
    });

  } catch (error) {
    return errorResponse(error, "Could not delete comment.");
  }
}
