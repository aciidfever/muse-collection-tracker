// Fills in the barcodes of the magazines in Merchandise, read from their covers, once. A barcode that was already typed in stays.
const BATCH = "magazine-barcodes-2026-12-27";

const BARCODES = {
  "magazine-2000-02-23-melody-maker": "9 770025 901101 08",
  "magazine-2000-05-select": "9 770959 836104 05",
  "magazine-2000-09-30-nme": "9 770028 636116 39",
  "magazine-2001-00-guitarrista": "8 480002 195560 00041",
  "magazine-2001-03-03-kerrang": "9 770262 662100 09",
  "magazine-2001-06-guitar-part": "3 793056 029008",
  "magazine-2001-11-10-nme": "9 770028 636130 45",
  "magazine-2001-12-drummer": "3 792998 036006",
  "magazine-2002-00-rock-sound-spain": "8 424094 000203 00054",
  "magazine-2002-04-guitar-book": "3 780290 906004",
  "magazine-2002-06-22-kerrang": "9 770262 662117 25",
  "magazine-2002-08-tutto": "9 771122 808003 20208",
  "magazine-2003-07-05-kerrang": "9 770262 662124 27",
  "magazine-2003-10-rock-sound": "9 771465 018046 10",
  "magazine-2003-12-total-guitar": "9 771355 504055 13",
  "magazine-2003-12-13-kerrang": "9 770262 662124 50",
  "magazine-2004-02-guitarist": "9 770953 702085 02",
  "magazine-2004-02-07-kerrang": "9 770262 662124 06",
  "magazine-2004-06-q": "9 770955 495176 06",
  "magazine-2004-07-17-nme": "9 770028 636161 29",
  "magazine-2004-09-rock-mag": "3 780535 003055",
  "magazine-2004-10-09-kerrang": "9 770262 662124 41",
  "magazine-2004-12-q": "9 770955 495176 12",
  "magazine-2005-00-bass-guitar-magazine": "0 56698 99746 7 18",
  "magazine-2006-08-26-kerrang": "9 770262 662131 34",
  "magazine-2006-11-25-nme": "9 770028 636208 47",
  "magazine-2007-06-16-nme": "9 770028 636239 24",
  "magazine-2007-06-16-kerrang": "9 770262 662148 24",
  "magazine-2007-07-guitar-techniques": "0 74470 87633 5 07",
  "magazine-2007-08-total-guitar": "9 771355 504055 08",
  "magazine-2007-11-17-kerrang": "9 770262 662148 46",
  "magazine-2008-01-05-nme": "9 770028 636239 01",
  "magazine-2008-01-30-rock-sound": "9 771465 018077 02",
  "magazine-2008-03-15-kerrang": "9 770262 662148 11",
  "magazine-2008-03-15-nme": "9 770028 636253 11",
  "magazine-2008-08-16-nme": "9 770028 636253 33",
  "magazine-2009-07-25-nme": "9 770028 636260 30",
  "magazine-2009-09-19-nme": "9 770028 636260 38",
  "magazine-2009-09-30-rolling-stone-indonesia": "8 997006 790009",
  "magazine-2009-10-q": "9 770955 495190 10",
  "magazine-2009-11-bass-player": "0 71486 01012 8 11",
  "magazine-2010-01-modern-drummer": "0 71486 01203 0 01",
  "magazine-2010-01-rolling-stone-australia": "9 313006 010005 01",
  "magazine-2010-01-total-guitar": "9 771355 504055 01",
  "magazine-2010-05-nme-icons": "5 010791 129007 05",
  "magazine-2010-07-guitar-player": "7 25274 01010 3 07",
  "magazine-2010-07-03-nme": "9 770028 636260 26",
  "magazine-2010-09-25-kerrang": "9 770262 662155 38",
  "magazine-2011-03-26-nme": "9 770028 636277 12",
  "magazine-2011-08-q": "9 770955 495206 08",
  "magazine-2011-08-27-nme": "9 770028 636277 34",
  "magazine-2012-07-28-nme": "9 770028 636277 30",
  "magazine-2012-09-my-rock": "3 781520 605957",
  "magazine-2012-09-29-kerrang": "9 770262 662155 39",
  "magazine-2012-10-electronic-musician": "0 71486 01017 3 10",
  "magazine-2013-02-classic-rock": "9 771464 783105 02",
  "magazine-2013-03-drum": "6 02648 57410 5 03",
  "magazine-2015-05-23-nme": "9 770028 636307 21",
  "magazine-2015-07-total-guitar": "9 771355 504062 07",
  "magazine-2017-01-q": "9 770955 495220 01",
  "magazine-2018-11-03-kerrang": "9 770262 662186 44",
  "magazine-2022-09-total-guitar": "0 70989 87638 5 09",
  "magazine-2026-06-rolling-stone-france": "3 781419 907902"
};

let done = false;

export async function addMagazineBarcodes(env) {
  if (done) return;
  try {
    if (!await env.DB.prepare("SELECT name FROM merchandise_batches WHERE name = ?").bind(BATCH).first()) {
      const list = JSON.stringify(BARCODES);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO merchandise_batches (name) VALUES (?)").bind(BATCH),
        env.DB.prepare(`
          UPDATE merchandise SET barcode = (SELECT value FROM json_each(?1) WHERE key = merchandise.id)
          WHERE COALESCE(barcode, '') = '' AND id IN (SELECT key FROM json_each(?1))
        `).bind(list)
      ]);
    }
    done = true;
  } catch (error) {
    // the merchandise still loads
    console.error("Could not add the magazine barcodes:", error);
  }
}
