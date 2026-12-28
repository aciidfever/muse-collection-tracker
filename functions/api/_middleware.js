import { loadAdmins } from "../lib/admins.js";

// before every api request: know who the admins are
export async function onRequest({ env, next }) {
  await loadAdmins(env);
  return next();
}
