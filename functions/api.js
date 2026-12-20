'use strict';
/* Netlify Functions 入口：把 event 转成核心逻辑需要的 req/res 形态。
   netlify.toml 把 /api/* 重写到 /.netlify/functions/api/:splat */
const handle = require('../lib/app.js');
const fs = require('fs');
const path = require('path');

function toReq(ev) {
  /* rawUrl 是完整 URL，取 pathname+search 最可靠；没有时退回 ev.path */
  let u = String(ev.path || '/');
  if (ev.rawUrl) {
    try { const x = new URL(ev.rawUrl); u = x.pathname + x.search; } catch (e) { /* 用 ev.path */ }
  }
  u = u.replace(/^\/\.netlify\/functions\/[^/]+/, '') || '/';
  if (u.startsWith('/api/')) u = u.slice(4);
  else if (u === '/api') u = '/';

  const headers = {};
  for (const [k, v] of Object.entries(ev.headers || {})) headers[k.toLowerCase()] = String(v);
  const body = ev.body == null ? '' : (ev.isBase64Encoded ? Buffer.from(ev.body, 'base64').toString('utf8') : String(ev.body));
  return {
    method: String(ev.httpMethod || 'GET').toUpperCase(), url: u, headers,
    on(e, f) { if (e === 'data') f(body); if (e === 'end') setImmediate(f); },
    destroy() {}
  };
}
function makeRes() {
  const lower = h => {
    const o = {};
    for (const [k, v] of Object.entries(h || {})) o[k.toLowerCase()] = String(v);
    return o;
  };
  return {
    statusCode: 200, headers: {}, body: '', headersSent: false, writableEnded: false,
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = Array.isArray(v) ? v.map(String) : String(v); },
    getHeader(k) { return this.headers[String(k).toLowerCase()]; },
    removeHeader(k) { delete this.headers[String(k).toLowerCase()]; },
    writeHead(c, h) {
      this.statusCode = c || 200;
      Object.assign(this.headers, lower(h));
      this.headersSent = true;
      return this;
    },
    end(b) {
      if (this.writableEnded) return this;
      if (b) this.body = Buffer.isBuffer(b) ? b.toString('utf8') : String(b);
      this.writableEnded = true;
      return this;
    }
  };
}
async function handler(ev) {
  const req = toReq(ev), res = makeRes();
  try { await handle(req, res); }
  catch (e) {
    if (!res.headersSent && !res.writableEnded) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ err: '服务器错误', msg: String(e && e.message || e) }));
    }
  }
  const headers = {};
  for (const [k, v] of Object.entries(res.headers)) {
    if (k === 'set-cookie' || k === 'content-length') continue;
    headers[k] = Array.isArray(v) ? v.map(String) : String(v);
  }
  const ck = res.headers['set-cookie'];
  if (ck) headers['set-cookie'] = Array.isArray(ck) ? (ck.length === 1 ? String(ck[0]) : ck.map(String)) : String(ck);
  return { statusCode: res.statusCode, headers, body: res.body };
}
exports.handler = handler;

/* 本地预览：node functions/api.js（Netlify 部署时不会执行这一段） */
if (require.main === module) {
  const http = require('http');
  const pub = path.join(__dirname, '..', 'public', 'index.html');
  http.createServer((req, res) => {
    if ((req.url || '').startsWith('/api/')) {
      let b = '';
      req.on('data', c => { b += c; });
      req.on('end', async () => {
        try {
          const out = await handler({
            httpMethod: req.method, path: req.url, rawUrl: 'http://localhost' + req.url,
            headers: req.headers, body: b || null, isBase64Encoded: false
          });
          res.writeHead(out.statusCode, out.headers || {});
          res.end(out.body);
        } catch (e) { res.writeHead(500); res.end(String(e)); }
      });
      return;
    }
    try {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(pub));
    } catch (e) { res.writeHead(404); res.end('no index'); }
  }).listen(Number(process.env.PORT) || 3000, () => console.log('local preview on http://localhost:' + (Number(process.env.PORT) || 3000)));
}
