'use strict';
const A = require('./auth'), D = require('./db'), { send, body, str } = require('./http');
const K = require('./keys'); const T = require('./tickets');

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

module.exports = R;
