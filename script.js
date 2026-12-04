window.addEventListener("load", async () => {
  const clerk = window.Clerk;

  if (!clerk) {
    console.error("Clerk failed to load.");
    return;
  }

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
        loginButton.style.display = "none";
        signupButton.style.display = "none";

        let userButton = document.getElementById("clerk-user-button");

        if (!userButton) {
          userButton = document.createElement("div");
          userButton.id = "clerk-user-button";
          accountArea.appendChild(userButton);

          clerk.mountUserButton(userButton);
        }
      } else {
        loginButton.style.display = "";
        signupButton.style.display = "";

        const userButton = document.getElementById("clerk-user-button");

        if (userButton) {
          clerk.unmountUserButton(userButton);
          userButton.remove();
        }
      }
    }

    loginButton.addEventListener("click", (event) => {
      event.preventDefault();
      clerk.openSignIn();
    });

    signupButton.addEventListener("click", (event) => {
      event.preventDefault();
      clerk.openSignUp();
    });

    clerk.addListener(updateAccount);
    updateAccount();

  } catch (error) {
    console.error("Clerk initialization error:", error);
  }
});
