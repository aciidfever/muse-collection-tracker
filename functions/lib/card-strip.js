// Joins the ready-made card pictures (images/discord-cards, made by tools/make-discord-cards.py) into one JPG.
// They all share the same settings and are cut into small independent blocks, so the blocks can simply be put
// in a new order. Nothing is re-compressed, which keeps this fast enough for a Cloudflare function.

const UNIT = 128, ROW = 16;
const MAX_UNITS = 12;     // wider than 6 upright cards: use two rows

function parse(b) {
  let i = 2, w = 0, h = 0, sof = 0, step = 0;
  while (i < b.length) {
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (b[i] !== 0xff) throw new Error("Bad card picture");
    if (m === 0xc0) { sof = i; h = (b[i + 5] << 8) | b[i + 6]; w = (b[i + 7] << 8) | b[i + 8]; }
    if (m === 0xdd) step = (b[i + 4] << 8) | b[i + 5];
    i += 2 + len;
    if (m === 0xda) break;
  }
  const head = b.subarray(0, i), blocks = [];
  let start = i;
  for (; i < b.length - 1; i++) {
    if (b[i] !== 0xff) continue;
    const m = b[i + 1];
    if ((m >= 0xd0 && m <= 0xd7) || m === 0xd9) { blocks.push(b.subarray(start, i)); start = i + 2; i++; if (m === 0xd9) break; }
  }
  const units = w / UNIT, rows = h / ROW;
  if (!sof || step !== UNIT / 16 || blocks.length !== units * rows) throw new Error("Bad card picture");
  return { head, sof, units, h, rows, blocks };
}

function layout(cards) {
  const total = cards.reduce((n, c) => n + c.units, 0);
  if (total <= MAX_UNITS || cards.length < 2) return [cards];
  // split where the two rows come out closest in width
  let best = 1, gap = Infinity, left = 0;
  for (let i = 1; i < cards.length; i++) {
    left += cards[i - 1].units;
    const g = Math.abs(total - 2 * left);
    if (g < gap) { gap = g; best = i; }
  }
  return [cards.slice(0, best), cards.slice(best)];
}

// files: the card pictures in order, blank: one empty unit
export function joinCards(files, blankFile) {
  const cards = files.map(parse), blank = parse(blankFile), lines = layout(cards);
  const widthOf = l => l.reduce((n, c) => n + c.units, 0), width = Math.max(...lines.map(widthOf));
  if (cards.some(c => c.h !== blank.h)) throw new Error("Card pictures don't match");

  const parts = [], head = blank.head.slice(), s = blank.sof;
  const h = blank.h * lines.length, w = width * UNIT;
  head[s + 5] = h >> 8; head[s + 6] = h & 255; head[s + 7] = w >> 8; head[s + 8] = w & 255;
  parts.push(head);

  let n = 0;
  for (const line of lines) {
    const spare = width - widthOf(line), before = spare >> 1;
    const full = [...Array(before).fill(blank), ...line, ...Array(spare - before).fill(blank)];
    for (let r = 0; r < blank.rows; r++) for (const c of full) for (let u = 0; u < c.units; u++) {
      if (n) parts.push(Uint8Array.of(0xff, 0xd0 + ((n - 1) & 7)));
      parts.push(c.blocks[r * c.units + u]);
      n++;
    }
  }
  parts.push(Uint8Array.of(0xff, 0xd9));

  const out = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
