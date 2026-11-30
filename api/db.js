'use strict';
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const A = require('./auth');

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

module.exports = { _memReload, DB_FILE, DEF, now, newId, genKey, read, write, find, cookieR, createSession, destroySession, me };

