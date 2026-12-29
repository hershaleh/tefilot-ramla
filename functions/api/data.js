import { json, fail, isAdmin, sameOrigin, getSiteData, saveSiteData } from "../_shared/github.js";
export async function onRequestGet({ env }) {
  try { return json(await getSiteData(env), 200, { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" }); }
  catch { return fail("לא ניתן לטעון את נתוני האתר כרגע.", 502); }
}
export async function onRequestPut({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  if (!(await isAdmin(request, env))) return fail("נדרשת התחברות מנהל.", 401);
  let data;
  try { data = await request.json(); } catch { return fail("נתונים לא תקינים."); }
  if (!data || !Array.isArray(data.synagogues) || !Array.isArray(data.notices)) return fail("מבנה הנתונים אינו תקין.");
  if (JSON.stringify(data).length > 900000) return fail("הנתונים גדולים מדי. יש להסיר תמונות ישנות או להקטין את המידע.", 413);
  try { await saveSiteData(data, env); return json({ ok: true }); }
  catch (e) { return fail(e.message === "CONFLICT" ? "הנתונים השתנו במקביל. רעננו את הניהול ונסו שוב." : "שמירת הנתונים נכשלה. בדקו את הגדרות GitHub.", e.message === "CONFLICT" ? 409 : 502); }
}
