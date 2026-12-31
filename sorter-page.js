import { RELEASES, SONGS as songs, art, esc, rankingHTML } from "/sorter-songs.js?v=1";
import { Sorter, shuffle } from "/sorter-engine.js?v=1";
import { playerFor, youtubeFor } from "/sorter-previews.js?v=1";
import { call } from "/setlist-songs.js?v=3";
import { openShare, SHARE_OUT } from "/game-share.js?v=2";
import { rankingShare } from "/sorter-share.js?v=2";

const $ = id => document.getElementById(id);
const SAVE = "museSorter";
const EVERYTHING = 9999;

// GIFs for the number one song: first by song, then by release
const SONG_GIFS = { "Panic Station": ["panic-station-1", "panic-station-2"], "Unintended": ["unintended-1"], "Starlight": ["starlight-1", "starlight-2"], "Plug in Baby": ["plug-in-1", "plug-in-2"], "Uprising": ["uprising-1"], "Bliss": ["bliss-1"], "Feeling Good": ["feeling-good-1", "feeling-good-2"], "Psycho": ["drones-1"] };
const ERA_GIFS = { showbiz: ["showbiz-1", "showbiz-2", "showbiz-3"], origin: ["oos-1", "oos-2", "oos-3"], hullabaloo: ["hullabaloo-1", "hullabaloo-2", "hullabaloo-3"], resistance: ["the-resistance-1", "the-resistance-2"], wembley: ["wembley-1"], drones: ["drones-1", "drones-2"] };
const ERAS = { "Showbiz": "showbiz", "Uno": "showbiz", "Cave": "showbiz", "Muscle Museum": "showbiz", "Sunburn": "showbiz", "Unintended": "showbiz", "Origin of Symmetry": "origin", "Plug in Baby": "origin", "New Born": "origin", "Bliss": "origin", "Feeling Good/Hyper Music": "origin", "Dead Star/In Your World": "origin", "Hullabaloo": "hullabaloo", "The Resistance": "resistance", "Uprising": "resistance", "Undisclosed Desires": "resistance", "Resistance": "resistance", "Collateral Damage": "resistance", "Live from Wembley Stadium": "wembley", "HAARP (Live from Wembley Stadium)": "wembley", "Drones": "drones" };

const everyone = [...songs.values()];

let chosen = new Set(everyone.filter(song => !song.live && !song.remix).map(song => song.id));
let length = 10, game = null, savedId = 0, clerk = null, open = new Set(), view = "choose", began = 0, busy = false, gif = "";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function save() {
  try { localStorage.setItem(SAVE, JSON.stringify({ chosen: [...chosen], length, view, began, savedId, game: game && { order: game.order, limit: game.limit, log: game.log } })); } catch (error) {}
}
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE) || "null");
    if (!saved) return;
    if (Array.isArray(saved.chosen)) chosen = new Set(saved.chosen.filter(id => songs.has(id)));
    if ([10, 25, EVERYTHING].includes(saved.length)) length = saved.length;
    if (saved.game && saved.game.order.every(id => songs.has(id))) {
      game = new Sorter(saved.game.order, saved.game.limit, saved.game.log);
      began = saved.began || game.left();
      savedId = Number(saved.savedId) || 0;
      view = saved.view === "choose" ? "choose" : game.done ? "results" : "rank";
    }
  } catch (error) { game = null; view = "choose"; }
}

function show(next) {
  view = next;
  if (view !== "rank") hear("");
  for (const name of ["choose", "rank", "results"]) $(name).hidden = name !== view;
  ({ choose: drawChoose, rank: drawRound, results: drawResults })[view]();
  save();
}

/* ---------- choosing the songs ---------- */

function drawChoose() {
  const search = $("find").value.trim().toLowerCase().replace(/’/g, "'");
  const block = album => RELEASES.map((release, r) => {
    if (Boolean(release.album) !== album) return "";
    const all = everyone.filter(song => song.r === r);
    const seen = search && !release.name.toLowerCase().includes(search) ? all.filter(song => song.title.toLowerCase().includes(search)) : all;
    if (!seen.length) return "";
    const on = all.filter(song => chosen.has(song.id)).length, isOpen = open.has(r) || (search && seen !== all);
    return `<div class="release ${isOpen ? "open" : ""}">
      <div class="release-head"><input type="checkbox" data-release="${r}" ${on === all.length ? "checked" : ""} ${on && on < all.length ? 'data-some="1"' : ""} aria-label="Include everything on ${esc(release.name)}">
        <button type="button" data-open="${r}" aria-expanded="${Boolean(isOpen)}">${art(release)}<span style="min-width:0"><b>${esc(release.name)}</b><small>${release.date ? `${release.date} · ` : ""}${on} of ${plural(all.length, "song")}</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button></div>
      ${isOpen ? `<ul>${seen.map(song => `<li><label><input type="checkbox" data-song="${esc(song.id)}" ${chosen.has(song.id) ? "checked" : ""}>${esc(song.title)}</label></li>`).join("")}</ul>` : ""}</div>`;
  }).join("");
  const albums = block(true), others = block(false);
  $("lists").innerHTML = (albums ? `<h2>Albums</h2><div class="releases">${albums}</div>` : "") + (others ? `<h2>Singles, B-Sides and live</h2><div class="releases">${others}</div>` : "") || `<p class="ms-note" style="padding:30px 0">No song or album by that name.</p>`;
  document.querySelectorAll("[data-some]").forEach(box => { box.indeterminate = true; });

  // the button that matches the songs right now is lit
  document.querySelectorAll("[data-kind]").forEach(button => {
    const on = button.dataset.on === "1";
    button.setAttribute("aria-pressed", String(everyone.filter(song => song[button.dataset.kind]).every(song => chosen.has(song.id) === on)));
  });
  document.querySelectorAll("[data-length]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.length) === length)));
  const few = chosen.size < 3;
  $("go").disabled = few;
  $("chosen").textContent = `${plural(chosen.size, "song")} chosen`;
  $("guess").textContent = few ? "Choose at least 3 songs" : `About ${Math.max(1, Math.round(new Sorter([...chosen], length).left() / 5) * 5 || 2)} picks`;
  $("resume").hidden = !game || game.done || !game.log.length;
}

$("choose").addEventListener("change", event => {
  const { song, release } = event.target.dataset;
  if (song) event.target.checked ? chosen.add(song) : chosen.delete(song);
  if (release) everyone.filter(s => s.r === Number(release)).forEach(s => event.target.checked ? chosen.add(s.id) : chosen.delete(s.id));
  if (song || release) { drawChoose(); save(); }
});
$("choose").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { open: r, length: size, all, kind } = button.dataset;
  if (r) { open.has(Number(r)) ? open.delete(Number(r)) : open.add(Number(r)); }
  else if (size) length = Number(size);
  else if (all) chosen = new Set(all === "1" ? songs.keys() : []);
  else if (kind) everyone.filter(s => s[kind]).forEach(s => button.dataset.on === "1" ? chosen.add(s.id) : chosen.delete(s.id));
  else return;
  drawChoose();
  save();
});
$("find").addEventListener("input", drawChoose);
$("resume").addEventListener("click", () => show("rank"));
$("go").addEventListener("click", () => {
  game = new Sorter(shuffle(chosen), length);
  began = game.left();
  savedId = 0;
  gif = "";
  show("rank");
  scrollTo(0, 0);
});

/* ---------- the rounds ---------- */

function drawRound() {
  hear("");
  const picks = game.log.length, left = game.left();
  $("round").textContent = `Round ${picks + 1}`;
  $("remaining").textContent = `About ${plural(Math.max(1, left), "pick")} left`;
  $("fill").style.width = `${Math.round(picks / Math.max(1, picks + left) * 100)}%`;
  const cards = game.round.map(node => songs.get(node.id));
  $("choices").className = `choices${cards.length === 2 ? " two" : ""}`;
  $("choices").innerHTML = cards.map(song => `<div class="choice"><button type="button" class="pick" data-pick="${esc(song.id)}">${art(song.release)}<b>${esc(song.title)}</b><small>${esc(song.release.name)}</small></button><div class="choice-tools">${playerFor(song.id) ? `<button type="button" class="hear" data-hear="${esc(song.id)}" aria-pressed="false" aria-label="Preview ${esc(song.title)}">▶ Preview</button>` : `<a class="hear" href="${youtubeFor(song.title)}" target="_blank" rel="noopener noreferrer" aria-label="Find ${esc(song.title)} on YouTube">Find on YouTube</a>`}<button type="button" class="skip" data-skip="${esc(song.id)}" aria-label="I don't know ${esc(song.title)}">Don't know it</button></div></div>`).join("");
  $("undo").disabled = !picks;
  $("stop").hidden = !game.ranked.length;
  $("stop").textContent = `Stop here with my top ${game.ranked.length}`;
  $("placed").hidden = !game.ranked.length;
  $("placed-list").innerHTML = game.ranked.map((id, i) => `<li><b>${i + 1}</b>${esc(songs.get(id).title)}</li>`).join("");
}

// Apple Music's own player, one song at a time; it goes away with the round
function hear(id) {
  $("player").hidden = !id;
  $("player").innerHTML = id ? `<iframe title="Preview of ${esc(songs.get(id).title)}" src="${esc(playerFor(id))}" allow="autoplay *; encrypted-media *" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"></iframe><button type="button" id="quiet" aria-label="Close the preview">✕</button>` : "";
  $("choices").querySelectorAll("[data-hear]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.hear === id)));
}

function step(move, button) {
  if (busy) return;
  busy = true;
  if (button) button.classList.add("won");
  setTimeout(() => {
    busy = false;
    game.play(move);
    game.done ? finish() : show("rank");
  }, button ? 160 : 0);
}
$("choices").addEventListener("click", event => {
  const pick = event.target.closest("[data-pick]"), skip = event.target.closest("[data-skip]"), play = event.target.closest("[data-hear]");
  if (play) hear(play.getAttribute("aria-pressed") === "true" ? "" : play.dataset.hear);
  if (pick) step({ pick: pick.dataset.pick }, pick);
  if (skip) step({ skip: skip.dataset.skip });
});
$("player").addEventListener("click", event => { if (event.target.id === "quiet") hear(""); });
document.addEventListener("keydown", event => {
  if (view !== "rank" || event.ctrlKey || event.metaKey || event.altKey) return;
  const button = $("choices").querySelectorAll(".pick")[Number(event.key) - 1];
  if (button) step({ pick: button.dataset.pick }, button);
});
const undo = () => { if (busy || !game.log.length) return; game.undo(); gif = ""; show("rank"); };
$("undo").addEventListener("click", undo);
$("back").addEventListener("click", () => show("choose"));
function finish() { gif = ""; show("results"); scrollTo(0, 0); }
$("stop").addEventListener("click", finish);

/* ---------- the ranking ---------- */

function drawResults() {
  const ranked = game.ranked.map(id => songs.get(id)), first = ranked[0];
  if (!first) { $("results").innerHTML = `<p class="ms-lead">There's nothing to rank: you didn't know any of the songs.</p><div class="ms-row mid"><button type="button" class="ms-go" id="again">Choose songs</button></div>`; $("again").addEventListener("click", () => show("choose")); return; }
  const base = first.title.split(/ - | \(/)[0];
  const gifs = first.release.live ? ERA_GIFS[ERAS[first.release.name]] : SONG_GIFS[base] || ERA_GIFS[ERAS[first.release.name]];
  if (!gif && gifs) gif = gifs[Math.floor(Math.random() * gifs.length)];
  const next = [10, 25, EVERYTHING].find(size => size > ranked.length && game.open.length);
  $("results").innerHTML = `
    <div class="winner">
      ${gif ? `<img class="show" src="/images/sorter/gifs/${gif}.webp" alt="">` : first.release.cover ? `<img class="show" src="/images/sorter/covers/${first.release.cover}.webp" alt="">` : art(first.release)}
      <div><p>Your favorite Muse song is</p><h1>${esc(first.title)}</h1><p>${esc(first.release.name)}</p>
        <div class="ms-row"><button type="button" class="ms-go" id="share-members">Share with members</button>${SHARE_OUT ? `<button type="button" class="ms-go" id="share-out">Share to other apps</button>` : ""}</div>
        <div class="ms-row small"><button type="button" class="ms-pill" id="keep">Save just for me</button>${next ? `<button type="button" class="ms-pill" id="more">${next === EVERYTHING ? "Keep going and rank them all" : `Keep going to a top ${next}`}</button>` : ""}<button type="button" class="ms-pill" id="redo">Undo last round</button><button type="button" class="ms-pill" id="again">Start over</button></div>
        <div class="ms-note" id="save-note" role="status"></div></div>
    </div>
    ${rankingHTML(game.ranked)}`;;
  $("again").addEventListener("click", () => { game = null; show("choose"); scrollTo(0, 0); });
  $("redo").addEventListener("click", undo);
  $("share-members").addEventListener("click", () => keepRanking(true));
  $("keep").addEventListener("click", () => keepRanking(false));
  $("share-out")?.addEventListener("click", () => openShare(rankingShare(game.ranked)));
  if (next) $("more").addEventListener("click", () => { game = new Sorter(game.order, next, game.log); game.done ? finish() : show("rank"); scrollTo(0, 0); });
}

async function keepRanking(shared) {
  if (!clerk || !clerk.user) { if (clerk) clerk.openSignIn(); return; }
  const buttons = [$("share-members"), $("keep")], send = id => call("/api/rankings", clerk, { method: "POST", body: { id, songs: game.ranked, shared } });
  buttons.forEach(button => { button.disabled = true; });
  $("save-note").textContent = "Saving...";
  try {
    // the same game keeps updating the same ranking, unless that one was deleted
    const { id } = await send(savedId || undefined).catch(error => { if (savedId && error.status === 404) return send(); throw error; });
    savedId = id;
    save();
    location.href = `rankings.html?id=${id}`;
  } catch (error) {
    $("save-note").textContent = error.message;
    buttons.forEach(button => { button.disabled = false; });
  }
}

let started = false;
Community.start(async loaded => {
  clerk = loaded;
  async function enter() {
    try { await call("/api/rankings?mine=1", clerk); }   // is the game open to this person?
    catch (error) { if (error.closed) { document.body.classList.add("under-construction"); return; } }
    document.body.classList.remove("under-construction");
    if (started) return;
    started = true;
    load();
    show(view);
  }
  await enter();
  clerk.addListener(enter);
});
