/* Shared by library.html, magazines.html and magazine.html: small helpers and the account buttons in the top bar. */
const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
}

/* sign-in tokens only last about a minute, so ask for a fresh one every time */
async function api(path, options = {}) {
  const token = await window.Clerk?.session?.getToken();
  const headers = { ...(options.body && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) };
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

/* resolves to the sign-in system, or null when it can't load */
let clerkIsReady;
const clerkReady = new Promise(resolve => { clerkIsReady = resolve; });

window.addEventListener("load", async () => {
  const clerk = window.Clerk;
  const account = document.querySelector(".nav-account");
  const login = account.querySelector(".login-button");
  const signup = account.querySelector(".signup-button");
  try {
    await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
  } catch (error) {
    console.error("Sign-in could not load:", error);
    clerkIsReady(null);
    return;
  }
  clerkIsReady(clerk);
  login.addEventListener("click", () => clerk.openSignIn());
  signup.addEventListener("click", () => clerk.openSignUp());

  let shownFor;
  async function update() {
    updateLibraryCover(clerk);
    const user = clerk.user;
    const id = user?.id || null;
    if (id === shownFor) return;
    shownFor = id;
    $("nav-profile-link")?.remove();
    login.style.display = signup.style.display = user ? "none" : "";
    if (!user) return;

    let profile = {};
    try {
      const data = await api("/api/profile");
      profile = data.profile || data;
    } catch (error) { console.error("Profile error:", error); }
    if (shownFor !== id) return;

    const username = profile.username || user.username || "";
    const letter = (username || "M").charAt(0).toUpperCase();
    const link = document.createElement("a");
    link.id = "nav-profile-link";
    link.className = "nav-profile-link";
    link.href = username ? `user.html?username=${encodeURIComponent(username)}` : "profile.html";
    link.setAttribute("aria-label", "My Profile");
    link.textContent = letter;
    if (/^https?:\/\//i.test(profile.avatar_url || "")) {
      const image = document.createElement("img");
      image.alt = "Profile";
      image.src = profile.avatar_url;
      image.onerror = () => { link.textContent = letter; };
      link.replaceChildren(image);
    }
    account.append(link);
  }
  update();
  clerk.addListener(update);
});
