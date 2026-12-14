
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;
const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);

  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function getUserId(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) throw new Error("Please sign in first.");

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token.");

  const header = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[0]))
  );

  const claims = JSON.parse(
    new TextDecoder().decode(decodeBase64Url(parts[1]))
  );

  if (header.alg !== "RS256") throw new Error("Invalid token.");

  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error("Could not verify sign-in.");

  const jwks = await response.json();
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

function jsonResponse(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store"
    }
  });
}

async function requireAdmin(request) {
  const userId = await getUserId(request);

  if (userId !== ADMIN_USER_ID) {
    throw new Error("Forbidden.");
  }

  return userId;
}

export async function onRequestGet({ request, env }) {
  try {
    await requireAdmin(request);

    if (!env.DB) {
      return jsonResponse({
        success: false,
        error: "Database is not configured."
      }, 500);
    }

    const result = await env.DB.prepare(`
      SELECT
        s.id,
        s.user_id,
        s.name,
        s.category,
        s.subcategory,
        s.authenticity,
        s.description,
        s.release_year,
        s.tour_or_album,
        s.manufacturer,
        s.exclusive_to,
        s.limited_quantity,
        s.notes,
        s.status,
        s.submitted_at,
        s.reviewed_at,
        s.reviewed_by,
        s.admin_note,
        (
          SELECT COUNT(*)
          FROM merch_submission_images i
          WHERE i.submission_id = s.id
        ) AS image_count
      FROM merch_submissions s
      ORDER BY
        CASE WHEN s.status = 'pending' THEN 0 ELSE 1 END,
        s.submitted_at DESC
    `).all();

    const submissions = result.results || [];

    const imageResult = await env.DB.prepare(`
      SELECT
        id,
        submission_id,
        image_path,
        caption,
        sort_order
      FROM merch_submission_images
      ORDER BY sort_order ASC
    `).all();

    const images = imageResult.results || [];

    for (const submission of submissions) {
      submission.images = images.filter(
        image => image.submission_id === submission.id
      );
    }

    return jsonResponse({
      success: true,
      submissions
    });

  } catch (error) {
    console.error("Admin merchandise submissions GET error:", error);

    const status =
      error.message === "Please sign in first." ? 401 :
      error.message === "Forbidden." ? 403 : 500;

    return jsonResponse({
      success: false,
      error: error.message === "Please sign in first."
        ? error.message
        : error.message === "Forbidden."
          ? "You are not authorized to access this page."
          : "Could not load merchandise submissions."
    }, status);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const adminUserId = await requireAdmin(request);

    if (!env.DB) {
      return jsonResponse({
        success: false,
        error: "Database is not configured."
      }, 500);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return jsonResponse({
        success: false,
        error: "Invalid request data."
      }, 400);
    }

    const submissionId = String(body.id || "").trim();
    const action = String(body.action || "").trim().toLowerCase();
    const adminNote = String(body.admin_note || "").trim();

    if (!submissionId) {
      return jsonResponse({
        success: false,
        error: "Submission ID is required."
      }, 400);
    }

    if (!["approved", "denied"].includes(action)) {
      return jsonResponse({
        success: false,
        error: "Choose approve or deny."
      }, 400);
    }

    if (action === "denied" && !adminNote) {
      return jsonResponse({
        success: false,
        error: "Please provide a note explaining why this submission was denied."
      }, 400);
    }

    if (adminNote.length > 2000) {
      return jsonResponse({
        success: false,
        error: "Admin notes cannot exceed 2000 characters."
      }, 400);
    }

    const result = await env.DB.prepare(`
      UPDATE merch_submissions
      SET
        status = ?,
        admin_note = ?,
        rejection_reason = ?,
        reviewed_at = CURRENT_TIMESTAMP,
        reviewed_by = ?
      WHERE id = ?
        AND status = 'pending'
    `).bind(
      action,
      adminNote || null,
      action === "denied" ? adminNote : null,
      adminUserId,
      submissionId
    ).run();

    if (!result.meta || result.meta.changes !== 1) {
      const existing = await env.DB.prepare(`
        SELECT id, status
        FROM merch_submissions
        WHERE id = ?
      `).bind(submissionId).first();

      if (!existing) {
        return jsonResponse({
          success: false,
          error: "Submission not found."
        }, 404);
      }

      return jsonResponse({
        success: false,
        error: "This submission has already been reviewed."
      }, 409);
    }

    return jsonResponse({
      success: true,
      message: action === "approved"
        ? "Submission approved."
        : "Submission denied.",
      status: action
    });

  } catch (error) {
    console.error("Admin merchandise submissions POST error:", error);

    const status =
      error.message === "Please sign in first." ? 401 :
      error.message === "Forbidden." ? 403 : 500;

    return jsonResponse({
      success: false,
      error: error.message === "Please sign in first."
        ? error.message
        : error.message === "Forbidden."
          ? "You are not authorized to perform this action."
          : "Could not review merchandise submission."
    }, status);
  }
}
