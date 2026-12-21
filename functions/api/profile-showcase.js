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

function errorResponse(error) {
  console.error("Profile showcase API:", error);

  const message = error.message || "Something went wrong.";

  return Response.json(
    { error: message },
    {
      status: message === "Please sign in first." ? 401 : 500
    }
  );
}

// LOAD SHOWCASE ITEMS
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    let userId;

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

      userId = profile.user_id;
    } else {
      userId = await getUserId(request);
    }

    const result = await env.DB.prepare(`
      SELECT
        id,
        edition_id,
        merchandise_id,
        sort_order
      FROM user_profile_showcase
      WHERE user_id = ?
      ORDER BY sort_order ASC, added_at DESC
    `).bind(userId).all();

    const showcase = await Promise.all(
      result.results.map(async item => {
        if (item.edition_id) {
          const edition = await env.DB.prepare(`
            SELECT
              e.id,
              e.format,
              e.edition_name,
              e.region,
              r.title AS release_title,
              CASE
                WHEN r.id = 'will-of-the-people'
                THEN 'images/wotp.jpg'
                ELSE 'images/' || r.id || '.jpg'
              END AS image
            FROM editions e
            JOIN releases r ON r.id = e.release_id
            WHERE e.id = ?
          `).bind(item.edition_id).first();

          if (!edition) return null;

          return {
            showcase_id: item.id,
            item_type: "music",
            item_id: edition.id,
            title: edition.release_title,
            subtitle: edition.edition_name || edition.format,
            image: edition.image,
            url: `edition?id=${encodeURIComponent(edition.id)}`
          };
        }

        if (item.merchandise_id) {
          const merchandise = await env.DB.prepare(`
            SELECT
              id,
              name,
              category,
              subcategory
            FROM merchandise
            WHERE id = ?
          `).bind(item.merchandise_id).first();

          if (!merchandise) return null;

          const image = await env.DB.prepare(`
            SELECT image_path
            FROM merchandise_images
            WHERE merchandise_id = ?
            ORDER BY sort_order ASC, id ASC
            LIMIT 1
          `).bind(merchandise.id).first();

          return {
            showcase_id: item.id,
            item_type: "merchandise",
            item_id: merchandise.id,
            title: merchandise.name,
            subtitle: merchandise.subcategory || merchandise.category,
            image: image?.image_path || null,
            url: `merchandise-item.html?id=${encodeURIComponent(merchandise.id)}`
          };
        }

        return null;
      })
    );

    return Response.json({
      showcase: showcase.filter(Boolean)
    });

  } catch (error) {
    return errorResponse(error);
  }
}

// ADD AN ITEM TO YOUR SHOWCASE
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const editionId = body.edition_id || null;
    const merchandiseId = body.merchandise_id || null;

    if (
      Boolean(editionId) === Boolean(merchandiseId) ||
      (editionId && typeof editionId !== "string") ||
      (merchandiseId && typeof merchandiseId !== "string")
    ) {
      return Response.json(
        { error: "Choose one music edition or merchandise item." },
        { status: 400 }
      );
    }

    if (editionId) {
      const owned = await env.DB.prepare(`
        SELECT id
        FROM user_collection
        WHERE user_id = ?
        AND edition_id = ?
      `).bind(userId, editionId).first();

      if (!owned) {
        return Response.json(
          { error: "You can only showcase music editions you own." },
          { status: 403 }
        );
      }

      const edition = await env.DB.prepare(`
        SELECT id FROM editions WHERE id = ?
      `).bind(editionId).first();

      if (!edition) {
        return Response.json(
          { error: "Edition not found." },
          { status: 404 }
        );
      }
    }

    if (merchandiseId) {
      const owned = await env.DB.prepare(`
        SELECT id
        FROM user_merchandise
        WHERE user_id = ?
        AND merchandise_id = ?
      `).bind(userId, merchandiseId).first();

      if (!owned) {
        return Response.json(
          { error: "You can only showcase merchandise you own." },
          { status: 403 }
        );
      }

      const merchandise = await env.DB.prepare(`
        SELECT id FROM merchandise WHERE id = ?
      `).bind(merchandiseId).first();

      if (!merchandise) {
        return Response.json(
          { error: "Merchandise item not found." },
          { status: 404 }
        );
      }
    }

    const count = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM user_profile_showcase
      WHERE user_id = ?
    `).bind(userId).first();

    if (count.total >= 12) {
      return Response.json(
        { error: "Your showcase can contain up to 12 items." },
        { status: 400 }
      );
    }

    const result = await env.DB.prepare(`
      INSERT OR IGNORE INTO user_profile_showcase (
        user_id,
        edition_id,
        merchandise_id,
        sort_order
      )
      VALUES (?, ?, ?, ?)
    `).bind(
      userId,
      editionId,
      merchandiseId,
      count.total
    ).run();

    if (!result.meta.changes) {
      return Response.json(
        { error: "This item is already in your showcase." },
        { status: 409 }
      );
    }

    return Response.json({
      success: true,
      message: "Item added to your showcase."
    });

  } catch (error) {
    return errorResponse(error);
  }
}

// REMOVE AN ITEM FROM YOUR SHOWCASE
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();

    const showcaseId = Number(body.showcase_id);

    if (!Number.isInteger(showcaseId) || showcaseId <= 0) {
      return Response.json(
        { error: "A valid showcase item is required." },
        { status: 400 }
      );
    }

    const result = await env.DB.prepare(`
      DELETE FROM user_profile_showcase
      WHERE id = ?
      AND user_id = ?
    `).bind(showcaseId, userId).run();

    if (!result.meta.changes) {
      return Response.json(
        { error: "Showcase item not found." },
        { status: 404 }
      );
    }

    return Response.json({
      success: true,
      message: "Item removed from your showcase."
    });

  } catch (error) {
    return errorResponse(error);
  }
}
