import { json, fail, github, PRIVATE_REPO, OWNER, sameOrigin } from "../_shared/github.js";
const recent = new Map();
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  let body;
  try { body = await request.json(); } catch { return fail("בקשה לא תקינה."); }
  const name = String(body?.name || "").trim().slice(0, 80);
  const reply = String(body?.reply || "").trim().slice(0, 120);
  const message = String(body?.message || "").trim().slice(0, 1500);
  if (!name || !message) return fail("יש למלא שם ותוכן פנייה.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now(), last = recent.get(ip) || 0;
  if (now - last < 30000) return fail("אפשר לשלוח פנייה נוספת בעוד חצי דקה.", 429);
  recent.set(ip, now);
  const date = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
  const title = "פנייה חדשה מהאתר: " + name.replace(/[\r\n]/g, " ").slice(0, 60);
  const issueBody = "**שם:** " + name + "\n\n**פרטי חזרה:** " + (reply || "לא נמסרו") + "\n\n**תאריך:** " + date + "\n\n---\n\n" + message;
  const r = await github("/repos/" + OWNER + "/" + PRIVATE_REPO + "/issues", env, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, body: issueBody, labels: ["פנייה מהאתר"] })
  });
  if (!r.ok) return fail("לא ניתן לשלוח את הפנייה כרגע. נסו שוב מאוחר יותר.", 502);
  return json({ ok: true });
}
