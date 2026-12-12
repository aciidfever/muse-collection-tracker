
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function verifyClerkToken(token, request) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token.");

  const header = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[0]))
  );
  const claims = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[1]))
  );

  if (header.alg !== "RS256") throw new Error("Invalid token algorithm.");

  const jwksResponse = await fetch(JWKS_URL);
  if (!jwksResponse.ok) throw new Error("Could not verify sign-in.");

  const jwks = await jwksResponse.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);

  if (!jwk) throw new Error("Signing key not found.");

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
  const expectedOrigin = new URL(request.url).origin;

  if (
    !valid ||
    claims.iss !== CLERK_ISSUER ||
    !claims.sub ||
    !claims.exp ||
    claims.exp <= now ||
    (claims.nbf && claims.nbf > now) ||
    (claims.azp && claims.azp !== expectedOrigin)
  ) {
    throw new Error("Authentication failed.");
  }

  return claims.sub;
}

async function getUserId(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) throw new Error("Please sign in first.");

  return verifyClerkToken(token, request);
}

const ALLOWED_TYPES = {
  "image/gif": "gif",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp"
};

export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);

    if (!env.AVATARS) {
      throw new Error("Avatar storage is not configured.");
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file.arrayBuffer !== "function") {
      return Response.json({ error: "Please choose an image." }, { status: 400 });
    }

    if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
      return Response.json(
        { error: "Images must be smaller than 2 MB." },
        { status: 400 }
      );
    }

    const extension = ALLOWED_TYPES[file.type];

    if (!extension) {
      return Response.json(
        { error: "Please upload a GIF, PNG, JPG or WebP image." },
        { status: 400 }
      );
    }

    const key = `avatars/${crypto.randomUUID()}.${extension}`;
    const imageData = await file.arrayBuffer();

    await env.AVATARS.put(key, imageData, {
      httpMetadata: {
        contentType: file.type,
        cacheControl: "public, max-age=31536000, immutable"
      },
      customMetadata: {
        owner: userId
      }
    });

    return Response.json({
      success: true,
      avatar_url: `/api/avatar?key=${encodeURIComponent(key)}`
    });
  } catch (error) {
    console.error("Avatar upload error:", error);

    return Response.json(
      {
        error: error.message === "Please sign in first."
          ? error.message
          : "Could not upload your avatar."
      },
      {
        status: error.message === "Please sign in first." ? 401 : 500
      }
    );
  }
}

export async function onRequestGet({ request, env }) {
  try {
    if (!env.AVATARS) {
      return new Response("Avatar storage is not configured.", { status: 500 });
    }

    const url = new URL(request.url);
    const key = url.searchParams.get("key");

    if (!key || !/^avatars\/[a-f0-9-]+\.(gif|png|jpg|webp)$/i.test(key)) {
      return new Response("Avatar not found.", { status: 404 });
    }

    const object = await env.AVATARS.get(key);

    if (!object) {
      return new Response("Avatar not found.", { status: 404 });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");

    return new Response(object.body, { headers });
  } catch (error) {
    console.error("Avatar retrieval error:", error);
    return new Response("Could not load avatar.", { status: 500 });
  }
}
