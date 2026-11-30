'use strict';
const { genKey, now, newId } = require('./db');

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

module.exports = { makeLoose, bindTo, consumeAccountKey, findUsable, ownerOf };
