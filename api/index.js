'use strict';
// 总入口：只负责把请求分发到各功能模块，不含业务逻辑
const http = require('http'), fs = require('fs'), path = require('path');
const { send } = require('../lib/http');

const MODULES = [require('../routes/auth'), require('../routes/tickets'), require('../routes/admin')];
// 兼容旧地址：管理员接口统一挂在 /api/admin 下
for (const k of Object.keys(require('../routes/tickets')).filter(k => k.startsWith('POST /api/admin/'))) MODULES[1][k.replace('POST /api/admin/', 'POST /api/')] = MODULES[1][k];
const ROUTES = new Map();
for (const m of MODULES) for (const k of Object.keys(m)) ROUTES.set(k, m[k]);

function match(method, url) {
  const pathname = url.split('?')[0];
  for (const key of ROUTES.keys()) {
    const [m, tpl] = key.split(' ');
    if (m !== method) continue;
    const names = [];
    const re = new RegExp('^' + tpl.replace(/:([A-Za-z0-9_]+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
    const mt = pathname.match(re);
    if (mt) { const p = {}; names.forEach((n, i) => p[n] = decodeURIComponent(mt[i + 1])); return { h: ROUTES.get(key), p }; }
  }
  return null;
}
async function handle(req, res) {
  const r = match(req.method, req.url || '/');
  if (!r) return send(res, 404, { err: '接口不存在' });
  try { await r.h(req, res, { params: r.p }); }
  catch (e) { console.error(e); send(res, 500, { err: '服务器错误' }); }
}
module.exports = (req, res) => handle(req, res);
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  http.createServer((req, res) => {
    if ((req.url || '').startsWith('/api/')) return handle(req, res);
    try {
      const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch (e) { res.writeHead(404); res.end('no index'); }
  }).listen(PORT, () => console.log('http://localhost:' + PORT));
}
