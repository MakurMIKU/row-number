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
const DB_FILE = ENV.DB_FILE || path.join(__dirname, '..', 'public', '.data', 'db.json');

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
  if (!r.ok) { let d=''; try { d = (await r.text()).slice(0,200); } catch(e){} throw new Error('KV读取失败 ' + r.status + ' ' + d); }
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
  if (!r.ok) { let d=''; try { d = (await r.text()).slice(0,200); } catch(e){} throw new Error('KV写入失败 ' + r.status + ' ' + d); }
  return true;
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
  settings: { host: '', secret: '', open: false, notice: '', keys: [], logs: [], levelNames: { 0: '普通', 1: '优先', 2: 'VIP' } }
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
    if (s) { try { const d = JSON.parse(s); if (d && d.accounts) { ACC_CACHE = d.accounts; accCacheAt = now(); } return d; } catch (e) {} }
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
// 会话存进数据库：Vercel 每个请求都是新进程，只存内存的话一重启就掉登录（莫名跳回登录页）
const sessions = new Map();
function sidKey(sid) { return 'sess:' + sid; }
function makeSession(user, role) {
  const sid = newId();
  const data = { user, role, exp: now() + SESSION_MINUTES * 60000 };
  sessions.set(sid, data);
  kvSet(sidKey(sid), data);
  return sid;
}
async function getSession(req) {
  const c = parseCookies(req.headers.cookie);
  const sid = c[COOKIE_NAME];
  if (!sid) return null;
  let s = sessions.get(sid);
  if (!s) { const raw = await kvGet(sidKey(sid)); if (typeof raw === 'string') { try { s = JSON.parse(raw); } catch (e) {} } else if (raw && typeof raw === 'object') s = raw;
    if (s && typeof s === 'object') sessions.set(sid, s); }
  if (!s || typeof s !== 'object') return null;
  if (!s.exp || s.exp < now()) { sessions.delete(sid); kvDel(sidKey(sid)); return null; }
  s.exp = now() + SESSION_MINUTES * 60000;
  kvSet(sidKey(sid), s);
  return { sid, data: s };
}
async function delSession(sid) { if (sid) { sessions.delete(sid); await kvDel(sidKey(sid)); } }
async function delSessionByUser(user) {
  for (const [sid, d] of Array.from(sessions.entries())) if (d && d.user === user) await delSession(sid);
  const db = await readDB();
  for (const k of Object.keys(db)) if (k.startsWith('sess:')) delete db[k];
  if (!getKv()) { await writeDB(db); return; }
  try {
    const r = await fetch(getKv().url + '/keys/100', { headers: { Authorization: 'Bearer ' + getKv().token } });
    const j = await r.json();
    for (const k of (j.result || [])) {
      if (!String(k).startsWith('sess:')) continue;
      const raw = await kvGet(k);
      if (raw && raw.user === user) await kvDel(k);
    }
  } catch (e) {}
}

/* ============ 路由 ============ */

/* ============ 兼容层辅助：等级统一 0访客/1用户/2管理员/3ROOT ============ */
const FEATURES=[{id:'login',min:0,icon:'🔑',name:'登录账号'},{id:'register',min:0,icon:'🎉',name:'秘钥注册'},{id:'status',min:0,icon:'📡',name:'查看取号状态'},
 {id:'take',min:1,icon:'🎫',name:'取号 / 放弃号'},{id:'queue',min:1,icon:'📋',name:'排队列表'},{id:'me',min:1,icon:'👤',name:'我的账号'},
 {id:'q-manage',min:2,icon:'⏱',name:'队列管理'},{id:'toggle',min:2,icon:'🔔',name:'开关取号'},{id:'notice',min:2,icon:'📢',name:'公告'},
 {id:'accounts',min:2,icon:'👥',name:'账号管理'},{id:'see-pass',min:2,icon:'🕶',name:'查看下级密码'},{id:'pass-edit',min:2,icon:'🔧',name:'改密 / 禁用'},
 {id:'keys-gen',min:2,icon:'➕',name:'生成秘钥'},{id:'keys-view',min:2,icon:'🗝',name:'秘钥仓库'},{id:'audit',min:2,icon:'📜',name:'操作记录'},
 {id:'set-role',min:3,icon:'👑',name:'提权 / 降级'},{id:'del-user',min:3,icon:'🗑',name:'删除账号'}];
const ROLE_CN={0:'访客',1:'普通用户',2:'管理员',3:'ROOT'};
let ACC_CACHE={},accCacheAt=0;
function accLevel(u){if(u===ROOT_USER)return 3;if(u===ADMIN_USER)return 2;let a;try{a=(loadLocal().accounts||{})[u];}catch(e){}if(getKv()&&!(a&&a.user)){a=ACC_CACHE[u];}const l=Number(a&&a.level);return l>=1&&l<=3?l:1;}
function accList(db,me){const ml=accLevel(me);return Object.values(db.accounts).filter(a=>accLevel(a.user)<ml).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0)).map(a=>({username:a.user,level:accLevel(a.user),roleCn:ROLE_CN[accLevel(a.user)],pass:a.pass,disabled:!!a.disabled,createdAt:a.createdAt||0,lastLoginAt:a.lastLoginAt||0}));}
function ago(t){if(!t)return'—';const d=Math.max(0,now()-t);if(d<60000)return'刚刚';if(d<3600000)return Math.floor(d/60000)+'分钟前';if(d<86400000)return Math.floor(d/3600000)+'小时前';return Math.floor(d/86400000)+'天前';}
async function addAudit(s,act,target){try{const db=await readDB();if(!db.logs)db.logs=[];db.logs.unshift({at:now(),by:s.data.user,act,target:target||''});db.logs=db.logs.slice(0,300);await writeDB(db);}catch(e){}}
function nextNo(db, lv){ db.seq = (db.seq || 0) + 1; return db.seq; }
function listTickets(db, me){
  const out = Object.values(db.tickets || {}).filter(t => t.state === 'waiting' || t.state === 'called');
  sweepDb(db);
  return out.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .filter(t => !me || t.user === me)
    .map(t => Object.assign({}, t, { display: String(t.no).padStart(3, '0') }));
}
function sweepDb(db){
  const t0 = now(); let dirty = false;
  for (const t of Object.values(db.tickets || {})) {
    if (t.state === 'waiting' && t.expiresAt && t.expiresAt < t0) { t.state = 'expired'; t.doneAt = t0; dirty = true; }
  }
  return dirty;
}
function sweep(db){ if (sweepDb(db)) writeDB(db); }
function ticketView(t,settings,all){const p=publicTicket(t,settings);const q=all||listTickets(loadLocal(),null);return{...p,no:p.display,name:p.user,ahead:Math.max(0,q.filter(x=>x.state==='waiting'&&x.createdAt<t.createdAt&&x.level>=(t.level||0)).length)};}

const routes = {
  'GET /api/status': async (req, res, ctx) => {
    const db = await readDB();
    const s = await getSession(req);
    send(res, 200, {
      ok: true,
      me: s ? { user: s.data.user, isRoot: s.data.user === ROOT_USER, isAdmin: s.data.user === ADMIN_USER } : null,
      level: s ? accLevel(s.data.user) : 0,
      count: Object.keys(db.accounts).length,
      storage: getKv() ? 'kv' : 'file'
    });
  },

  'POST /api/login': async (req, res, ctx) => {
    const b = await readBody(req);
    // 兼容：前端发 username/password，旧代码发 user/pass
    const user = String(b.user || b.username || '').trim();
    const pass = String(b.pass || b.password || '');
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
      level: accLevel(user),
      roleCn: ROLE_CN[accLevel(user)],
      token: sid,
      account: acc ? publicAccount(acc) : null
    }, { 'Set-Cookie': COOKIE_NAME + '=' + encodeURIComponent(sid) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800' });
  },

  'GET /api/me': async (req, res) => {
    const s = await getSession(req);
    if (!s) return send(res, 401, { err: '未登录' });
    const db = await readDB();
    const acc = db.accounts[s.data.user] || null;
    send(res, 200, {
      ok: true,
      user: { username: s.data.user, nick: '', role: s.data.role, roleCn: ROLE_CN[accLevel(s.data.user)], level: accLevel(s.data.user), pass: acc ? acc.pass : null, disabled: acc ? !!acc.disabled : false },
      open: !!(db.settings && db.settings.open),
      level: accLevel(s.data.user)
    });
  },

  /* ========== 兼容层：前端用的接口名，转接到上面的功能 ========== */
  'GET /api/queue': async (req, res) => {
    const db = await readDB(); const s = await getSession(req);
    const me = s && s.data.role === 'user' ? s.data.user : null;
    send(res, 200, { ok: true, list: listTickets(db, me).map(t => ticketView(t, db.settings, listTickets(db, null))) });
  },
  'GET /api/my': async (req, res) => {
    const db = await readDB(); const s = await getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const all = listTickets(db, null);
    const t = all.filter(x => x.user === s.data.user && (x.state === 'waiting' || x.state === 'called')).sort((a, b) => b.createdAt - a.createdAt)[0] || null;
    send(res, 200, { ok: true, ticket: t ? ticketView(t, db.settings, all) : null });
  },
  'POST /api/take': async (req, res) => {
    const s = await getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    if (s.data.role !== 'user') return send(res, 403, { err: '只有普通账号能取号' });
    const db = await readDB(); sweep(db);
    if (db.accounts[s.data.user] && db.accounts[s.data.user].disabled) return send(res, 403, { err: '账号已被禁用' });
    if (!db.settings.open) return send(res, 403, { err: '主播还没开放取号，稍后再来' });
    const old = Object.values(db.tickets).filter(t => t.user === s.data.user && (t.state === 'waiting' || t.state === 'called'));
    if (old.length) return send(res, 409, { err: '您已有正在排队的号，请先完成或取消' });
    const id = newId(), t = now();
    db.tickets[id] = { id, no: nextNo(db, 0), user: s.data.user, level: 0, state: 'waiting', createdAt: t, expiresAt: t + TICKET_VALID_MINUTES * 60000, calledAt: 0, calledBy: '', doneAt: 0 };
    await writeDB(db);
    const v = ticketView(db.tickets[id], db.settings, listTickets(db, null));
    send(res, 200, { ok: true, no: v.no, ticket: v });
  },
  'POST /api/cancel': async (req, res) => {
    const s = await getSession(req);
    if (!s || s.data.role !== 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    const t = Object.values(db.tickets).filter(x => x.user === s.data.user && (x.state === 'waiting' || x.state === 'called')).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!t) return send(res, 404, { err: '你没有正在排队的号' });
    t.state = 'canceled'; t.doneAt = now();
    await writeDB(db);
    send(res, 200, { ok: true });
  },
  'GET /api/admin/overview': async (req, res) => {
    const s = await getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const lv = accLevel(s.data.user);
    if (lv < 2) return send(res, 403, { err: '无权限' });
    const db = await readDB(); sweep(db);
    const inQ = t => t.state === 'waiting' || t.state === 'called';
    const all = listTickets(db, null);
    send(res, 200, {
      ok: true,
      me: { username: s.data.user, level: lv, role: s.data.role, roleCn: ROLE_CN[lv] },
      open: !!db.settings.open, notice: db.settings.notice || '',
      features: FEATURES.filter(f => f.min <= lv),
      queue: all.filter(inQ).map(t => ticketView(t, db.settings, all)),
      done: all.filter(t => !inQ(t)).slice(0, 50).map(t => ticketView(t, db.settings, all)),
      users: accList(db, s.data.user),
      keyStat: { total: 0, free: 0, sealed: 0, void: 0 },
      logs: (db.logs || []).filter(a => lv >= 3 || a.by === s.data.user).slice(0, 100).map(a => ({ ...a, ago: ago(a.at) }))
    });
  },
  'GET /api/admin/audit': async (req, res) => {
    const s = await getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const lv = accLevel(s.data.user);
    if (lv < 2) return send(res, 403, { err: '无权限' });
    const db = await readDB();
    send(res, 200, { ok: true, list: (db.logs || []).filter(a => lv >= 3 || a.by === s.data.user).slice(0, 100).map(a => ({ ...a, ago: ago(a.at) })) });
  },
  'POST /api/admin/toggle': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const db = await readDB(); db.settings.open = !db.settings.open; await writeDB(db);
    await addAudit(s, db.settings.open ? '开放取号' : '暂停取号');
    send(res, 200, { ok: true, open: !!db.settings.open });
  },
  'POST /api/admin/notice': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const db = await readDB();
    db.settings.notice = String(b.notice || '').slice(0, 100); await writeDB(db);
    await addAudit(s, '修改公告');
    send(res, 200, { ok: true });
  },
  'POST /api/admin/next': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const db = await readDB(); sweep(db);
    const t = listTickets(db, null).filter(x => x.state === 'waiting').sort((a, b) => (b.level - a.level) || (a.createdAt - b.createdAt))[0] || null;
    if (t) { t.state = 'called'; t.calledAt = now(); t.calledBy = s.data.user; await writeDB(db); await addAudit(s, '叫号', t.no); }
    send(res, 200, t ? { ok: true, no: t.no, name: t.user } : { ok: true, no: null });
  },
  'POST /api/admin/done': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const no = String(b.no || '').replace(/^0+/, '');
    const db = await readDB();
    const t = Object.values(db.tickets).find(x => String(x.no) === no && (x.state === 'waiting' || x.state === 'called'));
    if (!t) return send(res, 404, { err: '没找到这个号' });
    t.state = 'done'; t.doneAt = now(); await writeDB(db); await addAudit(s, '消号', t.no);
    send(res, 200, { ok: true, no: t.no });
  },
  'POST /api/admin/bump': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const no = String(b.no || '').replace(/^0+/, '');
    const db = await readDB();
    const t = Object.values(db.tickets).find(x => String(x.no) === no && x.state === 'waiting');
    if (!t) return send(res, 404, { err: '没找到这个号' });
    t.level = Math.min(2, (t.level || 0) + 1); t.no = nextNo(db, t.level); await writeDB(db);
    await addAudit(s, '提前号', t.no);
    send(res, 200, { ok: true, no: t.no });
  },
  'POST /api/admin/remove': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const no = String(b.no || '').replace(/^0+/, '');
    const db = await readDB();
    const t = Object.values(db.tickets).find(x => String(x.no) === no && (x.state === 'waiting' || x.state === 'called'));
    if (!t) return send(res, 404, { err: '没找到这个号' });
    t.state = 'canceled'; t.doneAt = now(); await writeDB(db); await addAudit(s, '移出队列', t.no);
    send(res, 200, { ok: true });
  },
  'POST /api/admin/reset': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const db = await readDB();
    Object.values(db.tickets).forEach(t => { t.state = 'canceled'; t.doneAt = now(); });
    db.seq = 0; await writeDB(db); await addAudit(s, '清空队列');
    send(res, 200, { ok: true });
  },
  'POST /api/admin/reveal': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const u = String(b.username || '').trim();
    const db = await readDB(); const a = db.accounts[u];
    if (!a || accLevel(u) >= accLevel(s.data.user)) return send(res, 404, { err: '账号不存在或无权查看' });
    await addAudit(s, '查看密码', u);
    send(res, 200, { ok: true, pass: a.pass });
  },
  'POST /api/admin/resetpass': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const u = String(b.username || '').trim(); const np = String(b.password || '');
    if (np.length < 6) return send(res, 400, { err: '密码至少 6 位' });
    const db = await readDB(); const a = db.accounts[u];
    if (!a || accLevel(u) >= accLevel(s.data.user)) return send(res, 404, { err: '账号不存在或无权操作' });
    a.pass = hash(np); await writeDB(db); await addAudit(s, '重置密码', u);
    send(res, 200, { ok: true, pass: np });
  },
  'POST /api/admin/toggleuser': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const u = String(b.username || '').trim();
    const db = await readDB(); const a = db.accounts[u];
    if (!a || accLevel(u) >= accLevel(s.data.user)) return send(res, 404, { err: '账号不存在或无权操作' });
    a.disabled = !a.disabled; await writeDB(db);
    if (a.disabled) await delSessionByUser(u);
    await addAudit(s, a.disabled ? '禁用账号' : '解禁账号', u);
    send(res, 200, { ok: true, disabled: !!a.disabled });
  },
  'POST /api/admin/setname': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 3) return send(res, 403, { err: '只有 ROOT 能改昵称' });
    const b = await readBody(req); const u = String(b.username || '').trim();
    const db = await readDB(); const a = db.accounts[u];
    if (!a) return send(res, 404, { err: '账号不存在' });
    a.nick = String(b.name || '').slice(0, 20); await writeDB(db); await addAudit(s, '改昵称', u);
    send(res, 200, { ok: true });
  },
  'POST /api/admin/setrole': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 3) return send(res, 403, { err: '只有 ROOT 能提权 / 降级' });
    const b = await readBody(req); const u = String(b.username || '').trim();
    if (u === ROOT_USER) return send(res, 400, { err: '不能改 ROOT 自己的等级' });
    const to = Number(b.role != null ? b.role : b.level); if (![1, 2].includes(to)) return send(res, 400, { err: '等级只能是 1（普通）或 2（管理员）' });
    const db = await readDB(); const a = db.accounts[u];
    if (!a) return send(res, 404, { err: '账号不存在' });
    a.level = to; await writeDB(db); await addAudit(s, '改等级→' + to, u);
    send(res, 200, { ok: true });
  },
  'POST /api/admin/deluser': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 3) return send(res, 403, { err: '只有 ROOT 能删除账号' });
    const b = await readBody(req); const u = String(b.username || '').trim();
    if (u === ROOT_USER) return send(res, 400, { err: '不能删除 ROOT' });
    const db = await readDB();
    if (!db.accounts[u]) return send(res, 404, { err: '账号不存在' });
    delete db.accounts[u];
    Object.values(db.tickets).forEach(t => { if (t.user === u && (t.state === 'waiting' || t.state === 'called')) { t.state = 'canceled'; t.doneAt = now(); } });
    await writeDB(db); await delSessionByUser(u); await addAudit(s, '删除账号', u);
    send(res, 200, { ok: true });
  },
  'GET /api/admin/keys': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const db = await readDB();
    const list = (db.keys || []).map(k => ({ key: k.key.slice(0, 4) + '****', state: k.usedBy ? 'sealed' : 'free', usedBy: k.usedBy || '', createdAt: k.createdAt || 0, usedAt: k.usedAt || 0 }));
    send(res, 200, { ok: true, list, total: list.length, free: list.filter(k => k.state === 'free').length, sealed: list.filter(k => k.state === 'sealed').length });
  },
  'POST /api/admin/genkeys': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const n = Math.max(1, Math.min(50, Number(b.count) || 1));
    const db = await readDB(); if (!db.keys) db.keys = [];
    const out = [];
    for (let i = 0; i < n; i++) { const k = newId().slice(0, 12); db.keys.push({ key: k, usedBy: '', createdAt: now(), usedAt: 0 }); out.push(k); }
    await writeDB(db); await addAudit(s, '生成秘钥 ×' + n);
    send(res, 200, { ok: true, keys: out, warn: '秘钥只显示这一次，记得马上复制保存' });
  },
  'POST /api/admin/voidkey': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const k = String(b.key || '').trim();
    const db = await readDB(); const rec = (db.keys || []).find(x => x.key === k || x.key.slice(0, 4) === k.slice(0, 4));
    if (!rec) return send(res, 404, { err: '没找到这枚秘钥' });
    rec.usedBy = rec.usedBy || '已作废'; rec.usedAt = rec.usedAt || now();
    await writeDB(db); await addAudit(s, '作废秘钥', k.slice(0, 4));
    send(res, 200, { ok: true });
  },
  'POST /api/admin/revealkey': async (req, res) => {
    const s = await getSession(req); if (!s || accLevel(s.data.user) < 2) return send(res, 403, { err: '无权限' });
    const b = await readBody(req); const k = String(b.key || '').trim();
    const db = await readDB(); const rec = (db.keys || []).find(x => x.key === k || x.key.startsWith(k));
    if (!rec) return send(res, 404, { err: '没找到这枚秘钥' });
    await addAudit(s, '查看秘钥明文', k.slice(0, 4));
    send(res, 200, { ok: true, key: rec.key, usedBy: rec.usedBy || '' });
  },
  'POST /api/register': async (req, res) => {
    const b = await readBody(req);
    const user = String(b.username || b.user || '').trim();
    const pass = String(b.password || b.pass || '');
    const key = String(b.key || '').trim();
    if (!user || !pass || !key) return send(res, 400, { err: '秘钥、账号、密码都要填' });
    if (pass.length < 6) return send(res, 400, { err: '密码至少 6 位' });
    if (user === ROOT_USER || user === ADMIN_USER) return send(res, 400, { err: '该账号已保留' });
    const db = await readDB();
    if (db.accounts[user]) return send(res, 409, { err: '账号已存在' });
    const rec = (db.keys || []).find(k => k.key === key);
    if (!rec) return send(res, 401, { err: '秘钥不存在' });
    if (rec.usedBy) return send(res, 409, { err: '这枚秘钥已被 ' + (rec.usedBy === '已作废' ? '作废' : rec.usedBy) + ' 使用' });
    rec.usedBy = user; rec.usedAt = now();
    db.accounts[user] = { user, pass: hash(pass), level: 1, disabled: false, createdAt: now(), lastLoginAt: now(), createdBy: 'register' };
    await writeDB(db);
    const sid = makeSession(user, 'user');
    send(res, 200, { ok: true, token: sid, user: { username: user, level: 1, role: 'user', roleCn: ROLE_CN[1] } }, { 'Set-Cookie': COOKIE_NAME + '=' + encodeURIComponent(sid) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800' });
  },

  'POST /api/logout': async (req, res) => {
    const s = await getSession(req);
    if (s) await delSession(s.sid);
    send(res, 200, { ok: true }, {
      'Set-Cookie': COOKIE_NAME + '=; HttpOnly; Path=/; Max-Age=0'
    });
  },

  'GET /api/tickets': async (req, res) => {
    const db = await readDB();
    const s = await getSession(req);
    const me = s && s.data.role === 'user' ? s.data.user : null;
    send(res, 200, { ok: true, list: listTickets(db, me), serverTime: now() });
  },

  'POST /api/tickets': async (req, res) => {
    const s = await getSession(req);
    if (!s) return send(res, 401, { err: '请先登录' });
    const db = await readDB();
    sweep(db);
    if (s.data.role === 'user') {
      if (!db.settings.open) return send(res, 403, { err: '主播还没开放取号，稍后再来' });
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
    const s = await getSession(req);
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
    const s = await getSession(req);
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
    const s = await getSession(req);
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
    const s = await getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    send(res, 200, {
      ok: true,
      list: Object.values(db.accounts).map(publicAccount)
        .sort((a, b) => a.createdAt - b.createdAt)
    });
  },

  'POST /api/accounts': async (req, res) => {
    const s = await getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const b = await readBody(req);
    // 兼容：前端发 username/password，旧代码发 user/pass
    const user = String(b.user || b.username || '').trim();
    const pass = String(b.pass || b.password || '');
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
    const s = await getSession(req);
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
    const s = await getSession(req);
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
    const s = await getSession(req);
    if (!s || s.data.role === 'user') return send(res, 403, { err: '无权限' });
    const db = await readDB();
    send(res, 200, { ok: true, settings: db.settings });
  },

  'POST /api/settings': async (req, res) => {
    const s = await getSession(req);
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
    const s = await getSession(req);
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

process.on('uncaughtException', e => console.error('FATAL', e && e.stack || e));
process.on('unhandledRejection', e => console.error('FATAL_REJECT', e && e.stack || e));
async function handle(req, res) {
  const r = matchRoute(req.method, req.url || '/');
  if (!r) return send(res, 404, { err: '接口不存在', path: req.url });
  try {
    await r.handler(req, res, { params: r.params, db: null });
  } catch (e) {
    console.error('REQ_ERR', req.method, req.url, e && e.stack || e);
    send(res, 500, { err: '服务器错误', msg: String(e && e.message || e), kv: getKv() ? getKv().url : null });
  }
}

if (require.main === module) { require('http').createServer((q, s) => handle(q, s)).listen(Number(ENV.PORT || 3000), '0.0.0.0'); }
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
  srv.listen(process.env.PORT||3000, () => console.log('http://localhost:3000'));
}
// 本地自启（Vercel 下 require.main 不是本文件，不会执行）
if (!process.env.VERCEL && require.main === module) {
  require('http').createServer((q, s2) => handle(q, s2)).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log('listening'));
}
// 被 require 时也自启（仅本地：存在 KV 环境变量且非 Vercel）
if (!process.env.VERCEL && process.env.KV_REST_API_URL && !global.__mkqStarted) {
  global.__mkqStarted = true;
  require('http').createServer((q, s2) => handle(q, s2)).listen(Number(process.env.PORT || 3000), '127.0.0.1');
}
