// The website side of the Discord bot: connection codes for members, and the one-time setup for the admin.
import { getUserId } from "../lib/clerk.js";
import { discordApi, ensureTables, getSetting, setSetting, COMMANDS, mayUse } from "../lib/discord.js";
import { isAdmin } from "../lib/admins.js";

const CODE_MINUTES = 10;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // 32 letters, without the ones that look alike

const json = (data, status = 200) => Response.json({ success: status < 400, ...data }, { status, headers: { "Cache-Control": "no-store" } });
const fail = e => json({ error: e.message }, /sign in|Authentication|token algorithm|Invalid token/i.test(e.message) ? 401 : 500);
const inviteUrl = appId => appId ? `https://discord.com/oauth2/authorize?client_id=${appId}&scope=bot%20applications.commands&permissions=0` : null;

// signed out: is the bot ready? signed in: also whether you're connected
export async function onRequestGet({ request, env }) {
  try {
    const invite = inviteUrl(await getSetting(env, "app_id"));
    if (!request.headers.get("Authorization")) return json({ ready: !!invite && mayUse(null), open: mayUse(null) });
    const userId = await getUserId(request);
    if (!mayUse(userId)) return json({ ready: false, open: false });
    const admin = isAdmin(userId);
    const linked = invite ? await env.DB.prepare("SELECT discord_name FROM discord_links WHERE user_id = ?").bind(userId).first() : null;
    return json({ ready: !!invite, open: true, linked: linked ? { name: linked.discord_name } : null, ...(admin ? { admin, hasToken: !!env.DISCORD_BOT_TOKEN, invite } : {}) });
  } catch (e) { return fail(e); }
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const { action } = await request.json();
    if (!mayUse(userId)) return json({ error: "The Discord bot isn't open yet." }, 403);

    if (action === "code") {
      await ensureTables(env);
      const code = [...crypto.getRandomValues(new Uint8Array(8))].map(n => LETTERS[n % 32]).join("");
      await env.DB.batch([
        env.DB.prepare("DELETE FROM discord_link_codes WHERE user_id = ? OR expires_at < ?").bind(userId, Date.now()),
        env.DB.prepare("INSERT INTO discord_link_codes (code, user_id, expires_at) VALUES (?, ?, ?)").bind(code, userId, Date.now() + CODE_MINUTES * 60000)
      ]);
      return json({ code, minutes: CODE_MINUTES });
    }

    if (action === "unlink") {
      await ensureTables(env);
      await env.DB.prepare("DELETE FROM discord_links WHERE user_id = ?").bind(userId).run();
      return json({});
    }

    if (action === "setup") {
      if (!isAdmin(userId)) return json({ error: "Admins only." }, 403);
      const token = String(env.DISCORD_BOT_TOKEN || "").trim();
      if (!token) return json({ error: "Add DISCORD_BOT_TOKEN in Cloudflare first, then redeploy the site." }, 400);
      await ensureTables(env);
      let app;
      try { app = await discordApi("/applications/@me", { token }); }
      catch (e) { return json({ error: e.status === 401 ? "Discord didn't accept that bot token. Reset it in Discord, update it in Cloudflare, and redeploy." : e.message }, 400); }
      try {
        // the key has to be saved before Discord is told where the bot lives, because Discord checks straight away
        await setSetting(env, "public_key", app.verify_key);
        await discordApi(`/applications/${app.id}/commands`, { method: "PUT", token, body: COMMANDS });
        await discordApi("/applications/@me", { method: "PATCH", token, body: { interactions_endpoint_url: new URL("/api/discord", request.url).toString() } });
        await setSetting(env, "app_id", app.id);
      } catch (e) { return json({ error: e.message }, 502); }
      return json({ name: app.name, invite: inviteUrl(app.id) });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) { return fail(e); }
}
