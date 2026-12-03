var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// apps/web/plugins/visual-editor/utils/parent-frame.js
var parent_frame_exports = {};
__export(parent_frame_exports, {
  ALLOWED_PARENT_ORIGINS: () => ALLOWED_PARENT_ORIGINS,
  getParentOrigin: () => getParentOrigin,
  postToParent: () => postToParent
});
function getParentOrigin() {
  if (window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0) {
    return window.location.ancestorOrigins[0];
  }
  if (document.referrer) {
    try {
      return new URL(document.referrer).origin;
    } catch {
      console.warn("[plugin] Invalid referrer URL:", document.referrer);
    }
  }
  return null;
}
function postToParent(type, payload = {}) {
  const parentOrigin = getParentOrigin();
  if (parentOrigin && ALLOWED_PARENT_ORIGINS.includes(parentOrigin)) {
    window.parent.postMessage({ type, payload }, parentOrigin);
  }
}
var ALLOWED_PARENT_ORIGINS;
var init_parent_frame = __esm({
  "apps/web/plugins/visual-editor/utils/parent-frame.js"() {
    "use strict";
    ALLOWED_PARENT_ORIGINS = [
      "https://horizons.hostinger.com",
      "https://horizons.hostinger.dev",
      "https://ai-builder.hostinger.com",
      "https://ai-builder.hostinger.dev",
      "https://hpanel.hostinger.com",
      "https://hpanel.hostinger.dev",
      "https://chatbot-local.hostinger.dev",
      "https://horizons-frontend-local.hostinger.dev",
      "http://localhost:4000"
    ];
  }
});

// apps/web/server/mysql-api.ts
import express from "express";
import mysql from "mysql2/promise";
import crypto from "node:crypto";
var router = express.Router();
var dbHosts = [process.env.MYSQL_HOST, "127.0.0.1", "localhost", "srv725.hstgr.io"].filter(Boolean);
var activePool = null;
async function getPool() {
  if (activePool) return activePool;
  for (const h of [...new Set(dbHosts)]) {
    try {
      const p = mysql.createPool({
        host: h,
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER || "u178541647_ffms_sistema",
        password: process.env.MYSQL_PASSWORD || "Ads742080",
        database: process.env.MYSQL_DATABASE || "u178541647_cd_ffms",
        waitForConnections: true,
        connectionLimit: 10
      });
      await p.query("SELECT 1");
      activePool = p;
      return p;
    } catch {
    }
  }
  throw new Error("Nao foi possivel conectar ao MySQL em nenhum host.");
}
var pool = {
  query: async (sql, params) => (await getPool()).query(sql, params)
};
var readyPromise = null;
async function ensureSchema() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await pool.query(`CREATE TABLE IF NOT EXISTS ffms_records (id VARCHAR(32) PRIMARY KEY, collection_name VARCHAR(80) NOT NULL, data LONGTEXT NOT NULL, created DATETIME(3) NOT NULL, updated DATETIME(3) NOT NULL, INDEX idx_col (collection_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
      await pool.query(`CREATE TABLE IF NOT EXISTS ffms_files (id VARCHAR(64) PRIMARY KEY, collection_name VARCHAR(80) NOT NULL, record_id VARCHAR(32) NOT NULL, filename VARCHAR(255) NOT NULL, mime_type VARCHAR(120) NOT NULL, content LONGBLOB NOT NULL, created DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
      const [rows] = await pool.query(`SELECT id FROM ffms_records WHERE collection_name = 'users' LIMIT 1`);
      if (rows.length === 0) {
        const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").replace("Z", "");
        const adminUser = { id: "admin0000000001", collectionId: "users", collectionName: "users", email: process.env.PB_SUPERUSER_EMAIL || "admin@federacao.com", username: "admin", name: "Administrador FFMS", role: "TI", active: true, password: process.env.PB_SUPERUSER_PASSWORD || "Ffms@2026Admin!", created: (/* @__PURE__ */ new Date()).toISOString(), updated: (/* @__PURE__ */ new Date()).toISOString() };
        await pool.query(`INSERT INTO ffms_records (id, collection_name, data, created, updated) VALUES (?, 'users', ?, ?, ?)`, [adminUser.id, JSON.stringify(adminUser), now, now]);
      }
    })();
  }
  return readyPromise;
}
function makeToken(user) {
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(JSON.stringify({ id: user.id, collectionId: user.collectionName || "users", type: "auth", exp: Math.floor(Date.now() / 1e3) + 2592e3 })).toString("base64url");
  const s = crypto.createHmac("sha256", "ffms-mysql-secret").update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(Buffer.from(c));
  const raw = Buffer.concat(chunks);
  const ct = String(req.headers["content-type"] || "");
  if (ct.includes("multipart/form-data")) {
    const m = ct.match(/boundary=([^;]+)/);
    if (m) {
      const boundary = m[1].trim().replace(/^"|"$/g, "");
      const fields = {};
      const files = [];
      const sep = Buffer.from(`--${boundary}`);
      let start = raw.indexOf(sep);
      while (start !== -1) {
        const next = raw.indexOf(sep, start + sep.length);
        if (next === -1) break;
        const part = raw.subarray(start + sep.length + 2, next - 2);
        const hEnd = part.indexOf(Buffer.from("\r\n\r\n"));
        if (hEnd !== -1) {
          const hStr = part.subarray(0, hEnd).toString("utf8");
          const body = part.subarray(hEnd + 4);
          const nm = hStr.match(/name="([^"]+)"/);
          const fm = hStr.match(/filename="([^"]*)"/);
          const tm = hStr.match(/Content-Type:\s*([^\r\n]+)/i);
          if (nm) {
            if (fm && fm) files.push({ field: nm[1], filename: `${Date.now()}_${fm[1].replace(/[^a-zA-Z0-9._-]/g, "_")}`, mimeType: tm ? tm[1].trim() : "application/octet-stream", data: body });
            else {
              const vs = body.toString("utf8");
              const val = vs === "true" ? true : vs === "false" ? false : vs;
              fields[nm[1]] = nm in fields ? Array.isArray(fields[nm[1]]) ? [...fields[nm[1]], val] : [fields[nm[1]], val] : val;
            }
          }
        }
        start = next;
      }
      return { body: fields, files };
    }
  }
  if (raw.length > 0) {
    try {
      return { body: JSON.parse(raw.toString("utf8")), files: [] };
    } catch {
    }
  }
  return { body: {}, files: [] };
}
function matchesFilter(rec, filter) {
  if (!filter || !filter.trim()) return true;
  for (const part of filter.split(/\s+&&\s+/)) {
    const m = part.replace(/^\(|\)$/g, "").trim().match(/^([a-zA-Z0-9_.]+)\s*(=|!=|~|>=|<=|>|<)\s*['"]?(.*?)['"]?$/);
    if (!m) continue;
    const [, f, op, expRaw] = m;
    const act = rec[f];
    const exp = expRaw === "true" ? true : expRaw === "false" ? false : expRaw;
    if (op === "=" && String(act ?? "") !== String(exp)) return false;
    if (op === "!=" && String(act ?? "") === String(exp)) return false;
    if (op === "~" && !String(act ?? "").toLowerCase().includes(String(exp).toLowerCase())) return false;
  }
  return true;
}
router.get("/api/health", async (_req, res) => {
  await ensureSchema();
  res.json({ code: 200, message: "API is healthy." });
});
router.post("/api/collections/:col/auth-with-password", async (req, res) => {
  try {
    await ensureSchema();
    const { body } = await readBody(req);
    const iden = String(body.identity || "").trim().toLowerCase();
    const pass = String(body.password || "");
    if (req.params.col === "_superusers") {
      const suEmail = (process.env.PB_SUPERUSER_EMAIL || "admin@federacao.com").toLowerCase();
      const suPass = process.env.PB_SUPERUSER_PASSWORD || "Ffms@2026Admin!";
      if (iden === suEmail && pass === suPass) {
        const rec = { id: "superuser000001", collectionId: "_superusers", collectionName: "_superusers", email: suEmail };
        return res.json({ token: makeToken(rec), record: rec });
      }
      return res.status(400).json({ status: 400, message: "Credenciais inv\xE1lidas.", data: {} });
    }
    const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ?`, [req.params.col]);
    for (const r of rows) {
      const u = JSON.parse(r.data);
      if ((String(u.email || "").toLowerCase() === iden || String(u.username || "").toLowerCase() === iden) && u.password === pass) {
        const safe = { ...u };
        delete safe.password;
        return res.json({ token: makeToken(safe), record: safe });
      }
    }
    return res.status(400).json({ status: 400, message: "E-mail ou senha inv\xE1lidos.", data: {} });
  } catch (err) {
    console.error("Erro login MySQL:", err);
    return res.status(400).json({ status: 400, message: err?.message || "Erro ao conectar no banco.", data: {} });
  }
});
router.post("/api/collections/:col/auth-refresh", async (req, res) => {
  await ensureSchema();
  const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!auth) return res.status(401).json({ status: 401 });
  try {
    const p = JSON.parse(Buffer.from(auth.split(".")[1], "base64url").toString("utf8"));
    const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE id = ?`, [p.id]);
    if (!rows.length) return res.status(401).json({ status: 401 });
    const safe = JSON.parse(rows[0].data);
    delete safe.password;
    return res.json({ token: makeToken(safe), record: safe });
  } catch {
    return res.status(401).json({ status: 401 });
  }
});
router.get("/api/collections/:col/records", async (req, res) => {
  await ensureSchema();
  const page = Math.max(1, Number(req.query.page || 1));
  const perPage = Math.max(1, Number(req.query.perPage || 50));
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ?`, [req.params.col]);
  let items = rows.map((r) => {
    const d = JSON.parse(r.data);
    delete d.password;
    return d;
  }).filter((rec) => matchesFilter(rec, String(req.query.filter || "")));
  const sort = String(req.query.sort || "-created");
  const desc = sort.startsWith("-");
  const sf = sort.replace(/^[+-]/, "") || "created";
  items.sort((a, b) => desc ? String(b[sf] ?? "").localeCompare(String(a[sf] ?? "")) : String(a[sf] ?? "").localeCompare(String(b[sf] ?? "")));
  res.json({ page, perPage, totalItems: items.length, totalPages: Math.max(1, Math.ceil(items.length / perPage)), items: items.slice((page - 1) * perPage, page * perPage) });
});
router.get("/api/collections/:col/records/:id", async (req, res) => {
  await ensureSchema();
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ? AND id = ?`, [req.params.col, req.params.id]);
  if (!rows.length) return res.status(404).json({ status: 404 });
  const d = JSON.parse(rows[0].data);
  delete d.password;
  res.json(d);
});
router.post("/api/collections/:col/records", async (req, res) => {
  await ensureSchema();
  const { body, files } = await readBody(req);
  const id = crypto.randomBytes(8).toString("hex").slice(0, 15);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const nowSql = nowIso.replace("T", " ").replace("Z", "");
  for (const f of files) {
    await pool.query(`INSERT INTO ffms_files (id, collection_name, record_id, filename, mime_type, content, created) VALUES (?, ?, ?, ?, ?, ?, ?)`, [crypto.randomUUID(), req.params.col, id, f.filename, f.mimeType, f.data, nowSql]);
    body[f.field] = f.field in body ? Array.isArray(body[f.field]) ? [...body[f.field], f.filename] : [body[f.field], f.filename] : f.filename;
  }
  const rec = { ...body, id, collectionId: req.params.col, collectionName: req.params.col, created: nowIso, updated: nowIso };
  await pool.query(`INSERT INTO ffms_records (id, collection_name, data, created, updated) VALUES (?, ?, ?, ?, ?)`, [id, req.params.col, JSON.stringify(rec), nowSql, nowSql]);
  const safe = { ...rec };
  delete safe.password;
  res.json(safe);
});
router.patch("/api/collections/:col/records/:id", async (req, res) => {
  await ensureSchema();
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ? AND id = ?`, [req.params.col, req.params.id]);
  if (!rows.length) return res.status(404).json({ status: 404 });
  const existing = JSON.parse(rows[0].data);
  const { body, files } = await readBody(req);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const nowSql = nowIso.replace("T", " ").replace("Z", "");
  for (const f of files) {
    await pool.query(`INSERT INTO ffms_files (id, collection_name, record_id, filename, mime_type, content, created) VALUES (?, ?, ?, ?, ?, ?, ?)`, [crypto.randomUUID(), req.params.col, req.params.id, f.filename, f.mimeType, f.data, nowSql]);
    body[f.field] = f.filename;
  }
  const updated = { ...existing, ...body, id: req.params.id, updated: nowIso };
  if (!body.password && existing.password) updated.password = existing.password;
  await pool.query(`UPDATE ffms_records SET data = ?, updated = ? WHERE id = ?`, [JSON.stringify(updated), nowSql, req.params.id]);
  const safe = { ...updated };
  delete safe.password;
  res.json(safe);
});
router.delete("/api/collections/:col/records/:id", async (req, res) => {
  await ensureSchema();
  await pool.query(`DELETE FROM ffms_records WHERE collection_name = ? AND id = ?`, [req.params.col, req.params.id]);
  res.status(204).end();
});
router.post("/api/files/token", (_req, res) => res.json({ token: "ffms-file-token" }));
router.get("/api/files/:col/:id/:filename", async (req, res) => {
  await ensureSchema();
  const [rows] = await pool.query(`SELECT mime_type, content FROM ffms_files WHERE collection_name = ? AND record_id = ? AND filename = ? LIMIT 1`, [req.params.col, req.params.id, req.params.filename]);
  if (!rows.length) return res.status(404).end();
  res.setHeader("Content-Type", rows[0].mime_type);
  res.send(rows[0].content);
});
router.get("/api/health", async (_req, res) => {
  await ensureSchema();
  res.json({ code: 200, message: "API is healthy." });
});
router.post("/api/collections/:col/auth-with-password", async (req, res) => {
  await ensureSchema();
  const { body } = await readBody(req);
  const iden = String(body.identity || "").trim().toLowerCase();
  const pass = String(body.password || "");
  if (req.params.col === "_superusers") {
    const suEmail = (process.env.PB_SUPERUSER_EMAIL || "admin@federacao.com").toLowerCase();
    const suPass = process.env.PB_SUPERUSER_PASSWORD || "Ffms@2026Admin!";
    if (iden === suEmail && pass === suPass) {
      const rec = { id: "superuser000001", collectionId: "_superusers", collectionName: "_superusers", email: suEmail };
      return res.json({ token: makeToken(rec), record: rec });
    }
    return res.status(400).json({ status: 400, message: "Credenciais inv\xE1lidas.", data: {} });
  }
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ?`, [req.params.col]);
  for (const r of rows) {
    const u = JSON.parse(r.data);
    if ((String(u.email || "").toLowerCase() === iden || String(u.username || "").toLowerCase() === iden) && u.password === pass) {
      const safe = { ...u };
      delete safe.password;
      return res.json({ token: makeToken(safe), record: safe });
    }
  }
  return res.status(400).json({ status: 400, message: "E-mail ou senha inv\xE1lidos.", data: {} });
});
router.post("/api/collections/:col/auth-refresh", async (req, res) => {
  await ensureSchema();
  const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!auth) return res.status(401).json({ status: 401 });
  try {
    const p = JSON.parse(Buffer.from(auth.split(".")[1], "base64url").toString("utf8"));
    const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE id = ?`, [p.id]);
    if (!rows.length) return res.status(401).json({ status: 401 });
    const safe = JSON.parse(rows[0].data);
    delete safe.password;
    return res.json({ token: makeToken(safe), record: safe });
  } catch {
    return res.status(401).json({ status: 401 });
  }
});
router.get("/api/collections/:col/records", async (req, res) => {
  await ensureSchema();
  const page = Math.max(1, Number(req.query.page || 1));
  const perPage = Math.max(1, Number(req.query.perPage || 50));
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ?`, [req.params.col]);
  let items = rows.map((r) => {
    const d = JSON.parse(r.data);
    delete d.password;
    return d;
  }).filter((rec) => matchesFilter(rec, String(req.query.filter || "")));
  const sort = String(req.query.sort || "-created");
  const desc = sort.startsWith("-");
  const sf = sort.replace(/^[+-]/, "") || "created";
  items.sort((a, b) => desc ? String(b[sf] ?? "").localeCompare(String(a[sf] ?? "")) : String(a[sf] ?? "").localeCompare(String(b[sf] ?? "")));
  res.json({ page, perPage, totalItems: items.length, totalPages: Math.max(1, Math.ceil(items.length / perPage)), items: items.slice((page - 1) * perPage, page * perPage) });
});
router.get("/api/collections/:col/records/:id", async (req, res) => {
  await ensureSchema();
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ? AND id = ?`, [req.params.col, req.params.id]);
  if (!rows.length) return res.status(404).json({ status: 404 });
  const d = JSON.parse(rows[0].data);
  delete d.password;
  res.json(d);
});
router.post("/api/collections/:col/records", async (req, res) => {
  await ensureSchema();
  const { body, files } = await readBody(req);
  const id = crypto.randomBytes(8).toString("hex").slice(0, 15);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const nowSql = nowIso.replace("T", " ").replace("Z", "");
  for (const f of files) {
    await pool.query(`INSERT INTO ffms_files (id, collection_name, record_id, filename, mime_type, content, created) VALUES (?, ?, ?, ?, ?, ?, ?)`, [crypto.randomUUID(), req.params.col, id, f.filename, f.mimeType, f.data, nowSql]);
    body[f.field] = f.field in body ? Array.isArray(body[f.field]) ? [...body[f.field], f.filename] : [body[f.field], f.filename] : f.filename;
  }
  const rec = { ...body, id, collectionId: req.params.col, collectionName: req.params.col, created: nowIso, updated: nowIso };
  await pool.query(`INSERT INTO ffms_records (id, collection_name, data, created, updated) VALUES (?, ?, ?, ?, ?)`, [id, req.params.col, JSON.stringify(rec), nowSql, nowSql]);
  const safe = { ...rec };
  delete safe.password;
  res.json(safe);
});
router.patch("/api/collections/:col/records/:id", async (req, res) => {
  await ensureSchema();
  const [rows] = await pool.query(`SELECT data FROM ffms_records WHERE collection_name = ? AND id = ?`, [req.params.col, req.params.id]);
  if (!rows.length) return res.status(404).json({ status: 404 });
  const existing = JSON.parse(rows[0].data);
  const { body, files } = await readBody(req);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const nowSql = nowIso.replace("T", " ").replace("Z", "");
  for (const f of files) {
    await pool.query(`INSERT INTO ffms_files (id, collection_name, record_id, filename, mime_type, content, created) VALUES (?, ?, ?, ?, ?, ?, ?)`, [crypto.randomUUID(), req.params.col, req.params.id, f.filename, f.mimeType, f.data, nowSql]);
    body[f.field] = f.filename;
  }
  const updated = { ...existing, ...body, id: req.params.id, updated: nowIso };
  if (!body.password && existing.password) updated.password = existing.password;
  await pool.query(`UPDATE ffms_records SET data = ?, updated = ? WHERE id = ?`, [JSON.stringify(updated), nowSql, req.params.id]);
  const safe = { ...updated };
  delete safe.password;
  res.json(safe);
});
router.delete("/api/collections/:col/records/:id", async (req, res) => {
  await ensureSchema();
  await pool.query(`DELETE FROM ffms_records WHERE collection_name = ? AND id = ?`, [req.params.col, req.params.id]);
  res.status(204).end();
});
router.get("/api/files/:col/:id/:filename", async (req, res) => {
  await ensureSchema();
  const [rows] = await pool.query(`SELECT mime_type, content FROM ffms_files WHERE collection_name = ? AND record_id = ? AND filename = ? LIMIT 1`, [req.params.col, req.params.id, req.params.filename]);
  if (!rows.length) return res.status(404).end();
  res.setHeader("Content-Type", rows[0].mime_type);
  res.send(rows[0].content);
});
router.get("/api/cam-feed/:id", async (req, res) => {
  try {
    await ensureSchema();
    const [rows] = await pool.query('SELECT data FROM ffms_records WHERE id = ? AND collection_name = "cameras"', [req.params.id]);
    if (!rows.length) return res.status(404).end("Camera nao encontrada");
    const cam = JSON.parse(rows.at(0).data);
    const host2 = String(cam.ip || "").trim();
    const port2 = String(cam.http_port || cam.port || "80").trim();
    const user = String(cam.username || "admin").trim();
    const pass = String(cam.password || "").trim();
    const ch = String(cam.channel || "1").trim();
    const sub = cam.quality === "hd" ? "0" : "1";
    const authHeader = "Basic " + Buffer.from(user + ":" + pass).toString("base64");
    const targetUrl = String(cam.stream_url || "").startsWith("http") ? String(cam.stream_url) : "http://" + host2 + ":" + port2 + "/cgi-bin/mjpg/video.cgi?channel=" + ch + "&subtype=" + sub;
    const upstream = await fetch(targetUrl, { headers: { Authorization: authHeader } });
    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).end("Falha ao conectar na camera");
    }
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "multipart/x-mixed-replace; boundary=myboundary");
    res.setHeader("Cache-Control", "no-cache, no-store");
    const reader = upstream.body.getReader();
    req.on("close", () => {
      try {
        reader.cancel();
      } catch {
      }
    });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) res.status(502).end("Erro de conexao com a camera");
  }
});
var mysql_api_default = router;

// apps/web/server.ts
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import compression from "compression";
import express2 from "express";
import morgan from "morgan";
process.env.NODE_ENV ??= "production";
var isDevelopment = process.env.NODE_ENV === "development";
var port = Number(process.env.PORT ?? 3e3);
var host = process.env.HOST ?? "::";
var appDirectory = path.dirname(fileURLToPath(import.meta.url));
var buildDirectory = path.resolve(appDirectory, "../../dist/apps/web");
var serverAppEntry = path.join(appDirectory, "server/app.ts");
var prebundleEntry = path.join(appDirectory, "server/prebundle-deps.ts");
var PREBUNDLE_TIMEOUT_MS = 60 * 1e3;
var SERVER_APP_RELOAD_DELAY_MS = 300;
var REALTIME_PATH = "/ws";
var VITE_HMR_PROTOCOLS = /* @__PURE__ */ new Set(["vite-hmr", "vite-ping"]);
var REQUEST_URL_BASE = "http://localhost";
var app = express2();
var httpServer = createServer(app);
app.disable("x-powered-by");
app.use("/hcgi/platform", mysql_api_default);
app.use(compression());
app.use((request, response, next) => {
  if (URL.canParse(request.url, REQUEST_URL_BASE)) {
    next();
    return;
  }
  response.status(400).end();
});
var activeServerApp;
var isRealtimeUpgrade = (request) => {
  try {
    return new URL(request.url ?? "/", REQUEST_URL_BASE).pathname === REALTIME_PATH && !VITE_HMR_PROTOCOLS.has(request.headers["sec-websocket-protocol"]?.toString() ?? "");
  } catch {
    return false;
  }
};
var logSocketError = (error) => {
  console.warn("[server] upgrade socket error", error);
};
var activateServerApp = (serverApp) => {
  if (activeServerApp && activeServerApp !== serverApp) {
    activeServerApp.realtime.close({ reason: "code changed" });
  }
  activeServerApp = serverApp;
  return serverApp;
};
var escapeHtml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
var sendServerAppErrorPage = ({ editorOrigins }) => (error, request, response, next) => {
  if (response.headersSent || !request.accepts("html")) {
    next(error);
    return;
  }
  console.error(`[server] request failed: ${request.method} ${request.path}`, error);
  const detail = error instanceof Error ? error.stack ?? error.message : String(error);
  const report = JSON.stringify({ type: "horizons-ssr-error", error: `SSR error on ${request.path}: ${detail}` }).replaceAll("<", "\\u003c");
  const reportScript = `const origin = location.ancestorOrigins?.[0] ?? (document.referrer ? new URL(document.referrer).origin : null);if (window.parent !== window && ${JSON.stringify(editorOrigins)}.includes(origin)) window.parent.postMessage(${report}, origin);`;
  response.status(500).type("html").send(
    `<!doctype html><html><head><meta charset="utf-8"><title>Server error</title></head><body><pre>${escapeHtml(detail)}</pre><script>${reportScript}</script></body></html>`
  );
};
var loadDevelopmentServerApp = async (vite) => {
  const serverApp = await vite.ssrLoadModule(serverAppEntry);
  return activateServerApp(serverApp);
};
var prebundleDependencies = async () => {
  process.env.MIMALLOC_PURGE_DELAY ??= "0";
  const child = spawn(process.execPath, [...process.execArgv, prebundleEntry], {
    // The child exits when this channel closes, so it never outlives this process.
    stdio: ["inherit", "inherit", "inherit", "ipc"],
    signal: AbortSignal.timeout(PREBUNDLE_TIMEOUT_MS)
  });
  try {
    const [code, signal] = await once(child, "exit");
    if (code !== 0) {
      console.warn(`[server] pre-bundling dependencies ${signal ? `was killed by ${signal}` : `exited with code ${code}`}; the dev server bundles them itself`);
    }
  } catch (error) {
    console.warn("[server] pre-bundling dependencies failed; the dev server bundles them itself", error);
  }
};
var listen = () => {
  httpServer.listen(port, host, () => {
    console.log(`[server] ${isDevelopment ? "development" : "production"} server listening on http://localhost:${port}`);
  });
};
var serveDevelopment = async () => {
  let markViteAttached = () => {
  };
  const viteAttached = new Promise((resolve) => {
    markViteAttached = resolve;
  });
  app.use((_request, _response, next) => {
    viteAttached.then(() => next());
  });
  listen();
  await prebundleDependencies();
  const { createServer: createViteServer } = await import("vite");
  const { ALLOWED_PARENT_ORIGINS: editorOrigins } = await Promise.resolve().then(() => (init_parent_frame(), parent_frame_exports));
  const vite = await createViteServer({
    root: appDirectory,
    // Vite's HMR socket shares this server; it only claims upgrades that carry its own subprotocol.
    server: { middlewareMode: true, ws: { server: httpServer } }
  });
  let reloadTimer;
  vite.watcher.on("all", () => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      loadDevelopmentServerApp(vite).catch((error) => {
        if (error instanceof Error) {
          vite.ssrFixStacktrace(error);
        }
        console.error("[server] reloading server/app.ts failed", error);
      });
    }, SERVER_APP_RELOAD_DELAY_MS);
  });
  app.use(vite.middlewares);
  app.use(async (request, response, next) => {
    try {
      const serverApp = await loadDevelopmentServerApp(vite);
      await serverApp.app(request, response, next);
    } catch (error) {
      if (error instanceof Error) {
        vite.ssrFixStacktrace(error);
      }
      next(error);
    }
  });
  app.use(sendServerAppErrorPage({ editorOrigins }));
  httpServer.on("upgrade", async (request, socket, head) => {
    if (!isRealtimeUpgrade(request)) {
      return;
    }
    try {
      const serverApp = await loadDevelopmentServerApp(vite);
      serverApp.realtime.handleUpgrade({ request, socket, head });
    } catch (error) {
      console.error("[server] realtime upgrade failed", error);
      socket.destroy();
    }
  });
  markViteAttached();
  return () => vite.close();
};
var serveProduction = async () => {
  const clientDirectory = path.join(buildDirectory, "client");
  const serverApp = activateServerApp(
    await import(pathToFileURL(path.join(buildDirectory, "server/index.js")).href)
  );
  app.use("/assets", express2.static(path.join(clientDirectory, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express2.static(clientDirectory, { maxAge: "1h" }));
  app.use(morgan("tiny"));
  app.use(serverApp.app);
  httpServer.on("upgrade", (request, socket, head) => {
    try {
      if (!serverApp.realtime.handleUpgrade({ request, socket, head })) {
        socket.on("error", logSocketError);
        socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      }
    } catch (error) {
      console.error("[server] realtime upgrade failed", error);
      socket.destroy();
    }
  });
  listen();
  return async () => {
  };
};
var closeDependencies = isDevelopment ? await serveDevelopment() : await serveProduction();
var shutdown = async () => {
  activeServerApp?.realtime.close({ reason: "server stopping" });
  httpServer.close();
  httpServer.closeAllConnections();
  await closeDependencies();
};
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    shutdown().catch(console.error);
  });
}
