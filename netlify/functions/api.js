'use strict';
const http=require('http'),crypto=require('crypto'),path=require('path'),fs=require('fs');
const ENV=process.env;
const ROOT_USER=ENV.ROOT_USER||'root',ROOT_PASS=ENV.ROOT_PASS||'12345678';
const MINUTES=60*24*30, /*会话30天，与登录Cookie一致*/TICKET_MIN=120,COOKIE='mkq_sess';
const DB_FILE=ENV.DB_FILE||(process.env.NETLIFY||process.env.VERCEL||process.env.AWS_LAMBDA_FUNCTION_NAME?path.join(require('os').tmpdir(),'mkq-db.json'):path.join(__dirname,'..','.data','db.json'));
const VER='v3-20261202';

/* ---------------- 存储：Redis 连接串(REDIS_URL) / Upstash REST / 本地文件 ---------------- */
let kv=null,failed=false,why='',dbOpen=true;

/* Redis：优先用 REST 地址（Vercel 集成的 Redis 同时提供 REST 地址）；只填 rediss:// 连接串时走 TLS */
let rc=null;
function redisCfg(){if(rc)return rc;const u=String(ENV.KV_REST_API_URL||ENV.UPSTASH_REDIS_REST_URL||'').trim();const t=ENV.KV_REST_API_TOKEN||ENV.UPSTASH_REDIS_REST_TOKEN||'';if(u&&t){const b=u.replace(/\/$/,'');return rc={rest:true,g:b+'/get/',s:b+'/set/',h:{Authorization:'Bearer '+t}};}
 const cu=String(ENV.REDIS_URL||'').trim();if(!/^rediss?:\/\//i.test(cu))return null;const u2=new URL(cu);
 return rc={rest:false,host:u2.hostname,port:Number(u2.port)||6380,pass:u2.password||ENV.REDIS_PASSWORD||''};}
let net=null,tlsMod=null,cipher=null,sock=null,buf='',ready=false,queue=[],ba=[];
function raw(a){const enc=()=>{let o='*'+a.length+'\r\n';for(const x of a)o+='$'+Buffer.byteLength(String(x))+'\r\n'+x+'\r\n';return o;};if(ready)sock.write(enc());else ba.push(enc());}
function line(){const i=buf.indexOf('\r\n');if(i<0)return null;const l=buf.slice(0,i);buf=buf.slice(i+2);return l;}
function pop(){const q=queue.shift();return q;}
function drain(){for(;;){if(!queue.length||!buf.length)return;const t=buf[0];buf=buf.slice(1);
  if(t==='+'||t===':'){const l=line();if(l===null){buf=t+buf;return;}const q=pop();if(q)q.res(t==='+'?l:Number(l));continue;}
  if(t==='-'){const l=line();if(l===null){buf=t+buf;return;}const q=pop();if(q)q.rej(new Error('Redis：'+l));continue;}
  if(t==='$'){if(buf[0]==='-'){buf=buf.slice(2);const q=pop();if(q)q.res(null);continue;}
    const i=buf.indexOf('\r\n');if(i<0){buf=t+buf;return;}const n=Number(buf.slice(0,i));if(!Number.isFinite(n)){buf=t+buf;return;}
    if(buf.length<i+2+n+2)return;const v=buf.slice(i+2,i+2+n);buf=buf.slice(i+4+n);const q=pop();if(q)q.res(v);continue;}
  buf=t+buf;return;}}
function connect(){const c=redisCfg();tlsMod=tlsMod||require('tls');net=net||require('net');
 sock=c.port===6379&&!c.pass?net.connect({host:c.host,port:c.port}):tlsMod.connect({host:c.host,port:c.port,rejectUnauthorized:false});
 ready=false;buf='';ba=[];
 sock.once('connect',()=>{ready=true;if(c.pass){queue.unshift({res:()=>{},rej:()=>{}});raw(['AUTH',c.pass]);}ba.forEach(x=>sock.write(x));ba=[];drain();});
 sock.on('data',d=>{buf+=d.toString('utf8');drain();});
 sock.on('error',e=>{ready=false;const q=pop();if(q)q.rej(new Error('Redis连接错误：'+e.message));queue.forEach(x=>x.rej(new Error('Redis连接错误')));queue=[];});
 sock.on('close',()=>{ready=false;setTimeout(()=>{if(!sock||sock.destroyed)connect();},800);});}
function redisCmd(...a){return new Promise((res,rej)=>{const c=redisCfg();if(!c)return rej(new Error('未配置数据库变量'));let done=false;const f=(fn,v)=>{if(done)return;done=true;clearTimeout(t);fn(v);};
 const t=setTimeout(()=>{const i=queue.findIndex(x=>x.done===false&&x.t===t);if(i>=0)queue.splice(i,1);f(rej,new Error('Redis 超时'));},6000);
 const item={res:v=>f(res,v),rej:e=>f(rej,e),t};queue.push(item);
 if(c.rest){const url=a[0]==='GET'?c.g+encodeURIComponent(a[1]):c.s+encodeURIComponent(a[1]);
  fetch(url,a[0]==='GET'?{headers:c.h}:{method:'POST',headers:Object.assign({'Content-Type':'application/json'},c.h),body:JSON.stringify({value:a[2]})})
   .then(async r=>{const j=await r.json().catch(()=>null);if(!r.ok||!j||j.error)throw new Error('REST '+(j&&j.error||r.status));item.res(a[0]==='GET'?(j.result==null?null:j.result):'OK');},item.rej);return;}
 if(!sock||sock.destroyed)connect();else if(ready)raw(a);});}
const KEY='mkq:db';
let mem=null,diskDirty=false;
function load(){if(mem)return mem;diskDirty=true;try{mem=Object.assign({},DEF,JSON.parse(fs.readFileSync(DB_FILE,'utf8')));}catch(e){mem=JSON.parse(JSON.stringify(DEF));}if(!mem.keys)mem.keys={};return mem;}
function save(){try{fs.mkdirSync(path.dirname(DB_FILE),{recursive:true});fs.writeFileSync(DB_FILE,JSON.stringify(mem));diskDirty=false;}catch(e){}}
const DEF={accounts:{},tickets:{},seq:0,keys:{},open:true,notice:'',authVersion:1};
function norm(d){d=Object.assign({},DEF,d||{});if(!d.keys)d.keys={};if(!d.authVersion)d.authVersion=1;return d;}
async function read(){const f=load();if(redisCfg()){try{const s=await redisGet(KEY);if(!failed){failed=false;why='';}return s?norm(JSON.parse(s)):norm(JSON.parse(JSON.stringify(DEF)));}catch(e){failed=true;why=String(e.message||e);console.error('[ERR] 数据库读取失败，本次沿用服务器上次的可用数据：'+why);if(mem)return mem;const empty=norm(JSON.parse(JSON.stringify(DEF)));empty.open=dbOpen;return empty;}}
 return f;}

async function redisGet(k){return redisCmd('GET',k);}
async function write(d){if(redisCfg()){await redisSet(KEY,JSON.stringify(d));if(failed)throw new Error('数据库写入失败：'+why);return;}
 const c=redisCfg();if(c){const r=await fetch(c.s+encodeURIComponent(KEY),{method:'POST',headers:Object.assign({'Content-Type':'application/json'},c.h),body:JSON.stringify({value:JSON.stringify(d)})});if(!r.ok)throw new Error('数据库写入失败 HTTP '+r.status);return;}
 mem=d;diskDirty=true;save();}
setInterval(()=>{if(diskDirty)save();},5000);

const now=()=>Date.now(),newId=()=>crypto.randomBytes(9).toString('hex');
function cookie(r){const o={};if(r&&r.headers&&typeof r.headers.get==='function'){const c=r.headers.get('cookie')||'';c.split(';').forEach(p=>{const i=p.indexOf('=');if(i>0)o[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1).trim());});return o;}String(r.headers.cookie||'').split(';').forEach(p=>{const i=p.lastIndexOf('=');if(i>0)o[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1).trim().split('%2E').join('.'));});return o;}
function send(res,c,d,h){const b=JSON.stringify(d);res.writeHead(c,Object.assign({'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(b),'Cache-Control':'no-store'},h||{}));res.end(b);}
function body(req){return new Promise(ok=>{let b='';req.on('data',c=>{b+=c;if(b.length>1e6)req.destroy();});req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch(e){ok({})}});});}
function valUser(u){return/^[A-Za-z0-9_]{3,20}$/.test(u);}
function valPass(p){return typeof p==='string'&&p.length>=6&&p.length<=64;}
const ROOT={user:null,pass:null,level:3,name:'ROOT',createdAt:0,lastLoginAt:0,disabled:false,key:null,isRoot:true};
function rootAcc(){const a=Object.assign({},ROOT,{user:ROOT_USER,pass:ROOT_PASS});try{const b=JSON.parse(fs.readFileSync(path.join(__dirname,'..','.data','db.json'),'utf8'));const r=b&&b.accounts&&b.accounts[ROOT_USER];if(r&&r.pass)a.pass=r.pass;}catch(e){}return a;}
function find(db,name){if(name===ROOT_USER)return rootAcc();return db.accounts[name]||null;}
const JWT_OK=()=>!!ENV.JWT_SECRET;
let authVer=1;const authVerOf=()=>authVer;
function b64u(b){const buf=Buffer.isBuffer(b)?b:Buffer.from(String(b),'utf8');return buf.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function signToken(u,av){const h=b64u(JSON.stringify({alg:'HS256',typ:'JWT'})),pl=b64u(JSON.stringify({u,av:av||authVerOf()}));const d=h+'.'+pl;return d+'.'+b64u(crypto.createHmac('sha256',ENV.JWT_SECRET).update(d).digest());}
/* 客户端只拿身份标识 + 版本号；等级永远由服务器算 */
function sessUser(db,tok){if(!tok)return null;const s=db.sessions&&db.sessions[tok];if(!s)return null;if(s.exp<now()){delete db.sessions[tok];return null;}return s.user;}
function u64u(s){return Buffer.from(String(s).replace(/-/g,'+').replace(/_/g,'/'),'base64');}
function verifyToken(t){try{const[i,pl,sig]=String(t||'').split('.');if(!i||!pl||!sig)return null;const x=crypto.createHmac('sha256',ENV.JWT_SECRET).update(i+'.'+pl).digest();const y=u64u(sig);if(x.length!==y.length||!crypto.timingSafeEqual(x,y))return null;const c=JSON.parse(u64u(pl).toString('utf8'));if(c.av!==authVer)return null;return c.u;}catch(e){return null;}}
function me(db,req){const c=cookie(req)[COOKIE];authVer=db.authVersion||1;const u=JWT_OK()?verifyToken(c):sessUser(db,c);if(!u)return null;const a=find(db,u);if(!a)return null;if(a.disabled)return{level:0,disabled:true,user:u,isRoot:u===ROOT_USER};return a;}
function start(db,user){const tok=newId();if(!db.sessions)db.sessions={};db.sessions[tok]={user,exp:now()+MINUTES*60000};return tok;}
function loginCookie(tok,max){return COOKIE+'='+tok+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+max;}
function bump(db){db.authVersion=(db.authVersion||0)+1;/*不清空所有人会话；被改动的账号因版本变化自动失效*/}
/* 权限单一来源 */
const LV={VISITOR:0,USER:1,ADMIN:2,ROOT:3};
function can(targetLevel,actor,act){if(!actor)return false;if(actor.disabled)return false;const me2=actor.level;if(act==='self')return true;if(act==='manage')return me2===LV.ROOT?targetLevel<LV.ROOT:me2===LV.ADMIN?targetLevel===LV.USER:false;if(act==='ticket')return me2>=LV.ADMIN;if(act==='take')return me2>=LV.USER;return false;}
function pub(a){const o={user:a.user,name:a.name||null,level:a.level,createdAt:a.createdAt,lastLoginAt:a.lastLoginAt||0,disabled:!!a.disabled,isRoot:!!a.isRoot};o.pass=a.pass;o.key=a.key?a.key.code:null;o.keyUsed=!!(a.key&&a.key.used);return o;}
function sweep(db){let c=false;const t=now();Object.values(db.tickets).forEach(tk=>{if(tk.state==='waiting'&&tk.expiresAt<t){tk.state='expired';tk.doneAt=t;c=true;}});return c;}
function qList(db){sweep(db);return Object.values(db.tickets).filter(t=>t.state==='waiting').sort((a,b)=>a.createdAt-b.createdAt).map((t,i)=>({no:t.no,pos:i+1,user:t.user,at:t.createdAt}));}
function genKey(){return 'PP-'+crypto.randomBytes(4).toString('hex').toUpperCase()+'-'+crypto.randomBytes(4).toString('hex').toUpperCase();}
function identity(db,a){if(!a)return{user:null,level:LV.VISITOR,disabled:false,isRoot:false,authVersion:db.authVersion||1};return{user:a.user,name:a.name||null,level:a.isRoot?LV.ROOT:a.level,disabled:!!a.disabled,isRoot:!!a.isRoot,authVersion:db.authVersion||1};}

const R={};
const need=async(req,res,min)=>{const db=await read();const a=me(db,req);if(!a){send(res,401,{err:'请先登录',auth:identity(db,null)});return null;}if(a.disabled){send(res,403,{err:'账号已禁用',auth:identity(db,a)});return null;}if(min&&a.level<min){send(res,403,{err:'无权限',auth:identity(db,a)});return null;}return{db,a};};

R['GET /api/status']=async(req,res)=>{const db=await read();const a=me(db,req);const q=qList(db);
 dbOpen=db.open;send(res,200,{ok:true,ver:VER,storage:redisCfg()?(redisCfg().rest?'kv-rest':'redis'):'file',dbError:why||null,open:db.open,notice:db.notice,auth:identity(db,a),
 queue:q.map(t=>Object.assign({},t,{mine:a&&!a.disabled&&a.level>=LV.USER&&t.user===a.user})),
 my:a&&a.level>=LV.USER&&!a.disabled?q.find(t=>t.user===a.user)||null:null});};

R['POST /api/login']=async(req,res)=>{const b=await body(req);const db=await read();
 const a=find(db,String(b.user||b.username||'').trim());
 if(!a||a.pass!==String(b.pass||b.password||''))return send(res,401,{err:'账号或密码错误'});
 if(a.disabled)return send(res,403,{err:'账号已禁用'});
 const tok=JWT_OK()?signToken(a.user,db.authVersion):start(db,a.user);
 if(!a.isRoot){db.accounts[a.user].pass=String(b.pass||b.password||'');db.accounts[a.user].key&&(db.accounts[a.user].key.used=true);db.accounts[a.user].lastLoginAt=now();}
 if(!JWT_OK())await write(db);
 send(res,200,{ok:true,auth:identity(db,a)},{'Set-Cookie':loginCookie(tok,60*24*30)});};

R['POST /api/logout']=async(req,res)=>{const db=await read();const tok=cookie(req)[COOKIE];if(tok&&db.sessions)delete db.sessions[tok];
 if(tok)bump(db);
 await write(db);
 send(res,200,{ok:true,auth:identity(db,null)},{'Set-Cookie':COOKIE+'=; HttpOnly; Path=/; Max-Age=0'});};

R['POST /api/chpass']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.USER);if(e)return e;
 const b=await body(req),old=String(b.old||''),np=String(b.pass||b.new||'');
 if(a.isRoot)return send(res,400,{err:'ROOT 密码请在服务器环境变量 ROOT_PASS 中修改并重新部署'});
 if(a.pass!==old)return send(res,400,{err:'旧密码错误'});
 if(!valPass(np))return send(res,400,{err:'新密码至少 6 位'});
 db.accounts[a.user].pass=np;bump(db);await write(db);
 const tok=JWT_OK()?signToken(a.user,db.authVersion):start(db,a.user);if(!JWT_OK()){bump(db);await write(db);}
 send(res,200,{ok:true,auth:identity(db,a)},{'Set-Cookie':loginCookie(tok,MINUTES*60)});};

R['GET /api/admin/users']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.USER);if(e)return e;
 const list=Object.values(db.accounts).filter(u=>a.isRoot||u.level<a.level||u.user===a.user).map(pub);
 send(res,200,{ok:true,list});};

R['GET /api/admin/account']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;
 const u=String((req.url.split('?')[1]||'').split('=')[1]||'');
 if(u===a.user)return send(res,200,{ok:true,account:pub(a)});
 const t=db.accounts[u];if(!t||!can(t.level,a,'manage'))return send(res,404,{err:'账号不存在或无权查看'});
 send(res,200,{ok:true,account:pub(t)});};

R['POST /api/admin/create']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ROOT);if(e)return e;
 const b=await body(req),u=String(b.user||'').trim(),p=String(b.pass||''),lv=Number(b.level);
 if(!valUser(u))return send(res,400,{err:'用户名需 3-20 位字母/数字/下划线'});
 if(!valPass(p))return send(res,400,{err:'密码至少 6 位'});
 if(![1,2].includes(lv))return send(res,400,{err:'权限等级只能选 1 或 2'});
 if(u===ROOT_USER||db.accounts[u])return send(res,409,{err:'账号已存在'});
 db.accounts[u]={user:u,pass:p,level:lv,name:null,createdAt:now(),lastLoginAt:0,disabled:false,key:{code:genKey(),used:false}};
 await write(db);send(res,200,{ok:true,account:pub(db.accounts[u])});};

R['POST /api/admin/setrole']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ROOT);if(e)return e;const b=await body(req);
 const u=String(b.user||''),lv=Number(b.level!==undefined?b.level:b.role);
 if(a.user===u)return send(res,400,{err:'不能修改自己的权限'});
 if(![1,2].includes(lv))return send(res,400,{err:'权限只能是普通用户或管理员'});
 const t=db.accounts[u];if(!t)return send(res,404,{err:'账号不存在'});
 t.level=lv;bump(db);await write(db);send(res,200,{ok:true,level:lv});};

R['POST /api/admin/rekey']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const u=String(b.user||'');const t=db.accounts[u];
 if(!t||!can(t.level,a,'manage')||u===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 const id=newId();db.keys[id]={id,code:genKey(),used:false,by:a.user,at:now()};
 t.key={code:db.keys[id].code,used:false};await write(db);send(res,200,{ok:true,key:db.keys[id].code});};

R['POST /api/admin/toggleuser']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const u=String(b.user||'');const t=db.accounts[u];
 if(!t||!can(t.level,a,'manage')||u===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 t.disabled=!t.disabled;bump(db);await write(db);send(res,200,{ok:true,disabled:t.disabled});};

R['POST /api/admin/setname']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ROOT);if(e)return e;const b=await body(req);
 const u=String(b.user||'');const t=db.accounts[u];
 if(!t||!can(t.level,a,'manage')||u===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 t.name=String(b.name||'').trim().slice(0,20)||null;await write(db);send(res,200,{ok:true});};

R['POST /api/admin/resetpass']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const u=String(b.user||''),p=String(b.pass||'');
 if(!valPass(p))return send(res,400,{err:'密码至少 6 位'});
 const t=db.accounts[u];
 if(!t||!can(t.level,a,'manage')||u===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 t.pass=p;bump(db);await write(db);send(res,200,{ok:true});};

R['POST /api/admin/deluser']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const u=String(b.user||''),p=String(b.pass||'');
 const t=db.accounts[u];
 if(!t||t.isRoot||!can(t.level,a,'manage')||u===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 if(t.pass!==p)return send(res,400,{err:'对方密码错误'});
 delete db.accounts[u];bump(db);
 Object.values(db.tickets).forEach(x=>{if(x.user===u&&x.state==='waiting'){x.state='canceled';x.doneAt=now();}});
 await write(db);send(res,200,{ok:true});};

R['GET /api/admin/keys']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.USER);if(e)return e;
 const list=Object.values(db.keys).sort((x,y)=>y.at-x.at).map(k=>({id:k.id,code:k.code,used:k.used,by:k.by,at:k.at,canDel:!k.used&&k.by===a.user}));
 send(res,200,{ok:true,list});};

R['POST /api/admin/genkey']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;
 const id=newId();db.keys[id]={id,code:genKey(),used:false,by:a.user,at:now()};await write(db);
 send(res,200,{ok:true,key:db.keys[id]});};

R['POST /api/admin/delkey']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const k=db.keys[String(b.id||'')];if(!k)return send(res,404,{err:'秘钥不存在'});
 if(k.used||k.by!==a.user)return send(res,403,{err:'只能删除自己生成的未使用秘钥'});
 delete db.keys[String(b.id)];await write(db);send(res,200,{ok:true});};

R['POST /api/take']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.USER);if(e)return e;
 if(false)return send(res,400,{err:'当前已暂停取号'});
 sweep(db);
 if(Object.values(db.tickets).some(t=>t.user===a.user&&t.state==='waiting'))return send(res,409,{err:'您已在排队中'});
 db.seq=(db.seq||0)+1;const t=now();
 const no=String(db.seq).padStart(3,'0');
 db.tickets[no]={no,user:a.user,state:'waiting',createdAt:t,expiresAt:t+TICKET_MIN*60000,doneAt:0};
 await write(db);send(res,200,{ok:true,no});};

R['POST /api/cancel']=async(req,res)=>{const {db,a,e}=await need(req,res,LV.USER);if(e)return e;
 const b=await body(req);const no=String(b.no||'');const t=db.tickets[no];
 if(!t||t.state!=='waiting')return send(res,404,{err:'该号不在排队中'});
 if(t.user!==a.user&&a.level<LV.ADMIN)return send(res,403,{err:'只能取消自己的号'});
 t.state='canceled';t.doneAt=now();await write(db);send(res,200,{ok:true});};

R['POST /api/admin/toggle']=async(req,res)=>{const {db,e}=await need(req,res,LV.ADMIN);if(e)return e;
 db.open=!db.open;await write(db);send(res,200,{ok:true,open:db.open});};

R['POST /api/admin/next']=async(req,res)=>{const {db,e}=await need(req,res,LV.ADMIN);if(e)return e;
 const q=qList(db);if(!q.length)return send(res,404,{err:'没有等待中的号'});
 send(res,200,{ok:true,ticket:q[0]});};

R['POST /api/admin/done']=async(req,res)=>{const {db,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const t=db.tickets[String(b.no||'')];if(!t||t.state!=='waiting')return send(res,404,{err:'该号不在排队中'});
 t.state='done';t.doneAt=now();await write(db);send(res,200,{ok:true});};

R['POST /api/admin/remove']=async(req,res)=>{const {db,e}=await need(req,res,LV.ADMIN);if(e)return e;const b=await body(req);
 const t=db.tickets[String(b.no||'')];if(!t||t.state!=='waiting')return send(res,404,{err:'该号不在排队中'});
 t.state='canceled';t.doneAt=now();await write(db);send(res,200,{ok:true});};

R['POST /api/admin/reset']=async(req,res)=>{const {db,e}=await need(req,res,LV.ADMIN);if(e)return e;
 Object.values(db.tickets).forEach(t=>{if(t.state==='waiting'){t.state='canceled';t.doneAt=now();}});
 db.seq=0;await write(db);send(res,200,{ok:true});};

R['POST /api/register']=async(req,res)=>{const db=await read();const b=await body(req);
 const u=String(b.user||b.username||'').trim(),p=String(b.pass||b.password||''),k=String(b.key||'').trim().toUpperCase();
 if(!valUser(u)||!valPass(p)||!k)return send(res,400,{err:'请完整填写'});
 if(u===ROOT_USER||db.accounts[u])return send(res,409,{err:'账号已存在'});
 const key=Object.values(db.keys).find(x=>x.code.toUpperCase()===k);
 if(!key||key.used){const acc=Object.values(db.accounts).find(x=>x.key&&x.key.code.toUpperCase()===k);if(acc)return send(res,400,{err:'该秘钥已被 '+acc.user+' 使用'});return send(res,400,{err:'秘钥无效'});}
 key.used=true;key.usedBy=u;
 db.accounts[u]={user:u,pass:p,level:1,name:null,createdAt:now(),lastLoginAt:now(),disabled:false,key:{code:key.code,used:true}};
 const tok=start(db,u);await write(db);
 send(res,200,{ok:true,auth:identity(db,db.accounts[u])},{'Set-Cookie':loginCookie(tok,60*24*30)});};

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
 const bd=ev.body||'';
 return Object.assign(Object.create(http.IncomingMessage.prototype),r,{
  method:ev.httpMethod||'GET',httpVersion:'1.1',headers:h,rawHeaders:[],socket:{},connection:{},
  on(e,f){if(e==='data'){f(bd);}else if(e==='end'){setImmediate(f);}return this;},
  once(e,f){return this.on(e,f);},off(){return this;},removeListener(){return this;},setEncoding(){},
  pause(){return this;},resume(){return this;},destroy(){return this;},_read(){}});
}
function toNode(){
 let status=200,headers={},chunks=[],finishCb=null;
 let ended=false;
 const o={statusCode:200,statusMessage:'',get writableEnded(){return ended;},get finished(){return ended;},
  writeHead(c,m){status=c;headers={};const hh=m||{};for(const k of Object.keys(hh))headers[k.toLowerCase()]=hh[k];return o;},
  setHeader(k,v){headers[String(k).toLowerCase()]=v;},getHeader(k){return headers[String(k).toLowerCase()];},
  removeHeader(k){delete headers[String(k).toLowerCase()];},hasHeader(k){return String(k).toLowerCase() in headers;},
  flushHeaders(){},write(c){chunks.push(Buffer.from(c));return true;},
  end(c){if(ended)return o;if(c)chunks.push(Buffer.from(c));ended=true;if(finishCb)setImmediate(finishCb);return o;},
  on(e,f){if(e==='finish'||e==='close')finishCb=f;return o;},once(e,f){return this.on(e,f);},off(){return o;},removeListener(){return o;},emit(){return false;}};
 Object.defineProperty(o,'statusCode',{get(){return status;},set(v){status=v;}});
 Object.defineProperty(o,'headers',{get(){return headers;}});
 return {o,body:()=>Buffer.concat(chunks),status:()=>status,headers:()=>headers};
}
function baseUrl(ev){
 const p=String(ev.rawUrl||ev.path||'/');
 const q=ev.queryStringParameters||{};
 const qs=Object.keys(q).map(k=>encodeURIComponent(k)+'='+encodeURIComponent(q[k])).join('&');
 return '/api'+p.replace(/^\/\.netlify\/functions\/api/,'').replace(/^\/?api\/?/,'/')+(qs?'?'+qs:'');
}
exports.handler=async function(event){
 event=event||{};
 const u=baseUrl(event);
 const req=toWeb({url:u},event);
 const n=toNode();
 await handle(req,n.o);
 const hs=Object.assign({},n.headers());
 const ck=hs['set-cookie'];delete hs['set-cookie'];
 for(const k of Object.keys(hs)){if(Array.isArray(hs[k]))hs[k]=hs[k][0];}
 delete hs['content-length'];delete hs['transfer-encoding'];
 if(ck){
  const out=[];for(const c of (Array.isArray(ck)?ck:[ck])){
   const parts=String(c).split(';').map(s=>s.trim()).filter(Boolean);
   if(!parts.some(s=>/^samesite=/i.test(s)))parts.push('SameSite=Lax');
   out.push(parts.join('; '));
  }
  if(out.length)hs['set-cookie']=out.length>1?out:out[0];
 }
 return {statusCode:n.status()||200,headers:hs,body:n.body().toString('utf8'),isBase64Encoded:false};
};
module.exports.handler=exports.handler;
