/**
 * 取号排队系统 v2 —— 单一功能表 + 等级 0-3 权限 + 一次性秘钥仓库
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
const CONFIG = {
  rootUser: ENV.ROOT_USER || 'root',
  rootPass: ENV.ROOT_PASS || '12345678',   // ⚠️ 上线第一件事：改掉它
  maxTicket: Number(ENV.MAX_TICKET || 1),  // 每人同时最多几个号
  keyBatch: Number(ENV.KEY_BATCH || 20),   // 每批默认生成几个
};

/* ============ 功能表：所有功能集中登记，每项标注最低等级 0-3 ============
 * min = 0 访客也能用 / 1 用户 / 2 管理员 / 3 仅 ROOT
 * 前端按这张表显示解锁状态，后端每个接口单独再用 requireLevel 拦一次，
 * 所以前端就算被改掉，越权请求也过不来。
 * 等级：0 访客 guest → 1 用户 user → 2 管理员 admin → 3 ROOT
 * 高等级自动拥有全部低等级权限；同级之间不能互相管理，只能管比自己低的。
 */
const FEATURES = [
  { id: 'login',     min: 0, icon: '🔑', name: '登录账号',      desc: '已有账号直接登录' },
  { id: 'register',  min: 0, icon: '🎉', name: '秘钥注册',      desc: '凭管理员发的一次性秘钥注册账号' },
  { id: 'status',    min: 0, icon: '📡', name: '查看取号状态',  desc: '看主播开没开放、队伍有几人' },
  { id: 'take',      min: 1, icon: '🎫', name: '取号 / 放弃',   desc: '开放时取号，看自己前面还有几人' },
  { id: 'queue',     min: 1, icon: '📋', name: '排队列表',      desc: '查看队伍，别人昵称打码' },
  { id: 'me',        min: 1, icon: '👤', name: '我的账号',      desc: '查看自己的身份等级' },
  { id: 'q-manage',  min: 2, icon: '⏱', name: '队列管理',      desc: '消号、叫下一个、移除、插队、清空' },
  { id: 'toggle',    min: 2, icon: '🔔', name: '开关取号',      desc: '开播点开放，下播点暂停' },
  { id: 'notice',    min: 2, icon: '📢', name: '公告',          desc: '给粉丝页顶部发一条公告' },
  { id: 'accounts',  min: 2, icon: '👥', name: '账号管理',      desc: '查看等级低于自己的账号' },
  { id: 'see-pass',  min: 2, icon: '🕶', name: '查看下级密码',  desc: '查看低等级账号密码，操作留痕' },
  { id: 'pass-edit', min: 2, icon: '🔧', name: '改密 / 禁用',   desc: '重置下级密码、禁用解禁、改昵称' },
  { id: 'keys-gen',  min: 2, icon: '➕', name: '生成秘钥',      desc: '批量生成不重复的一次性秘钥' },
  { id: 'keys-view', min: 2, icon: '🗝', name: '秘钥仓库',      desc: '未用数量、已封存秘钥和被谁用掉、作废' },
  { id: 'audit',     min: 2, icon: '📜', name: '操作记录',      desc: '管理员看自己的，ROOT 看全部' },
  { id: 'setrole',   min: 3, icon: '👑', name: '任免管理员',    desc: 'ROOT 专属：普通用户 ⇄ 管理员' },
  { id: 'deluser',   min: 3, icon: '🗑', name: '删除账号',      desc: 'ROOT 专属：删除等级低于自己的账号' },
];
const LEVEL = { guest: 0, user: 1, admin: 2, root: 3 };
const LEVEL_NAME = { 0: '访客', 1: '用户', 2: '管理员', 3: 'ROOT' };
const ROLE_CN = { guest: '访客', user: '用户', admin: '管理员', root: 'ROOT' };
/** 账号字段名统一叫 name；旧库里的 username 会自动迁移 */
const uname = (u) => u.name || u.username || '';

/* ---------- 存储层 ---------- */
const KV_URL = ENV.KV_REST_API_URL, KV_TOKEN = ENV.KV_REST_API_TOKEN;
const useKV = Boolean(KV_URL && KV_TOKEN);
const DB_FILE = ENV.DB_FILE || path.join(__dirname, '..', '.data', 'db.json');

async function kv(cmd, ...args) {
  const res = await fetch(`${KV_URL}/${cmd}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await res.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
function readFileDB() { try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return null; } }
function writeFileDB(d) {
  try { fs.mkdirSync(path.dirname(DB_FILE), { recursive: true }); fs.writeFileSync(DB_FILE, JSON.stringify(d)); }
  catch (e) { console.error('写库失败', e.message); }
}

let cache = null;
function blank() {
  return { users: {}, queue: [], keys: {}, meta: { open: false, nextNo: 1, notice: '' }, audit: [] };
}
async function db() {
  if (cache) return cache;
  let data = useKV ? await kv('get', 'db') : readFileDB();
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = null; } }
  if (!data || typeof data !== 'object') data = blank();
  if (!data.users) data.users = {};
  if (!data.queue) data.queue = [];
  if (!data.keys) data.keys = {};
  if (!data.audit) data.audit = [];
  if (!data.meta) data.meta = { open: false, nextNo: 1, notice: '' };
  // root 永远存在
  if (!data.users[CONFIG.rootUser]) data.users[CONFIG.rootUser] = mkUser(CONFIG.rootPass, 'root', '-');
  for (const u of Object.values(data.users)) if (!uname(u)) u.name = '(未知账号)';
  // 旧库迁移：明文秘钥 → 哈希 + 状态
  for (const [k, v] of Object.entries(data.keys)) {
    if (v && !v.h) { v.h = hashKey(k); v.state = v.usedBy ? 'sealed' : 'free'; v.at = v.at || Date.now(); }
  }
  cache = data;
  return data;
}
async function save(d) { cache = d; if (useKV) await kv('set', 'db', JSON.stringify(d)); else writeFileDB(d); }

/* ---------- 工具 ---------- */
function mkUser(pass, role, keyRef) {
  return { name: null, pass: hash(pass), passPlain: String(pass), role, key: keyRef, createdAt: Date.now(), disabled: false };
}
function hash(s) { return crypto.createHash('sha256').update('paipai$' + s).digest('hex'); }
function hashKey(k) { return crypto.createHash('sha256').update('paipaiKEY$' + k).digest('hex'); }
function newToken() { return crypto.randomBytes(24).toString('hex'); }
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}
function ago(ts) { const m = Math.floor((Date.now() - ts) / 60000); return m < 1 ? '刚刚' : m < 60 ? m + '分钟前' : Math.floor(m / 60) + '小时前'; }
function maskName(s) {
  s = String(s || '粉丝');
  if (s.length <= 2) return s[0] + '*';
  return s[0] + '*'.repeat(Math.min(s.length - 2, 4)) + s[s.length - 1];
}
function maskKey(k) { return String(k).slice(0, 6) + '••••••'; }
function okSet(v) { return v === 'admin' || v === 'user' ? v : null; }

/* ---------- 权限 ---------- */
/** 没登录、或账号数据异常 → 一律 0 访客，绝不出现 null/undefined */
const lv = (u) => (u && Number.isInteger(LEVEL[u.role]) ? LEVEL[u.role] : 0);
const isAdmin = (u) => lv(u) >= 2;
/** 能管：严格高于对方，且不是自己 */
const canManage = (me, t) => Boolean(me && t && lv(me) > lv(t) && uname(me) !== uname(t));
const canSeePass = canManage;
/** 任免管理员：只有 ROOT，且目标必须低于自己 */
const canSetRole = (me, t) => canManage(me, t) && lv(me) >= 3;

function pub(u) { return { username: uname(u), role: u.role, createdAt: u.createdAt, disabled: !!u.disabled }; }
function view(u, me) {
  return {
    ...pub(u),
    level: lv(u),
    roleCn: ROLE_CN[u.role] || '用户',
    manageable: canManage(me, u),
    seePass: canSeePass(me, u),
    canSetRole: canSetRole(me, u),
  };
}
function featOf(level) { return FEATURES.filter(f => f.min <= level).map(f => ({ id: f.id, min: f.min })); }

/* ---------- 秘钥：不重复 + 一次性 ---------- */
const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 已剔除 0/O、1/I/L 等易混字符
function genOneKey() {
  const out = [];
  while (out.length < 8) {
    const b = crypto.randomBytes(16);
    for (let i = 0; i < 16 && out.length < 8; i++) {
      const v = b[i];
      if (v < 248) out.push(AB[v % AB.length]);   // 拒绝采样，避免取模偏置
    }
  }
  return `PP-${out.slice(0, 4).join('')}-${out.slice(4).join('')}`;
}
function genUniqueKeys(d, count, by) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 80 + 50) {
    const k = genOneKey();
    if (d.keys[k]) continue;              // 库里已有（含已封存、已作废的）→ 永不复用，重摇
    d.keys[k] = { h: hashKey(k), state: 'free', by, at: Date.now(), usedBy: null, usedAt: null };
    out.push(k);
  }
  return out;
}
function keyState(v) {
  if (v.usedBy || v.state === 'sealed') return 'sealed';
  if (v.state === 'void') return 'void';
  return 'free';
}
function keyView(k, v) {
  return {
    id: k, mask: maskKey(k), state: keyState(v),
    by: v.by || null, usedBy: v.usedBy || null, usedAt: v.usedAt || null, at: v.at || null,
  };
}
function keyStat(d) {
  let free = 0, sealed = 0, voidN = 0;
  for (const v of Object.values(d.keys)) {
    const s = keyState(v);
    if (s === 'sealed') sealed++; else if (s === 'void') voidN++; else free++;
  }
  return { free, sealed, void: voidN, total: free + sealed + voidN };
}
function audit(d, by, act, target) {
  d.audit.unshift({ by, target: target || null, act, at: Date.now() });
  d.audit = d.audit.slice(0, 300);
}

/* ---------- 会话 ---------- */
const sessions = new Map();
async function me(req) {
  const t = (req.headers.authorization || '').replace(/^bearer /i, '').trim();
  if (!t) return null;
  const sess = sessions.get(t);
  if (!sess) return null;
  const d = await db();
  const u = d.users[sess.name];
  if (!u) return null;
  return { token: t, user: u, db: d };   // 权限实时读库：被提权立即生效，被降级立即失效
}
/** 鉴权：返回 ctx 或 [code, err] */
async function auth(ctx, minLevel) {
  const m = await me(ctx.req);
  if (!m) return [401, { err: '请先登录' }];
  if (m.user.disabled) return [403, { err: '账号已被禁用，请联系管理员' }];
  if (lv(m.user) < minLevel) return [403, { err: `权限不足：需要 ${LEVEL_NAME[minLevel]} 及以上（你是${LEVEL_NAME[lv(m.user)]}）` }];
  return m;
}

/* ---------- 队列辅助 ---------- */
function inLive(t) { return t.status === 'waiting'; }
function aheadOf(d, no) { return d.queue.filter(t => t.status === 'waiting' && t.no < no).length; }
function eta(at, queue) { return queue.filter(t => t.status === 'waiting' && t.at < at).length * 3; }
function findTicket(d, no) { return d.queue.find(x => x.no === Number(no) && x.status === 'waiting'); }

/* ============ 路由 ============ */
const routes = {
  /* 站点状态：访客（等级 0）可访问，返回自己当前等级和已解锁功能 */
  async 'GET /api/status'(ctx) {
    const d = await db();
    const m = await me(ctx.req);
    const level = lv(m && m.user);
    return {
      level, role: m ? m.user.role : 'guest', roleCn: LEVEL_NAME[level],
      features: featOf(level),
      open: d.meta.open, total: d.queue.filter(inLive).length, notice: d.meta.notice || '',
    };
  },

  /* 注册：秘钥一次性，用一次永久封存 */
  async 'POST /api/register'({ body }) {
    const username = String((body || {}).username || '').trim();
    const password = String((body || {}).password || '');
    const rawKey = String((body || {}).key || '');
    if (!username || !password || !rawKey) return [400, { err: '请填写账号、密码和秘钥' }];
    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) return [400, { err: '账号限 3-20 位字母、数字、下划线、短横线' }];
    if (password.length < 6) return [400, { err: '密码至少 6 位' }];
    const d = await db();
    if (d.users[username]) return [409, { err: '账号已存在，直接登录吧' }];

    const k = rawKey.trim().toUpperCase().replace(/\s+/g, '');
    const rec = d.keys[k];
    if (!rec || rec.h !== hashKey(k)) return [403, { err: '秘钥无效，请进粉丝群找管理员领一个' }];
    if (rec.state === 'void') return [403, { err: '这个秘钥已被管理员作废了' }];
    if (keyState(rec) === 'sealed') return [403, { err: '这个秘钥已经用过了，一个秘钥只能注册一个账号' }];

    // 先封存再建号：任一步失败都回滚，不留半成品
    rec.state = 'sealed'; rec.usedBy = username; rec.usedAt = Date.now();
    const u = mkUser(password, 'user', k); u.name = username;
    d.users[username] = u;
    try { await save(d); }
    catch (e) {
      rec.state = 'free'; rec.usedBy = null; rec.usedAt = null; delete d.users[username];
      return [500, { err: '注册失败，请重试：' + e.message }];
    }
    const token = newToken(); sessions.set(token, { name: username });
    audit(d, username, '用秘钥注册', k);
    await save(d);
    return { token, user: pub(u), level: 1, features: featOf(1) };
  },

  async 'POST /api/login'({ body }) {
    const username = String((body || {}).username || '').trim();
    const password = String((body || {}).password || '');
    const d = await db();
    const u = d.users[username];
    if (!u || u.pass !== hash(password)) return [401, { err: '账号或密码不对' }];
    if (u.disabled) return [401, { err: '账号已被禁用，请联系管理员' }];
    const token = newToken(); sessions.set(token, { name: username });
    return { token, user: pub(u), level: lv(u), features: featOf(lv(u)) };
  },

  async 'POST /api/logout'(ctx) {
    const m = await me(ctx.req); if (m) sessions.delete(m.token);
    return { ok: true };
  },

  async 'GET /api/me'(ctx) {
    const m = await auth(ctx, 1); if (Array.isArray(m)) return m;
    const t = m.db.queue.filter(x => x.user === uname(m.user) && inLive(x)).sort((a, b) => a.no - b.no)[0];
    return {
      user: view(m.user, m.user), open: m.db.meta.open, level: lv(m.user), features: featOf(lv(m.user)),
      ticket: t ? { no: t.no, at: t.at, ahead: aheadOf(m.db, t.no) } : null,
    };
  },

  /* ===== 等级 1：用户 ===== */
  async 'POST /api/take'(ctx) {
    const m = await auth(ctx, 1); if (Array.isArray(m)) return m;
    const d = m.db, who = uname(m.user);
    if (!d.meta.open) return [403, { err: '现在还没开放取号，等主播开播哦' }];
    if (d.queue.some(t => t.user === who && inLive(t)))
      return [409, { err: `你已经在排队了，别重复取号（每人最多同时 ${CONFIG.maxTicket} 个号）` }];
    const no = d.meta.nextNo++;
    d.queue.push({ no, user: who, name: who, at: Date.now(), status: 'waiting' });
    await save(d);
    return { no, ahead: aheadOf(d, no) };
  },

  async 'POST /api/cancel'(ctx) {
    const m = await auth(ctx, 1); if (Array.isArray(m)) return m;
    const t = m.db.queue.find(x => x.user === uname(m.user) && x.status === 'waiting');
    if (!t) return [404, { err: '你没有正在排的号' }];
    t.status = 'canceled'; t.by = uname(m.user);
    await save(m.db);
    return { ok: true };
  },

  async 'GET /api/queue'(ctx) {
    const m = await auth(ctx, 1); if (Array.isArray(m)) return m;
    const admin = isAdmin(m.user);
    const list = m.db.queue.filter(inLive).sort((a, b) => a.no - b.no).map(t => ({
      no: t.no, name: admin ? t.name : maskName(t.name), at: t.at, eta: eta(t.at, m.db.queue),
    }));
    return { list, open: m.db.meta.open, total: list.length, admin };
  },

  /* ===== 等级 2：管理员 ===== */
  /* 总览：账号表只返回等级低于自己的；manageable 的顺便带出密码 */
  async 'GET /api/admin/overview'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const d = m.db, mine = lv(m.user);
    const users = Object.values(d.users)
      .filter(u => lv(u) < mine)                       // 只看比自己低的：同级与上级不可见
      .sort((a, b) => lv(b) - lv(a) || a.createdAt - b.createdAt)
      .map(u => {
        const v = view(u, m.user);
        if (v.seePass) v.pass = u.passPlain || '';     // 能管他，就直接把密码给出来
        return v;
      });
    return {
      open: d.meta.open, notice: d.meta.notice || '',
      me: { username: uname(m.user), ...view(m.user, m.user) },
      users,
      queue: d.queue.filter(inLive).sort((a, b) => a.no - b.no)
        .map(t => ({ no: t.no, name: t.name, user: t.user, at: t.at, eta: eta(t.at, d.queue) })),
      done: d.queue.filter(t => t.status === 'done').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 30)
        .map(t => ({ no: t.no, name: t.name, doneAt: t.doneAt, by: t.by })),
      keyStat: keyStat(d),
      levelRule: '0 访客 → 1 用户 → 2 管理员 → 3 ROOT；可见/可管/可看密码：必须严格高于对方',
    };
  },

  /* 单独查密码（列表已带，这个接口用于刷新单条，同样留痕） */
  async 'POST /api/admin/reveal'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const u = m.db.users[String((ctx.body || {}).username || '').trim()];
    if (!u) return [404, { err: '账号不存在，或不在你的可见范围内' }];
    if (!canSeePass(m.user, u)) return [403, { err: '权限不足：只能查看等级低于自己的账号（同级与上级不可见）' }];
    audit(m.db, uname(m.user), '查看密码', uname(u));
    await save(m.db);
    return { username: uname(u), roleCn: ROLE_CN[u.role], pass: u.passPlain || '' };
  },

  async 'GET /api/admin/audit'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const all = lv(m.user) >= 3;
    const list = m.db.audit.filter(a => all || a.by === uname(m.user)).slice(0, 50)
      .map(a => ({ ...a, ago: ago(a.at) }));
    return { list };
  },

  async 'POST /api/admin/toggle'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    m.db.meta.open = !m.db.meta.open;
    audit(m.db, uname(m.user), m.db.meta.open ? '开放取号' : '暂停取号');
    await save(m.db);
    return { open: m.db.meta.open };
  },

  async 'POST /api/admin/notice'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    m.db.meta.notice = String((ctx.body || {}).notice || '').trim().slice(0, 100);
    await save(m.db);
    return { ok: true, notice: m.db.meta.notice };
  },

  async 'POST /api/admin/done'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const t = findTicket(m.db, (ctx.body || {}).no);
    if (!t) return [404, { err: '没找到这个号，或者已经处理过了' }];
    t.status = 'done'; t.doneAt = Date.now(); t.by = uname(m.user);
    await save(m.db);
    return { ok: true, no: t.no, name: t.name };
  },

  async 'POST /api/admin/next'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const t = m.db.queue.filter(inLive).sort((a, b) => a.no - b.no)[0];
    if (!t) return [404, { err: '队列已经空了' }];
    t.status = 'done'; t.doneAt = Date.now(); t.by = uname(m.user);
    await save(m.db);
    return { ok: true, no: t.no, name: t.name };
  },

  async 'POST /api/admin/remove'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const t = findTicket(m.db, (ctx.body || {}).no);
    if (!t) return [404, { err: '没找到这个号' }];
    t.status = 'canceled'; t.by = uname(m.user);
    await save(m.db);
    return { ok: true };
  },

  /* 插队：挪到当前最小号前面 */
  async 'POST /api/admin/bump'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const t = findTicket(m.db, (ctx.body || {}).no);
    if (!t) return [404, { err: '没找到这个号' }];
    const others = m.db.queue.filter(x => inLive(x) && x.no !== t.no);
    t.no = others.length ? Math.min(...others.map(x => x.no)) - 1 : 1;
    await save(m.db);
    return { ok: true, no: t.no };
  },

  /* 下播清空：号数归 1，账号与秘钥全保留 */
  async 'POST /api/admin/reset'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    m.db.queue = []; m.db.meta.nextNo = 1; m.db.meta.open = false;
    audit(m.db, uname(m.user), '清空队列');
    await save(m.db);
    return { ok: true };
  },

  async 'POST /api/admin/toggleuser'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const u = m.db.users[String((ctx.body || {}).username || '').trim()];
    if (!u) return [404, { err: '账号不存在，或不在你的可见范围内' }];
    if (!canManage(m.user, u)) return [403, { err: '只能操作等级低于自己的账号' }];
    u.disabled = !u.disabled;
    audit(m.db, uname(m.user), (u.disabled ? '禁用' : '解禁') + '账号', uname(u));
    if (u.disabled) for (const [tk, ss] of sessions) if (ss.name === uname(u)) sessions.delete(tk);
    await save(m.db);
    return { ok: true, user: view(u, m.user) };
  },

  async 'POST /api/admin/resetpass'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const { username, password } = ctx.body || {};
    const u = m.db.users[String(username || '').trim()];
    if (!u) return [404, { err: '账号不存在，或不在你的可见范围内' }];
    if (!canManage(m.user, u)) return [403, { err: '只能重置等级低于自己的账号密码' }];
    const p = String(password || '');
    if (p.length < 6) return [400, { err: '新密码至少 6 位' }];
    const old = u.passPlain;
    u.pass = hash(p); u.passPlain = p;
    audit(m.db, uname(m.user), `重置密码（原密码 ${old || '未知'}）`, uname(u));
    await save(m.db);
    return { ok: true, pass: p };
  },

  async 'POST /api/admin/setname'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const { username, name } = ctx.body || {};
    const u = m.db.users[String(username || '').trim()];
    if (!u) return [404, { err: '账号不存在，或不在你的可见范围内' }];
    if (!canManage(m.user, u)) return [403, { err: '只能修改等级低于自己的账号' }];
    u.nickname = String(name || '').trim().slice(0, 20) || undefined;
    await save(m.db);
    return { ok: true };
  },

  /* ===== 等级 3：ROOT ===== */
  async 'POST /api/admin/setrole'(ctx) {
    const m = await auth(ctx, 3); if (Array.isArray(m)) return m;
    const username = String((ctx.body || {}).username || '').trim();
    const want = okSet((ctx.body || {}).role);
    const u = m.db.users[username];
    if (!u) return [404, { err: '账号不存在' }];
    if (username === CONFIG.rootUser) return [400, { err: 'ROOT 身份不可修改' }];
    if (!want) return [400, { err: '目标身份只能是 admin 或 user' }];
    if (!canSetRole(m.user, u)) return [403, { err: `权限不足：${LEVEL_NAME[lv(m.user)]} 不能任免 ${ROLE_CN[u.role]}` }];
    if (want === u.role) return [400, { err: `对方已经是${ROLE_CN[u.role]}了` }];
    const old = u.role;
    u.role = want;
    audit(m.db, uname(m.user), `身份 ${ROLE_CN[old]}→${ROLE_CN[want]}`, uname(u));
    await save(m.db);
    return { ok: true, user: view(u, m.user) };
  },

  async 'POST /api/admin/deluser'(ctx) {
    const m = await auth(ctx, 3); if (Array.isArray(m)) return m;
    const username = String((ctx.body || {}).username || '').trim();
    const u = m.db.users[username];
    if (!u) return [404, { err: '账号不存在' }];
    if (username === CONFIG.rootUser) return [400, { err: 'ROOT 账号不能删除' }];
    if (!canManage(m.user, u)) return [403, { err: '只能删除等级低于自己的账号' }];
    delete m.db.users[username];
    for (const [tk, ss] of sessions) if (ss.name === username) sessions.delete(tk);
    m.db.queue = m.db.queue.filter(t => t.user !== username);
    audit(m.db, uname(m.user), '删除账号', username);
    await save(m.db);
    return { ok: true };
  },

  /* ===== 秘钥仓库（等级 2+）===== */
  /* 批量生成：明文只在这一次回给前端，库里只存哈希 */
  async 'POST /api/admin/genkeys'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const body = ctx.body || {};
    const count = Math.min(Math.max(Number(body.count) || CONFIG.keyBatch, 1), 200);
    const d = m.db;
    const out = genUniqueKeys(d, count, uname(m.user));
    if (!out.length) return [500, { err: '生成失败，请重试' }];
    audit(d, uname(m.user), `生成秘钥 ${out.length} 个`);
    await save(d);
    return {
      keys: out, stat: keyStat(d),
      warn: '这批秘钥明文只显示这一次！请立刻复制发给粉丝，刷新后就只剩状态了',
    };
  },

  /* 列表：未使用的只给掩码；已封存的明文可按需查看 */
  async 'GET /api/admin/keys'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const filter = ctx.url.searchParams.get('filter') || 'all';
    const all = Object.entries(m.db.keys).map(([k, v]) => {
      const o = keyView(k, v);
      if (o.state === 'sealed') {
        const owner = v.usedBy ? m.db.users[v.usedBy] : null;
        if (lv(m.user) >= 3 || (owner && canManage(m.user, owner))) o.revealable = true;
      }
      return o;
    });
    const list = (filter === 'all' ? all : all.filter(x => x.state === filter))
      .sort((a, b) => (b.at || 0) - (a.at || 0));
    return { list: list.slice(0, 500), stat: keyStat(m.db) };
  },

  /* 查看已封存秘钥的明文（留痕） */
  async 'POST /api/admin/revealkey'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const k = String((ctx.body || {}).key || '').trim().toUpperCase();
    const rec = m.db.keys[k];
    if (!rec) return [404, { err: '秘钥不存在' }];
    if (keyState(rec) !== 'sealed') return [403, { err: '这个秘钥还没被用过；没用的秘钥不提供明文查看' }];
    const owner = rec.usedBy ? m.db.users[rec.usedBy] : null;
    if (lv(m.user) < 3 && !(owner && canManage(m.user, owner)))
      return [403, { err: '权限不足：只能查看被自己下级用掉的秘钥' }];
    audit(m.db, uname(m.user), '查看已封存秘钥', k);
    await save(m.db);
    return { key: k, usedBy: rec.usedBy || null, usedAt: rec.usedAt || null };
  },

  /* 作废未使用的秘钥（发错/泄露） */
  async 'POST /api/admin/voidkey'(ctx) {
    const m = await auth(ctx, 2); if (Array.isArray(m)) return m;
    const k = String((ctx.body || {}).key || '').trim().toUpperCase();
    const rec = m.db.keys[k];
    if (!rec) return [404, { err: '秘钥不存在' }];
    const st = keyState(rec);
    if (st === 'sealed') return [400, { err: '这个秘钥已经被用掉了，无法作废' }];
    if (st === 'void') return [400, { err: '已经作废过了' }];
    rec.state = 'void'; rec.voidBy = uname(m.user); rec.voidAt = Date.now();
    audit(m.db, uname(m.user), '作废秘钥', k);
    await save(m.db);
    return { ok: true };
  },
};

/* ---------- HTTP 入口 ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  const handler = routes[`${req.method} ${url.pathname}`];
  if (!handler) return json(res, 404, { err: '接口不存在' });

  let body = null;
  if (req.method === 'POST') {
    try {
      const bufs = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > 1e6) throw new Error('too large'); bufs.push(c); }
      body = JSON.parse(Buffer.concat(bufs).toString() || '{}');
    } catch { return json(res, 400, { err: '请求格式错误' }); }
  }

  try {
    const r = await handler({ req, res, body, url });
    return json(res, Array.isArray(r) ? r[0] : 200, Array.isArray(r) ? r[1] : r);
  } catch (e) {
    console.error(e);
    return json(res, 500, { err: '服务器开小差了：' + e.message });
  }
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  db()
    .then(() => server.listen(port, () => console.log('取号排队系统 v2 已启动: http://localhost:' + port)))
    .catch(e => { console.error('启动失败：读库出错', e && e.stack); process.exit(1); });
}
module.exports = server;
