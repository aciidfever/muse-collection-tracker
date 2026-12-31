// Where each Muse Sorter song is on Apple Music, for the Preview button: release -> [album number, { song: song number }].
// A song from a different album has its own [song number, album number]. Songs that aren't on Apple Music are left out, and get a YouTube search instead.
const APPLE = {
  "Showbiz": [991516209, {"Sunburn": 991516211, "Muscle Museum": 991516212, "Fillip": 991516213, "Falling Down": 991516214, "Cave": 991516215, "Showbiz": 991516216, "Unintended": 991516217, "Uno": 991516218, "Sober": 991516219, "Escape": 991516220, "Overdue": 991516221, "Hate This and I'll Love You": 991516222, "Spiral Static": 991516223}],
  "Origin of Symmetry": [992088658, {"New Born": 992088659, "Bliss": 992088660, "Space Dementia": 992088661, "Hyper Music": 992088662, "Plug in Baby": 992088663, "Citizen Erased": 992088664, "Micro Cuts": 992089115, "Feeling Good": 992089118, "Screenager": 992089116, "Darkshines": 992089117, "Megalomania": 992089119}],
  "Absolution": [1716096819, {"Intro": 1716096820, "Apocalypse Please": 1716096822, "Time is Running Out": 1716096823, "Sing for Absolution": 1716096824, "Stockholm Syndrome": 1716096825, "Falling Away with You": 1716096826, "Interlude": 1716097097, "Hysteria": 1716097098, "Blackout": 1716097099, "Butterflies & Hurricanes": 1716097100, "The Small Print": 1716097101, "Fury": 1716097102, "Endlessly": 1716097103, "Thoughts of a Dying Atheist": 1716097104, "Ruled by Secrecy": 1716097106}],
  "Black Holes and Revelations": [992221994, {"Take a Bow": 992221995, "Starlight": 992221996, "Supermassive Black Hole": 992221997, "Map of the Problematique": 992221998, "Soldier's Poem": 992221999, "Invincible": 992222000, "Assassin": 992222001, "Exo-Politics": 992222002, "City of Delusion": 992222003, "Hoodoo": 992222004, "Knights of Cydonia": 992222005, "Glorious": 992222006}],
  "The Resistance": [991509751, {"Uprising": 991509754, "Resistance": 991509845, "Undisclosed Desires": 991509846, "United States of Eurasia (+Collateral Damage)": 991509847, "Guiding Light": 991509854, "Unnatural Selection": 991509855, "MK Ultra": 991509856, "I Belong to You (+Mon Coeur S'Ouvre a Ta Voix)": 991509857, "Exogenesis: Symphony Part 1 (Overture)": 991509858, "Exogenesis: Symphony Part 2 (Cross-Pollination)": 991509859, "Exogenesis: Symphony Part 3 (Redemption)": 991509860}],
  "The 2nd Law": [551989940, {"Supremacy": 551989942, "Madness": 551989943, "Panic Station": 551989944, "Prelude": 551989945, "Survival": 551989946, "Follow Me": 551989947, "Animals": 551989948, "Explorers": 551990229, "Big Freeze": 551990230, "Save Me": 551990231, "Liquid State": 551990232, "The 2nd Law: Unsustainable": 551990233, "The 2nd Law: Isolated System": 551990234}],
  "Drones": [973555620, {"Dead Inside": 973556120, "(Drill Sergeant)": 973556121, "Psycho": 973556122, "Mercy": 973556123, "Reapers": 973556124, "The Handler": 973556125, "(JFK)": 973556126, "Defector": 973556127, "Revolt": 973556128, "Aftermath": 973556129, "The Globalist": 973556130, "Drones": 973556131}],
  "Simulation Theory": [1434329335, {"Algorithm": 1434329350, "The Dark Side": 1434329533, "Pressure": 1434329534, "Propaganda": 1434329537, "Break It to Me": 1434329539, "Something Human": 1434329540, "Thought Contagion": 1434329542, "Get Up and Fight": 1434329553, "Blockades": 1434329554, "Dig Down": 1434329556, "The Void": 1434329558, "Algorithm (Alternate Reality Version)": 1434329560, "The Dark Side (Alternate Reality Version)": 1434329744, "Dig Down (Acoustic Gospel Version)": 1434329752, "Propaganda (Acoustic)": 1434329746, "Something Human (Acoustic)": 1434329748}],
  "Will of the People": [1613405576, {"Will of the People": 1613405577, "Compliance": 1613405578, "Liberation": 1613405579, "Won't Stand Down": 1613405580, "Ghosts (How Can I Move On)": 1613405708, "You Make Me Feel Like It's Halloween": 1613405709, "Kill or Be Killed": 1613405710, "Verona": 1613405712, "Euphoria": 1613405713, "We Are Fucking Fucked": 1613405715}],
  "The Wow! Signal": [1885607338, {"The Dark Forest": 1885607718, "Nightshift Superstar": 1885607719, "Shimmering Scars": 1885607724, "Cryogen": 1885607726, "Be with You": 1885607727, "Hexagons": 1885607736, "The Sickness in You & I": 1885607739, "Unravelling": 1885607740, "Hush": 1885607742, "Space Debris": 1885607743}],
  "Uno": [319619183, {"Uno - Alternative Version": 319620334, "Jimmy Kane": 319620349, "Agitated": 319620362}],
  "Cave": [319622439, {"Cave - Remix": 319622468, "Cave - Instrumental Remix": 319622470, "Twin": 319622500, "Host": 319622503, "Coma": 319622506}],
  "Muscle Museum": [1115764867, {"Muscle Museum - Live Acoustic Version KCRW 8/3/99": 1115765062, "Do We Need This?": 1115765063, "Con-Science": 1115765197, "Minimum": 1115765199}],
  "Sunburn": [321300026, {"Sunburn - Live": 321300045, "Uno - Live": 321300123}],
  "Unintended": [319622037, {"Falling Down - Live Acoustic": 319622112, "Nishe": 319622115, "Hate This and I'll Love You - Live; Acoustic": 319622118, "Sober - Live": 319622119}],
  "Plug in Baby": [319621735, {"Nature_1": 319621879, "Execution Commentary": 319621882, "Bedroom Acoustics": 319621886}],
  "New Born": [319621320, {"New Born - Oakenfold Perfecto Remix": 319621468, "Shrinking Universe": 319621483, "Piano Thing": 319621485, "Plug in Baby - Live": 319621493}],
  "Bliss": [319621291, {"Screenager - Live": 319621423, "New Born - Live": 319621442}],
  "Feeling Good/Hyper Music": [319620968, {"Hyper Music - Live": 319621238, "Feeling Good - Live": 319621244, "Shine": 319621245, "Please, Please, Please, Let Me Get What I Want": 319621250}],
  "Dead Star/In Your World": [319620459, {"Dead Star": 319620675, "In Your World": 319620684, "Futurism": 319620927, "Can't Take My Eyes Off You": 319620942}],
  "Hullabaloo": [138270199, {"Forced In": 138265370, "Recess": 138265593, "Yes Please": 138265721, "Map of Your Head": 138265822, "Shine - Acoustic": 138266112, "Ashamed": 138266358, "The Gallery": 138266484, "Hyper Chondriac Music": 138266652, "Micro Cuts - Live from Le Zenith": 138267098, "Citizen Erased - Live from Le Zenith": 138267296, "Showbiz - Live from Le Zenith": 138267701, "Megalomania - Live from Le Zenith": 138267941, "Darkshines - Live from Le Zenith": 138268197, "Screenager - Live from Le Zenith": 138268497, "Space Dementia - Live from Le Zenith": 138268966, "In Your World - Live from Le Zenith": 138269457, "Muscle Museum - Live from Le Zenith": 138269673, "Agitated - Live from Le Zenith": 138269979}],
  "Time is Running Out": [317961133, {"The Groove": 317961146}],
  "Hysteria": [317961342, {"Eternally Missed": 317961373}],
  "Sing for Absolution": [317961321, {"Sing for Absolution - Full Length US Remix": 317961323}],
  "Butterflies & Hurricanes": [317960916, {"Butterflies & Hurricanes - Live at Glastonbury 2004": 317960930, "Butterflies & Hurricanes - Additional Guitars Remix; Full Length Version": 317960928}],
  "Knights of Cydonia": [317961418, {"Knights of Cydonia - AOL Session": 317961421, "Supermassive Black Hole - Live from Lisbon": 317961422, "Assassin - Grand Omega Bosses Edit": 317961423, "Knights of Cydonia - Live from Madrid": [539724383, 539724376]}],
  "Crying Shame": [317961243, {"Crying Shame": 317961310}],
  "Starlight": [317961444, {"Starlight - AOL Session": 317961448, "Easily": 317961453, "Supermassive Black Hole - Phones Control Voltage Remix; 7\" Edit": 317961449, "Starlight - Live T4 Performance": [299065867, 299065853]}],
  "Invincible": [317961391, {"Invincible - Live in Milan": 317961397, "Knights of Cydonia - Simian Mobile Disco Remix; B-side Version": 317961399}],
  "Live from Wembley Stadium": [275022932, {"Feeling Good": 275022938}],
  "Map of the Problematique": [317961074, {"Map of the Problematique - Does It Offend You, Yeah? Remix": 317961100, "Map of the Problematique - AOL Session": 317961102}],
  "HAARP (Live from Wembley Stadium)": [275506060, {"Intro": 275506102, "Knights of Cydonia": 275506109, "Hysteria": 275506110, "Supermassive Black Hole": 275506111, "Map of the Problematique": 275506112, "Butterflies & Hurricanes": 275506113, "Invincible": 275506114, "Starlight": 275506115, "Time is Running Out": 275506116, "New Born": 275506117, "Unintended": 275506118, "Micro Cuts": 275506119, "Stockholm Syndrome": 275506120, "Take a Bow": 275506121}],
  "Collateral Damage": [1517913003, {"Collateral Damage": 1517913005}],
  "Uprising": [539822003, {"Uprising - Live from Teignmouth": 539822069, "Uprising - Does It Offend You, Yeah? Remix": 539822008}],
  "Undisclosed Desires": [356147053, {"Undisclosed Desires - The Big Pink Remix": 356147125, "Undisclosed Desires - Thin White Duke Remix": 356147128, "Undisclosed Desires - Thin White Duke Remix; Edit": 356147129}],
  "Resistance": [356146832, {"Resistance - Radio Edit": 356146836, "Resistance - Tiësto Remix": [413910922, 413910917], "Prague": [413910923, 413910917]}],
  "Neutron Star Collision [Love Is Forever]": [372196308, {"Neutron Star Collision (Love Is Forever)": 372196352}],
  "Live at the 53rd Annual Grammy Awards": [421081251, {"Uprising": 421081254}]
};

// the address of Apple's own player for a song, or "" if Apple Music doesn't have it
export function playerFor(id) {
  const [release, title] = id.split("|");
  const album = APPLE[release], song = album && album[1][title];
  if (!song) return "";
  const [track, from] = Array.isArray(song) ? song : [song, album[0]];
  return `https://embed.music.apple.com/us/album/song/${from}?i=${track}&theme=dark`;
}
export const youtubeFor = title => `https://www.youtube.com/results?search_query=${encodeURIComponent(`Muse ${title}`)}`;
