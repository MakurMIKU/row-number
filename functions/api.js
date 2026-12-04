'use strict';
const path=require('path');
const handle=require(path.join(__dirname,'..','api','index.js'));
function toReq(ev){
  const headers={};
  for(const k of Object.keys(ev.headers||{}))headers[k.toLowerCase()]=String(ev.headers[k]);
  const raw=String(ev.rawUrl||ev.path||'/');
  const url='/api'+raw.split('?')[0].replace(/^\/.netlify\/functions\/[^/]+/,'').replace(/^\/api/,'')+(raw.includes('?')?'?'+raw.split('?').slice(1).join('?'):'');
  const body=ev.body==null?'':(ev.isBase64Encoded?Buffer.from(ev.body,'base64').toString('utf8'):ev.body);
  return{method:ev.httpMethod||'GET',url,headers,socket:{remoteAddress:(headers['x-forwarded-for']||'').split(',')[0].trim()||'netlify'},
    on(e,f){if(e==='data')f(body);if(e==='end')setImmediate(f);},destroy(){}};
}
const handler=async function(ev){
  const req=toReq(ev);
  const res={statusCode:200,headers:{},body:Buffer.alloc(0),
    writeHead(c,h){this.statusCode=c||200;for(const k of Object.keys(h||{}))this.headers[k.toLowerCase()]=String(h[k]);return this;},
    setHeader(k,v){this.headers[String(k).toLowerCase()]=String(v);},getHeader(k){return this.headers[String(k).toLowerCase()];},removeHeader(k){delete this.headers[String(k).toLowerCase()];},
    end(b){if(b)this.body=Buffer.isBuffer(b)?b:Buffer.from(String(b));return this;}};
  try{await handle(req,res);}catch(e){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({err:'服务器错误',msg:String(e&&e.message||e)}));}
  const out={};
  for(const k of Object.keys(res.headers))if(k!=='set-cookie')out[k]=res.headers[k];
  const ck=res.headers['set-cookie'];
  if(ck)out['set-cookie']=Array.isArray(ck)?ck.map(String):String(ck);
  return{statusCode:res.statusCode,headers:out,body:res.body.toString('utf8'),isBase64Encoded:false};
};
module.exports=handler;
module.exports.handler=handler;
exports.handler=handler;
