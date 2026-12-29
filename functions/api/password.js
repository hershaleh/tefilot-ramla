import { json, fail, isAdmin, sameOrigin, updateAdminPassword } from "../_shared/github.js";
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  if (!await isAdmin(request, env)) return fail("נדרשת התחברות מחדש.", 401);
  let body;
  try { body = await request.json(); } catch { return fail("בקשה לא תקינה."); }
  const current = String(body?.currentPassword || "");
  const next = String(body?.newPassword || "");
  if (next.length < 12) return fail("הסיסמה החדשה חייבת להכיל לפחות 12 תווים.");
  if (next.length > 200) return fail("הסיסמה ארוכה מדי.");
  try {
    const { verifyAdminPassword } = await import("../_shared/github.js");
    if (!await verifyAdminPassword(current, env)) return fail("הסיסמה הנוכחית שגויה.", 401);
    await updateAdminPassword(next, env);
    return json({ ok: true });
  } catch (error) {
    return fail("שמירת הסיסמה נכשלה. בדקו את החיבור למאגר הפרטי ונסו שוב.", 503);
  }
}
