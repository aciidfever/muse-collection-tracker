// Shared by community.html and community-post.html: talking to the server, drawing posts, reactions and the emoji picker.
(function () {
  "use strict";

  const COMMON_EMOJI = ["❤️","🔥","🎸","🥁","🎹","🎤","🌌","🚀","👽","🌙","⭐","✨","😍","😂","🤩","🥹","😭","😮","🤯","🙌","👏","👍","👎","💯","🎶","🎵","💿","📀","🎧","🧡","💜","🖤","💙","🤍","💛","💚","🫶","🙏","😎","🥳","🤘","👀","🤔","😅","🫡","💀","🌹","🌍"];
  const EMOJI_PATTERN = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)/u;

  let clerk = null;
  const state = { openPicker: null };

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[ch]);

  function isSingleEmoji(value) {
    const text = String(value || "").trim();
    if (!text || text.length > 32 || !EMOJI_PATTERN.test(text)) return false;
    if (/[\p{L}\p{N}]/u.test(text.replace(/[0-9#*]\uFE0F?\u20E3/gu, ""))) return false;
    if (window.Intl && Intl.Segmenter) return [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)].length === 1;
    return true;
  }

  function timeAgo(value) {
    const time = Date.parse(String(value || "").replace(" ", "T") + "Z");
    if (!time) return "";
    const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (seconds < 45) return "just now";
    if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m`;
    if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
    if (seconds < 86400 * 7) return `${Math.round(seconds / 86400)}d`;
    return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric", year: seconds > 86400 * 300 ? "numeric" : undefined });
  }

  // post text: safe, links become tappable, line breaks stay
  function formatBody(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, url => `<a href="${url}" target="_blank" rel="noopener noreferrer nofollow">${url}</a>`);
  }

  async function token() {
    if (!clerk || !clerk.isSignedIn || !clerk.session) return null;
    return clerk.session.getToken();
  }

  async function api(query, options = {}) {
    const headers = { ...(options.headers || {}) };
    const jwt = await token();
    if (jwt) headers.Authorization = `Bearer ${jwt}`;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";

    const response = await fetch("/api/community" + query, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || "Something went wrong. Please try again.");
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function requireSignIn() {
    if (clerk && clerk.isSignedIn) return true;
    if (clerk) clerk.openSignIn();
    return false;
  }

  function toast(message, isError) {
    let box = document.getElementById("cm-toast");
    if (!box) {
      box = document.createElement("div");
      box.id = "cm-toast";
      box.setAttribute("role", "status");
      document.body.appendChild(box);
    }
    box.textContent = message;
    box.classList.toggle("error", Boolean(isError));
    box.classList.add("show");
    clearTimeout(box._timer);
    box._timer = setTimeout(() => box.classList.remove("show"), 3200);
  }

  /* ---------- reactions ---------- */

  function reactionsHTML(post) {
    const heart = post.reactions.find(r => r.emoji === "❤️");
    const others = post.reactions.filter(r => r.emoji !== "❤️");
    const chip = (emoji, count, mine) =>
      `<button type="button" class="cm-chip${mine ? " mine" : ""}" data-emoji="${esc(emoji)}" aria-pressed="${mine}" aria-label="React with ${esc(emoji)}"><span class="cm-emoji">${esc(emoji)}</span>${count ? `<span class="cm-count">${count}</span>` : ""}</button>`;

    return (heart
      ? chip("❤️", heart.count, heart.mine)
      : `<button type="button" class="cm-chip ghost" data-emoji="❤️" aria-pressed="false" aria-label="Like"><span class="cm-emoji">🤍</span></button>`)
      + others.map(r => chip(r.emoji, r.count, r.mine)).join("")
      + `<button type="button" class="cm-chip add" data-add="1" aria-label="Add a reaction" aria-haspopup="dialog"><span class="cm-plus">+</span><span class="cm-emoji">☺</span></button>`;
  }

  async function react(post, box, emoji) {
    if (!requireSignIn()) return;
    try {
      const result = await api("", { method: "POST", body: { action: "react", post_id: post.id, emoji } });
      post.reactions = result.reactions;
      box.innerHTML = reactionsHTML(post);
    } catch (error) {
      toast(error.message, true);
    }
  }

  function closePicker() {
    if (!state.openPicker) return;
    state.openPicker.remove();
    state.openPicker = null;
  }

  function openPicker(anchor, onPick) {
    closePicker();

    const picker = document.createElement("div");
    picker.className = "cm-picker";
    picker.setAttribute("role", "dialog");
    picker.setAttribute("aria-label", "Choose an emoji");
    picker.innerHTML = `
      <div class="cm-picker-grid">${COMMON_EMOJI.map(e => `<button type="button" class="cm-pick" data-emoji="${e}" aria-label="${e}">${e}</button>`).join("")}</div>
      <form class="cm-picker-any">
        <input type="text" class="cm-picker-input" maxlength="32" placeholder="Any emoji..." autocomplete="off" aria-label="Type or paste any emoji">
        <button type="submit" class="cm-btn small">Add</button>
      </form>
      <p class="cm-picker-tip">Use your phone or computer's emoji keyboard to add any other emoji.</p>
    `;
    document.body.appendChild(picker);
    state.openPicker = picker;

    // sits under the button, or flips above it, and stays on screen
    const box = anchor.getBoundingClientRect();
    const width = picker.offsetWidth;
    const height = picker.offsetHeight;
    let left = Math.min(Math.max(8, box.left), window.innerWidth - width - 8);
    let top = box.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, box.top - height - 6);
    picker.style.left = left + "px";
    picker.style.top = top + "px";

    picker.addEventListener("click", event => {
      const pick = event.target.closest(".cm-pick");
      if (!pick) return;
      closePicker();
      onPick(pick.dataset.emoji);
    });
    picker.querySelector("form").addEventListener("submit", event => {
      event.preventDefault();
      const input = picker.querySelector("input");
      const value = input.value.trim();
      if (!isSingleEmoji(value)) {
        input.setCustomValidity("Please enter one emoji.");
        input.reportValidity();
        input.setCustomValidity("");
        return;
      }
      closePicker();
      onPick(value);
    });
  }

  document.addEventListener("pointerdown", event => {
    if (state.openPicker && !state.openPicker.contains(event.target) && !event.target.closest(".cm-chip.add")) closePicker();
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closePicker(); });
  window.addEventListener("scroll", closePicker, { passive: true });
  window.addEventListener("resize", closePicker);

  /* ---------- a post ---------- */

  function postElement(post, options = {}) {
    const { detail = false, onDeleted = () => {} } = options;
    const el = document.createElement("article");
    el.className = "cm-post" + (detail ? " detail" : "") + (post.parent_id ? " reply" : "");
    el.dataset.id = post.id;

    const profileUrl = `user.html?username=${encodeURIComponent(post.username)}`;
    const avatar = post.avatar_url
      ? `<img data-frame-user="${esc(post.username)}" src="${esc(post.avatar_url)}" alt="">`
      : `<span class="cm-initial">${esc((post.display_name || post.username || "?").charAt(0).toUpperCase())}</span>`;

    el.innerHTML = `
      <a class="cm-avatar" href="${profileUrl}" aria-label="${esc(post.display_name)}">${avatar}</a>
      <div class="cm-main">
        <div class="cm-head">
          <a class="cm-name" href="${profileUrl}">${esc(post.display_name)}</a>
          <span class="cm-user">@${esc(post.username)}</span>
          <span class="cm-dot" aria-hidden="true">·</span>
          <time class="cm-time" datetime="${esc(post.created_at)}">${esc(timeAgo(post.created_at))}</time>
          ${post.thread_id && !post.parent_id ? `<a class="cm-thread-chip" href="community.html?thread=${post.thread_id}">${esc(post.thread_title || "Thread")}</a>` : ""}
        </div>
        <div class="cm-body">${formatBody(post.body)}</div>
        <div class="cm-foot">
          <div class="cm-reactions"></div>
          ${post.parent_id ? "" : `<a class="cm-replies" href="community-post.html?id=${post.id}" aria-label="${post.reply_count} replies"><span aria-hidden="true">💬</span> ${post.reply_count || (detail ? "" : "Reply")}</a>`}
          ${post.can_delete ? `<button type="button" class="cm-delete">Delete</button>` : ""}
        </div>
      </div>
    `;

    const box = el.querySelector(".cm-reactions");
    box.innerHTML = reactionsHTML(post);

    box.addEventListener("click", event => {
      const chip = event.target.closest(".cm-chip");
      if (!chip) return;
      event.stopPropagation();
      if (chip.dataset.add) {
        if (!requireSignIn()) return;
        openPicker(chip, emoji => react(post, box, emoji));
      } else {
        react(post, box, chip.dataset.emoji);
      }
    });

    const del = el.querySelector(".cm-delete");
    if (del) {
      let armed = null;
      del.addEventListener("click", async event => {
        event.stopPropagation();
        if (!armed) {
          del.textContent = "Tap again to delete";
          del.classList.add("armed");
          armed = setTimeout(() => { armed = null; del.textContent = "Delete"; del.classList.remove("armed"); }, 3500);
          return;
        }
        clearTimeout(armed);
        del.disabled = true;
        try {
          await api(`?id=${post.id}`, { method: "DELETE" });
          toast("Post deleted.");
          onDeleted(post, el);
        } catch (error) {
          toast(error.message, true);
          del.disabled = false;
        }
      });
    }

    // tapping a post (not a link or button) opens it
    if (!detail && !post.parent_id) {
      el.classList.add("clickable");
      el.addEventListener("click", event => {
        if (event.target.closest("a, button, .cm-picker") || window.getSelection().toString()) return;
        window.location.href = `community-post.html?id=${post.id}`;
      });
    }

    return el;
  }

  /* ---------- the box for writing a post ---------- */

  function composer(container, options) {
    const { placeholder = "What's on your mind?", button = "Post", max = 1000, onSubmit } = options;

    container.innerHTML = `
      <form class="cm-composer">
        <textarea class="cm-input" rows="2" maxlength="${max}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></textarea>
        <div class="cm-composer-row">
          <span class="cm-limit" aria-live="polite">${max}</span>
          <button type="submit" class="cm-btn" disabled>${esc(button)}</button>
        </div>
      </form>
    `;

    const form = container.querySelector("form");
    const input = form.querySelector("textarea");
    const submit = form.querySelector("button");
    const limit = form.querySelector(".cm-limit");

    const sync = () => {
      limit.textContent = max - input.value.length;
      limit.classList.toggle("low", max - input.value.length < 50);
      submit.disabled = !input.value.trim();
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 260) + "px";
    };
    input.addEventListener("input", sync);
    input.addEventListener("focus", () => { if (!requireSignIn()) input.blur(); });
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !submit.disabled) form.requestSubmit();
    });

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!requireSignIn() || submit.disabled) return;
      submit.disabled = true;
      input.disabled = true;
      try {
        await onSubmit(input.value.trim());
        input.value = "";
      } catch (error) {
        toast(error.message, true);
      } finally {
        input.disabled = false;
        sync();
      }
    });

    sync();
    return { focus: () => input.focus() };
  }

  /* ---------- sign-in, nav and the under-construction cover ---------- */

      async function setupNavigation(clerk) {
        const accountArea = document.querySelector(".nav-account");

        async function updateAccount() {
          if (!accountArea) return;

          const existingProfile =
            document.getElementById("nav-profile-link");

          if (existingProfile) {
            existingProfile.remove();
          }

          if (!clerk.isSignedIn || !clerk.user) {
            accountArea.innerHTML = `
              <button type="button" class="login-button">Log in</button>
              <button type="button" class="signup-button">Create account</button>
            `;

            accountArea.querySelector(".login-button")
              .addEventListener("click", () => clerk.openSignIn());

            accountArea.querySelector(".signup-button")
              .addEventListener("click", () => clerk.openSignUp());

            return;
          }

          accountArea.innerHTML = "";

          try {
            const token = await clerk.session.getToken();

            const response = await fetch("/api/profile", {
              headers: {
                Authorization: `Bearer ${token}`
              }
            });

            const result = await response.json();
            const profile = result.profile || result;

            const username =
              profile.username || clerk.user.username || "Member";

            const link = document.createElement("a");

            link.id = "nav-profile-link";
            link.className = "nav-profile-link";
            link.href = `user.html?username=${encodeURIComponent(username)}`;
            link.title = username;

            if (profile.avatar_url) {
              const image = document.createElement("img");

              image.src = profile.avatar_url;
              image.alt = username;

              image.onerror = () => {
                link.textContent = username.charAt(0).toUpperCase();
              };

              link.appendChild(image);
            } else {
              link.textContent = username.charAt(0).toUpperCase();
            }

            accountArea.appendChild(link);

          } catch (error) {
            console.error("Could not load profile navigation:", error);
          }
        }

        await updateAccount();
        clerk.addListener(updateAccount);
      }

  async function start(onReady) {
    window.addEventListener("load", async () => {
      try {
        clerk = window.Clerk;
        if (!clerk) throw new Error("Authentication could not load.");
        await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
        const navigation = setupNavigation(clerk);
        await onReady(clerk);
        await navigation;
      } catch (error) {
        console.error("Community start error:", error);
        const note = document.getElementById("cm-error");
        if (note) { note.hidden = false; note.textContent = "Something went wrong loading this page. Please refresh."; }
      }
    });
  }

  // lets the owner and allowed members see the page while it is under construction
  function constructionGate(isOn) {
    const OWNER = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
    const ALLOWED = ["domhoward", "matthewbellamy", "chriswolstenholme"];
    if (!isOn) { document.body.classList.remove("under-construction"); return; }
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      const c = window.Clerk;
      if (c && c.loaded && c.user) {
        clearInterval(timer);
        if (c.user.id === OWNER || ALLOWED.includes(String(c.user.username || "").toLowerCase())) document.body.classList.remove("under-construction");
      } else if (tries > 40) clearInterval(timer);
    }, 500);
  }

  window.Community = { esc, api, toast, timeAgo, postElement, composer, requireSignIn, start, constructionGate, isSignedIn: () => Boolean(clerk && clerk.isSignedIn) };
})();
