/* Adds columns that were not in the merchandise table at the start. Safe to call every time. */
let ready = false;

export async function readyMerchColumns(env) {
  if (ready) return;
  const columns = (await env.DB.prepare("PRAGMA table_info(merchandise)").all()).results || [];
  if (!columns.some(column => column.name === "barcode")) {
    try {
      await env.DB.prepare("ALTER TABLE merchandise ADD COLUMN barcode TEXT").run();
    } catch (error) {
      // another visit added it a moment ago
      if (!/duplicate column/i.test(error.message)) throw error;
    }
  }
  ready = true;
}
