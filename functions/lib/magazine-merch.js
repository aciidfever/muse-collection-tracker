/* The magazines with Muse on the cover, added once to the merchandise (Books & Magazines > Magazines).
   Each row: id, name, year, album, description, cover picture.
   This only runs one time. After that the items live in the database like all the others, so edit or
   remove them on the site; changing a row here does nothing. To add more this way, make a new list
   with a new BATCH name. */
const BATCH = "magazines-2026-12-27";
const FOLDER = "images/merch/Books & Magazines/Magazines/";
const ROWS = [
  ["magazine-1999-11-30-il-mucchio-selvaggio", "Il Mucchio Selvaggio, 30 November 1999", 1999, "Showbiz", "Issue 375. Muse: è nata una stella", "Il Mucchio Selvaggio 375/cover.jpg"],
  ["magazine-2000-01-rock-sound-france", "Rock Sound (France), January 2000", 2000, "Showbiz", "Le monde ne suffit pas", "Rock Sound France January 2000/cover.jpg"],
  ["magazine-2000-02-23-melody-maker", "Melody Maker, 23 February 2000", 2000, "Showbiz", "No Biz Like Showbiz", "Melody Maker 23 February 2000/cover.jpg"],
  ["magazine-2000-05-select", "Select, May 2000", 2000, "Showbiz", "In a chickenshit world, a band you can trust", "Select May 2000/cover.jpg"],
  ["magazine-2000-09-30-nme", "NME, 30 September 2000", 2000, "Showbiz", "I can't imagine what it's like to be that pleasant", "NME 30 September 2000/cover.jpg"],
  ["magazine-2001-00-guitarrista", "Guitarrista, 2001", 2001, "Origin of Symmetry", "Issue 41. Descubre a un verdadero guitar hero del siglo XXI", "Guitarrista 41/cover.jpg"],
  ["magazine-2001-03-03-kerrang", "Kerrang!, 3 March 2001", 2001, "Origin of Symmetry", "Issue 842. They have come to rock", "Kerrang 3 March 2001/cover.jpg"],
  ["magazine-2001-06-guitar-part", "Guitar Part, June 2001", 2001, "Origin of Symmetry", "Issue 87. 2001 odyssée rock", "Guitar Part June 2001/cover.jpg"],
  ["magazine-2001-10-rockin-on", "rockin'on, October 2001", 2001, "Origin of Symmetry", "", "Rockin On October 2001/cover.jpg"],
  ["magazine-2001-11-10-nme", "NME, 10 November 2001", 2001, "Origin of Symmetry", "Vengeance is ours!", "NME 10 November 2001/cover.jpg"],
  ["magazine-2001-12-drummer", "Drummer, December 2001", 2001, "Origin of Symmetry", "Issue 5. Interview: Dominic Howard", "Drummer December 2001/cover.jpg"],
  ["magazine-2002-00-rock-sound-spain", "Rock Sound (Spain), 2002", 2002, "Hullabaloo", "Issue 54. En progresión geométrica", "Rock Sound Spain 54/cover.jpg"],
  ["magazine-2002-04-guitar-book", "Guitar Book, April 2002", 2002, "Origin of Symmetry", "Issue 1. Origin of History", "Guitar Book April 2002/cover.jpg"],
  ["magazine-2002-06-the-fly", "The Fly, June 2002", 2002, "Origin of Symmetry", "Flippin' hell, it's Muse", "The Fly June 2002/cover.jpg"],
  ["magazine-2002-06-22-kerrang", "Kerrang!, 22 June 2002", 2002, "Origin of Symmetry", "The dark side of Matt Bellamy", "Kerrang 22 June 2002/cover.jpg"],
  ["magazine-2002-08-tutto", "Tutto, August 2002", 2002, "Hullabaloo", "Esclusivo: l'unica intervista in Italia", "Tutto 2002/cover.jpg"],
  ["magazine-2003-07-05-kerrang", "Kerrang!, 5 July 2003", 2003, "Absolution", "Issue 962. Roll over Beethoven", "Kerrang 5 July 2003/cover.jpg"],
  ["magazine-2003-09-13-nme", "NME, 13 September 2003", 2003, "Absolution", "Apocalypse wow!", "NME 13 September 2003/cover.jpg"],
  ["magazine-2003-10-rock-sound", "Rock Sound, October 2003", 2003, "Absolution", "Issue 53. War all the time", "Rock Sound October 2003/cover.jpg"],
  ["magazine-2003-10-x-ray", "X-Ray, October 2003", 2003, "Absolution", "Matt Bellamy", "X-Ray October 2003/cover.jpg"],
  ["magazine-2003-12-total-guitar", "Total Guitar, December 2003", 2003, "Absolution", "Issue 117. Matt Bellamy: The ONLY guitar interview!", "Total Guitar December 2003/cover.jpg"],
  ["magazine-2003-12-13-kerrang", "Kerrang!, 13 December 2003", 2003, "Absolution", "Issue 985. How the Gods Kill", "Kerrang 13 December 2003/cover.jpg"],
  ["magazine-2004-02-guitarist", "Guitarist, February 2004", 2004, "Absolution", "Issue 246. Inside Matt Bellamy's 21st century guitar odyssey", "Guitarist February 2004/cover.jpg"],
  ["magazine-2004-02-07-kerrang", "Kerrang!, 7 February 2004", 2004, "Absolution", "Issue 991. Special Big Day Out report", "Kerrang 7 February 2004/cover.jpg"],
  ["magazine-2004-05-08-nme", "NME, 8 May 2004", 2004, "Absolution", "On the road and on the edge in America", "NME 8 May 2004/cover.jpg"],
  ["magazine-2004-06-q", "Q, June 2004", 2004, "Absolution", "Issue 215. The men who healed Madrid", "Q June 2004/cover.jpg"],
  ["magazine-2004-07-17-nme", "NME, 17 July 2004", 2004, "Absolution", "Triumph over tragedy: Muse blast back!", "NME 17 July 2004/cover.jpg"],
  ["magazine-2004-09-rock-mag", "Rock Mag, September 2004", 2004, "Absolution", "Issue 45. Rayonnement cantique", "Rock Mag September 2004/cover.jpg"],
  ["magazine-2004-10-09-kerrang", "Kerrang!, 9 October 2004", 2004, "Absolution", "Issue 1026. The agony and the ecstasy", "Kerrang 9 October 2004/cover.jpg"],
  ["magazine-2004-12-q", "Q, December 2004", 2004, "Absolution", "Issue 221. Elton gave them his phone number", "Q November 2004/cover.jpg"],
  ["magazine-2004-12-18-nme", "NME, 18 December 2004", 2004, "Absolution", "Matt's plan for world domination revealed inside!", "NME 18 December 2004/cover.jpg"],
  ["magazine-2005-00-bass-guitar-magazine", "Bass Guitar Magazine, 2005", 2005, "Absolution", "Issue 18. Chris Wolstenholme: Teign Town", "Bass Guitar Magazine 18/cover.jpg"],
  ["magazine-2006-06-24-kerrang", "Kerrang!, 24 June 2006", 2006, "Black Holes and Revelations", "Issue 1113. Back to blow our minds!", "Kerrang 24 June 2006/cover.jpg"],
  ["magazine-2006-08-26-kerrang", "Kerrang!, 26 August 2006", 2006, "Black Holes and Revelations", "Issue 1122. Super Massive!", "Kerrang 26 August 2006/cover.jpg"],
  ["magazine-2006-09-02-nme", "NME, 2 September 2006", 2006, "Black Holes and Revelations", "Supermassive! The gig of the millennium", "NME 2 September 2006/cover.jpg"],
  ["magazine-2006-11-25-nme", "NME, 25 November 2006", 2006, "Black Holes and Revelations", "Supermassive freak show!", "NME 25 November 2006/cover.jpg"],
  ["magazine-2007-06-16-nme", "NME, 16 June 2007", 2007, "Black Holes and Revelations", "The Road to Wembley", "NME 16 June 2007/cover.jpg"],
  ["magazine-2007-06-16-kerrang", "Kerrang!, 16 June 2007", 2007, "Black Holes and Revelations", "Issue 1163. The unstoppable rise of Britain's biggest band!", "Kerrang 16 June 2007/cover.jpg"],
  ["magazine-2007-07-guitar-techniques", "Guitar Techniques, July 2007", 2007, "Absolution", "Muse: learn to play Stockholm Syndrome", "Guitar Techniques July 2007/cover.jpg"],
  ["magazine-2007-08-total-guitar", "Total Guitar, August 2007", 2007, "Black Holes and Revelations", "Matt Bellamy: New Guitar Genius", "Total Guitar August 2007/cover.jpg"],
  ["magazine-2007-11-17-kerrang", "Kerrang!, 17 November 2007", 2007, "Black Holes and Revelations", "Issue 1185. 100 Greatest Gigs Ever!", "Kerrang 17 November 2007/cover.jpg"],
  ["magazine-2008-01-05-nme", "NME, 5 January 2008", 2008, "Black Holes and Revelations", "Matt Bellamy's all time plug-in heroes", "NME 5 January 2008/cover.jpg"],
  ["magazine-2008-01-30-rock-sound", "Rock Sound, 30 January 2008", 2008, "Black Holes and Revelations", "New album revelations", "Rock Sound January 2008/cover.jpg"],
  ["magazine-2008-03-15-kerrang", "Kerrang!, 15 March 2008", 2008, "Black Holes and Revelations", "Issue 1201. Great Expectations", "Kerrang 15 March 2008/cover.jpg"],
  ["magazine-2008-03-15-nme", "NME, 15 March 2008", 2008, "Black Holes and Revelations", "We only want to put out singles and Best Of's from now on", "NME 15 March 2008/cover.jpg"],
  ["magazine-2008-08-16-nme", "NME, 16 August 2008", 2008, "Black Holes and Revelations", "Take a Bow", "NME 16 August 2008/cover.jpg"],
  ["magazine-2009-05-classic-rock-presents-prog", "Classic Rock Presents Prog, May 2009", 2009, "The Resistance", "Prog's avant-garde old & new", "Classic Rock Presents Prog May 2009/cover.jpg"],
  ["magazine-2009-07-25-nme", "NME, 25 July 2009", 2009, "The Resistance", "New album preview", "NME 25 July 2009/cover.jpg"],
  ["magazine-2009-09-spin", "Spin, September 2009", 2009, "The Resistance", "Under the radar. Over the top.", "Spin September 2009/cover.jpg"],
  ["magazine-2009-09-19-nme", "NME, 19 September 2009", 2009, "The Resistance", "Men at work", "NME 19 September 2009/cover.jpg"],
  ["magazine-2009-09-30-rolling-stone-indonesia", "Rolling Stone Indonesia, 30 September 2009", 2009, "The Resistance", "Konspirasi & Komedi", "Rolling Stone Indonesia September 2009/cover.jpg"],
  ["magazine-2009-10-q", "Q, October 2009", 2009, "The Resistance", "Issue 279. Matt Bellamy is out of control", "Q October 2009/cover.jpg"],
  ["magazine-2009-11-bass-player", "Bass Player, November 2009", 2009, "The Resistance", "Too Much Is Never Enough", "Bass Guitar Magazine November 2009/cover.jpg"],
  ["magazine-2010-01-modern-drummer", "Modern Drummer, January 2010", 2010, "The Resistance", "Muse's Dominic Howard", "Modern Drummer January 2010/cover.jpg"],
  ["magazine-2010-01-rolling-stone-australia", "Rolling Stone (Australia), January 2010", 2010, "The Resistance", "Issue 698. Muse kick off our festival special", "Rolling Stone Australia January 2010/cover.jpg"],
  ["magazine-2010-01-total-guitar", "Total Guitar, January 2010", 2010, "The Resistance", "Matt Bellamy: Guitarist of the decade", "Total Guitar January 2010/cover.jpg"],
  ["magazine-2010-05-nme-icons", "NME Icons, May 2010", 2010, "The Resistance", "100-page Muse special", "NME Icons May 2010/cover.jpg"],
  ["magazine-2010-06-rhythm", "Rhythm, June 2010", 2010, "The Resistance", "Dom Howard and the unstoppable rise of the UK's biggest rock band", "Rhythm June 2010/cover.jpg"],
  ["magazine-2010-07-q", "Q, July 2010", 2010, "The Resistance", "We'll be the first band in space!", "Q July 2010/cover.jpg"],
  ["magazine-2010-07-guitar-player", "Guitar Player, July 2010", 2010, "The Resistance", "Muse's sonic alchemist: Matt Bellamy on shaping the future of guitar tone", "Guitar Player July 2010/cover.jpg"],
  ["magazine-2010-07-03-nme", "NME, 3 July 2010", 2010, "The Resistance", "Glastonbury 2010: Muse recruit U2", "NME 3 July 2010/cover.jpg"],
  ["magazine-2010-09-25-kerrang", "Kerrang!, 25 September 2010", 2010, "The Resistance", "Issue 1331. All That Glitters...", "Kerrang 25 September 2010/cover.jpg"],
  ["magazine-2011-03-26-nme", "NME, 26 March 2011", 2011, "The Resistance", "We're pushing the boundaries of what's possible", "NME 26 March 2011/cover.jpg"],
  ["magazine-2011-08-q", "Q, August 2011", 2011, "The Resistance", "Your ultimate summer of music", "Q August 2011/cover.jpg"],
  ["magazine-2011-08-27-nme", "NME, 27 August 2011", 2011, "The Resistance", "We're bringing Origin of Symmetry to life", "NME 27 August 2011/cover.jpg"],
  ["magazine-2011-11-q", "Q, November 2011", 2011, "The Resistance", "The Music That Changed My Life", "Q November 2011/cover.jpg"],
  ["magazine-2012-00-rockzone", "Rockzone, 2012", 2012, "The 2nd Law", "Issue 84. Por encima de la ley", "Rockzone 84/cover.jpg"],
  ["magazine-2012-07-28-nme", "NME, 28 July 2012", 2012, "The 2nd Law", "We're opening a door into the future!", "NME 28 July 2012/cover.jpg"],
  ["magazine-2012-09-my-rock", "My Rock, September 2012", 2012, "The 2nd Law", "Issue 10. Jusqu'où ces Anglais iront-ils ?", "My Rock September 2012/cover.jpg"],
  ["magazine-2012-09-29-kerrang", "Kerrang!, 29 September 2012", 2012, "The 2nd Law", "Issue 1434. The biggest rock band in Britain come up smiling!", "Kerrang September 2012/cover.jpg"],
  ["magazine-2012-10-q", "Q, October 2012", 2012, "The 2nd Law", "Issue 315. Q&A: Matt Bellamy on The 2nd Law", "Q October 2012/cover.jpg"],
  ["magazine-2012-10-electronic-musician", "Electronic Musician, October 2012", 2012, "The 2nd Law", "The doomsday-meets-dubstep studio sessions", "Electronic Musician October 2012/cover.jpg"],
  ["magazine-2012-10-20-nme", "NME, 20 October 2012", 2012, "The 2nd Law", "It began as a sketch on a napkin...", "NME 20 October 2012/cover.jpg"],
  ["magazine-2013-01-q", "Q, January 2013", 2013, "The 2nd Law", "The Q Awards 2012", "Q January 2013/cover.jpg"],
  ["magazine-2013-02-classic-rock", "Classic Rock, February 2013", 2013, "The 2nd Law", "Issue 180. Meet rock's new royalty", "Classic Rock February 2013/cover.jpg"],
  ["magazine-2013-03-rhythm-drums", "Rhythm & Drums, March 2013", 2013, "The 2nd Law", "Dominic Howard", "Rhythm and Drums March 2013/cover.jpg"],
  ["magazine-2013-03-drum", "DRUM!, March 2013", 2013, "The 2nd Law", "Issue 201. Dominic Howard bridges the acoustic-electric divide", "DRUM March 2013/cover.jpg"],
  ["magazine-2015-00-australian-guitar", "Australian Guitar, 2015", 2015, "Drones", "7-strings, whammy mania & 16-year-old riffs", "Australian Guitar 2015/cover.jpg"],
  ["magazine-2015-00-indie-rocks", "Indie Rocks!, 2015", 2015, "Drones", "Trascender a la humanidad", "Indie Rocks 2015/cover.jpg"],
  ["magazine-2015-00-rockzone", "Rockzone, 2015", 2015, "Drones", "Issue 115. Viaje al centro del universo", "Rockzone 115/cover.jpg"],
  ["magazine-2015-05-23-nme", "NME, 23 May 2015", 2015, "Drones", "This is the sound of us losing our minds", "NME 23 May 2015/cover.jpg"],
  ["magazine-2015-07-q", "Q, July 2015", 2015, "Drones", "Issue 348. The Force Awakens", "Q July 2015/cover.jpg"],
  ["magazine-2015-07-total-guitar", "Total Guitar, July 2015", 2015, "Drones", "Issue 268. Matt Bellamy: Effects! Kaoss pads! Lasers!", "Total Guitar July 2015/cover.jpg"],
  ["magazine-2015-08-at-guitar-center-1", "At Guitar Center, August 2015 (Matt cover)", 2015, "Drones", "Muse discuss Drones", "At Guitar Center August 2015/cover.jpg"],
  ["magazine-2015-08-at-guitar-center-2", "At Guitar Center, August 2015 (Dom cover)", 2015, "Drones", "Muse discuss Drones", "At Guitar Center August 2015/page-1.jpg"],
  ["magazine-2016-04-q", "Q, April 2016", 2016, "Drones", "Prepare to strike! Inside the greatest show on Earth", "Q April 2016/cover.jpg"],
  ["magazine-2017-01-q", "Q, January 2017", 2017, "Drones", "Matt Bellamy: Muse's 2016", "Q January 2017/cover.jpg"],
  ["magazine-2018-11-03-kerrang", "Kerrang!, 3 November 2018", 2018, "Simulation Theory", "Issue 1746. Matt Bellamy's search for reality", "Kerrang 3 November 2018/cover.jpg"],
  ["magazine-2022-05-09-the-big-issue", "The Big Issue, 9 May 2022", 2022, "Will Of The People", "Issue 1512. Why we're backing Big Issue", "The Big Issue 9 May 2022/cover.jpg"],
  ["magazine-2022-09-total-guitar", "Total Guitar, September 2022", 2022, "Will Of The People", "Issue 362. It's a new dimension for this band", "Total Guitar September 2022/cover.jpg"],
  ["magazine-2026-06-rolling-stone-france", "Rolling Stone (France), June 2026", 2026, "The Wow! Signal", "Issue 183. Écrire des chansons plus brutes", "Rolling Stone France June 2026/cover.jpg"]
];

let done = false;

export async function addMagazineMerch(env) {
  if (done) return;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS merchandise_batches (name TEXT PRIMARY KEY, added_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
    if (!await env.DB.prepare("SELECT name FROM merchandise_batches WHERE name = ?").bind(BATCH).first()) {
      const list = JSON.stringify(ROWS.map(([id, name, year, album, description, image]) => ({ id, name, year, album, description, image: FOLDER + image })));
      // all three go in together or not at all; if two visits race, the second one's first line fails and undoes itself
      await env.DB.batch([
        env.DB.prepare("INSERT INTO merchandise_batches (name) VALUES (?)").bind(BATCH),
        env.DB.prepare(`
          INSERT INTO merchandise (id, name, category, subcategory, authenticity, description, release_year, tour_or_album)
          SELECT json_extract(value, '$.id'), json_extract(value, '$.name'), 'Books & Magazines', 'Magazines', 'Official',
            json_extract(value, '$.description'), json_extract(value, '$.year'), json_extract(value, '$.album')
          FROM json_each(?) ORDER BY key DESC
        `).bind(list),
        env.DB.prepare(`
          INSERT INTO merchandise_images (merchandise_id, image_path, caption, sort_order)
          SELECT json_extract(value, '$.id'), json_extract(value, '$.image'), NULL, 1 FROM json_each(?)
        `).bind(list)
      ]);
    }
    done = true;
  } catch (error) {
    // the rest of the merchandise still loads
    console.error("Could not add the magazines:", error);
  }
}
