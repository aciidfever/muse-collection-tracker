// Opens a pack on the server, for the Discord bot.
// These rules are a copy of the ones in /packs/index.html (SETTINGS) and /packs/packs-common.js (frame chances).
// If you change the odds on the website, change them here too.

const CARDS_PER_PACK = 5;
const LEGENDARY_CHANCE = 0.08;
const STICKER_CHANCE = 0.08;
const LYRICS_CHANCE = 0.25;
const WISH_CHANCE = 0.01;
const LYRICS_PACK_SIZE = 3;
const BONUS = {
  "Simulation Theory": {
    chance: 0.01,
    title: "The One has overrode the system and ate the code :(",
    text: "As an apology, here is a full legendary pack"
  }
};

const ADMIN_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
const FRAME = "frame:candy";
const FRAME_CHANCE_ADMIN = 0.15, FRAME_CHANCE_PUBLIC = 0.05;
const FRAME_ENDS = Date.UTC(2026, 11, 31, 18, 59, 0);   // Dec 31, 2026 at 12:59 PM CST
const frameChance = userId => Date.now() >= FRAME_ENDS ? 0 : userId === ADMIN_ID ? FRAME_CHANCE_ADMIN : FRAME_CHANCE_PUBLIC;

export const OPENED = "~opened";
const keyOf = (rel, back) => back ? rel + "||" + back : rel;
export const rarityOf = rel => { const r = rel.split("/")[0].toLowerCase(); return r === "stickers" ? "sticker" : r; };
export const cardName = (p, rel) => (p.names && p.names[rel]) || rel.split("/").pop().replace(/\.[^.]+$/, "").replace(/ front$/i, "");
export const fileUrl = (origin, p, rel) => origin + "/packs/" + [p.id, ...rel.split("/")].map(encodeURIComponent).join("/");
const isSticky = rel => ["sticker", "lyrics"].includes(rarityOf(rel));
const versionsOf = (p, rel) => isSticky(rel) ? [(p.stickerBacks && p.stickerBacks[rel]) || null] : (p.backs && p.backs.length ? p.backs : [null]);

export const allCards = p => ["common", "rare", "legendary", "sticker", "lyrics"].flatMap(r => (p.cards && p.cards[r]) || []);
export const canOpen = p => !p.soon && (p.virtual === "lyrics" || (!p.virtual && allCards(p).length > 0));

export function versionOwned(p, rel, back, counts) {
  const mine = counts[p.id] || {};
  if (mine[keyOf(rel, back)] > 0) return true;
  // cards collected before backs were tracked count as the first back
  return back !== FRAME && versionsOf(p, rel)[0] === back && mine[rel] > 0;
}
export const ownsCard = (p, rel, counts) => versionsOf(p, rel).some(b => versionOwned(p, rel, b, counts)) || Object.keys(counts[p.id] || {}).some(k => counts[p.id][k] > 0 && k.startsWith(rel + "||frame:"));

const pick = list => list[Math.floor(Math.random() * list.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function pickCard(p, rarity, used, fixedRel, counts, userId) {
  const left = p.cards[rarity].filter(x => !used.has(x));
  const rel = fixedRel || pick(left.length ? left : p.cards[rarity]);
  let backs = versionsOf(p, rel);
  if (fixedRel) { const need = backs.filter(b => !versionOwned(p, rel, b, counts)); if (need.length) backs = need; }
  const frameRoll = (rarity === "rare" || rarity === "legendary") && Math.random() < frameChance(userId);
  return { pack: p, rel, back: pick(backs), rarity, frameRoll };
}

// counts: { packId: { cardKey: n } }, wished: [rel, ...] for this pack
// isSquare(pack, rel): square cards never come out framed (same as the website)
export async function drawPack(packs, p, { counts, wished = [], userId, isSquare }) {
  let cards = [], bonus = null;

  if (p.virtual === "lyrics") {
    const pool = packs.filter(x => !x.virtual && !x.soon).flatMap(x => ((x.cards && x.cards.lyrics) || []).map(rel => ({ pack: x, rel })));
    cards = shuffle(pool).slice(0, LYRICS_PACK_SIZE).map(({ pack, rel }) => ({ pack, rel, back: versionsOf(pack, rel)[0], rarity: "lyrics" }));
  } else {
    const has = r => ((p.cards[r]) || []).length > 0;
    const b = BONUS[p.id];
    if (b && has("legendary") && Math.random() < b.chance) bonus = b;

    const plan = [];
    if (!bonus) {
      if (has("legendary") && Math.random() < LEGENDARY_CHANCE) plan.push("legendary");
      if (has("rare")) plan.push("rare");
      if (has("sticker") && Math.random() < STICKER_CHANCE) plan.push("sticker");
      if (has("lyrics") && Math.random() < LYRICS_CHANCE) plan.push("lyrics");
      const filler = ["common", "rare", "legendary"].find(has);
      while (filler && plan.length < CARDS_PER_PACK) plan.push(filler);
      shuffle(plan);
    } else while (plan.length < CARDS_PER_PACK) plan.push("legendary");

    const used = new Set();
    const wishSlot = Math.random() < WISH_CHANCE ? Math.floor(Math.random() * CARDS_PER_PACK) : -1;
    plan.forEach((rarity, i) => {
      const want = i === wishSlot ? wished.filter(r => !used.has(r) && (p.cards[rarityOf(r)] || []).includes(r)) : [];
      const w = want.length ? pick(want) : null;
      const c = pickCard(p, w ? rarityOf(w) : rarity, used, w, counts, userId);
      used.add(c.rel);
      cards.push(c);
    });
  }

  const seen = new Set();
  for (const c of cards) {
    if (c.frameRoll && !(await isSquare(c.pack, c.rel))) { c.framed = true; c.back = FRAME; }
    c.key = keyOf(c.rel, c.back);
    const k = c.pack.id + "|" + c.key;
    c.isNew = !versionOwned(c.pack, c.rel, c.back, counts) && !seen.has(k);
    seen.add(k);
  }
  return { cards, bonus };
}

// what to save: { packId: { cardKey: n } }, including the hidden "packs opened" counter
export function pullsToSave(p, cards) {
  const out = { [p.id]: { [OPENED]: 1 } };
  for (const c of cards) { const box = out[c.pack.id] = out[c.pack.id] || {}; box[c.key] = (box[c.key] || 0) + 1; }
  return out;
}

// width and height from the first bytes of a JPG, PNG or GIF
export function imageSize(b) {
  const u16 = i => (b[i] << 8) | b[i + 1];
  if (b[0] === 0x89 && b[1] === 0x50 && b.length >= 24) return [u16(18), u16(22)];
  if (b[0] === 0x47 && b[1] === 0x49 && b.length >= 10) return [b[6] | (b[7] << 8), b[8] | (b[9] << 8)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [u16(i + 7), u16(i + 5)];
      i += 2 + u16(i + 2);
    }
  }
  return null;
}
