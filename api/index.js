'use strict';
const _mods={};
function __mod(n){return _mods[n];}
//===== http.js =====
_mods['http']=(()=>{
function send(res, c, d, h) {
  const b = JSON.stringify(d);
  res.writeHead(c, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(b), 'Cache-Control': 'no-store' }, h || {}));
  res.end(b);
}
function body(req) {
  return new Promise(ok => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { ok({}); } });
  });
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = v => String(v == null ? '' : v).trim();

return { send, body, esc, str };
})();
//===== auth.js =====
_mods['auth']=(()=>{
// 权限等级：0 访客 / 1 普通用户 / 2 管理员 / 3 ROOT
const ROOT_USER = process.env.ROOT_USER || 'root';
const ROOT_PASS = process.env.ROOT_PASS || '12345678';
const MINUTES = 30, TICKET_MIN = 120, COOKIE = 'mkq_sess';

const ROOT = { user: ROOT_USER, pass: ROOT_PASS, level: 3, name: null, createdAt: 0, lastLoginAt: 0, disabled: false, key: null };

function valUser(u) { return /^[A-Za-z0-9_]{3,20}$/.test(u); }
function valPass(p) { return typeof p === 'string' && p.length >= 6 && p.length <= 64; }

// 唯一的管理规则：只能管理「等级比自己低」的账号；任何人都不能管理自己；ROOT 不在库里，永远管不到
function canManage(me, target) {
  if (!me || me.disabled || !target || target.user === me.user) return false;
  return target.level < me.level;
}
function canCreate(me, level) { return !!me && !me.disabled && me.level >= 3 && (level === 1 || level === 2); }
function canGenKey(me) { return !!me && !me.disabled && me.level >= 2; }
function canQueue(me) { return !!me && !me.disabled && me.level >= 2; }

// 对外展示：本人返回密码；其他人只有管理员及以上能看到密码（ROOT 看全部）
function pub(a, viewer) {
  const self = viewer && viewer.user === a.user;
  const seePass = self || (viewer && !viewer.disabled && viewer.level >= 2 && a.level < viewer.level);
  const o = { user: a.user, name: a.name || null, level: a.level, createdAt: a.createdAt, lastLoginAt: a.lastLoginAt || 0, disabled: !!a.disabled };
  if (seePass) o.pass = a.pass;
  if (self || (viewer && viewer.level >= 2)) {
    o.key = a.key ? a.key.code : null;
    o.keyUsed = !!(a.key && a.key.used);
  }
  return o;
}

return { ROOT_USER, ROOT_PASS, MINUTES, TICKET_MIN, COOKIE, ROOT, valUser, valPass, canManage, canCreate, canGenKey, canQueue, pub };
})();
//===== db.js =====
_mods['db']=(()=>{
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const A = __mod('auth');

const ENV = process.env;
const DB_FILE = ENV.DB_FILE || path.join(__dirname, '..', '.data', 'db.json');
const DEF = { accounts: {}, tickets: {}, seq: 0, keys: {}, sessions: {}, open: true, notice: '' };
const now = () => Date.now();
const newId = () => crypto.randomBytes(9).toString('hex');
const genKey = () => 'PP-' + crypto.randomBytes(4).toString('hex').toUpperCase() + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();

let kv = null;
function K() { if (kv) return kv; const u = ENV.KV_REST_API_URL || '', t = ENV.KV_REST_API_TOKEN || ''; if (!u || !t) return null; return kv = { u: u.replace(/\/$/, ''), t }; }
async function kvGet(k) { const c = K(); if (!c) return null; const r = await fetch(c.u + '/get/' + encodeURIComponent(k), { headers: { Authorization: 'Bearer ' + c.t } }); const j = await r.json(); return j.result == null ? null : j.result; }
async function kvSet(k, v) { const c = K(); if (!c) return; await fetch(c.u + '/set/' + encodeURIComponent(k), { method: 'POST', headers: { Authorization: 'Bearer ' + c.t, 'Content-Type': 'application/json' }, body: JSON.stringify({ value: v }) }); }

let mem = null;
const _memReload = () => { mem = null; };
function load() {
  if (mem) return mem;
  _memReload();
  try { mem = Object.assign({}, DEF, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); }
  catch (e) { mem = JSON.parse(JSON.stringify(DEF)); }
  for (const k of Object.keys(DEF)) if (mem[k] == null) mem[k] = JSON.parse(JSON.stringify(DEF[k]));
  return mem;
}
function save() { try { fs.mkdirSync(path.dirname(DB_FILE), { recursive: true }); fs.writeFileSync(DB_FILE, JSON.stringify(mem)); } catch (e) { } }
async function read() {
  if (K()) {
    let s = await kvGet('db');
    for (let i = 0; i < 3 && s != null; i++) { try { const o = JSON.parse(s); if (o && typeof o === 'object' && o.sessions) break; } catch (e) {} console.error('KV db 数据异常，重试(' + (i + 1) + '/3)'); await new Promise(r => setTimeout(r, 300)); s = await kvGet('db'); }
    let d;
    try { d = s ? Object.assign({}, DEF, JSON.parse(s)) : JSON.parse(JSON.stringify(DEF)); } catch (e) { d = JSON.parse(JSON.stringify(DEF)); }
    for (const k of Object.keys(DEF)) if (d[k] == null) d[k] = JSON.parse(JSON.stringify(DEF[k]));
    return d;
  }
  return load();
}
// 每次修改都写回：KV 模式写云端，本地模式写文件
async function write(d) {
  if (K()) { try { await kvSet('db', JSON.stringify(d)); } catch (e) { } return; }
  mem = d; save();
}

function find(db, name) { if (name === A.ROOT_USER) return A.ROOT; return db.accounts[name] || null; }

/* 会话：内存快表 + 数据库持久化。每次都查：内存没有就回库里查，查到写回内存 */
function cookieR(r) { const o = {}; String(r.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
function sExp() { return now() + A.MINUTES * 60000; }
function createSession(db, user) {
  const id = newId();
  db.sessions[id] = { id, user, exp: sExp() };
  return A.COOKIE + '=' + id + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + (A.MINUTES * 60);
}
function destroySession(db, req) {
  const id = cookieR(req)[A.COOKIE];
  if (id && db.sessions[id]) delete db.sessions[id];
  return A.COOKIE + '=; HttpOnly; Path=/; Max-Age=0';
}
async function me(db, req) {
  const id = cookieR(req)[A.COOKIE];
  if (!id) return null;
  const t = now();
  let s = db.sessions[id];
  if (s && s.exp < t) { delete db.sessions[id]; await write(db); return null; }
  if (!s) return null;                       // 没有会话
  if (s.exp - t < 5 * 60000) { s.exp = sExp(); await write(db); }   // 临近过期才续期，避免每个请求都写库
  const a = find(db, s.user);
  if (!a) return null;
  if (a.disabled) return { user: s.user, level: 0, disabled: true };
  return a;
}

return { _memReload, DB_FILE, DEF, now, newId, genKey, read, write, find, cookieR, createSession, destroySession, me };

})();
//===== keys.js =====
_mods['keys']=(()=>{
const { genKey, now, newId } = __mod('db');

// 生成一枚独立秘钥，进入秘钥队列
function makeLoose(db, by) {
  const id = newId();
  db.keys[id] = { id, code: genKey(), used: false, usedBy: null, by, at: now() };
  return db.keys[id];
}
// 生成一枚绑定到某账号的秘钥（新建账号 / 补发）；补发时旧秘钥作废
function bindTo(db, acc, by) {
  if (acc.key) {
    const old = Object.values(db.keys).find(k => k.code === acc.key.code);
    if (old && !old.used) { old.used = true; old.usedBy = '(已补发作废)'; }
  }
  const k = makeLoose(db, by);
  acc.key = { code: k.code, used: false };
  return k.code;
}
// 账号登录即启用其绑定秘钥
function consumeAccountKey(db, acc) {
  if (acc.key && !acc.key.used) {
    acc.key.used = true;
    const k = Object.values(db.keys).find(x => x.code === acc.key.code);
    if (k && !k.used) { k.used = true; k.usedBy = acc.user; }
  }
}
function findUsable(db, code) {
  const up = code.toUpperCase();
  return Object.values(db.keys).find(k => k.code.toUpperCase() === up) || null;
}
function ownerOf(db, code) {
  const up = code.toUpperCase();
  return Object.values(db.accounts).find(a => a.key && a.key.code.toUpperCase() === up) || null;
}

return { makeLoose, bindTo, consumeAccountKey, findUsable, ownerOf };
})();
//===== tickets.js =====
_mods['tickets']=(()=>{
const { now, read } = __mod('db');
const sweepDb = db => { sweep(db); };

// 逾期(120分钟)的号自动作废
function sweep(db) {
  let changed = false; const t = now();
  Object.values(db.tickets).forEach(tk => {
    if (tk.state === 'waiting' && tk.expiresAt < t) { tk.state = 'expired'; tk.doneAt = t; changed = true; }
  });
  return changed;
}
// 排队列表：按取号时间先后，pos 从 1 开始
function qList(db) {
  sweep(db);
  return Object.values(db.tickets).filter(t => t.state === 'waiting')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((t, i) => ({ no: t.no, pos: i + 1, user: t.user, at: t.createdAt }));
}
function waitingOf(db, user) { return qList(db).find(t => t.user === user) || null; }
function fmtNo(n) { return String(n).padStart(3, '0'); }

return { sweep, sweepDb, qList, waitingOf, fmtNo, read };
})();
//===== rauth.js =====
_mods['rauth']=(()=>{
const A = __mod('auth'), D = __mod('db'), { send, body, str } = __mod('http');
const K = __mod('keys'); const T = __mod('tickets');

const R = {};

// 状态：任何人（含访客）都能看；不泄露任何人的密码和秘钥
R['GET /api/status'] = async (req, res) => {
  const db = await D.read();
  const a = await D.me(db, req);
  const q = T.qList(db);
  let my = null;
  if (a && a.level >= 1 && !a.disabled) {
    const t = q.find(x => x.user === a.user) || null;
    my = t ? { no: t.no, pos: t.pos, at: t.at } : null;
  }
  send(res, 200, {
    ok: true, open: db.open, notice: db.notice,
    me: a ? { user: a.user, level: a.disabled ? 0 : a.level, disabled: !!a.disabled } : null,
    queue: q.map(t => Object.assign({}, t, { mine: !!(a && a.level >= 1 && t.user === a.user) })),
    my,
  });
};

R['POST /api/login'] = async (req, res) => {
  const b = req._b || await body(req), db = await D.read();
  const a = D.find(db, str(b.user || b.username || b.name));
  if (!a || a.pass !== String(b.pass != null ? b.pass : b.password || '')) return send(res, 401, { err: '账号或密码错误' });
  if (a.disabled) return send(res, 403, { err: '账号已禁用' });
  K.consumeAccountKey(db, a);
  a.lastLoginAt = D.now();
  const cookie = D.createSession(db, a.user);
  await D.write(db);
  send(res, 200, { ok: true, level: a.level }, { 'Set-Cookie': cookie });
};

R['POST /api/logout'] = async (req, res) => {
  const db = await D.read();
  const cookie = D.destroySession(db, req);
  await D.write(db);
  send(res, 200, { ok: true }, { 'Set-Cookie': cookie });
};

// 秘钥注册：秘钥一次性，用完即封存；注册后直接登录
R['POST /api/register'] = async (req, res) => {
  const b = req._b || await body(req);
  const user = str(b.user || b.username || b.name), pass = String(b.pass != null ? b.pass : b.password || ''), key = str(b.key);
  if (!A.valUser(user)) return send(res, 400, { err: '用户名需 3-20 位字母/数字/下划线' });
  if (!A.valPass(pass)) return send(res, 400, { err: '密码至少 6 位' });
  if (!key) return send(res, 400, { err: '请填写秘钥' });
  const db = await D.read();
  if (user === A.ROOT_USER || db.accounts[user]) return send(res, 409, { err: '账号已存在' });
  const k = K.findUsable(db, key);
  if (!k) return send(res, 400, { err: '秘钥无效' });
  if (k.used) return send(res, 400, { err: '该秘钥已被 ' + (k.usedBy || '他人') + ' 使用' });
  if (K.ownerOf(db, k.code)) return send(res, 400, { err: '该秘钥属于已有账号，不能重复注册' });
  k.used = true; k.usedBy = user;
  db.accounts[user] = { user, pass, level: 1, name: null, createdAt: D.now(), lastLoginAt: D.now(), disabled: false, key: { code: k.code, used: true } };
  const cookie = D.createSession(db, user);
  await D.write(db);
  send(res, 200, { ok: true, level: 1 }, { 'Set-Cookie': cookie });
};

// 改自己的密码：1/2/3 级都能改；ROOT 密码只认环境变量
R['POST /api/chpass'] = async (req, res) => {
  const db = await D.read();
  const a = await D.me(db, req);
  if (!a || a.disabled || a.level < 1) return send(res, 401, { err: '请先登录' });
  const b = await body(req), old = String(b.old || ''), re = String(b.re || ''), np = String(b.pass != null ? b.pass : b.password || '');
  if (a.user === A.ROOT_USER) return send(res, 200, { ok: true, msg: 'ROOT 密码请在服务器环境变量 ROOT_PASS 中修改并重新部署' });
  if (a.pass !== old) return send(res, 400, { err: '旧密码错误' });
  if (old !== re) return send(res, 400, { err: '重复旧密码不一致' });
  if (!A.valPass(np)) return send(res, 400, { err: '新密码至少 6 位' });
  if (np === old) return send(res, 400, { err: '新密码不能与旧密码相同' });
  db.accounts[a.user].pass = np;
  const cookie = D.createSession(db, a.user);   // 改完自动重新登录
  await D.write(db);
  send(res, 200, { ok: true }, { 'Set-Cookie': cookie });
};

return R;
})();
//===== rtickets.js =====
_mods['rtickets']=(()=>{
const A = __mod('auth'), D = __mod('db'), T = __mod('tickets');
const { send, body, str } = __mod('http');

const R = {};
const authed = async (req, res, min) => {
  const db = await D.read();
  const a = await D.me(db, req);
  if (!a || a.disabled || a.level < min) { send(res, min === 1 ? 401 : 403, { err: min === 1 ? '请先登录' : '无权限' }); return null; }
  return { db, a };
};

// 取号（1 级起）；同时只排一个号
R['POST /api/take'] = async (req, res) => {
  const c = await authed(req, res, 1); if (!c) return;
  const { db, a } = c;
  if (!db.open) return send(res, 400, { err: '当前已暂停取号' });
  T.sweep(db);
  if (T.waitingOf(db, a.user)) return send(res, 409, { err: '您已在排队中' });
  db.seq = (db.seq || 0) + 1;
  const no = T.fmtNo(db.seq), t = D.now();
  db.tickets[no] = { no, user: a.user, state: 'waiting', createdAt: t, expiresAt: t + A.TICKET_MIN * 60000, doneAt: 0 };
  await D.write(db);
  send(res, 200, { ok: true, no, pos: T.qList(db).length });
};

// 取消：自己的号随时可取消；管理员及以上可取消任何人的号
R['POST /api/cancel'] = async (req, res) => {
  const c = await authed(req, res, 1); if (!c) return;
  const { db, a } = c;
  const b = await body(req);
  const t = db.tickets[str(b.no)];
  if (!t || t.state !== 'waiting') return send(res, 404, { err: '该号不在排队中' });
  if (t.user !== a.user && a.level < 2) return send(res, 403, { err: '只能取消自己的号' });
  t.state = 'canceled'; t.doneAt = D.now();
  await D.write(db);
  send(res, 200, { ok: true });
};

// 下面全部：管理员及以上
R['POST /api/admin/toggle'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  c.db.open = !c.db.open;
  await D.write(c.db);
  send(res, 200, { ok: true, open: c.db.open });
};
R['POST /api/admin/next'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const q = T.qList(c.db);
  if (!q.length) return send(res, 404, { err: '没有等待中的号' });
  send(res, 200, { ok: true, ticket: q[0] });
};
R['POST /api/admin/done'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const b = await body(req);
  const no = str(b.no) || (T.qList(c.db)[0] || {}).no;
  const t = c.db.tickets[no];
  if (!t || t.state !== 'waiting') return send(res, 404, { err: '该号不在排队中' });
  t.state = 'done'; t.doneAt = D.now();
  await D.write(c.db);
  send(res, 200, { ok: true });
};
R['POST /api/admin/remove'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const b = await body(req);
  const no = str(b.no) || (T.qList(c.db)[0] || {}).no;
  const t = c.db.tickets[no];
  if (!t || t.state !== 'waiting') return send(res, 404, { err: '该号不在排队中' });
  t.state = 'canceled'; t.doneAt = D.now();
  await D.write(c.db);
  send(res, 200, { ok: true });
};
R['POST /api/admin/reset'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  Object.values(c.db.tickets).forEach(t => { if (t.state === 'waiting') { t.state = 'canceled'; t.doneAt = D.now(); } });
  c.db.seq = 0;
  await D.write(c.db);
  send(res, 200, { ok: true });
};

// 旧页面兼容：改密码字段用 username/password/role
R['POST /api/accounts'] = R['POST /api/admin/create'];
R['POST /api/tickets/call'] = R['POST /api/admin/next'];
R['DELETE /api/accounts/:user'] = async (req, res) => {
  req._b = { user: req.params.user };
  return R['POST /api/admin/deluser'](req, res);
};
R['POST /api/accounts/:user/role'] = async (req, res) => {
  const b = await body(req);
  const lv = b.level != null ? Number(b.level) : (b.role === 'admin' ? 2 : 1);
  req._b = Object.assign({}, b, { user: req.params.user, level: lv });
  return R['POST /api/admin/setrole'](req, res);
};
R['POST /api/accounts/:user/toggle'] = async (req, res) => {
  req._b = { user: req.params.user };
  return R['POST /api/admin/toggleuser'](req, res);
};
R['POST /api/accounts/:user/reset'] = async (req, res) => {
  const b = await body(req);
  req._b = { user: req.params.user, pass: String(b.pass != null ? b.pass : b.password || '') };
  return R['POST /api/admin/resetpass'](req, res);
};

return R;
})();
//===== admin.js =====
_mods['admin']=(()=>{
const A = __mod('auth'), D = __mod('db'), K = __mod('keys'), T = __mod('tickets');
const { send, body, str } = __mod('http');

const R = {};
const authed = async (req, res, min) => {
  const db = await D.read();
  const a = await D.me(db, req);
  if (!a || a.disabled || a.level < min) { send(res, 403, { err: '无权限' }); return null; }
  return { db, a };
};
// 取目标账号：必须「等级低于自己」；ROOT 不在库里，任何人都管不到
const target = (db, a, name) => {
  if (!name || name === A.ROOT_USER) return null;
  const t = db.accounts[name];
  return A.canManage(a, t) ? t : null;
};

// 账号列表：自己 + 所有等级低于自己的账号；只有管理员及以上能看，普通用户只看自己
R['GET /api/admin/users'] = async (req, res) => {
  const c = await authed(req, res, 1); if (!c) return;
  const { db, a } = c;
  const list = Object.values(db.accounts)
    .filter(u => u.user === a.user || u.level < a.level)
    .map(u => A.pub(u, a));
  send(res, 200, { ok: true, list });
};

// 单个账号详情（含密码 / 秘钥）：同样遵守「只能看等级低于自己的」
R['GET /api/admin/account'] = async (req, res) => {
  const c = await authed(req, res, 1); if (!c) return;
  const { db, a } = c;
  const name = str(String(req.url.split('?')[1] || '').replace(/^user=/, ''));
  if (name === a.user) return send(res, 200, { ok: true, account: A.pub(a, a) });
  const t = target(db, a, name);
  if (!t) return send(res, 404, { err: '账号不存在或无权查看' });
  send(res, 200, { ok: true, account: A.pub(t, a) });
};

// 新建空账号：ROOT 手动填用户名 / 密码 / 权限等级，秘钥自动生成
R['POST /api/admin/create'] = async (req, res) => {
  const c = await authed(req, res, 3); if (!c) return;
  const { db, a } = c;
  const b = await body(req), user = str(b.user), pass = String(b.pass != null ? b.pass : b.password || ''), lv = Number(b.level);
  if (!A.valUser(user)) return send(res, 400, { err: '用户名需 3-20 位字母/数字/下划线' });
  if (!A.valPass(pass)) return send(res, 400, { err: '密码至少 6 位' });
  if (!A.canCreate(a, lv)) return send(res, 400, { err: '权限等级只能选 1（普通用户）或 2（管理员）' });
  if (user === A.ROOT_USER || db.accounts[user]) return send(res, 409, { err: '账号已存在' });
  const acc = { user, pass, level: lv, name: null, createdAt: D.now(), lastLoginAt: 0, disabled: false, key: null };
  const code = K.bindTo(db, acc, a.user);
  db.accounts[user] = acc;
  await D.write(db);
  send(res, 200, { ok: true, account: Object.assign({}, A.pub(acc, a), { pass: acc.pass, key: code, keyUsed: false }) });
};

// 提权 / 降权：仅 ROOT，普通用户 ⇄ 管理员
R['POST /api/admin/setrole'] = async (req, res) => {
  const c = await authed(req, res, 3); if (!c) return;
  const { db, a } = c;
  const b = await body(req), lv = Number(b.level);
  const t = target(db, a, str(b.user));
  if (!t) return send(res, 404, { err: '账号不存在或无权管理' });
  if (![1, 2].includes(lv)) return send(res, 400, { err: '权限只能是普通用户（1）或管理员（2）' });
  t.level = lv;
  await D.write(db);
  send(res, 200, { ok: true, level: lv });
};

// 重置密码（新密码只显示一次，由调用方展示）
R['POST /api/admin/resetpass'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c;
  const b = await body(req), p = String(b.pass != null ? b.pass : b.password || '');
  if (!A.valPass(p)) return send(res, 400, { err: '密码至少 6 位' });
  const t = target(db, a, str(b.user));
  if (!t) return send(res, 404, { err: '账号不存在或无权管理' });
  t.pass = p;
  await D.write(db);
  send(res, 200, { ok: true });
};

// 禁用 / 解禁
R['POST /api/admin/toggleuser'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c;
  const t = target(db, a, str((await body(req)).user));
  if (!t) return send(res, 404, { err: '账号不存在或无权管理' });
  t.disabled = !t.disabled;
  if (t.disabled) {   // 禁用即踢下线：清掉该账号所有会话
    Object.keys(db.sessions).forEach(k => { if (db.sessions[k].user === t.user) delete db.sessions[k]; });
  }
  await D.write(db);
  send(res, 200, { ok: true, disabled: t.disabled });
};

// 改昵称（队列里显示的名字）
R['POST /api/admin/setname'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c;
  const b = await body(req);
  const t = target(db, a, str(b.user));
  if (!t) return send(res, 404, { err: '账号不存在或无权管理' });
  t.name = str(b.name).slice(0, 20) || null;
  await D.write(db);
  send(res, 200, { ok: true, name: t.name });
};

// 删除账户：必须输入「对方当前密码」；其排队的号一并取消
R['POST /api/admin/deluser'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c;
  const b = await body(req);
  const t = target(db, a, str(b.user));
  if (!t) return send(res, 404, { err: '账号不存在或无权管理' });
  if (t.pass !== String(b.pass != null ? b.pass : b.password || '')) return send(res, 400, { err: '对方密码错误' });
  delete db.accounts[t.user];
  Object.values(db.tickets).forEach(x => { if (x.user === t.user && x.state === 'waiting') { x.state = 'canceled'; x.doneAt = D.now(); } });
  Object.keys(db.sessions).forEach(k => { if (db.sessions[k].user === t.user) delete db.sessions[k]; });
  await D.write(db);
  send(res, 200, { ok: true });
};

/* ===== 秘钥 ===== */
// 秘钥队列：管理员及以上看全部；普通用户只看自己的
R['GET /api/admin/keys'] = async (req, res) => {
  const c = await authed(req, res, 1); if (!c) return;
  const { db, a } = c;
  const list = Object.values(db.keys)
    .filter(k => a.level >= 2 || k.by === a.user || k.usedBy === a.user)
    .sort((x, y) => y.at - x.at)
    .map(k => ({ id: k.id, code: k.code, used: !!k.used, usedBy: k.usedBy, by: k.by, at: k.at, canDel: !k.used && k.by === a.user && a.level >= 2 }));
  send(res, 200, { ok: true, list });
};

// 生成秘钥
R['POST /api/admin/genkey'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const k = K.makeLoose(c.db, c.a.user);
  await D.write(c.db);
  send(res, 200, { ok: true, key: k });
};

// 给已有账号补发秘钥：旧未用秘钥作废
R['POST /api/admin/rekey'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c;
  const t = target(db, a, str((await body(req)).user));
  if (!t) return send(res, 404, { err: '账号不存在或无权管理' });
  const code = K.bindTo(db, t, a.user);
  await D.write(db);
  send(res, 200, { ok: true, key: { code, used: false } });
};

// 删除秘钥：只能删「自己生成的、还没启用」的
R['POST /api/admin/delkey'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c;
  const k = db.keys[str((await body(req)).id)];
  if (!k) return send(res, 404, { err: '秘钥不存在' });
  if (k.used || k.by !== a.user) return send(res, 403, { err: '只能删除自己生成的未启用秘钥' });
  delete db.keys[k.id];
  // 如果它还绑在某个账号上，一并解绑
  Object.values(db.accounts).forEach(acc => { if (acc.key && acc.key.code === k.code) acc.key = null; });
  await D.write(db);
  send(res, 200, { ok: true });
};

// ---- 兼容旧版页面的接口 ----
// 旧页面删除账号前的"验密码"步骤；新页面两步合一，这里直接复用同一校验
R['POST /api/admin/delcheck'] = R['POST /api/admin/deluser'];

R['GET /api/accounts'] = A['GET /api/admin/users'];
R['GET /api/tickets'] = A['GET /api/overview'];
// 旧页面用的概览/列表：统一返回 {ok, list}
R['GET /api/overview'] = async (req, res) => {
  const db0 = await D.read(); const me0 = await D.me(db0, req);
  if (!me0 || me0.disabled || me0.level < 1) return send(res, me0 && me0.level >= 1 ? 403 : 401, { err: me0 ? '无权限' : '请先登录' });
  const a = me0, db = db0;
  const list = Object.values(db.accounts).filter(u => u.user === a.user || u.level < a.level).map(u => A.pub(u, a));
  const waiting = T.qList(db).map(t => ({ id: t.no, no: t.no, user: t.user, pos: t.pos, at: t.at, state: 'waiting' }));
  send(res, 200, { ok: true, list, accounts: list, users: list, tickets: waiting, queue: waiting, open: db.open, notice: db.notice, me: { user: a.user, level: a.level, role: a.level } });
};
R['GET /api/my'] = async (req, res) => {
  const db = await D.read(); const a = await D.me(db, req);
  if (!a || a.disabled || a.level < 1) return send(res, a && !a.disabled ? 403 : 401, { err: a ? '无权限' : '请先登录' });
  const t = T.waitingOf(db, a.user);
  send(res, 200, { ok: true, me: { user: a.user, level: a.level, role: a.level }, ticket: t, account: A.pub(a, a) });
};
R['GET /api/queue'] = A['GET /api/status'];
R['POST /api/admin/genkeys'] = A['POST /api/admin/genkey'];
R['POST /api/admin/voidkey'] = A['POST /api/admin/delkey'];
R['POST /api/admin/revealkey'] = async (req, res) => {
  const c = await authed(req, res, 2); if (!c) return;
  const { db, a } = c; const b = await body(req);
  const t = target(db, a, str(b.user || b.name));
  if (!t) return send(res, 404, { err: '账号不存在或无权查看' });
  send(res, 200, { ok: true, key: t.key ? t.key.code : null, used: !!(t.key && t.key.used) });
};

return R;
})();
//===== index =====
const handler = (()=>{
  const ROUTES=new Map();
  const R = _mods.rtickets, A = _mods.admin, AU = _mods.rauth;
  const T = {
    'GET /api/status': AU['GET /api/status'], 'POST /api/login': AU['POST /api/login'], 'POST /api/logout': AU['POST /api/logout'],
    'POST /api/register': AU['POST /api/register'], 'POST /api/chpass': AU['POST /api/chpass'],
    'POST /api/take': R['POST /api/take'], 'POST /api/cancel': R['POST /api/cancel'],
    'POST /api/admin/toggle': R['POST /api/admin/toggle'], 'POST /api/admin/next': R['POST /api/admin/next'],
    'POST /api/admin/done': R['POST /api/admin/done'], 'POST /api/admin/remove': R['POST /api/admin/remove'],
    'POST /api/admin/reset': R['POST /api/admin/reset'],
    'GET /api/admin/users': A['GET /api/admin/users'], 'GET /api/admin/account': A['GET /api/admin/account'],
    'POST /api/admin/create': A['POST /api/admin/create'], 'POST /api/admin/setrole': A['POST /api/admin/setrole'],
    'POST /api/admin/resetpass': A['POST /api/admin/resetpass'], 'POST /api/admin/toggleuser': A['POST /api/admin/toggleuser'],
    'POST /api/admin/setname': A['POST /api/admin/setname'], 'POST /api/admin/deluser': A['POST /api/admin/deluser'],
    'GET /api/admin/keys': A['GET /api/admin/keys'], 'POST /api/admin/genkey': A['POST /api/admin/genkey'],
    'POST /api/admin/rekey': A['POST /api/admin/rekey'], 'POST /api/admin/delkey': A['POST /api/admin/delkey'],
    'GET /api/accounts': A['GET /api/accounts'], 'GET /api/tickets': A['GET /api/tickets'], 'GET /api/overview': A['GET /api/overview'],
    'GET /api/my': A['GET /api/my'], 'GET /api/queue': A['GET /api/queue'], 'POST /api/accounts': A['POST /api/accounts'],
    'POST /api/tickets/call': A['POST /api/tickets/call'], 'DELETE /api/accounts/:user': A['DELETE /api/accounts/:user'],
    'POST /api/accounts/:user/role': A['POST /api/accounts/:user/role'], 'POST /api/accounts/:user/toggle': A['POST /api/accounts/:user/toggle'],
    'POST /api/accounts/:user/reset': A['POST /api/accounts/:user/reset'], 'POST /api/admin/genkeys': A['POST /api/admin/genkeys'],
    'POST /api/admin/voidkey': A['POST /api/admin/voidkey'], 'POST /api/admin/revealkey': A['POST /api/admin/revealkey'],
    'POST /api/admin/delcheck': A['POST /api/admin/delcheck'], 'GET /api/queue': AU['GET /api/status'], 'GET /api/tickets': A['GET /api/tickets'], 'POST /api/admin/genkeys': A['POST /api/admin/genkey'],
  };
  for (const k of Object.keys(T)) if (typeof T[k] === 'function') ROUTES.set(k, T[k]);
  function match(method, url) {
    const pathname = url.split('?')[0];
    for (const key of ROUTES.keys()) {
      const sp = key.indexOf(' '); const m = key.slice(0, sp), tpl = key.slice(sp + 1);
      if (m !== method) continue;
      const names = [];
      const re = new RegExp('^' + tpl.replace(/:([A-Za-z0-9_]+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
      const mt = pathname.match(re);
      if (mt) { const pp = {}; names.forEach((n, i) => pp[n] = decodeURIComponent(mt[i + 1])); return { h: ROUTES.get(key), p: pp }; }
    }
    return null;
  }
  const send = _mods.http.send;
  async function handle(req, res) {
    const r = match(req.method, req.url || '/');
    if (!r || typeof r.h !== 'function') return send(res, 404, { err: '接口不存在', path: req.url });
    if (r.p) req.params = r.p; delete req._b;
    try { await r.h(req, res); }
    catch (e) { console.error(e); send(res, 500, { err: '服务器错误' }); }
  }
  return (req, res) => handle(req, res);
})();
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  require('http').createServer((req, res) => {
    if ((req.url || '').startsWith('/api/')) return handler(req, res);
    try { const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'index.html')); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); }
    catch (e) { res.writeHead(404); res.end('no index'); }
  }).listen(PORT, () => console.log('http://localhost:' + PORT));
}
module.exports = handler;
