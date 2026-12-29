import { json, fail, makeSession, adminCookie, sameOrigin } from "../_shared/github.js";
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  if (!env.ADMIN_PASSWORD || !env.GITHUB_TOKEN) return fail("המערכת עדיין לא הוגדרה. יש להשלים את הגדרות המנהל.", 503);
  let body;
  try { body = await request.json(); } catch { return fail("בקשה לא תקינה."); }
  const supplied = String(body?.password || "");
  const expected = String(env.ADMIN_PASSWORD);
  const a = new TextEncoder().encode(supplied), b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0);
  if (diff !== 0) return fail("הסיסמה שגויה.", 401);
  const token = await makeSession(env.ADMIN_PASSWORD);
  return json({ ok: true }, 200, { "Set-Cookie": adminCookie(token) });
}
