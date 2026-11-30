'use strict';
const A = require('./auth'), D = require('./db'), T = require('./tickets');
const { send, body, str } = require('./http');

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
  const no = T.fmtNo(db.seq + 1), t = D.now();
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

module.exports = R;
