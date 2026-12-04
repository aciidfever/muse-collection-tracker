
window.addEventListener("load", async () => {
  const clerk = window.Clerk;

  if (!clerk) {
    console.error("Clerk failed to load.");
    return;
  }

  // Create a temporary status message on the page
  const statusBox = document.createElement("div");
  statusBox.id = "api-test-status";
  statusBox.style.cssText = `
    position: fixed;
    bottom: 15px;
    right: 15px;
    z-index: 9999;
    background: #111;
    color: white;
    border: 1px solid #a51d29;
    border-radius: 12px;
    padding: 14px 18px;
    max-width: 320px;
    font-family: Arial, sans-serif;
    font-size: 14px;
  `;
  statusBox.textContent = "Checking account...";
  document.body.appendChild(statusBox);

  try {
    await clerk.load({
      ui: {
        ClerkUI: window.__internal_ClerkUICtor
      }
    });

    console.log("Clerk initialized successfully.");

    const loginButton = document.querySelector(".login-button");
    const signupButton = document.querySelector(".signup-button");
    const accountArea = document.querySelector(".nav-account");

    function updateAccount() {
      if (clerk.isSignedIn) {
        if (loginButton) loginButton.style.display = "none";
        if (signupButton) signupButton.style.display = "none";

        let userButton = document.getElementById("clerk-user-button");

        if (!userButton && accountArea) {
          userButton = document.createElement("div");
          userButton.id = "clerk-user-button";
          accountArea.appendChild(userButton);

          clerk.mountUserButton(userButton);
        }
      } else {
        if (loginButton) loginButton.style.display = "";
        if (signupButton) signupButton.style.display = "";

        const userButton = document.getElementById("clerk-user-button");

        if (userButton) {
          clerk.unmountUserButton(userButton);
          userButton.remove();
        }
      }
    }

    if (loginButton) {
      loginButton.addEventListener("click", (event) => {
        event.preventDefault();
        clerk.openSignIn();
      });
    }

    if (signupButton) {
      signupButton.addEventListener("click", (event) => {
        event.preventDefault();
        clerk.openSignUp();
      });
    }

    clerk.addListener(updateAccount);
    updateAccount();

    // Test the secure collection API
    if (clerk.isSignedIn) {
      try {
        const token = await clerk.session.getToken();

        const response = await fetch("/api/collection", {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        const result = await response.json();

        if (response.ok && result.authenticated) {
          statusBox.textContent = "Success! Your account is verified.";
        } else {
          statusBox.textContent =
            "API test failed: " + (result.error || "Unknown error");
        }
      } catch (error) {
        statusBox.textContent = "API test failed. Please try again.";
        console.error("Collection API test failed:", error);
      }
    } else {
      statusBox.textContent = "Please sign in to test your account.";
    }

  } catch (error) {
    statusBox.textContent = "Clerk could not initialize.";
    console.error("Clerk initialization error:", error);
  }
});
