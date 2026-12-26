/* Shared by interviews.html (the list) and interview.html (the watch page). */

/* UNDER CONSTRUCTION: set this to false to open both interview pages to everyone */
const INTERVIEWS_CONSTRUCTION_MODE = true;

const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
const ALLOWED_USERNAMES = ["domhoward", "matthewbellamy", "chriswolstenholme"];
/* Members who can see the interview pages early. Checked against both their login name and their profile name (all lowercase). */
const INTERVIEW_GUESTS = ["nightshiftsuperstar"];

/* These names must match the lists in functions/lib/interviews.js */
const INTERVIEW_MEMBERS = ["Matt Bellamy", "Dom Howard", "Chris Wolstenholme"];
/* Tags for the kind of video. They sit next to the members in the form and the filters. */
const INTERVIEW_TAGS = ["BTS", "Making of"];
const INTERVIEW_ALBUMS = [
  "Showbiz", "Origin of Symmetry", "Hullabaloo", "Absolution", "Black Holes and Revelations", "HAARP",
  "The Resistance", "The 2nd Law", "Drones", "Simulation Theory", "Will of the People", "The Wow! Signal"
];

/* Dailymotion only plays on other sites through a player ID from a Dailymotion account.
   Paste one here (like "xabc1") and those videos play on the watch page.
   While it is empty, the watch page shows a picture that opens the video on Dailymotion. */
const DAILYMOTION_PLAYER_ID = "";

/* preview picture for a video, or "" when there isn't one */
function thumbnail(item) {
  const ref = encodeURIComponent(item.video_ref);
  if (item.video_type === "youtube") return `https://i.ytimg.com/vi/${ref}/hqdefault.jpg`;
  if (item.video_type === "dailymotion") return `https://www.dailymotion.com/thumbnail/video/${ref}`;
  return "";
}

/* Vimeo has no fixed picture address, so ask Vimeo for it (once per video) */
const vimeoPictures = new Map();
function vimeoThumbnail(url) {
  if (!vimeoPictures.has(url)) {
    vimeoPictures.set(url, fetch(`https://vimeo.com/api/oembed.json?width=640&url=${encodeURIComponent(url)}`)
      .then(response => response.ok ? response.json() : {})
      .then(data => /^https:\/\//.test(data.thumbnail_url || "") ? data.thumbnail_url : "")
      .catch(() => ""));
  }
  return vimeoPictures.get(url);
}

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
}

function membersLabel(members) {
  const people = members.filter(name => INTERVIEW_MEMBERS.includes(name));
  const tags = members.filter(name => INTERVIEW_TAGS.includes(name));
  return [people.length === INTERVIEW_MEMBERS.length ? "Full band" : people.join(" & "), ...tags].filter(Boolean).join(" · ");
}

/* sign-in tokens only last about a minute, so ask for a fresh one every time */
async function authHeaders(extra) {
  const token = await window.Clerk?.session?.getToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

async function api(path, options = {}) {
  const headers = await authHeaders(options.body ? { "Content-Type": "application/json" } : {});
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Something went wrong. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

if (!INTERVIEWS_CONSTRUCTION_MODE) document.body.classList.remove("under-construction");

/* resolves to the sign-in system, or null when it can't load */
const clerkReady = new Promise(resolve => {
  const start = async () => {
    try {
      await window.Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
      resolve(window.Clerk);
    } catch (error) {
      console.error("Sign-in could not load:", error);
      resolve(null);
    }
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
});

const isSiteAdmin = clerk => clerk?.user?.id === ADMIN_USER_ID;

clerkReady.then(clerk => {
  if (!clerk) return;
  const account = document.querySelector(".nav-account");
  const login = account.querySelector(".login-button");
  const signup = account.querySelector(".signup-button");
  login.addEventListener("click", () => clerk.openSignIn());
  signup.addEventListener("click", () => clerk.openSignUp());

  let shownFor;
  async function update() {
    const user = clerk.user;
    const id = user?.id || null;
    if (id === shownFor) return;
    shownFor = id;

    const allowed = user && (isSiteAdmin(clerk) || [...ALLOWED_USERNAMES, ...INTERVIEW_GUESTS].includes(String(user.username || "").toLowerCase()));
    document.body.classList.toggle("under-construction", INTERVIEWS_CONSTRUCTION_MODE && !allowed);
    document.body.classList.toggle("is-admin", isSiteAdmin(clerk));

    $("nav-profile-link")?.remove();
    login.style.display = signup.style.display = user ? "none" : "";
    if (!user) return;

    let profile = {};
    try { const data = await api("/api/profile"); profile = data.profile || data; } catch (error) { console.error("Profile error:", error); }
    if (shownFor !== id) return;
    if (INTERVIEW_GUESTS.includes(String(profile.username || "").toLowerCase())) document.body.classList.remove("under-construction");

    const username = profile.username || user.username || "";
    const link = document.createElement("a");
    link.id = "nav-profile-link";
    link.className = "nav-profile-link";
    link.href = username ? `user.html?username=${encodeURIComponent(username)}` : "profile.html";
    link.setAttribute("aria-label", "My Profile");
    link.textContent = (username || "M").charAt(0).toUpperCase();
    if (/^https?:\/\//i.test(profile.avatar_url || "")) {
      const image = document.createElement("img");
      image.alt = "Profile";
      image.src = profile.avatar_url;
      image.onerror = () => { link.textContent = (username || "M").charAt(0).toUpperCase(); };
      link.replaceChildren(image);
    }
    account.append(link);
  }
  update();
  clerk.addListener(update);
});
