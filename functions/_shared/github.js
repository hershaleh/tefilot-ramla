const OWNER = "hershaleh";
const SITE_REPO = "tefilot-ramla";
const PRIVATE_REPO = "tefilot-ramla-private";
const API_ROOT = "https://api.github.com";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64url(value) {
  const s = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(s + "=".repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function encodeText(value) {
  const bytes = new TextEncoder().encode(value);
  let raw = "";
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(raw);
}
function decodeContent(value) {
  const raw = atob(String(value || "").replace(/\n/g, ""));
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
export async function github(path, env, options = {}) {
  if (!env.GITHUB_TOKEN) throw new Error("Missing GITHUB_TOKEN");
  return fetch(API_ROOT + path, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + env.GITHUB_TOKEN,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {})
    }
  });
}
export async function getSiteData(env) {
  const path = "/repos/" + OWNER + "/" + PRIVATE_REPO + "/contents/site-data.json";
  const r = await github(path, env);
  if (r.status === 404) {
    const seed = await fetch("https://raw.githubusercontent.com/" + OWNER + "/" + SITE_REPO + "/main/data.json");
    if (!seed.ok) throw new Error("Could not read initial site data");
    return normalizeData(await seed.json());
  }
  if (!r.ok) throw new Error("Could not read private site data (" + r.status + ")");
  const file = await r.json();
  return normalizeData(JSON.parse(decodeContent(file.content)));
}
export function normalizeData(data) {
  return {
    synagogues: Array.isArray(data?.synagogues) ? data.synagogues : [],
    notices: Array.isArray(data?.notices) ? data.notices : [],
    settings: { noticesEnabled: data?.settings?.noticesEnabled === true }
  };
}
export async function saveSiteData(data, env) {
  const path = "/repos/" + OWNER + "/" + PRIVATE_REPO + "/contents/site-data.json";
  const current = await github(path, env);
  let sha;
  if (current.ok) sha = (await current.json()).sha;
  else if (current.status !== 404) throw new Error("Could not read current private data (" + current.status + ")");
  const body = {
    message: "Update community site data",
    content: encodeText(JSON.stringify(normalizeData(data), null, 2)),
    branch: "main"
  };
  if (sha) body.sha = sha;
  const r = await github(path, env, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (r.status === 409 || r.status === 422) throw new Error("CONFLICT");
  if (!r.ok) throw new Error("GitHub save failed (" + r.status + "): " + (await r.text()).slice(0, 300));
  return true;
}
function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const item = cookie.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? item.slice(name.length + 1) : "";
}
async function signature(payload, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}
export async function makeSession(secret) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })));
  return payload + "." + b64url(await signature(payload, secret));
}
export async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const token = cookieValue(request, "ramla_admin");
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    const expected = await signature(payload, env.ADMIN_PASSWORD);
    const actual = fromB64url(sig);
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    if (diff) return false;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return Number(data.exp) > Date.now();
  } catch { return false; }
}
export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}
export function adminCookie(token) {
  return "ramla_admin=" + token + "; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=28800";
}
export function clearAdminCookie() {
  return "ramla_admin=; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
}
export function fail(message, status = 400) { return json({ error: message }, status); }
export { json, encodeText, decodeContent, OWNER, SITE_REPO, PRIVATE_REPO };
