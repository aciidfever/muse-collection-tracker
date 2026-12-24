// The Muse Archive Discord bot. Discord sends every command here, and pulls go straight into the member's collection.
import { discordApi, ensureTables, getSetting, mayUse } from "../lib/discord.js";
import { savePulls } from "../lib/save-pulls.js";
import { joinCards } from "../lib/card-strip.js";
import { drawPack, pullsToSave, imageSize, fileUrl, cardName, canOpen, allCards, ownsCard, rarityOf } from "../lib/pack-draw.js";

const EPHEMERAL = 64, COMPONENTS_V2 = 1 << 15;
const RED = 0xb3121d;
const RARITY_NAME = { common: "Common", rare: "Rare", legendary: "Legendary", sticker: "Sticker", lyrics: "Lyrics" };
const SOON = "The Muse Archive bot is still being worked on. Check back soon!";
const FRAME_NAME = "Christmas 2026";

/* ---------- making sure a message really comes from Discord ---------- */
let publicKey = null;
const fromHex = h => /^([0-9a-f]{2})+$/i.test(h || "") ? Uint8Array.from(h.match(/../g), x => parseInt(x, 16)) : null;
async function isFromDiscord(env, request, body) {
  const sig = fromHex(request.headers.get("X-Signature-Ed25519")), ts = request.headers.get("X-Signature-Timestamp");
  if (!sig || sig.length !== 64 || !ts) return false;
  if (!publicKey) {
    const raw = fromHex(await getSetting(env, "public_key"));
    if (!raw) return false;
    publicKey = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
  }
  return crypto.subtle.verify({ name: "Ed25519" }, publicKey, sig, new TextEncoder().encode(ts + body));
}

/* ---------- small helpers ---------- */
const reply = (type, data) => Response.json(data ? { type, data } : { type });
const say = (content, components) => reply(4, { content, components, flags: EPHEMERAL, allowed_mentions: { parse: [] } });
const linkButton = (label, url) => ({ type: 2, style: 5, label, url });
const row = (...buttons) => ({ type: 1, components: buttons });
const text = content => ({ type: 10, content });
const clean = s => String(s).replace(/([\\*_~`|>#\[\]()@<:-])/g, "\\$1");

async function loadPacks(env, origin) {
  const u = new URL("/packs/packs.json", origin);
  const r = env.ASSETS ? await env.ASSETS.fetch(u) : await fetch(u);
  if (!r.ok) throw new Error("Couldn't load the packs");
  return (await r.json()).packs || [];
}

async function memberFor(env, discordId) {
  try { return (await env.DB.prepare("SELECT user_id FROM discord_links WHERE discord_id = ?").bind(discordId).first())?.user_id || null; }
  catch (e) { if (/no such table/i.test(e.message)) return null; throw e; }
}

async function loadCounts(env, userId) {
  const rows = (await env.DB.prepare("SELECT pack_id, card_id, count FROM user_pack_cards WHERE user_id = ? AND count > 0").bind(userId).all()).results || [];
  const counts = {};
  for (const r of rows) (counts[r.pack_id] = counts[r.pack_id] || {})[r.card_id] = r.count;
  return counts;
}

async function loadWished(env, userId, packId) {
  try {
    return ((await env.DB.prepare("SELECT card_id FROM card_profile_items WHERE user_id = ? AND kind = 'want' AND pack_id = ?").bind(userId, packId).all()).results || []).map(r => r.card_id);
  } catch (e) { return []; }
}

// only the start of the picture is read; if it can't be measured the card just isn't framed
async function isSquare(env, origin, p, rel) {
  try {
    const u = fileUrl(origin, p, rel);
    const r = env.ASSETS ? await env.ASSETS.fetch(new URL(u)) : await fetch(u);
    if (!r.ok || !r.body) return true;
    const reader = r.body.getReader();
    let bytes = new Uint8Array(0), size = null;
    while (!size && bytes.length < 262144) {
      const { done, value } = await reader.read();
      if (done) break;
      const next = new Uint8Array(bytes.length + value.length);
      next.set(bytes); next.set(value, bytes.length); bytes = next;
      size = imageSize(bytes);
    }
    reader.cancel().catch(() => {});
    return !size || Math.abs(size[0] - size[1]) <= size[1] * 0.05;
  } catch (e) { return true; }
}

// all the pulled cards side by side in one picture, or null if any of them has no ready-made picture yet
const PULL_FILE = "pull.jpg";
async function pullPicture(env, origin, cards) {
  try {
    const get = async path => {
      const u = origin + "/images/discord-cards/" + path.split("/").map(encodeURIComponent).join("/");
      const r = env.ASSETS ? await env.ASSETS.fetch(new URL(u)) : await fetch(u);
      if (!r.ok || !/image/.test(r.headers.get("Content-Type") || "")) throw new Error("No picture for " + path);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [blank, ...files] = await Promise.all([get("blank.jpg"), ...cards.map(c => get(`${c.pack.id}/${c.rel}${c.framed ? ".framed" : ""}.jpg`))]);
    return { name: PULL_FILE, type: "image/jpeg", bytes: joinCards(files, blank) };
  } catch (e) { console.error("Discord picture failed:", e); return null; }
}

/* ---------- opening a pack ---------- */
// picture: "one" (all cards joined), "each" (separate pictures) or "none"
function pullMessage(origin, p, who, cards, bonus, picture) {
  const lines = cards.map((c, i) => {
    const bits = [`**${clean(cardName(c.pack, c.rel))}**`, RARITY_NAME[c.rarity] || c.rarity];
    if (c.framed) bits.push(FRAME_NAME);
    if (c.pack.id !== p.id) bits.push(clean(c.pack.title));
    if (c.isNew) bits.push("NEW");
    return `${i + 1}. ||${bits.join(" · ")}||`;
  });
  const parts = [text(`### ${clean(p.title)}\n**${clean(who)}** opened a pack. ${picture === "one" ? "Tap the picture to reveal the cards." : "Tap each card to reveal it."}`)];
  if (bonus) parts.push(text(`**${clean(bonus.title)}**\n${clean(bonus.text)}`));
  if (picture === "one") parts.push({ type: 12, items: [{ media: { url: "attachment://" + PULL_FILE }, spoiler: true, description: "The cards in this pack" }] });
  if (picture === "each") parts.push({ type: 12, items: cards.map((c, i) => ({ media: { url: fileUrl(origin, c.pack, c.rel) }, spoiler: true, description: `Card ${i + 1}` })) });
  parts.push(text(lines.join("\n")));
  parts.push(row({ type: 2, style: 1, label: "Open another", custom_id: "open:" + p.id.slice(0, 95) }, linkButton("My binder", origin + "/packs/binder.html")));
  return { flags: COMPONENTS_V2, allowed_mentions: { parse: [] }, components: parts };
}

async function openPack(env, origin, it, userId, who, p, packs) {
  const edit = (body, file) => discordApi(`/webhooks/${it.application_id}/${it.token}/messages/@original`, { method: "PATCH", body, file });
  const message = picture => pullMessage(origin, p, who, drawn.cards, drawn.bonus, picture);
  let drawn;
  try {
    const [counts, wished] = await Promise.all([loadCounts(env, userId), loadWished(env, userId, p.id)]);
    drawn = await drawPack(packs, p, { counts, wished, userId, isSquare: (pk, rel) => isSquare(env, origin, pk, rel) });
    for (const [packId, cards] of Object.entries(pullsToSave(p, drawn.cards))) await savePulls(env, origin, userId, packId, cards);
  } catch (e) {
    console.error("Discord pack failed:", e);
    return edit({ content: "Something went wrong opening that pack. Try again in a moment." }).catch(() => {});
  }
  // the cards are saved from here on, so always try to show them
  try {
    const file = await pullPicture(env, origin, drawn.cards);
    await (file ? edit({ ...message("one"), attachments: [{ id: 0, filename: PULL_FILE }] }, file) : edit(message("each")));
  }
  catch (e) {
    console.error("Discord message failed:", e);
    await edit(message("none")).catch(err => console.error(err));
  }
}

/* ---------- /collection ---------- */
async function collection(env, origin, userId, who) {
  const [packs, counts] = await Promise.all([loadPacks(env, origin), loadCounts(env, userId)]);
  let owned = 0, total = 0, opened = 0, legendary = 0;
  const lines = [];
  for (const p of packs) {
    opened += (counts[p.id] || {})["~opened"] || 0;
    if (p.virtual || !canOpen(p)) continue;
    const cards = allCards(p), mine = cards.filter(rel => ownsCard(p, rel, counts));
    owned += mine.length; total += cards.length;
    legendary += mine.filter(rel => rarityOf(rel) === "legendary").length;
    lines.push(`${clean(p.title)}: **${mine.length}** / ${cards.length}${mine.length === cards.length ? " · Complete" : ""}`);
  }
  return reply(4, {
    flags: COMPONENTS_V2, allowed_mentions: { parse: [] },
    components: [{ type: 17, accent_color: RED, components: [
      text(`### ${clean(who)}'s collection\n**${owned}** / ${total} cards · **${legendary}** Legendary · **${opened}** packs opened`),
      text(lines.join("\n")),
      row(linkButton("Open my binder", origin + "/packs/binder.html"))
    ] }]
  });
}

/* ---------- /link and /unlink ---------- */
async function link(env, origin, user, code) {
  const soon = !mayUse(null);
  const page = row(linkButton("Get my code", origin + "/packs/discord.html"));
  code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!code) return soon ? say(SOON) : say("Get your code from Muse Archive, then come back and type `/link` with the code.", [page]);

  await ensureTables(env);
  // the code is used up as it is read, so it can only ever work once
  const found = await env.DB.prepare("DELETE FROM discord_link_codes WHERE code = ? AND expires_at > ? RETURNING user_id").bind(code, Date.now()).first();
  if (!found) return soon ? say(SOON) : say("That code doesn't work or has expired. Get a new one and try again.", [page]);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM discord_links WHERE discord_id = ? OR user_id = ?").bind(user.id, found.user_id),
    env.DB.prepare("INSERT INTO discord_links (discord_id, user_id, discord_name) VALUES (?, ?, ?)").bind(user.id, found.user_id, user.username || null)
  ]);
  let name = null;
  try { name = (await env.DB.prepare("SELECT username FROM user_profiles WHERE user_id = ?").bind(found.user_id).first())?.username; } catch (e) {}
  return say(`You're connected${name ? ` as **${clean(name)}**` : ""}! Type \`/open\` to open a pack. Everything you pull goes in your binder on the website.`);
}

/* ---------- the door Discord knocks on ---------- */
export async function onRequestPost({ request, env, waitUntil }) {
  const body = await request.text();
  if (!(await isFromDiscord(env, request, body).catch(() => false))) return new Response("Bad signature", { status: 401 });

  const it = JSON.parse(body);
  if (it.type === 1) return reply(1);                       // Discord checking we're here

  const origin = new URL(request.url).origin;
  const user = it.member?.user || it.user || {};
  const who = it.member?.nick || user.global_name || user.username || "Someone";
  const name = it.data?.name;
  const option = key => (it.data?.options || []).find(o => o.name === key)?.value;

  try {
    if (it.type === 4) {                                    // typing a pack name
      const q = String(option("pack") || "").toLowerCase();
      const packs = (await loadPacks(env, origin)).filter(p => canOpen(p) && p.title.toLowerCase().includes(q));
      return reply(8, { choices: packs.slice(0, 25).map(p => ({ name: p.title.slice(0, 100), value: p.id.slice(0, 100) })) });
    }

    const pressed = it.type === 3 && String(it.data?.custom_id || "").startsWith("open:") ? it.data.custom_id.slice(5) : null;
    if (it.type === 2 && name === "link") return await link(env, origin, user, option("code"));

    const userId = await memberFor(env, user.id);
    if (it.type === 2 && name === "unlink") {
      if (userId) await env.DB.prepare("DELETE FROM discord_links WHERE discord_id = ?").bind(user.id).run();
      return say(userId ? "Disconnected. Your cards are still safe on the website." : "You weren't connected to a Muse Archive account.");
    }
    if (!mayUse(userId)) return say(SOON);
    if (!userId) return say("Connect your Muse Archive account first so your cards have somewhere to go. Get your code, then type `/link` with it.", [row(linkButton("Get my code", origin + "/packs/discord.html"))]);

    if (it.type === 2 && name === "collection") return await collection(env, origin, userId, who);

    if (pressed !== null || (it.type === 2 && name === "open")) {
      const want = String(pressed ?? option("pack") ?? "").toLowerCase();
      const packs = await loadPacks(env, origin);
      const p = packs.find(x => canOpen(x) && (x.id.toLowerCase() === want || x.title.toLowerCase() === want));
      if (!p) return say("I couldn't find that pack. Type `/open` and pick one from the list.");
      waitUntil(openPack(env, origin, it, userId, who, p, packs));
      return reply(5);                                      // "thinking..." until the cards are ready
    }
    return say("I don't know that command.");
  } catch (e) {
    console.error("Discord command failed:", e);
    return it.type === 4 ? reply(8, { choices: [] }) : say("Something went wrong. Try again in a moment.");
  }
}
