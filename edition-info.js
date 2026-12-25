/* Sorts what is saved about an edition (name, description, subcategory) into four clear parts:
   Format (what it is), Type (album, EP, single), Edition (limited, numbered...) and Details (size, color, packaging).
   Discogs format lines such as "Vinyl, LP, Album, Limited Edition, Numbered, Clear" can be saved as they are.
   Used by album.html and edition.html. */
(function (root) {
  "use strict";

  // phrases that mark a special version, and how they are shown
  const EDITION = [
    [/\bfilm super deluxe( edition)?\b/i, "Film Super Deluxe"],
    [/\bfilm deluxe( edition)?\b/i, "Film Deluxe"],
    [/\bsuper deluxe( edition)?\b/i, "Super Deluxe"],
    [/\bXX anniversary remixx\b/i, "XX Anniversary RemiXX"],
    [/\bXX anniversary( edition)?\b/i, "XX Anniversary"],
    [/\banniversary( edition)?\b/i, "Anniversary"],
    [/\bdeluxe( edition)?\b/i, "Deluxe"],
    [/\blimited( edition)?\b/i, "Limited"],
    [/\bnumbered\b/i, "Numbered"],
    [/\bcollector'?s'?( edition)?\b/i, "Collector's"],
    [/\bspecial edition\b/i, "Special"],
    [/\bspace edition\b/i, "Space Edition"],
    [/\bzine version\b/i, "Zine Version"],
    [/\brecord store day( edition)?\b/i, "Record Store Day"],
    [/\bpromo(tional)?\b/i, "Promo"],
    [/\bsampler\b/i, "Sampler"],
    [/\breissue\b/i, "Reissue"],
    [/\brepress\b/i, "Repress"],
    [/\bremastered\b/i, "Remastered"],
    [/\bunofficial( release)?\b/i, "Unofficial"],
    [/\bmisprint\b/i, "Misprint"],
    [/\bCD ?([123])\b(?! *\+)/, "CD$1"]
  ];

  const TYPES = [
    [/\bmaxi-single\b/i, "Maxi-Single"],
    [/\bmini-album\b/i, "Mini-Album"],
    [/\bEP\b/, "EP"],
    [/\bsingle\b(?! *-?sided)/i, "Single"],
    [/\balbum\b/i, "Album"]
  ];

  // says nothing new: the medium itself, or a placeholder
  const SKIP = /^(cd|lp|vinyl|vinyl lp|cassette|vhs|dvd|blu-ray|stereo|unknown|edition|standard|standard (edition|cd|vinyl)|(uk|us) (cd )?edition|uk|us|mini)$/i;
  const PACKAGING = /\b(case|digipak|digisleeve|slipcase|sleeve|wallet|gatefold|box ?set)\b/i;

  // names and colors with a comma of their own
  const PHRASES = ["Red, Black & White Swirl"];

  // box sets with several discs, where the saved format is too short
  const FORMATS = {
    "simulation-theory-vinyl-super-deluxe": "2 x Vinyl, 2 x CD",
    "will-of-the-people-cd-3": "CD, DVD"
  };

  // box sets where each disc has its own color
  const DETAILS = {
    "simulation-theory-film-deluxe-edition": ["Pink + Blue Marbled LP", "Pink Cassette", "Box Set"],
    "simulation-theory-film-super-deluxe-edition": ["Clear/Pink Nucleus LP", "Pink Cassette", "Gatefold", "Box Set"]
  };

  const words = text => String(text).toLowerCase().match(/[a-z0-9"]+/g) || [];
  const clean = text => text.replace(/\s+/g, " ").replace(/^[\s,–—\-+/]+|[\s,–—\-+/]+$/g, "").trim();
  const plain = text => words(text).join(" ");

  function split(text) {
    // Blu-spec CD2 is a kind of disc, not the second CD of a set
    let value = String(text || "").replace(/\bblue?-spec CD ?2\b/gi, "Blu-spec CD²");
    PHRASES.forEach((phrase, i) => { value = value.split(phrase).join(`@@${i}@@`); });

    return value
      .split(/[,\n]/)
      .map(part => clean(part.replace("CD²", "CD_2").replace(/@@(\d)@@/g, (_, i) => PHRASES[i])))
      .filter(Boolean);
  }

  // "Red [Translucent Neon Red]" is just "Translucent Neon Red"; "Yellow [Neon]" is "Neon Yellow"
  function unbracket(text) {
    const match = text.match(/^(.*?)\s*\[(.+)\]$/);
    if (!match) return text;
    return words(match[1]).every(word => words(match[2]).includes(word)) ? match[2] : `${match[2]} ${match[1]}`;
  }

  function getMedium(edition) {
    const all = `${edition.format || ""}, ${edition.edition_description || ""}, ${edition.subcategory || ""}`;
    let medium = clean(String(edition.format || ""));
    const sizes = [];

    if (/\b(7|10|12)"/.test(all)) sizes.push(all.match(/\b(7|10|12)"/)[0]);
    else if (/vinyl/i.test(medium) && /LP\b/.test(all)) sizes.push("LP");

    medium = medium
      .replace(/\b(7|10|12)" ?/g, "")
      .replace(/\bbox ?set\b/i, "")
      .replace(/(\d)\s*LP\b( vinyl)?/gi, "$1 x Vinyl")
      .replace(/(\d)\s*CD\b/gi, "$1 x CD")
      .replace(/vinyl LP\b/gi, "Vinyl")
      .replace(/\s*\+\s*/g, ", ");

    const count = !/\d x/.test(medium) && all.match(/\b(\d) ?x ?(CDr?|Vinyl)\b/i);
    if (count && medium.toLowerCase().startsWith(count[2].toLowerCase().replace(/r$/, ""))) {
      medium = `${count[1]} x ${count[2]}`;
    }

    return { medium: clean(FORMATS[edition.id] || medium), sizes };
  }

  const list = text => String(text || "").split(",").map(clean).filter(Boolean);

  // Editions changed with the edit button are saved as "Type | Edition | Title" in subcategory,
  // with the details in edition_description. Those are shown exactly as typed.
  function exactParts(edition) {
    const parts = String(edition.subcategory || "").split("|").map(clean);
    return parts.length === 3 ? parts : null;
  }

  function describe(edition, release) {
    const exact = exactParts(edition);

    if (exact) {
      const [type, editions, title] = exact;
      return {
        title: title || release?.title || edition.album_title || edition.edition_name || "Edition",
        format: clean(String(edition.format || "")),
        type,
        edition: list(editions),
        details: split(edition.edition_description).map(item => item.replace("CD_2", "CD2")),
        region: /^unknown$/i.test(edition.region || "") ? "" : edition.region || "",
        isPromo: /\bpromo/i.test(editions),
        isNumbered: /\bnumbered\b/i.test(editions)
      };
    }

    const releaseTitle = release?.title || edition.album_title || "";
    const releaseType = `${release?.subcategory || edition.release_type || ""} ${release?.category || edition.release_category || ""}`;
    const name = clean(String(edition.edition_name || ""));

    // the title is only the name of the release: "Uno — Clear" becomes "Uno"
    const [before, ...after] = name.split(/\s+[—–]\s+/);
    const base = clean(before.replace(/\s+vinyl$/i, ""));
    const isReleaseName = releaseTitle && plain(base).startsWith(plain(releaseTitle));
    const isSameName = plain(base) === plain(releaseTitle);

    const title = isReleaseName && !isSameName ? base : releaseTitle || name || edition.format || "Edition";

    const { medium, sizes } = getMedium(edition);
    const editions = [];
    const types = [];
    const details = [];
    const add = (list, value) => {
      if (value && !list.some(item => item.toLowerCase() === value.toLowerCase())) list.push(value);
    };

    function sort(part, fromName) {
      let rest = part;

      if (/^\d ?x ?(cdr?|vinyl)( lp)?$/i.test(rest)) return;

      EDITION.forEach(([pattern, label]) => {
        const match = rest.match(pattern);
        if (!match) return;
        add(editions, label.replace("$1", match[1] || ""));
        rest = clean(rest.replace(pattern, " "));
      });

      TYPES.forEach(([pattern, label]) => {
        if (!pattern.test(rest)) return;
        add(types, label);
        rest = clean(rest.replace(pattern, " "));
      });

      rest = clean(rest.replace(/\b(7|10|12)"( edition)?/g, " "));
      rest = clean(unbracket(rest)).replace(/\bbox ?set\b/i, "Box Set");
      if (fromName) rest = clean(rest.replace(/\s*vinyl$/i, ""));
      if (!rest || SKIP.test(rest)) return;

      if (fromName) {
        // only keep what the description does not already say
        const known = words([...details, ...editions].join(" "));
        if (words(rest).every(word => known.includes(word))) return;
        if (PACKAGING.test(rest) && details.some(item => PACKAGING.test(item))) return;
      }

      add(details, rest);
    }

    split(edition.edition_description).forEach(part => sort(part));
    split(edition.subcategory).forEach(part => sort(part));
    if (/box ?set/i.test(edition.format || "")) add(details, "Box Set");

    if (isReleaseName) after.forEach(part => sort(unbracket(part), true));
    else if (after.length) {
      // "Blue — Chris" becomes "Blue (Chris)"
      const color = details.findIndex(item => item.toLowerCase() === before.toLowerCase());
      if (color >= 0) details.splice(color, 1);
      add(details, `${before} (${after.join(", ")})`);
    } else split(name).forEach(part => sort(part, true));

    // a bigger edition name already covers the smaller one
    const isCovered = (label, by) => editions.includes(by) && label !== by;
    const kept = editions.filter(label =>
      !(label === "Deluxe" && ["Super Deluxe", "Film Deluxe", "Film Super Deluxe"].some(by => isCovered(label, by))) &&
      !(label === "Anniversary" && editions.some(item => /^XX Anniversary/.test(item)))
    );
    const order = EDITION.map(item => item[1]);
    const rank = label => /^CD[123]$/.test(label) ? 99 : order.indexOf(label);
    kept.sort((a, b) => rank(a) - rank(b));

    let type = types.find(item => item === "Maxi-Single");
    if (!type) {
      if (/\bEP\b/.test(releaseType) && !/singles and eps/i.test(release?.subcategory || edition.release_type || "")) type = "EP";
      if (/studio|album/i.test(releaseType)) type = "Album";
      if (/\bsingle\b/i.test(release?.subcategory || edition.release_type || "")) type = "Single";
      if (/^EP$/i.test(release?.subcategory || edition.release_type || "")) type = "EP";
      type = type || types[0] || "";
    }
    if (/\bEP$/.test(title) && type !== "Album") type = "EP";

    const packaging = details.filter(item => PACKAGING.test(item));
    const looks = details.filter(item => !PACKAGING.test(item));

    return {
      title,
      format: medium,
      type,
      edition: kept,
      details: DETAILS[edition.id] || [...sizes, ...looks, ...packaging].map(item => item.replace("CD_2", "CD2")),
      region: /^unknown$/i.test(edition.region || "") ? "" : edition.region || "",
      isPromo: kept.includes("Promo"),
      isNumbered: kept.includes("Numbered")
    };
  }

  // Song titles that have a comma or "and" in them, so the track list isn't split in the wrong place.
  const TRICKY_SONGS = ["Please, Please, Please, Let Me Get What I Want", "Butterflies and Hurricanes", "Butterflies & Hurricanes"];

  const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
  const RELEASED = new RegExp(`(^|\\s)Released (?:in |on )?(${MONTH} \\d{1,2}, \\d{4}|${MONTH} \\d{4}|\\d{4})(?: for Record Store Day)?\\.(?=\\s|$)`);
  const RELEASED_LATER = new RegExp(`, released (${MONTH} \\d{1,2}, \\d{4})\\.(?=\\s|$)`);
  const DATE = new RegExp(`^(?:${MONTH} \\d{1,2}, \\d{4}|${MONTH} \\d{4}|\\d{4})$`);

  // Takes "Released June 14, 1999." out of the text, so the page can show it in its own box.
  function splitReleased(text) {
    const match = text.match(RELEASED);
    if (match) {
      const rest = `${text.slice(0, match.index).trim()} ${text.slice(match.index + match[0].length).trim()}`.trim();
      return { released: match[2], info: rest };
    }

    const later = text.match(RELEASED_LATER);
    return later ? { released: later[1], info: text.replace(RELEASED_LATER, ".") } : { released: "", info: text };
  }

  const isDate = text => DATE.test(text);

  // The opposite of splitReleased, for saving.
  function joinReleased(released, info) {
    if (!released) return info;
    return `Released ${/,/.test(released) ? "" : "in "}${released}. ${info}`.trim();
  }

  // Splits the saved notes into the songs ("Tracks: A, B and C.") and everything else.
  function splitNotes(notes) {
    const text = String(notes || "").trim();
    // "Tracks: ..." first, then sentences such as "Both discs have the same four tracks: ..."
    const match = text.match(/(^|\s)(Tracks):\s+(.+?)\.(?=\s|$)/)
      || text.match(/(^|\s)([^.:\n]*\bsame\b[^.:\n]*\btracks\b[^.:\n]*):\s+(.+?)\.(?=\s|$)/i);
    if (!match) return { info: text, tracks: [] };

    let [, , lead, list] = match;
    const after = [];

    // ", plus the video" and ", recorded at ..." are about the edition, not songs
    const extra = list.match(/,\s+(plus|recorded)\s+(.+)$/i);
    if (extra) list = list.slice(0, extra.index);

    TRICKY_SONGS.forEach((song, index) => { list = list.split(song).join(`\u0001${index}\u0001`); });
    const parts = list.split(/,\s+/);
    const last = parts.pop();
    const cut = last.lastIndexOf(" and ");
    parts.push(...(cut > 0 ? [last.slice(0, cut), last.slice(cut + 5)] : [last]));

    const tracks = parts
      .map(part => part.replace(/\u0001(\d+)\u0001/g, (_, index) => TRICKY_SONGS[index]).trim())
      .filter(Boolean)
      .map(part => part.charAt(0).toUpperCase() + part.slice(1));

    if (extra) {
      after.push(/plus/i.test(extra[1]) ? `Also has ${extra[2]}.` : `${tracks[tracks.length - 1]} was recorded ${extra[2]}.`);
    }

    const before = text.slice(0, match.index).trim();
    const rest = text.slice(match.index + match[0].length).trim();
    if (!/^tracks$/i.test(lead.trim())) after.unshift(`${lead.trim()}.`);

    return { info: [before, ...after, rest].filter(Boolean).join(" "), tracks };
  }

  root.EditionInfo = { describe, splitNotes, splitReleased, joinReleased, isDate };
})(typeof window === "undefined" ? globalThis : window);
