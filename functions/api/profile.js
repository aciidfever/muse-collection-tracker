import { isAdmin } from "../lib/admins.js";
import { adminFlag } from "./admin-view.js";

const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

const SOCIAL_FIELDS = [
  "instagram",
  "twitter",
  "tiktok",
  "airbuds",
  "tumblr",
  "ao3"
];

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    Math.ceil(base64.length / 4) * 4,
    "="
  );
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function verifyClerkToken(token, expectedOrigin) {
  try {
    const parts = token.split(".");

    if (parts.length !== 3) {
      throw new Error("Invalid token format");
    }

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

    if (!response.ok) {
      throw new Error("Could not load Clerk signing keys");
    }

    const jwks = await response.json();
    const jwk = jwks.keys.find(key => key.kid === header.kid);

    if (!jwk) {
      throw new Error("Clerk signing key not found");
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

    if (!valid) {
      throw new Error("Invalid token signature");
    }

    const now = Math.floor(Date.now() / 1000);

    if (claims.iss !== CLERK_ISSUER) {
      throw new Error("Clerk issuer mismatch");
    }

    if (!claims.sub) {
      throw new Error("Missing Clerk user ID");
    }

    if (typeof claims.exp !== "number" || claims.exp <= now) {
      throw new Error("Clerk session expired");
    }

    if (claims.nbf && claims.nbf > now) {
      throw new Error("Clerk session not active yet");
    }

    if (claims.azp) {
      let authorizedOrigin;

      try {
        authorizedOrigin = new URL(claims.azp).origin;
      } catch {
        throw new Error("Invalid authorized origin");
      }

      if (authorizedOrigin !== expectedOrigin) {
        throw new Error("Authorized origin mismatch");
      }
    }

    return claims.sub;

  } catch (error) {
    console.error("CLERK VERIFICATION ERROR:", error.message);
    throw error;
  }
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

function errorResponse(error, message) {
  console.error("Profile API error:", error);

  if (error.message === "Please sign in first.") {
    return Response.json(
      { error: error.message },
      { status: 401 }
    );
  }

  return Response.json(
    { error: message },
    { status: 500 }
  );
}

function convertSocialUsername(field, value) {
  if (typeof value !== "string") {
    return null;
  }

  const username = value.trim();

  if (!username) {
    return "";
  }

  // Accept usernames only, not full URLs.
  if (
    username.length > 100 ||
    /[/:?#\s]/.test(username)
  ) {
    return null;
  }

  const urls = {
    instagram: `https://www.instagram.com/${username}/`,
    twitter: `https://x.com/${username}`,
    tiktok: `https://www.tiktok.com/@${username}`,
    airbuds: `https://airbuds.fm/${username}`,
    tumblr: `https://${username}.tumblr.com`,
    ao3: `https://archiveofourown.org/users/${username}`
  };

  if (!Object.hasOwn(urls, field)) {
    return null;
  }

  return urls[field];
}

function getAvatarKey(avatarUrl, requestUrl) {
  try {
    const url = new URL(avatarUrl, requestUrl);
    const requestOrigin = new URL(requestUrl).origin;

    if (
      url.origin !== requestOrigin ||
      url.pathname !== "/api/avatar"
    ) {
      return null;
    }

    const key = url.searchParams.get("key");

    if (
      !key ||
      !/^avatars\/[a-f0-9-]+\.(gif|png|jpg|webp)$/i.test(key)
    ) {
      return null;
    }

    return key;
  } catch {
    return null;
  }
}

// GET YOUR PROFILE OR A PUBLIC PROFILE
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    let profile;

    if (username) {
      const isAdmin = await adminFlag(request);

      profile = await env.DB.prepare(`
        SELECT
          username,
          display_name,
          avatar_url,
          banner_url,
          bio,
          favourite_album,
          instagram,
          twitter,
          tiktok,
          airbuds,
          tumblr,
          ao3,
          created_at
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

      const owner = await env.DB.prepare(`
        SELECT user_id
        FROM user_profiles
        WHERE username = ?
        AND (is_public = 1 OR ? = 1)
      `).bind(username, isAdmin).first();

      const stats = await getCollectionStats(env, owner.user_id);

      return Response.json({ profile, stats });
    }

    const userId = await getUserId(request);

    profile = await env.DB.prepare(`
      SELECT
        username,
        display_name,
        avatar_url,
        banner_url,
        dashboard_banner_url,
        dashboard_banner_position_x,
        dashboard_banner_position_y,
        dashboard_banner_zoom,
        bio,
        favourite_album,
        instagram,
        twitter,
        tiktok,
        airbuds,
        tumblr,
        ao3,
        is_public,
        created_at
      FROM user_profiles
      WHERE user_id = ?
    `).bind(userId).first();

    const stats = await getCollectionStats(env, userId);

    return Response.json({
      profile: profile || null,
      stats
    });

  } catch (error) {
    return errorResponse(error, "Could not load your profile.");
  }
}

// COLLECTION STATISTICS
async function getCollectionStats(env, userId) {
  const [music, merchandise, releases] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM user_collection
      WHERE user_id = ?
    `).bind(userId).first(),

    env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM user_merchandise
      WHERE user_id = ?
    `).bind(userId).first(),

    env.DB.prepare(`
      SELECT COUNT(DISTINCT e.release_id) AS total
      FROM user_collection uc
      JOIN editions e ON e.id = uc.edition_id
      WHERE uc.user_id = ?
    `).bind(userId).first()
  ]);

  return {
    music_editions: music.total || 0,
    merchandise_items: merchandise.total || 0,
    different_releases: releases.total || 0
  };
}

// CREATE OR UPDATE YOUR PROFILE
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const username = body.username;
    const displayName = body.display_name ?? "";
    const avatarUrl = body.avatar_url ?? "";
    const bannerUrl = body.banner_url ?? "";
    const bio = body.bio ?? "";
    const favouriteAlbum = body.favourite_album ?? "";

    const isPublic = body.is_public === undefined
      ? 1
      : body.is_public === true
        ? 1
        : body.is_public === false
          ? 0
          : body.is_public;

    const dashboardBannerUrl = body.dashboard_banner_url ?? "";
    const dashboardBannerPositionX =
      body.dashboard_banner_position_x ?? 50;
    const dashboardBannerPositionY =
      body.dashboard_banner_position_y ?? 50;
    const dashboardBannerZoom =
      body.dashboard_banner_zoom ?? 1;

    const socialLinks = {};

for (const field of SOCIAL_FIELDS) {
  const convertedLink = convertSocialUsername(
    field,
    body[field] ?? ""
  );

  if (convertedLink === null) {
    return Response.json(
      { error: `Please enter a valid ${field} username.` },
      { status: 400 }
    );
  }

  socialLinks[field] = convertedLink;
}

    if (
      typeof username !== "string" ||
      !/^[a-zA-Z0-9_]{3,24}$/.test(username)
    ) {
      return Response.json(
        {
          error: "Username must be 3–24 characters and contain only letters, numbers or underscores."
        },
        { status: 400 }
      );
    }

    // Reserved usernames: only an admin can claim one, and only when changing to it.
    try {
      if (!isAdmin(userId)) {
        const current = await env.DB.prepare(`
          SELECT username FROM user_profiles WHERE user_id = ?
        `).bind(userId).first();

        const unchanged =
          current &&
          String(current.username || "").toLowerCase() === username.toLowerCase();

        if (!unchanged) {
          const reserved = await env.DB.prepare(`
            SELECT username FROM reserved_usernames WHERE username = ?
          `).bind(username.toLowerCase()).first();

          if (reserved) {
            return Response.json(
              { error: "That username is reserved. Please choose another." },
              { status: 403 }
            );
          }
        }
      }
    } catch (reservedError) {
      // The reserved list isn't set up yet; don't block saving.
      console.error("Reserved username check skipped:", reservedError.message);
    }

    if (
      typeof displayName !== "string" ||
      displayName.length > 50 ||
      typeof avatarUrl !== "string" ||
      avatarUrl.length > 2048 ||
      typeof bannerUrl !== "string" ||
      bannerUrl.length > 2048 ||
      typeof dashboardBannerUrl !== "string" ||
      dashboardBannerUrl.length > 2048 ||
      typeof bio !== "string" ||
      bio.length > 300 ||
      typeof favouriteAlbum !== "string" ||
      favouriteAlbum.length > 100 ||
      ![0, 1].includes(isPublic) ||
      typeof dashboardBannerPositionX !== "number" ||
      !Number.isFinite(dashboardBannerPositionX) ||
      dashboardBannerPositionX < 0 ||
      dashboardBannerPositionX > 100 ||
      typeof dashboardBannerPositionY !== "number" ||
      !Number.isFinite(dashboardBannerPositionY) ||
      dashboardBannerPositionY < 0 ||
      dashboardBannerPositionY > 100 ||
      typeof dashboardBannerZoom !== "number" ||
      !Number.isFinite(dashboardBannerZoom) ||
      dashboardBannerZoom < 1 ||
      dashboardBannerZoom > 3
    ) {
      return Response.json(
        { error: "Please check your profile details." },
        { status: 400 }
      );
    }

    // Get the currently saved avatar before updating the profile.
    const previousProfile = await env.DB.prepare(`
      SELECT avatar_url
      FROM user_profiles
      WHERE user_id = ?
    `).bind(userId).first();

    // Save the updated profile.
    await env.DB.prepare(`
      INSERT INTO user_profiles (
        user_id,
        username,
        display_name,
        avatar_url,
        banner_url,
        dashboard_banner_url,
        dashboard_banner_position_x,
        dashboard_banner_position_y,
        dashboard_banner_zoom,
        bio,
        favourite_album,
        instagram,
        twitter,
        tiktok,
        airbuds,
        tumblr,
        ao3,
        is_public,
        updated_at
      )
      VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
      )
      ON CONFLICT(user_id)
      DO UPDATE SET
        username = excluded.username,
        display_name = excluded.display_name,
        avatar_url = excluded.avatar_url,
        banner_url = excluded.banner_url,
        dashboard_banner_url = excluded.dashboard_banner_url,
        dashboard_banner_position_x = excluded.dashboard_banner_position_x,
        dashboard_banner_position_y = excluded.dashboard_banner_position_y,
        dashboard_banner_zoom = excluded.dashboard_banner_zoom,
        bio = excluded.bio,
        favourite_album = excluded.favourite_album,
        instagram = excluded.instagram,
        twitter = excluded.twitter,
        tiktok = excluded.tiktok,
        airbuds = excluded.airbuds,
        tumblr = excluded.tumblr,
        ao3 = excluded.ao3,
        is_public = excluded.is_public,
        updated_at = CURRENT_TIMESTAMP
    `).bind(
      userId,
      username,
      displayName,
      avatarUrl,
      bannerUrl,
      dashboardBannerUrl,
      dashboardBannerPositionX,
      dashboardBannerPositionY,
      dashboardBannerZoom,
      bio,
      favouriteAlbum,
      socialLinks.instagram,
      socialLinks.twitter,
      socialLinks.tiktok,
      socialLinks.airbuds,
      socialLinks.tumblr,
      socialLinks.ao3,
      isPublic
    ).run();

    // Clean up the previous avatar if it has been replaced or removed.
    const oldAvatarKey = getAvatarKey(
      previousProfile?.avatar_url || "",
      request.url
    );

    const newAvatarKey = getAvatarKey(
      avatarUrl,
      request.url
    );

    if (
      oldAvatarKey &&
      oldAvatarKey !== newAvatarKey &&
      env.AVATARS
    ) {
      try {
        const oldAvatar = await env.AVATARS.get(oldAvatarKey);

        if (oldAvatar?.customMetadata?.owner === userId) {
          await env.AVATARS.delete(oldAvatarKey);
        }
      } catch (cleanupError) {
        console.error("Old avatar cleanup error:", cleanupError);
      }
    }

    return Response.json({
      success: true,
      message: "Your profile has been saved."
    });

  } catch (error) {
    console.error(
      "PROFILE SAVE ERROR:",
      error.message,
      error.stack
    );

    if (
      error.message &&
      error.message.toLowerCase().includes("unique")
    ) {
      return Response.json(
        { error: "That username is already taken." },
        { status: 409 }
      );
    }

    return errorResponse(error, "Could not save your profile.");
  }
}
