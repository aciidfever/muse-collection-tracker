
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

function decodeBase64Url(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const binary = atob(base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeJwtPart(value) {
  return JSON.parse(
    new TextDecoder().decode(decodeBase64Url(value))
  );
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

    if (!valid) return null;
    if (payload.iss !== CLERK_ISSUER) return null;
    if (!payload.sub) return null;
    if (payload.exp <= Date.now() / 1000) return null;
    if (payload.nbf && payload.nbf > Date.now() / 1000) return null;

    if (
      payload.azp &&
      payload.azp !== new URL(request.url).origin
    ) return null;

    return payload.sub;
  } catch {
    return null;
  }
}

async function requireAdmin(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) return null;

  const userId = await verifyToken(token, request);

  return userId === ADMIN_USER_ID ? userId : null;
}

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const adminId = await requireAdmin(request);

  if (!adminId) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 403 }
    );
  }

  try {
    if (request.method === "GET") {
      const url = new URL(request.url);
      const username = url.searchParams.get("username");

      // Look up one member and their assigned tags.
      if (username) {
        const member = await env.DB.prepare(`
          SELECT user_id, username, display_name
          FROM user_profiles
          WHERE username = ?
        `).bind(username.trim()).first();

        if (!member) {
          return Response.json(
            { error: "Member not found." },
            { status: 404 }
          );
        }

        const result = await env.DB.prepare(`
          SELECT id, tag_name, tag_color, sort_order
          FROM user_profile_tags
          WHERE user_id = ?
          ORDER BY sort_order ASC, id ASC
        `).bind(member.user_id).all();

        return Response.json({
          success: true,
          member,
          tags: result.results || []
        });
      }

      // Otherwise, return all assigned tags.
      const result = await env.DB.prepare(`
        SELECT
          t.id,
          t.user_id,
          t.tag_name,
          t.tag_color,
          t.sort_order,
          p.username,
          p.display_name
        FROM user_profile_tags t
        LEFT JOIN user_profiles p ON p.user_id = t.user_id
        ORDER BY p.username, t.sort_order, t.id
      `).all();

      return Response.json({
        success: true,
        tags: result.results || []
      });
    }
    
    if (request.method === "POST") {
      const body = await request.json();

      const userId = String(body.user_id || "").trim();
      const tagName = String(body.tag_name || "").trim();
      const tagColor = String(body.tag_color || "burgundy").trim();

      const allowedColors = [
        "burgundy",
        "red",
        "pink",
        "purple",
        "blue",
        "green",
        "orange",
        "gold",
        "grey"
      ];

      if (!userId || !tagName || tagName.length > 30) {
        return Response.json(
          { error: "A valid user ID and tag name are required." },
          { status: 400 }
        );
      }

      if (!allowedColors.includes(tagColor)) {
        return Response.json(
          { error: "Invalid tag colour." },
          { status: 400 }
        );
      }

      const member = await env.DB.prepare(`
        SELECT user_id FROM user_profiles WHERE user_id = ?
      `).bind(userId).first();

      if (!member) {
        return Response.json(
          { error: "Member profile not found." },
          { status: 404 }
        );
      }

      await env.DB.prepare(`
        INSERT OR IGNORE INTO user_profile_tags
          (user_id, tag_name, tag_color)
        VALUES (?, ?, ?)
      `).bind(userId, tagName, tagColor).run();

      return Response.json({ success: true });
    }

    if (request.method === "DELETE") {
      const body = await request.json();
      const tagId = Number(body.id);

      if (!Number.isInteger(tagId) || tagId <= 0) {
        return Response.json(
          { error: "A valid tag ID is required." },
          { status: 400 }
        );
      }

      await env.DB.prepare(`
        DELETE FROM user_profile_tags WHERE id = ?
      `).bind(tagId).run();

      return Response.json({ success: true });
    }

    return Response.json(
      { error: "Method not allowed" },
      { status: 405 }
    );
  } catch (error) {
    console.error("ADMIN TAGS ERROR:", error);

    return Response.json(
      { error: "Could not process admin tags." },
      { status: 500 }
    );
  }
}
