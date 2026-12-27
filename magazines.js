/* The magazine list, used by library.html, magazines.html and magazine.html.

   To add scans to a magazine, put the pictures in
   images/merch/Books & Magazines/Magazines/<magazine and date>/ and fill in:
     folder  the folder name
     cover   the cover picture's file name (leave out if there isn't one)
     issue   the issue number, when it is known
     pages   the file names of the Muse pages, in reading order

   date is "YYYY", "YYYY-MM" or "YYYY-MM-DD". members is only filled in when it is known who the piece is about.
   Dates and titles come from MuseWiki's magazine lists. */

const MAGAZINE_FOLDER = "images/merch/Books & Magazines/Magazines/";
const MAGAZINE_MEMBERS = ["Matt Bellamy", "Dom Howard", "Chris Wolstenholme"];
const MATT = ["Matt Bellamy"], DOM = ["Dom Howard"], CHRIS = ["Chris Wolstenholme"];

const S = "Showbiz", O = "Origin of Symmetry", A = "Absolution", B = "Black Holes and Revelations", R = "The Resistance", L = "The 2nd Law", D = "Drones";
const MAGAZINE_ALBUMS = [S, O, A, B, R, L, D];

const MAGAZINES = [
  // magazine, date, title, album, extras
  ["T.D.B Magazine", "1998", "Good Muse!", S],
  ["T.D.B Magazine", "1999", "Some star spangled Muse-ic", S],
  ["NME", "1999-02-20", "NME on Muse", S],
  ["NME", "1999-03", "Muse at the Bristol University", S],
  ["Kerrang!", "1999-06", "Hot new band you must hear", S],
  ["Melody Maker", "1999-06", "Interview", S],
  ["NME", "1999-06", "On the Road with Muse and Cay", S],
  ["NME", "1999-07", "Muse live at Exeter Cavern", S],
  ["NME", "1999-07-10", "Fierce Ponder!", S],
  ["Melody Maker", "1999-07-24", "Cawmuse", S],
  ["Kerrang!", "1999-09", "Muse at TJ's Newport", S],
  ["Melody Maker", "1999-10", "Showbiz review", S],
  ["NME", "1999-10", "The first great British guitar band of the 21st century", S],
  ["Rock Sound", "1999-10", "", S],
  ["NME", "1999-10-02", "Showbiz review", S],
  ["Melody Maker", "1999-12", "The Potholey Bible", S],
  ["NME", "1999-12", "Muse's Millenium", S],
  ["Record Collector", "1999-12", "Showbiz Personalities", S, {
    members: [...MATT, ...DOM], issue: "244", writer: "Martin O'Gorman", pageNumbers: "132–133",
    folder: "Record Collector December 1999", pages: ["page-132.jpg", "page-133.jpg"]
  }],
  ["NME", "2000-01", "Interview with Matthew Bellamy", S, { members: MATT }],
  ["Melody Maker", "2000-02", "No Biz Like Showbiz", S],
  ["Melody Maker", "2000-02", "The Big Issue", S],
  ["NME", "2000-02-02", "On the Couch", S],
  ["Melody Maker", "2000-02-16", "Future Perfect", S],
  ["Melody Maker", "2000-04", "How Well Are They Doing in the States?", S],
  ["NME", "2000-04", "Muse at New York Brownies", S],
  ["NME", "2000-05", "Muse at London Shepherd's Bush Empire", S],
  ["Juice", "2000-06", "", S],
  ["Melody Maker", "2000-06", "Muse at Pyramids Portsmouth", S],
  ["Melody Maker", "2000-06", "My Best Summer Ever", S],
  ["Melody Maker", "2000-06", "Muse Review This Week's Singles", S],
  ["NME", "2000-06", "Barfly session gig review", S],
  ["NME", "2000-06-10", "Muse of the World", S],
  ["Melody Maker", "2000-06-14", "8th Coolest Person in Rock", S],
  ["Melody Maker", "2000-06-28", "I Don't Care If I F*** It Up Any More", S],
  ["NME", "2000-07-29", "Heroes and villains", S],
  ["NME", "2000-10", "Osaka gig review", S],
  ["Q", "2000-11", "Do Not Feed the Band", S],

  ["Kerrang!", "2001", "24 Hours", O, { members: MATT }],
  ["Kerrang!", "2001-03-03", "", O],
  ["NME", "2001-03-10", "Are Muse Cracking Up?", O],
  ["NME", "2001-06-16", "The fan-ish inquisition: Muse", O],
  ["Kerrang!", "2001-10-06", "Dom Interview", O, { members: DOM }],
  ["Kerrang!", "2002-04", "New image unveiled", O],
  ["Kerrang!", "2002-06-22", "The dark side of Matt Bellamy", O, { members: MATT }],

  ["Kerrang!", "2003-07-05", "Roll over Beethoven", A],
  ["NME", "2003-08-09", "Fans given 'Absolution' by Muse", A],
  ["Rock Sound", "2003-10", "War all the time", A],
  ["Kerrang!", "2003-12", "Matt answers some questions", A, { members: MATT }],
  ["Sound on Sound", "2003-12", "Rich Costey: Recording Muse's Absolution", A],
  ["Total Guitar", "2003-12", "Matt Bellamy: The ONLY guitar interview!", A, { members: MATT, issue: "117" }],
  ["Kerrang!", "2003-12-13", "How the Gods Kill", A],
  ["Rock Mag", "2004-01", "Muse: Absolulive", A],
  ["Kerrang!", "2004-05", "24 hours with Matthew Bellamy", A, { members: MATT }],
  ["Rip It Up", "2004-10", "Absolute Muse", A],
  ["Kerrang!", "2004-10-09", "The agony and the ecstasy", A],
  ["Q", "2004-11", "Elton gave them his phone number", A],
  ["Kerrang!", "2004-12", "The Truth is Out There", A],
  ["Bass Guitar Magazine", "2005", "Chris Wolstenholme: Teign Town", A, { members: CHRIS, issue: "18" }],
  ["Keyboard Magazine", "2005-06", "Innocence and Absolution", A],

  ["Kerrang!", "2006-03-04", "The 25 most influential people in rock", B],
  ["Kerrang!", "2006-04-08", "The world according to Matt Bellamy", B, { members: MATT }],
  ["Kerrang!", "2006-04-13", "Soundtrack to the apocalypse", B],
  ["Kerrang!", "2006-04-22", "The 100 greatest rock videos ever", B],
  ["Rock Mag", "2006-05", "Discussion in London", B],
  ["Kerrang!", "2006-05-24", "Random question generator", B, { members: MATT }],
  ["NME", "2006-05-27", "Tune says party, words say die!", B],
  ["Rock Sound", "2006-07", "Muse: Space Dementia?", B],
  ["Kerrang!", "2006-07-12", "Black Hole Sun", B, { members: MATT }],
  ["Kerrang!", "2006-07-22", "The songs that changed my life", B, { members: MATT }],
  ["NME", "2006-07-22", "Set the controls for the heart of the charts", B],
  ["Hot Press", "2006-07-26", "Have we got Muse for you", B],
  ["Kerrang!", "2006-07-29", "20 Things You Didn't Know About Muse", B],
  ["Alternative Press", "2006-08", "The lighter side of Black Holes", B],
  ["Kerrang!", "2006-08-05", "Random Question Generator", B, { members: DOM }],
  ["Kerrang!", "2006-08-26", "Super Massive!", B],
  ["Q", "2006-09", "Maybe I'm Borderline Schizophrenic", B, { members: MATT }],
  ["Kerrang!", "2006-10-11", "We're months away from World War III", B],
  ["Kerrang!", "2006-10-20", "KROQ's Island Invasion", B],
  ["Musikexpress", "2006-11", "The Last Word", B],
  ["Q", "2006-11", "Best Live Act", B],
  ["NME", "2006-11-11", "First Look at Muse's Bizarre New Stage Show", B],
  ["NME", "2006-11-18", "Let's Burn Down the Houses of Parliament!", B],
  ["Kerrang!", "2006-11-22", "The world according to Matt Bellamy", B, { members: MATT }],
  ["NME", "2006-11-25", "", B, { front: true }],
  ["Alternative Press", "2006-12", "Musician of the Month", B],
  ["Kerrang!", "2006-12-13", "My Album of 2006", B, { members: MATT }],
  ["Kerrang!", "2006-12-23", "He can't wait to wear his Santa outfit", B, { members: MATT }],
  ["Blunt Magazine", "2007-01", "", B],
  ["Kerrang!", "2007-01-11", "Random Question Generator", B, { members: MATT }],
  ["EQ", "2007-03", "An Evening with Rich Costey", B],
  ["Modern Drummer", "2007-03", "Supermassive Drumming", B, { members: DOM }],
  ["Rock Sound", "2007-04", "French Connection: Muse", B],
  ["Rolling Stone Mexico", "2007-04", "Unopened Spaces", B],
  ["Musikexpress", "2007-05", "Playlist", B],
  ["Q", "2007-06", "", B],
  ["NME", "2007-06-16", "The Road to Wembley", B, { front: true }],
  ["Rock Sound", "2007-06-21", "New Born Band", B],
  ["Q", "2007-08", "Ten Commandments", B],
  ["Total Guitar", "2007-08", "Matt Bellamy: New Guitar Genius", B, { members: MATT }],
  ["Jmag", "2007-10-31", "", B],
  ["Q", "2007-11", "Q Awards 2007", B],
  ["Rip It Up", "2007-12-03", "Tales of the Tracks", B],
  ["NME", "2008-01-05", "Matt Bellamy's all time plug-in heroes", B, { members: MATT }],
  ["NME", "2008-01-19", "Interview", B],
  ["Rock Sound", "2008-01-30", "New album revelations", B],
  ["Jmag", "2008-03-03", "", B],
  ["Kerrang!", "2008-03-12", "Great Expectations", B],
  ["NME", "2008-03-15", "We only want to put out singles and Best Of's from now on", B],
  ["Kerrang!", "2008-03-29", "Dubai Desert Rock", B],
  ["State", "2008-04-03", "Muse: A Short History of Everything", B],
  ["Kerrang!", "2008-05-28", "Matt Bellamy interview", B, { members: MATT }],
  ["Q", "2008-06", "Q&A Muse", B],
  ["NME", "2008-08-13", "Take a Bow", B, { front: true, members: MATT }],

  ["Classic Rock", "2009-05", "Prog's avant-garde old & new", R],
  ["Jmag", "2009-06-24", "Viva la Resistance!", R],
  ["Mojo", "2009-07", "Progressive stadium rock three dream up album five", R],
  ["Q", "2009-07", "Hot New Albums 42: Muse", R],
  ["NME", "2009-07-22", "New album preview", R, { front: true }],
  ["Total Guitar", "2009-08", "Making Up 'The Resistance'", R],
  ["Q", "2009-08-21", "Matt Bellamy is out of control", R, { members: MATT }],
  ["NME", "2009-09-15", "Men at work", R, { front: true, members: MAGAZINE_MEMBERS }],
  ["Rolling Stone", "2009-09-30", "Global Superstars Muse Explode in America", R],
  ["Rolling Stone Indonesia", "2009-09-30", "Konspirasi & Komedi", R],
  ["FHM The Music Issue", "2009-10", "Muse: The Resistance", R],
  ["Bass Guitar Magazine", "2009-11", "Too Much Is Never Enough", R, { members: CHRIS, pageNumbers: "24–35" }],
  ["Modern Drummer", "2010-01", "Muse's Dominic Howard", R, { members: DOM }],
  ["NME", "2011-03-22", "We're pushing the boundaries of what's possible", R, { front: true }],
  ["Q", "2011-11", "The Music That Changed My Life", R],

  ["Q", "2012-10", "Q&A: Matt Bellamy on The 2nd Law", L, { members: MATT }],
  ["NME", "2012-10-16", "It began as a sketch on a napkin...", L, { front: true }],

  ["Q", "2015-07", "The Force Awakens", D],
  ["Q", "2017-01", "Matt Bellamy: Muse's 2016", D, { members: MATT }]
].map(([magazine, date, title, album, extra = {}]) => {
  const picture = file => MAGAZINE_FOLDER + extra.folder + "/" + file;
  const cover = extra.cover ? picture(extra.cover) : "";
  return {
    // the address of the magazine's page, like record-collector-1999-12-showbiz-personalities
    id: [magazine, date, title].join(" ").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    magazine, date, title, album,
    year: date.slice(0, 4),
    members: extra.members || [],
    writer: extra.writer || "", issue: extra.issue || "", pageNumbers: extra.pageNumbers || "", front: Boolean(extra.front),
    cover,
    images: [...(cover ? [cover] : []), ...(extra.pages || []).map(picture)]
  };
});

/* "1999-12" -> "December 1999" */
function magazineDate(date) {
  const [year, month, day] = date.split("-");
  if (!month) return year;
  const name = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month - 1];
  return [day ? Number(day) : "", name, year].filter(Boolean).join(" ");
}

/* "Issue 244 · December 1999", or "December 1999 issue" when the number isn't known */
function magazineIssue(item) {
  return item.issue ? `Issue ${item.issue} · ${magazineDate(item.date)}` : `${magazineDate(item.date)} issue`;
}

function magazineCard(item) {
  const image = item.images[0];
  return `
    <a class="card" href="magazine.html?id=${encodeURIComponent(item.id)}">
      <span class="cover${image ? "" : " blank"}">${image
        ? `<img src="${escapeHTML(encodeURI(image))}" alt="" loading="lazy">`
        : `<b>${escapeHTML(item.magazine)}</b><small>Scan needed</small>`}</span>
      <span class="tag">${escapeHTML(magazineDate(item.date))}</span>
      <h3>${escapeHTML(item.magazine)}</h3>
      ${item.title ? `<p>${escapeHTML(item.title)}</p>` : ""}
    </a>`;
}
