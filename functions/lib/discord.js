// Shared pieces for the Discord bot: talking to Discord, and the tables that connect a Discord account to a member.
// The bot needs one secret in Cloudflare: DISCORD_BOT_TOKEN.

// While this is true only the admin can see the Discord page, connect an account or use the bot.
// Set it to false to open the bot to every member.
const ADMIN_ONLY = true;
export const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
export const mayUse = userId => !ADMIN_ONLY || userId === ADMIN_USER_ID;

const API = "https://discord.com/api/v10";
const AGENT = "DiscordBot (https://muse-collection-tracker.pages.dev, 1.0)";

export async function discordApi(path, { method = "GET", token, body, file } = {}) {
  // file: { name, type, bytes } is uploaded along with the message
  const form = () => {
    const f = new FormData();
    f.append("payload_json", JSON.stringify(body));
    f.append("files[0]", new Blob([file.bytes], { type: file.type }), file.name);
    return f;
  };
  const send = () => fetch(API + path, {
    method,
    headers: { "User-Agent": AGENT, ...(token ? { Authorization: "Bot " + token } : {}), ...(body && !file ? { "Content-Type": "application/json" } : {}) },
    body: file ? form() : body ? JSON.stringify(body) : undefined
  });
  let res = await send();
  if (res.status === 429 || res.status >= 500) {
    const wait = Math.min(parseFloat(res.headers.get("Retry-After")) || 1, 5);
    await new Promise(r => setTimeout(r, wait * 1000));
    res = await send();
  }
  const text = await res.text();
  if (!res.ok) { const e = new Error(`Discord said ${res.status}: ${text.slice(0, 300)}`); e.status = res.status; throw e; }
  return text ? JSON.parse(text) : null;
}

export async function ensureTables(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS discord_links (discord_id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, discord_name TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS discord_link_codes (code TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS discord_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
  ]);
}

export async function getSetting(env, key) {
  try { return (await env.DB.prepare("SELECT value FROM discord_settings WHERE key = ?").bind(key).first())?.value || null; }
  catch (e) { if (/no such table/i.test(e.message)) return null; throw e; }
}
export const setSetting = (env, key, value) => env.DB.prepare(
  "INSERT INTO discord_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
).bind(key, value).run();

export const COMMANDS = [
  { name: "open", description: "Open a Muse card pack", options: [{ type: 3, name: "pack", description: "Which pack?", required: true, autocomplete: true }] },
  { name: "collection", description: "See how your Muse card collection is going" },
  { name: "link", description: "Connect your Muse Archive account", options: [{ type: 3, name: "code", description: "The code from the Discord page on Muse Archive", required: false, max_length: 20 }] },
  { name: "unlink", description: "Disconnect your Muse Archive account" }
];
