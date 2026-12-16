
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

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

  if (
    claims.iss !== CLERK_ISSUER ||
    !claims.sub ||
    typeof claims.exp !== "number" ||
    claims.exp <= now ||
    (claims.nbf && claims.nbf > now)
  ) {
    throw new Error("Authentication failed");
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
}

async function getUserId(request) {
  const token = request.headers
    .get("Authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!token) {
    throw new Error("Please sign in first.");
  }

  return verifyClerkToken(
    token,
    new URL(request.url).origin
  );
}

async function getOptionalUserId(request) {
  if (!request.headers.get("Authorization")) {
    return null;
  }

  return getUserId(request);
}

async function libraryItemExists(env, itemId) {
  const item = await env.DB.prepare(`
    SELECT id
    FROM library_items
    WHERE id = ?
  `).bind(itemId).first();

  return !!item;
}

function isAdmin(env, userId) {
  return Boolean(
    userId &&
    env.ADMIN_USER_ID &&
    userId === env.ADMIN_USER_ID
  );
}

// GET COMMENTS FOR A LIBRARY ITEM
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const itemId = url.searchParams.get("item_id");

    if (!itemId || itemId.length > 100) {
      return Response.json(
        { error: "A valid library item ID is required." },
        { status: 400 }
      );
    }

    if (!await libraryItemExists(env, itemId)) {
      return Response.json(
        { error: "Library item not found." },
        { status: 404 }
      );
    }

    const viewerUserId = await getOptionalUserId(request);
    const viewerIsAdmin = isAdmin(env, viewerUserId);

    const result = await env.DB.prepare(`
      SELECT
        library_comments.id,
        library_comments.user_id,
        library_comments.content,
        library_comments.created_at,
        CASE WHEN user_profiles.is_public = 1
          THEN user_profiles.username
          ELSE NULL
        END AS username,
        CASE WHEN user_profiles.is_public = 1
          THEN user_profiles.display_name
          ELSE NULL
        END AS display_name,
        CASE WHEN user_profiles.is_public = 1
          THEN user_profiles.avatar_url
          ELSE NULL
        END AS avatar_url
      FROM library_comments
      LEFT JOIN user_profiles
        ON user_profiles.user_id = library_comments.user_id
      WHERE library_comments.library_item_id = ?
      ORDER BY
        library_comments.created_at DESC,
        library_comments.id DESC
    `).bind(itemId).all();

    const comments = (result.results || []).map(comment => ({
      id: comment.id,
      content: comment.content,
      created_at: comment.created_at,
      username: comment.username,
      display_name: comment.display_name,
      avatar_url: comment.avatar_url,
      can_delete: Boolean(
        viewerUserId &&
        (
          viewerIsAdmin ||
          viewerUserId === comment.user_id
        )
      )
    }));

    return Response.json({ comments });

  } catch (error) {
    console.error("LIBRARY COMMENTS GET ERROR:", error);

    if (error.message === "Please sign in first.") {
      return Response.json(
        { error: error.message },
        { status: 401 }
      );
    }

    return Response.json(
      { error: "Could not load comments." },
      { status: 500 }
    );
  }
}

// POST A COMMENT
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);

    let body;

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const itemId = body.item_id;
    const content = body.content;

    if (
      typeof itemId !== "string" ||
      !itemId.trim() ||
      itemId.length > 100
    ) {
      return Response.json(
        { error: "A valid library item ID is required." },
        { status: 400 }
      );
    }

    if (
      typeof content !== "string" ||
      !content.trim() ||
      content.trim().length > 1000
    ) {
      return Response.json(
        { error: "Comments must be between 1 and 1,000 characters." },
        { status: 400 }
      );
    }

    if (!await libraryItemExists(env, itemId)) {
      return Response.json(
        { error: "Library item not found." },
        { status: 404 }
      );
    }

    const profile = await env.DB.prepare(`
      SELECT username, display_name, avatar_url
      FROM user_profiles
      WHERE user_id = ?
    `).bind(userId).first();

    if (!profile) {
      return Response.json(
        { error: "Please set up your Muse Archive profile before commenting." },
        { status: 403 }
      );
    }

    const cleanContent = content.trim();

    const insertResult = await env.DB.prepare(`
      INSERT INTO library_comments (
        library_item_id,
        user_id,
        content
      )
      VALUES (?, ?, ?)
    `).bind(
      itemId,
      userId,
      cleanContent
    ).run();

    const comment = await env.DB.prepare(`
      SELECT
        library_comments.id,
        library_comments.content,
        library_comments.created_at,
        CASE WHEN user_profiles.is_public = 1
          THEN user_profiles.username
          ELSE NULL
        END AS username,
        CASE WHEN user_profiles.is_public = 1
          THEN user_profiles.display_name
          ELSE NULL
        END AS display_name,
        CASE WHEN user_profiles.is_public = 1
          THEN user_profiles.avatar_url
          ELSE NULL
        END AS avatar_url
      FROM library_comments
      LEFT JOIN user_profiles
        ON user_profiles.user_id = library_comments.user_id
      WHERE library_comments.id = ?
    `).bind(insertResult.meta.last_row_id).first();

    return Response.json({
      success: true,
      comment: {
        ...comment,
        can_delete: true
      }
    }, { status: 201 });

  } catch (error) {
    console.error("LIBRARY COMMENTS POST ERROR:", error);

    if (error.message === "Please sign in first.") {
      return Response.json(
        { error: error.message },
        { status: 401 }
      );
    }

    return Response.json(
      { error: "Could not post your comment." },
      { status: 500 }
    );
  }
}

// DELETE A COMMENT
export async function onRequestDelete({ request, env }) {
  try {
    const userId = await getUserId(request);
    const url = new URL(request.url);
    const commentId = Number(url.searchParams.get("id"));

    if (!Number.isSafeInteger(commentId) || commentId <= 0) {
      return Response.json(
        { error: "Invalid comment." },
        { status: 400 }
      );
    }

    const comment = await env.DB.prepare(`
      SELECT id, user_id
      FROM library_comments
      WHERE id = ?
    `).bind(commentId).first();

    if (!comment) {
      return Response.json(
        { error: "Comment not found." },
        { status: 404 }
      );
    }

    if (
      comment.user_id !== userId &&
      !isAdmin(env, userId)
    ) {
      return Response.json(
        { error: "You cannot delete this comment." },
        { status: 403 }
      );
    }

    await env.DB.prepare(`
      DELETE FROM library_comments
      WHERE id = ?
    `).bind(commentId).run();

    return Response.json({
      success: true,
      message: "Comment deleted."
    });

  } catch (error) {
    console.error("LIBRARY COMMENTS DELETE ERROR:", error);

    if (error.message === "Please sign in first.") {
      return Response.json(
        { error: error.message },
        { status: 401 }
      );
    }

    return Response.json(
      { error: "Could not delete comment." },
      { status: 500 }
    );
  }
}
