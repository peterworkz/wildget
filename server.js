// WildGet backend: serves the game, accounts and libraries (Postgres), and iNaturalist sightings.
import http from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";
import { SPECIES } from "./tools/species.mjs";

const scrypt = promisify(_scrypt), ROOT = join(import.meta.dirname, "docs"), PROD = !!process.env.RAILWAY_ENVIRONMENT_NAME;
const TAXA = JSON.parse(/\{.*\}/s.exec(readFileSync(join(ROOT, "taxa.js"), "utf8"))[0]);
const db = process.env.DATABASE_URL ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 }) : null;
db?.on("error", e => console.error("db", e.message));
let dbReady = false;

async function setup() {
  await db.query(`
    create table if not exists users(id serial primary key, email text unique not null, pass text not null, created_at timestamptz default now());
    create table if not exists sessions(token text primary key, user_id int not null references users on delete cascade, expires timestamptz not null);
    create table if not exists species(sci text primary key, name text not null, grp text not null);
    create table if not exists catches(id serial primary key, user_id int not null references users on delete cascade,
      sci text not null references species, photo text not null, rare boolean not null, why text not null default '', place text not null default '',
      caught_at timestamptz not null default now(), unique(user_id, sci));`);
  for (const [name, sci, grp] of SPECIES) await db.query("insert into species values($1,$2,$3) on conflict(sci) do update set name=excluded.name, grp=excluded.grp", [sci, name, grp]);
  await db.query("delete from sessions where expires < now()");
  dbReady = true; console.log("database ready");
}
if (db) (async () => { for (let i = 0; i < 20 && !dbReady; i++) { try { await setup(); } catch (e) { console.error("database not ready:", e.message); await new Promise(r => setTimeout(r, 3000)); } } })();

/* ---------- helpers ---------- */
class Bad extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const sha = s => createHash("sha256").update(s).digest("hex");
async function hash(pw, salt = randomBytes(16).toString("hex")) { return salt + ":" + (await scrypt(pw, salt, 64)).toString("hex"); }
async function check(pw, saved) { const a = Buffer.from(await hash(pw, saved.split(":")[0])), b = Buffer.from(saved); return a.length === b.length && timingSafeEqual(a, b); }
const DUMMY = await hash("no such user");
const hits = new Map();
function limit(key, max, ms = 6e5) {
  const now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < ms);
  if (list.length >= max) throw new Bad(429, "Too many tries. Wait a few minutes and try again.");
  list.push(now); hits.set(key, list);
}
setInterval(() => { for (const [k, l] of hits) if (Date.now() - l.at(-1) > 6e5) hits.delete(k); }, 6e5).unref();
async function body(req) {
  if (!(req.headers["content-type"] || "").startsWith("application/json")) throw new Bad(415, "Send JSON.");
  let s = "", n = 0;
  for await (const c of req.setEncoding("utf8")) { n += c.length; if (n > 4e5) throw new Bad(413, "That photo is too large."); s += c; }
  try { return JSON.parse(s) || {}; } catch { throw new Bad(400, "Invalid request."); }
}
const cookie = (v, age) => `wg=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${PROD ? "; Secure" : ""}`;
const token = req => /(?:^|;\s*)wg=([a-f0-9]{64})/.exec(req.headers.cookie || "")?.[1];
async function user(req, must = true) {
  const t = token(req);
  const u = t && (await db.query("select u.id, u.email from sessions s join users u on u.id=s.user_id where s.token=$1 and s.expires>now()", [sha(t)])).rows[0];
  if (!u && must) throw new Bad(401, "Please sign in again.");
  return u;
}
async function startSession(res, id) {
  const t = randomBytes(32).toString("hex");
  await db.query("insert into sessions values($1,$2,now()+interval '30 days')", [sha(t), id]);
  res.setHeader("Set-Cookie", cookie(t, 2592000));
}
function creds(b) {
  const email = String(b.email || "").trim().toLowerCase(), password = String(b.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new Bad(400, "Enter a valid email address.");
  if (password.length < 8 || password.length > 200) throw new Bad(400, "Use a password with at least 8 characters.");
  return { email, password };
}

/* ---------- iNaturalist, remembered for a day so a busy demo stays fast ---------- */
const cache = new Map();
async function inat(path) {
  const hit = cache.get(path); if (hit && Date.now() - hit.at < 864e5) return hit.data;
  const r = await fetch("https://api.inaturalist.org/v1/" + path, { headers: { "User-Agent": "WildGet student demo" }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Bad(502, "iNaturalist did not answer.");
  const data = await r.json(); if (cache.size > 5000) cache.clear(); cache.set(path, { at: Date.now(), data }); return data;
}
function spot(q) {
  const lat = Number(q.get("lat")), lng = Number(q.get("lng"));
  if (!q.get("lat") || !q.get("lng") || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) throw new Bad(400, "Bad location.");
  return [lat.toFixed(1), lng.toFixed(1)];
}

/* ---------- API ---------- */
const row = c => ({ sci: c.sci, photo: c.photo, rare: c.rare, why: c.why, place: c.place, date: c.caught_at, xp: c.rare ? 100 : 25 });
const api = {
  "GET /api/rarity": async (req, res, q) => {
    const [lat, lng] = spot(q), sci = q.get("sci");
    if (!SPECIES.some(s => s[1] === sci)) throw new Bad(400, "Unknown species.");
    const at = `lat=${lat}&lng=${lng}&radius=50&per_page=0`;
    const [one, all] = await Promise.all([inat(`observations?taxon_id=${TAXA[sci]}&${at}`), inat(`observations?taxon_id=1&${at}`)]);
    return { sightings: one.total_results, total: all.total_results };
  },
  "GET /api/place": async (req, res, q) => {
    const [a, o] = spot(q).map(Number);
    const r = await inat(`places/nearby?nelat=${a + .05}&nelng=${o + .05}&swlat=${a - .05}&swlng=${o - .05}`);
    return { name: r.results?.standard?.at(-1)?.display_name || null };
  },
  "GET /api/me": async req => {
    if (!dbReady) return { accounts: false };
    const u = await user(req, false); if (!u) return { accounts: true };
    const { rows } = await db.query("select * from catches where user_id=$1 order by caught_at, id", [u.id]);
    return { accounts: true, email: u.email, library: rows.map(row) };
  },
  "POST /api/signup": async (req, res, q, ip) => {
    const { email, password } = creds(await body(req)); limit("auth" + ip, 80);
    const r = await db.query("insert into users(email,pass) values($1,$2) on conflict do nothing returning id", [email, await hash(password)]);
    if (!r.rows[0]) throw new Bad(409, "This email already has an account. Sign in instead.");
    await startSession(res, r.rows[0].id); return { email };
  },
  "POST /api/login": async (req, res, q, ip) => {
    const { email, password } = creds(await body(req)); limit("auth" + ip, 80); limit("login" + email, 10);
    const u = (await db.query("select * from users where email=$1", [email])).rows[0];
    if (!await check(password, u?.pass || DUMMY) || !u) throw new Bad(401, "Wrong email or password.");
    await startSession(res, u.id); return { email };
  },
  "POST /api/logout": async (req, res) => {
    const t = token(req); if (t) await db.query("delete from sessions where token=$1", [sha(t)]);
    res.setHeader("Set-Cookie", cookie("", 0)); return {};
  },
  "DELETE /api/account": async (req, res) => {
    const u = await user(req); await db.query("delete from users where id=$1", [u.id]);
    res.setHeader("Set-Cookie", cookie("", 0)); return {};
  },
  "POST /api/catches": async req => {
    const u = await user(req), c = await body(req); limit("save" + u.id, 300);
    if (!SPECIES.some(s => s[1] === c.sci)) throw new Bad(400, "Unknown species.");
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(c.photo || "")) throw new Bad(400, "Invalid photo.");
    const d = new Date(c.date), date = isNaN(d) ? new Date : d;
    await db.query(`insert into catches(user_id,sci,photo,rare,why,place,caught_at) values($1,$2,$3,$4,$5,$6,$7)
      on conflict(user_id,sci) do update set photo=excluded.photo`, [u.id, c.sci, c.photo, c.rare === true, String(c.why || "").slice(0, 200), String(c.place || "").slice(0, 200), date]);
    return {};
  },
  "DELETE /api/catches": async (req, res, q) => {
    const u = await user(req); await db.query("delete from catches where user_id=$1 and sci=$2", [u.id, q.get("sci")]); return {};
  }
};
const NEEDS_DB = /signup|login|logout|account|catches/;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".png": "image/png" };

http.createServer(async (req, res) => {
  const start = Date.now(), url = new URL(req.url, "http://x"), key = `${req.method} ${url.pathname}`;
  res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("X-Frame-Options", "SAMEORIGIN"); res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  const send = (code, data) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(data)); };
  try {
    if (url.pathname === "/health") return send(200, { ok: true, database: dbReady });
    if (url.pathname.startsWith("/api/")) {
      const fn = api[key]; if (!fn) throw new Bad(404, "Not found.");
      if (NEEDS_DB.test(url.pathname) && !dbReady) throw new Bad(503, "Accounts are not available right now. You can keep playing as a guest.");
      const out = await fn(req, res, url.searchParams, req.headers["x-real-ip"] || req.socket.remoteAddress);
      send(200, out); console.log(`${key} 200 ${Date.now() - start}ms`); return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") throw new Bad(405, "Not allowed.");
    let p = normalize(decodeURIComponent(url.pathname)); if (p === "/") p = "/index.html"; if (p === "/evals") p = "/evals.html";
    const file = join(ROOT, p); if (!file.startsWith(ROOT + "/")) throw new Bad(404, "Not found.");
    let st; try { st = statSync(file); if (!st.isFile()) throw 0; } catch { throw new Bad(404, "Not found."); }
    const tag = `"${st.size}-${Math.floor(st.mtimeMs)}"`;
    if (req.headers["if-none-match"] === tag) { res.writeHead(304, { ETag: tag }); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Content-Length": st.size, ETag: tag, "Cache-Control": "no-cache" });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  } catch (e) {
    const code = e instanceof Bad ? e.code : 500; if (code === 500) console.error(key, e);
    if (!res.headersSent) send(code, { error: code === 500 ? "Something went wrong. Try again." : e.message });
  }
}).listen(process.env.PORT || 3000, () => console.log("WildGet is running"));
