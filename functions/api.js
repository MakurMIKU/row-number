'use strict';
const http=require('http'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const ENV=process.env;
const ROOT_USER=ENV.ROOT_USER||'root';
const MINUTES=60*24*30, /*会话30天，与Cookie一致*/
  DB_FILE=ENV.DB_FILE||(process.env.NETLIFY?'/tmp/paipai-db.json':path.join(__dirname,'..','..','.data','db.json'));
const VER='v3-20261202';

/* ---------------- 存储：Redis 连接串（Upstash / Vercel KV） ---------------- */
let kv=null,failed=false,why='',dbOpen=false;
/* Redis 优先 REST 地址（Vercel 集成的 KV 只给了 REST，没有 redis:// 串） */
const restUrl=ENV.KV_REST_API_URL||ENV.UPSTASH_REDIS_REST_URL;
const restTok=ENV.KV_REST_API_TOKEN||ENV.UPSTASH_REDIS_REST_TOKEN;
const redisUrl=ENV.REDIS_URL||ENV.KV_URL||ENV.UPSTASH_REDIS_URL||'';
function restCmd(args){
  return fetch(restUrl,{method:'POST',headers:{'Authorization':'Bearer '+restTok,'Content-Type':'application/json'},body:JSON.stringify(args)})
    .then(r=>r.json()).then(j=>{if(j&&j.error)throw new Error(j.error);return j&&j.result;});
}
function parseUrl(u){try{const x=new URL(u);const a=(x.password||x.username||'').split(':');return{host:x.hostname,port:Number(x.port)||6379,user:decodeURIComponent(a[0]||''),pass:decodeURIComponent(a[1]||''),tls:x.protocol==='rediss:'};}catch(e){return null;}}
function redisCmd(cfg,args){
  return new Promise((resolve,reject)=>{
    const net=require(cfg.tls?'tls':'net');let buf='';let done=false;
    const enc=a=>{let out='*'+a.length+'\r\n';for(const s of a){out+='$'+Buffer.byteLength(String(s),'utf8')+'\r\n'+String(s)+'\r\n';}return out;};
    const decode=()=>{let i=0;function rd(){const t=buf[i];i++;if(t===43||t===45){let e=buf.indexOf('\r\n',i);const v=buf.slice(i,e);i=e+2;return t===43?v:new Error(v);}if(t===58){let e=buf.indexOf('\r\n',i);const v=buf.slice(i,e);i=e+2;return v;}if(t===36){let e=buf.indexOf('\r\n',i);const n=Number(buf.slice(i,e));i=e+2;if(n<0)return null;const v=buf.slice(i,i+n);i+=n+2;return v;}if(t===42){const n=Number(buf.slice(i,buf.indexOf('\r\n',i)));i=buf.indexOf('\r\n',i)+2;const a=[];for(let k=0;k<n;k++)a.push(rd());return a;}throw new Error('bad reply '+t);}
      try{const v=rd();done=true;s.destroy();resolve(v);}catch(e){if(done)return;done=true;s.destroy();reject(e);}};
    const s=net.connect({host:cfg.host,port:cfg.port,rejectUnauthorized:false},()=>{
      let auth=cfg.pass;if(cfg.user)auth=cfg.user+' '+cfg.pass;s.write(enc(auth?['AUTH',auth]:['PING']));
    });
    s.setTimeout(8000,()=>{if(!done){done=true;s.destroy();reject(new Error('redis timeout'));}});
    s.on('data',d=>{if(done)return;buf+=d.toString('utf8');if(buf.includes('\r\n')){if(!cfg._authed){cfg._authed=true;s.write(enc(['PING']));return;}decode();}});
    s.on('error',e=>{if(!done){done=true;reject(e);}});
  });
}
const REDIS=parseUrl(redisUrl);
function kvGet(k){if(!kv)throw new Error('no kv');if(kv.rest)return restCmd(['GET',k]).then(v=>v==null?null:String(v));return redisCmd(kv.cfg,['GET',k]).then(v=>v==null?null:String(v));}
function kvSet(k,v){if(!kv)throw new Error('no kv');if(kv.rest)return restCmd(['SET',k,v]).then(()=>{});return redisCmd(kv.cfg,['SET',k,v]).then(()=>{});}
if(restUrl&&restTok){kv={rest:true};}
else if(REDIS){kv={cfg:REDIS};}
let memDb=null,writeTimer=null;
function blank(){return{users:{},accounts:{},keys:{},queue:[],meta:{nextNo:1,open:false},admins:{},notice:''};}
function normalize(d){
  d=d&&typeof d==='object'?d:{};
  const b=blank();
  d.users&&typeof d.users==='object'&&Object.keys(d.users).forEach(k=>{if(typeof d.users[k]==='string')b.users[k]={pass:d.users[k],level:1};});
  d.accounts&&typeof d.accounts==='object'&&Object.keys(d.accounts).forEach(k=>{const a=d.accounts[k];if(a&&typeof a==='object')b.accounts[k]={user:k,pass:String(a.pass||''),level:Number(a.level)||1,name:typeof a.name==='string'?a.name:null,createdAt:a.createdAt||now(),lastLoginAt:a.lastLoginAt||null,disabled:!!a.disabled,key:a.key&&typeof a.key==='object'?{code:String(a.key.code||''),used:!!a.key.used}:null};});
  if(d.keys&&typeof d.keys==='object')Object.keys(d.keys).forEach(k=>{const x=d.keys[k];if(x&&typeof x==='object')b.keys[k]={code:String(x.code||k),used:!!x.used,usedBy:typeof x.usedBy==='string'?x.usedBy:null};});
  if(Array.isArray(d.queue))b.queue=d.queue.filter(x=>x&&x.user).map(x=>({no:Number(x.no)||0,user:String(x.user),name:typeof x.name==='string'?x.name:null,at:Number(x.at)||now()}));
  if(d.meta&&typeof d.meta==='object'){b.meta.nextNo=Number(d.meta.nextNo)||1;b.meta.open=!!d.meta.open;}
  if(d.admins&&typeof d.admins==='object')Object.keys(d.admins).forEach(k=>{if(d.admins[k])b.admins[k]=1;});
  if(typeof d.notice==='string')b.notice=d.notice;
  return b;
}
async function read(){
  if(kv){try{const s=await kvGet('paipai:db');dbOpen=true;failed=false;why='';return normalize(s?JSON.parse(s):null);}catch(e){failed=true;why='Redis读取失败：'+(e&&e.message||e);throw e;}}
  if(memDb)return memDb;
  try{const s=fs.readFileSync(DB_FILE,'utf8');dbOpen=true;failed=false;why='';return normalize(JSON.parse(s));}
  catch(e){if(e&&(e.code==='ENOENT'||e.code==='ENOTDIR')){dbOpen=true;failed=false;why='';return blank();}dbOpen=false;failed=true;why='读取 '+DB_FILE+' 失败：'+(e&&e.message||e);throw e;}
}
async function write(d){
  if(kv){try{await kvSet('paipai:db',JSON.stringify(d));failed=false;why='';}catch(e){failed=true;why='Redis写入失败：'+(e&&e.message||e);throw e;}return;}
  memDb=d;
  if(!dbOpen)return;
  try{fs.mkdirSync(path.dirname(DB_FILE),{recursive:true});fs.writeFileSync(DB_FILE,JSON.stringify(d));failed=false;why='';}
  catch(e){dbOpen=false;failed=true;why='写入 '+DB_FILE+' 失败：'+(e&&e.message||e);throw e;}
}
function scheduleWrite(d){if(writeTimer)return;writeTimer=setTimeout(()=>{writeTimer=null;write(d).catch(()=>{});},100);}

/* ---------------- 工具 ---------------- */
const DEFAULT_PASS='12345678';
const ROOT_PASS=ENV.ROOT_PASS||DEFAULT_PASS;
const COOKIE='paipai_token';
const JWT_SECRET=ENV.JWT_SECRET||'';
const MAX_TICKET=Math.max(1,Number(ENV.MAX_TICKET)||1);
const RATE_LIMIT=Math.max(1,Number(ENV.RATE_LIMIT)||10);
function now(){return Date.now();}
function hash(s,salt){return crypto.createHash('sha256').update(salt+':'+s).digest('hex');}
function newSalt(){return crypto.randomBytes(8).toString('hex');}
function valUser(u){return typeof u==='string'&&u.length>=2&&u.length<=20&&/^[A-Za-z0-9_\u4e00-\u9fa5]+$/.test(u);}
function valPass(p){return typeof p==='string'&&p.length>=6&&p.length<=64;}
function maskName(s){s=String(s||'');if(!s)return'用户';if(s.length<=1)return s+'*';if(s.length===2)return s[0]+'*';return s[0]+'*'+s.slice(-1);}
function b64u(buf){return Buffer.from(buf).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function b64d(s){s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Buffer.from(s,'base64');}
function signJwt(p){const h=b64u(JSON.stringify({alg:'HS256',typ:'JWT'}));const b=b64u(JSON.stringify(p));const s=b64u(crypto.createHmac('sha256',JWT_SECRET).update(h+'.'+b).digest());return h+'.'+b+'.'+s;}
function verifyJwt(t){try{const p=String(t).split('.');if(p.length!==3)return null;const s=b64u(crypto.createHmac('sha256',JWT_SECRET).update(p[0]+'.'+p[1]).digest());const a=Buffer.from(s),c=Buffer.from(p[2]);if(a.length!==c.length||!crypto.timingSafeEqual(a,c))return null;const o=JSON.parse(b64d(p[1]).toString('utf8'));if(o.exp&&o.exp<Math.floor(Date.now()/1000))return null;if(o.pv!==1)return null;return o;}catch(e){return null;}}
const sessions=new Map();
function sessionUser(){return null;}
function newTok(u){if(JWT_SECRET)return signJwt({sub:u,iat:Math.floor(now()/1000),exp:Math.floor(now()/1000)+60*60*24*30,pv:1});const t=crypto.randomBytes(24).toString('hex');sessions.set(t,{u,exp:now()+MINUTES*60*1000});return t;}
function tokUser(t){if(!t)return null;if(JWT_SECRET){const o=verifyJwt(t);return o&&o.sub?String(o.sub):null;}const s=sessions.get(t);if(!s)return null;if(s.exp<now()){sessions.delete(t);return null;}return s.u;}
function identity(db,u){const a=db.accounts[u];if(a)return{user:u,name:a.name||u,level:a.level,admin:isAdmin(db,u)};if(u===ROOT_USER)return{user:u,name:u,level:9,admin:true};return null;}
function current(db,req){const u=tokUser(cookie(req).token);if(!u)return null;if(u===ROOT_USER)return{user:u,name:u,level:9,admin:true};const a=db.accounts[u];if(!a)return null;return{user:u,name:a.name||u,level:a.level,admin:isAdmin(db,u)};}
function start(db,u){if(u===ROOT_USER)return newTok(u);const a=db.accounts[u];if(a)a.lastLoginAt=now();return newTok(u);}
function isAdmin(db,u){if(u===ROOT_USER)return true;const a=db.accounts[u];return!!(a&&Number(a.level)>=9)||!!db.admins[u];}
function isRootReq(req){const u=current(req.__db,req);return!!(u&&u.user===ROOT_USER);}
function pubQueue(db){return db.queue.map(x=>({no:x.no,name:maskName(x.name||x.user)}));}
const IPLIM=new Map();
function ipOf(req){return String((req.headers['x-forwarded-for']||'').split(',')[0].trim()||req.socket.remoteAddress||'?'||'ip');}
function tooMany(req){const k=ipOf(req);const e=IPLIM.get(k);if(!e||e.t<now()){IPLIM.set(k,{t:now()+60*1000,n:1});return false;}e.n++;return e.n>RATE_LIMIT*30;}
function cookie(req){const c=String(req.headers.cookie||'');const o={};c.split(';').forEach(p=>{const i=p.indexOf('=');if(i>0)o[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1).trim());});return o;}
function loginCookie(tok,min){const oneYear=60*60*24*365;const maxAge=Math.max(0,Math.floor((Number(min)||MINUTES)*60));return COOKIE+'='+encodeURIComponent(tok)+'; HttpOnly; Path=/; SameSite=Lax; Max-Age='+maxAge+'; Expires='+new Date(now()+maxAge*1000).toUTCString();}
function clearCookie(){return COOKIE+'=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0';}
function send(res,code,obj,headers){const b=Buffer.from(JSON.stringify(obj));res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Content-Length':b.length,'Cache-Control':'no-store',...(headers||{})});res.end(b);}
function readBody(req,limit){return new Promise((resolve,reject)=>{let n=0;const c=[];req.on('data',d=>{n+=d.length;if(n>(limit||1024*1024)){reject(new Error('请求体过大'));req.destroy();return;}c.push(d);});req.on('end',()=>{const s=Buffer.concat(c).toString('utf8');if(!s)return resolve({});try{resolve(JSON.parse(s));}catch(e){reject(new Error('JSON 格式错误'));}});req.on('error',reject);});}
function needLogin(db,req){const me=current(db,req);if(!me){const e=new Error('请先登录');e.code=401;throw e;}return me;}
function needAdmin(db,req){const me=needLogin(db,req);if(!isAdmin(db,me.user)){const e=new Error('无权限');e.code=403;throw e;}return me;}

/* ---------------- 路由 ---------------- */
const R={};
function route(m,t,h){R[m+' '+t]=h;}
const ok=(res,o,c)=>send(res,c||200,{ok:true,...(o||{})});
const err=(res,c,m)=>send(res,c,{err:m});

route('GET','/api/status',async(req,res)=>{const db=await read();const me=current(db,req);send(res,200,{ok:true,ver:VER,open:db.meta.open,me:me&&{user:me.user,name:me.name,level:me.level,admin:me.admin},notice:db.notice||''});});
route('POST','/api/login',async(req,res)=>{const db=await read();const b=await readBody(req);const u=String(b.user||'').trim();const p=String(b.pass||'');
  const rootOk=u===ROOT_USER&&p===ROOT_PASS;
  const a=db.accounts[u];
  const accOk=!!(a&&!a.disabled&&a.pass===hash(p,a.salt||''));
  if(!rootOk&&!accOk){const alt=a&&a.pass===hash(p,'');if(alt){a.pass=hash(p,a.salt=newSalt());await write(db);return ok(res,{auth:identity(db,u)},{'Set-Cookie':loginCookie(start(db,u),60*24*30)});}
    return err(res,401,'账号或密码错误');}
  if(accOk&&a.salt===undefined){a.salt=newSalt();a.pass=hash(p,a.salt);await write(db);}
  if(rootOk&&p===DEFAULT_PASS&&process.env.ROOT_PASS){} /* 已设 ROOT_PASS 时用 ROOT_PASS，默认密码仅未设置时可用 */
  ok(res,{auth:identity(db,u)},{'Set-Cookie':loginCookie(start(db,u),60*24*30)});});
route('POST','/api/logout',async(req,res)=>{const t=cookie(req).token;if(t&&!JWT_SECRET)sessions.delete(t);send(res,200,{ok:true},{'Set-Cookie':clearCookie()});});
route('GET','/api/queue',async(req,res)=>{const db=await read();ok(res,{open:db.meta.open,queue:pubQueue(db),total:db.queue.length});});
route('POST','/api/ticket',async(req,res)=>{if(tooMany(req))return err(res,429,'操作太频繁，请稍后再试');
  const db=await read();const me=needLogin(db,req);
  if(!db.meta.open)return err(res,403,'当前未开放取号');
  if(db.queue.some(x=>x.user===me.user))return err(res,400,'你已在队列中');
  const mine=db.queue.filter(x=>x.user===me.user).length;
  if(mine>=MAX_TICKET)return err(res,400,'最多同时取 '+MAX_TICKET+' 个号');
  const no=db.meta.nextNo++;db.queue.push({no,user:me.user,name:me.name,at:now()});
  const ahead=db.queue.length-1;
  await write(db);
  ok(res,{no,queue:pubQueue(db),ahead},{'Set-Cookie':me.user===ROOT_USER?'':'',...((()=>{const a=db.accounts[me.user];return a?{'Set-Cookie':loginCookie(sessions.has(cookie(req).token)||JWT_SECRET?cookie(req).token:newTok(me.user),60*24*30)}:{};})())});});
route('POST','/api/ticket/cancel',async(req,res)=>{const db=await read();const me=needLogin(db,req);const b=await readBody(req).catch(()=>({}));const no=Number(b.no)||0;
  const i=db.queue.findIndex(x=>x.user===me.user&&(!no||x.no===no));
  if(i<0)return err(res,404,'未找到你的号');
  db.queue.splice(i,1);await write(db);ok(res,{queue:pubQueue(db)});});
route('GET','/api/me',async(req,res)=>{const db=await read();const me=current(db,req);if(!me)return err(res,401,'请先登录');
  const mine=db.queue.filter(x=>x.user===me.user).map(x=>({no:x.no,ahead:db.queue.findIndex(y=>y.no===x.no)}));
  ok(res,{auth:me,ticket:mine[0]||null,tickets:mine,queue:pubQueue(db),open:db.meta.open});});

/* 管理 */
route('POST','/api/admin/open',async(req,res)=>{const db=await read();needAdmin(db,req);const b=await readBody(req).catch(()=>({}));db.meta.open=!!b.open;await write(db);ok(res,{open:db.meta.open});});
route('POST','/api/admin/next',async(req,res)=>{const db=await read();needAdmin(db,req);if(!db.queue.length)return err(res,404,'队列已空');
  const x=db.queue.shift();await write(db);ok(res,{served:{no:x.no,name:maskName(x.name||x.user)},queue:pubQueue(db)});});
route('POST','/api/admin/done',async(req,res)=>{const db=await read();needAdmin(db,req);const b=await readBody(req);const no=Number(b.no)||0;
  const i=db.queue.findIndex(x=>x.no===no);if(i<0)return err(res,404,'号不存在');db.queue.splice(i,1);await write(db);ok(res,{queue:pubQueue(db)});});
route('POST','/api/admin/top',async(req,res)=>{const db=await read();needAdmin(db,req);const b=await readBody(req);const no=Number(b.no)||0;
  const i=db.queue.findIndex(x=>x.no===no);if(i<0)return err(res,404,'号不存在');const[x]=db.queue.splice(i,1);db.queue.unshift(x);await write(db);ok(res,{queue:pubQueue(db)});});
route('POST','/api/admin/reset',async(req,res)=>{const db=await read();needAdmin(db,req);db.queue=[];db.meta.nextNo=1;await write(db);ok(res,{queue:[]});});
route('POST','/api/admin/notice',async(req,res)=>{const db=await read();needAdmin(db,req);const b=await readBody(req);db.notice=String(b.notice||'').slice(0,200);await write(db);ok(res,{notice:db.notice});});

/* 秘钥 */
route('GET','/api/admin/keys',async(req,res)=>{const db=await read();needAdmin(db,req);
  ok(res,{keys:Object.values(db.keys).map(k=>({code:k.code,used:k.used,usedBy:k.usedBy||null}))});});
route('POST','/api/admin/keys',async(req,res)=>{const db=await read();needAdmin(db,req);const b=await readBody(req);const n=Math.max(1,Math.min(500,Number(b.count)||10));
  const made=[];for(let i=0;i<n;i++){let c;do{c=crypto.randomBytes(4).toString('hex').toUpperCase();}while(db.keys[c]);db.keys[c]={code:c,used:false,usedBy:null};made.push(c);}
  await write(db);ok(res,{keys:made});});
route('POST','/api/admin/keys/revoke',async(req,res)=>{const db=await read();needAdmin(db,req);const b=await readBody(req);const c=String(b.code||'').toUpperCase();
  if(!db.keys[c])return err(res,404,'秘钥不存在');if(db.keys[c].used)return err(res,400,'已使用的秘钥不能删除');delete db.keys[c];await write(db);ok(res,{ok:true});});

/* 账号（仅 root） */
route('GET','/api/admin/accounts',async(req,res)=>{const db=await read();if(!isRootReq(req))return err(res,403,'仅站长可查看');
  ok(res,{accounts:Object.values(db.accounts).map(a=>({user:a.user,level:a.level,name:a.name,disabled:a.disabled,createdAt:a.createdAt,lastLoginAt:a.lastLoginAt,key:a.key?a.key.code:null,admin:isAdmin(db,a.user)}))});});
route('POST','/api/admin/role',async(req,res)=>{const db=await read();if(!isRootReq(req))return err(res,403,'仅站长可操作');const b=await readBody(req);const u=String(b.user||'').trim();const lv=Number(b.level);
  const a=db.accounts[u];if(!a)return err(res,404,'账号不存在');if(u===ROOT_USER)return err(res,400,'不能修改站长');
  if(lv===9){a.level=9;db.admins[u]=1;}else if(lv===1){a.level=1;delete db.admins[u];}else return err(res,400,'等级只能是 1 或 9');
  await write(db);ok(res,{user:u,level:a.level,admin:isAdmin(db,u)});});
route('POST','/api/admin/disable',async(req,res)=>{const db=await read();if(!isRootReq(req))return err(res,403,'仅站长可操作');const b=await readBody(req);const u=String(b.user||'').trim();
  const a=db.accounts[u];if(!a)return err(res,404,'账号不存在');if(u===ROOT_USER)return err(res,400,'不能禁用站长');
  a.disabled=!!b.disabled;if(a.disabled)delete db.admins[u];await write(db);ok(res,{user:u,disabled:a.disabled});});
route('POST','/api/admin/password',async(req,res)=>{const db=await read();if(!isRootReq(req))return err(res,403,'仅站长可操作');const b=await readBody(req);const u=String(b.user||'').trim();const p=String(b.pass||'');
  if(!valPass(p))return err(res,400,'密码至少 6 位');
  if(u===ROOT_USER){process.env.ROOT_PASS=p;try{const f=path.join(__dirname,'..','..','.env');let s='';try{s=fs.readFileSync(f,'utf8');}catch(e){}s=s.replace(/^ROOT_PASS=.*$/m,'ROOT_PASS='+p);if(!/^ROOT_PASS=/m.test(s))s+=(s.endsWith('\n')||!s?'':'\n')+'ROOT_PASS='+p+'\n';fs.writeFileSync(f,s);}catch(e){}return ok(res,{user:u,changed:true});}
  const a=db.accounts[u];if(!a)return err(res,404,'账号不存在');a.salt=newSalt();a.pass=hash(p,a.salt);await write(db);ok(res,{user:u,changed:true});});

/* 粉丝 */
route('POST','/api/register',async(req,res)=>{if(tooMany(req))return err(res,429,'操作太频繁，请稍后再试');
  const db=await read();const b=await readBody(req);const u=String(b.user||'').trim();const p=String(b.pass||'');const k=String(b.key||'').trim();
  if(!valUser(u)||!valPass(p)||!k)return send(res,400,{err:'请完整填写'});
  if(u===ROOT_USER||db.accounts[u])return send(res,409,{err:'账号已存在'});
  const key=Object.values(db.keys).find(x=>x.code.toUpperCase()===k);
  if(!key||key.used){const acc=Object.values(db.accounts).find(x=>x.key&&x.key.code.toUpperCase()===k);if(acc)return send(res,400,{err:'该秘钥已被 '+acc.user+' 使用'});return send(res,400,{err:'秘钥无效'});}
  key.used=true;key.usedBy=u;
  db.accounts[u]={user:u,pass:p,level:1,name:null,createdAt:now(),lastLoginAt:now(),disabled:false,key:{code:key.code,used:true}};
  const tok=start(db,u);await write(db);
  send(res,200,{ok:true,auth:identity(db,db.accounts[u])},{'Set-Cookie':loginCookie(tok,60*24*30)});});

function match(m,u){for(const k of Object.keys(R)){const[x,t]=k.split(' ');if(x!==m)continue;const ps=[];
  const re=new RegExp('^'+t.replace(/:([A-Za-z0-9_]+)/g,(_,n)=>{ps.push(n);return'([^/]+)'})+'$');const mt=u.split('?')[0].match(re);
  if(mt){const o={};ps.forEach((n,i)=>o[n]=decodeURIComponent(mt[i+1]));return{h:R[k],p:o};}}return null;}
async function handle(req,res){const r=match(req.method,req.url||'/');
  if(!r)return send(res,404,{err:'接口不存在'});
  try{await r.h(req,res,{params:r.p});}catch(e){const msg=String(e&&e.message||e);console.error('[ERR]',req.method,req.url,msg);send(res,500,{err:'服务器错误',msg:msg,detail:why||undefined,ver:VER});}}
module.exports=(req,res)=>handle(req,res);

/* ---------- Netlify Function 适配层 ---------- */
function toWeb(r,ev){
  const raw=ev.headers||{},h={};
  for(const k of Object.keys(raw)){h[k.toLowerCase()]=String(raw[k]);}
  const body=ev.body==null?'':(ev.isBase64Encoded?Buffer.from(ev.body,'base64').toString('utf8'):ev.body);
  return{method:ev.httpMethod||ev.method||'GET',url:ev.path||'/',headers:h,
    socket:{remoteAddress:(h['x-forwarded-for']||'').split(',')[0].trim()||'netlify'},
    on:(e,f)=>{if(e==='data')f(body);if(e==='end')f();},destroy(){},};
}
exports.handler=async function(ev){
  const req=toWeb(0,ev);
  let p=String(ev.rawUrl||ev.path||'/');
  try{const u=new URL('http://x'+p);if(u.pathname==='/'&&u.searchParams.has('path'))p=String(u.searchParams.get('path'));}catch{}
  req.url=p+String(ev.rawUrl||'').replace(/^[^?]*\?/,'?');
  const chunks=[],n={statusCode:200,headers:{},body:Buffer.alloc(0),
    writeHead(c,h){n.statusCode=c||200;Object.assign(n.headers,h||{});return n;},
    end(b){if(b)n.body=Buffer.isBuffer(b)?b:Buffer.from(String(b));return n;},
    setHeader(k,v){n.headers[k.toLowerCase()]=v;},getHeader(k){return n.headers[String(k).toLowerCase()];},};
  try{await handle(req,n);}catch(e){send(n,500,{err:'服务器错误',msg:String(e&&e.message||e)});}
  const hs={};Object.keys(n.headers).forEach(k=>{if(k!=='content-length')hs[k]=String(n.headers[k]);});
  const ck=n.headers['set-cookie'];
  if(ck){const out=[];for(const c of (Array.isArray(ck)?ck:[ck])){
   const parts=String(c).split(';').map(s=>s.trim()).filter(Boolean);
   if(!parts.some(s=>/^samesite=/i.test(s)))parts.push('SameSite=Lax');
   out.push(parts.join('; '));
  }
  if(out.length)hs['set-cookie']=out.length>1?out:out[0];
 }
 return {statusCode:n.status()||200,headers:hs,body:n.body().toString('utf8'),isBase64Encoded:false};
};
module.exports.handler=exports.handler;

