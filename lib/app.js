'use strict';
/* 取号排队 · 核心逻辑（与平台无关，只依赖 Node 的 req/res 形态）
   存储默认使用 Netlify Blobs（部署后自带、无需额外账号）；
   本地直接运行时自动降级为 .data/db.json，方便预览与调试。 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');   /* 仅用于 OAUTH_*_TOKEN_URL 指向本地假厂商时自测 */

const ENV = process.env;
const ROOT_USER = ENV.ROOT_USER || 'root';
const ROOT_PASS = ENV.ROOT_PASS || '12345678';
/* 没设 JWT_SECRET 时由 ROOT_PASS 派生一个稳定密钥，避免每次冷启动把所有人踢下线 */
const SECRET = ENV.JWT_SECRET || crypto.createHash('sha256').update('row-number|' + ROOT_PASS).digest('hex');
const COOKIE = 'mkq_sess';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
/* 队列号只在管理员清空/消号/移除或本人取消时才离开队列；
   设 1 年只是给 sweep 留个兜底，避免"断开连接一阵就被踢"的观感。JSON 可安全序列化。 */
const TICKET_MS = 365 * 24 * 60 * 60 * 1000;
const VER = 'v2.21.45-clientmail';
const LV = { VISITOR: 0, USER: 1, ADMIN: 2, ROOT: 3 };

const now = () => Date.now();
const newId = () => crypto.randomBytes(9).toString('hex');
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------------- 存储层 ---------------- */
const BLOB_KEY = 'db';
const FILE = path.join(__dirname, '..', '.data', 'db.json');
let store = null; // null=未探测 / 对象=Blobs / false=本地文件模式

function blob() {
  if (store !== null) return store;
  try { store = require('@netlify/blobs').getStore('row-number'); }
  catch (e) { store = false; }
  return store;
}
function def() {
  return {
    accounts: {}, tickets: {}, keys: {}, revoked: {}, seq: 0, open: true, notice: '', rootVer: 1,
    /* call：全局叫号信号槽（队首消费即复位）；pending：单账号单待弹窗值，互斥；feedback：叫号反馈槽 */
    call: null, pending: {}, feedback: null,
    /* APP 壳专用：持久事件流，供原生前台服务在 WebView 被冻结时拉取 */
    appEvents: {},
    /* 公告板：扁平节点表，parent 指向所属分区（''=公告主页），kind 为 dir/txt */
    boards: {},
    /* 头像只留「有无」标记，图片字节存独立 blob，主库不膨胀 */
    avatars: {}
  };
}
function norm(d) {
  const o = Object.assign(def(), d || {});
  for (const k of ['accounts', 'tickets', 'keys', 'revoked', 'pending', 'appEvents', 'boards', 'avatars', 'oauthBind', 'oauthUnion', 'qqInfo']) if (!o[k] || typeof o[k] !== 'object') o[k] = {};
  if (!Number.isFinite(o.seq)) o.seq = 0;
  if (!Number.isFinite(o.rootVer)) o.rootVer = 1;
  if (!o.call || typeof o.call !== 'object') o.call = null;
  if (!o.feedback || typeof o.feedback !== 'object') o.feedback = null;
  o.open = o.open !== false;
  o.notice = String(o.notice || '');
  return o;
}
function fileRead() {
  try { return norm(JSON.parse(fs.readFileSync(FILE, 'utf8'))); }
  catch (e) { return def(); }
}
function fileWrite(d) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(d));
}
async function read() {
  const s = blob();
  if (s) {
    const txt = await s.get(BLOB_KEY);
    if (txt) return norm(JSON.parse(txt));
    /* 首次运行：允许用 DB_SEED（旧站导出的 JSON 字符串）或本地文件做种子 */
    let seed = def();
    try { if (ENV.DB_SEED) seed = JSON.parse(ENV.DB_SEED); else seed = fileRead(); } catch (e) { /* 用空库 */ }
    seed = norm(seed);
    /* 兼容旧版数据：账号自带的秘钥回填 bound，避免被别人拿去注册 */
    for (const [u, acc] of Object.entries(seed.accounts)) {
      if (acc && acc.key) { const k = Object.values(seed.keys).find(x => x.code === acc.key.code); if (k) k.bound = u; }
    }
    await s.set(BLOB_KEY, JSON.stringify(seed));
    return seed;
  }
  return fileRead();
}
async function write(d) {
  const s = blob();
  if (s) { await s.set(BLOB_KEY, JSON.stringify(d)); return; }
  fileWrite(d);
}
function sweepRevoked(db) {
  for (const [sid, exp] of Object.entries(db.revoked || {})) if (exp < now()) delete db.revoked[sid];
}
/* 同一实例内把「读-改-写」串行化，避免并发请求互相覆盖（跨实例仍无分布式锁） */
let chain = Promise.resolve();
function mutate(fn) {
  const run = chain.then(async () => {
    const db = await read();
    const out = await fn(db);
    sweepRevoked(db);
    await write(db);
    return out;
  });
  chain = run.catch(() => {});
  return run;
}

/* ---------------- 通用工具 ---------------- */
class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
const fail = (s, m) => { throw new HttpError(s, m); };

function send(res, code, data, headers) {
  if (res.headersSent || res.writableEnded) return;
  const b = JSON.stringify(data);
  const sc = headers && (headers['Set-Cookie'] || headers['set-cookie']);
  if (sc) res.setHeader('Set-Cookie', Array.isArray(sc) ? sc.map(String) : String(sc));
  res.writeHead(code, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(b),
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(b);
}
function body(req) {
  return new Promise(ok => {
    let b = '', done = false;
    const end = () => { if (done) return; done = true; try { ok(JSON.parse(b || '{}')); } catch (e) { ok({}); } };
    req.on('data', c => {
      if (done) return;
      b += c;
      if (b.length > 1e6) { end(); return; } // 超限直接按空体结束，不挂起请求
    });
    req.on('end', end);
  });
}
function cookie(req) {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i < 1) return;
    try { o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); } catch (e) { /* 忽略坏 cookie */ }
  });
  return o;
}
const valUser = u => /^[A-Za-z0-9_]{3,20}$/.test(u);
const valPass = p => typeof p === 'string' && p.length >= 6 && p.length <= 64;

function b64u(b) {
  return (Buffer.isBuffer(b) ? b : Buffer.from(String(b), 'utf8'))
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function u64u(s) { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
const mac = d => crypto.createHmac('sha256', SECRET).update(d).digest();
function sign(u, ver) {
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64u(JSON.stringify({ u, v: ver || 1, sid: newId(), exp: now() + SESSION_MS }));
  return h + '.' + p + '.' + b64u(mac(h + '.' + p));
}
function verify(t) {
  try {
    const [h, p, s] = String(t || '').split('.');
    if (!h || !p || !s) return null;
    const x = mac(h + '.' + p), y = u64u(s);
    if (x.length !== y.length || !crypto.timingSafeEqual(x, y)) return null;
    const c = JSON.parse(u64u(p).toString('utf8'));
    if (!c.u || !Number.isFinite(c.exp) || c.exp < now()) return null;
    return c;
  } catch (e) { return null; }
}
function loginCookie(tok) {
  return COOKIE + '=' + tok + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + Math.floor(SESSION_MS / 1000);
}
const clearCookie = COOKIE + '=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';

/* ---------------- 账号与权限 ---------------- */
const ROOT_BASE = { user: null, pass: null, level: LV.ROOT, name: 'ROOT', createdAt: 0, lastLoginAt: 0, disabled: false, isRoot: true, key: null, ver: 1 };
function find(db, name) {
  if (name === ROOT_USER) return Object.assign({}, ROOT_BASE,
    { user: ROOT_USER, pass: ROOT_PASS, ver: db.rootVer || 1,
      prefix: db.rootPrefix || null, email: db.rootEmail || null });
  return db.accounts[name] || null;
}
const verOf = a => a ? (a.ver || 1) : 0;
function bumpUser(db, user) {
  if (user === ROOT_USER) { db.rootVer = (db.rootVer || 1) + 1; return db.rootVer; }
  const a = db.accounts[user];
  if (!a) return 0;
  a.ver = (a.ver || 1) + 1;
  return a.ver;
}
function identity(a, withSecret) {
  if (!a) return { user: null, name: null, prefix: null, level: LV.VISITOR, disabled: false, isRoot: false, ver: 0 };
  const o = { user: a.user, name: a.name || null, prefix: a.prefix || null,
    qq: null, email: a.email || null,
    level: a.isRoot ? LV.ROOT : a.level, disabled: !!a.disabled, isRoot: !!a.isRoot, ver: verOf(a) };
  if (withSecret) { const p = pub(a); o.pass = p.pass; o.key = p.key; o.keyUsed = p.keyUsed; }
  return o;
}
function me(db, req) {
  const c = verify(cookie(req)[COOKIE]);
  if (!c) return null;
  const a = find(db, c.u);
  if (!a || a.disabled || verOf(a) !== c.v) return null;
  if (c.sid && db.revoked && db.revoked[c.sid]) return null; // 单设备登出黑名单
  return a;
}
async function need(req, min) {
  const db = await read();
  const a = me(db, req);
  if (!a) fail(401, '请先登录');
  if (a.disabled) fail(403, '账号已禁用');
  if (min && (a.isRoot ? LV.ROOT : a.level) < min) fail(403, '无权限');
  return { db, a };
}
const lvl = a => a.isRoot ? LV.ROOT : a.level;
function canManage(actor, target) {
  if (!target || target.isRoot) return false;
  if (actor.isRoot) return target.level < LV.ROOT;
  return lvl(actor) >= LV.ADMIN && target.level === LV.USER;
}
function pub(a) {
  return {
    user: a.user, name: a.name || null, prefix: a.prefix || null, email: a.email || null,
    level: lvl(a), isRoot: !!a.isRoot, disabled: !!a.disabled,
    createdAt: a.createdAt || 0, lastLoginAt: a.lastLoginAt || 0,
    pass: a.pass, key: a.key && !a.key.used ? a.key.code : null, keyUsed: !!(a.key && a.key.used)
  };
}
function genKey() {
  return 'PP-' + crypto.randomBytes(4).toString('hex').toUpperCase() + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}
/* 秘钥统一按大写比对；注册/查重/解绑都走同一套，避免大小写不一致留下的幽灵秘钥 */
const keyEq = (a, b) => String(a || '').toUpperCase() === String(b || '').toUpperCase();
function hasKey(db, code) { return Object.values(db.keys).some(k => keyEq(k.code, code)); }
function findKey(db, code) { return Object.values(db.keys).find(k => keyEq(k.code, code)) || null; }
function newKeyCode(db, tag) {
  for (let i = 0; i < 30; i++) {
    const a = tag || crypto.randomBytes(4).toString('hex').toUpperCase();
    const c = 'PP-' + a + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    if (!hasKey(db, c)) return c;
  }
  return null;
}
/* 删除秘钥时同步清掉账号侧的引用，账号会显示「（无）」 */
function unlinkKey(db, k) {
  if (!k) return;
  for (const acc of Object.values(db.accounts)) {
    if (acc && acc.key && keyEq(acc.key.code, k.code)) acc.key = null;
  }
  delete db.keys[k.id];
}
/* 删除账户后的被动清理：绑定过、被其使用过的秘钥一并回收 */
function purgeUserKeys(db, u) {
  for (const k of Object.values(db.keys)) {
    if (k.bound === u || k.usedBy === u) delete db.keys[k.id];
  }
}

/* ---- 信号槽级联清理：任何离队动作都必须先清槽，再写回执 ----
   清掉该账号的「已叫号」值、指向它的反馈槽、以及相关的全局叫号槽，
   否则会出现「人已离队还弹叫号」「管理员弹是否消号却误消新队首」等幽灵提醒。 */
/* 回收某账号的待发事件（可选限定类型），避免已被消费/已离队的信号又被 APP 拉响一次 */
function dropEvents(db, u, type) {
  if (!u) return;
  for (const [id, e] of Object.entries(db.appEvents)) if (e.user === u && (!type || e.type === type)) delete db.appEvents[id];
}
function purgeSignals(db, u) {
  if (!u) return;
  if (db.pending) delete db.pending[u];
  if (db.feedback && db.feedback.user === u) clearFeedback(db);
  if (db.call && db.call.user === u) db.call = null;
  /* 待发事件一并回收：人已离队，不该再被 APP 后台服务拉去响铃 */
  dropEvents(db, u);
}
/* 反馈槽是给「点提醒下一个的那个人」的：谁叫号，就只提醒谁。
   APP 壳同一条规则：emit 只写进 by 的事件流，别的管理员拉不到。 */
function emitCaller(db, by, payload) { emit(db, by || ROOT_USER, 'feedback', payload); }
/* 反馈槽撤销时，级联回收发给叫号人的那条待发事件，避免幽灵弹窗 */
function clearFeedback(db) {
  if (!db.feedback) return;
  dropEvents(db, db.feedback.by || ROOT_USER, 'feedback');
  db.feedback = null;
}
/* APP 壳专用：把每次信号变化落成一条可拉取的持久事件。
   网页轮询被 WebView 冻结时，原生前台服务靠它照样能拿到叫号。 */
const APP_EVENT_MS = 7 * 24 * 60 * 60 * 1000;
function emit(db, user, type, payload) {
  if (!user) return;
  const id = newId();
  db.appEvents[id] = { id, user, type, at: now(), payload: payload || {} };
  const es = Object.values(db.appEvents).sort((a, b) => a.at - b.at);
  let over = Math.max(0, es.length - 200);
  for (const e of es) {
    if (e.at + APP_EVENT_MS < now() || over > 0) { delete db.appEvents[e.id]; if (over > 0) over--; }
  }
}
/* 单一真源：一个账号最多挂一个待弹窗值，回执优先于任何叫号类值 */
function setPending(db, u, type, by, extra) {
  purgeSignals(db, u);                       // ① 先清槽（含待发事件）
  db.pending[u] = { type, by, at: now() };  // ② 再写回执
  emit(db, u, 'pending', { kind: type, by, no: (extra && extra.no) || null }); // ③ 落到 APP 事件流
  return db.pending[u];
}

/* ---------------- 队列 ---------------- */
function sweep(db) {
  const t = now();
  Object.values(db.tickets).forEach(x => {
    if (x.state === 'waiting' && x.expiresAt < t) { x.state = 'expired'; x.doneAt = t; }
  });
}
/* 显示号 = 按排队时间排出来的动态位次（001 消号后 002 变 001），
   id 是票的稳定标识，只用于定位、不显示，避免号码浮动后误伤别人。 */
function qList(db) {
  return Object.entries(db.tickets)
    .map(([id, x]) => ({ id, x }))
    .filter(o => o.x.state === 'waiting' && o.x.expiresAt >= now())
    .sort((a, b) => a.x.createdAt - b.x.createdAt || a.id.localeCompare(b.id))
    .map((o, i) => ({ id: o.id, no: String(i + 1).padStart(3, '0'), pos: i + 1, user: o.x.user, at: o.x.createdAt }));
}
function ticketByNo(db, no) {
  const s = String(no || '').trim(), q = qList(db);
  const hit = q.find(x => x.no === s.padStart(3, '0') || String(x.pos) === s);
  return hit ? (db.tickets[hit.id] || null) : null;
}

/* ---------------- 路由 ---------------- */
const R = {};

/* ---------------- 更新清单同源代理 ----------------
   仓库 update.txt 仍是唯一真源，但国内用户不必直连 raw / 公共 CDN：
   服务端（境外，拉 raw 无障碍）代拉一次，前端只跟自己这个已可达的域通信。
   3s 内存缓存只为防抖；发版改完 txt 最多 3 秒生效。 */
const UPDATE_RAW = 'https://raw.githubusercontent.com/MakurMIKU/row-number/main/update.txt';
let updCache = { at: 0, text: '' };
function pullUpdateTxt() {
  return new Promise((resolve, reject) => {
    const rq = https.get(UPDATE_RAW, {
      headers: { 'User-Agent': 'row-number-update/1', 'Cache-Control': 'no-cache' }
    }, r => {
      if (r.statusCode !== 200) { r.resume(); reject(new Error('HTTP ' + r.statusCode)); return; }
      let t = '';
      r.setEncoding('utf8');
      r.on('data', c => { if (t.length < 40000) t += c; });
      r.on('end', () => /version\s*=/i.test(t) ? resolve(t) : reject(new Error('bad manifest')));
    });
    rq.setTimeout(5000, () => rq.destroy(new Error('timeout')));
    rq.on('error', reject);
  });
}
function sendText(res, code, text) {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(code, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(text);
}
R['GET /update'] = async (req, res) => {
  const t = now();
  if (!updCache.text || t - updCache.at > 3000) {
    try { updCache = { at: t, text: await pullUpdateTxt() }; }
    catch (e) { return sendText(res, 502, ''); }
  }
  return sendText(res, 200, updCache.text);
};

/* ---------------- APK 同源代理 ----------------
   手机连 GitHub Release 的 302 签名域常被墙；服务端在境外代拉一次，
   手机只连自己这个已可达的域。整包仅约 300KB，中转与缓存成本可忽略。
   字节原样透传，sha256 与仓库附件一致，动态校验不受影响。 */
let apkCache = { at: 0, url: '', buf: null, sha: '' };
function httpsBuffer(url, redirects) {
  return new Promise((resolve, reject) => {
    const rq = https.get(url, {
      headers: { 'User-Agent': 'row-number-apk/1', 'Accept': '*/*', 'Cache-Control': 'no-cache' }
    }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.resume();
        if (redirects >= 6) return reject(new Error('too many redirects'));
        let n;
        try { n = new URL(r.headers.location, url).toString(); }
        catch (e) { return reject(new Error('bad redirect')); }
        return httpsBuffer(n, redirects + 1).then(resolve, reject);
      }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error('HTTP ' + r.statusCode)); }
      const cs = []; let len = 0;
      r.on('data', c => {
        len += c.length;
        if (len > 16 * 1024 * 1024) { rq.destroy(new Error('apk too large')); return; }
        cs.push(c);
      });
      r.on('end', () => {
        const b = Buffer.concat(cs);
        if (b.length < 1000) return reject(new Error('bad apk'));
        resolve(b);
      });
    });
    rq.setTimeout(8000, () => rq.destroy(new Error('timeout')));
    rq.on('error', reject);
  });
}
function apkUrlFromManifest() {
  const t = updCache.text || '';
  const m = t.match(/^\s*url\s*=\s*(.+?)\s*$/im);
  return m ? m[1].replace(/\ufeff/g, '').trim() : '';
}
function sendApk(res, buf, sha) {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Length': buf.length,
    'X-Apk-Sha256': sha,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(buf);
}
R['GET /apk'] = async (req, res) => {
  const t = now();
  /* 清单必须先到：apkSha256 是本次下载的唯一权威，缓存不能按纯时间复用。
     旧写法 60 秒无条件返回缓存，发版后会持续给出上一版整包，被动态校验判整包校验不符。 */
  if (!updCache.text || t - updCache.at > 3000) {
    try { updCache = { at: t, text: await pullUpdateTxt() }; }
    catch (e) { return sendText(res, 502, ''); }
  }
  const u = apkUrlFromManifest();
  if (!u) return sendText(res, 502, '');
  const mm = updCache.text.match(/^\s*apkSha256\s*=\s*(.+?)\s*$/im);
  const want = ((mm && mm[1]) || '').replace(/\ufeff/g, '').replace(/;/g, '').trim().toLowerCase();
  const shaOf = b => crypto.createHash('sha256').update(b).digest('hex');
  /* 缓存按清单 apkSha256 绑定：清单一换立刻失效，不再返回旧包 */
  if (apkCache.buf && t - apkCache.at < 60000 && (!want || apkCache.sha === want)) {
    return sendApk(res, apkCache.buf, apkCache.sha);
  }
  /* raw 主链偶发不可达：先试清单 url 两次，再切仓库镜像；每个候选都按 apkSha256 验收 */
  const mirror = 'https://cdn.jsdelivr.net/gh/MakurMIKU/row-number@main/QH.apk';
  let buf = null;
  for (const src of [u, u, mirror]) {
    try {
      const b = await httpsBuffer(src, 0);
      if (b && b.length && (!want || shaOf(b) === want)) { buf = b; break; }
    } catch (e) { }
  }
  /* 宁可返回 502 让手机自动切下一个下载源，也绝不把不对的整包当成更新包发出去 */
  if (!buf) return sendText(res, 502, '');
  apkCache = { at: now(), url: u, buf: buf, sha: shaOf(buf) };
  return sendApk(res, buf, apkCache.sha);
};

R['GET /status'] = async (req, res) => {
  const db = await read(), a = me(db, req), q = qList(db);
  const okUser = a && !a.disabled && lvl(a) >= LV.USER;
  const isHead = okUser && q.length && q[0].user === a.user;
  return send(res, 200, {
    ok: true, ver: VER, storage: blob() ? 'netlify-blobs' : 'file',
    open: db.open, notice: db.notice, auth: identity(a, !!okUser),
    queue: q.map(t => ({ no: t.no, pos: t.pos, user: t.user,
      prefix: (db.accounts[t.user] && db.accounts[t.user].prefix) || null,
      at: t.at, mine: !!(okUser && t.user === a.user) })),
    my: (() => { const t = okUser ? q.find(x => x.user === a.user) : null;
      return t ? { no: t.no, pos: t.pos, user: t.user,
        prefix: (db.accounts[t.user] && db.accounts[t.user].prefix) || null, at: t.at } : null; })(),
    call: isHead ? (db.call || null) : null,                       // 全局叫号信号槽，只给当前队首
    pending: okUser ? (db.pending[a.user] || null) : null,         // 单账号单待弹窗值（互斥）
    feedback: (a && lvl(a) >= LV.ADMIN && db.feedback && db.feedback.by === a.user) ? (db.feedback || null) : null,
    appSync: true   // 宣告后端支持 /app/sync，APP 壳据此切换事件流驱动
  });
};
R['GET /me'] = async (req, res) => {
  const { db, a } = await need(req, LV.USER);
  return send(res, 200, Object.assign({ ok: true }, identity(a),
    { pass: a.pass, key: pub(a).key, keyUsed: pub(a).keyUsed,
      avatar: !!(db.avatars && db.avatars[a.user]),
      avatarAt: (db.avatars && db.avatars[a.user]) || 0, email: a.email || null,
      qq: qqInfoOf(db, a.user) }));
};
R['POST /login'] = async (req, res) => {
  const b = await body(req), db = await read();
  const a = find(db, String(b.user || b.username || '').trim());
  if (!a || a.pass !== String(b.pass || b.password || '')) fail(401, '账号或密码错误');
  if (a.disabled) fail(403, '账号已禁用');
  await mutate(async d => {
    if (!a.isRoot && d.accounts[a.user]) {
      const x = d.accounts[a.user];
      x.lastLoginAt = now();
      if (x.key) {
        x.key.used = true;
        const k = findKey(d, x.key.code);
        if (k && !k.used) { k.used = true; k.usedBy = x.user; k.usedAt = now(); }
      }
    }
  });
  return send(res, 200, { ok: true, auth: identity(a, true) }, { 'Set-Cookie': loginCookie(sign(a.user, verOf(a))) });
};
R['POST /logout'] = async (req, res) => {
  const c = verify(cookie(req)[COOKIE]);
  if (c && c.sid) await mutate(async d => { d.revoked = d.revoked || {}; d.revoked[c.sid] = c.exp; }); // 只作废旧设备，不踢其它会话
  return send(res, 200, { ok: true, auth: identity(null) }, { 'Set-Cookie': clearCookie });
};
R['POST /register'] = async (req, res) => {
  const b = await body(req);
  const u = String(b.user || b.username || '').trim(), p = String(b.pass || b.password || ''), k = String(b.key || '').trim().toUpperCase();
  if (!valUser(u) || !valPass(p) || !k) fail(400, '请完整填写');
  if (u === ROOT_USER) fail(409, '账号已存在');
  const out = await mutate(async db => {
    if (db.accounts[u]) fail(409, '账号已存在');
    const key = Object.values(db.keys).find(x => !x.bound && String(x.code).toUpperCase() === k);
    if (!key || key.used) {
      const acc = Object.values(db.accounts).find(x => x.key && x.key.code.toUpperCase() === k);
      fail(400, acc ? '该秘钥已被 ' + acc.user + ' 使用' : '秘钥无效');
    }
    key.used = true; key.usedBy = u; key.usedAt = now();
    db.accounts[u] = {
      user: u, pass: p, level: LV.USER, name: null, createdAt: now(), lastLoginAt: now(),
      disabled: false, ver: 1, key: { code: key.code, used: true }
    };
    return { tok: sign(u, 1), a: db.accounts[u] };
  });
  return send(res, 200, { ok: true, auth: identity(out.a, true) }, { 'Set-Cookie': loginCookie(out.tok) });
};
R['POST /chpass'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  if (a.isRoot) fail(400, 'ROOT 密码请在服务器环境变量 ROOT_PASS 中修改并重新部署');
  if (a.pass !== String(b.old || '')) fail(400, '旧密码错误');
  const np = String(b.pass || b.new || '');
  if (!valPass(np)) fail(400, '新密码至少 6 位');
  const v = await mutate(async d => { d.accounts[a.user].pass = np; return bumpUser(d, a.user); });
  return send(res, 200, { ok: true, auth: identity(a, true) }, { 'Set-Cookie': loginCookie(sign(a.user, v)) });
};

/* ---- 账号管理 ---- */
R['GET /admin/users'] = async (req, res) => {
  const { db, a } = await need(req, LV.ADMIN);
  const list = Object.values(db.accounts).filter(u => a.isRoot || u.level < lvl(a) || u.user === a.user).map(pub);
  return send(res, 200, { ok: true, list });
};
R['GET /admin/keys'] = async (req, res) => {
  const { db, a } = await need(req, LV.ADMIN);
  const list = Object.values(db.keys).sort((x, y) => y.at - x.at)
    .filter(k => a.isRoot || k.by === a.user || !k.used)
    .map(k => ({ id: k.id, code: k.code, used: !!k.used, bound: k.bound || null, usedBy: k.usedBy || null, by: k.by, at: k.at, canDel: a.isRoot || (!k.used && !k.bound && k.by === a.user) }));
  return send(res, 200, { ok: true, list });
};
R['POST /admin/create'] = async (req, res) => {
  await need(req, LV.ROOT);
  const b = await body(req), u = String(b.user || '').trim(), p = String(b.pass || ''), lv = Number(b.level);
  if (!valUser(u)) fail(400, '用户名需 3-20 位字母/数字/下划线');
  if (!valPass(p)) fail(400, '密码至少 6 位');
  if (![1, 2].includes(lv)) fail(400, '权限等级只能选 1 或 2');
  if (u === ROOT_USER) fail(409, '账号已存在');
  const out = await mutate(async db => {
    if (db.accounts[u]) fail(409, '账号已存在');
    const id = newId(), code = newKeyCode(db, '');
    if (!code) fail(500, '秘钥生成失败，请重试');
    db.keys[id] = { id, code, used: false, bound: u, by: ROOT_USER, at: now() };
    db.accounts[u] = {
      user: u, pass: p, level: lv, name: null, createdAt: now(), lastLoginAt: 0,
      disabled: false, ver: 1, key: { code, used: false }
    };
    return db.accounts[u];
  });
  return send(res, 200, { ok: true, account: pub(out) });
};
R['POST /admin/setrole'] = async (req, res) => {
  const { a } = await need(req, LV.ROOT), b = await body(req);
  const u = String(b.user || ''), lv = Number(b.level !== undefined ? b.level : b.role);
  if (u === a.user) fail(400, '不能修改自己的权限');
  if (![1, 2].includes(lv)) fail(400, '权限只能是普通用户或管理员');
  await mutate(async db => { const t = db.accounts[u]; if (!t) fail(404, '账号不存在'); t.level = lv; });
  return send(res, 200, { ok: true, level: lv });
};
R['POST /admin/rekey'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req), u = String(b.user || '');
  const out = await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    const old = t.key && findKey(db, t.key.code);
    if (old) unlinkKey(db, old); // 旧秘钥直接回收，不留「__revoked__」幽灵
    const code = newKeyCode(db, '');
    if (!code) fail(500, '秘钥生成失败，请重试');
    const id = newId();
    db.keys[id] = { id, code, used: true, bound: u, usedBy: u, usedAt: now(), by: a.user, at: now() };
    t.key = { code, used: true };
    return code;
  });
  return send(res, 200, { ok: true, key: { code: out } });
};
R['POST /admin/toggleuser'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req), u = String(b.user || '');
  const out = await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    t.disabled = !t.disabled;
    if (t.disabled) bumpUser(db, u);
    return t.disabled;
  });
  return send(res, 200, { ok: true, disabled: out });
};
R['POST /admin/setname'] = async (req, res) => {
  const { a } = await need(req, LV.ROOT), b = await body(req), u = String(b.user || '');
  await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    t.name = String(b.name || '').trim().slice(0, 20) || null;
  });
  return send(res, 200, { ok: true });
};
R['POST /admin/resetpass'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  const u = String(b.user || ''), p = String(b.pass || '');
  if (!valPass(p)) fail(400, '密码至少 6 位');
  await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    t.pass = p; bumpUser(db, u);
  });
  return send(res, 200, { ok: true });
};
R['POST /admin/deluser'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  const u = String(b.user || ''), p = String(b.pass || '');
  await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    if (t.pass !== p) fail(400, '对方密码错误');
    delete db.accounts[u];
    purgeUserKeys(db, u);
    purgeSignals(db, u); // 删账户也是离队，清掉已叫号值/反馈槽/叫号槽，不留幽灵提醒
    Object.values(db.tickets).forEach(x => { if (x.user === u && x.state === 'waiting') { x.state = 'canceled'; x.doneAt = now(); } });
  });
  return send(res, 200, { ok: true });
};
R['POST /admin/genkey'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN);
  const out = await mutate(async db => {
    const code = newKeyCode(db, '');
    if (!code) fail(500, '秘钥生成失败，请重试');
    const id = newId();
    db.keys[id] = { id, code, used: false, by: a.user, at: now() };
    return db.keys[id];
  });
  return send(res, 200, { ok: true, key: { id: out.id, code: out.code } });
};
/* 管理员及以上：输入 xxx，生成 PP-XXX-随机数，全库查重（含已启用/已绑定） */
R['POST /admin/customkey'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  const tag = String(b.tag || '').trim().toUpperCase();
  if (!/^[A-Z0-9_]{1,20}$/.test(tag)) fail(400, '自定义段需 1-20 位字母 / 数字 / 下划线');
  const out = await mutate(async db => {
    const code = newKeyCode(db, tag);
    if (!code) fail(409, '随机数重复，请再试一次');
    const id = newId();
    db.keys[id] = { id, code, used: false, by: a.user, at: now() };
    return db.keys[id];
  });
  return send(res, 200, { ok: true, key: { id: out.id, code: out.code } });
};
/* ROOT 专属：设置某用户的秘钥。账号无秘钥时从空闲秘钥里挑一枚绑定；已有则删除其秘钥并同步账号显示「（无）」 */
R['POST /admin/setkey'] = async (req, res) => {
  const { a } = await need(req, LV.ROOT), b = await body(req);
  const u = String(b.user || ''), id = String(b.id || '');
  if (u === a.user) fail(400, '不能给自己设置秘钥');
  const out = await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t)) fail(404, '账号不存在或无权管理');
    if (t.key) { // 已有秘钥 → 删除其秘钥使用
      unlinkKey(db, findKey(db, t.key.code));
      return { action: 'cleared' };
    }
    let k = id ? db.keys[id] : Object.values(db.keys).filter(x => !x.used && !x.bound).sort((x, y) => y.at - x.at)[0];
    if (!k) fail(404, '没有可分配的未使用秘钥，请先生成一枚');
    if (k.used || k.bound) fail(409, '该秘钥已被使用或绑定');
    /* ROOT 主动分配即视为启用，不再停在「已绑定 xxx · 未启用」 */
    k.bound = u; k.used = true; k.usedBy = u; k.usedAt = now();
    t.key = { code: k.code, used: true };
    return { action: 'bound', code: k.code };
  });
  return send(res, 200, Object.assign({ ok: true }, out));
};
R['POST /admin/delkey'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req), id = String(b.id || '');
  await mutate(async db => {
    const k = db.keys[id];
    if (!k) fail(404, '秘钥不存在');
    if (!a.isRoot && (k.used || k.bound || k.by !== a.user)) fail(403, '只能删除自己生成的未使用秘钥');
    unlinkKey(db, k);
  });
  return send(res, 200, { ok: true });
};

/* ---- 取号 / 叫号 ---- */
R['POST /take'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  const out = await mutate(async db => {
    if (!db.open) fail(400, '当前已暂停取号');
    sweep(db);
    if (Object.values(db.tickets).some(t => t.user === a.user && t.state === 'waiting' && t.expiresAt >= now())) fail(409, '您已在排队中');
    const t = now(), no = String(qList(db).length + 1).padStart(3, '0'); // 队尾位次，不再是持久 seq
    db.tickets[newId()] = { user: a.user, state: 'waiting', createdAt: t, expiresAt: t + TICKET_MS, doneAt: 0 };
    return no;
  });
  return send(res, 200, { ok: true, no: out });
};
R['POST /cancel'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req), no = String(b.no || '');
  await mutate(async db => {
    const t = ticketByNo(db, no);
    if (!t) fail(404, '该号不在排队中');
    const byAdmin = t.user !== a.user && lvl(a) >= LV.ADMIN;
    if (t.user !== a.user && !byAdmin) fail(403, '只能取消自己的号');
    t.state = 'canceled'; t.doneAt = now();
    /* 管理员「移除」= 移出队列，写回执；本人主动放弃只清槽，不给自己弹「你已被移出」 */
    if (byAdmin) setPending(db, t.user, 'removed', a.user); else purgeSignals(db, t.user);
  });
  return send(res, 200, { ok: true });
};
R['POST /admin/toggle'] = async (req, res) => {
  await need(req, LV.ADMIN);
  const out = await mutate(async db => { db.open = !db.open; return db.open; });
  return send(res, 200, { ok: true, open: out });
};
/* 叫号：写一个全局信号槽（随机值，默认空），不绑在票上。
   队首读到非默认值 → 消费复位 → 本地响铃 + 状态栏通知，天然防重复。 */
R['POST /admin/next'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN);
  const out = await mutate(async db => {
    const q = qList(db);
    if (!q.length) fail(404, '没有等待中的号');
    /* 队首换人时撤掉旧队首残留的「已叫号」值；反馈槽只对当前队首有意义，指向别人就作废 */
    if (db.call && db.call.user !== q[0].user) {
      const p = db.pending[db.call.user];
      if (p && p.type === 'called') delete db.pending[db.call.user];
    }
    if (db.feedback && db.feedback.user !== q[0].user) clearFeedback(db);
    const tok = newId();
    db.call = { token: tok, user: q[0].user, no: q[0].no, by: a.user, at: now() };
    emit(db, q[0].user, 'call', { token: tok, no: q[0].no, by: a.user });
    return q[0];
  });
  return send(res, 200, { ok: true, ticket: { no: out.no, pos: out.pos, user: out.user, at: out.at } });
};
/* 消号：排在首位的才允许。带 user 时额外校验队首未变，防误消新队首。 */
R['POST /admin/done'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  await mutate(async db => {
    const q = qList(db);
    if (b.user) {
      if (!q.length || q[0].user !== b.user) fail(409, '队首已变更，请重新叫号');
      const t = db.tickets[q[0].id];
      t.state = 'done'; t.doneAt = now();
      if (db.feedback && db.feedback.user === t.user) clearFeedback(db);
      setPending(db, t.user, 'done', a.user);
      return;
    }
    const t = ticketByNo(db, b.no);
    if (!t) fail(404, '该号不在排队中');
    if (q.length && q[0].user !== t.user) fail(403, '只能消号当前第一位');
    t.state = 'done'; t.doneAt = now();
    setPending(db, t.user, 'done', a.user);
  });
  return send(res, 200, { ok: true });
};
R['POST /admin/remove'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  await mutate(async db => {
    const t = ticketByNo(db, b.no);
    if (!t) fail(404, '该号不在排队中');
    t.state = 'canceled'; t.doneAt = now();
    setPending(db, t.user, 'removed', a.user);
  });
  return send(res, 200, { ok: true });
};
R['POST /admin/reset'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN);
  await mutate(async db => {
    const users = qList(db).map(t => t.user);
    Object.values(db.tickets).forEach(t => { if (t.state === 'waiting') { t.state = 'canceled'; t.doneAt = now(); } });
    db.call = null; clearFeedback(db); db.seq = 0;
    users.forEach(u => setPending(db, u, 'removed', a.user)); // 清槽 → 写回执，顺序固定
  });
  return send(res, 200, { ok: true });
};

/* ---- 信号槽消费与回执 ---- */
R['POST /callconsume'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  const out = await mutate(async db => {
    const c = db.call, q = qList(db);
    if (!c || !c.token || c.token !== String(b.token || '')) fail(409, '叫号信号已失效');
    if (!q.length || q[0].user !== a.user || c.user !== a.user) fail(409, '当前不是你的叫号');
    db.call = null;                                    // 复位为默认，天然防重复
    dropEvents(db, a.user, 'call');                     // 叫号槽已消费，撤掉给 APP 的那条事件
    const p = setPending(db, a.user, 'called', c.by);   // 留「已叫号」值给当事人进页面弹窗
    return { no: c.no, by: c.by, at: p.at };            // at 与 /status 同源，前端「稍后」抑制键才稳定
  });
  return send(res, 200, Object.assign({ ok: true }, out));
};
/* 回执弹窗关掉才复位；「已叫号」值不在这里清，留给「提示管理员」推进 */
R['POST /ack'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  await mutate(async db => {
    const p = db.pending[a.user];
    if (p && (p.type === 'done' || p.type === 'removed')) delete db.pending[a.user];
  });
  return send(res, 200, { ok: true });
};
R['POST /feedback'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  await mutate(async db => {
    const p = db.pending[a.user];
    if (!p || p.type !== 'called') fail(409, '没有待反馈的叫号');
    delete db.pending[a.user];
    dropEvents(db, a.user, 'pending'); // 本人侧的「已叫号」弹窗值已被推进，撤掉对应事件
    db.feedback = { user: a.user, by: p.by || ROOT_USER, at: now() };
    emitCaller(db, p.by, { user: a.user });
  });
  return send(res, 200, { ok: true });
};
R['POST /feedbackack'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN);
  await mutate(async db => {
    if (db.feedback && db.feedback.by && db.feedback.by !== a.user) fail(403, '这条反馈只由叫号人处理');
    clearFeedback(db);
  });
  return send(res, 200, { ok: true });
};

/* ---- APP 壳专用适配：pull + ack 原子端点 ----
   WebView 退后台后 setInterval 被冻结，原生前台服务改为定时打这里。
   事件是持久化的，断网/杀进程后重连仍能拉到；处理成功后上报 id 才回收。
   网页端在 Capacitor 下也走这一条，与原生服务天然抢先消费，不会双重响铃。 */
R['POST /app/sync'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  const ack = Array.isArray(b.ack) ? b.ack.map(String).slice(0, 50) : [];
  const out = await mutate(async db => {
    for (const id of ack) if (db.appEvents[id] && db.appEvents[id].user === a.user) delete db.appEvents[id];
    const events = Object.values(db.appEvents)
      .filter(e => e.user === a.user)
      .sort((x, y) => x.at - y.at)
      .slice(0, 20)
      .map(e => ({ id: e.id, type: e.type, at: e.at, ...e.payload }));
    return { events, serverTime: now() };
  });
  return send(res, 200, Object.assign({ ok: true }, out));
};

/* ---- APP 原生前台服务专用：极简纯文本轮询 ----
   WebView 退后台后 JS 定时器被冻结，由原生服务定时打这里；返回 '1'/'0' 一行文本，
   避免 DEX 里做 JSON 解析。原子消费该账号的 call 事件，复用 /callconsume 同一套语义：
   清叫号槽 → 写「已叫号」值 → 前端回前台弹「已经轮到你喽」，与网页端天然互斥不双响。 */
R['POST /app/poll'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  const hit = await mutate(async db => {
    const es = Object.values(db.appEvents)
      .filter(e => e.user === a.user && e.type === 'call')
      .sort((x, y) => x.at - y.at);
    if (!es.length) return false;
    const e = es[0], c = db.call, q = qList(db);
    dropEvents(db, a.user, 'call'); // 陈旧 call 事件一并回收
    if (!c || !c.token || c.token !== (e.payload && e.payload.token)) return false; // 前端已抢先消费
    if (!q.length || q[0].user !== a.user || c.user !== a.user) return false;
    db.call = null;
    setPending(db, a.user, 'called', c.by);
    return true;
  });
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(hit ? '1' : '0');
};

/* ---------------- 公告板 ----------------
   扁平节点表 + 左右两栏展示；分区可无限嵌套，同级按创建时间升序（早的在前）。
   读对所有访客开放，写操作需 ADMIN 及以上；删除分区时递归删掉整棵子树。 */
function bNodes(db) {
  return Object.values(db.boards || {})
    .filter(n => n && typeof n === 'object' && (n.kind === 'dir' || n.kind === 'txt'))
    .sort((a, b) => (a.at || 0) - (b.at || 0) || String(a.id).localeCompare(String(b.id)))
    .map(n => ({ id: n.id, parent: n.parent || '', kind: n.kind, name: String(n.name || ''), text: String(n.text || ''), at: n.at || 0, by: n.by || '' }));
}
function bSubtree(db, id) {
  const out = new Set([String(id)]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of Object.values(db.boards || {})) {
      if (n && !out.has(String(n.id)) && out.has(String(n.parent || ''))) { out.add(String(n.id)); grew = true; }
    }
  }
  return out;
}
R['GET /board'] = async (req, res) => {
  const db = await read(), a = me(db, req);
  return send(res, 200, { ok: true, nodes: bNodes(db), can: !!(a && !a.disabled && lvl(a) >= LV.ADMIN) });
};
R['POST /board/add'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  const kind = String(b.kind || '') === 'dir' ? 'dir' : 'txt';
  const name = String(b.name || '').trim().slice(0, 40);
  const parent = String(b.parent || '').trim();
  if (!name) fail(400, '请输入名称');
  const node = await mutate(async db => {
    if (parent) {
      const p = (db.boards || {})[parent];
      if (!p || p.kind !== 'dir') fail(400, '所属分区不存在');
    }
    if (Object.values(db.boards || {}).some(n => n && String(n.parent || '') === parent && n.name === name)) fail(400, '该分区下已有同名项目');
    const n = { id: newId(), parent, kind, name, text: '', at: now(), by: a.user };
    db.boards[n.id] = n;
    return n;
  });
  return send(res, 200, { ok: true, node: { id: node.id, parent: node.parent, kind: node.kind, name: node.name, text: '', at: node.at, by: node.by } });
};
R['POST /board/del'] = async (req, res) => {
  await need(req, LV.ADMIN);
  const b = await body(req), id = String(b.id || '');
  await mutate(async db => {
    if (!(db.boards || {})[id]) fail(404, '项目不存在');
    const ids = bSubtree(db, id);
    for (const k of ids) delete db.boards[k];
  });
  return send(res, 200, { ok: true });
};
R['POST /board/save'] = async (req, res) => {
  await need(req, LV.ADMIN);
  const b = await body(req), id = String(b.id || ''), text = String(b.text == null ? '' : b.text).slice(0, 20000);
  const at = await mutate(async db => {
    const n = (db.boards || {})[id];
    if (!n || n.kind !== 'txt') fail(400, '只能编辑文本项目');
    n.text = text; n.editAt = now();
    return n.editAt;
  });
  return send(res, 200, { ok: true, at });
};



/* ---------------- 用户名前缀 ----------------
   按 Unicode 码点计数，中文/emoji 都算 1 字符；按权限等级限长。
   仅禁控制字符与换行（会破坏渲染/日志），ROOT 不限制字符种类。 */
function prefixLimit(level) {
  const l = lvl({ level: level, isRoot: level >= LV.ROOT });
  return l >= LV.ROOT ? 64 : (l >= LV.ADMIN ? 8 : (l >= LV.USER ? 5 : 0));
}
/** 查重键：NFC 归一化、去首尾空白、不区分大小写；中文不会因输入法差异判成不同 */
function prefixKey(x) {
  try { return String(x == null ? '' : x).normalize('NFC').trim().toLowerCase(); }
  catch (e) { return String(x == null ? '' : x).trim().toLowerCase(); }
}
/** 全库唯一：accounts[*].prefix 与 rootPrefix 一起算，exceptUser 排除自己（改同名前缀不算冲突） */
function prefixTaken(db, key, exceptUser) {
  if (!key) return false;
  for (const u of Object.keys(db.accounts || {})) {
    if (u !== exceptUser && prefixKey((db.accounts[u] || {}).prefix) === key) return true;
  }
  if (exceptUser !== ROOT_USER && prefixKey(db.rootPrefix) === key) return true;
  return false;
}
function assertPrefixFree(db, x, exceptUser) {
  if (prefixTaken(db, prefixKey(x), exceptUser)) fail(409, '该前缀已被使用');
}
function checkPrefix(x, level) {
  const lim = prefixLimit(level);
  if (!lim) fail(403, '当前权限不可设置前缀');
  const str = String(x == null ? '' : x);
  if (/[\u0000-\u001f\u007f-\u009f\r\n]/.test(str)) fail(400, '前缀不可含换行或控制字符');
  const n = Array.from(str).length;
  if (n < 1 || n > lim) fail(400, '前缀需 1-' + lim + ' 字符（当前 ' + n + '）');
  return str;
}
R['POST /prefix'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  const x = checkPrefix(b.prefix, lvl(a));
  if (a.isRoot && a.user === ROOT_USER) {
    /* ROOT 是内存常量账号，不走 db.accounts，前缀存 db.rootPrefix 并随 identity 下发 */
    await mutate(async db => { assertPrefixFree(db, x, ROOT_USER); db.rootPrefix = x; });
    return send(res, 200, { ok: true, prefix: x });
  }
  await mutate(async db => {
    const t = db.accounts[a.user];
    if (!t) fail(404, '账号不存在');
    assertPrefixFree(db, x, a.user);
    t.prefix = x;
  });
  return send(res, 200, { ok: true, prefix: x });
};
R['POST /prefix/del'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  if (a.isRoot) await mutate(async db => { delete db.rootPrefix; });
  else await mutate(async db => { const t = db.accounts[a.user]; if (t) delete t.prefix; });
  return send(res, 200, { ok: true });
};
/* 管理员给下属加/改前缀：沿用 canManage（不能动同级、ROOT 或自己） */
R['POST /admin/prefix'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  const u = String(b.user || ''), x = checkPrefix(b.prefix, lvl(a));
  await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    /* 非 ROOT 管理员按目标等级二次限额；ROOT 可给下属设置任意字符前缀 */
    if (!a.isRoot && Array.from(x).length > prefixLimit(lvl(t))) fail(400, '超出该账号权限允许的前缀长度');
    assertPrefixFree(db, x, u);
    t.prefix = x;
  });
  return send(res, 200, { ok: true, prefix: x });
};
R['POST /admin/prefix/del'] = async (req, res) => {
  const { a } = await need(req, LV.ADMIN), b = await body(req);
  const u = String(b.user || '');
  await mutate(async db => {
    const t = db.accounts[u];
    if (!t || !canManage(a, t) || u === a.user) fail(404, '账号不存在或无权管理');
    delete t.prefix;
  });
  return send(res, 200, { ok: true });
};

/* ---------------- 头像 ----------------
   压缩在客户端完成（网页 Canvas 96px/WebP；APP 原生 inSampleSize 降采样后 96px/WebP），
   服务端只做魔数与 16KB 上限复核，绝不把原始大图读进内存；参数由 caps.json 统一给到两端。
   图片字节走独立 blob key，主库 db.json 仅存 avatars[user]=1，读写主库不背图片。 */
const AV_MAX = 64 * 1024;
const AV_DIR = path.join(__dirname, '..', '.data', 'av');
const avHash = u => crypto.createHash('sha1').update(String(u || '')).digest('hex').slice(0, 20);
const avKey = u => 'av/' + avHash(u);
const avFile = u => path.join(AV_DIR, avHash(u) + '.json');
async function avRead(u) {
  const st = blob();
  let t = null;
  if (st) { try { t = await st.get(avKey(u)); } catch (e) { return null; } }
  else { try { t = fs.readFileSync(avFile(u), 'utf8'); } catch (e) { return null; } }
  if (!t) return null;
  try {
    const o = JSON.parse(t);
    return { mime: o.mime, at: o.at || 0, buf: Buffer.from(o.b, 'base64') };
  } catch (e) { return null; }
}
async function avWrite(u, buf, mime) {
  const rec = JSON.stringify({ mime, at: now(), b: buf.toString('base64') });
  const st = blob();
  if (st) { await st.set(avKey(u), rec); return; }
  fs.mkdirSync(AV_DIR, { recursive: true });
  fs.writeFileSync(avFile(u), rec);
}
async function avRemove(u) {
  const st = blob();
  if (st) { try { await st.delete(avKey(u)); } catch (e) { } return; }
  try { fs.unlinkSync(avFile(u)); } catch (e) { }
}
function avParse(d) {
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(d || ''));
  if (!m || m[2].length > 120000) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 100 || buf.length > AV_MAX) return null;
  const mime = 'image/' + m[1];
  if (m[1] === 'webp') {
    if (!(buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
          && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50)) return null;
  } else if (m[1] === 'jpeg') {
    if (!(buf[0] === 0xff && buf[1] === 0xd8)) return null;
  } else {
    if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  }
  return { buf, mime };
}
R['POST /avatar'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  const b = await body(req);
  const x = avParse(b.img);
  if (!x) fail(400, '头像格式或大小不符（需压缩后 ≤64KB）');
  await avWrite(a.user, x.buf, x.mime);
  await mutate(async db => { db.avatars = db.avatars || {}; db.avatars[a.user] = now(); });
  return send(res, 200, { ok: true, size: x.buf.length });
};
R['POST /avatar/del'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  await avRemove(a.user);
  await mutate(async db => { if (db.avatars) delete db.avatars[a.user]; });
  return send(res, 200, { ok: true });
};
/* 头像只读、可公开缓存；u 无标记直接 404，不读 blob、不枚举账号 */
R['GET /avatar'] = async (req, res) => {
  const m = /[?&]u=([^&]*)/.exec(String(req.url || ''));
  let u = '';
  try { u = decodeURIComponent((m && m[1]) || '').slice(0, 64); } catch (e) { }
  if (!u) fail(400, '缺少用户名');
  const db = await read();
  if (!db.avatars || !db.avatars[u]) return send(res, 404, { err: '无头像' });
  const r = await avRead(u);
  if (!r || !r.buf.length) return send(res, 404, { err: '无头像' });
  const etag = '"' + crypto.createHash('sha1').update(r.buf).digest('hex').slice(0, 16) + '"';
  if (String(req.headers['if-none-match'] || '') === etag) { res.writeHead(304); res.end(); return; }
  res.writeHead(200, {
    'Content-Type': r.mime, 'Content-Length': r.buf.length,
    'Cache-Control': 'public, max-age=60', 'ETag': etag,
    'Access-Control-Allow-Origin': '*'
  });
  res.end(r.buf);
};


/* ---------------- 邮箱验证码登录（国内免费通道，无海外兜底） ----------------
   内置零凭证通道，部署后无需申请 key / 扫码 / 实名即可发信；也可配 SPUG_TPL、
   QINGNING_URL、ONLYID_ID+SECRET、PUSHPLUS_TOKEN、YESAPI_APP_KEY、MAIL_HTTP_URL 切到更稳的国内通道。
   通道串行互备、失败自动切下一个；本地文件模式回 devCode 供自测，部署态绝不假装发送。
   验证码存独立 blob key，不进主库 db.json；5 分钟有效、30 秒限发、最多试 5 次、用后即焚。 */
const MAIL_TTL = 5 * 60 * 1000, MAIL_GAP = 30 * 1000, MAIL_TRIES = 5;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const mailKey = e => 'mail/' + crypto.createHash('sha1').update(String(e).toLowerCase()).digest('hex').slice(0, 20);
const MAIL_FILE = path.join(__dirname, '..', '.data', 'email_codes.json');
function mailReadAll() {
  try { return JSON.parse(fs.readFileSync(MAIL_FILE, 'utf8')); } catch (e) { return {}; }
}
function mailWriteAll(o) {
  fs.mkdirSync(path.dirname(MAIL_FILE), { recursive: true });
  fs.writeFileSync(MAIL_FILE, JSON.stringify(o));
}
async function mailGet(e) {
  const st = blob();
  if (!st) return mailReadAll()[mailKey(e)] || null;
  try { const t = await st.get(mailKey(e)); return t ? JSON.parse(t) : null; }
  catch (er) { return null; }
}
async function mailPut(e, rec) {
  const st = blob();
  if (!st) { const o = mailReadAll(); if (rec) o[mailKey(e)] = rec; else delete o[mailKey(e)]; mailWriteAll(o); return; }
  if (rec) await st.set(mailKey(e), JSON.stringify(rec));
  else { try { await st.delete(mailKey(e)); } catch (er) { } }
}
function httpsGet(url) {
  const mod = String(url).startsWith('http://') ? http : https;
  return new Promise((ok, rej) => {
    const r = mod.get(url, x => {
      let n = 0; const cs = [];
      x.on('data', c => { n += c.length; if (n < 65536) cs.push(c); });
      x.on('end', () => ok(Buffer.concat(cs).toString('utf8')));
    });
    r.on('error', rej); r.setTimeout(8000, () => r.destroy(new Error('请求超时')));
  });
}
function postJson(url, headers, obj) {
  return new Promise((ok, rej) => {
    const b = Buffer.from(JSON.stringify(obj));
    const mod = String(url).startsWith('http://') ? http : https;
    const r = mod.request(url, { method: 'POST', headers: Object.assign({
      'Content-Type': 'application/json', 'Content-Length': b.length }, headers || {}) },
      x => { let n = 0; const cs = [];
        x.on('data', c => { n += c.length; if (n < 65536) cs.push(c); });
        x.on('end', () => ok({ code: x.statusCode, text: Buffer.concat(cs).toString('utf8') })); });
    r.on('error', rej); r.setTimeout(8000, () => r.destroy(new Error('发信超时')));
    r.write(b); r.end();
  });
}
/** 返回 {sent:渠道} 或 {dev:验证码} 或 null（未配置通道） */
/* ===== 发信通道：仅国内生态，无任何海外兜底 =====
   默认换成 CoCo 控件库那一类的国内零凭证 GET 接口：无需 key、无需扫码实名、
   无需出口 IP 白名单、无需自有域名与 SPF/DKIM，部署后直接可用。
   多条串行互备，任一条成功即止；配了环境变量可切到更稳的自有通道。 */
const MAIL_DEFAULT_URL = 'https://www.hgzapp.com/a_new_soul/email_support_api/index.php';
const AA1_MAIL = ENV.AA1_MAIL_URL || 'https://v.api.aa1.cn/api/mail/t/api.php';
const AA1_QQMAIL = ENV.AA1_QQMAIL_URL || 'https://v.api.aa1.cn/api/qqemail/new/';
function mailChannels() {
  const c = [];
  /* 首选：QQ 邮箱新通道，GET adress/title/content，返回 Code:"1" 为发送成功 */
  c.push({ name: 'aa1mail', kind: 'aa1mail', url: AA1_MAIL });
  /* 次选：同站邮件代发新接口，GET to/subject/message/frommail */
  c.push({ name: 'aa1qq', kind: 'aa1qq', url: AA1_QQMAIL });
  /* 自有模板编码优先于公开接口；Spug 要求把服务端出口 IP 加白名单，故只作为可选项 */
  if (ENV.SPUG_TPL) c.push({ name: 'spug', kind: 'spug',
    url: (ENV.SPUG_BASE || 'https://push.spug.cc/mail').replace(/\/+$/, '') + '/' + encodeURIComponent(ENV.SPUG_TPL) });
  if (ENV.QINGNING_URL) c.push({ name: 'qingning', kind: 'json', url: ENV.QINGNING_URL,
    headers: ENV.QINGNING_KEY ? { Authorization: 'Bearer ' + ENV.QINGNING_KEY } : {},
    payload: (to, code) => ({ to, code, scene: '邮箱验证' }) });
  if (ENV.ONLYID_ID && ENV.ONLYID_SECRET) c.push({ name: 'onlyid', kind: 'json', url: 'https://onlyid.net/api/open/send-otp',
    payload: (to, code) => ({ recipient: to, clientId: ENV.ONLYID_ID, clientSecret: ENV.ONLYID_SECRET,
      code, expireMin: 5, maxFailCount: 5 }) });
  if (ENV.PUSHPLUS_TOKEN) c.push({ name: 'pushplus', kind: 'json', url: 'https://www.pushplus.plus/send',
    payload: (to, code) => ({ token: ENV.PUSHPLUS_TOKEN, title: '取号排队登录验证码',
      content: '验证码：' + code + '（5 分钟内有效，请勿转发）', template: 'txt', channel: 'mail', to }) });
  if (ENV.YESAPI_APP_KEY) c.push({ name: 'yesapi', kind: 'yesapi' });
  if (ENV.MAIL_HTTP_URL) c.push({ name: 'custom', kind: 'json', url: ENV.MAIL_HTTP_URL,
    headers: ENV.MAIL_HTTP_TOKEN ? { Authorization: 'Bearer ' + ENV.MAIL_HTTP_TOKEN } : {},
    payload: (to, code) => ({ to, code }) });
  /* 最后兜底：零凭证 GET 通道。该服务只保证流程完成，不保证送达，故排最后 */
  c.push({ name: 'qingyun', kind: 'qingyun', url: ENV.MAIL_DEFAULT_URL || MAIL_DEFAULT_URL });
  return c;
}
function mailOK(code, text) {
  if (!(code >= 200 && code < 300)) return false;
  const t = String(text || '');
  /* 有些国内接口 HTTP 200 但正文写失败，别当作发出去了 */
  if (/"code"\s*:\s*(?!200|0\b)\d{3}/.test(t) && !/"code"\s*:\s*200/.test(t)) return false;
  if (/发送失败|频率限制|参数错误|invalid\s*(email|address|param|token|key)|"error"\s*:/i.test(t) && !/发送成功/.test(t)) return false;
  /* aa1.cn 系列用 "Code":"1" 成功 / "Code":"2" 失败，HTTP 200 不代表发出去了 */
  if (/"Code"\s*:\s*"2"/.test(t)) return false;
  if (/"Code"\s*:\s*"1"/.test(t)) return true;
  return true;
}
async function mailTry(ch, to, code) {
  if (ch.kind === 'aa1mail') {
    const u = ch.url + (ch.url.indexOf('?') >= 0 ? '&' : '?')
      + 'adress=' + encodeURIComponent(to)
      + '&title=' + encodeURIComponent('取号排队登录验证码')
      + '&content=' + encodeURIComponent('本次验证码：' + code + '，5 分钟内有效，请勿转发。');
    const t = await httpsGet(u);
    return { code: /"Code"\s*:\s*"1"/.test(String(t || '')) ? 200 : 502, text: String(t || '').slice(0, 300) };
  }
  if (ch.kind === 'aa1qq') {
    const u = ch.url + (ch.url.indexOf('?') >= 0 ? '&' : '?')
      + 'to=' + encodeURIComponent(to)
      + '&subject=' + encodeURIComponent('取号排队登录验证码')
      + '&message=' + encodeURIComponent('本次验证码：' + code + '，5 分钟内有效，请勿转发。')
      + '&frommail=' + encodeURIComponent('noreply@mkq.app');
    const t = await httpsGet(u);
    return { code: /发送失败|"code"\s*:\s*0\b|"Code"\s*:\s*"2"/i.test(String(t || '')) ? 502 : 200,
      text: String(t || '').slice(0, 300) };
  }
  if (ch.kind === 'spug') return postJson(ch.url, {},
    { to, scene: '邮箱验证', code, minute: '5' });
  if (ch.kind === 'json') return postJson(ch.url, ch.headers || {}, (ch.payload)(to, code));
  if (ch.kind === 'qingyun') {
    const u = ch.url + (ch.url.indexOf('?') >= 0 ? '&' : '?')
      + '收件人邮箱=' + encodeURIComponent(to)
      + '&邮件主题=' + encodeURIComponent('取号排队登录验证码')
      + '&邮件内容=' + encodeURIComponent('验证码：' + code + '（5 分钟内有效，请勿转发）');
    const t = await httpsGet(u);
    return { code: /发送成功/.test(String(t || '')) ? 200 : 502, text: String(t || '').slice(0, 300) };
  }
  if (ch.kind === 'yesapi') {
    const host = ENV.YESAPI_HOST || 'http://hn216.api.yesapi.cn';
    const u = host + '/api/App/Email/SendCaptcha?app_key=' + encodeURIComponent(ENV.YESAPI_APP_KEY)
      + '&email=' + encodeURIComponent(to) + '&code=' + encodeURIComponent(code);
    const t = await httpsGet(u);
    let ok = false;
    try { ok = Number(JSON.parse(t).ret) === 200; } catch (e) { ok = /"ret"\s*:\s*200/.test(String(t)); }
    return { code: ok ? 200 : 502, text: String(t || '').slice(0, 300) };
  }
  return { code: 502, text: '未知通道' };
}
/** 依次尝试国内通道，返回 {sent:渠道名}；全失败给出可诊断的原因，绝不假装发了 */
async function mailSend(to, code) {
  const errs = [];
  for (const ch of mailChannels()) {
    let x = null;
    try { x = await mailTry(ch, to, code); } catch (e) { errs.push(ch.name + ':' + e.message); continue; }
    if (mailOK(x.code, x.text)) return { sent: ch.name, ch: ch.name };
    errs.push(ch.name + ':HTTP' + x.code + (x.code === 429 ? '（免费额度已用尽）' : ''));
  }
  if (!blob()) return { dev: code };   /* 本地文件模式：仍可不配通道自测 */
  throw new Error('国内发信通道均未成功（' + errs.join(' / ') + '）');
}

/* 插件式发信：服务端只生成/存验证码，把「发信 URL 列表」交给页面，
   由浏览器/APP 直接调国内免费接口（fetch no-cors，不受跨域与云端出口策略限制）。
   这正是 CoCo 控件库那类「客户端 HTTP 积木直连接口」的做法。 */
function clientMailUrls(to, code) {
  const out = [], title = '取号排队登录验证码',
        msg = '本次验证码：' + code + '，5 分钟内有效，请勿转发。';
  const q = (base, obj) => base + (base.indexOf('?') >= 0 ? '&' : '?')
    + Object.entries(obj).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  out.push(q(AA1_MAIL, { adress: to, title, content: msg }));
  out.push(q(AA1_QQMAIL, { to, subject: title, message: msg, frommail: 'noreply@mkq.app' }));
  out.push(q(MAIL_DEFAULT_URL, { '收件人邮箱': to, '邮件主题': title, '邮件内容': msg }));
  if (ENV.MAIL_HTTP_URL) out.push(q(ENV.MAIL_HTTP_URL, { to, code }));
  return out;
}
R['POST /auth/email/code'] = async (req, res) => {
  const b = await body(req), e = String(b.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(e) || e.length > 120) fail(400, '邮箱格式不正确');
  const old = await mailGet(e);
  if (old && now() - old.at < MAIL_GAP) fail(429, '发送过于频繁，请稍后再试');
  const code = String(100000 + crypto.randomInt(0, 900000));
  /* 配了自有服务端通道仍可服务端发（此时验证码可用于邮箱登录）；默认走客户端插件式 */
  if (ENV.MAIL_SERVER_SEND === '1') {
    const x = await mailSend(e, code).catch(er => { fail(502, '验证码发送失败：' + er.message); });
    if (!x) fail(503, '未配置发信通道');
    await mailPut(e, { code, at: now(), exp: now() + MAIL_TTL, tries: 0 });
    return send(res, 200, Object.assign({ ok: true, sent: x.sent || 'dev' }, x.dev ? { devCode: x.dev } : {}));
  }
  const db = await read(), a = me(db, req);
  /* 客户端直发的验证码只能用于绑定（与会话绑定），未登录发码没有意义还白耗第三方额度 */
  if (!a) fail(401, '请先登录后在「我的 → 详情」绑定邮箱；邮箱登录需配置服务端发信通道');
  await mailPut(e, { code, at: now(), exp: now() + MAIL_TTL, tries: 0,
    client: 1, sess: a.user });
  return send(res, 200, { ok: true, sent: 'client', urls: clientMailUrls(e, code),
    devCode: blob() ? undefined : code });
};
/** 通道自检：只探测各通道是否可达/受理，不真发验证码邮件、不写验证码状态。
    返回每条通道的 HTTP 码与判定，便于部署后一眼定位「邮箱没用」卡在哪一步。 */
let probeCache = { at: 0, body: null };
R['GET /auth/email/probe'] = async (req, res) => {
  await need(req, LV.USER);                       /* 仅登录用户可用，避免匿名刷第三方 */
  if (probeCache.body && now() - probeCache.at < 60000) return send(res, 200, probeCache.body);
  const out = [];
  for (const ch of mailChannels()) {
    const row = { ch: ch.name };
    try {
      const x = await mailTry(ch, 'probe@example.com', '000000');
      row.code = x.code; row.ok = mailOK(x.code, x.text); row.text = String(x.text || '').slice(0, 120);
    } catch (e) { row.code = 0; row.ok = false; row.text = e.message; }
    out.push(row);
  }
  probeCache = { at: now(), body: { ok: out.some(r => r.ok), channels: out } };
  return send(res, 200, probeCache.body);
};
/** 验码：成功即焚；失败累计次数，超限销毁 */
async function mailVerify(e, code, sess, allowClient) {
  const r = await mailGet(e);
  if (r && r.client && !allowClient) fail(400, '该验证码由客户端直发，仅用于绑定邮箱；邮箱登录请用密码或 QQ 登录');
  if (r && r.client && r.sess && r.sess !== sess) fail(403, '验证码与当前账号不匹配');
  if (!r || r.exp < now()) { await mailPut(e, null); fail(400, '验证码已过期，请重新获取'); }
  if (String(code || '') !== r.code) {
    r.tries = (r.tries || 0) + 1;
    if (r.tries >= MAIL_TRIES) await mailPut(e, null); else await mailPut(e, r);
    fail(400, '验证码不正确');
  }
  await mailPut(e, null);
}
R['POST /auth/email/bind'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  const e = String(b.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(e)) fail(400, '邮箱格式不正确');
  await mailVerify(e, b.code, a.user, true);
  const db = await read();
  const dup = Object.values(db.accounts).find(x => x.email === e && x.user !== a.user);
  if (dup || (a.isRoot && db.rootEmail === e)) fail(409, '该邮箱已绑定其他账号');
  await mutate(async d => {
    if (a.isRoot) d.rootEmail = e;
    else { const t = d.accounts[a.user]; if (!t) fail(404, '账号不存在'); t.email = e; }
  });
  return send(res, 200, { ok: true, email: e });
};
R['POST /auth/email/login'] = async (req, res) => {
  const b = await body(req), e = String(b.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(e)) fail(400, '邮箱格式不正确');
  await mailVerify(e, b.code, '', false);
  const db = await read();
  let a = Object.values(db.accounts).find(x => x.email === e) || null;
  if (!a && db.rootEmail === e) a = find(db, ROOT_USER);
  if (!a) return send(res, 404, { err: '该邮箱未绑定账号，请先在「我的」里绑定' });
  if (a.disabled) fail(403, '账号已禁用');
  /* 复用现有会话签发，邮箱登录与密码登录同一套 cookie / ver 校验 */
  return send(res, 200, { ok: true, auth: identity(a, true) },
    { 'Set-Cookie': loginCookie(sign(a.user, verOf(a))) });
};

/* ---------------- 微信 / QQ 登录（OAuth2.0 authorization_code） ----------------
   跳转 + 授权 + code 换 openid 全部做实，只剩「厂商 AppID/AppSecret + 应用审核」。
   APP 端不依赖 AndroidManifest 自定义 scheme：授权在外部浏览器完成，
   回调落在同源 /api/auth/oauth/callback，服务端换到 openid 后发一次性票据，
   页面轮询 /auth/oauth/token 用票据换现有会话 cookie —— 因此 DEX 不用改。
   绑定关系存 db.oauthBind[provider:openid] = user，不改动原秘钥注册体系。 */
const OAUTH_PROVIDERS = ['qq'];   /* 微信登录需企业认证/回调域名备案，本版不接入 */
const OAUTH_STATE_MS = 10 * 60 * 1000;
const OAUTH_TICKET_MS = 90 * 1000;
const oauthKey = s => 'oauth/' + crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 20);
function oauthLocalAll() {
  try { return JSON.parse(fs.readFileSync(MAIL_FILE, 'utf8')); } catch (e) { return {}; }
}
function oauthLocalWrite(o) {
  fs.mkdirSync(path.dirname(MAIL_FILE), { recursive: true });
  fs.writeFileSync(MAIL_FILE, JSON.stringify(o));
}
async function oauthPut(state, rec) {
  const st = blob();
  if (!st) { const o = oauthLocalAll(); o[oauthKey(state)] = rec; oauthLocalWrite(o); return; }
  await st.set(oauthKey(state), JSON.stringify(rec));
}
async function oauthGet(state, consume) {
  const k = oauthKey(state), st = blob();
  if (!st) {
    const o = oauthLocalAll(), r = o[k];
    if (consume && r) { delete o[k]; oauthLocalWrite(o); }
    return r || null;
  }
  let t = null; try { t = await st.get(k); } catch (e) { }
  if (consume && t) { try { await st.delete(k); } catch (e) { } }
  return t ? JSON.parse(t) : null;
}
function oauthApp(provider, db) {
  const c = (db && db.oauth) || {};
  /* 应用内配置优先于环境变量：ROOT 在「我的 → 详情 → QQ 登录配置」里填一次即可，不用碰托管平台 */
  return {
    id: c.qqAppId || ENV.OAUTH_QQ_APPID || '',
    secret: c.qqSecret || ENV.OAUTH_QQ_SECRET || ''
  };
}
const oauthCfgView = c => ({ ok: true, enabled: !!(c.qqAppId && c.qqSecret),
  qqAppId: c.qqAppId || '', qqSecretSet: !!c.qqSecret,
  tip: 'QQ 互联创建应用后填 AppID 与 AppKey；回调地址填 ' + 'https://你的域名/api/auth/oauth/callback' });
function oauthBase(req) {
  if (ENV.OAUTH_BASE) return String(ENV.OAUTH_BASE).replace(/\/$/, '');
  return 'https://' + ((req.headers || {}).host || 'localhost') + '/api';
}
function oauthCb(req) { return oauthBase(req) + '/auth/oauth/callback'; }
function oauthPage(title, msg) {
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + title + '</title><body style="background:#0c1e20;color:#e6fffb;font:16px/1.7 sans-serif;'
    + 'display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center">'
    + '<div><h2 style="color:#7fe6dc">' + title + '</h2><p>' + msg + '</p>'
    + '<p style="opacity:.6;font-size:13px">可关闭本页，返回取号排队</p></div></body></html>';
}
function oauthHtml(res, code, title, msg, headers) {
  const b = Buffer.from(oauthPage(title, msg), 'utf8');
  res.writeHead(code, Object.assign({
    'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length,
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(b);
}
const oauthQ = q => {
  const o = {};
  String(q || '').replace(/^\?/, '').split('&').forEach(x => {
    const i = x.indexOf('=');
    if (i > 0) { try { o[x.slice(0, i)] = decodeURIComponent(x.slice(i + 1)); } catch (e) { } }
  });
  return o;
};
/** 用 code 换 openid；两家的返回格式/错误格式都不同，统一成 {openid, unionid} 或抛错 */
/** 用 code 换 access_token + openid，再取 QQ 昵称/头像；统一成 {openid,unionid,info} */
async function oauthExchange(provider, code, app, cb) {
  const u = (ENV.OAUTH_QQ_TOKEN_URL || 'https://graph.qq.com/oauth2.0/token')
    + '?grant_type=authorization_code'
    + '&client_id=' + encodeURIComponent(app.id)
    + '&client_secret=' + encodeURIComponent(app.secret)
    + '&code=' + encodeURIComponent(code)
    + '&state=mkq&fmt=json&need_openid=1'
    + '&redirect_uri=' + encodeURIComponent(cb);
  let j = null;
  const t = await httpsGet(u);
  try { j = JSON.parse(String(t || '').replace(/^callback\s*\(/, '').replace(/\);?\s*$/, '')); }
  catch (e) { throw new Error('厂商返回格式异常'); }
  const openid = j.openid;
  if (!openid) throw new Error(String(j.errmsg || j.error_description || j.error || j.errcode || '换取 openid 失败'));
  const token = String(j.access_token || '');
  let info = { nickname: '', avatar: '' };
  if (token && ENV.OAUTH_QQ_USERINFO_URL !== 'off') {
    try {
      const q = (ENV.OAUTH_QQ_USERINFO_URL || 'https://graph.qq.com/user/get_user_info')
        + '?access_token=' + encodeURIComponent(token)
        + '&oauth_consumer_key=' + encodeURIComponent(app.id)
        + '&openid=' + encodeURIComponent(openid) + '&fmt=json';
      const r = JSON.parse(await httpsGet(q) || '{}');
      if (Number(r.ret) === 0) info = {
        nickname: String(r.nickname || '').slice(0, 40),
        avatar: /^https?:\/\//.test(String(r.figureurl_qq_2 || r.figureurl_qq_1 || ''))
          ? String(r.figureurl_qq_2 || r.figureurl_qq_1).slice(0, 400) : ''
      };
    } catch (e) { /* 拿不到头像不影响登录 */ }
  }
  return { openid: String(openid), unionid: j.unionid ? String(j.unionid) : null, info };
}
const oauthBindKey = (provider, openid) => provider + ':' + openid;
/** 详情页用：QQ 互联拿不到真实 QQ 号，一律返回 QQ 名称（昵称），不暴露 openid */
function qqInfoOf(db, user) {
  const k = Object.keys(db.oauthBind || {}).find(x => db.oauthBind[x] === user && x.indexOf('qq:') === 0);
  if (!k) return null;
  const info = (db.qqInfo || {})[k.slice(3)] || {};
  return { nickname: info.nickname || '', avatar: info.avatar || '' };
}
async function qqSaveInfo(openid, info) {
  await mutate(async d => {
    d.qqInfo = d.qqInfo || {};
    d.qqInfo[openid] = { nickname: info.nickname || '', avatar: info.avatar || '', at: now() };
  });
}

/* 应用内配置 QQ 互联凭证：仅 ROOT 可读写，读取时密钥只回「是否已设置」不回明文 */
R['GET /admin/oauthcfg'] = async (req, res) => {
  await need(req, LV.ROOT);
  const db = await read();
  return send(res, 200, oauthCfgView(db.oauth || {}));
};
R['POST /admin/oauthcfg'] = async (req, res) => {
  await need(req, LV.ROOT);
  const b = await body(req);
  const id = String(b.qqAppId || '').trim(), sec = String(b.qqSecret || '').trim();
  if (!/^[0-9]{5,20}$/.test(id)) fail(400, 'AppID 应为 5-20 位数字');
  if (sec && (sec.length < 8 || sec.length > 128)) fail(400, 'AppKey 长度不合法');
  await mutate(async d => {
    d.oauth = d.oauth || {};
    d.oauth.qqAppId = id;
    if (sec) d.oauth.qqSecret = sec;      /* 留空表示沿用已保存的 AppKey */
    d.oauth.at = now();
  });
  const db = await read();
  return send(res, 200, oauthCfgView(db.oauth || {}));
};

/* 发起：网页要 302 直跳；APP 要 json=1 拿 state+url，再交给 openUrl 原语 */
R['GET /auth/oauth/start'] = async (req, res) => {
  const q = oauthQ(String(req.url || '').replace(/^[^?]*/, '')),
        provider = q.provider || '';
  if (!OAUTH_PROVIDERS.includes(provider)) fail(400, '不支持的登录方式');
  const db = await read(), app = oauthApp(provider, db);
  if (!app.id || !app.secret) return send(res, 501, { err: 'QQ 登录尚未配置，请 ROOT 在「我的 → 详情 → QQ 登录配置」填入 AppID / AppKey', needCfg: 1 });
  const state = crypto.randomBytes(16).toString('hex');
  const secret = crypto.randomBytes(16).toString('hex');
  const cb = oauthCb(req);
  const rec = { provider, cb, secret, at: now(), exp: now() + OAUTH_STATE_MS,
    web: q.web === '1', json: q.json === '1' };
  if (q.bind === '1') {
    const a = me(db, req);
    if (!a) fail(401, '请先登录后再绑定');
    rec.bindUser = a.user;
  }
  await oauthPut(state, rec);
  const url = 'https://graph.qq.com/oauth2.0/authorize?response_type=code'
    + '&client_id=' + encodeURIComponent(app.id)
    + '&redirect_uri=' + encodeURIComponent(cb) + '&state=' + state + '&scope=get_user_info';
  if (q.json === '1') return send(res, 200, { ok: true, state, secret, url, provider });
  res.writeHead(302, { Location: url, 'Cache-Control': 'no-store' }); res.end();
};
/* 回调：state 不销毁（页面还要轮询），只在其上落票据/结果 */
R['GET /auth/oauth/callback'] = async (req, res) => {
  const q = oauthQ(String(req.url || '').replace(/^[^?]*/, '')),
        state = q.state || '', code = q.code || '';
  const rec = state ? await oauthGet(state, false) : null;
  if (!rec || rec.exp < now()) return oauthHtml(res, 400, '登录状态已失效', '请返回应用重新发起登录。');
  if (q.error || !code) return oauthHtml(res, 400, '授权未成功', '你取消了授权或厂商拒绝了请求。');
  const db = await read(), app = oauthApp(rec.provider, db);
  if (!app.id || !app.secret) return oauthHtml(res, 501, '登录方式未配置', '请 ROOT 在应用内「QQ 登录配置」填入 AppID / AppKey。');
  let id;
  try { id = await oauthExchange(rec.provider, code, app, rec.cb); }
  catch (e) { return oauthHtml(res, 502, '授权换取失败', String(e.message || e)); }
  const key = oauthBindKey(rec.provider, id.openid);
  if (rec.bindUser) {
    await mutate(async d => {
      d.oauthBind = d.oauthBind || {};
      /* 一个第三方身份只允许绑一个账号 */
      if (d.oauthBind[key] && d.oauthBind[key] !== rec.bindUser) fail(409, '该第三方账号已绑定其他用户');
      d.oauthBind[key] = rec.bindUser;
      if (id.unionid) d.oauthUnion = (d.oauthUnion || {}), d.oauthUnion[rec.provider + ':' + id.unionid] = rec.bindUser;
    });
    if (id.info && (id.info.nickname || id.info.avatar)) await qqSaveInfo(id.openid, id.info);
    await oauthPut(state, Object.assign({}, rec, {
      done: 1, result: 'bound', openid: id.openid, qqInfo: id.info }));
    return oauthHtml(res, 200, '绑定成功', '已绑定到账号 ' + rec.bindUser + '，返回应用即可。');
  }
  const user = (db.oauthBind || {})[key]
    || (id.unionid && (db.oauthUnion || {})[rec.provider + ':' + id.unionid]) || null;
  if (!user) {
    await oauthPut(state, Object.assign({}, rec, { done: 1, result: 'unbound' }));
    return oauthHtml(res, 404, '尚未绑定账号', '该 QQ 还没绑定取号排队账号，请先用密码或邮箱登录后，在「我的 → 详情」里绑定。');
  }
  const a = find(db, user);
  if (!a || a.disabled) return oauthHtml(res, 403, '账号不可用', '绑定的账号已被禁用。');
  if (id.info && (id.info.nickname || id.info.avatar)) await qqSaveInfo(id.openid, id.info);
  await oauthPut(state, Object.assign({}, rec, {
    done: 1, result: 'ok', user, openid: id.openid, qqInfo: id.info, doneAt: now()
  }));
  /* 网页版回调即种 cookie；APP 版由页面轮询 token 换 cookie */
  const hdr = rec.web ? { 'Set-Cookie': loginCookie(sign(user, verOf(a))) } : {};
  return oauthHtml(res, 200, '登录成功', rec.web
    ? '已登录 ' + user + '，可关闭本页。'
    : '授权完成，请切回取号排队 APP，登录会自动完成。', hdr);
};
/* APP 轮询：state 出现在授权 URL 里不算秘密，故另用页面私有的 secret 换会话；
    secret 只在 APP 页面内存中，不进浏览器地址栏。一次性消费 state。 */
R['GET /auth/oauth/token'] = async (req, res) => {
  const q = oauthQ(String(req.url || '').replace(/^[^?]*/, '')),
        state = q.state || '';
  const rec = state ? await oauthGet(state, false) : null;
  if (!rec || rec.exp < now()) fail(400, '登录状态已失效，请重新发起');
  if (q.secret !== rec.secret) fail(403, '校验串不匹配');
  if (!rec.done) return send(res, 202, { ok: false, pending: true });
  if (rec.result === 'unbound') fail(404, '该 QQ 尚未绑定账号，请先在「我的 → 详情」里绑定');
  if (rec.result === 'bound') {
    await oauthGet(state, true);
    return send(res, 200, { ok: true, bound: true, qq: rec.openid ? { nickname: (rec.qqInfo || {}).nickname || '' } : null });
  }
  if (rec.result !== 'ok' || now() - (rec.doneAt || 0) > OAUTH_TICKET_MS)
    fail(400, '登录票据已失效，请重新发起');
  const db = await read(), u = rec.user, acc = u ? find(db, u) : null;
  if (!acc || acc.disabled) fail(403, '账号已禁用');
  await oauthGet(state, true);   /* 一次性消费：重放同一 secret 不再签发会话 */
  const qq = qqInfoOf(db, u);
  return send(res, 200, { ok: true, auth: identity(acc, true), qq },
    { 'Set-Cookie': loginCookie(sign(u, verOf(acc))) });
};

/* ---------------- 分发 ---------------- */
function match(m, u) {
  const path0 = String(u || '/').split('?')[0];
  for (const k of Object.keys(R)) {
    const i = k.indexOf(' ');
    if (k.slice(0, i) !== m) continue;
    const t = k.slice(i + 1);
    if (t === path0) return { h: R[k], p: {} };
  }
  return null;
}
async function handle(req, res) {
  try {
    const r = match(String(req.method || 'GET').toUpperCase(), req.url || '/');
    if (!r) return send(res, 404, { err: '接口不存在' });
    await r.h(req, res, r.p);
  } catch (e) {
    if (res.headersSent || res.writableEnded) return;
    if (e instanceof HttpError) return send(res, e.status, { err: e.message });
    console.error('[ERR]', req.method, req.url, e);
    return send(res, 500, { err: '服务器错误', msg: String(e && e.message || e), ver: VER });
  }
}
module.exports = (req, res) => handle(req, res);
