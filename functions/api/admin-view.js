const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;
const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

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


// 1 when the request comes from the signed-in admin, otherwise 0.
// Never throws: a missing or bad token simply means "not admin".
export async function adminFlag(request) {
  try {
    const token = request.headers
      .get("Authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim();

    if (!token) return 0;

    const userId = await verifyClerkToken(token, new URL(request.url).origin);
    return userId === ADMIN_USER_ID ? 1 : 0;
  } catch {
    return 0;
  }
}
