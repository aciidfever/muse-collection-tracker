import { RELEASES, SONGS as songs, currentId, art, esc, rankingHTML } from "/sorter-songs.js?v=5";
import { Sorter, shuffle } from "/sorter-engine.js?v=1";
import { appleMusicFor, clipFor, hasPreview, loadPreviews, videoFor } from "/sorter-previews.js?v=4";
import { call } from "/setlist-songs.js?v=3";
import { openShare, SHARE_OUT } from "/game-share.js?v=2";
import { rankingShare } from "/sorter-share.js?v=6";

const $ = id => document.getElementById(id);
const SAVE = "museSorter";
const EVERYTHING = 9999;

// GIFs for the number one song: first by song, then by release
const SONG_GIFS = { "Panic Station": ["panic-station-1", "panic-station-2"], "Unintended": ["unintended-1"], "Starlight": ["starlight-1", "starlight-2"], "Plug in Baby": ["plug-in-1", "plug-in-2"], "Uprising": ["uprising-1"], "Bliss": ["bliss-1"], "Feeling Good": ["feeling-good-1", "feeling-good-2"], "Psycho": ["drones-1"], "Something Human": ["something-human-1"], "Supermassive Black Hole": ["supermassive-black-hole-1"], "New Kind of Kick": ["new-kind-of-kick-1"] };
const ERA_GIFS = { showbiz: ["showbiz-1", "showbiz-2", "showbiz-3", "showbiz-4"], origin: ["oos-1", "oos-2", "oos-3"], hullabaloo: ["hullabaloo-1", "hullabaloo-2", "hullabaloo-3"], resistance: ["the-resistance-1", "the-resistance-2", "the-resistance-3"], absolution: ["absolution-1", "absolution-2", "absolution-3", "absolution-4"], holes: ["black-holes-1", "black-holes-2"], law: ["the-2nd-law-1", "the-2nd-law-2", "the-2nd-law-3"], simulation: ["simulation-theory-1", "simulation-theory-2", "simulation-theory-3"], will: ["wotp-1", "wotp-2", "wotp-3", "wotp-4", "wotp-5"], wow: ["tws-1", "tws-2", "tws-3"], wembley: ["wembley-1"], drones: ["drones-1", "drones-2"] };
const ERAS = { "Showbiz": "showbiz", "Uno": "showbiz", "Cave": "showbiz", "Muscle Museum": "showbiz", "Sunburn": "showbiz", "Unintended": "showbiz", "Origin of Symmetry": "origin", "Plug in Baby": "origin", "New Born": "origin", "Bliss": "origin", "Feeling Good/Hyper Music": "origin", "Dead Star/In Your World": "origin", "Hullabaloo": "hullabaloo", "The Resistance": "resistance", "Uprising": "resistance", "Undisclosed Desires": "resistance", "Resistance": "resistance", "Collateral Damage": "resistance", "Live from Wembley Stadium": "wembley", "HAARP (Live from Wembley Stadium)": "wembley", "Drones": "drones", "Absolution": "absolution", "Time is Running Out": "absolution", "Hysteria": "absolution", "Sing for Absolution": "absolution", "Butterflies & Hurricanes": "absolution", "Black Holes and Revelations": "holes", "Knights of Cydonia": "holes", "Crying Shame": "holes", "Starlight": "holes", "Invincible": "holes", "Map of the Problematique": "holes", "The 2nd Law": "law", "Simulation Theory": "simulation", "Will of the People": "will", "The Wow! Signal": "wow" };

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
    if (Array.isArray(saved.chosen)) chosen = new Set(saved.chosen.map(currentId).filter(id => songs.has(id)));
    if ([10, 25, EVERYTHING].includes(saved.length)) length = saved.length;
    if (saved.game) {
      saved.game.order = saved.game.order.map(currentId);
      saved.game.log = saved.game.log.map(step => step.pick === undefined ? { skip: currentId(step.skip) } : { pick: currentId(step.pick) });
    }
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
  if (view !== "rank") hush();
  for (const name of ["choose", "rank", "results"]) $(name).hidden = name !== view;
  $("logo").hidden = view === "results";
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
  hush();
  const picks = game.log.length, left = game.left();
  $("round").textContent = `Round ${picks + 1}`;
  $("remaining").textContent = `About ${plural(Math.max(1, left), "pick")} left`;
  $("fill").style.width = `${Math.round(picks / Math.max(1, picks + left) * 100)}%`;
  const cards = game.round.map(node => songs.get(node.id));
  $("choices").className = `choices${cards.length === 2 ? " two" : ""}`;
  $("choices").innerHTML = cards.map(song => {
    const id = esc(song.id), title = esc(song.title), clip = hasPreview(song.id), video = videoFor(song.id);
    return `<div class="choice"><div class="card">
      ${clip || video ? `<button type="button" class="cover" data-hear="${id}">${art(song.release)}<span class="sign" aria-hidden="true"><svg class="go-sign" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg><svg class="stop-sign" viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></span><i class="done"></i></button>` : `<div class="cover">${art(song.release)}</div>`}
      <button type="button" class="pick" data-pick="${id}"><b>${title}</b><small>${esc(song.release.name)}</small><span class="choose">Pick this song</span></button></div>
      <div class="choice-tools"><a class="hear" href="${clip ? appleMusicFor(song.id) : `https://www.youtube.com/watch?v=${video}`}" target="_blank" rel="noopener noreferrer" aria-label="${title} on ${clip ? "Apple Music" : "YouTube"}">${clip ? "Apple Music" : "YouTube"} ↗</a><button type="button" class="skip" data-skip="${id}" aria-label="I don't know ${title}">Don't know it</button></div></div>`;
  }).join("");
  showPlaying();
  loadPreviews(game.order);
  $("undo").disabled = !picks;
  $("stop").hidden = !game.ranked.length;
  $("stop").textContent = `Stop here with my top ${game.ranked.length}`;
  $("placed").hidden = !game.ranked.length;
  $("placed-list").innerHTML = game.ranked.map((id, i) => `<li><b>${i + 1}</b>${esc(songs.get(id).title)}</li>`).join("");
}

/* a 15 second clip: tap a cover to play it, tap again to pause */
const CLIP = 15;
const player = new Audio();
player.preload = "none";
let playing = "";

const covers = () => $("choices").querySelectorAll("[data-hear]");
function showPlaying() {
  covers().forEach(cover => {
    const on = cover.dataset.hear === playing, going = on && !player.paused;
    cover.classList.toggle("on", on);
    cover.classList.toggle("going", going);
    cover.setAttribute("aria-label", `${going ? "Pause" : "Play"} a clip of ${songs.get(cover.dataset.hear).title}`);
    cover.querySelector(".done").style.width = on ? `${Math.min(100, player.currentTime / CLIP * 100)}%` : "0";
  });
}
// for songs only YouTube has: its player takes the cover's place, and stops by itself after the clip
let swapped = null;
function showVideo(cover) {
  hush();
  const box = document.createElement("div");
  box.className = "cover video";
  box.innerHTML = `<iframe title="${esc(songs.get(cover.dataset.hear).title)}" src="https://www.youtube-nocookie.com/embed/${videoFor(cover.dataset.hear)}?autoplay=1&end=${CLIP}&playsinline=1&rel=0" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  swapped = { box, cover };
  cover.closest(".card").classList.add("watching");
  cover.replaceWith(box);
}
function hush() {
  if (swapped) {
    swapped.box.closest(".card")?.classList.remove("watching");
    swapped.box.replaceWith(swapped.cover);
    swapped = null;
  }
  player.pause();
  player.removeAttribute("src");
  playing = "";
  $("clip-note").textContent = "";
}
async function hear(id) {
  $("clip-note").textContent = "";
  if (playing === id && !player.paused) { player.pause(); return; }
  if (swapped) hush();
  if (playing !== id) {
    if (!clipFor(id)) await loadPreviews([id]);
    if (!game || !game.round.some(node => node.id === id)) return;   // the round moved on while it loaded
    if (!clipFor(id)) { $("clip-note").textContent = "That clip isn't available right now."; return; }
    player.src = clipFor(id);
    playing = id;
  }
  if (player.currentTime >= CLIP) player.currentTime = 0;
  try { await player.play(); }
  catch (error) { if (error.name !== "AbortError") $("clip-note").textContent = "That clip couldn't play. Tap the cover to try again."; }
}
player.addEventListener("timeupdate", () => {
  if (player.currentTime >= CLIP) { player.pause(); player.currentTime = 0; }
  showPlaying();
});
for (const type of ["play", "pause", "ended"]) player.addEventListener(type, showPlaying);

function step(move, button) {
  if (busy) return;
  busy = true;
  if (button) button.closest(".card").classList.add("won");
  setTimeout(() => {
    busy = false;
    game.play(move);
    game.done ? finish() : show("rank");
  }, button ? 160 : 0);
}
$("choices").addEventListener("click", event => {
  const pick = event.target.closest("[data-pick]"), skip = event.target.closest("[data-skip]"), play = event.target.closest("[data-hear]");
  if (play) hasPreview(play.dataset.hear) ? hear(play.dataset.hear) : showVideo(play);
  if (pick) step({ pick: pick.dataset.pick }, pick);
  if (skip) step({ skip: skip.dataset.skip });
});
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
