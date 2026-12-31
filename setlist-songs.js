// Every song in the Dream Setlist game, and its rules. Used by the pages (dream-setlist.html, setlists.html, user.html) and by the server (functions/api/setlists.js).
// To add a song, put it in its album's list. A * after the name marks a single. If you rename one, add the old name to RENAMED below, so saved setlists follow along.
export const ALBUMS = [
  { name: "Showbiz", year: 1999, cover: "/images/setlist/showbiz.webp",
    songs: "Sunburn*|Muscle Museum*|Fillip|Falling Down|Cave*|Showbiz|Unintended*|Uno*|Sober|Escape|Overdue|Hate This and I'll Love You|Spiral Static" },
  { name: "Origin of Symmetry", year: 2001, cover: "/images/setlist/origin-of-symmetry.webp",
    songs: "New Born*|Bliss*|Space Dementia|Hyper Music*|Plug in Baby*|Citizen Erased|Micro Cuts|Feeling Good*|Screenager|Darkshines|Megalomania|Futurism" },
  { name: "Absolution", year: 2003, cover: "/images/setlist/absolution.webp",
    songs: "Intro|Apocalypse Please|Time is Running Out*|Sing for Absolution*|Stockholm Syndrome*|Falling Away with You|Interlude|Hysteria*|Blackout|Butterflies & Hurricanes*|The Small Print|Fury|Endlessly|Thoughts of a Dying Atheist|Ruled by Secrecy" },
  { name: "Black Holes and Revelations", year: 2006, cover: "/images/setlist/black-holes.webp",
    songs: "Take a Bow|Starlight*|Supermassive Black Hole*|Map of the Problematique*|Soldier's Poem|Invincible*|Assassin|Exo-Politics|City of Delusion|Hoodoo|Knights of Cydonia*|Glorious" },
  { name: "The Resistance", year: 2009, cover: "/images/setlist/the-resistance.webp",
    songs: "Uprising*|Resistance*|Undisclosed Desires*|United States of Eurasia (+Collateral Damage)|Guiding Light|Unnatural Selection|MK Ultra|I Belong to You (+Mon Coeur S'Ouvre a Ta Voix)|Exogenesis: Symphony Part 1 (Overture)|Exogenesis: Symphony Part 2 (Cross-Pollination)|Exogenesis: Symphony Part 3 (Redemption)" },
  { name: "The 2nd Law", year: 2012, cover: "/images/setlist/the-2nd-law.webp",
    songs: "Supremacy*|Madness*|Panic Station*|Prelude|Survival*|Follow Me*|Animals|Explorers|Big Freeze|Save Me|Liquid State|The 2nd Law: Unsustainable|The 2nd Law: Isolated System" },
  { name: "Drones", year: 2015, cover: "/images/setlist/drones.webp",
    songs: "Dead Inside*|(Drill Sergeant)|Psycho|Mercy*|Reapers|The Handler|(JFK)|Defector|Revolt*|Aftermath*|The Globalist|Drones" },
  { name: "Simulation Theory", year: 2018, cover: "/images/setlist/simulation-theory.webp",
    songs: "Algorithm|The Dark Side*|Pressure*|Propaganda|Break It to Me|Something Human*|Thought Contagion*|Get Up and Fight|Blockades|Dig Down*|The Void|Algorithm (Alternate Reality Version)|The Dark Side (Alternate Reality Version)|Propaganda (Acoustic)|Break It to Me (Sam de Jong Remix)|Something Human (Acoustic)|Dig Down (Acoustic Gospel Version)|The Void (Acoustic)" },
  { name: "Will of the People", year: 2022, cover: "/images/setlist/wotp.webp",
    songs: "Will of the People*|Compliance*|Liberation|Won't Stand Down*|Ghosts (How Can I Move On)*|You Make Me Feel Like It's Halloween|Kill or Be Killed*|Verona|Euphoria|We Are Fucking Fucked" },
  { name: "The Wow! Signal", year: 2026, cover: "/images/setlist/the-wow-signal.webp",
    songs: "The Dark Forest|Nightshift Superstar*|Shimmering Scars|Cryogen*|Be with You*|Hexagons*|The Sickness in You & I|Unravelling*|Hush|Space Debris" },
  { name: "B-Sides", year: 0, cover: "",
    songs: "Agitated|Ashamed|Bedroom Acoustics|Can't Take My Eyes Off You|Coma|Con-Science|Crying Shame|Dead Star*|Do We Need This?|Easily|Eternally Missed|Execution Commentary|Forced In|Host|House of the Rising Sun|Hyper Chondriac Music|In Your World*|Jimmy Kane|Man of Mystery|Map of Your Head|Minimum|Nature_1|Neutron Star Collision (Love Is Forever)*|Nishe|Piano Thing|Pink Ego Box|Please, Please, Please, Let Me Get What I Want|Popcorn|Prague|Recess|Shine|Shrinking Universe|The Gallery|The Groove|Twin|Who Knows Who|Yes Please" }
];

const REST = ALBUMS.length - 1;   // the last group is B-Sides, not an album
export const SONGS = new Map();
ALBUMS.forEach((album, index) => album.songs.split("|").forEach(name => {
  const title = name.replace("*", "");
  SONGS.set(title, { title, album: index, single: name.endsWith("*") });
}));

// old name -> new name, for setlists saved before a song was renamed
const RENAMED = {
  "[Drill Sergeant]": "(Drill Sergeant)",
  "[JFK]": "(JFK)",
  "United States of Eurasia": "United States of Eurasia (+Collateral Damage)",
  "I Belong to You": "I Belong to You (+Mon Coeur S'Ouvre a Ta Voix)",
  "Time Is Running Out": "Time is Running Out",
  "Butterflies and Hurricanes": "Butterflies & Hurricanes",
  "Plug In Baby": "Plug in Baby",
  "Exogenesis: Part 1 (Overture)": "Exogenesis: Symphony Part 1 (Overture)",
  "Exogenesis: Part 2 (Cross-Pollination)": "Exogenesis: Symphony Part 2 (Cross-Pollination)",
  "Exogenesis: Part 3 (Redemption)": "Exogenesis: Symphony Part 3 (Redemption)"
};
export const current = song => Object.hasOwn(RENAMED, song) ? RENAMED[song] : song;

export const MODES = {
  free: { name: "Free choice", main: 20, encore: 3 },
  all: { name: "One from every album", main: 20, encore: 3 },
  deep: { name: "No singles", main: 20, encore: 3 },
  short: { name: "Festival slot: 10 songs", main: 10, encore: 0 }
};

// "" when a setlist follows the rules, otherwise what is wrong with it
export function problem({ mode, main, encore }) {
  const rules = Object.hasOwn(MODES, mode) ? MODES[mode] : null;
  if (!rules || !Array.isArray(main) || !Array.isArray(encore)) return "That setlist could not be read.";
  const songs = [...main, ...encore];
  if (!songs.length) return "Add at least one song.";
  if (songs.some(song => typeof song !== "string" || !SONGS.has(song))) return "One of those songs is not in the game.";
  if (new Set(songs).size !== songs.length) return "Each song can only be in the setlist once.";
  if (main.length > rules.main || encore.length > rules.encore) return "There are too many songs in that setlist.";
  if (mode === "deep" && songs.some(song => SONGS.get(song).single)) return "This challenge has no singles.";
  if (mode === "all") {
    const missing = ALBUMS.slice(0, REST).filter((album, i) => !songs.some(song => SONGS.get(song).album === i));
    if (missing.length) return `Still missing: ${missing.map(album => album.name).join(", ")}.`;
  }
  return "";
}

// the title a setlist earns, and how many songs come from each album
export function verdict(main, encore) {
  const songs = [...main, ...encore].map(song => SONGS.get(song)).filter(Boolean);
  const n = songs.length || 1;
  const counts = ALBUMS.map((album, i) => songs.filter(song => song.album === i).length);
  const albums = counts.slice(0, REST).filter(Boolean).length;
  const top = counts.indexOf(Math.max(...counts));
  const singles = songs.filter(song => song.single).length;
  const early = counts[0] + counts[1] + counts[2];
  const late = counts.slice(7, REST).reduce((a, b) => a + b, 0);
  const pick =
    n < 5 ? ["The Secret Gig", "Short and to the point."] :
    counts[REST] / n >= .3 ? ["The B-Side Hunter", `${counts[REST]} songs that never made it to an album. Half the crowd is losing their shit, the other half is convinced these are new songs.`] :
    counts[top] / n >= .5 ? [`${ALBUMS[top].name} Loyalist`, `${counts[top]} of the ${n} songs come from one album, someone has a favorite.`] :
    albums === REST ? ["The Time Traveller", "Every album gets its time to shine, from Showbiz to The Wow! Signal."] :
    singles / n >= .8 ? ["The Stadium Filler", `${singles} singles in ${n} songs. The ones in the crowd who know would thank you.`] :
    singles / n <= .25 ? ["The Deep Diver", `${singles ? `Only ${singles} ${singles === 1 ? "single" : "singles"}` : "Not one single"} in ${n} songs. This one is for the barricade fans.`] :
    early / n >= .6 ? ["The Early Days Purist", "Most of this set was out by 2003."] :
    late / n >= .6 ? ["The New Era Fan", "Most of this set is from 2018 onwards."] :
    ["The Crowd Pleaser", `${singles} singles and ${n - singles} deeper picks. A little bit of something for everyone.`];
  return { title: pick[0], text: pick[1], counts };
}

export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

export function breakdownHTML(counts) {
  const most = Math.max(...counts, 1);
  return counts.map((count, i) => ({ count, album: ALBUMS[i] })).filter(row => row.count).sort((a, b) => b.count - a.count).map(({ count, album }) => `
    <div class="ds-bar">${album.cover ? `<img src="${album.cover}" alt="">` : "<em>B-Side</em>"}<span>${esc(album.name)}</span><i><u style="width:${count / most * 100}%"></u></i><b>${count}</b></div>`).join("");
}

// a finished setlist on paper; "short" shows only the first songs
export function paperHTML(setlist, { short = 0 } = {}) {
  const line = song => `<li><span>${esc(song)}</span></li>`;
  const all = setlist.main.length + setlist.encore.length;
  const shown = short && all > short ? setlist.main.slice(0, short) : setlist.main;
  const encore = shown.length < setlist.main.length || (short && shown.length + setlist.encore.length > short) ? [] : setlist.encore;
  const left = all - shown.length - encore.length;
  return `<div class="ds-paper${short ? " small" : ""}">
    <h3>${esc(setlist.name || "Muse")}</h3>${setlist.place ? `<p>${esc(setlist.place)}</p>` : ""}
    <ol>${shown.map(line).join("")}</ol>
    ${encore.length ? `<div class="ds-sec">Encore</div><ol>${encore.map(line).join("")}</ol>` : ""}
    ${left ? `<div class="ds-more">and ${left} more</div>` : ""}</div>`;
}

export async function call(path, clerk, options = {}) {
  const token = clerk && clerk.session ? await clerk.session.getToken() : "";
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.body ? { "Content-Type": "application/json" } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), { status: response.status, closed: Boolean(data.closed) });
  return data;
}
