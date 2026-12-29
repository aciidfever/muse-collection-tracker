// The site map page (sitemap.html). Admins can change its categories and pages; the layout is saved here as one block of JSON.
// GET    -> { sections: [...] | null, admin }   (null means nobody has edited it yet, so the page shows its built-in list)
// PUT    { sections } (admins only)             -> saves the layout
// DELETE (admins only)                          -> goes back to the built-in list
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/admins.js";

const fail = (message, status = 400) => Response.json({ error: message }, { status });

async function ensureTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS sitemap_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
}

async function optionalUser(request) {
  if (!request.headers.get("Authorization")) return null;
  try { return await getUserId(request); } catch (error) { return null; }
}

const text = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// links stay on this site (a path like "gallery.html") or go to a normal https address
function cleanUrl(value) {
  const url = String(value ?? "").trim();
  if (!url || url.length > 300 || /[\u0000-\u001f\s\\]/.test(url)) return "";
  if (/^https:\/\/[^/\s]+/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return "";
  return url;
}

export function cleanSections(input) {
  if (!Array.isArray(input) || input.length > 30) return null;
  const sections = [];
  for (const section of input) {
    const title = text(section?.title, 60);
    if (!title || !Array.isArray(section.items) || section.items.length > 60) return null;
    const items = [];
    for (const item of section.items) {
      const url = cleanUrl(item?.url);
      const name = text(item?.title, 60);
      if (!url || !name) return null;
      items.push({ url, title: name, description: text(item?.description, 120), soon: Boolean(item?.soon) });
    }
    sections.push({ title, items });
  }
  return sections;
}

export async function onRequestGet({ request, env }) {
  try {
    await ensureTable(env);
    const userId = await optionalUser(request);
    const row = await env.DB.prepare("SELECT data FROM sitemap_config WHERE id = 1").first();
    let sections = null;
    try { sections = row ? JSON.parse(row.data) : null; } catch (error) { sections = null; }
    return Response.json({ sections, admin: isAdmin(userId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Site map load error:", error);
    return fail("Could not load the site map.", 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    let userId;
    try { userId = await getUserId(request); } catch (error) { return fail("Please sign in first.", 401); }
    if (!isAdmin(userId)) return fail("Only admins can edit the site map.", 403);

    const body = await request.json().catch(() => ({}));
    const sections = cleanSections(body.sections);
    if (!sections) return fail("Every category needs a name, and every page needs a name and a link.");

    await ensureTable(env);
    await env.DB.prepare("INSERT OR REPLACE INTO sitemap_config (id, data, updated_by, updated_at) VALUES (1, ?, ?, CURRENT_TIMESTAMP)").bind(JSON.stringify(sections), userId).run();
    return Response.json({ success: true, sections });
  } catch (error) {
    console.error("Site map save error:", error);
    return fail("Could not save the site map.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    let userId;
    try { userId = await getUserId(request); } catch (error) { return fail("Please sign in first.", 401); }
    if (!isAdmin(userId)) return fail("Only admins can edit the site map.", 403);
    await ensureTable(env);
    await env.DB.prepare("DELETE FROM sitemap_config WHERE id = 1").run();
    return Response.json({ success: true });
  } catch (error) {
    console.error("Site map reset error:", error);
    return fail("Could not reset the site map.", 500);
  }
}
