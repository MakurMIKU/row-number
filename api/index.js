/**
 * 取号排队系统 v2 —— 单一功能表 + 等级 0/1/2
 * Node 原生 http，零依赖，可直接跑在 Vercel
 * 存储：配了 Vercel KV 用 KV，否则本地 .data/db.json
 */
'use strict';
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

/* ============ 配置（部署时在 Vercel 环境变量里改） ============ */
const ENV = process.env;
const ROOT_USER = ENV.ROOT_USER || 'root';
const ROOT_PASS = ENV.ROOT_PASS || '12345678';
const ADMIN_USER = ENV.ADMIN_USER || 'admin';
const ADMIN_PASS = ENV.ADMIN_PASS || 'admin888';
const SESSION_MINUTES = 30;
const TICKET_VALID_MINUTES = 120;
const COOKIE_NAME = 'mkq_sess';
const DB_FILE = ENV.DB_FILE || path.join(__dirname, '..', '.data', 'db.json');

/* ============ 存储层：有 KV 用 KV，没有就用本地文件 ============ */
let kvRest = null;
function getKv() {
  if (kvRest) return kvRest;
  const url = ENV.KV_REST_API_URL || ENV.UPSTASH_REDIS_REST_URL || '';
  const token = ENV.KV_REST_API_TOKEN || ENV.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) return null;
  kvRest = { url: url.replace(/\/$/, ''), token };
  return kvRest;
}
async function kvGet(key) {
  const k = getKv();
  if (!k) return null;
  const r = await fetch(k.url + '/get/' + encodeURIComponent(key), {
    headers: { Authorization: 'Bearer ' + k.token }
  });
  const j = await r.json();
  return j.result == null ? null : j.result;
}
async function kvSet(key, val) {
  const k = getKv();
  if (!k) return false;
  const r = await fetch(k.url + '/set/' + encodeURIComponent(key), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + k.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: val })
  });
  return r.ok;
}
async function kvDel(key) {
  const k = getKv();
  if (!k) return false;
  await fetch(k.url + '/del/' + encodeURIComponent(key), {
    method: 'POST', headers: { Authorization: 'Bearer ' + k.token }
  });
  return true;
}

const DEFAULT_DB = {
  accounts: {},
  tickets: {},
  seq: 0,
  settings: { host: '', secret: '', levelNames: { 0: '普通', 1: '优先', 2: 'VIP' } }
};
let mem = null;
function loadLocal() {
  if (mem) return mem;
  try {
    mem = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    mem = JSON.parse(JSON.stringify(DEFAULT_DB));
  }
  if (!mem.accounts) mem.accounts = {};
  if (!mem.tickets) mem.tickets = {};
  if (!mem.settings) mem.settings = JSON.parse(JSON.stringify(DEFAULT_DB.settings));
  return mem;
}
function saveLocal() {
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(mem, null, 2));
  } catch (e) {}
}
async function readDB() {
  if (getKv()) {
    const s = await kvGet('db');
    if (s) { try { return JSON.parse(s); } catch (e) {} }
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
  return loadLocal();
}
async function writeDB(db) {
  if (getKv()) { await kvSet('db', JSON.stringify(db)); return; }
  mem = db; saveLocal();
}

/* ============ 工具 ============ */
function now() { return Date.now(); }
function newId() { return crypto.randomBytes(9).toString('hex'); }
function hash(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function parseCookies(h) {
  const out = {};
  String(h || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function send(res, code, data, headers) {
  const body = JSON.stringify(data);
  res.writeHead(code, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(body);
}
function readBody(req) {
  return new Promise(resolve => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); }
    });
  });
}
function publicAccount(a) {
  return { user: a.user, level: a.level || 0, createdAt: a.createdAt, lastLoginAt: a.lastLoginAt || 0 };
}
function publicTicket(t, settings) {
  return {
    id: t.id, no: t.no, display: String(t.no).padStart(3, '0'),
    user: t.user, level: t.level || 0,
    state: t.state, createdAt: t.createdAt, expiresAt: t.expiresAt,
    calledAt: t.calledAt || 0, calledBy: t.calledBy || '', doneAt: t.doneAt || 0,
    host: settings.host || '', secret: settings.secret || ''
  };
}

/* ============ 会话 ============ */
const sessions = new Map(); // sid -> {user, role, exp}
function makeSession(user, role) {
  const sid = newId();
  sessions.set(sid, { user, role, exp: now() + SESSION_MINUTES * 60000 });
  return sid;
}
function getSession(req) {
  const c = parseCookies(req.headers.cookie);
  const sid = c[COOKIE_NAME];
  if (!sid) return null;
  const s = sessions.get(sid);
  if (!s) return null;
  if (s.exp < now()) { sessions.delete(sid); return null; }
  s.exp = now() + SESSION_MINUTES * 60000;
  return { sid, data: s };
}
function cookieHeader(sid) {
  return COOKIE_NAME + '=' + sid + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + (SESSION_MINUTES * 60);
}

/* ============ 业务 ============ */
function levelRank(u) {
  if (u === ROOT_USER) return 99;
  if (u === ADMIN_USER) return 98;
  return 0;
}
function canManage(ticketUser, sess) {
  if (!sess) return false;
  if (sess.data.user === ticketUser) return true;
  return levelRank(sess.data.user) >= 98;
}
function sweep(db) {
  const t = now();
  let changed = false;
  Object.keys(db.tickets).forEach(id => {
    const tk = db.tickets[id];
    if ((tk.state === 'waiting' || tk.state === 'called') && tk.expiresAt && tk.expiresAt < t) {
      tk.state = 'expired'; tk.doneAt = t; changed = true;
    }
  });
  return changed;
}
function nextNo(db, level) {
  db.seq = (db.seq || 0) + 1;
  const letter = String.fromCharCode(65 + (Number(level) || 0));
  return letter + db.seq;
}
function listTickets(db, me) {
  sweep(db);
  return Object.values(db.tickets)
    .filter(t => !me || t.user === me)
    .sort((a, b) => (b.level - a.level) || (a.createdAt - b.createdAt))
    .map(t => publicTicket(t, db.settings));
}

/* ============ 路由 ============ */
const routes = {
  'GET /api/status': async (req, res, ctx) => {
    const db = await readDB();
    const s = getSession(req);
    send(res, 200, {
      ok: true,
      me: s ? { user: s.data.user, isRoot: s.data.user === ROOT_USER, isAdmin: s.data.user === ADMIN_USER } : null,
      level: levelRank(s ? s.data.user : ''),
      count: Object.keys(db.accounts).length,
      storage: getKv() ? 'kv' : 'file'
    });
  },

  'POST /api/login': async (req, res, ctx) => {
    const b = await readBody(req);
    const user = String(b.user || '').trim();
    const pass = String(b.pass || '');
    if (!user || !pass) return send(res, 400, { err: '请输入账号和密码' });
    const db = await readDB();
    let level = null;
    if (user === ROOT_USER && pass === ROOT_PASS) level = 'root';
    else if (user === ADMIN_USER && pass === ADMIN_PASS) level = 'admin';
    else {
      const a = db.accounts[user];
      if (a && a.pass === hash(pass)) level = 'user';
    }
    if (!level) return send(res, 401, { err: '账号或密码错误' });
    if (level === 'user') {
      db.accounts[user].lastLoginAt = now();
      await writeDB(db);
    }
    const sid = makeSession(user, level);
    const acc = db.accounts[user];
    send(res, 200, {
      ok: true,
      user,
      role: level,
      level: level === 'root' ? 99 : level === 'admin' ? 98 : (acc ? acc.level : 0),
      account: acc ? publicAccount(acc) : null
    }, { 'Set-Cookie': cookieHeader(sid) });
  },

  'POST /api/logout': async (req, res) => {
    const s = getSession(req);
    if (s) sessions.delete(s.sid);
    send(res, 200, { ok: true }, {
      'Set-Cookie': COOKIE_NAME + '=; HttpOnly; Path=/; Max-Age=0'
    });
  },

  'GET /api/tickets': async (req, res) => {
    const db = await readDB();
    const s = getSession(req);
    const me = s && s.data.role === 'user' ? s.data.user : null;
    send(res, 200, { ok: true, list: listTickets(db, me), serverTime: now() });
  },

  'POST /api/tickets': async (req, res) => {
    const s = getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const db = await readDB();
    sweep(db);
    if (s.data.role === 'user') {
      const old = Object.values(db.tickets).filter(t => t.user === s.data.user && (t.state === 'waiting' || t.state === 'called'));
      if (old.length) return send(res, 409, { err: '您已有正在排队的号，请先完成或取消' });
    }
    const b = await readBody(req);
    const level = Math.max(0, Math.min(2, Number(b.level) || 0));
    const id = newId();
    const t = now();
    db.tickets[id] = {
      id, no: nextNo(db, level), user: s.data.user, level,
      state: 'waiting', createdAt: t, expiresAt: t + TICKET_VALID_MINUTES * 60000,
      calledAt: 0, calledBy: '', doneAt: 0
    };
    await writeDB(db);
    send(res, 200, { ok: true, ticket: publicTicket(db.tickets[id], db.settings) });
  },

  'POST /api/tickets/call': async (req, res) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    sweep(db);
    const b = await readBody(req);
    const list = Object.values(db.tickets).filter(t => t.state === 'waiting');
    if (!list.length) return send(res, 404, { err: '没有等待中的号' });
    list.sort((a, b2) => (b2.level - a.level) || (a.createdAt - b2.createdAt));
    const pick = list[0];
    pick.state = 'called'; pick.calledAt = now(); pick.calledBy = s.data.user;
    await writeDB(db);
    send(res, 200, { ok: true, ticket: publicTicket(pick, db.settings) });
  },

  'POST /api/tickets/:id/done': async (req, res, ctx) => {
    const s = getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const db = await readDB();
    const t = db.tickets[ctx.params.id];
    if (!t) return send(res, 404, { err: '号不存在' });
    if (!canManage(t.user, s)) return send(res, 403, { err: '无权限' });
    t.state = 'done'; t.doneAt = now();
    await writeDB(db);
    send(res, 200, { ok: true, ticket: publicTicket(t, db.settings) });
  },

  'POST /api/tickets/:id/cancel': async (req, res, ctx) => {
    const s = getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const db = await readDB();
    const t = db.tickets[ctx.params.id];
    if (!t) return send(res, 404, { err: '号不存在' });
    if (!canManage(t.user, s)) return send(res, 403, { err: '无权限' });
    t.state = 'canceled'; t.doneAt = now();
    await writeDB(db);
    send(res, 200, { ok: true, ticket: publicTicket(t, db.settings) });
  },

  'GET /api/accounts': async (req, res) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    send(res, 200, {
      ok: true,
      list: Object.values(db.accounts).map(publicAccount)
        .sort((a, b) => a.createdAt - b.createdAt)
    });
  },

  'POST /api/accounts': async (req, res) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const b = await readBody(req);
    const user = String(b.user || '').trim();
    const pass = String(b.pass || '');
    const level = Math.max(0, Math.min(2, Number(b.level) || 0));
    if (!user || !pass) return send(res, 400, { err: '账号和密码不能为空' });
    if (pass.length < 6) return send(res, 400, { err: '密码至少 6 位' });
    if (user === ROOT_USER || user === ADMIN_USER) return send(res, 400, { err: '该账号已保留' });
    const db = await readDB();
    if (db.accounts[user]) return send(res, 409, { err: '账号已存在' });
    db.accounts[user] = {
      user, pass: hash(pass), level,
      createdAt: now(), lastLoginAt: 0, createdBy: s.data.user
    };
    await writeDB(db);
    send(res, 200, { ok: true, account: publicAccount(db.accounts[user]) });
  },

  'POST /api/accounts/:user/reset': async (req, res, ctx) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const b = await readBody(req);
    const pass = String(b.pass || '');
    if (pass.length < 6) return send(res, 400, { err: '密码至少 6 位' });
    const db = await readDB();
    const a = db.accounts[decodeURIComponent(ctx.params.user)];
    if (!a) return send(res, 404, { err: '账号不存在' });
    a.pass = hash(pass);
    await writeDB(db);
    send(res, 200, { ok: true });
  },

  'DELETE /api/accounts/:user': async (req, res, ctx) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    const u = decodeURIComponent(ctx.params.user);
    if (!db.accounts[u]) return send(res, 404, { err: '账号不存在' });
    delete db.accounts[u];
    Object.values(db.tickets).forEach(t => {
      if (t.user === u && (t.state === 'waiting' || t.state === 'called')) {
        t.state = 'canceled'; t.doneAt = now();
      }
    });
    await writeDB(db);
    send(res, 200, { ok: true });
  },

  'GET /api/settings': async (req, res) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    send(res, 200, { ok: true, settings: db.settings });
  },

  'POST /api/settings': async (req, res) => {
    const s = getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const b = await readBody(req);
    const db = await readDB();
    if (typeof b.host === 'string') db.settings.host = b.host.slice(0, 200);
    if (typeof b.secret === 'string') db.settings.secret = b.secret.slice(0, 200);
    if (b.levelNames && typeof b.levelNames === 'object') {
      [0, 1, 2].forEach(k => {
        if (typeof b.levelNames[k] === 'string' && b.levelNames[k].trim()) {
          db.settings.levelNames[k] = b.levelNames[k].trim().slice(0, 20);
        }
      });
    }
    await writeDB(db);
    send(res, 200, { ok: true, settings: db.settings });
  },

  'GET /api/export': async (req, res) => {
    const s = getSession(req);
    if (!s || s.data.user !== ROOT_USER) return send(res, 403, { err: '仅 root 可导出' });
    const db = await readDB();
    send(res, 200, {
      ok: true,
      exportedAt: new Date().toISOString(),
      accounts: Object.values(db.accounts).map(a => ({
        user: a.user, level: a.level, createdAt: a.createdAt
      })),
      tickets: Object.values(db.tickets).map(t => ({
        no: t.no, user: t.user, level: t.level, state: t.state,
        createdAt: new Date(t.createdAt).toLocaleString('zh-CN'),
        doneAt: t.doneAt ? new Date(t.doneAt).toLocaleString('zh-CN') : ''
      }))
    });
  }
};

/* ============ Vercel / 本地入口 ============ */
function matchRoute(method, url) {
  const p = url.split('?')[0];
  for (const key of Object.keys(routes)) {
    const [m, tpl] = key.split(' ');
    if (m !== method) continue;
    const rp = [];
    const re = new RegExp('^' + tpl.replace(/:([A-Za-z0-9_]+)/g, (_, k) => { rp.push(k); return '([^/]+)'; }) + '$');
    const mt = p.match(re);
    if (mt) {
      const params = {};
      rp.forEach((k, i) => params[k] = decodeURIComponent(mt[i + 1]));
      return { handler: routes[key], params };
    }
  }
  return null;
}

async function handle(req, res) {
  const r = matchRoute(req.method, req.url || '/');
  if (!r) return send(res, 404, { err: '接口不存在', path: req.url });
  try {
    await r.handler(req, res, { params: r.params, db: null });
  } catch (e) {
    send(res, 500, { err: '服务器错误', msg: String(e && e.message || e) });
  }
}

module.exports = (req, res) => handle(req, res);

if (require.main === module) {
  const srv = http.createServer((req, res) => {
    if ((req.url || '').startsWith('/api/')) return handle(req, res);
    // 本地开发：返回 public/index.html
    const file = path.join(__dirname, '..', 'public', 'index.html');
    try {
      const html = fs.readFileSync(file);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch (e) {
      res.writeHead(404); res.end('index.html not found');
    }
  });
  srv.listen(3000, () => console.log('http://localhost:3000'));
}
