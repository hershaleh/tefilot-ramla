import { json, fail, isAdmin, sameOrigin, github, encodeText, OWNER, SITE_REPO } from "../_shared/github.js";
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail("בקשה לא מורשית.", 403);
  if (!(await isAdmin(request, env))) return fail("נדרשת התחברות מנהל.", 401);
  let body;
  try { body = await request.json(); } catch { return fail("בקשה לא תקינה."); }
  const match = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(String(body?.data || ""));
  if (!match) return fail("ניתן להעלות תמונת WebP בלבד.");
  const binary = atob(match[1]);
  if (binary.length > 700000) return fail("התמונה גדולה מדי. יש להקטין אותה ולנסות שוב.", 413);
  const name = crypto.randomUUID() + ".webp";
  const path = "uploads/notices/" + name;
  const r = await github("/repos/" + OWNER + "/" + SITE_REPO + "/contents/" + path, env, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Upload notice image", content: match[1], branch: "main" })
  });
  if (!r.ok) return fail("העלאת התמונה ל־GitHub נכשלה (" + r.status + ").", 502);
  return json({ url: "https://raw.githubusercontent.com/" + OWNER + "/" + SITE_REPO + "/main/" + path });
}
