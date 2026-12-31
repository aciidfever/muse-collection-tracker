// The pages where members see each other's setlists (setlists.html) and song rankings (rankings.html):
// the list, one on its own with reactions and comments, and the tab with your own. Each page passes what is different about its game.
import { esc, call } from "/setlist-songs.js?v=3";
import { openShare } from "/game-share.js?v=1";

// games whose "Share to other apps" button only the site owner can see for now. Take a game out of the list to show it to everyone
const SHARE_PREVIEW = ["Dream Setlist"];
const OWNER = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
export const canShareOut = (title, clerk) => !SHARE_PREVIEW.includes(title) || Boolean(clerk && clerk.user && clerk.user.id === OWNER);

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const id = Math.floor(Number(query.get("id"))) || 0;
let clerk = null, game = null;

const picture = url => /^(https?:\/\/|\/)/i.test(url || "") ? url : "/images/muse-archive-icon.png";
const person = item => {
  const inside = `<img src="${esc(picture(item.avatar_url))}" alt="" ${item.username ? `data-frame-user="${esc(item.username)}"` : ""}><strong>${esc(item.display_name || item.username || "Member")}</strong>`;
  return item.username ? `<a class="ds-by" style="margin:0;min-width:0" href="user.html?username=${encodeURIComponent(item.username)}">${inside}</a>` : `<span class="ds-by" style="margin:0;min-width:0">${inside}</span>`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function card(item, mine) {
  return `<article class="ds-item">
    <a href="${game.page}?id=${item.id}" aria-label="Open ${esc(game.name(item))}">${game.card(item)}</a>
    <div class="ds-by">${mine ? `<strong>${item.shared ? "Shared" : "Only you can see this"}</strong>` : person(item)}<span class="ds-count" aria-label="${plural(item.reactions, "reaction")}, ${plural(item.comments, "comment")}">❤️ ${item.reactions} · 💬 ${item.comments}</span></div>
  </article>`;
}

/* ---------- everyone's ---------- */

async function showList() {
  const view = ["loved", "mine"].includes(query.get("view")) ? query.get("view") : "new";
  const tabs = [["new", "Newest"], ["loved", "Most reactions"], ["mine", `My ${game.word}s`]];
  const data = await call(view === "mine" ? `${game.api}?mine=1` : `${game.api}?sort=${view}`, clerk);
  let page = 1;

  $("view").innerHTML = `
    <div class="ds-top"><div><h1>${game.heading}</h1><p class="ds-lead" style="margin-bottom:0">${game.lead}</p></div><a class="ds-go" href="${game.play}">${game.make}</a></div>
    ${view !== "mine" && data.top && data.top.length ? `<section id="most-picked">${game.top(data.top)}</section>` : ""}
    <nav class="ds-row tabs" aria-label="${game.word}s">${tabs.map(([key, name]) => `<a class="ds-pill" style="${key === view ? "background:var(--red-primary);border-color:var(--red-primary);color:#fff" : ""}" ${key === view ? 'aria-current="page"' : ""} href="${game.page}${key === "new" ? "" : `?view=${key}`}">${name}</a>`).join("")}</nav>
    <div class="ds-grid" id="grid">${data[`${game.word}s`].map(item => card(item, view === "mine")).join("")}</div>
    ${data[`${game.word}s`].length ? "" : `<p class="cm-empty">${view !== "mine" ? `Nobody has shared a ${game.word} yet. Yours could be the first.` : data.signed_in ? `You haven't saved a ${game.word} yet.` : `Log in to see your ${game.word}s.`}</p>`}
    <button type="button" class="ds-pill" id="more" ${data.more ? "" : "hidden"}>Show more</button>`;

  $("more").addEventListener("click", async () => {
    $("more").disabled = true;
    try {
      const next = await call(`${game.api}?sort=${view}&page=${page + 1}`, clerk);
      page++;
      $("grid").insertAdjacentHTML("beforeend", next[`${game.word}s`].map(item => card(item)).join(""));
      $("more").hidden = !next.more;
    } catch (error) { Community.toast(error.message, true); }
    $("more").disabled = false;
  });
}

/* ---------- one of them ---------- */

async function showOne() {
  const item = (await call(`${game.api}?id=${id}`, clerk))[game.word];
  const { left, right } = game.detail(item);
  document.title = `${game.name(item)} | ${game.title} | Muse Archive`;

  $("view").innerHTML = `
    <a class="ds-back" href="${game.page}${item.shared ? "" : "?view=mine"}">← Back to ${game.word}s</a>
    <div class="ds-cols">
      <div>${left}</div>
      <div>
        <div class="maker">${person(item)}</div>
        ${right}
        ${item.shared ? `<div class="reactions" id="reactions"></div>` : `<p class="ds-note" style="margin-top:20px">Only you can see this one.</p>`}
        <div class="ds-row owner-tools">
          ${item.mine && canShareOut(game.title, clerk) ? `<button type="button" class="ds-go" id="share-out">Share to other apps</button>` : ""}
          ${item.mine ? game.change(item) : ""}
          ${item.can_delete ? `<button type="button" class="ds-pill" id="delete">Delete</button>` : ""}
        </div>
      </div>
    </div>
    ${item.shared ? `<section class="comments"><h2 id="comments-title">Comments</h2><div id="comment-form"></div><p class="cm-error" id="comment-error" hidden></p><div id="comments"></div></section>` : ""}`;

  $("share-out")?.addEventListener("click", () => openShare(game.share(item)));
  const publish = $("publish");
  if (publish) publish.addEventListener("click", async () => {
    publish.disabled = true;
    try { await call(game.api, clerk, { method: "POST", body: { ...game.body(item), id, shared: !item.shared } }); await showOne(); }
    catch (error) { publish.disabled = false; Community.toast(error.message, true); }
  });

  const remove = $("delete");
  if (remove) remove.addEventListener("click", async () => {
    if (!confirm(`Delete this ${game.word}? This can't be undone.`)) return;
    remove.disabled = true;
    try {
      await call(`${game.api}?id=${id}`, clerk, { method: "DELETE" });
      location.href = `${game.page}${item.mine ? "?view=mine" : ""}`;
    } catch (error) { remove.disabled = false; Community.toast(error.message, true); }
  });

  if (item.shared) { drawForm(); await Promise.all([loadReactions(), loadComments()]); }
}

async function loadReactions() {
  const draw = (reactions, canSee) => {
    const area = $("reactions"), box = document.createElement("div");
    box.className = "cm-reactions";
    area.replaceChildren(box);
    Community.reactionBar(area, box, {
      reactions, can_see_reactors: canSee,
      sendReaction: emoji => call(`/api/${game.word}-reactions`, clerk, { method: "POST", body: { [`${game.word}_id`]: id, emoji } }),
      loadReactors: () => call(`/api/${game.word}-reactions?${game.word}_id=${id}&reactors=1`, clerk)
    });
  };
  draw([], false);
  try {
    const data = await call(`/api/${game.word}-reactions?${game.word}_id=${id}`, clerk);
    draw(data.reactions, data.can_see_reactors);
  } catch (error) { console.error("Could not load reactions:", error); }
}

function commentProblem(text) {
  $("comment-error").textContent = text;
  $("comment-error").hidden = !text;
}

function drawForm() {
  const area = $("comment-form");
  if (!clerk.user) {
    area.innerHTML = `<p class="ds-note" style="margin-bottom:24px">Log in to leave a comment. <button type="button" class="ds-pill">Log in</button></p>`;
    area.querySelector("button").addEventListener("click", () => clerk.openSignIn());
    return;
  }
  area.innerHTML = `<form><textarea maxlength="500" placeholder="Write a comment about this ${game.word}..." aria-label="Write a comment" required></textarea><div class="form-foot"><span class="ds-note">0 / 500</span><button class="ds-go" disabled>Post comment</button></div></form>`;
  const form = area.querySelector("form"), input = form.querySelector("textarea"), button = form.querySelector("button"), count = form.querySelector("span");
  const update = () => { count.textContent = `${input.value.length} / 500`; button.disabled = !input.value.trim(); };
  input.addEventListener("input", update);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    button.disabled = true;
    commentProblem("");
    try {
      await call(`/api/${game.word}-comments`, clerk, { method: "POST", body: { [`${game.word}_id`]: id, content: input.value } });
      input.value = "";
      await loadComments();
    } catch (error) { commentProblem(error.message); }
    update();
  });
}

async function loadComments() {
  try {
    const { comments } = await call(`/api/${game.word}-comments?${game.word}_id=${id}`, clerk);
    $("comments-title").textContent = comments.length ? `Comments (${comments.length})` : "Comments";
    $("comments").innerHTML = comments.map(comment => {
      const name = esc(comment.display_name || comment.username || "Member");
      return `<article class="comment"><img src="${esc(picture(comment.avatar_url))}" alt="" ${comment.username ? `data-frame-user="${esc(comment.username)}"` : ""}><div>${comment.username ? `<a href="user.html?username=${encodeURIComponent(comment.username)}"><b>${name}</b></a>` : `<b>${name}</b>`}<time>${esc(Community.timeAgo(comment.created_at))}</time><p>${esc(comment.content)}</p>${comment.can_delete ? `<button type="button" data-delete="${comment.id}">Delete comment</button>` : ""}</div></article>`;
    }).join("") || `<p class="ds-note">No comments yet. Be the first to leave one!</p>`;
    $("comments").querySelectorAll("[data-delete]").forEach(button => button.addEventListener("click", async () => {
      if (!confirm("Delete this comment?")) return;
      button.disabled = true;
      try { await call(`/api/${game.word}-comments?id=${button.dataset.delete}`, clerk, { method: "DELETE" }); await loadComments(); }
      catch (error) { button.disabled = false; commentProblem(error.message); }
    }));
  } catch (error) { commentProblem(error.message); }
}

export function startFeed(settings) {
  game = settings;
  Community.start(async loaded => {
    clerk = loaded;
    let userId = null;
    async function open() {
      const now = clerk.user ? clerk.user.id : "";
      if (now === userId) return;
      userId = now;
      try {
        await (id ? showOne() : showList());
        document.body.classList.remove("under-construction");
      } catch (error) {
        document.body.classList.toggle("under-construction", Boolean(error.closed));
        $("view").innerHTML = `<p class="cm-empty">${esc(error.message)}<br><br><a href="${game.page}">Go to all ${game.word}s</a></p>`;
      }
    }
    await open();
    clerk.addListener(open);
  });
}
