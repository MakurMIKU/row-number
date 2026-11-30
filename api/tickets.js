'use strict';
const { now, read } = require('./db');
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

module.exports = { sweep, sweepDb, qList, waitingOf, fmtNo, read };
