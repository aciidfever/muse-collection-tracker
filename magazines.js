/* The magazine list, used by library.html, magazines.html and magazine.html.

   To add scans to a magazine, put the pictures in
   images/merch/Books & Magazines/Magazines/<magazine and date>/ and fill in:
     folder  the folder name
     cover   the cover picture's file name (leave out if there isn't one)
     issue   the issue number, when it is known
     barcode the numbers under the bars, with the small issue number at the end when there is one
     id      only needed when the magazine, date or title of an entry changes: put its old address here, so its comments stay with it
     front   set to false when Muse are not the main story on the cover
     advert  set to true for an advert or poster out of a magazine, where the exact issue is not known
     about   set to true when the year is a best guess, so it shows as "Around 2010"
     read    a link to the whole issue at World Radio History, opening at the Muse article
     pages   the file names of the Muse pages, in reading order

   date is "YYYY", "YYYY-MM" or "YYYY-MM-DD". members is only filled in when it is known who the piece is about.
   When the magazine a "Magazine poster" or "Magazine picture" came out of is found, move its picture into that magazine's folder and pages,
   and delete the poster's own entry. If the poster has comments or page text, move those to the magazine too.
   Titles, dates, issues, text, credits and pictures can also be changed on the site, and magazines can be added there.
   All of that is in the database (magazine_details) and wins over this file: once a magazine's pictures were changed on the site, new files added here for it don't show.
   Page text (magazine_text in the database) is saved by the picture's file name, so rename it there if a page's file is renamed.

   Dates and titles come from MuseWiki's magazine lists. */

const MAGAZINE_FOLDER = "images/merch/Books & Magazines/Magazines/";
const NME_SCANS = "https://www.worldradiohistory.com/UK/New-Musical-Express/";
const MAGAZINE_MEMBERS = ["Matt Bellamy", "Dom Howard", "Chris Wolstenholme"];
const MATT = ["Matt Bellamy"], DOM = ["Dom Howard"], CHRIS = ["Chris Wolstenholme"];

const S = "Showbiz", O = "Origin of Symmetry", A = "Absolution", B = "Black Holes and Revelations", R = "The Resistance", L = "The 2nd Law", D = "Drones";
const MAGAZINE_ALBUMS = [S, O, "Hullabaloo", A, B, R, L, D, "Simulation Theory", "Will of the People", "The Wow! Signal"];

const MAGAZINES = [
  // magazine, date, title, album, extras
  ["T.D.B Magazine", "1998", "Good Muse!", S, { folder: "TDB Magazine 1998", pages: ["page-1.jpg"] }],
  ["T.D.B Magazine", "1999", "Some star spangled Muse-ic", S, { folder: "TDB Magazine 1999", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "1999-02-20", "NME on Muse", S, { front: false, folder: "NME 20 February 1999", cover: "cover.jpg" }],
  ["NME", "1999-03", "Muse at the Bristol University", S],
  ["Kerrang!", "1999-06", "Hot new band you must hear", S],
  ["Melody Maker", "1999-06", "Interview", S],
  ["NME", "1999-06", "On the Road with Muse and Cay", S],
  ["NME", "1999-07", "Muse live at Exeter Cavern", S, { folder: "NME July 1999", pages: ["page-1.jpg"] }],
  ["NME", "1999-07-10", "Fierce Ponder!", S, { folder: "NME 10 July 1999", pages: ["page-1.jpg"] }],
  ["Melody Maker", "1999-07-24", "Cawmuse", S],
  ["Kerrang!", "1999-09", "Muse at TJ's Newport", S],
  ["Melody Maker", "1999-10", "Showbiz review", S],
  ["NME", "1999-10", "The first great British guitar band of the 21st century", S],
  ["Rock Sound", "1999-10", "Muse Tour Stories", S, { writer: "William Luff", pageNumbers: "40–43", folder: "Rock Sound October 1999", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"], front: false, cover: "cover.jpg" }],
  ["NME", "1999-10-02", "Showbiz review", S],
  ["Melody Maker", "1999-12", "The Potholey Bible", S],
  ["NME", "1999-12", "Muse's Millenium", S],
  ["Record Collector", "1999-12", "Showbiz Personalities", S, {
    members: [...MATT, ...DOM], issue: "244", writer: "Martin O'Gorman", pageNumbers: "132–133",
    folder: "Record Collector December 1999", pages: ["page-132.jpg", "page-133.jpg"]
  }],
  ["NME", "2000-01", "Interview with Matthew Bellamy", S, { members: MATT }],
  ["Melody Maker", "2000-02-23", "No Biz Like Showbiz", S, { writer: "Mark Beaumont", barcode: "9 770025 901101 08", folder: "Melody Maker 23 February 2000", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"] }],
  ["Melody Maker", "2000-02", "The Big Issue", S],
  ["NME", "2000-02-02", "On the Couch", S, { members: MATT, folder: "NME 2 February 2000", pages: ["page-1.jpg"] }],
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
  ["NME", "2000-07-29", "Heroes and villains", S, { members: MATT, folder: "NME 29 July 2000", pages: ["page-1.jpg"] }],
  ["NME", "2000-10", "Osaka gig review", S],
  ["Q", "2000-11", "Do Not Feed the Band", S, { front: false, folder: "Q November 2000", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"] }],

  ["Kerrang!", "2001", "24 Hours", O, { members: MATT }],
  ["Kerrang!", "2001-03-03", "They have come to rock", O, { barcode: "9 770262 662100 09", folder: "Kerrang 3 March 2001", cover: "cover.jpg", issue: "842" }],
  ["NME", "2001-03-10", "Are Muse Cracking Up?", O],
  ["NME", "2001-06-16", "The fan-ish inquisition: Muse", O, { writer: "Siobhan Grogan", folder: "NME 16 June 2001", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2001-10-06", "Dom Interview", O, { members: DOM }],
  ["Kerrang!", "2002-04", "New image unveiled", O],
  ["Kerrang!", "2002-06-22", "The dark side of Matt Bellamy", O, { members: MATT, barcode: "9 770262 662117 25", folder: "Kerrang 22 June 2002", cover: "cover.jpg" }],

  ["Kerrang!", "2003-07-05", "Roll over Beethoven", A, { issue: "962", barcode: "9 770262 662124 27", folder: "Kerrang 5 July 2003", cover: "cover.jpg" }],
  ["NME", "2003-08-09", "Fans given 'Absolution' by Muse", A],
  ["Rock Sound", "2003-10", "War all the time", A, { issue: "53", barcode: "9 771465 018046 10", folder: "Rock Sound October 2003", cover: "cover.jpg" }],
  ["Kerrang!", "2003-12", "Matt answers some questions", A, { members: MATT }],
  ["Sound on Sound", "2003-12", "Rich Costey: Recording Muse's Absolution", A, { front: false, folder: "Sound on Sound December 2003", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg"] }],
  ["Total Guitar", "2003-12", "Matt Bellamy: The ONLY guitar interview!", A, { members: MATT, issue: "117", barcode: "9 771355 504055 13", folder: "Total Guitar December 2003", cover: "cover.jpg" }],
  ["Kerrang!", "2003-12-13", "How the Gods Kill", A, { barcode: "9 770262 662124 50", folder: "Kerrang 13 December 2003", cover: "cover.jpg", issue: "985" }],
  ["Rock Mag", "2004-01", "Muse: Absolulive", A, { folder: "Rock Mag January 2004", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Kerrang!", "2004-05", "24 hours with Matthew Bellamy", A, { members: MATT }],
  ["Rip It Up", "2004-10", "Absolute Muse", A, { folder: "Rip It Up October 2004", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2004-10-09", "The agony and the ecstasy", A, { issue: "1026", barcode: "9 770262 662124 41", folder: "Kerrang 9 October 2004", pages: ["page-1.jpg"], cover: "cover.jpg" }],
  ["Q", "2004-12", "Elton gave them his phone number", A, { barcode: "9 770955 495176 12", folder: "Q November 2004", pages: ["page-1.jpg"], issue: "221", front: false, id: "q-2004-11-elton-gave-them-his-phone-number", cover: "cover.jpg" }],
  ["Kerrang!", "2004-12", "The Truth is Out There", A, { members: MAGAZINE_MEMBERS, folder: "Kerrang December 2004", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Bass Guitar Magazine", "2005", "Chris Wolstenholme: Teign Town", A, { members: CHRIS, issue: "18", barcode: "0 56698 99746 7 18", folder: "Bass Guitar Magazine 18", cover: "cover.jpg" }],
  ["Keyboard Magazine", "2005-06", "Innocence and Absolution", A],

  ["Kerrang!", "2006-03-04", "The 25 most influential people in rock", B],
  ["Kerrang!", "2006-04-08", "The world according to Matt Bellamy", B, { members: MATT, folder: "Kerrang 8 April 2006", pages: ["page-1.jpg"], issue: "1102", front: false, cover: "cover.jpg" }],
  ["Kerrang!", "2006-04-15", "Soundtrack to the apocalypse", B, { folder: "Kerrang 13 April 2006", pages: ["page-1.jpg", "page-2.jpg"], issue: "1103", writer: "Robin Delbourgo", front: false, id: "kerrang-2006-04-13-soundtrack-to-the-apocalypse", cover: "cover.jpg" }],
  ["Kerrang!", "2006-04-22", "The 100 greatest rock videos ever", B, { issue: "1104", front: false, folder: "Kerrang 22 April 2006", cover: "cover.jpg" }],
  ["Rock Mag", "2006-05", "Discussion in London", B, { folder: "Rock Mag May 2006", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2006-05-24", "Random question generator", B, { members: MATT, folder: "Kerrang 24 May 2006", pages: ["page-1.jpg"] }],
  ["NME", "2006-05-27", "Tune says party, words say die!", B, { folder: "NME 27 May 2006", pages: ["page-1.jpg"] }],
  ["Rock Sound", "2006-07", "Muse: Space Dementia?", B, { folder: "Rock Sound July 2006", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"], issue: "86", front: false, cover: "cover.jpg" }],
  ["Kerrang!", "2006-07-12", "Black Hole Sun", B, { members: MATT, folder: "Kerrang 12 July 2006", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Kerrang!", "2006-07-22", "The songs that changed my life", B, { members: MATT, folder: "Kerrang 22 July 2006", pages: ["page-1.jpg"] }],
  ["NME", "2006-07-22", "Set the controls for the heart of the charts", B, { front: false, folder: "NME 22 July 2006", cover: "cover.jpg" }],
  ["Hot Press", "2006-07-26", "Have we got Muse for you", B],
  ["Kerrang!", "2006-07-29", "20 Things You Didn't Know About Muse", B],
  ["Alternative Press", "2006-08", "The lighter side of Black Holes", B, { front: false, folder: "Alternative Press August 2006", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2006-08-05", "Random Question Generator", B, { members: DOM, folder: "Kerrang 5 August 2006", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2006-08-26", "Super Massive!", B, { issue: "1122", barcode: "9 770262 662131 34", folder: "Kerrang 26 August 2006", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Q", "2006-09", "Maybe I'm Borderline Schizophrenic", B, { members: MATT, issue: "242", folder: "Q September 2006", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg"] }],
  ["Kerrang!", "2006-10-11", "We're months away from World War III", B, { members: MATT, folder: "Kerrang 11 October 2006", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2006-10-20", "KROQ's Island Invasion", B],
  ["Musikexpress", "2006-11", "The Last Word", B],
  ["Q", "2006-11", "Best Live Act", B, { folder: "Q November 2006", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2006-11-11", "First Look at Muse's Bizarre New Stage Show", B, { folder: "NME 11 November 2006", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2006-11-18", "Let's Burn Down the Houses of Parliament!", B, { folder: "NME 18 November 2006", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Kerrang!", "2006-11-22", "The world according to Matt Bellamy", B, { members: MATT, folder: "Kerrang 22 November 2006", pages: ["page-1.jpg"] }],
  ["NME", "2006-11-25", "Supermassive freak show!", B, { front: true, barcode: "9 770028 636208 47", folder: "NME 25 November 2006", cover: "cover.jpg", pages: ["page-1.jpg"], id: "nme-2006-11-25" }],
  ["Alternative Press", "2006-12", "Musician of the Month", B],
  ["Kerrang!", "2006-12-16", "2006 in review: Knights of Cydonia, and Matt's album of 2006", B, { issue: "1138", pageNumbers: "45", front: false, id: "kerrang-2006-12-13-my-album-of-2006", folder: "Kerrang 13 December 2006", cover: "cover.jpg", pages: ["page-2.jpg", "page-1.jpg"] }],
  ["Kerrang!", "2006-12-23", "He can't wait to wear his Santa outfit", B, { members: MATT, folder: "Kerrang 23 December 2006", pages: ["page-1.jpg"] }],
  ["Blunt Magazine", "2007-01", "", B],
  ["Kerrang!", "2007-01-11", "Random Question Generator", B, { members: MATT, folder: "Kerrang 11 January 2007", pages: ["page-1.jpg"] }],
  ["EQ", "2007-03", "An Evening with Rich Costey", B, { folder: "EQ March 2007", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg"] }],
  ["Modern Drummer", "2007-03", "Supermassive Drumming", B, { members: DOM }],
  ["Rock Sound (France)", "2006-04", "French Connection: Muse", B, { id: "rock-sound-2007-04-french-connection-muse", folder: "Rock Sound France April 2006", pages: ["page-1.jpg"] }],
  ["Rolling Stone Mexico", "2007-04", "Unopened Spaces", B, { folder: "Rolling Stone Mexico April 2007", pages: ["page-1.jpg"] }],
  ["Musikexpress", "2007-05", "Playlist", B],
  ["Q", "2007-06", "", B],
  ["NME", "2007-06-16", "The Road to Wembley", B, { front: true, barcode: "9 770028 636239 24", folder: "NME 16 June 2007", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"] }],
  ["Rock Sound", "2007-07", "New Born Band", B, { front: false, id: "rock-sound-2007-06-21-new-born-band", folder: "Rock Sound July 2007", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg"] }],
  ["Q", "2007-08", "Ten Commandments", B, { members: MATT, folder: "Q August 2007", pages: ["page-1.jpg"] }],
  ["Total Guitar", "2007-08", "Matt Bellamy: New Guitar Genius", B, { members: MATT, barcode: "9 771355 504055 08", folder: "Total Guitar August 2007", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"] }],
  ["Jmag", "2007-10-31", "", B],
  ["Q", "2007-11", "Q Awards 2007", B, { folder: "Q November 2007", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"] }],
  ["Rip It Up", "2007-12-03", "Tales of the Tracks", B, { folder: "Rip It Up December 2007", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2008-01-05", "Matt Bellamy's all time plug-in heroes", B, { members: MATT, barcode: "9 770028 636239 01", folder: "NME 5 January 2008", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["NME", "2008-01-19", "Interview", B],
  ["Rock Sound", "2008-01-30", "New album revelations", B, { barcode: "9 771465 018077 02", folder: "Rock Sound January 2008", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg"] }],
  ["Jmag", "2008-03-03", "", B],
  ["Kerrang!", "2008-03-15", "Great Expectations", B, { issue: "1201", id: "kerrang-2008-03-12-great-expectations", barcode: "9 770262 662148 11", folder: "Kerrang 15 March 2008", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg"] }],
  ["NME", "2008-03-15", "We only want to put out singles and Best Of's from now on", B, { barcode: "9 770028 636253 11", folder: "NME 15 March 2008", cover: "cover.jpg" }],
  ["Kerrang!", "2008-03-29", "Dubai Desert Rock", B],
  ["State", "2008-04-03", "Muse: A Short History of Everything", B],
  ["Kerrang!", "2008-05-28", "Matt Bellamy interview", B, { members: MATT, folder: "Kerrang 28 May 2008", pages: ["page-1.jpg"] }],
  ["Q", "2008-06", "Q&A Muse", B, { folder: "Q June 2008", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2008-08-16", "Take a Bow", B, { front: true, members: MATT, barcode: "9 770028 636253 33", folder: "NME 16 August 2008", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"] }],

  ["Classic Rock Presents Prog", "2009-05", "Prog's avant-garde old & new", R, { folder: "Classic Rock Presents Prog May 2009", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"] }],
  ["Jmag", "2009-06-24", "Viva la Resistance!", R],
  ["Mojo", "2009-07", "Progressive stadium rock three dream up album five", R, { front: false, folder: "Mojo July 2009", cover: "cover.jpg" }],
  ["Q", "2009-07", "Hot New Albums 42: Muse", R, { folder: "Q July 2009", pages: ["page-1.jpg"] }],
  ["NME", "2009-07-25", "New album preview", R, { front: true, id: "nme-2009-07-22-new-album-preview", barcode: "9 770028 636260 30", folder: "NME 25 July 2009", cover: "cover.jpg", pageNumbers: "22", read: NME_SCANS + "2009/NME-2009-07-25.pdf#page=23", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"] }],
  ["Total Guitar", "2009-08", "Making Up 'The Resistance'", R, { folder: "Total Guitar August 2009", pages: ["page-1.jpg"] }],
  ["Q", "2009-10", "Matt Bellamy is out of control", R, { members: MATT, barcode: "9 770955 495190 10", folder: "Q October 2009", cover: "cover.jpg", issue: "279", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg", "page-9.jpg", "page-10.jpg", "page-11.jpg", "page-12.jpg", "page-13.jpg"] }],
  ["NME", "2009-09-19", "Men at work", R, { front: true, members: MAGAZINE_MEMBERS, id: "nme-2009-09-15-men-at-work", barcode: "9 770028 636260 38", folder: "NME 19 September 2009", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"], writer: "Jude Rogers", pageNumbers: "24", read: NME_SCANS + "2009/NME-2009-09-19.pdf#page=25" }],
  ["Rolling Stone", "2009-09-30", "Global Superstars Muse Explode in America", R],
  ["Rolling Stone Indonesia", "2009-09-30", "Konspirasi & Komedi", R, { barcode: "8 997006 790009", folder: "Rolling Stone Indonesia September 2009", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg"] }],
  ["FHM The Music Issue", "2009-10", "Muse: The Resistance", R],
  ["Bass Player", "2009-11", "Too Much Is Never Enough", R, { id: "bass-guitar-magazine-2009-11-too-much-is-never-enough", cover: "cover.jpg", writer: "Bryan Beller", members: CHRIS, pageNumbers: "24–35", barcode: "0 71486 01012 8 11", folder: "Bass Guitar Magazine November 2009", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg"] }],
  ["Modern Drummer", "2010-01", "Muse's Dominic Howard", R, { members: DOM, barcode: "0 71486 01203 0 01", folder: "Modern Drummer January 2010", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg", "page-9.jpg", "page-10.jpg"] }],
  ["NME", "2011-03-26", "We're pushing the boundaries of what's possible", R, { front: true, barcode: "9 770028 636277 12", folder: "NME 26 March 2011", cover: "cover.jpg", id: "nme-2011-03-22-were-pushing-the-boundaries-of-whats-possible", pages: ["page-1.jpg", "page-2.jpg"], writer: "Barry Nicolson", pageNumbers: "6", read: NME_SCANS + "2011/NME-2011-03-26.pdf#page=7" }],
  ["Q", "2011-11", "The Music That Changed My Life", R, { folder: "Q November 2011", cover: "cover.jpg" }],

  ["Q", "2012-10", "Q&A: Matt Bellamy on The 2nd Law", L, { members: MATT, folder: "Q October 2012", cover: "cover.jpg", issue: "315", pages: ["page-1.jpg", "page-2.jpg"], writer: "Andrew Perry" }],
  ["NME", "2012-10-20", "It began as a sketch on a napkin...", L, { front: true, members: MAGAZINE_MEMBERS, folder: "NME 20 October 2012", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg"] }],

  ["Q", "2015-07", "The Force Awakens", D, { issue: "348", folder: "Q July 2015", cover: "cover.jpg" }],
  ["Q", "2017-01", "Matt Bellamy: Muse's 2016", D, { members: MATT, pageNumbers: "58", barcode: "9 770955 495220 01", folder: "Q January 2017", cover: "cover.jpg", pages: ["page-1.jpg"] }],

  // added from the scans folder; the list is put in date order below
  ["Rock Sound (France)", "2000-01", "Le monde ne suffit pas", S, { members: MAGAZINE_MEMBERS, folder: "Rock Sound France January 2000", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"] }],
  ["Quip Magazine", "2000", "Live review: On Air East, Tokyo", S, { pageNumbers: "18", folder: "Quip Magazine 2000", pages: ["page-1.jpg"] }],
  ["Select", "2000-05", "In a chickenshit world, a band you can trust", S, { barcode: "9 770959 836104 05", folder: "Select May 2000", cover: "cover.jpg" }],
  ["NME", "2000-09-30", "I can't imagine what it's like to be that pleasant", S, { pageNumbers: "33", barcode: "9 770028 636116 39", folder: "NME 30 September 2000", pages: ["page-1.jpg"], cover: "cover.jpg" }],
  ["Guitarrista", "2001", "Descubre a un verdadero guitar hero del siglo XXI", O, { members: MATT, issue: "41", barcode: "8 480002 195560 00041", folder: "Guitarrista 41", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Guitar Part", "2001-06", "2001 odyssée rock", O, { issue: "87", barcode: "3 793056 029008", folder: "Guitar Part June 2001", cover: "cover.jpg" }],
  ["rockin'on", "2001-10", "", O, { members: MATT, folder: "Rockin On October 2001", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["NME", "2001-11-10", "Vengeance is ours!", O, { barcode: "9 770028 636130 45", folder: "NME 10 November 2001", cover: "cover.jpg" }],
  ["Drummer", "2001-12", "Interview: Dominic Howard", O, { members: DOM, issue: "5", barcode: "3 792998 036006", folder: "Drummer December 2001", cover: "cover.jpg" }],
  ["Guitar Book", "2002-04", "Origin of History", O, { issue: "1", barcode: "3 780290 906004", folder: "Guitar Book April 2002", cover: "cover.jpg" }],
  ["The Fly", "2002-06", "Flippin' hell, it's Muse", O, { folder: "The Fly June 2002", cover: "cover.jpg" }],
  ["Tutto", "2002-08", "Esclusivo: l'unica intervista in Italia", "Hullabaloo", { barcode: "9 771122 808003 20208", folder: "Tutto 2002", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"], cover: "cover.jpg", id: "tutto-2002-esclusivo-lunica-intervista-in-italia" }],
  ["Rock Sound (Spain)", "2002", "En progresión geométrica", "Hullabaloo", { issue: "54", barcode: "8 424094 000203 00054", folder: "Rock Sound Spain 54", cover: "cover.jpg" }],
  ["Musikexpress", "2003", "Das ganz große Drama", A, { pageNumbers: "101", folder: "Musikexpress 2003", pages: ["page-1.jpg"] }],
  ["Kerrang!", "2004-02-07", "Special Big Day Out report", A, { barcode: "9 770262 662124 06", folder: "Kerrang 7 February 2004", cover: "cover.jpg", issue: "991", id: "kerrang-2004-special-big-day-out-report" }],
  ["Rock Mag", "2004-09", "Rayonnement cantique", A, { issue: "45", barcode: "3 780535 003055", folder: "Rock Mag September 2004", cover: "cover.jpg" }],
  ["Rolling Stone (Australia)", "2010-01", "Muse kick off our festival special", R, { issue: "698", barcode: "9 313006 010005 01", folder: "Rolling Stone Australia January 2010", cover: "cover.jpg" }],
  ["Total Guitar", "2010-01", "Matt Bellamy: Guitarist of the decade", R, { members: MATT, barcode: "9 771355 504055 01", folder: "Total Guitar January 2010", cover: "cover.jpg" }],
  ["Kerrang!", "2010", "21st century icon: Matt Bellamy", R, { members: MATT, pageNumbers: "41", folder: "Kerrang Icons 2010", pages: ["page-1.jpg"] }],
  ["NME Icons", "2010-05", "100-page Muse special", R, { members: MAGAZINE_MEMBERS, barcode: "5 010791 129007 05", folder: "NME Icons May 2010", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Rhythm", "2010-06", "Dom Howard and the unstoppable rise of the UK's biggest rock band", R, { members: DOM, pageNumbers: "33", folder: "Rhythm June 2010", pages: ["page-1.jpg"], id: "rhythm-2010-06", cover: "cover.jpg" }],
  ["NME", "2012-07-28", "We're opening a door into the future!", L, { barcode: "9 770028 636277 30", folder: "NME 28 July 2012", cover: "cover.jpg", writer: "Mark Beaumont", pageNumbers: "24", read: NME_SCANS + "2012/NME-2012-07-28.pdf#page=24" }],
  ["Rolling Stone", "2012", "Muse's Apocalypse Rock", L, { members: MATT, writer: "David Fricke", folder: "Rolling Stone 2012", pages: ["page-1.jpg"] }],
  ["My Rock", "2012-09", "Jusqu'où ces Anglais iront-ils ?", L, { issue: "10", barcode: "3 781520 605957", folder: "My Rock September 2012", cover: "cover.jpg" }],
  ["Kerrang!", "2012-09-29", "The biggest rock band in Britain come up smiling!", L, { barcode: "9 770262 662155 39", folder: "Kerrang September 2012", cover: "cover.jpg", issue: "1434", id: "kerrang-2012-09-the-biggest-rock-band-in-britain-come-up-smiling" }],
  ["Electronic Musician", "2012-10", "The doomsday-meets-dubstep studio sessions", L, { barcode: "0 71486 01017 3 10", folder: "Electronic Musician October 2012", cover: "cover.jpg" }],
  ["Rockzone", "2012", "Por encima de la ley", L, { issue: "84", folder: "Rockzone 84", cover: "cover.jpg" }],
  ["Classic Rock", "2013-02", "Meet rock's new royalty", L, { barcode: "9 771464 783105 02", folder: "Classic Rock February 2013", cover: "cover.jpg", issue: "180", writer: "Chris Roberts", pages: ["page-1.jpg"] }],
  ["Rhythm & Drums", "2013-03", "Dominic Howard", L, { members: DOM, folder: "Rhythm and Drums March 2013", cover: "cover.jpg" }],
  ["NME", "2015-05-23", "This is the sound of us losing our minds", D, { barcode: "9 770028 636307 21", folder: "NME 23 May 2015", cover: "cover.jpg", writer: "Gavin Haynes", pageNumbers: "24", read: NME_SCANS + "2015/NME-2015-05-23.pdf#page=24" }],
  ["Total Guitar", "2015-07", "Matt Bellamy: Effects! Kaoss pads! Lasers!", D, { members: MATT, issue: "268", barcode: "9 771355 504062 07", folder: "Total Guitar July 2015", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"] }],
  ["At Guitar Center", "2015-08", "Muse discuss Drones", D, { folder: "At Guitar Center August 2015", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Australian Guitar", "2015", "7-strings, whammy mania & 16-year-old riffs", D, { members: MATT, folder: "Australian Guitar 2015", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg"] }],
  ["Indie Rocks!", "2015", "Trascender a la humanidad", D, { folder: "Indie Rocks 2015", cover: "cover.jpg" }],
  ["Rockzone", "2015", "Viaje al centro del universo", D, { issue: "115", folder: "Rockzone 115", cover: "cover.jpg" }],
  ["Q", "2016-04", "Prepare to strike! Inside the greatest show on Earth", D, { folder: "Q April 2016", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg", "page-9.jpg", "page-10.jpg"] }],
  ["Kerrang!", "2018-11-03", "Matt Bellamy's search for reality", "Simulation Theory", { members: MATT, issue: "1746", barcode: "9 770262 662186 44", folder: "Kerrang 3 November 2018", cover: "cover.jpg" }],
  ["The Big Issue", "2022-05-09", "Why we're backing Big Issue", "Will of the People", { issue: "1512", folder: "The Big Issue 9 May 2022", cover: "cover.jpg" }],
  ["Rolling Stone (France)", "2026-06", "Écrire des chansons plus brutes", "The Wow! Signal", { members: MATT, issue: "183", barcode: "3 781419 907902", folder: "Rolling Stone France June 2026", cover: "cover.jpg" }],
  ["NME", "2010-07-03", "Glastonbury 2010: Muse recruit U2", R, { barcode: "9 770028 636260 26", folder: "NME 3 July 2010", cover: "cover.jpg", read: NME_SCANS + "2010/NME-2010-07-03.pdf#page=34" }],
  ["Kerrang!", "2010-09-25", "All That Glitters...", R, { issue: "1331", barcode: "9 770262 662155 38", folder: "Kerrang 25 September 2010", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Magazine advert", "2001-06", "Origin of Symmetry and New Born", O, { advert: true, folder: "Advert Origin of Symmetry", pages: ["cover.jpg"] }],
  ["Magazine advert", "2006-06", "Supermassive Black Hole", B, { advert: true, folder: "Advert Supermassive Black Hole", pages: ["cover.jpg"] }],
  ["Magazine advert", "2013", "The 2nd Law Tour", L, { advert: true, folder: "Advert The 2nd Law Tour 2013", pages: ["cover.jpg"] }],
  ["Rock Sound", "1999", "Showbiz review", S, { folder: "Rock Sound Showbiz review 1999", pages: ["page-1.jpg"] }],
  ["NME", "2003-09-13", "Apocalypse wow!", A, { folder: "NME 13 September 2003", cover: "cover.jpg" }],
  ["X-Ray", "2003-10", "Matt Bellamy", A, { members: MATT, folder: "X-Ray October 2003", cover: "cover.jpg" }],
  ["NME", "2004-05-08", "On the road and on the edge in America", A, { folder: "NME 8 May 2004", cover: "cover.jpg" }],
  ["NME", "2004-09-08", "It's a new category of epicness", A, { members: MATT, folder: "NME September 2004", pages: ["page-1.jpg"] }],
  ["NME", "2004-12-18", "Matt's plan for world domination revealed inside!", A, { members: MATT, folder: "NME 18 December 2004", cover: "cover.jpg" }],
  ["NME", "2005-05-25", "New Muse songs leak", B, { folder: "NME May 2005", pages: ["page-1.jpg"] }],
  ["NME", "2006-05-10", "Rock's 50 Greatest Heroes", B, { front: false, folder: "NME May 2006", cover: "cover.jpg" }],
  ["Kerrang!", "2006-06-24", "Back to blow our minds!", B, { issue: "1113", folder: "Kerrang 24 June 2006", cover: "cover.jpg", writer: "Ben Myers", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg"] }],
  ["NME", "2006-09-02", "Supermassive! The gig of the millennium", B, { folder: "NME 2 September 2006", cover: "cover.jpg" }],
  ["NME", "2007-02-28", "Inside the band's camp for the gigs of the century", B, { folder: "NME February 2007", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2007-03-09", "Magic mushrooms and drowning fantasies", B, { members: MATT, folder: "NME March 2007", pages: ["page-1.jpg"] }],
  ["NME", "2007-05-23", "Muse to turn Wembley shows into festivals", B, { folder: "NME May 2007", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Kerrang!", "2007-06-16", "The unstoppable rise of Britain's biggest band!", B, { issue: "1163", barcode: "9 770262 662148 24", folder: "Kerrang 16 June 2007", cover: "cover.jpg" }],
  ["Kerrang!", "2007-11-17", "100 Greatest Gigs Ever!", B, { issue: "1185", barcode: "9 770262 662148 46", folder: "Kerrang 17 November 2007", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["NME", "2008-02-06", "Wembley mega-gigs set for dual live release", B, { folder: "NME February 2008", pages: ["page-1.jpg"] }],
  ["NME", "2009-07-07", "Muse new album: first listen", R, { folder: "NME July 2009", pages: ["page-1.jpg"] }],
  ["Q", "2010-07", "We'll be the first band in space!", R, { folder: "Q July 2010", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["NME", "2011-08-27", "We're bringing Origin of Symmetry to life", R, { barcode: "9 770028 636277 34", folder: "NME 27 August 2011", cover: "cover.jpg", writer: "Mark Beaumont", pageNumbers: "22", read: NME_SCANS + "2011/NME-2011-08-27.pdf#page=22" }],
  ["Guitarist", "2004-02", "Inside Matt Bellamy's 21st century guitar odyssey", A, { members: MATT, issue: "246", barcode: "9 770953 702085 02", folder: "Guitarist February 2004", cover: "cover.jpg" }],
  ["Q", "2004-06", "The men who healed Madrid", A, { issue: "215", pageNumbers: "54", front: false, barcode: "9 770955 495176 06", folder: "Q June 2004", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Q", "2013-01", "The Q Awards 2012", L, { front: false, folder: "Q January 2013", cover: "cover.jpg" }],
  ["Magazine advert", "2001-06", "Muse webcast on dotmusic", O, { advert: true, folder: "Advert dotmusic webcast", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2005-12", "Absolution Tour DVD", A, { advert: true, folder: "Advert Absolution Tour DVD", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2006-09", "Starlight", B, { advert: true, folder: "Advert Starlight", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2006-11", "Knights of Cydonia", B, { advert: true, folder: "Advert Knights of Cydonia", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2010-05", "NME Icons Muse special", R, { advert: true, folder: "Advert NME Icons", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2013-12", "Live at Rome Olympic Stadium", L, { advert: true, folder: "Advert Live at Rome Olympic Stadium", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2023", "Will of the People World Tour, UK", "Will of the People", { advert: true, folder: "Advert Will of the People World Tour 2023", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2001", "Kerrang! poster: Muse by the lake", O, { advert: true, about: true, folder: "Poster Kerrang by the lake", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2007", "Popcorn poster", B, { advert: true, about: true, folder: "Poster Popcorn", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2007", "Kerrang! calendar picture", B, { advert: true, about: true, folder: "Poster Kerrang calendar", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2010", "Kerrang! poster: T in the Park special", R, { advert: true, members: MATT, about: true, folder: "Poster Kerrang T in the Park", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2010", "Kerrang! poster: Matt on stage", R, { advert: true, members: MATT, about: true, folder: "Poster Kerrang Matt on stage", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2010", "Kerrang! poster: Muse in sunglasses", R, { advert: true, about: true, folder: "Poster Kerrang sunglasses", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2010", "Kerrang! poster: Matt in the red coat", R, { advert: true, about: true, folder: "Poster Kerrang red coat", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2013", "Super Bravo Girl! poster", L, { advert: true, about: true, folder: "Poster Super Bravo Girl", pages: ["page-1.jpg"] }],
  ["Glastonbury 2000 Live", "2000-06", "Official festival souvenir review", S, { front: false, folder: "Glastonbury 2000 Live", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Uncut", "2007-05", "An audience with... Matt Bellamy", B, { members: MATT, front: false, folder: "Uncut May 2007", cover: "cover.jpg" }],
  ["Kerrang!", "2009-09-12", "The Kerrang! verdict on The Resistance", R, { issue: "1278", pageNumbers: "52", front: false, folder: "Kerrang 12 September 2009", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["NME", "2010-09-18", "Muse and Biffy Clyro: inside their Wembley shows", R, { front: false, folder: "NME 18 September 2010", cover: "cover.jpg", writer: "Simon Neil", read: NME_SCANS + "2010/NME-2010-09-18.pdf#page=41" }],
  ["Q", "2011-08", "Your ultimate summer of music", R, { barcode: "9 770955 495206 08", folder: "Q August 2011", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg", "page-4.jpg", "page-5.jpg", "page-6.jpg", "page-7.jpg", "page-8.jpg"] }],
  ["Kerrang!", "2012-10-06", "The 2nd Law review", L, { issue: "1435", pageNumbers: "52", front: false, folder: "Kerrang 6 October 2012", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Q", "2001", "Famous Last Words: Matt Bellamy", O, { members: MATT, pageNumbers: "194", about: true, folder: "Q Famous Last Words", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2001-11", "Hyper Music / Feeling Good", O, { advert: true, folder: "Advert Hyper Music", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2007", "Wembley Stadium, 16 and 17 June 2007", B, { advert: true, folder: "Advert Wembley Stadium 2007", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2013", "Super Bravo Girl! poster: Matt on stage", L, { advert: true, members: MATT, about: true, folder: "Poster Super Bravo Girl Matt", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2013", "Kerrang! poster: Matt with the red guitar", L, { advert: true, members: MATT, about: true, folder: "Poster Kerrang red guitar", pages: ["page-1.jpg"] }],
  ["Magazine picture", "2001", "Muse in white suits and hats", O, { advert: true, about: true, folder: "Picture white suits", pages: ["page-1.jpg"] }],
  ["Magazine picture", "2004", "Rocking for Sudan", A, { advert: true, members: MATT, about: true, folder: "Picture Rocking for Sudan", pages: ["page-1.jpg"] }],
  ["Magazine picture", "2009", "Muse on the rooftop", R, { advert: true, about: true, folder: "Picture rooftop", pages: ["page-1.jpg"] }],
  ["Magazine picture", "2011", "Muse sharing a laugh", R, { advert: true, about: true, folder: "Picture sharing a laugh", pages: ["page-1.jpg"] }],
  ["Magazine picture", "2012", "Matt in the patterned suit", L, { advert: true, members: MATT, about: true, folder: "Picture patterned suit", pages: ["page-1.jpg"] }],
  ["CMJ New Music Monthly", "2004-06", "It's the end of the world as we know it", A, { issue: "124", pageNumbers: "36", front: false, read: "https://www.worldradiohistory.com/Archive-All-Music/CMJ/2004/CMJ-866-2004-06-New-Music.pdf#page=36", folder: "CMJ New Music Monthly June 2004", cover: "cover.jpg" }],
  ["NME", "2009-09-12", "Muse go home, and The Resistance review", R, { pageNumbers: "8, 53", front: false, read: NME_SCANS + "2009/NME-2009-09-12.pdf#page=9", folder: "NME 12 September 2009", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2011-09-03", "Imperfect symmetry: Muse at Leeds Festival", R, { pageNumbers: "16", front: false, read: NME_SCANS + "2011/NME-2011-09-03.pdf#page=16", folder: "NME 3 September 2011", cover: "cover.jpg" }],
  ["NME", "2012-09-29", "Muse enforce their second law", L, { writer: "Tom Howard", pageNumbers: "6", front: false, read: NME_SCANS + "2012/NME-2012-09-29.pdf#page=6", folder: "NME 29 September 2012", cover: "cover.jpg" }],
  ["NME", "2015-05-30", "Drones review", D, { pageNumbers: "42", front: false, read: NME_SCANS + "2015/NME-2015-05-30.pdf#page=42", folder: "NME 30 May 2015", cover: "cover.jpg" }],
  ["NME", "2015-06-27", "Muse live at Download Festival", D, { pageNumbers: "54", front: false, read: NME_SCANS + "2015/NME-2015-06-27.pdf#page=54", folder: "NME 27 June 2015", cover: "cover.jpg" }],
  ["Q", "2001-07", "Rock! Muse at the Colosseum", O, { issue: "178", front: false, folder: "Q July 2001", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Q", "2003-12", "The Q Awards 2003: Innovation in Sound", A, { issue: "209", pageNumbers: "62", front: false, folder: "Q December 2003", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Rock Mag", "2004", "Muse Story part 1/3: La voix du Devon", A, { about: true, folder: "Rock Mag Muse Story", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2001-11", "Japan tour: Tokyo, Nagoya and Osaka", O, { advert: true, folder: "Advert Japan tour 2001", pages: ["page-1.jpg"] }],
  ["Magazine advert", "2003", "Elites bass strings with Chris", A, { advert: true, members: CHRIS, about: true, folder: "Advert Elites bass strings", pages: ["page-1.jpg"] }],
  ["Magazine poster", "2010", "Все звёзды poster (Russia)", R, { advert: true, about: true, folder: "Poster Vse Zvezdy", pages: ["page-1.jpg"] }],
  ["Il Mucchio Selvaggio", "1999-11-30", "Muse: è nata una stella", S, { issue: "375", folder: "Il Mucchio Selvaggio 375", cover: "cover.jpg" }],
  ["Classic Rock", "2002-07", "Muse feature", "Hullabaloo", { issue: "42", pageNumbers: "92", front: false, folder: "Classic Rock July 2002", cover: "cover.jpg" }],
  ["NME", "2004-07-17", "Triumph over tragedy: Muse blast back!", A, { barcode: "9 770028 636161 29", folder: "NME 17 July 2004", cover: "cover.jpg" }],
  ["NME", "2006-05-20", "Muse live comeback: the fans' verdict", B, { front: false, folder: "NME 20 May 2006", cover: "cover.jpg" }],
  ["NME", "2006-07-08", "New Muse album: It's a big explosion of noise", B, { pageNumbers: "6", front: false, folder: "NME 8 July 2006", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Zero Magazine", "2006-09", "Art equals reality", B, { writer: "Jason Pope", pageNumbers: "22", front: false, folder: "Zero Magazine September 2006", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Guitar Techniques", "2007-07", "Muse: learn to play Stockholm Syndrome", A, { members: MATT, barcode: "0 74470 87633 5 07", folder: "Guitar Techniques July 2007", cover: "cover.jpg" }],
  ["NME", "2008-02-16", "I was sick before going onstage at Wembley", B, { front: false, folder: "NME 16 February 2008", cover: "cover.jpg" }],
  ["NME", "2009-02-21", "Muse poster", B, { front: false, folder: "NME 21 February 2009", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Spin", "2009-09", "Under the radar. Over the top.", R, { writer: "David Marchese", folder: "Spin September 2009", cover: "cover.jpg" }],
  ["NME", "2009-11-14", "Muse UK tour photo special", R, { front: false, folder: "NME 14 November 2009", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Guitar Player", "2010-07", "Muse's sonic alchemist: Matt Bellamy on shaping the future of guitar tone", R, { members: MATT, writer: "Michael Molenda", barcode: "7 25274 01010 3 07", folder: "Guitar Player July 2010", cover: "cover.jpg", pages: ["page-1.jpg"] }],
  ["Guitar World", "2010-08", "Knights of Cydonia: guitar and bass parts", B, { front: false, folder: "Guitar World August 2010", cover: "cover.jpg" }],
  ["DRUM!", "2013-03", "Dominic Howard bridges the acoustic-electric divide", L, { members: DOM, issue: "201", barcode: "6 02648 57410 5 03", folder: "DRUM March 2013", cover: "cover.jpg" }],
  ["Classic Rock", "2015-07", "Muse feature", D, { issue: "211", front: false, folder: "Classic Rock July 2015", cover: "cover.jpg" }],
  ["Q", "2018-11", "We are living in a simulation!", "Simulation Theory", { front: false, folder: "Q November 2018", cover: "cover.jpg" }],
  ["Total Guitar", "2022-09", "It's a new dimension for this band", "Will of the People", { members: MATT, issue: "362", barcode: "0 70989 87638 5 09", folder: "Total Guitar September 2022", cover: "cover.jpg" }],
  ["NME", "2007-06-23", "Muse at Wembley: live review and free posters", B, { pageNumbers: "8", front: false, folder: "NME 23 June 2007", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg", "page-3.jpg"] }],
  ["NME", "2008-02-02", "Muse feature", B, { front: false, folder: "NME 2 February 2008", cover: "cover.jpg" }],
  ["NME", "2008-11-01", "How to destroy 140 guitars on one tour", B, { front: false, folder: "NME 1 November 2008", cover: "cover.jpg" }],
  ["NME", "2009-01-03", "Photo yearbook 2008", B, { front: false, folder: "NME 3 January 2009", cover: "cover.jpg" }],
  ["NME", "2009-09-26", "Autumn tour special", R, { front: false, folder: "NME 26 September 2009", cover: "cover.jpg" }],
  ["Q", "2009-12", "The Q Awards 2009: Best Act in the World Today", R, { issue: "281", front: false, folder: "Q December 2009", cover: "cover.jpg" }],
  ["Q", "2014-01", "Muse's voyage extraordinaire", L, { issue: "330", pageNumbers: "28", front: false, folder: "Q January 2014", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["Q", "2015-05", "Muse come back harder!", D, { issue: "346", front: false, folder: "Q May 2015", cover: "cover.jpg" }],
  ["NME", "2006-07-01", "To infinity and beyond! Black Holes and Revelations review", B, { front: false, folder: "NME 1 July 2006", cover: "cover.jpg", pages: ["page-1.jpg", "page-2.jpg"] }],
  ["NME", "2007-06-09", "Muse feature", B, { front: false, folder: "NME 9 June 2007", cover: "cover.jpg" }],
  ["Modern Drummer", "2008-01", "10 hot licks from Muse's Dominic Howard", B, { members: DOM, pageNumbers: "114", writer: "Ed Breckenfeld", front: false, folder: "Modern Drummer January 2008", cover: "cover.jpg" }],
  ["Kerrang!", "2012-10-13", "Muse feature", L, { issue: "1436", front: false, folder: "Kerrang 13 October 2012", cover: "cover.jpg" }]
].map(([magazine, date, title, album, extra = {}]) => {
  const picture = file => MAGAZINE_FOLDER + extra.folder + "/" + file;
  const cover = extra.cover ? picture(extra.cover) : "";
  return {
    // the address of the magazine's page, like record-collector-1999-12-showbiz-personalities
    id: extra.id || [magazine, date, title].join(" ").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    magazine, date, title, album,
    members: extra.members || [],
    writer: extra.writer || "", issue: extra.issue || "", barcode: extra.barcode || "", pageNumbers: extra.pageNumbers || "", front: extra.front ?? Boolean(extra.cover), advert: Boolean(extra.advert), about: Boolean(extra.about), read: extra.read || "",
    cover,
    images: [...(cover ? [cover] : []), ...(extra.pages || []).map(picture)]
  };
});
arrangeMagazines();

/* works out the year and the date to show, and puts the list in date order */
function arrangeMagazines() {
  for (const item of MAGAZINES) {
    item.year = item.date.slice(0, 4);
    item.when = (item.about ? "Around " : "") + magazineDate(item.date);
  }
  MAGAZINES.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}

/* the parts of a magazine an admin can change on its page */
const magazineDetails = item => ({ magazine: item.magazine, date: item.date, about: item.about, issue: item.issue, barcode: item.barcode, title: item.title, album: item.album, members: item.members, facts: magazineFacts(item) });

/* puts an admin's changes over what is written in this file; item.original keeps what the file says.
   Magazines that were added on the site join the list here. */
function applyMagazineEdits(edits) {
  for (const [id, edit] of Object.entries(edits)) {
    if (edit.added && !MAGAZINES.some(item => item.id === id)) {
      MAGAZINES.push({ id, magazine: "", date: "", title: "", album: "", members: [], writer: "", issue: "", barcode: "", pageNumbers: "", front: false, advert: false, about: false, read: "", cover: "", images: [] });
    }
  }
  for (const item of MAGAZINES) {
    if (item.original) Object.assign(item, item.original, { facts: undefined });
    item.original ||= { magazine: item.magazine, date: item.date, about: item.about, issue: item.issue, barcode: item.barcode, title: item.title, album: item.album, members: item.members, cover: item.cover, images: item.images };
    const edit = edits[item.id];
    if (!edit) continue;
    Object.assign(item, edit);
    if (edit.images) item.cover = edit.images[0] || "";
  }
  arrangeMagazines();
}

/* for pages that list magazines; resolves to true when something was changed */
async function loadMagazineEdits() {
  try {
    const response = await fetch("/api/magazine-details");
    const { edits } = await response.json();
    if (!Object.keys(edits).length) return false;
    applyMagazineEdits(edits);
    return true;
  } catch (error) {
    console.error("Magazine details error:", error);
    return false;
  }
}

/* "1999-12" -> "December 1999" */
function magazineDate(date) {
  const [year, month, day] = date.split("-");
  if (!month) return year;
  const name = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month - 1];
  return [day ? Number(day) : "", name, year].filter(Boolean).join(" ");
}

/* "Issue 244 · December 1999", or "December 1999 issue" when the number isn't known */
function magazineIssue(item) {
  if (item.issue) return `Issue ${item.issue} · ${item.when}`;
  return item.advert || item.about ? item.when : `${item.when} issue`;
}

/* the small line: "Written by Mark Beaumont · Page 24 · Muse on the front cover", unless an admin wrote their own */
function magazineFacts(item) {
  return item.facts ?? [
    item.writer && `Written by ${item.writer}`,
    item.pageNumbers && `Page${/\D/.test(item.pageNumbers) ? "s" : ""} ${item.pageNumbers}`,
    item.front && "Muse on the front cover"
  ].filter(Boolean).join(" · ");
}

/* a picture is a file in the project, or a link to another website, which is already written the way a browser wants it */
const isLinkedPicture = path => /^https?:/i.test(path);
const pictureAddress = path => isLinkedPicture(path) ? path : encodeURI(path);
let showLinkedLabels = false; // turned on for the admin on magazines.html

/* the name a page's text is saved under: the file name for pictures in this file, or a code made from the address for ones added on the site */
function pageKey(item, path) {
  if (!item.added && (item.original?.images || item.images).includes(path)) return path.split("/").pop();
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (const letter of path) {
    a = Math.imul(a ^ letter.codePointAt(0), 16777619);
    b = Math.imul(b ^ letter.codePointAt(0), 2654435761) ^ (b >>> 13);
  }
  return `p-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}.jpg`;
}

function magazineCard(item) {
  const image = item.images[0];
  return `
    <a class="card" href="magazine.html?id=${encodeURIComponent(item.id)}">
      <span class="cover${image ? "" : " blank"}">${image
        ? `<img src="${escapeHTML(pictureAddress(image))}" alt="" loading="lazy">`
        : `<b>${escapeHTML(item.magazine)}</b><small>Scan needed</small>`}</span>
      ${showLinkedLabels && item.images.some(isLinkedPicture) ? '<span class="merch-linked">Linked</span>' : ""}
      <span class="tag">${escapeHTML(item.when)}</span>
      <h3>${escapeHTML(item.magazine)}</h3>
      ${item.title ? `<p>${escapeHTML(item.title)}</p>` : ""}
    </a>`;
}
