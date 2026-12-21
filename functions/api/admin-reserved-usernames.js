const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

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
  return userId === ADMIN_USER_ID ? userId : null;
}

// RESERVED USERNAMES (admin only): list, reserve and unreserve
export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (!(await requireAdmin(request))) {
    return Response.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    if (request.method === "GET") {
      const result = await env.DB.prepare(`
        SELECT username, note, created_at
        FROM reserved_usernames
        ORDER BY username
      `).all();

      return Response.json({ success: true, reserved: result.results || [] });
    }

    if (request.method === "POST") {
      const body = await request.json();
      const username = String(body.username || "").trim().toLowerCase();
      const note = String(body.note || "").trim().slice(0, 100);

      if (!/^[a-z0-9_]{3,24}$/.test(username)) {
        return Response.json(
          { error: "Usernames are 3–24 letters, numbers or underscores." },
          { status: 400 }
        );
      }

      await env.DB.prepare(`
        INSERT INTO reserved_usernames (username, note)
        VALUES (?, ?)
        ON CONFLICT(username) DO UPDATE SET note = excluded.note
      `).bind(username, note).run();

      const holder = await env.DB.prepare(`
        SELECT username FROM user_profiles WHERE LOWER(username) = ?
      `).bind(username).first();

      return Response.json({ success: true, already_in_use: Boolean(holder) });
    }

    if (request.method === "DELETE") {
      const body = await request.json();
      const username = String(body.username || "").trim().toLowerCase();

      if (!username) {
        return Response.json({ error: "A username is required." }, { status: 400 });
      }

      await env.DB.prepare(`
        DELETE FROM reserved_usernames WHERE username = ?
      `).bind(username).run();

      return Response.json({ success: true });
    }

    return Response.json({ error: "Method not allowed" }, { status: 405 });

  } catch (error) {
    console.error("RESERVED USERNAMES ERROR:", error);

    return Response.json(
      { error: "Could not process reserved usernames. Has the SQL been run?" },
      { status: 500 }
    );
  }
}
