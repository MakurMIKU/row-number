'use strict';
/* 取号排队 · 核心逻辑（与平台无关，只依赖 Node 的 req/res 形态）
   存储默认使用 Netlify Blobs（部署后自带、无需额外账号）；
   本地直接运行时自动降级为 .data/db.json，方便预览与调试。 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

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
const VER = 'v2.23.14-host';
const LV = { VISITOR: 0, USER: 1, ADMIN: 2, ROOT: 3 };
/* 指纹段表：位置定域、段值随机 5 字符（A-Z0-9），只往表尾追加不插队。
   与 caps.json 的 features.fpSegments 同序；段值是版本令牌，不承载任何业务含义。 */
const FP_SEGS = ['queue', 'users', 'board', 'keys', 'avatars', 'status',
                 'music', 'data', 'console'];  /* 新域只往表尾追加，旧段位置不动 */
const FP_LEN = 5;
const FP_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function fpRand() {
  let t = '';
  for (let i = 0; i < FP_LEN; i++) t += FP_CHARS[crypto.randomInt(FP_CHARS.length)];
  return t;
}
function fpValid(v) {
  return typeof v === 'string' && v.length === FP_SEGS.length * FP_LEN
    && new RegExp('^[' + FP_CHARS + ']+$').test(v);
}
function fpInit(db) {
  if (!fpValid(db.fp)) db.fp = FP_SEGS.map(fpRand).join('');
  return db.fp;
}
function fpTouch(db, idxs) {
  const cur = fpInit(db).match(new RegExp('.{1,' + FP_LEN + '}', 'g')) || [];
  for (const i of new Set(idxs)) {
    if (i < 0 || i >= FP_SEGS.length) continue;
    let v = fpRand();
    /* 刷段必须真的换串：极小概率撞上旧值就重取 */
    if (v === cur[i]) v = fpRand();
    cur[i] = v;
  }
  db.fp = cur.join('');
}
/* 写口全覆盖：不逐个改 40+ 路由，在唯一写入口 mutate 里比对关键数据前后快照。
   段变了数据没变只是多拉一次；段没变数据变了才是漏更新，这个不对称必须避免。 */
const FP_KEYS = ['tickets', 'accounts', 'keys', 'boards', 'avatars'];
function fpSnapshot(db) {
  const o = {};
  for (const k of FP_KEYS) o[k] = JSON.stringify(db[k] || {});
  o.misc = JSON.stringify([db.open, db.notice, db.call, db.pending, db.feedback, db.rootVer]);
  return o;
}
function fpApplyChanges(db, before) {
  const after = fpSnapshot(db), dirty = [];
  if (after.tickets !== before.tickets) dirty.push(0, 5);          /* 队列 + 我的号/状态 */
  if (after.accounts !== before.accounts) dirty.push(1, 0, 5);    /* 用户/前缀也出现在队列行 */
  if (after.keys !== before.keys) dirty.push(3, 1);               /* 秘钥 + 用户行里的秘钥字段 */
  if (after.boards !== before.boards) dirty.push(2);              /* 公告节点及正文同源 /board */
  if (after.avatars !== before.avatars) dirty.push(4);            /* 管理栏-头像栏目 */
  if (after.misc !== before.misc) dirty.push(5);
  if (dirty.length) fpTouch(db, dirty);
  fpInit(db);
}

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
    avatars: {},
    /* 状态码云同步：按账号存一份 {code,ts}，ts 决定谁覆盖谁，服务端不永远赢 */
    states: {},
    /* 指纹文件：6 段随机串，位置定域；客户端先拉它再决定真拉哪些域 */
    fp: ''
  };
}
function norm(d) {
  const o = Object.assign(def(), d || {});
  for (const k of ['accounts', 'tickets', 'keys', 'revoked', 'pending', 'appEvents', 'boards', 'avatars', 'states', 'checkHashes']) if (!o[k] || typeof o[k] !== 'object') o[k] = {};
  if (!Number.isFinite(o.seq)) o.seq = 0;
  if (!Number.isFinite(o.rootVer)) o.rootVer = 1;
  if (!o.call || typeof o.call !== 'object') o.call = null;
  if (!o.feedback || typeof o.feedback !== 'object') o.feedback = null;
  o.open = o.open !== false;
  o.notice = String(o.notice || '');
  if (!fpValid(o.fp)) o.fp = '';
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
    fpInit(db);
    const fpBefore = fpSnapshot(db);
    const out = await fn(db);
    fpApplyChanges(db, fpBefore);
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
      prefix: db.rootPrefix || null });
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
  if (!a) return { user: null, name: null, prefix: null, level: LV.VISITOR, disabled: false, isRoot: false, ver: 0, avatarAt: 0 };
  const o = { user: a.user, name: a.name || null, prefix: a.prefix || null,
    level: a.isRoot ? LV.ROOT : a.level, disabled: !!a.disabled, isRoot: !!a.isRoot, ver: verOf(a),
    avatarAt: 0 };   /* 服务端权威标记由 authView 补，冷启动重建登录态也不丢头像 */
  if (withSecret) { const p = pub(a); o.pass = p.pass; o.key = p.key; o.keyUsed = p.keyUsed; }
  return o;
}
/** 身份视图 + 头像标记：/status 与 /login 都走这里，头像状态随身份一起下发 */
function authView(a, withSecret, db) {
  return Object.assign(identity(a, withSecret),
    { avatarAt: a ? ((db && db.avatars && db.avatars[a.user]) || 0) : 0 });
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
    user: a.user, name: a.name || null, prefix: a.prefix || null,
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
/* ---- 仓库坐标单一真源（版本号由清单注入） ----
   中文：仓库坐标表；干什么的：owner / 仓库名 / 直链 APK 名 / 清单名 / 解码文件名集中一处。
   分支由 repo 配置直接给，直链由配置现拼；
   换仓库、换分支、换 CDN 只改 caps.json 的 features.repo 或环境变量，不重发包。 */
/* 中文：配置定位；干什么的：caps.json 在仓库根、app.js 在 lib/ 下，按真实结构向上找，
   换平台或换挂载点不用改代码、不用环境变量硬指。 */
function readCapsFeatures() {
  for (const p of [path.join(__dirname, 'caps.json'), path.join(__dirname, '..', 'caps.json'),
                   path.join(process.cwd(), 'caps.json')]) {
    try { return (JSON.parse(fs.readFileSync(p, 'utf8')).features || {}); } catch (e) { }
  }
  return {};
}
const REPO_CAP = readCapsFeatures().repo || {};
const REPO = {
  owner: ENV.MKQ_REPO_OWNER || REPO_CAP.owner || 'MakurMIKU',
  name: ENV.MKQ_REPO_NAME || REPO_CAP.name || 'row-number',
  apk: ENV.MKQ_APK_NAME || REPO_CAP.apk || 'QH.apk',
  queueApk: ENV.MKQ_QUEUE_APK || REPO_CAP.queueApk || 'QH_queue.apk',
  manifest: ENV.MKQ_MANIFEST || REPO_CAP.manifest || 'update.txt',
  decoder: ENV.MKQ_DECODER_FILE || REPO_CAP.decoder || 'decode.ini',
  code: ENV.MKQ_DECODER_CODE || REPO_CAP.decoderCode || 'mkq-decode-v1',
  rawHost: ENV.MKQ_RAW_HOST || REPO_CAP.rawHost || 'raw.githubusercontent.com',
  cdnHost: ENV.MKQ_CDN_HOST || REPO_CAP.cdnHost || 'cdn.jsdelivr.net',
  releaseHost: ENV.MKQ_RELEASE_HOST || REPO_CAP.releaseHost || 'github.com',
  api: ENV.MKQ_REPO_API || REPO_CAP.resolveApi || 'https://api.github.com/repos/{owner}/{name}',
  branchFallback: ENV.MKQ_BRANCH || REPO_CAP.branchFallback || 'main',
  ttl: Number(ENV.MKQ_REPO_TTL || REPO_CAP.resolveTtlMs || 300000),
  rawBase: ENV.MKQ_RAW_BASE || REPO_CAP.rawBase || '',
  cdnBase: ENV.MKQ_CDN_BASE || REPO_CAP.cdnBase || '',
  releaseBase: ENV.MKQ_RELEASE_BASE || REPO_CAP.releaseBase || '',
  hosts: (REPO_CAP.hosts && REPO_CAP.hosts.length ? REPO_CAP.hosts :
      ['raw.githubusercontent.com', 'github.com', 'api.github.com', 'cdn.jsdelivr.net'])
    .concat(String(ENV.MKQ_REPO_HOSTS || '').split(',').map(x => x.trim()).filter(Boolean))
};
let repoState = { at: 0, branch: REPO.branchFallback, source: 'fallback' };  /* 不再问 API，分支由 repo 配置直接给 */
function repoApi() { return REPO.api.replace('{owner}', REPO.owner).replace('{name}', REPO.name); }
/* 中文：仓库直链拼装；干什么的：由一处配置现拼 raw 文件地址，
   清单与解码文件都走它，不再写死分支或目录；分支由 repo 配置直接给。 */
function repoRaw(rel) {
  const f = String(rel || '').replace(/^\/+/, '');
  return 'https://' + REPO.rawHost + '/' + REPO.owner + '/' + REPO.name
    + '/' + (repoState.branch || REPO.branchFallback) + '/' + f;
}
/* ===== 直接拉文件（中文：直链拉取）=====
   干什么的：按配置/清单里那一条直链直接 GET 拿文件，跟随 302、带 no-cache，
   拿到的就是仓库当前那份；没有 API 发现、没有候选轮询、没有择优决策树。
   ===== 内置抓取程序（中文：爬虫兜底）=====
   干什么的：直链被挡或返回的是网页时，函数位进程内带浏览器请求头重试，
   并从网页里解析出真实文件直链再拉一次；限域名白名单、限超时、限字节。
   它解决的是「直链需要重定向/浏览器头/网页里找真地址」，不解决「整个域名被策略层拒绝」。 */
const PULL_CAP = (() => {
  return readCapsFeatures().pull || {};
})();
const PULL = {
  crawler: PULL_CAP.crawler !== false,
  timeout: Number(ENV.MKQ_PULL_TIMEOUT || PULL_CAP.timeoutMs || 8000),
  maxBytes: Number(ENV.MKQ_PULL_MAX || PULL_CAP.maxBytes || 16777216),
  redirects: Number(PULL_CAP.followRedirect || 5),
  htmlParse: PULL_CAP.htmlParse !== false,
  headers: Object.assign({ 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
    'Accept': '*/*', 'Accept-Language': 'zh-CN,zh;q=0.9', 'Cache-Control': 'no-cache' }, PULL_CAP.headers || {}),
  manifestUrl: ENV.MKQ_MANIFEST_URL || PULL_CAP.manifestUrl || '',
  apkUrl: ENV.MKQ_APK_URL || PULL_CAP.apkUrl || '',
  queueApkUrl: ENV.MKQ_QUEUE_APK_URL || PULL_CAP.queueApkUrl || '',
  decoderUrl: ENV.MKQ_PULL_DECODER_URL || PULL_CAP.decoderUrl || ''
};
function repoHostOk(u) {
  try { const h = new URL(u).hostname; return REPO.hosts.length ? REPO.hosts.indexOf(h) >= 0 : true; }
  catch (e) { return false; }
}
let PULL_LOG = [];                 /* 中文：抓取轨迹；干什么的：真输出里能看到拉了哪个地址、走了主链还是爬虫 */
function pullLog(u, how) { PULL_LOG.push({ url: u, how: how, at: now() }); if (PULL_LOG.length > 40) PULL_LOG.shift(); }
/** 中文：直链拉取；干什么的：一次 GET 拿字节，302 跟随，白名单/超时/大小三重限制 */
function pullBytes(u, depth, crawlDepth) {
  depth = depth || 0; crawlDepth = crawlDepth || 0;
  return new Promise((resolve, reject) => {
    if (!u || !repoHostOk(u)) return reject(new Error('host not allowed'));
    if (depth > PULL.redirects) return reject(new Error('too many redirects'));
    const lib = /^http:\/\//.test(u) ? http : https;
    const hd = Object.assign({}, PULL.headers);
    if (PULL.crawler) hd.Referer = 'https://' + (REPO.releaseHost || 'github.com') + '/';
    const rq = lib.get(u, { headers: hd }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.resume();
        let n; try { n = new URL(r.headers.location, u).toString(); } catch (e) { return reject(new Error('bad redirect')); }
        pullLog(n, 'redirect');
        return pullBytes(n, depth + 1, crawlDepth).then(resolve, reject);
      }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error('HTTP ' + r.statusCode)); }
      const cs = []; let len = 0;
      const ct = String(r.headers['content-type'] || '');
      r.on('data', c => { len += c.length; if (len > PULL.maxBytes) { rq.destroy(new Error('too large')); return; } cs.push(c); });
      r.on('end', () => {
        const b = Buffer.concat(cs);
        /* 中文：网页解析；干什么的：直链给回的是 GitHub 网页时，从页面里找出真实文件直链再拉一次 */
        if (PULL.crawler && PULL.htmlParse && /text\/html/i.test(ct) && crawlDepth < 1) {
          const real = fileLinkFromHtml(b.toString('utf8'), u);
          if (real && real !== u) { pullLog(real, 'crawler'); return pullBytes(real, 0, crawlDepth + 1).then(resolve, reject); }
        }
        pullLog(u, crawlDepth ? 'crawler' : 'direct');
        resolve(b);
      });
    });
    rq.setTimeout(PULL.timeout, () => rq.destroy(new Error('timeout')));
    rq.on('error', reject);
  });
}
/** 中文：真实文件直链提取；干什么的：从网页里找 raw / releases/download / 直链 APK 地址 */
function fileLinkFromHtml(html, base) {
  const pats = [/https:\/\/raw\.githubusercontent\.com\/[^\s"'<>]+/g,
                /href="([^"]*\/releases\/download\/[^"]+)"/g,
                /(?:href|src|data-url)="([^"]+\.(?:apk|ini|txt|json|zip|mp3)(?:\?[^"]*)?)"/gi];
  for (const re of pats) {
    const m = re.exec(html); if (!m) continue;
    let u = m[1] || m[0];
    u = u.replace(/&amp;/g, '&');
    try { u = new URL(u, base).toString(); } catch (e) { continue; }
    if (repoHostOk(u)) return u;
  }
  return '';
}
/** 中文：抓取程序入口；干什么的：主链直拉，失败才用爬虫（浏览器头重试 + 网页解析）*/
async function pullFile(u, label) {
  if (!u) return null;
  try { const b = await pullBytes(u, 0, 0); if (b && b.length) return { b: b, how: 'direct', url: u }; }
  catch (e) { PULL_LOG.push({ url: u, how: 'direct-fail', err: String(e.message || e), at: now() }); }
  if (!PULL.crawler) return null;
  /* 带浏览器头重试同一地址（有些节点只挡默认 UA），再不行交给网页解析 */
  try { const b = await pullBytes(u + (u.indexOf('?') < 0 ? '?' : '&') + '_mkq=crawler', 0, 0);
        if (b && b.length) return { b: b, how: 'crawler-retry', url: u }; }
  catch (e) { }
  return null;
}
function manifestUrl() { return PULL.manifestUrl || repoRaw(REPO.manifest); }

let updCache = { at: 0, text: '' };
async function pullUpdateTxt() {
  const r = await pullFile(manifestUrl(), 'update.txt');
  if (r && /version\s*=/i.test(r.b.toString('utf8'))) return r.b.toString('utf8');
  const t = localUpdateTxt();
  if (t) return t;
  throw new Error('E_UPDATE_UNAVAILABLE');
}
/* 清单真源不可达时用同目录 / 上层 / cwd 的 update.txt 顶上；
   容器只读或换目录部署也不至于直接 502。 */
function localUpdateTxt() {
  for (const p of [path.join(__dirname, 'update.txt'), path.join(__dirname, '..', 'update.txt'),
                   path.join(process.cwd(), 'update.txt')]) {
    try { const t = fs.readFileSync(p, 'utf8'); if (/version\s*=/i.test(t)) return t; } catch (e) { }
  }
  return '';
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
    catch (e) { const t = localUpdateTxt(); if (t) { updCache = { at: t, text: t }; } else return sendText(res, 502, 'E_UPDATE_UNAVAILABLE'); }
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
    const lib = /^http:\/\//.test(url) ? http : https;
    const rq = lib.get(url, {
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
/** 变体取包：清单里两组 URL 都认，队列端不串到 full 包 */
function apkUrlsFromManifest(variant) {
  const t = updCache.text || '';
  const get = k => { const m = t.match(new RegExp('^\\s*' + k + '\\s*=\\s*(.+?)\\s*$', 'im')); return m ? m[1].replace(/\ufeff/g, '').trim() : ''; };
  const q = get('apkQueueUrl'), f = get('apkFullUrl'), base = get('url');
  const out = [];
  if (variant === 'queue') { if (q) out.push(q); if (f) out.push(f); if (base) out.push(base); }
  else { if (f) out.push(f); if (base) out.push(base); if (q) out.push(q); }
  return out.filter((v, i, s) => v && s.indexOf(v) === i);
}
function apkUrlFromManifest() { return apkUrlsFromManifest('full')[0] || ''; }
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
    catch (e) { const t = localUpdateTxt(); if (t) { updCache = { at: t, text: t }; } else return sendText(res, 502, 'E_UPDATE_UNAVAILABLE'); }
  }
  const variant = /variant=queue|[?&]variant=queue/i.test(req.url || '') ? 'queue' : 'full';
  const urls = apkUrlsFromManifest(variant);
  const u = urls[0] || '';
  if (!u) return sendText(res, 502, 'E_APK_URL_MISSING');
  /* 153：变体各有自己的权威哈希，缓存也按变体隔离，队列端不会串到 full 包 */
  const wantKey = variant === 'queue' ? 'apkQueueSha256' : 'apkSha256';
  const mm = updCache.text.match(new RegExp('^\\s*' + wantKey + '\\s*=\\s*(.+?)\\s*$', 'im'));
  const want = ((mm && mm[1]) || '').replace(/\ufeff/g, '').replace(/;/g, '').trim().toLowerCase();
  const shaOf = b => crypto.createHash('sha256').update(b).digest('hex');
  if (apkCache.buf && t - apkCache.at < 60000 && apkCache.variant === variant && (!want || apkCache.sha === want)) {
    return sendApk(res, apkCache.buf, apkCache.sha);
  }
  /* 154：直接拉文件——只拉清单里该变体那一条直链；不通才让内置爬虫兜底。
     不再拼 release/raw/CDN 四类候选，也不再逐个 sha 试错。 */
  const direct = (variant === 'queue' ? PULL.queueApkUrl : PULL.apkUrl) || u;
  const got = await pullFile(direct, 'apk');
  const buf = got && got.b && got.b.length && (!want || shaOf(got.b) === want) ? got.b : null;
  /* 宁可返回 502 让手机自动切下一个下载源，也绝不把不对的整包当成更新包发出去 */
  if (!buf) return sendText(res, 502, '');
  apkCache = { at: now(), url: u, variant: variant, buf: buf, sha: shaOf(buf) };
  return sendApk(res, buf, apkCache.sha);
};

/* 指纹文件：整份只有 6×5 随机串，无时钟、无业务状态。
   客户端先拉它逐段比本地副本，段不同才真拉对应域的数据。
   no-store 是全案生死线：旧指纹会判「全段没变」，界面永远停在旧快照。 */
R['GET /fp'] = async (req, res) => {
  const db = await read();
  /* 首次生成必须落盘：否则每次 GET 都重新随机，客户端会判「全段一直变」 */
  if (!fpValid(db.fp)) { fpInit(db); await write(db); }
  const t = db.fp;
  if (res.headersSent || res.writableEnded) return;
  const b = Buffer.from(t, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': b.length,
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    'Pragma': 'no-cache', 'Expires': '0'
  });
  res.end(b);
};
R['GET /status'] = async (req, res) => {
  const db = await read(), a = me(db, req), q = qList(db);
  const okUser = a && !a.disabled && lvl(a) >= LV.USER;
  const isHead = okUser && q.length && q[0].user === a.user;
  return send(res, 200, {
    ok: true, ver: VER, storage: blob() ? 'netlify-blobs' : 'file',
    open: db.open, notice: db.notice, auth: authView(a, !!okUser, db),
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
      avatarAt: (db.avatars && db.avatars[a.user]) || 0 }));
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
  return send(res, 200, { ok: true, auth: authView(a, true, db) }, { 'Set-Cookie': loginCookie(sign(a.user, verOf(a))) });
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
  const { db, a } = await need(req, LV.USER), b = await body(req);
  if (a.isRoot) fail(400, 'ROOT 密码请在服务器环境变量 ROOT_PASS 中修改并重新部署');
  if (a.pass !== String(b.old || '')) fail(400, '旧密码错误');
  const np = String(b.pass || b.new || '');
  if (!valPass(np)) fail(400, '新密码至少 6 位');
  const v = await mutate(async d => { d.accounts[a.user].pass = np; return bumpUser(d, a.user); });
  return send(res, 200, { ok: true, auth: authView(a, true, db) }, { 'Set-Cookie': loginCookie(sign(a.user, v)) });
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

/* ---------------- 宿主内部动作（复用 /app/sync 入口，公网路径不新增） ----------------
   terminal.run 作用于网页端文件；console.file.* 提供编辑保存；datapack 含全部动态数据并按 ts 逐条裁决；
   console.add/check 对应添加与排查按钮。 */
/* ================= 控制台 · Terminal / 文件 / 数据包 =================
   Terminal 由函数位（Node 服务进程）在「网页端文件根目录」执行，APP 内只留界面；
   经内部 action 分发，公网路径不新增。换平台时此能力跟着函数位走。 */
const cp = require('child_process');
/* 网页端文件根目录：跟随函数位，不写死任何平台目录常量 */
const WEB_ROOT = ENV.WEB_ROOT || path.join(process.cwd(), 'public');
const PACK_DIR = ENV.PACK_DIR || path.join(process.cwd(), '.data');
/* 服务端文件远不止 index.html：函数位自身目录、应用端目录都要进全文件树。
   目录由真实文件系统生成，不硬编码样例表；新增文件自动出现在对应分区。 */
const SERVER_ROOT = ENV.SERVER_ROOT || __dirname;
const APP_ROOT = ENV.APP_ROOT || path.join(__dirname, '..', 'main');
const APP_FALLBACK = path.join(__dirname, '..');
const DL_PUBLIC = '0/MaMkManager/SolidData/';
const FOLDER_ROOT = '0/MaMkManager';
const TREE_EXT = /\.(html?|js|css|json|txt|md|xml|svg|png|webp|apk|dex|sig|pem|java|py|mp3|ogg|wav)$/i;
const BIN_EXT = /\.(apk|dex|sig|pem|png|webp|mp3|ogg|wav)$/i;
function treeOf(root, section, src, side, max, depth) {
  const out = [];
  (function walk(dir, base, d) {
    if (d > (depth || 3) || out.length >= (max || 400)) return;
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const rel = base ? base + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), rel, d + 1);
      else if (TREE_EXT.test(e.name) && !/\.bak\d*$/i.test(e.name)) {
        let bytes = 0; try { bytes = fs.statSync(path.join(dir, e.name)).size; } catch (x) { }
        out.push({ name: rel, section: section, src: src, side: side,
          dom: section === 'web' ? 'web' : (section === 'data' ? 'data' : 'app'),
          kind: 'file', readonly: section !== 'web', bytes: bytes, ts: 0 });
      }
    }
  })(root, '', 0);
  /* 关键文件排前（app.js / caps.json / host_ui.js ...），内部临时文件排后 */
  return out.sort((a, b) => (a.name.startsWith('_') ? 1 : 0) - (b.name.startsWith('_') ? 1 : 0)
    || a.name.localeCompare(b.name)).slice(0, max || 400);
}
function appRoot() { return fs.existsSync(APP_ROOT) ? APP_ROOT : APP_FALLBACK; }
/* ===== 数据包 INI 列式数组（中文：配置文件式的数据表；干什么的：一个字段占一行，多条目按逗号并排）=====
   语法：[段名] / @array text[字段名:值1,值2,...] / 标量与数组可同段混排。
   转义：\, \: \\ \[ \] \n \r；复合值用 json:<base64>，base64 字符集不含逗号冒号方括号，天然免转义。
   同一文件内所有列长度必须一致，否则视为损坏包（E_PACK）。 */
function iniEsc(v) {
  return String(v == null ? '' : v)
    .replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/:/g, '\\:')
    .replace(/\[/g, '\\[').replace(/\]/g, '\\]')
    .replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}
function iniUnesc(s) {
  let o = '', i = 0;
  while (i < s.length) {
    if (s[i] === '\\' && i + 1 < s.length) { const c = s[++i]; o += c === 'n' ? '\n' : (c === 'r' ? '\r' : c); }
    else o += s[i];
    i++;
  }
  return o;
}
function iniSplit(s) {
  const out = []; let cur = '', i = 0;
  while (i < s.length) {
    if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i += 2; continue; }
    if (s[i] === ',') { out.push(iniUnesc(cur)); cur = ''; i++; continue; }
    cur += s[i]; i++;
  }
  out.push(iniUnesc(cur));
  return out;
}
function iniVal(v) {
  if (v !== null && typeof v === 'object')
    return 'json:' + Buffer.from(JSON.stringify(v), 'utf8').toString('base64');
  if (v == null) return '';
  const s = String(v);
  if (typeof v === 'number' || typeof v === 'boolean') return s;
  /* 所有字符串统一 s: 前缀保型：解码器按 mode=s 去前缀，不再靠猜类型 */
  return 's:' + iniEsc(s);
}
function iniDeval(s) {
  if (s === '') return '';
  if (s.indexOf('json:') === 0) { try { return JSON.parse(Buffer.from(s.slice(5), 'base64').toString('utf8')); } catch (e) { return s; } }
  if (s.indexOf('s:') === 0) return s.slice(2);
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s === 'true') return true; if (s === 'false') return false;
  return s;
}
/* 读 ini → { section, scalars, columns, count }；列长不一致返回 null */
function iniParse(text) {
  const lines = String(text || '').split(/\r?\n/), scalars = {}, columns = {}, raw = {}, colLen = {}, pairs = {};
  let section = '', count = null;
  for (const line of lines) {
    const s = line.trim();
    if (!s || s[0] === '#' || s[0] === ';') continue;
    if (s[0] === '[' && s[s.length - 1] === ']') { section = s.slice(1, -1); continue; }
    if (s.indexOf('@array text[') === 0 && s[s.length - 1] === ']') {
      const inner = s.slice('@array text['.length, -1), ci = inner.indexOf(':');
      if (ci < 0) return null;
      const key = iniUnesc(inner.slice(0, ci)), vals = iniSplit(inner.slice(ci + 1)).map(iniDeval);
      if (count === null) count = vals.length;
      columns[key] = vals; raw[key] = iniSplit(inner.slice(ci + 1));
      colLen[key] = vals.length;
    } else {
      const eq = s.indexOf('=');
      if (eq > 0) scalars[s.slice(0, eq).trim()] = iniDeval(s.slice(eq + 1).trim());
      else { const ci = s.indexOf(':'); if (ci > 0) pairs[s.slice(0, ci).trim()] = s.slice(ci + 1).trim(); }
    }
  }
  return { section, scalars, columns, raw, colLen, pairs, count: count || 0 };
}
/* 字段别名（按用户示例：账号密码列名 password，内部字段 pass） */
const INI_ALIAS = { users: { pass: 'password' } };
function aliasOf(dom, k, rev) {
  const m = INI_ALIAS[dom] || {};
  if (rev) for (const x of Object.keys(m)) if (m[x] === k) return x;
  return m[k] || k;
}
/* 条目数组 → ini 文本 */
function iniFromItems(items, section, dom) {
  const keys = [];
  for (const it of items) for (const k of Object.keys(it || {})) if (keys.indexOf(k) < 0) keys.push(k);
  const out = ['[' + section + ']'];
  for (const k of keys)
    out.push('@array text[' + iniEsc(aliasOf(dom, k)) + ':' + items.map(it => iniVal(it[k])).join(',') + ']');
  return out.join('\n') + '\n';
}
/* ini 列 → 条目数组 */
function iniToItems(text, dom, dec) {
  const p = iniParse(text); if (!p) return null;
  const keys = Object.keys(p.columns), lens = keys.map(k => p.colLen[k]);
  if (lens.length && lens.some(x => x !== lens[0])) return null;
  const D = dec || LOCAL_DECODER, n = lens.length ? lens[0] : 0, out = [];
  for (let i = 0; i < n; i++) {
    const o = {};
    for (const k of keys) {
      const mode = D.fields[aliasOf(dom, k, true)] || D.fields[k] || 's';
      const v = decField(p.raw[k][i], mode, D.unknown);
      if (v !== '' && v !== null) o[aliasOf(dom, k, true)] = v;
    }
    out.push(o);
  }
  return out;
}
/* 键值对象 → ini（瞬态域用 __k/__v 两列） */
function iniFromMap(obj, section) {
  const ks = Object.keys(obj || {});
  if (!ks.length) return '[' + section + ']\n';
  return '[' + section + ']\n' +
    '@array text[__k:' + ks.map(iniEsc).join(',') + ']\n' +
    '@array text[__v:' + ks.map(k => iniVal(obj[k])).join(',') + ']\n';
}
function iniToMap(text, dec) {
  const p = iniParse(text); if (!p) return null;
  const K = p.raw.__k || [], V = p.raw.__v || [], o = {};
  const lens = [K.length, V.length];
  if (lens[0] !== lens[1]) return null;
  const D = dec || LOCAL_DECODER;
  for (let i = 0; i < lens[0]; i++) {
    const k = decField(K[i], D.fields.__k || 's', D.unknown);
    if (k) o[String(k)] = decField(V[i], D.fields.__v || 'jsonb64', D.unknown);
  }
  return o;
}
/* 段名（按用户示例用单数）：users→[user] ... */
const INI_SECTION = { users: 'user', keys: 'key', avatars: 'avatar', states: 'state', board: 'board',
  tickets: 'ticket', pending: 'pending', feedback: 'feedback', call: 'call' };
/* ===== 解码器：由 [读取规则] 的 Details 直链从仓库拉取后运行 =====
   中文：解码文件；干什么的：声明每个段、每个字段「怎么解码」。未来改解码方式只改仓库里那份
   decode.ini（配合 Pull code 选版本），不用改 APP / 函数位 / 数据包格式；直链本身也由 repo 配置运行时拼出。
   安全边界：限域名白名单、限 64KB、限 8 秒、只解析声明不执行任意代码、失败回退本地内置等价规则。 */
/* 解码直链本身也动态：由 repo 配置 + 运行时解析出的默认分支拼出，不再写死 main */
function decoderUrl() { return ENV.MKQ_DECODER_URL || PULL.decoderUrl || repoRaw(REPO.decoder); }
const DECODER_CODE = ENV.MKQ_DECODER_CODE || REPO.code;
const DECODER_HOSTS = REPO.hosts.concat(String(ENV.MKQ_DECODER_HOSTS || '').split(',').map(x => x.trim()).filter(Boolean));
const LOCAL_DECODER = {
  format: 'mkq-decoder-1', code: DECODER_CODE, source: 'local-fallback',
  modes: { '读取规则': 'rules', user: 'columns', key: 'columns', avatar: 'columns',
    state: 'columns', board: 'columns', transient: 'map' },
  fields: { id: 's', user: 's', name: 's', password: 's', pass: 's', prefix: 's',
    code: 's', text: 's', ts: 'num', createdAt: 'num', lastLoginAt: 'num', updatedAt: 'num',
    usedAt: 'num', at: 'num', editAt: 'num', level: 'num', used: 'bool',
    key: 'jsonb64', __k: 's', __v: 'jsonb64' },
  unknown: 'skip', arbitration: 'ts'
};
/* 单字段解码：mode 决定怎么把一个原始单元格还原成值 */
function decField(raw, mode, unknown) {
  if (raw === '' || (typeof raw === 'string' && /^\s+$/.test(raw))) return '';
  if (mode === 'jsonb64') {
    if (raw.indexOf('json:') === 0) { try { return JSON.parse(Buffer.from(raw.slice(5), 'base64').toString('utf8')); } catch (e) { return raw; } }
    return mode === 'jsonb64' && raw.indexOf('s:') === 0 ? raw.slice(2) : iniDeval(raw);
  }
  if (mode === 's') return raw.indexOf('s:') === 0 ? iniUnesc(raw.slice(2)) : iniUnesc(raw);
  if (mode === 'num') { const n = Number(iniUnesc(raw)); return Number.isFinite(n) ? n : iniDeval(raw); }
  if (mode === 'bool') return raw === 'true' || raw === 'false' ? raw === 'true' : iniDeval(raw);
  if (mode === '直链') return iniUnesc(raw);
  return (unknown === 'skip') ? iniDeval(raw) : null;
}
/* 拉取仓库解码文件：出站请求，不新增任何入站公网路径 */
function fetchDecoder(url, code, cb) {
  let u;
  try { u = new URL(url); } catch (e) { return cb(null); }
  if (!/^https?:$/.test(u.protocol) || !DECODER_HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h)))
    return cb(null);
  if (code) u.searchParams.set('code', code);
  /* 154：解码文件同样直接拉；不通由内置爬虫兜底，不再另写一套请求逻辑 */
  pullFile(u.toString(), 'decode.ini').then(r => {
    if (!r || !r.b || r.b.length > 65536) return cb(null);
    cb(r.b.toString('utf8'));
  }).catch(() => cb(null));
}
/* 把拉到的 decode.ini 解析成解码器对象；格式/code 不符则不用 */
function parseDecoder(text, code) {
  const p = iniParse(String(text || ''));
  if (!p || p.scalars.format !== 'mkq-decoder-1') return null;
  if (code && p.scalars.code && p.scalars.code !== code) return null;
  const sec = p.raw.section || [], mo = p.raw.mode || [], fk = p.raw.field || [], fd = p.raw.decode || [];
  const modes = {}, fields = {};
  for (let i = 0; i < sec.length; i++) modes[String(sec[i])] = String(mo[i] || iniDeval(mo[i]));
  for (let i = 0; i < fk.length; i++) fields[String(fk[i])] = String(fd[i] || iniDeval(fd[i]));
  return { format: p.scalars.format, code: p.scalars.code || code, source: 'remote',
    modes: Object.keys(modes).length ? modes : LOCAL_DECODER.modes,
    fields: Object.keys(fields).length ? fields : LOCAL_DECODER.fields,
    unknown: p.pairs.unknown || 'skip', arbitration: p.pairs.arbitration || 'ts' };
}
/* iniToItems / iniToMap 接收解码器，按 mode 分派 */
/* ===== 单文件 INI 文档（中文：一个 .ini 里用多个 [段] 分区；干什么的：换平台时整份搬一个文件）===== */
function iniDoc(text) {
  const out = [], lines = String(text || '').split(/\r?\n/);
  let cur = null;
  for (const l of lines) {
    const s = l.trim();
    if (s[0] === '[' && s[s.length - 1] === ']') { cur = { name: s.slice(1, -1), lines: [] }; out.push(cur); }
    else if (cur) cur.lines.push(l);
  }
  return out.map(x => ({ name: x.name, body: x.lines.join('\n'), parse: iniParse(x.lines.join('\n')) }));
}
/* [读取规则] 段（中文：字段怎么读的声明表；干什么的：未来版本加新字段/新段时，旧版按规则退让不炸包）
   Details:直链     → 拉取仓库某个文件来运行解码的直链（中文：解码文件直链）；未来改解码方式只改仓库那份文件
   Pull code:xxxx  → 解码器版本码，定位仓库里对应版本的解码文件
   unknown:skip     → 不认识的段/字段跳过，保证向后兼容
   arbitration:ts   → 导入仍按 ts 逐条裁决 */
function rulesText(entries) {
  return ['[读取规则]',
    'format=mkq-pack-ini-6',
    'version=' + VER,
    'builtAt=' + now(),
    'container=single-ini',
    'encoding=utf8',
    'storage:' + DL_PUBLIC,
    'folder:' + FOLDER_ROOT,
    'arbitration:ts',
    'decoder:fetch-run',
    'Details:' + decoderUrl(),
    'Pull code:' + DECODER_CODE,
    'checksum:sha256',
    'fallback:local',
    'unknown:skip',
    'strict:false',
    '@array text[domains:' + PACK_DOMAINS.join(',') + ']',
    '@array text[transient:' + PACK_TRANSIENT.join(',') + ']',
    '@array text[entries:' + entries.join(',') + ']'].join('\n') + '\n';
}
function readRules(doc) {
  const r = doc.find(x => x.name === '读取规则');
  if (!r || !r.parse) return null;
  return { pairs: r.parse.pairs, scalars: r.parse.scalars,
    columns: r.parse.columns, format: r.parse.scalars.format,
    url: r.parse.pairs.Details || '', pullCode: r.parse.pairs['Pull code'] || '',
    decoderMode: r.parse.pairs.decoder || '', fallback: r.parse.pairs.fallback || '' };
}
/* 单文档构建：段顺序 = [读取规则] + 五个持久域 + [transient] 汇总 */
function iniDocBuild(db) {
  const secs = [];
  for (const d of PACK_DOMAINS) {
    const ad = PACK_ADAPTERS[d], st = ad.store(db);
    const items = Object.keys(st).map(k => ad.exportItem(k, st[k]));
    secs.push({ name: INI_SECTION[d] || d, body: iniFromItems(items, INI_SECTION[d] || d, d), dom: d,
      count: items.length, columns: Object.keys(items[0] || {}).length });
  }
  /* 瞬态汇总成一段，__k 用「域/键」，__v 复合值走 json:base64 */
  const flat = {};
  for (const d of PACK_TRANSIENT) {
    const o = JSON.parse(JSON.stringify(db[d] || {}));
    for (const k of Object.keys(o)) flat[d + '/' + k] = o[k];
  }
  secs.push({ name: 'transient', body: iniFromMap(flat, 'transient'), dom: 'transient',
    count: Object.keys(flat).length, columns: 2 });
  const names = secs.map(s => s.name);
  const text = rulesText(names) + '\n' + secs.map(s => s.body).join('\n');
  return { text: text, sections: secs, names: names };
}
/* 单文档解析 → { rules, domains, transient, sections }；结构不合法返回 null */
async function iniDocRead(text) {
  const doc = iniDoc(text);
  const rules = readRules(doc);
  if (!rules || rules.format !== 'mkq-pack-ini-6') return null;
  /* 关键：按 Details 直链拉取仓库解码文件并运行；失败回退本地内置等价规则，离线也能导入 */
  let dec = null, decoderSource = 'local-fallback';
  if (rules.decoderMode === 'fetch-run' && rules.url) {
    const txt = await new Promise(ok => fetchDecoder(rules.url, rules.pullCode, ok));
    dec = txt ? parseDecoder(txt, rules.pullCode) : null;
    if (dec) decoderSource = 'remote';
  }
  if (!dec) dec = LOCAL_DECODER;
  const unknown = rules.pairs.unknown || dec.unknown || 'skip';
  const sections = [], domains = {}, transient = {}, images = [];
  for (const d of PACK_TRANSIENT) transient[d] = {};
  for (const s of doc) {
    if (s.name === '读取规则') { sections.push({ name: s.name, kind: 'rules' }); continue; }
    /* [image data]：@image <用户名>[图片数据]，一人一行；数据自身不含 [ ] , : */
    if (s.name === IMAGE_SECTION) {
      for (const ln of String(s.body || '').split(/\r?\n/)) {
        const m = /^@image\s+(.+?)\[([^\]]*)\]\s*$/.exec(ln.trim());
        if (m) images.push({ user: m[1], text: m[2] });
      }
      sections.push({ name: s.name, kind: 'image', count: images.length });
      continue;
    }
    const mode = dec.modes[s.name] || (unknown === 'skip' ? 'skip' : null);
    if (mode === 'skip') { sections.push({ name: s.name, kind: 'unknown' }); continue; }
    const p = s.parse;
    if (mode === 'map' || s.name === 'transient') {
      const m = iniToMap(s.body, dec); if (m === null) return null;
      for (const k of Object.keys(m)) {
        const i = k.indexOf('/'); if (i < 0) continue;
        const d = k.slice(0, i), key = k.slice(i + 1);
        if (PACK_TRANSIENT.indexOf(d) >= 0) transient[d][key] = m[k];
        else if (unknown !== 'skip') return null;
      }
      sections.push({ name: s.name, kind: 'transient', mode: mode, count: Object.keys(m).length });
      continue;
    }
    const d = Object.keys(INI_SECTION).find(x => INI_SECTION[x] === s.name);
    if (!d || PACK_DOMAINS.indexOf(d) < 0 || mode !== 'columns') {
      if (unknown !== 'skip') return null;
      sections.push({ name: s.name, kind: 'unknown', mode: mode }); continue;
    }
    const items = iniToItems(s.body, d, dec);
    if (items === null) return null;
    const ts = items.length ? Math.max.apply(null, items.map(x => Number(x && x.ts) || 0)) : 0;
    domains[d] = { ts, items };
    sections.push({ name: s.name, kind: 'domain', dom: d, mode: mode, count: items.length,
      columns: p ? Object.keys(p.columns).length : 0 });
  }
  for (const d of PACK_DOMAINS) if (!domains[d]) domains[d] = { ts: 0, items: [] };
  return { rules: rules, domains: domains, transient: transient, sections: sections,
    images: images, decoder: dec, decoderSource: decoderSource, decoderUrl: rules.url,
    pullCode: rules.pullCode, version: rules.scalars.version, manifest: rules.scalars };
}
/* ===== 数据包 ZIP（中文：压缩包读写；干什么的：把每域数据文件压成一个 .zip，导入时先解压）=====
   纯 Node 内置实现，不引第三方库；deflate 压缩，ZIP64 不涉及（包远小于 4GB）。 */
const zlib = require('zlib');
let CRC_TAB = null;
function crcTable() {
  if (CRC_TAB) return CRC_TAB;
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c; }
  CRC_TAB = t; return t;
}
function crc32(buf) {
  const t = crcTable(); let c = -1;
  for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function zipBuild(entries) {
  const loc = [], cen = []; let off = 0;
  for (const e of entries) {
    const nm = Buffer.from(e.name, 'utf8'), raw = Buffer.from(String(e.data || ''), 'utf8');
    const useDef = raw.length > 32, comp = useDef ? zlib.deflateRawSync(raw, { level: 6 }) : raw;
    const method = useDef ? 8 : 0, crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6);
    lh.writeUInt16LE(method, 8); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nm.length, 26);
    loc.push(lh, nm, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    cen.push(ch, nm);
    off += 30 + nm.length + comp.length;
  }
  const lb = Buffer.concat(loc), cb = Buffer.concat(cen), eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(entries.length, 8);
  eo.writeUInt16LE(entries.length, 10); eo.writeUInt32LE(cb.length, 12); eo.writeUInt32LE(lb.length, 16);
  return Buffer.concat([lb, cb, eo]);
}
function zipRead(buf) {
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--)
    if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  const n = buf.readUInt16LE(e + 10); let q = buf.readUInt32LE(e + 16); const out = {};
  for (let i = 0; i < n && q + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(q) !== 0x02014b50) break;
    const nl = buf.readUInt16LE(q + 28), xl = buf.readUInt16LE(q + 30), cl = buf.readUInt16LE(q + 32);
    const name = buf.toString('utf8', q + 46, q + 46 + nl);
    const method = buf.readUInt16LE(q + 10), cs = buf.readUInt32LE(q + 20);
    const lo = buf.readUInt32LE(q + 42);
    if (lo + 30 <= buf.length && buf.readUInt32LE(lo) === 0x04034b50) {
      const lnl = buf.readUInt16LE(lo + 26), lel = buf.readUInt16LE(lo + 28), st = lo + 30 + lnl + lel;
      const d = buf.subarray(st, st + cs);
      try { out[name] = method === 8 ? zlib.inflateRawSync(d) : Buffer.from(d); }
      catch (er) { return null; }
    }
    q += 46 + nl + xl + cl;
  }
  return out;
}
function zipEntries(p) {
  try {
    const b = fs.readFileSync(p); let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--)
      if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; }
    if (e < 0) return [];
    const n = b.readUInt16LE(e + 10), off = b.readUInt32LE(e + 16), out = [];
    let q = off;
    for (let i = 0; i < n && q + 46 <= b.length; i++) {
      if (b.readUInt32LE(q) !== 0x02014b50) break;
      const nl = b.readUInt16LE(q + 28), xl = b.readUInt16LE(q + 30), cl = b.readUInt16LE(q + 32);
      out.push(b.toString('utf8', q + 46, q + 46 + nl) + '  ' + b.readUInt32LE(q + 24) + 'B');
      q += 46 + nl + xl + cl;
    }
    return out;
  } catch (e) { return []; }
}
function treePath(f) {
  let root;
  if (f.section === 'web') root = f.src === 'server' ? SERVER_ROOT : WEB_ROOT;
  else if (f.section === 'app') root = f.src === 'app' ? appRoot() : null;
  else return null;
  if (!root) return null;
  const p = path.resolve(root, String(f.name || '').replace(/^\/+/, ''));
  return p.indexOf(path.resolve(root)) === 0 ? p : null;
}
function dataEntries(db) {
  const out = [];
  for (const d of PACK_DOMAINS) {
    const st = (PACK_ADAPTERS[d] || {}).store ? PACK_ADAPTERS[d].store(db) : (db[d] || {});
    out.push({ name: d + '.json', section: 'data', src: 'data', side: '数据文件',
      dom: 'data', kind: 'file', readonly: true, bytes: JSON.stringify(st).length });
  }
  for (const d of PACK_TRANSIENT) out.push({ name: 'transient/' + d + '.json',
    section: 'data', src: 'data', side: '数据文件', dom: 'data',
    kind: 'file', readonly: true, bytes: JSON.stringify(db[d] || {}).length });
  return out;
}
function allFiles(db) {
  return webTree().map(x => Object.assign(x, { section: 'web', src: 'public', side: '网页端', readonly: false }))
    .concat(treeOf(SERVER_ROOT, 'web', 'server', '网页端', 400, 1))
    .concat(treeOf(appRoot(), 'app', 'app', '应用端', 300, 2))
    .concat(Object.values(db.hostFiles || {}).filter(x => x.section === 'web' || x.section === 'app')
      .map(x => ({ id: x.id, name: x.name, section: x.section, src: 'host',
        side: x.section === 'web' ? '网页端' : '应用端', dom: x.section,
        kind: 'file', readonly: x.section !== 'web', bytes: String(x.text || '').length, ts: x.ts })))
    .concat(Object.values(db.hostFiles || {}).filter(x => x.section === 'data')
      .map(x => ({ id: x.id, name: x.name, section: 'data', src: 'host', side: '数据文件',
        dom: 'data', kind: 'file', readonly: true, bytes: String(x.text || '').length, ts: x.ts })))
    .concat(dataEntries(db));
}
/* 预览统一入口：三分区「全部文件都能看、都能预览」 */
function filePreview(db, f) {
  if (f.src === 'host') {
    const x = Object.values(db.hostFiles || {}).find(y => y.id === f.id || y.name === f.name);
    return x ? String(x.text || '') : '';
  }
  if (f.section === 'data') {
    const nm = String(f.name || '');
    if (nm.startsWith('transient/')) return JSON.stringify(db[nm.slice(10).replace(/\.json$/, '')] || {}, null, 2);
    const ad = PACK_ADAPTERS[nm.replace(/\.json$/, '')];
    const st = ad ? ad.store(db) : (db[nm.replace(/\.json$/, '')] || {});
    return JSON.stringify(st, null, 2);
  }
  const p = treePath(f);
  if (!p) return '';
  try {
    if (/\.apk$/i.test(p)) {
      const b = fs.readFileSync(p);
      return '[APK 包内条目树]  ' + b.length + 'B  sha256=' +
        crypto.createHash('sha256').update(b).digest('hex') + '\n' + zipEntries(p).join('\n');
    }
    if (BIN_EXT.test(p)) {
      const b = fs.readFileSync(p);
      return '[二进制预览]  ' + b.length + 'B  sha256=' +
        crypto.createHash('sha256').update(b).digest('hex') + '\n' + b.subarray(0, 256).toString('hex');
    }
    return fs.readFileSync(p, 'utf8');
  } catch (e) { return ''; }
}
/* [image data] 段：平台迁移时把头像图片一起带走，段名由 caps.features.dataPack.build.layout 声明 */
const IMAGE_SECTION = 'image data';
const PACK_DOMAINS = ['users', 'keys', 'avatars', 'states', 'board'];
const PACK_TRANSIENT = ['tickets', 'pending', 'feedback', 'call'];
/* ===== 数据包域适配器（P1-1/2/3）=====
   导入 = 又一个带着自己 ts 的端参与多端同步，逐条比，不存在「整域覆盖」。
   exportItem 统一补 ts，put 逐条落地；本地 ts 一律取自该域真实主库，不碰 hostFiles。 */
const PACK_ADAPTERS = {
  users: {
    store: db => (db.accounts = db.accounts || {}),
    localTs: v => Number(v && (v.updatedAt || v.lastLoginAt || v.createdAt)) || 0,
    itemTs: it => Number(it && (it.ts || it.updatedAt || it.lastLoginAt || it.createdAt)) || 0,
    exportItem: (id, v) => Object.assign({ id }, v || {}, { ts: Number(v && (v.updatedAt || v.lastLoginAt || v.createdAt)) || 0 }),
    put: (st, id, it) => { const o = Object.assign({}, it); delete o.id; delete o.ts; st[id] = o; }
  },
  keys: {
    store: db => (db.keys = db.keys || {}),
    localTs: v => Number(v && (v.usedAt || v.at)) || 0,
    itemTs: it => Number(it && (it.ts || it.usedAt || it.at)) || 0,
    exportItem: (id, v) => Object.assign({ id }, v || {}, { ts: Number(v && (v.usedAt || v.at)) || 0 }),
    put: (st, id, it) => { const o = Object.assign({}, it); delete o.ts; st[id] = o; }
  },
  avatars: {
    store: db => (db.avatars = db.avatars || {}),
    localTs: v => Number(v) || 0,
    itemTs: it => Number(it && it.ts) || 0,
    exportItem: (id, v) => ({ id, ts: Number(v) || 0 }),
    put: (st, id, it) => { st[id] = Number(it.ts) || 0; }
  },
  states: {
    store: db => (db.states = db.states || {}),
    localTs: v => Number(v && v.ts) || 0,
    itemTs: it => Number(it && it.ts) || 0,
    exportItem: (id, v) => Object.assign({ id }, v || {}, { ts: Number(v && v.ts) || 0 }),
    put: (st, id, it) => { const o = Object.assign({}, it); delete o.id; st[id] = o; }
  },
  board: {
    store: db => (db.boards = db.boards || {}),
    localTs: v => Number(v && (v.editAt || v.at)) || 0,
    itemTs: it => Number(it && (it.ts || it.editAt || it.at)) || 0,
    exportItem: (id, v) => Object.assign({}, v || {}, { id, ts: Number(v && (v.editAt || v.at)) || 0 }),
    put: (st, id, it) => { const o = Object.assign({}, it); delete o.ts; st[id] = o; }
  }
};

function packManifest(o) {
  const str = JSON.stringify(o);
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return { format: 'mkq-pack-2', domains: PACK_DOMAINS.slice(), transient: PACK_TRANSIENT.slice(),
    checksum: ('00000000' + h.toString(16)).slice(-8), sourcePlatform: 'node-function',
    version: VER, builtAt: now() };
}
function ensureDir(d) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) { } }
/* 加密容器：口令派生密钥 + AES-256-GCM，带校验和；导入时解密校验再按 ts 逐条裁决 */
function packKey(pass) {
  return crypto.createHash('sha256').update('mkq-pack|' + String(pass || '')).digest();
}
function packEncrypt(obj, pass) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', packKey(pass), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { format: 'mkq-pack-2', enc: 'aes-256-gcm', iv: iv.toString('base64'),
    tag: c.getAuthTag().toString('base64'), data: body.toString('base64'),
    checksum: crypto.createHash('sha256').update(body).digest('hex') };
}
function packDecrypt(box, pass) {
  if (!box || box.format !== 'mkq-pack-2' || !box.data) return null;
  try {
    const body = Buffer.from(box.data, 'base64');
    if (crypto.createHash('sha256').update(body).digest('hex') !== box.checksum) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', packKey(pass), Buffer.from(box.iv, 'base64'));
    d.setAuthTag(Buffer.from(box.tag, 'base64'));
    const o = JSON.parse(Buffer.concat([d.update(body), d.final()]).toString('utf8'));
    return o && o.domains ? o : null;
  } catch (e) { return null; }
}
function contentHash(v) {
  return crypto.createHash('sha256').update(String(v == null ? '' : v)).digest('hex').slice(0, 16);
}
function webPath(rel) {
  const p = path.resolve(WEB_ROOT, String(rel || '').replace(/^\/+/, ''));
  return p.indexOf(path.resolve(WEB_ROOT)) === 0 ? p : null;
}
function webTree() {
  const out = [];
  function walk(dir, base) {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const rel = base ? base + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), rel);
      else out.push({ name: rel, dom: 'web', kind: 'file', bytes: (() => { try { return fs.statSync(path.join(dir, e.name)).size; } catch (x) { return 0; } })() });
    }
  }
  walk(WEB_ROOT, '');
  return out.slice(0, 400);
}

async function hostAction(req, res, a, b) {
  const act = String(b.action || '');
  /* ===== Terminal：函数位在网页端文件根目录执行命令，对齐 uppcoder 控制台效果 ===== */
  if (act === 'terminal.run') {
    if (a.level < LV.ROOT) return send(res, 403, { ok: false, err: 'E_ROOT_ONLY' });
    const cmd = String(b.cmd || '').trim();
    if (!cmd || cmd.length > 4096) return send(res, 400, { ok: false, err: 'E_CMD' });
    const cwd = webPath(b.cwd || '');
    if (!cwd) return send(res, 400, { ok: false, err: 'E_CWD' });
    ensureDir(WEB_ROOT);
    /* 真输出：把整条命令的 stderr 重定向进 stdout（中文：错误并入正常输出），
       单条管道才保证跨通道按发生顺序，不再「先整块 stdout 再整块 stderr」。
       红色靠行内错误关键词启发式标记，退出码仍是命令真实退出码。 */
    return new Promise(resolve => {
      let output = '', killed = false;
      const ch = cp.spawn('/bin/sh', ['-c', '( ' + cmd + '\n) 2>&1'], { cwd: cwd || WEB_ROOT,
        env: Object.assign({}, ENV, { HOME: cwd || WEB_ROOT }) });
      ch.stdout.on('data', d => {
        if (output.length >= 262144) return;
        output += String(d).slice(0, 262144 - output.length);
      });
      const tm = setTimeout(() => { killed = true; try { ch.kill('SIGKILL'); } catch (e) { } }, 15000);
      ch.on('error', er => { output += String(er && er.message || er) + '\n'; });
      ch.on('close', code => {
        clearTimeout(tm);
        if (killed) output += '\nE_TIMEOUT';
        const ERR_RE = /(not found|No such file|Permission denied|Syntax error|\bError\b|E_[A-Z_]+|denied|fatal:)/i;
        const parts = output.split('\n');
        const segments = parts.slice(0, 500).map((s, i) => ({ s: s + (i < parts.length - 1 ? '\n' : ''), e: ERR_RE.test(s) }));
        resolve(send(res, 200, { ok: code === 0 && !killed, action: act,
          cwd: cwd || WEB_ROOT, output: output,
          segments: segments, stderrMerged: true, errHeuristic: true,
          code: typeof code === 'number' ? code : 1, merged: true }));
      });
    });
  }
  /* ===== 控制台：三分区文件树 / 详情读取 / 编辑保存（编辑限 root） ===== */
  if (act === 'console.files') {
    /* 控制台仅 root：服务端也要拦，不只靠页面隐藏 */
    if (a.level < LV.ROOT) return send(res, 403, { ok: false, err: 'E_ROOT_ONLY' });
    const sec = String(b.section || ''), db = await read();
    let files = allFiles(db);
    if (sec) files = files.filter(x => x.section === sec);
    /* 图片文件属于「数据文件」：名称带 image/ 前缀，src=avatar，用现成的 avListFiles 列举 */
    if (!sec || sec === 'data') {
      const avs = await avListFiles();
      for (const f of avs) files.push({ id: 'av:' + f.user, name: 'image/' + f.name,
        section: 'data', src: 'avatar', side: '数据文件', dom: 'avatars',
        kind: 'file', readonly: true, bytes: String(f.text || '').length, ts: 0, user: f.user });
    }
    return send(res, 200, { ok: true, action: act, files: files.slice(0, 1200),
      sections: ['web', 'app', 'data'],
      sides: { web: '网页端', app: '应用端', data: '数据文件' },
      allFiles: true, serverRoot: SERVER_ROOT, appRoot: appRoot(),
      note: '按真实目录生成；网页端可写，应用端/数据端只读预览' });
  }
  if (act === 'console.file.get') {
    if (a.level < LV.ROOT) return send(res, 403, { ok: false, err: 'E_ROOT_ONLY' });
    const f = { section: String(b.section || ''), name: String(b.name || ''),
      src: String(b.src || ''), side: String(b.side || ''), id: String(b.id || '') };
    const db = await read();
    /* 打包读取：按域适配器 exportItem 生成条目数组，与导入侧 PACK_ADAPTERS[*].put 完全对称 */
    if (b.pack && f.section === 'data' && !String(f.name || '').startsWith('transient/')) {
      const dom = String(f.name || '').replace(/\.json$/, ''), ad = PACK_ADAPTERS[dom];
      if (ad) {
        const st = ad.store(db), items = Object.keys(st).map(k => ad.exportItem(k, st[k]));
        const t = JSON.stringify(items, null, 2);
        return send(res, 200, { ok: true, action: act, name: f.name, section: 'data',
          side: '数据文件', text: t, readonly: true, hash: contentHash(t), packed: true });
      }
    }
    if (f.src === 'avatar') {
      const avs = await avListFiles();
      const x = avs.find(y => String(y.user) === String(f.id || '').replace(/^av:/, '') ||
        y.name === String(f.name || '').replace(/^image\//, ''));
      const t = x ? String(x.text || '') : '';
      return send(res, 200, { ok: true, action: act, name: f.name, section: 'data',
        side: '数据文件', text: t, readonly: true, hash: contentHash(t) });
    }
    const text = filePreview(db, f);
    if (!text && !treePath(f) && f.src !== 'data' && f.src !== 'host' && f.src !== 'avatar')
      return send(res, 404, { ok: false, err: 'E_NOFILE' });
    const side = f.side || (f.section === 'web' ? '网页端' : (f.section === 'data' ? '数据文件' : '应用端'));
    return send(res, 200, { ok: true, action: act, name: f.name, section: f.section, side,
      text: String(text).slice(0, 262144), readonly: f.section !== 'web', hash: contentHash(text) });
  }
  if (act === 'console.file.save') {
    if (a.level < LV.ROOT) return send(res, 403, { ok: false, err: 'E_ROOT_ONLY' });
    const sec = String(b.section || ''), name = String(b.name || ''), text = String(b.text || '');
    /* 应用端/数据端只读预览，不能改当前 APK/DEX；数据走按 ts 裁决的导入 */
    if (sec !== 'web') return send(res, 403, { ok: false, err: 'E_READONLY' });
    if (text.length > 262144) return send(res, 400, { ok: false, err: 'E_SIZE' });
    const f = { section: 'web', name, src: String(b.src || 'public') };
    return mutate(async db => {
      let p = treePath(f);
      if (f.src === 'host') {
        if (!db.hostFiles) db.hostFiles = {};
        let x = Object.values(db.hostFiles).find(y => y.id === name || y.name === name);
        if (!x) { const id = 'hf' + newId(); x = { id, section: 'web', dom: 'web', name: name || id, by: a.user }; db.hostFiles[id] = x; }
        x.text = text; x.ts = now(); x.by = a.user;
      } else {
        if (!p) return send(res, 400, { ok: false, err: 'E_CWD' });
        ensureDir(path.dirname(p));
        /* 保存即覆盖，不生成 .bak 旧版本 */
        fs.writeFileSync(p, text, 'utf8');
      }
      fpTouch(db, [7, 8]);
      return send(res, 200, { ok: true, action: act, name, side: '网页端',
        hash: contentHash(text), bytes: Buffer.byteLength(text), savedTo: p || 'hostFiles',
        noBak: true, writeThrough: true });
    });
  }
  if (act === 'datapack.export') {
    return mutate(async db => {
      const doc = iniDocBuild(db);
      const text = doc.text, buf = Buffer.from(text, 'utf8');
      ensureDir(PACK_DIR);
      const filename = 'mkq-pack-' + new Date().toISOString().replace(/[:.]/g, '-') + '.ini';
      const full = path.join(PACK_DIR, filename);
      fs.writeFileSync(full, text, 'utf8');
      /* 真输出：路径、段清单、每段行列数、字节、sha256 一次给全 */
      return send(res, 200, { ok: true, action: act, path: full, containerPath: full, filename,
        publicPath: DL_PUBLIC + filename, folderRoot: FOLDER_ROOT,
        needsFolderGrant: true, iniText: text, iniB64: buf.toString('base64'),
        bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        lines: text.split('\n').length - 1,
        sections: doc.sections.map(s => ({ name: s.name, dom: s.dom, count: s.count,
          columns: s.columns, lines: String(s.body).split('\n').length - 1 })),
        format: 'ini', singleFile: true, container: 'single-ini',
        decoderUrl: decoderUrl(), pullCode: DECODER_CODE, decoderMode: 'fetch-run',
        pullLog: PULL_LOG.slice(-12), pullMode: 'direct', crawler: PULL.crawler,
        rules: readRules(iniDoc(text)),
        domains: PACK_DOMAINS.slice(), transient: PACK_TRANSIENT.slice() });
    });
  }
  if (act === 'datapack.import') {
    let pack = b.pack && b.pack.domains ? b.pack : null;
    const pass = String(b.pass || ENV.PACK_PASS || 'mkq');
    let zipNames = [], fromZip = false, iniFiles = [], fromIni = false, docInfo = null;
    /* 单文件 ini：系统选择器选中 .ini → 读 [读取规则] → 各段还原 → 按 ts 逐条裁决 */
    if (!pack && (b.iniB64 || b.iniText)) {
      let text = '';
      try { text = b.iniText ? String(b.iniText) : Buffer.from(String(b.iniB64).replace(/^data:[^,]*,/, ''), 'base64').toString('utf8'); }
      catch (e) { text = ''; }
      docInfo = await iniDocRead(text);
      if (!docInfo) return send(res, 400, { err: 'E_PACK' });
      pack = { domains: docInfo.domains, transient: docInfo.transient,
        version: docInfo.version, manifest: docInfo.manifest, images: docInfo.images };
      fromIni = true;
      iniFiles = docInfo.sections.map(s => ({ name: s.name, kind: s.kind, dom: s.dom, count: s.count, columns: s.columns }));
    }
    /* 兼容旧 zip+ini 包：PK 头 → 解压 → manifest.ini 校验 → 各域 ini 还原 */
    if (!pack && (b.zipB64 || b.zip)) {
      let buf = null;
      try { buf = Buffer.from(String(b.zipB64 || b.zip).replace(/^data:[^,]*,/, ''), 'base64'); } catch (e) { }
      const z = buf && buf.length > 2 && buf[0] === 0x50 && buf[1] === 0x4b ? zipRead(buf) : null;
      if (!z || !z['manifest.ini']) return send(res, 400, { err: 'E_PACK' });
      const mp = iniParse(z['manifest.ini'].toString('utf8'));
      if (!mp || mp.scalars.format !== 'mkq-pack-ini-4' || !mp.columns.domains || !mp.columns.entries)
        return send(res, 400, { err: 'E_PACK' });
      zipNames = Object.keys(z); fromZip = true;
      const domains = {}, transient = {};
      for (const d of PACK_DOMAINS) {
        const nm = d + '.ini', items = z[nm] ? iniToItems(z[nm].toString('utf8'), d) : [];
        if (items === null) return send(res, 400, { err: 'E_PACK' });
        const ts = items.length ? Math.max.apply(null, items.map(x => Number(x && x.ts) || 0)) : 0;
        domains[d] = { ts, items };
        iniFiles.push({ name: nm, kind: 'domain', dom: d, count: items.length,
          columns: Object.keys((iniParse(z[nm].toString('utf8')) || {}).columns || {}).length });
      }
      for (const d of PACK_TRANSIENT) {
        const nm = 'transient/' + d + '.ini', m = z[nm] ? iniToMap(z[nm].toString('utf8')) : {};
        if (m === null) return send(res, 400, { err: 'E_PACK' });
        transient[d] = m;
        iniFiles.push({ name: nm, kind: 'transient', count: Object.keys(m).length });
      }
      pack = { domains, transient, version: mp.scalars.version, manifest: mp.scalars };
    }
    if (!pack && b.filename) {
      const full = path.join(PACK_DIR, path.basename(String(b.filename)));
      try { pack = packDecrypt(JSON.parse(fs.readFileSync(full, 'utf8')), pass); } catch (e) { pack = null; }
    }
    if (!pack && b.box) {
      let bx = b.box;
      if (typeof bx === 'string') { try { bx = JSON.parse(bx); } catch (e) { bx = null; } }
      pack = packDecrypt(bx, pass);
    }
    if (!pack) return send(res, 400, { err: 'E_PACK' });
        return mutate(async db => {
      const arb = {}, covered = [], kept = [], tie = [];
      /* 平台迁移：图片文件从 [image data] 段写回头像存储，按 [avatar] 段同款 ts 裁决 */
      const imageArb = { applied: [], kept: [], tie: [], invalid: [] };
      const imgs = Array.isArray(pack.images) ? pack.images : [];
      const avItems = ((pack.domains && pack.domains.avatars && pack.domains.avatars.items) || []);
      for (const im of imgs) {
        const u = String((im && im.user) || '');
        if (!avSafeName(u)) { imageArb.invalid.push(u); continue; }
        const p = avUnpackText(im.text);
        if (!p) { imageArb.invalid.push(u); continue; }
        const buf = Buffer.from(p.b64, 'base64');
        if (!buf.length || buf.length > AV_MAX || !avStruct(buf, p.mime).ok) {
          imageArb.invalid.push(u); continue;
        }
        const it = avItems.find(x => String(x && x.id) === u);
        const packTs = Number(it && it.ts) || 0;
        const localTs = Number((db.avatars || {})[u]) || 0;
        if (packTs > localTs) {
          await avWrite(u, buf, p.mime);
          await avWriteText(u, im.text);
          db.avatars = db.avatars || {}; db.avatars[u] = packTs;
          imageArb.applied.push(u);
        } else if (packTs === localTs) imageArb.tie.push(u);
        else imageArb.kept.push(u);
      }
      /* 五个持久域逐条按 ts 裁决：包新才落地，本地新则保留，相等不动。
         不再用「域级最大 ts」一次判整域胜负，也不再漏掉 users/keys/avatars 的写入。 */
      for (const d of PACK_DOMAINS) {
        const ad = PACK_ADAPTERS[d], st = ad.store(db);
        const inc = (pack.domains[d] || { items: [] });
        const items = Array.isArray(inc.items) ? inc.items : [];
        const r = { applied: 0, kept: 0, tie: 0, byItemTs: true, packTs: Number(inc.ts) || 0 };
        for (const it of items) {
          if (!it || !it.id) continue;
          const iv = ad.itemTs(it), cv = ad.localTs(st[it.id]);
          if (iv > cv) { ad.put(st, String(it.id), it); r.applied++; }
          else if (iv === cv) r.tie++;
          else r.kept++;
        }
        arb[d] = r;
        if (r.applied) covered.push(d); else if (r.tie) tie.push(d); else kept.push(d);
      }
/* 瞬态逐条按 ts 裁决，包新才落地 */
      const tr = {};
      for (const d of PACK_TRANSIENT) {
        const inc = pack.transient && pack.transient[d] || {};
        if (!db[d]) db[d] = {};
        let n = 0;
        for (const k of Object.keys(inc)) {
          const iv = Number((inc[k] && (inc[k].ts || inc[k].at)) || 0), cv = Number((db[d][k] && (db[d][k].ts || db[d][k].at)) || 0);
          if (!db[d][k] || iv > cv) { db[d][k] = inc[k]; n++; }
        }
        tr[d] = n;
      }
      fpTouch(db, [7]);
      return send(res, 200, { ok: true, action: act, arbitration: arb, covered, kept, tie,
        byTs: true, transientApplied: tr, allDynamic: true,
        format: fromIni ? 'ini' : (fromZip ? 'zip+ini' : 'legacy'),
        singleFile: fromIni, container: fromIni ? 'single-ini' : (fromZip ? 'zip' : ''),
        rules: fromIni && docInfo ? docInfo.rules : null,
        decoderSource: fromIni && docInfo ? docInfo.decoderSource : null,
        decoderUrl: fromIni && docInfo ? docInfo.decoderUrl : null,
        pullCode: fromIni && docInfo ? docInfo.pullCode : null,
        imageArb: imageArb,
        decoderFields: fromIni && docInfo ? Object.keys(docInfo.decoder.fields).length : 0,
        decoderModes: fromIni && docInfo ? Object.keys(docInfo.decoder.modes).length : 0,
        entries: fromIni ? iniFiles.map(x => x.name) : zipNames,
        iniFiles: iniFiles, unpacked: fromZip, sections: docInfo ? docInfo.sections : null });
    });
  }
  if (act === 'console.add') {
    const sec = String(b.section || ''), name = String(b.name || '').trim();
    if (['web', 'app', 'data'].indexOf(sec) < 0 || !name) return send(res, 400, { err: 'E_PARAM' });
    return mutate(async db => {
      if (!db.hostFiles) db.hostFiles = {};
      const id = 'hf' + newId();
      db.hostFiles[id] = { id, section: sec, dom: sec === 'data' ? 'data' : sec, name, ts: now(), by: a.user };
      fpTouch(db, [sec === 'data' ? 7 : 8]);
      return send(res, 200, { ok: true, action: act, item: db.hostFiles[id], pushed: true });
    });
  }
    if (act === 'console.check') {
    const sec = String(b.section || '');
    return mutate(async db => {
      /* 上一轮内容哈希落库：这轮比的是同一份文件的新旧内容，不是文件名或大小 */
      const prev = (db.checkHashes = db.checkHashes || {});
      const rows = [];
      /* 基线 key 必须含来源与唯一 id：同名文件（网页端真实文件 vs 控制台条目）不能串位 */
      const push = (name, side, text, ts, key) => {
        const s = String(text == null ? '' : text), h = contentHash(s);
        const old = prev[key] || '';
        const first = !old, equal = !first && old === h;
        prev[key] = h;
        rows.push({ name, side, kb: +(Buffer.byteLength(s) / 1024).toFixed(2),
          hash: h, prevHash: old, equal, first,
          diffBytes: first ? 0 : (equal ? 0 : Buffer.byteLength(s)), ts: Number(ts) || 0 });
      };
      const K = (side, kind, id) => sec + '|' + side + '|' + kind + '|' + id;
      /* 排查覆盖全文件树：网页端 / 服务端 / 应用端 / 数据端，逐文件比新旧内容哈希 */
      for (const w of allFiles(db).filter(x => !sec || x.section === sec)) {
        let t = ''; try { t = filePreview(db, w); } catch (e) { }
        push(w.name, w.side || '网页端', t, w.ts || 0, K(w.side || '', w.src || '', w.section + '|' + w.name));
      }
      if (!rows.length) push(sec || 'console', '网页端', '', 0, K('网页端', 'empty', sec || 'console'));
      const truncated = rows.length > 300;
      if (truncated) {
        /* 上限内保底覆盖三分区，不让网页端把应用端/数据端全挤掉 */
        const keep = [];
        for (const sd of ['网页端', '应用端', '数据文件'])
          keep.push.apply(keep, rows.filter(x => x.side === sd).slice(0, 100));
        rows.length = 0; rows.push.apply(rows, keep);
      }
      return send(res, 200, { ok: true, action: act, rows, includeEqual: true,
        dynamic: true, byHash: true, compared: true, truncated: truncated });
    });
  }
  return send(res, 400, { err: 'E_ACTION' });
}

R['POST /app/sync'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  if (b && b.action) return hostAction(req, res, a, b);   /* 内部动作分发，公网路径不新增 */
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

/* ---------------- 状态码云同步 ----------------
   进入时：本地拉取服务端码，按 ts 决定谁覆盖谁；随后把本地码上传，服务端在同一
   mutate 里再做一次原子裁决，避免「拉取」与「上传」之间被别的端插队。
   ts 是状态码自身的生成时刻，不用服务器接收时间，多端先后才不会乱。 */
const STATE_CODE = /^MKQ1\.[A-Za-z0-9+/=]+\.[a-z0-9]+$/;
R['GET /state'] = async (req, res) => {
  const { a, db } = await need(req, LV.USER);
  const cur = (db.states && db.states[a.user]) || null;
  /* 按 namespace 分别裁决：不再一份旧 ts 整份盖掉别的模块设置 */
  const ns = cur && cur.ns && typeof cur.ns === 'object' ? cur.ns
    : (cur ? { legacy: { code: String(cur.code || ''), ts: Number(cur.ts) || 0 } } : {});
  const nso = Object.keys(ns).reduce((o, k) => (o[k] = { code: String(ns[k].code || ''), ts: Number(ns[k].ts) || 0 }, o), {});
  /* 旧前端兼容：取 ui / legacy 或 ts 最大的那个 namespace 作为整份码 */
  const pick = nso.ui || nso.legacy || Object.values(nso).sort((x, y) => y.ts - x.ts)[0] || { code: '', ts: 0 };
  return send(res, 200, { ok: true, byNs: true, version: VER, ns: nso, code: pick.code, ts: pick.ts });
};
R['POST /state'] = async (req, res) => {
  const { a } = await need(req, LV.USER), b = await body(req);
  const nsName = String(b.ns || 'ui'), code = String(b.code || ''), t = Number(b.ts);
  if (!/^[a-z0-9_-]{1,32}$/.test(nsName)) fail(400, 'E_NS');
  /* 简单 namespace（语言等）允许短码；MKQ1 状态码仍按原格式校验 */
  if (code && !STATE_CODE.test(code) && !/^[A-Za-z0-9._-]{1,64}$/.test(code)) fail(400, 'E_STATE');
  if (code.length > 8192) fail(400, 'E_STATE');
  if (b.ts === null || b.ts === undefined || b.ts === '' || !Number.isFinite(t) || t < 0 || t > 1e15) fail(400, 'E_TS');
  const out = await mutate(async db => {
    if (!db.states || typeof db.states !== 'object') db.states = {};
    let cur = db.states[a.user];
    if (!cur || !cur.ns) cur = db.states[a.user] = { ns: cur ? { ui: { code: String(cur.code || ''), ts: Number(cur.ts) || 0 } } : {}, at: now() };
    const one = cur.ns[nsName], cts = one ? Number(one.ts) || 0 : 0;
    let winner;
    if (!one || t > cts) { cur.ns[nsName] = { code: code, ts: t }; winner = 'local'; }
    else if (t === cts) winner = 'tie'; else winner = 'server';
    cur.at = now();
    return { winner, ns: nsName, ts: winner === 'server' ? cts : t,
      code: winner === 'server' ? String(one.code || '') : code };
  });
  return send(res, 200, Object.assign({ ok: true, byNs: true }, out));
};

/* ===== 公告节点：扁平表 → 前端可直接渲染的有序数组 =====
   前端 bChildren(p) 按数组顺序过滤，不重排，所以这里按 at 升序；
   同级左→右、上→下；text 与清单同源，不拆两段。 */
function bNodes(db) {
  return Object.values(db.boards || {})
    .filter(n => n && n.id)
    .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0) || String(a.id).localeCompare(String(b.id)))
    .map(n => ({ id: n.id, parent: String(n.parent || ''), kind: n.kind === 'dir' ? 'dir' : 'txt',
      name: String(n.name || ''), text: String(n.text || ''), at: Number(n.at) || 0,
      editAt: Number(n.editAt) || 0, by: String(n.by || '') }));
}
/* 删除分区时连同所有后代一起收走，防孤儿节点 */
function bSubtree(db, id) {
  const out = [], seen = new Set(), q = [id];
  while (q.length && out.length < 5000) {
    const x = q.shift(); if (!x || seen.has(x)) continue;
    seen.add(x); out.push(x);
    for (const n of Object.values(db.boards || {})) if (String(n.parent || '') === x) q.push(n.id);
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
   对外按「用户名.png」寻址，后来的上传无条件覆盖同名文件；压缩在端上完成，
   服务端只做魔数与 64KB 复核，绝不把原始大图读进内存。图片字节走独立 key，
   主库只存 avatars[user]=时间戳（仅作兼容标记，显示不再依赖它）。 */
const AV_MAX = 64 * 1024;
const AV_DIR = path.join(__dirname, '..', '.data', 'av');
const avHash = u => crypto.createHash('sha1').update(String(u || '')).digest('hex').slice(0, 20);
const avKey = u => 'av/' + avHash(u);
/* 文本镜像：图片文件夹下真有一份「用户名.txt」，内容是 base64 文本；
   blob 模式下用同名 key，语义一致。列文件、拉取、APP 持久化都走它。 */
const avTextName = u => String(u || '') + '.txt';
const avTextKey = u => 'av/' + avHash(u) + '.txt';
const avTextFile = u => path.join(AV_DIR, avHash(u) + '.txt');
function avSafeName(u){
  u=String(u||'');
  return !!u && u.length<=64 && !/[\/\ -]/.test(u);
}
async function avWriteText(u, b64){
  const st=blob();
  if(st){await st.set(avTextKey(u),b64);return;}
  fs.mkdirSync(AV_DIR,{recursive:true});
  fs.writeFileSync(avTextFile(u),b64);
}
async function avReadText(u){
  const st=blob();
  if(st){try{return await st.get(avTextKey(u));}catch(e){return null;}}
  try{return fs.readFileSync(avTextFile(u),'utf8');}catch(e){return null;}
}
async function avRemoveText(u){
  const st=blob();
  if(st){try{await st.delete(avTextKey(u));}catch(e){}return;}
  try{fs.unlinkSync(avTextFile(u));}catch(e){}
}
/* 列出图片文件夹下的所有 txt 文件（名字还原成 用户名.txt） */
async function avListFiles(){
  const out=[];
  const st=blob();
  if(st){
   let r;try{r=await st.list({prefix:'av/'});}catch(e){return out;}
   const blobs=r&&r.blobs?r.blobs:[];
   for(const it of blobs){
    const k=String(it&&it.key||'');
    if(!/\.txt$/.test(k))continue;
    const t=await avReadHashText(k);
    if(t)out.push(t);
   }
   return out;
  }
  try{
   for(const f of fs.readdirSync(AV_DIR)){
    if(!/\.txt$/.test(f))continue;
    const t=fs.readFileSync(path.join(AV_DIR,f),'utf8');
    const m=/^mkqav1\|([^|]*)\|([^|]*)\|/.exec(t);
    if(m)out.push({user:m[1],name:avTextName(m[1]),type:m[2],size:Math.max(0,t.length-('mkqav1|'+m[1]+'|'+m[2]+'|').length),text:t});
   }
  }catch(e){}
  return out;
}
/* blob 模式：从 key 反查不出用户名，所以文本自身带头部 mkqav1|user|type|base64 */
async function avReadHashText(k){
  const st=blob();if(!st)return null;
  try{
   const t=await st.get(k);
   if(!t)return null;
   const m=/^mkqav1\|([^|]*)\|([^|]*)\|/.exec(t);
   if(!m)return null;
   return {user:m[1],name:avTextName(m[1]),type:m[2],size:Math.max(0,t.length-('mkqav1|'+m[1]+'|'+m[2]+'|').length),text:t};
  }catch(e){return null;}
}
function avPackText(u,mime,buf){
  return 'mkqav1|'+u+'|'+mime+'|'+buf.toString('base64');
}
function avUnpackText(t){
  const m=/^mkqav1\|([^|]*)\|([^|]*)\|([A-Za-z0-9+/=]+)$/.exec(String(t||''));
  if(!m)return null;
  return {user:m[1],mime:m[2],b64:m[3]};
}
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
/* 真实结构校验：魔数只能证明"像"，结构字段才能证明"完整"。
   截断/补尾/长度错这三种坏字节，原来的魔数检查全部放行，WebView 解码必失败。 */
function avStruct(buf, mime){
 const n=buf.length;
 if(n<100)return {ok:false,why:'字节过短'};
 if(mime==='image/webp'){
  if(!(buf[0]===0x52&&buf[1]===0x49&&buf[2]===0x46&&buf[3]===0x46
      &&buf[8]===0x57&&buf[9]===0x45&&buf[10]===0x42&&buf[11]===0x50))return{ok:false,why:'WEBP 头无效'};
  if(n<20)return{ok:false,why:'WEBP 头不完整'};
  const sz=buf.readUInt32LE(4);
  if(sz!==n-8)return{ok:false,why:'RIFF 长度不符（声明 '+sz+'，实际 '+(n-8)+'）'};
  const ch=buf.toString('ascii',12,16);
  if(ch!=='VP8 '&&ch!=='VP8L'&&ch!=='VP8X')return{ok:false,why:'E_WEBP'};
  if(20+buf.readUInt32LE(16)>n)return{ok:false,why:'编码块数据不完整'};
  return{ok:true,why:'webp '+ch.trim()};
 }
 if(mime==='image/jpeg'){
  if(buf[0]!==0xff||buf[1]!==0xd8)return{ok:false,why:'JPEG 头无效'};
  let e=-1;for(let i=n-2;i>=Math.max(0,n-16);i--)if(buf[i]===0xff&&buf[i+1]===0xd9){e=i;break;}
  if(e<0)return{ok:false,why:'JPEG 缺结束标记（尾部被截断）'};
  return{ok:true,why:'jpeg'};
 }
 if(mime==='image/png'){
  if(!(buf[0]===0x89&&buf[1]===0x50&&buf[2]===0x4e&&buf[3]===0x47))return{ok:false,why:'PNG 头无效'};
  if(buf.toString('ascii',n-8,n-4)!=='IEND')return{ok:false,why:'PNG 缺 IEND（尾部被截断）'};
  return{ok:true,why:'png'};
 }
 return{ok:false,why:'E_FORMAT'};
}
function avParse(d) {
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(d || ''));
  if (!m || m[2].length > 120000) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 100 || buf.length > AV_MAX) return null;
  const mime = 'image/' + m[1];
  const v = avStruct(buf, mime);
  if (!v.ok) return null;          /* 结构不合法：绝不入库 */
  return { buf, mime, check: v.why };
}
R['POST /avatar'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  const b = await body(req);
  const x = avParse(b.img);
  if (!x) fail(400, '头像格式或大小不符（需压缩后 ≤64KB）');
  const at = now();
  await avWrite(a.user, x.buf, x.mime);
  if(avSafeName(a.user)){try{await avWriteText(a.user,avPackText(a.user,x.mime,x.buf));}catch(e){}}
  await mutate(async db => { db.avatars = db.avatars || {}; db.avatars[a.user] = at; });
  return send(res, 200, { ok: true, size: x.buf.length, at, valid: true, check: x.check });
};
R['POST /avatar/del'] = async (req, res) => {
  const { a } = await need(req, LV.USER);
  await avRemove(a.user);
  try{await avRemoveText(a.user);}catch(e){}
  await mutate(async db => { if (db.avatars) delete db.avatars[a.user]; });
  return send(res, 200, { ok: true });
};
/** 直接回头像字节；文件不存在就是 404，前端自动回落到首字母占位。
    不查主库标记：后来的上传已覆盖同名文件，读到的永远是最新一张。 */
async function avServe(req, res, u) {
  if (!u) fail(400, '缺少用户名');
  const r = await avRead(u);
  if (!r || !r.buf.length) return send(res, 404, { err: 'E_NOAVATAR' });
  const chk = avStruct(r.buf, r.mime);
  if (!chk.ok) return send(res, 410, { ok: false, err: '头像数据损坏：' + chk.why, why: chk.why, size: r.buf.length, mime: r.mime });
  const etag = '"' + crypto.createHash('sha1').update(r.buf).digest('hex').slice(0, 16) + '"';
  if (String(req.headers['if-none-match'] || '') === etag) { res.writeHead(304); res.end(); return; }
  res.writeHead(200, {
    'Content-Type': r.mime, 'Content-Length': r.buf.length,
    'Cache-Control': 'public, max-age=60', 'ETag': etag,
    'Access-Control-Allow-Origin': '*'
  });
  res.end(r.buf);
}
/* 拉取文件：列出图片文件夹下所有 .txt（含用户名/类型/大小/合法性） */
R['GET /avatar/files'] = async (req, res) => {
  await need(req, LV.ADMIN);
  const all = await avListFiles();
  const list = [];
  for (const f of all) {
    const p = avUnpackText(f.text);
    let valid = false, why = '文本格式无效';
    if (p) {
      const buf = Buffer.from(p.b64, 'base64');
      const c = avStruct(buf, p.mime);
      valid = c.ok; why = c.why;
      list.push({ user: f.user, name: f.name, type: (p.mime.split('/')[1] || 'webp'),
                  size: buf.length, valid, why, text: f.text });
    } else list.push({ user: f.user, name: f.name, type: f.type, size: f.size, valid, why, text: f.text });
  }
  return send(res, 200, { ok: true, count: list.length, list });
};
/* 单个文本文件：APP 验证账户后按「用户名.txt」拉取，写进自身持久内存 */
R['GET /avatar/text'] = async (req, res) => {
  const m = /[?&]u=([^&]*)/.exec(String(req.url || ''));
  let u = ''; try { u = decodeURIComponent((m && m[1]) || '').slice(0, 64); } catch (e) { }
  if (!avSafeName(u)) fail(400, '用户名不合法');
  await need(req, LV.USER);
  let t = await avReadText(u);
  if (!t) {  /* 兼容旧数据：从图片字节即时生成文本镜像 */
    const r = await avRead(u);
    if (r && r.buf.length && avStruct(r.buf, r.mime).ok) {
      t = avPackText(u, r.mime, r.buf);
      try { await avWriteText(u, t); } catch (e) { }
    }
  }
  if (!t) return send(res, 404, { err: 'E_NOAVTXT' });
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(t), 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*' });
  res.end(t);
};
/* 头像体检：不返回图片字节，只报结构是否合法与原因（给管理栏目定位用） */
R['GET /avatar/check'] = async (req, res) => {
  const m = /[?&]u=([^&]*)/.exec(String(req.url || ''));
  let u = ''; try { u = decodeURIComponent((m && m[1]) || '').slice(0, 64); } catch (e) { }
  const r = await avRead(u);
  if (!r || !r.buf.length) return send(res, 200, { ok: true, exists: false, valid: false, why: 'E_NOAVATAR' });
  const c = avStruct(r.buf, r.mime);
  return send(res, 200, { ok: true, exists: true, valid: c.ok, why: c.why, size: r.buf.length, mime: r.mime, at: r.at });
};
/* 旧查询式入口保留兼容（APP 老版资源仍可显示） */
R['GET /avatar'] = async (req, res) => {
  const m = /[?&]u=([^&]*)/.exec(String(req.url || ''));
  let u = '';
  try { u = decodeURIComponent((m && m[1]) || '').slice(0, 64); } catch (e) { }
  return avServe(req, res, u);
};
/* 用户名.png：对外直观寻址，内部按哈希存一份（中文/特殊字符用户名不会踩路径问题） */
R['GET /avatar/:file'] = async (req, res, p) => {
  let n = '';
  try { n = decodeURIComponent(String(p.file || '')).replace(/\.png$/i, ''); } catch (e) { }
  if (!n || n.length > 64 || /[\/\\\x00-\x1f]/.test(n)) fail(400, '用户名不合法');
  return avServe(req, res, n);
};


/* 存量损坏头像自愈：部署后首个请求清掉结构不合法的旧字节 + 同名 txt + db 标记。
   之前几版只卡新写入，2.21.48 时代的脏数据一直躺在库里，卡片永远"数据损坏"。 */
let avSwept=false;
async function avSweep(){
 if(avSwept)return;avSwept=true;
 const bad=[];
 try{
  const st=blob();
  if(st){
   let r;try{r=await st.list({prefix:'av/'});}catch(e){return;}
   for(const it of ((r&&r.blobs)||[])){
    const k=String(it&&it.key||'');
    if(!k||/\.txt$/.test(k))continue;
    let raw;try{raw=await st.get(k);}catch(e){continue;}
    let o=null;try{o=JSON.parse(raw);}catch(e){}
    const buf=o&&o.b?Buffer.from(o.b,'base64'):null;
    if(buf&&buf.length&&avStruct(buf,o.mime||'image/webp').ok)continue;
    try{await st.delete(k);}catch(e){}
    try{await st.delete(k+'.txt');}catch(e){}
    bad.push(k);
   }
  }else{
   let fs2;try{fs2=require('fs').readdirSync(AV_DIR);}catch(e){return;}
   for(const f of fs2){
    if(!/\.json$/.test(f))continue;
    let o=null;try{o=JSON.parse(require('fs').readFileSync(path.join(AV_DIR,f),'utf8'));}catch(e){}
    const buf=o&&o.b?Buffer.from(o.b,'base64'):null;
    if(buf&&buf.length&&avStruct(buf,o.mime||'image/webp').ok)continue;
    try{require('fs').unlinkSync(path.join(AV_DIR,f));}catch(e){}
    try{require('fs').unlinkSync(path.join(AV_DIR,f.replace(/\.json$/,'.txt')));}catch(e){}
    bad.push('av/'+f.replace(/\.json$/,''));
   }
  }
  if(bad.length){
   await mutate(async db=>{if(!db.avatars)return;
    for(const u of Object.keys(db.avatars))if(bad.indexOf(avKey(u))>=0)delete db.avatars[u];});
   console.error('[AV] 已清理损坏头像',bad.length,'项');
  }
 }catch(e){console.error('[AV] sweep',String(e&&e.message||e));}
}
/* ---------------- 分发 ---------------- */
function match(m, u) {
  let raw = String(u || '/').split('?')[0];
  /* 托管平台有的剥 /api、有的不剥，两种都接住 */
  if (raw.indexOf('/api/') === 0) raw = raw.slice(4);
  const path0 = raw;
  for (const k of Object.keys(R)) {
    const i = k.indexOf(' ');
    if (k.slice(0, i) !== m) continue;
    const t = k.slice(i + 1);
    if (t === path0) return { h: R[k], p: {} };
  }
  /* 按用户名寻址的头像文件：/avatar/<user>.png（后来上传的直接覆盖同名） */
  if (m === 'GET' && path0.indexOf('/avatar/') === 0 && /\.png$/i.test(path0)) {
    return { h: R['GET /avatar/:file'], p: { file: path0.slice('/avatar/'.length) } };
  }
  return null;
}
async function handle(req, res) {
  try {
    await avSweep();
    const r = match(String(req.method || 'GET').toUpperCase(), req.url || '/');
    if (!r) return send(res, 404, { err: 'E_ROUTE' });
    await r.h(req, res, r.p);
  } catch (e) {
    if (res.headersSent || res.writableEnded) return;
    if (e instanceof HttpError) return send(res, e.status, { err: e.message });
    console.error('[ERR]', req.method, req.url, e);
    return send(res, 500, { err: 'E_SERVER', msg: String(e && e.message || e), ver: VER });
  }
}
/* ===== C：按文件修改时间热重载 =====
   按修改时间/大小/内容指纹判变化（同秒覆盖、等长替换也能命中）；
   覆盖 app.js 后下一次请求即重新加载本模块，不再依赖平台「重新部署」/进程重启；
   纯函数位改动，不动 DEX、不新增公网路径、不需要令牌。 */
function __selfSig() {
  try {
    const st = fs.statSync(__filename);
    const body = fs.readFileSync(__filename);
    return st.mtimeMs + '|' + st.size + '|' + crypto.createHash('sha256').update(body).digest('hex');
  } catch (e) { return ''; }
}
let __selfMtime = __selfSig();
module.exports = (req, res) => {
  const m = __selfSig();
  if (m && m !== __selfMtime) {
    __selfMtime = m;
    try { delete require.cache[__filename]; const fresh = require(__filename); return fresh(req, res); }
    catch (e) { return send(res, 500, { err: 'E_RELOAD', msg: String(e && e.message || e) }); }
  }
  return handle(req, res);
};
