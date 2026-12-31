// Every song in Muse Sorter, by release.
// "live: true" means the whole release is live; otherwise live versions and remixes are recognised by their names.
export const RELEASES = [
  {"name": "Showbiz", "date": "04.10.1999", "cover": "showbiz", "album": true, "songs": ["Sunburn", "Muscle Museum", "Fillip", "Falling Down", "Cave", "Showbiz", "Unintended", "Uno", "Sober", "Escape", "Overdue", "Hate This and I'll Love You", "Spiral Static"]},
  {"name": "Origin of Symmetry", "date": "17.07.2001", "cover": "origin-of-symmetry", "album": true, "songs": ["New Born", "Bliss", "Space Dementia", "Hyper Music", "Plug in Baby", "Citizen Erased", "Micro Cuts", "Feeling Good", "Screenager", "Darkshines", "Megalomania"]},
  {"name": "Absolution", "date": "29.09.2003", "cover": "absolution", "album": true, "songs": ["Intro", "Apocalypse Please", "Time is Running Out", "Sing for Absolution", "Stockholm Syndrome", "Falling Away with You", "Interlude", "Hysteria", "Blackout", "Butterflies & Hurricanes", "The Small Print", "Fury", "Endlessly", "Thoughts of a Dying Atheist", "Ruled by Secrecy"]},
  {"name": "Black Holes and Revelations", "date": "03.07.2006", "cover": "black-holes", "album": true, "songs": ["Take a Bow", "Starlight", "Supermassive Black Hole", "Map of the Problematique", "Soldier's Poem", "Invincible", "Assassin", "Exo-Politics", "City of Delusion", "Hoodoo", "Knights of Cydonia", "Glorious"]},
  {"name": "The Resistance", "date": "14.09.2009", "cover": "the-resistance", "album": true, "songs": ["Uprising", "Resistance", "Undisclosed Desires", "United States of Eurasia (+Collateral Damage)", "Guiding Light", "Unnatural Selection", "MK Ultra", "I Belong to You (+Mon Coeur S'Ouvre a Ta Voix)", "Exogenesis: Symphony Part 1 (Overture)", "Exogenesis: Symphony Part 2 (Cross-Pollination)", "Exogenesis: Symphony Part 3 (Redemption)"]},
  {"name": "The 2nd Law", "date": "01.10.2012", "cover": "the-2nd-law", "album": true, "songs": ["Supremacy", "Madness", "Panic Station", "Prelude", "Survival", "Follow Me", "Animals", "Explorers", "Big Freeze", "Save Me", "Liquid State", "The 2nd Law: Unsustainable", "The 2nd Law: Isolated System"]},
  {"name": "Drones", "date": "08.06.2015", "cover": "drones", "album": true, "songs": ["Dead Inside", "(Drill Sergeant)", "Psycho", "Mercy", "Reapers", "The Handler", "(JFK)", "Defector", "Revolt", "Aftermath", "The Globalist", "Drones"]},
  {"name": "Simulation Theory", "date": "09.11.2018", "cover": "simulation-theory", "album": true, "songs": ["Algorithm", "The Dark Side", "Pressure", "Propaganda", "Break It to Me", "Something Human", "Thought Contagion", "Get Up and Fight", "Blockades", "Dig Down", "The Void", "Algorithm (Alternate Reality Version)", "The Dark Side (Alternate Reality Version)", "Propaganda (Acoustic)", "Break It to Me (Sam de Jong Remix)", "Something Human (Acoustic)", "Dig Down (Acoustic Gospel Version)", "The Void (Acoustic)"]},
  {"name": "Will of the People", "date": "26.08.2022", "cover": "wotp", "album": true, "songs": ["Will of the People", "Compliance", "Liberation", "Won't Stand Down", "Ghosts (How Can I Move On)", "You Make Me Feel Like It's Halloween", "Kill or Be Killed", "Verona", "Euphoria", "We Are Fucking Fucked"]},
  {"name": "The Wow! Signal", "date": "26.06.2026", "cover": "the-wow-signal", "album": true, "songs": ["The Dark Forest", "Nightshift Superstar", "Shimmering Scars", "Cryogen", "Be with You", "Hexagons", "The Sickness in You & I", "Unravelling", "Hush", "Space Debris"]},
  {"name": "Uno", "date": "14.06.1999", "cover": "uno", "album": false, "songs": ["Uno - Alternative Version", "Jimmy Kane", "Agitated"]},
  {"name": "Cave", "date": "06.09.1999", "cover": "cave", "album": false, "songs": ["Cave - Remix", "Cave - Instrumental Remix", "Twin", "Host", "Coma"]},
  {"name": "Muscle Museum", "date": "22.11.1999", "cover": "muscle-museum", "album": false, "songs": ["Muscle Museum - Live Acoustic Version KCRW 8/3/99", "Do We Need This?", "Con-Science", "Minimum", "Pink Ego Box"]},
  {"name": "Sunburn", "date": "21.02.2000", "cover": "sunburn", "album": false, "songs": ["Sunburn - Live", "Uno - Live"]},
  {"name": "Unintended", "date": "05.06.2000", "cover": "unintended", "album": false, "songs": ["Falling Down - Live Acoustic", "Nishe", "Hate This and I'll Love You - Live; Acoustic", "Sober - Live"]},
  {"name": "Plug in Baby", "date": "05.03.2001", "cover": "plug-in-baby", "album": false, "songs": ["Nature_1", "Execution Commentary", "Bedroom Acoustics"]},
  {"name": "New Born", "date": "05.06.2001", "cover": "new-born", "album": false, "songs": ["New Born - Oakenfold Perfecto Remix", "Shrinking Universe", "Piano Thing", "Plug in Baby - Live"]},
  {"name": "Bliss", "date": "20.08.2001", "cover": "bliss", "album": false, "songs": ["Screenager - Live", "New Born - Live"]},
  {"name": "Feeling Good/Hyper Music", "date": "19.11.2001", "cover": "feeling-good", "album": false, "songs": ["Hyper Music - Live", "Feeling Good - Live", "Shine", "Please, Please, Please, Let Me Get What I Want"]},
  {"name": "Dead Star/In Your World", "date": "17.06.2002", "cover": "dead-star", "album": false, "songs": ["Dead Star", "In Your World", "Futurism", "Can't Take My Eyes Off You"]},
  {"name": "Hullabaloo", "date": "01.07.2002", "cover": "hullabaloo", "album": false, "songs": ["Forced In", "Recess", "Yes Please", "Map of Your Head", "Shine - Acoustic", "Ashamed", "The Gallery", "Hyper Chondriac Music", "Dead Star - Live from Le Zenith", "Micro Cuts - Live from Le Zenith", "Citizen Erased - Live from Le Zenith", "Showbiz - Live from Le Zenith", "Megalomania - Live from Le Zenith", "Darkshines - Live from Le Zenith", "Screenager - Live from Le Zenith", "Space Dementia - Live from Le Zenith", "In Your World - Live from Le Zenith", "Muscle Museum - Live from Le Zenith", "Agitated - Live from Le Zenith"]},
  {"name": "Time is Running Out", "date": "08.09.2003", "cover": "running-out", "album": false, "songs": ["The Groove"]},
  {"name": "Hysteria", "date": "01.12.2003", "cover": "hysteria", "album": false, "songs": ["Eternally Missed"]},
  {"name": "Sing for Absolution", "date": "17.05.2004", "cover": "sing-for-absolution", "album": false, "songs": ["Sing for Absolution - Full Length US Remix"]},
  {"name": "Butterflies & Hurricanes", "date": "20.09.2004", "cover": "butterflies", "album": false, "songs": ["Butterflies & Hurricanes - Additional Guitars Remix; Full Length Version", "Butterflies & Hurricanes - Live at Glastonbury 2004", "Sing for Absolution - Acoustic Radio 2 Performance"]},
  {"name": "Knights of Cydonia", "date": "13.06.2006", "cover": "knights-of-cydonia", "album": false, "songs": ["Knights of Cydonia - AOL Session", "Knights of Cydonia - Live from Madrid", "Supermassive Black Hole - Live from Lisbon", "Assassin - Grand Omega Bosses Edit"]},
  {"name": "Crying Shame", "date": "19.06.2006", "cover": "crying-shame", "album": false, "songs": ["Crying Shame"]},
  {"name": "Starlight", "date": "04.09.2006", "cover": "starlight", "album": false, "songs": ["Starlight - AOL Session", "Supermassive Black Hole - Phones Control Voltage Remix; 7\" Edit", "Easily", "Starlight - Live T4 Performance"]},
  {"name": "Invincible", "date": "09.04.2007", "cover": "invincible", "album": false, "songs": ["Invincible - Live in Milan", "Knights of Cydonia - Simian Mobile Disco Remix; B-side Version"]},
  {"name": "Live from Wembley Stadium", "date": "16/17.06.2007", "cover": "feeling-good-live", "album": false, "live": true, "songs": ["Feeling Good"]},
  {"name": "Map of the Problematique", "date": "18.06.2007", "cover": "map-problematique", "album": false, "songs": ["Map of the Problematique - Does It Offend You, Yeah? Remix", "Map of the Problematique - AOL Session"]},
  {"name": "HAARP (Live from Wembley Stadium)", "date": "17.03.2008", "cover": "haarp", "album": false, "live": true, "songs": ["Intro", "Knights of Cydonia", "Hysteria", "Supermassive Black Hole", "Map of the Problematique", "Butterflies & Hurricanes", "Invincible", "Starlight", "Time is Running Out", "New Born", "Unintended", "Micro Cuts", "Stockholm Syndrome", "Take a Bow"]},
  {"name": "Collateral Damage", "date": "21.07.2009", "cover": "collateral-damage", "album": false, "songs": ["Collateral Damage"]},
  {"name": "Uprising", "date": "07.09.2009", "cover": "uprising", "album": false, "songs": ["Uprising - Does It Offend You, Yeah? Remix", "Uprising - Live from Teignmouth", "Who Knows Who"]},
  {"name": "Undisclosed Desires", "date": "16.11.2009", "cover": "undisclosed", "album": false, "songs": ["Undisclosed Desires - The Big Pink Remix", "Undisclosed Desires - Thin White Duke Remix", "Undisclosed Desires - Thin White Duke Remix; Edit"]},
  {"name": "Resistance", "date": "22.02.2010", "cover": "resistance-single", "album": false, "songs": ["Resistance - Radio Edit", "Resistance - Tiësto Remix", "Popcorn", "Prague"]},
  {"name": "Neutron Star Collision [Love Is Forever]", "date": "17.05.2010", "cover": "neutron-star", "album": false, "songs": ["Neutron Star Collision (Love Is Forever)"]},
  {"name": "Live at the 53rd Annual Grammy Awards", "date": "13.02.2011", "cover": "uprising-grammys", "album": false, "live": true, "songs": ["Uprising"]},
  {"name": "1 Love", "date": "28.10.2002", "cover": "1-love", "album": false, "songs": ["House of the Rising Sun"]},
  {"name": "The Supermassive Selection", "date": "13.06.2007", "cover": "supermassive-selection", "album": false, "songs": ["Man of Mystery"]},
  {"name": "New Kind of Kick", "date": "28.10.2016", "cover": "new-kind-of-kick-single", "album": false, "songs": ["New Kind of Kick"]}
];

// every song by its id ("release|title"). Saved rankings use these ids, so when you rename a release or song, add the old id to MOVED
export const SONGS = new Map();
RELEASES.forEach((release, r) => release.songs.forEach(title => {
  const id = `${release.name}|${title}`;
  const live = Boolean(release.live) || /\blive\b|\bacoustic\b|\baol session\b/i.test(title);
  SONGS.set(id, { id, title: release.live ? `${title} (Live)` : title, release, r, live, remix: !live && /\bremix\b|\bedit\b|\bversion\b/i.test(title) });
}));

// old id -> new id
const MOVED = {
  "Other songs|House of the Rising Sun": "1 Love|House of the Rising Sun",
  "Other songs|Man of Mystery": "The Supermassive Selection|Man of Mystery",
  "Butterflies & Hurricanes|Butterflies & Hurricanes - Acoustic Radio 2 Performance": "Butterflies & Hurricanes|Sing for Absolution - Acoustic Radio 2 Performance"
};
export const currentId = id => Object.hasOwn(MOVED, id) ? MOVED[id] : id;

export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
export const art = release => release.cover ? `<img src="/images/sorter/covers/${release.cover}.webp" alt="" width="420" height="420">` : `<span class="ms-blank">?</span>`;

// a ranking as a list; "short" shows only the first songs
export function rankingHTML(ids, { short = 0 } = {}) {
  const shown = (short ? ids.slice(0, short) : ids).map(id => SONGS.get(id));
  return `<ol class="ranking${short ? " short" : ""}">${shown.map((song, i) => `<li><i>${i + 1}</i>${art(song.release)}<span><b>${esc(song.title)}</b><small>${esc(song.release.name)}</small></span></li>`).join("")}</ol>${short && ids.length > short ? `<p class="ms-note">and ${ids.length - short} more</p>` : ""}`;
}
