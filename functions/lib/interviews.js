// Shared by api/interviews.js and api/interview-comments.js.
// The album, member and tag names must match the lists in /interviews.js.
const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";

// The last two are tags for the kind of video. They are saved and filtered the same way as the members.
export const MEMBERS = ["Matt Bellamy", "Dom Howard", "Chris Wolstenholme", "BTS", "Making of"];
export const ALBUMS = [
  "Showbiz", "Origin of Symmetry", "Hullabaloo", "Absolution", "Black Holes and Revelations", "HAARP",
  "The Resistance", "The 2nd Law", "Drones", "Simulation Theory", "Will of the People", "The Wow! Signal"
];

export const isAdmin = userId => Boolean(userId) && userId === ADMIN_USER_ID;

export async function ensureInterviewTables(env) {
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS interviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      source TEXT,
      description TEXT,
      year INTEGER NOT NULL,
      album TEXT,
      members TEXT NOT NULL,
      video_type TEXT NOT NULL,
      video_ref TEXT NOT NULL,
      video_url TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS interview_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      interview_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_interview_comments ON interview_comments (interview_id)")
  ]);
}

// Turns a pasted link into { type, ref, url }, or null when it can't be played on the site.
export function readVideo(value) {
  let url;
  try { url = new URL(String(value || "").trim()); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = host === "youtu.be" ? parts[0]
      : parts[0] === "watch" ? url.searchParams.get("v")
      : ["embed", "shorts", "live", "v"].includes(parts[0]) ? parts[1] : null;
    return /^[\w-]{11}$/.test(id || "") ? { type: "youtube", ref: id, url: `https://www.youtube.com/watch?v=${id}` } : null;
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const at = parts.findIndex(part => /^\d+$/.test(part));
    if (at < 0) return null;
    // unlisted Vimeo videos carry a private code after the number
    const code = url.searchParams.get("h") || parts[at + 1] || "";
    const ref = /^[0-9a-f]+$/i.test(code) ? `${parts[at]}/${code}` : parts[at];
    return { type: "vimeo", ref, url: `https://vimeo.com/${ref}` };
  }

  if (host === "dai.ly" || host === "dailymotion.com" || host === "geo.dailymotion.com") {
    const at = parts.indexOf("video");
    const id = (host === "dai.ly" ? parts[0] : at >= 0 ? parts[at + 1] : url.searchParams.get("video") || "")?.split("_")[0];
    return /^[a-z0-9]{5,12}$/i.test(id || "") ? { type: "dailymotion", ref: id, url: `https://www.dailymotion.com/video/${id}` } : null;
  }

  if (url.protocol === "https:" && /\.(mp4|webm)$/i.test(url.pathname)) return { type: "file", ref: url.href, url: url.href };
  return null;
}
