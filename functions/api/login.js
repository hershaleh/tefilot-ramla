import { json, fail, makeSession, adminCookie, sameOrigin, verifyAdminPassword } from "../_shared/github.js";
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  if (!env.GITHUB_TOKEN || !env.ADMIN_PASSWORD) return fail("המערכת עדיין לא הוגדרה. יש להשלים את הגדרות המנהל.", 503);
  let body;
  try { body = await request.json(); } catch { return fail("בקשה לא תקינה."); }
  let stage = "password-verification";
  try {
    if (!await verifyAdminPassword(String(body?.password || ""), env)) return fail("הסיסמה שגויה.", 401);
    stage = "session-creation";
    const token = await makeSession(env.GITHUB_TOKEN);
    return json({ ok: true }, 200, { "Set-Cookie": adminCookie(token) });
  } catch (error) {
    // Log only the stage and error message; never log credentials, cookies, or request bodies.
    console.error("[admin-login] failed", { stage, message: error instanceof Error ? error.message : "Unknown error" });
    return fail("לא ניתן לבדוק את הסיסמה כרגע. נסו שוב מאוחר יותר.", 503);
  }
}
