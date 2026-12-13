const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

function decodeBase64Url(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const binary = atob(base64);

  return Uint8Array.from(
    binary,
    char => char.charCodeAt(0)
  );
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

    const keyData = jwks.keys.find(
      key => key.kid === header.kid
    );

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
      new TextEncoder().encode(
        `${parts[0]}.${parts[1]}`
      )
    );

    if (!valid) return null;
    if (payload.iss !== CLERK_ISSUER) return null;
    if (!payload.sub) return null;
    if (payload.exp <= Date.now() / 1000) return null;

    if (
      payload.nbf &&
      payload.nbf > Date.now() / 1000
    ) return null;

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
  const authorization =
    request.headers.get("Authorization") || "";

  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) return null;

  const userId = await verifyToken(token, request);

  return userId === ADMIN_USER_ID ? userId : null;
}

function cleanText(value, maxLength = 5000) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim().slice(0, maxLength);
}

function nullableInteger(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const number = Number(value);

  if (!Number.isInteger(number) || number < 0) {
    return NaN;
  }

  return number;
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

    // GET MERCHANDISE
    if (request.method === "GET") {
      const url = new URL(request.url);

      const search = cleanText(
        url.searchParams.get("search"),
        150
      );

      let query = `
        SELECT
          id,
          name,
          category,
          subcategory,
          authenticity,
          description,
          release_year,
          tour_or_album,
          manufacturer,
          exclusive_to,
          limited_quantity,
          notes,
          photo_credit_username,
          photo_credit_type,
          photo_credit_url
        FROM merchandise
      `;

      const bindings = [];

      if (search) {
        query += ` WHERE name LIKE ?`;
        bindings.push(`%${search}%`);
      }

      query += `
        ORDER BY name COLLATE NOCASE
        LIMIT 100
      `;

      let statement = env.DB.prepare(query);

      if (bindings.length) {
        statement = statement.bind(...bindings);
      }

      const result = await statement.all();

      const merchandise = await Promise.all(
        (result.results || []).map(async item => {
          const imageResult = await env.DB.prepare(`
            SELECT
              id,
              merchandise_id,
              image_path,
              caption,
              sort_order
            FROM merchandise_images
            WHERE merchandise_id = ?
            ORDER BY sort_order, id
          `)
            .bind(item.id)
            .all();

          return {
            ...item,
            images: imageResult.results || []
          };
        })
      );

      return Response.json({
        success: true,
        merchandise
      });
    }

    // SAVE MERCHANDISE
    if (request.method === "POST") {
      const body = await request.json();

      const item = body.item;

      if (!item || !item.id) {
        return Response.json(
          { error: "A merchandise item ID is required." },
          { status: 400 }
        );
      }

      const existing = await env.DB.prepare(`
        SELECT id FROM merchandise WHERE id = ?
      `)
        .bind(String(item.id))
        .first();

      if (!existing) {
        return Response.json(
          { error: "Merchandise item not found." },
          { status: 404 }
        );
      }

      const name = cleanText(item.name, 200);
      const category = cleanText(item.category, 100);

      if (!name || !category) {
        return Response.json(
          { error: "Name and category are required." },
          { status: 400 }
        );
      }

      const releaseYear = nullableInteger(
        item.release_year
      );

      const limitedQuantity = nullableInteger(
        item.limited_quantity
      );

      if (
        Number.isNaN(releaseYear) ||
        Number.isNaN(limitedQuantity)
      ) {
        return Response.json(
          { error: "Release year and limited quantity must be valid whole numbers." },
          { status: 400 }
        );
      }

      const creditUsername = cleanText(
        item.photo_credit_username,
        100
      );

      const creditType = cleanText(
        item.photo_credit_type,
        20
      );

      const creditUrl = cleanText(
        item.photo_credit_url,
        1000
      );

      if (
        creditType &&
        !["profile", "social"].includes(creditType)
      ) {
        return Response.json(
          { error: "Invalid photo credit link type." },
          { status: 400 }
        );
      }

      if (
        creditType === "social" &&
        creditUrl &&
        !/^https:\/\/\S+$/i.test(creditUrl)
      ) {
        return Response.json(
          { error: "Photo credit social links must use HTTPS." },
          { status: 400 }
        );
      }

      const images = Array.isArray(body.images)
        ? body.images
        : [];

      const statements = [];

      statements.push(
        env.DB.prepare(`
          UPDATE merchandise
          SET
            name = ?,
            category = ?,
            subcategory = ?,
            authenticity = ?,
            description = ?,
            release_year = ?,
            tour_or_album = ?,
            manufacturer = ?,
            exclusive_to = ?,
            limited_quantity = ?,
            notes = ?,
            photo_credit_username = ?,
            photo_credit_type = ?,
            photo_credit_url = ?
          WHERE id = ?
        `).bind(
          name,
          category,
          cleanText(item.subcategory, 100),
          cleanText(item.authenticity, 100) || "Official",
          cleanText(item.description),
          releaseYear,
          cleanText(item.tour_or_album, 200),
          cleanText(item.manufacturer, 200),
          cleanText(item.exclusive_to, 200),
          limitedQuantity,
          cleanText(item.notes),
          creditUsername || null,
          creditUsername ? creditType || null : null,
          creditUsername && creditType === "social"
            ? creditUrl || null
            : null,
          String(item.id)
        )
      );

      // UPDATE PHOTO CAPTIONS AND ORDER
      for (const image of images) {
        const imageId = Number(image.id);
        const sortOrder = Number(image.sort_order);

        if (
          !Number.isInteger(imageId) ||
          imageId <= 0 ||
          !Number.isInteger(sortOrder) ||
          sortOrder < 0
        ) {
          return Response.json(
            { error: "Invalid photo ID or display order." },
            { status: 400 }
          );
        }

        statements.push(
          env.DB.prepare(`
            UPDATE merchandise_images
            SET
              caption = ?,
              sort_order = ?
            WHERE id = ?
              AND merchandise_id = ?
          `).bind(
            cleanText(image.caption, 500),
            sortOrder,
            imageId,
            String(item.id)
          )
        );
      }

      await env.DB.batch(statements);

      return Response.json({
        success: true,
        message: "Merchandise updated successfully."
      });
    }

    return Response.json(
      { error: "Method not allowed." },
      { status: 405 }
    );

  } catch (error) {
    console.error("ADMIN MERCHANDISE ERROR:", error);

    return Response.json(
      { error: "Could not process merchandise request." },
      { status: 500 }
    );
  }
}
