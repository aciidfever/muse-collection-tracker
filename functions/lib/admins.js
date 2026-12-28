// Who runs the site. The owner can do everything; the other admins everything except delete merchandise and magazines for good.
// The other admins are in the site_admins table by account, not by username, so nobody gets in by taking a name that became free.
export const OWNER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
const FIRST_ADMINS = ["nightshiftsuperstar", "wolstendom", "forfeiitt"]; // looked up once, when the table is made

let admins = new Set();
let checkedAt = 0;

export const isOwner = userId => userId === OWNER_ID;
export const isAdmin = userId => Boolean(userId) && (isOwner(userId) || admins.has(userId));

// Runs before every request to the api (see functions/api/_middleware.js). The list is read again after a minute.
export async function loadAdmins(env) {
  if (Date.now() - checkedAt < 60000) return;
  const read = async () => new Set(((await env.DB.prepare("SELECT user_id FROM site_admins").all()).results || []).map(row => row.user_id));
  try {
    const made = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'site_admins'").first();
    if (!made) {
      try {
        // both or neither, so the names are never looked up a second time
        await env.DB.batch([
          env.DB.prepare("CREATE TABLE site_admins (user_id TEXT PRIMARY KEY, username TEXT, added_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
          env.DB.prepare("INSERT INTO site_admins (user_id, username) SELECT user_id, username FROM user_profiles WHERE LOWER(username) IN (SELECT value FROM json_each(?))").bind(JSON.stringify(FIRST_ADMINS))
        ]);
      } catch (error) {
        // another visit made it a moment ago
        if (!/already exists/i.test(error.message)) throw error;
      }
    }
    admins = await read();
    checkedAt = Date.now();
  } catch (error) {
    // the site still works, with only the owner as admin until the list can be read
    admins = new Set();
    console.error("Could not read the admins:", error);
  }
}
