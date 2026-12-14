const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;
const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

function decodeBase64Url(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeJwtPart(value) {
  return JSON.parse(
    new TextDecoder().decode(decodeBase64Url(value))
  );
}

async function verifyAdmin(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) return false;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;

    const header = decodeJwtPart(parts[0]);
    const payload = decodeJwtPart(parts[1]);

    if (header.alg !== "RS256" || !header.kid) return false;
    if (payload.iss !== CLERK_ISSUER) return false;
    if (payload.sub !== ADMIN_USER_ID) return false;
    if (!payload.exp || payload.exp <= Date.now() / 1000) return false;
    if (payload.nbf && payload.nbf > Date.now() / 1000) return false;

    const jwksResponse = await fetch(JWKS_URL);
    if (!jwksResponse.ok) return false;

    const jwks = await jwksResponse.json();
    const jwk = jwks.keys?.find(key => key.kid === header.kid);

    if (!jwk) return false;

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

    return valid;
  } catch (error) {
    console.error("Storage audit authentication error:", error);
    return false;
  }
}

function getStoredKey(value, requestUrl, expectedPath, prefix) {
  if (typeof value !== "string" || !value) return null;

  try {
    const url = new URL(value, requestUrl);

    if (url.origin !== new URL(requestUrl).origin) return null;
    if (url.pathname !== expectedPath) return null;

    const key = url.searchParams.get("key");

    if (!key || !key.startsWith(prefix)) return null;

    return key;
  } catch {
    return null;
  }
}

export async function onRequestGet({ request, env }) {
  try {
    if (!(await verifyAdmin(request))) {
      return Response.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!env.AVATARS || !env.DB) {
      return Response.json(
        { success: false, error: "Storage or database binding is missing." },
        { status: 500 }
      );
    }

    // Find every image currently referenced by a saved profile.
    const profiles = await env.DB.prepare(`
      SELECT user_id, avatar_url, banner_url, dashboard_banner_url
      FROM user_profiles
    `).all();

    const activeKeys = new Map();

    function markActive(key, usage) {
      if (!key) return;

      if (!activeKeys.has(key)) {
        activeKeys.set(key, new Set());
      }

      activeKeys.get(key).add(usage);
    }

    for (const profile of profiles.results || []) {
      markActive(
        getStoredKey(profile.avatar_url, request.url, "/api/avatar", "avatars/"),
        "Profile avatar"
      );

      markActive(
        getStoredKey(profile.banner_url, request.url, "/api/avatar", "avatars/"),
        "Profile banner"
      );

      markActive(
        getStoredKey(
          profile.dashboard_banner_url,
          request.url,
          "/api/dashboard-banner",
          "dashboard-banners/"
        ),
        "Dashboard banner"
      );
    }

    // List every object in the R2 bucket, including unexpected folders.
    const objects = [];
    let cursor;

    do {
      const result = await env.AVATARS.list(
        cursor ? { cursor } : {}
      );

      objects.push(...result.objects);

      cursor = result.truncated ? result.cursor : undefined;
    } while (cursor);

    const auditedObjects = objects.map(object => {
      const usage = activeKeys.get(object.key);

      return {
        key: object.key,
        size: object.size,
        uploaded: object.uploaded
          ? new Date(object.uploaded).toISOString()
          : null,
        active: Boolean(usage),
        usage: usage ? [...usage] : []
      };
    });

    auditedObjects.sort((a, b) => a.key.localeCompare(b.key));

    const activeObjects = auditedObjects.filter(object => object.active);
    const unusedObjects = auditedObjects.filter(object => !object.active);

    const totalBytes = auditedObjects.reduce(
      (total, object) => total + object.size,
      0
    );

    const unusedBytes = unusedObjects.reduce(
      (total, object) => total + object.size,
      0
    );

    return Response.json({
      success: true,
      summary: {
        totalObjects: auditedObjects.length,
        activeObjects: activeObjects.length,
        unusedObjects: unusedObjects.length,
        totalBytes,
        unusedBytes,
        totalMB: Number((totalBytes / 1024 / 1024).toFixed(2)),
        unusedMB: Number((unusedBytes / 1024 / 1024).toFixed(2))
      },
      objects: auditedObjects
    });
  } catch (error) {
    console.error("Storage audit error:", error);

    return Response.json(
      {
        success: false,
        error: "The storage audit could not be completed."
      },
      { status: 500 }
    );
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    if (!(await verifyAdmin(request))) {
      return Response.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!env.AVATARS || !env.DB) {
      return Response.json(
        { success: false, error: "Storage or database binding is missing." },
        { status: 500 }
      );
    }

    const url = new URL(request.url);
    const key = url.searchParams.get("key");

    if (
      !key ||
      !(
        /^avatars\/[a-f0-9-]+\.(gif|png|jpg|webp)$/i.test(key) ||
        /^dashboard-banners\/[A-Za-z0-9_-]+\/[a-f0-9-]+\.(gif|png|jpg|webp)$/i.test(key)
      )
    ) {
      return Response.json(
        { success: false, error: "Invalid file key." },
        { status: 400 }
      );
    }

    // Recheck all profiles before deleting.
    const profiles = await env.DB.prepare(`
      SELECT avatar_url, banner_url, dashboard_banner_url
      FROM user_profiles
    `).all();

    for (const profile of profiles.results || []) {
      const activeKeys = [
        getStoredKey(profile.avatar_url, request.url, "/api/avatar", "avatars/"),
        getStoredKey(profile.banner_url, request.url, "/api/avatar", "avatars/"),
        getStoredKey(
          profile.dashboard_banner_url,
          request.url,
          "/api/dashboard-banner",
          "dashboard-banners/"
        )
      ];

      if (activeKeys.includes(key)) {
        return Response.json(
          {
            success: false,
            error: "This file is currently used by a profile and cannot be deleted."
          },
          { status: 409 }
        );
      }
    }

    // Verify the file and its ownership metadata.
    const object = await env.AVATARS.get(key);

    if (!object) {
      return Response.json(
        { success: false, error: "File not found." },
        { status: 404 }
      );
    }

    const owner = object.customMetadata?.owner;

    if (!owner || typeof owner !== "string") {
      return Response.json(
        {
          success: false,
          error: "File ownership could not be verified. Nothing was deleted."
        },
        { status: 403 }
      );
    }

    if (
      key.startsWith("dashboard-banners/") &&
      !key.startsWith(`dashboard-banners/${owner}/`)
    ) {
      return Response.json(
        {
          success: false,
          error: "File ownership does not match its folder. Nothing was deleted."
        },
        { status: 403 }
      );
    }

    await env.AVATARS.delete(key);

    return Response.json({
      success: true,
      deleted: key
    });

  } catch (error) {
    console.error("Storage cleanup error:", error);

    return Response.json(
      {
        success: false,
        error: "The file could not be safely deleted."
      },
      { status: 500 }
    );
  }
}
