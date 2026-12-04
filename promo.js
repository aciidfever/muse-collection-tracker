
async function loadPromoEditions() {
  const container = document.getElementById("promo-editions");

  try {
    const response = await fetch(
      "/api/editions?subcategory_id=promo"
    );

    if (!response.ok) {
      throw new Error("Could not load promotional editions.");
    }

    const data = await response.json();
    const editions = data.editions || [];

    if (editions.length === 0) {
      container.innerHTML = "<p>No promotional editions found.</p>";
      return;
    }

    container.innerHTML = `
      <div class="category-grid">
        ${editions.map(edition => {
          const image = edition.images?.[0];

          return `
            <a
              href="edition.html?id=${encodeURIComponent(edition.id)}"
              class="category-card"
            >
              ${
                image
                  ? `<img
                      src="${image.image_path}"
                      alt="${edition.album_title} ${edition.edition_name}"
                      style="width:100%;height:200px;object-fit:contain;"
                    >`
                  : ""
              }

              <h3>${edition.album_title}</h3>

              <p>${edition.format} · ${edition.edition_name}</p>

              <p>${edition.region}</p>

              <span class="category-arrow">↗</span>
            </a>
          `;
        }).join("")}
      </div>
    `;

  } catch (error) {
    console.error(error);

    container.innerHTML = `
      <p>Could not load promotional editions. Please try again.</p>
    `;
  }
}

loadPromoEditions();
