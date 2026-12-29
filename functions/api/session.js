import { json, fail, isAdmin, sameOrigin, clearAdminCookie } from "../_shared/github.js";
export async function onRequestGet({ request, env }) {
  return json({ authenticated: await isAdmin(request, env) });
}
export async function onRequestPost({ request }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  return json({ ok: true }, 200, { "Set-Cookie": clearAdminCookie() });
}
