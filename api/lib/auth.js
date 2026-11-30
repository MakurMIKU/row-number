'use strict';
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

module.exports = { ROOT_USER, ROOT_PASS, MINUTES, TICKET_MIN, COOKIE, ROOT, valUser, valPass, canManage, canCreate, canGenKey, canQueue, pub };
