'use strict';
const A = require('../lib/auth'), D = require('../lib/db'), K = require('../lib/keys');
const { send, body, str } = require('../lib/http');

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
  const name = str((req.url.split('?')[1] || '').split('=')[1] || '');
  if (name === a.user) return send(res, 200, { ok: true, account: A.pub(a, a) });
  const t = target(db, a, name);
  if (!t) return send(res, 404, { err: '账号不存在或无权查看' });
  send(res, 200, { ok: true, account: A.pub(t, a) });
};

// 新建空账号：ROOT 手动填用户名 / 密码 / 权限等级，秘钥自动生成
R['POST /api/admin/create'] = async (req, res) => {
  const c = await authed(req, res, 3); if (!c) return;
  const { db, a } = c;
  const b = await body(req), user = str(b.user), pass = String(b.pass || ''), lv = Number(b.level);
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
  const b = await body(req), p = String(b.pass || '');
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
  if (t.pass !== String(b.pass || '')) return send(res, 400, { err: '对方密码错误' });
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

module.exports = R;
