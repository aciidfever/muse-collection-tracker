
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

const CATEGORIES = {
  "Accessories": [
    "Badges",
    "Bags",
    "Keychains",
    "Patches",
    "Pins",
    "Socks",
    "Wristbands & Necklaces"
  ],
  "Books & Magazines": [
    "Tour Programmes"
  ],
  "Collectibles": [
    "Bottles & Cups",
    "Memorabilia",
    "Postcards"
  ],
  "Hats": [
    "Baseball Caps",
    "Beanies",
    "Trucker Hats"
  ],
  "Jackets": [
    "Crewnecks",
    "Hoodies",
    "Sweatshirts",
    "Track Jackets",
    "Windbreakers"
  ],
  "Other": [
    "Miscellaneous"
  ],
  "Posters": [
    "Album Posters",
    "Tour Posters"
  ],
  "Shirts": [
    "Long-Sleeve Shirts",
    "T-Shirts",
    "Tank Tops"
  ]
};

const AUTHENTICITY_OPTIONS = [
  "Official",
  "Unofficial",
  "Unsure"
];

function optionalText(formData, field) {
  const value = formData.get(field);
  return typeof value === "string" && value.trim()
    ? value.trim()
    : null;
}

export async function onRequestPost({ request, env }) {
  const uploadedKeys = [];

  try {
    const userId = await getUserId(request);

    if (!env.DB || !env.MERCH_SUBMISSIONS) {
      throw new Error("Merchandise submission storage is not configured.");
    }

    const formData = await request.formData();

    const name = optionalText(formData, "name");
    const category = optionalText(formData, "category");
    const subcategory = optionalText(formData, "subcategory");
    const authenticity = optionalText(formData, "authenticity");

    if (!name || !category || !subcategory || !authenticity) {
      return Response.json(
        { error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    if (
      !CATEGORIES[category] ||
      !CATEGORIES[category].includes(subcategory)
    ) {
      return Response.json(
        { error: "Please select a valid category and subcategory." },
        { status: 400 }
      );
    }

    if (!AUTHENTICITY_OPTIONS.includes(authenticity)) {
      return Response.json(
        { error: "Please select a valid authenticity option." },
        { status: 400 }
      );
    }

    const releaseYearValue = optionalText(formData, "release_year");
    let releaseYear = null;

    if (releaseYearValue !== null) {
      releaseYear = Number(releaseYearValue);

      if (
        !Number.isInteger(releaseYear) ||
        releaseYear < 1800 ||
        releaseYear > 2200
      ) {
        return Response.json(
          { error: "Please enter a valid release year." },
          { status: 400 }
        );
      }
    }

    const files = formData.getAll("images").filter(
      file => file && typeof file.arrayBuffer === "function" && file.size > 0
    );

    if (files.length > 5) {
      return Response.json(
        { error: "You can upload a maximum of 5 images." },
        { status: 400 }
      );
    }

    for (const file of files) {
      if (file.size > 2 * 1024 * 1024) {
        return Response.json(
          { error: "Each image must be smaller than 2 MB." },
          { status: 400 }
        );
      }

      if (!ALLOWED_TYPES[file.type]) {
        return Response.json(
          { error: "Images must be GIF, PNG, JPG or WebP files." },
          { status: 400 }
        );
      }
    }

    const submissionId = crypto.randomUUID();
    const imageRecords = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const extension = ALLOWED_TYPES[file.type];
      const key = `submissions/${submissionId}/${crypto.randomUUID()}.${extension}`;

      await env.MERCH_SUBMISSIONS.put(key, await file.arrayBuffer(), {
        httpMetadata: {
          contentType: file.type
        },
        customMetadata: {
          owner: userId,
          submissionId
        }
      });

      uploadedKeys.push(key);

      imageRecords.push({
        id: crypto.randomUUID(),
        key,
        sortOrder: i
      });
    }

    const statements = [
      env.DB.prepare(`
        INSERT INTO merch_submissions (
          id, user_id, name, category, subcategory, authenticity,
          description, release_year, tour_or_album, manufacturer,
          exclusive_to, limited_quantity, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        submissionId,
        userId,
        name,
        category,
        subcategory,
        authenticity,
        optionalText(formData, "description"),
        releaseYear,
        optionalText(formData, "tour_or_album"),
        optionalText(formData, "manufacturer"),
        optionalText(formData, "exclusive_to"),
        optionalText(formData, "limited_quantity"),
        optionalText(formData, "notes")
      )
    ];

    for (const image of imageRecords) {
      statements.push(
        env.DB.prepare(`
          INSERT INTO merch_submission_images (
            id, submission_id, image_path, sort_order
          ) VALUES (?, ?, ?, ?)
        `).bind(
          image.id,
          submissionId,
          image.key,
          image.sortOrder
        )
      );
    }

    await env.DB.batch(statements);

    return Response.json({
      success: true,
      submission_id: submissionId,
      status: "pending",
      message: "Your merchandise suggestion has been submitted for review."
    });

  } catch (error) {
    console.error("Merchandise submission error:", error);

    for (const key of uploadedKeys) {
      try {
        await env.MERCH_SUBMISSIONS.delete(key);
      } catch (cleanupError) {
        console.error("Image cleanup error:", cleanupError);
      }
    }

    const isAuthError = error.message === "Please sign in first.";

    return Response.json(
      {
        error: isAuthError
          ? error.message
          : "Could not submit your merchandise suggestion."
      },
      { status: isAuthError ? 401 : 500 }
    );
  }
}
