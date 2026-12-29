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

async function passwordDigest(password, salt, iterations = 310000) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, material, 256));
}
function bytesToHex(bytes) { return [...bytes].map(x => x.toString(16).padStart(2, "0")).join(""); }
function hexToBytes(value) { return Uint8Array.from(String(value).match(/.{2}/g) || [], x => parseInt(x, 16)); }
async function readAdminAuth(env) {
  const path = "/repos/" + OWNER + "/" + PRIVATE_REPO + "/contents/admin-auth.json";
  const r = await github(path, env);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("Could not read admin password settings (" + r.status + ")");
  const file = await r.json();
  return { config: JSON.parse(decodeContent(file.content)), sha: file.sha };
}
export async function verifyAdminPassword(password, env) {
  const saved = await readAdminAuth(env);
  if (!saved) {
    const expected = String(env.ADMIN_PASSWORD || "");
    const a = new TextEncoder().encode(String(password)), b = new TextEncoder().encode(expected);
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0);
    return !!expected && diff === 0;
  }
  const cfg = saved.config;
  if (!cfg || cfg.algorithm !== "PBKDF2-SHA256" || !cfg.salt || !cfg.hash) return false;
  const actual = await passwordDigest(String(password), hexToBytes(cfg.salt), Number(cfg.iterations) || 310000);
  const expected = hexToBytes(cfg.hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}
export async function updateAdminPassword(password, env) {
  const path = "/repos/" + OWNER + "/" + PRIVATE_REPO + "/contents/admin-auth.json";
  const old = await readAdminAuth(env);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 310000;
  const hash = await passwordDigest(String(password), salt, iterations);
  const config = { algorithm: "PBKDF2-SHA256", iterations, salt: bytesToHex(salt), hash: bytesToHex(hash), updatedAt: new Date().toISOString() };
  const body = { message: "Update administrator password hash", content: encodeText(JSON.stringify(config, null, 2)), branch: "main" };
  if (old && old.sha) body.sha = old.sha;
  const r = await github(path, env, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Could not save new admin password (" + r.status + ")");
}

export async function makeSession(secret) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })));
  return payload + "." + b64url(await signature(payload, secret));
}
export async function isAdmin(request, env) {
  if (!env.GITHUB_TOKEN) return false;
  const token = cookieValue(request, "ramla_admin");
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    const expected = await signature(payload, env.GITHUB_TOKEN);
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
