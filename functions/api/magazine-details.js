// Changes an admin makes to a magazine's title, date, issue, text and credits on magazine.html.
// The originals stay in /magazines.js; only the parts that were changed are kept here.
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/interviews.js";

const bad = (error, status = 400) => Response.json({ error }, { status });
const signedIn = async request => { try { return await getUserId(request); } catch { return null; } };
const magazineId = value => typeof value === "string" && value.length <= 200 && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(value) ? value : null;

// "2009", "2009-09" or "2009-09-19"
function realDate(value) {
  const [, year, month, day] = /^(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$/.exec(value) || [];
  if (!year || year < 1990 || year > 2100) return false;
  if (!month) return true;
  if (month < 1 || month > 12) return false;
  return !day || (day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate());
}

const LIMITS = { magazine: 120, issue: 30, title: 300, facts: 300 };

// who to thank: { name, type: "none" | "profile" | "social", url }. No name means no credit
function cleanCredit(sent) {
  const name = String(sent?.name ?? "").trim().replace(/^@/, "");
  if (!name) return {};
  if (name.length > 100) return { error: "That credit is too long (100 characters at most)." };
  const type = ["profile", "social"].includes(sent.type) ? sent.type : "none";
  if (type !== "social") return { credit: { name, type } };
  const url = String(sent.url ?? "").trim();
  if (!/^https:\/\/\S+$/i.test(url) || url.length > 300) return { error: "The credit link should start with https://" };
  return { credit: { name, type, url } };
}

const ensureTable = env => env.DB.prepare(`CREATE TABLE IF NOT EXISTS magazine_details (
  magazine_id TEXT PRIMARY KEY,
  details TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
)`).run();

export async function onRequestGet({ request, env }) {
  try {
    await ensureTable(env);
    const viewer = await signedIn(request);
    const { results } = await env.DB.prepare("SELECT magazine_id, details FROM magazine_details").all();
    return Response.json({
      edits: Object.fromEntries((results || []).map(row => [row.magazine_id, JSON.parse(row.details)])),
      can_edit: Boolean(viewer) && isAdmin(viewer)
    });
  } catch (error) {
    console.error("MAGAZINE DETAILS GET ERROR:", error);
    return bad("Could not load the magazine details.", 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const userId = await signedIn(request);
    if (!userId) return bad("Please sign in first.", 401);
    if (!isAdmin(userId)) return bad("Only an admin can change this.", 403);

    let body;
    try { body = await request.json(); } catch { return bad("Invalid request body."); }
    const id = magazineId(body?.magazine_id);
    if (!id) return bad("Magazine not found.", 404);

    const sent = body.details && typeof body.details === "object" ? body.details : {};
    const details = {};
    for (const [field, limit] of Object.entries(LIMITS)) {
      if (sent[field] === undefined) continue;
      if (typeof sent[field] !== "string" || sent[field].trim().length > limit) return bad(`That text is too long (${limit} characters at most).`);
      details[field] = sent[field].trim();
    }
    if (details.magazine === "") return bad("Please give it a title.");
    if (sent.date !== undefined) {
      if (typeof sent.date !== "string" || !realDate(sent.date)) return bad("That date isn't a real date.");
      details.date = sent.date;
    }
    if (sent.about !== undefined) details.about = Boolean(sent.about);

    for (const field of ["photo_credit", "transcript_credit"]) {
      const { credit, error } = cleanCredit(sent[field]);
      if (error) return bad(error);
      if (credit) details[field] = credit;
    }

    await ensureTable(env);
    await (Object.keys(details).length
      ? env.DB.prepare(`INSERT INTO magazine_details (magazine_id, details) VALUES (?, ?)
          ON CONFLICT (magazine_id) DO UPDATE SET details = excluded.details, updated_at = CURRENT_TIMESTAMP`).bind(id, JSON.stringify(details))
      : env.DB.prepare("DELETE FROM magazine_details WHERE magazine_id = ?").bind(id)
    ).run();
    return Response.json({ details });
  } catch (error) {
    console.error("MAGAZINE DETAILS PUT ERROR:", error);
    return bad("Could not save the changes.", 500);
  }
}
