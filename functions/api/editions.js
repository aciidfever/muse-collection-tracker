
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <title>Merchandise | Muse Archive</title>

  <link rel="stylesheet" href="style.css">

  <style>
    .merchandise-heading {
      text-align: center;
      padding: 65px 20px 35px;
    }

    .merchandise-heading h1 {
      font-family: "Playfair Display", serif;
      font-size: 42px;
      margin-bottom: 12px;
    }

    .merchandise-heading p {
      color: #77706a;
      font-size: 14px;
    }

    .merchandise-categories {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;
      margin: 25px auto 40px;
      padding: 0 15px;
    }

    .merchandise-category {
      padding: 11px 20px;
      border: 1px solid #873b49;
      border-radius: 25px;
      color: #873b49;
      background: white;
      font-family: inherit;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }

    .merchandise-category.active,
    .merchandise-category:hover {
      background: #873b49;
      color: white;
    }

    #merchandise-list {
      text-align: center;
      color: #77706a;
      padding: 40px 15px;
      min-height: 150px;
    }

    .merchandise-card {
      padding: 20px;
      background: white;
      border: 1px solid #e8e2dc;
      border-radius: 6px;
      color: #873b49;
    }

    @media (max-width: 650px) {
      .merchandise-heading h1 {
        font-size: 32px;
      }
    }
  </style>
</head>

<body>

  <header class="navbar">
    <a href="index.html" class="logo">
      MUSE<span>ARCHIVE</span>
    </a>

    <nav>
      <a href="index.html#home">Home</a>
      <a href="index.html#categories">Collections</a>
      <a href="merchandise.html">Merchandise</a>
      <a href="my-collection.html">My Collection</a>
      <a href="index.html#about">About</a>
    </nav>
  </header>

  <main>

    <section class="categories-section">

      <div class="merchandise-heading">
        <p class="eyebrow">THE MUSE COLLECTION</p>
        <h1>Merchandise</h1>
        <p>Explore official and unofficial Muse merchandise.</p>
      </div>

      <div class="merchandise-categories">

        <button class="merchandise-category active"
          data-category="All">All</button>

        <button class="merchandise-category"
          data-category="Shirts">Shirts</button>

        <button class="merchandise-category"
          data-category="Jackets">Jackets</button>

        <button class="merchandise-category"
          data-category="Hats">Hats</button>

        <button class="merchandise-category"
          data-category="Accessories">Accessories</button>

        <button class="merchandise-category"
          data-category="Collectibles">Collectibles</button>

        <button class="merchandise-category"
          data-category="Books & Magazines">
          Books & Magazines
        </button>

        <button class="merchandise-category"
          data-category="Posters">Posters</button>

        <button class="merchandise-category"
          data-category="Other">Other</button>

      </div>

      <div id="merchandise-list">
        Loading merchandise...
      </div>

    </section>

  </main>

  <footer>
    <h3>MUSE ARCHIVE</h3>
    <p>Preserving the journey of Muse.</p>
  </footer>

  <script>
    const categoryButtons = document.querySelectorAll(
      ".merchandise-category"
    );

    const merchandiseList = document.getElementById(
      "merchandise-list"
    );

    let selectedCategory = "All";
    let merchandiseItems = [];

    async function loadMerchandise() {
      merchandiseList.textContent = "Loading merchandise...";

      try {
        const response = await fetch("/api/merchandise");

        if (!response.ok) {
          throw new Error("Unable to load merchandise.");
        }

        merchandiseItems = await response.json();

        renderMerchandise();

      } catch (error) {
        console.error("Merchandise loading error:", error);

        merchandiseList.textContent =
          "Unable to load merchandise. Please try again later.";
      }
    }

    function renderMerchandise() {
      const filteredItems = selectedCategory === "All"
        ? merchandiseItems
        : merchandiseItems.filter(item =>
            item.category === selectedCategory
          );

      if (filteredItems.length === 0) {
        merchandiseList.textContent =
          "No merchandise has been added to this category yet.";
        return;
      }

      merchandiseList.innerHTML = "";

      filteredItems.forEach(item => {
        const card = document.createElement("div");

        card.className = "merchandise-card";
        card.textContent = item.name;

        merchandiseList.appendChild(card);
      });
    }

    categoryButtons.forEach(button => {
      button.addEventListener("click", () => {

        selectedCategory = button.dataset.category;

        categoryButtons.forEach(item =>
          item.classList.remove("active")
        );

        button.classList.add("active");

        renderMerchandise();
      });
    });

    loadMerchandise();
  </script>

</body>
</html>
