// The ranking behind Muse Sorter. Each round shows songs that have not lost yet; the pick beats the others.
// When only one unbeaten song is left it takes the next place, and the songs it beat come back into play.
// So every place it hands out is certain, and nobody is asked about two songs they already compared.
export class Sorter {
  // order: song ids, shuffled. log: what the player did, kept so it can be saved, resumed and undone
  constructor(order, limit, log = []) {
    this.order = order; this.limit = limit; this.log = [];
    this.reset();
    for (const step of log) this.play(step);
  }
  reset() {
    this.ranked = [];
    this.open = this.order.map((id, i) => ({ id, i, size: 1, beat: [] }));
    this.deal();
  }
  // hand out the places that are certain, then pick up to three songs for the next round
  deal() {
    while (this.open.length === 1 && this.ranked.length < this.limit) {
      const [first] = this.open;
      this.ranked.push(first.id);
      this.open = first.beat;
    }
    this.done = this.ranked.length >= this.limit || !this.open.length;
    this.open.sort((a, b) => a.size - b.size || a.i - b.i);
    this.round = this.done ? [] : this.open.slice(0, 3);
  }
  // step: { pick: id } or { skip: id } (a song the player doesn't know leaves the game)
  play(step) {
    const id = step.pick ?? step.skip, song = this.round.find(s => s.id === id);
    if (!song) return false;
    if (step.skip !== undefined) this.open = this.open.filter(s => s !== song).concat(song.beat);
    else {
      const lost = this.round.filter(s => s !== song);
      this.open = this.open.filter(s => !lost.includes(s));
      song.beat = song.beat.concat(lost);
      song.size += lost.reduce((n, s) => n + s.size, 0);
    }
    this.log.push(step);
    this.deal();
    return true;
  }
  undo() {
    const log = this.log.slice(0, -1);
    this.log = [];
    this.reset();
    for (const step of log) this.play(step);
  }
  // about how many picks are left, by playing the rest at random
  left() {
    const copy = node => ({ ...node, beat: node.beat.map(copy) });
    const trial = Object.create(Sorter.prototype);
    Object.assign(trial, { limit: this.limit, log: [], ranked: [...this.ranked], open: this.open.map(copy) });
    trial.deal();
    let n = 0;
    while (!trial.done) { trial.play({ pick: trial.round[Math.floor(Math.random() * trial.round.length)].id }); n++; }
    return n;
  }
}
export function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
