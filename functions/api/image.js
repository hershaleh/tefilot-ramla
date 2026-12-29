import { json, fail, isAdmin, sameOrigin, github, PRIVATE_REPO, OWNER } from "../_shared/github.js";
export async function onRequestGet({ request, env }) {
  const name = new URL(request.url).searchParams.get("name") || "";
  if (!/^[a-f0-9-]{36}\.webp$/i.test(name)) return fail("תמונה לא נמצאה.", 404);
  const r = await github("/repos/" + OWNER + "/" + PRIVATE_REPO + "/contents/notice-images/" + name, env);
  if (!r.ok) return fail("תמונה לא נמצאה.", 404);
  const file = await r.json();
  if (!file.content) return fail("לא ניתן לטעון את התמונה.", 502);
  const raw = atob(file.content.replace(/\n/g, ""));
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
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
  const path = "notice-images/" + name;
  const r = await github("/repos/" + OWNER + "/" + PRIVATE_REPO + "/contents/" + path, env, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Upload notice image", content: match[1], branch: "main" })
  });
  if (!r.ok) return fail("העלאת התמונה למאגר הפרטי נכשלה (" + r.status + ").", 502);
  return json({ url: "/api/image?name=" + name });
}
