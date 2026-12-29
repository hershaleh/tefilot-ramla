import { json, fail, github, PRIVATE_REPO, OWNER, isAdmin, sameOrigin } from "../_shared/github.js";
function parseIssue(issue) {
  const body = String(issue.body || "");
  const name = (body.match(/\*\*שם:\*\*\s*([^\n]+)/) || [,"פנייה מהאתר"])[1].trim();
  const reply = (body.match(/\*\*פרטי חזרה:\*\*\s*([^\n]+)/) || [,"לא נמסרו"])[1].trim();
  const message = body.split("---").slice(1).join("---").trim();
  return { id: String(issue.number), name, reply: reply === "לא נמסרו" ? "" : reply, message, date: new Date(issue.created_at).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" }), state: issue.state };
}
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return fail("נדרשת התחברות מנהל.", 401);
  const r = await github("/repos/" + OWNER + "/" + PRIVATE_REPO + "/issues?state=open&per_page=100&sort=created&direction=desc", env);
  if (!r.ok) return fail("לא ניתן לטעון פניות. ודאו שהמאגר הפרטי וההרשאות הוגדרו.", 502);
  const issues = (await r.json()).filter(x => !x.pull_request);
  return json(issues.map(parseIssue));
}
export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  if (!(await isAdmin(request, env))) return fail("נדרשת התחברות מנהל.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!/^\d+$/.test(id || "")) return fail("מספר פנייה לא תקין.");
  const r = await github("/repos/" + OWNER + "/" + PRIVATE_REPO + "/issues/" + id, env, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: "closed" })
  });
  if (!r.ok) return fail("לא ניתן לארכב את הפנייה.", 502);
  return json({ ok: true });
}
