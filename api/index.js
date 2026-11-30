'use strict';
const http=require('http'),crypto=require('crypto'),path=require('path'),fs=require('fs');
const ENV=process.env;
const ROOT_USER=ENV.ROOT_USER||'root',ROOT_PASS=ENV.ROOT_PASS||'12345678';
const MINUTES=30,TICKET_MIN=120,COOKIE='mkq_sess';
const DB_FILE=ENV.DB_FILE||path.join(__dirname,'..','.data','db.json');
let kv=null;
function K(){if(kv)return kv;const u=ENV.KV_REST_API_URL||'',t=ENV.KV_REST_API_TOKEN||'';if(!u||!t)return null;return kv={u:u.replace(/\/$/,''),t};}
async function kvGet(k){const c=K();if(!c)return null;const r=await fetch(c.u+'/get/'+encodeURIComponent(k),{headers:{Authorization:'Bearer '+c.t}});const j=await r.json();return j.result==null?null:j.result;}
async function kvSet(k,v){const c=K();if(!c)return;await fetch(c.u+'/set/'+encodeURIComponent(k),{method:'POST',headers:{Authorization:'Bearer '+c.t,'Content-Type':'application/json'},body:JSON.stringify({value:v})});}
const DEF={accounts:{},tickets:{},seq:0,keys:{},open:true,notice:''};
let mem=null;
function load(){if(mem)return mem;try{mem=Object.assign({},DEF,JSON.parse(fs.readFileSync(DB_FILE,'utf8')));}catch(e){mem=JSON.parse(JSON.stringify(DEF));}if(!mem.keys)mem.keys={};return mem;}
function save(){try{fs.mkdirSync(path.dirname(DB_FILE),{recursive: true});fs.writeFileSync(DB_FILE,JSON.stringify(mem,null,2));}catch(e){}}
async function read(){if(K()){const s=await kvGet('db');if(s){try{return Object.assign({},DEF,JSON.parse(s));}catch(e){}}return JSON.parse(JSON.stringify(DEF));}return load();}
async function write(d){if(K()){await kvSet('db',JSON.stringify(d));return;}mem=d;save();}
const now=()=>Date.now(),newId=()=>crypto.randomBytes(9).toString('hex');
function cookie(r){const o={};String(r.headers.cookie||'').split(';').forEach(p=>{const i=p.indexOf('=');if(i>0)o[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1).trim());});return o;}
function send(res,c,d,h){const b=JSON.stringify(d);res.writeHead(c,Object.assign({'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(b),'Cache-Control':'no-store'},h||{}));res.end(b);}
function body(req){return new Promise(ok=>{let b='';req.on('data',c=>{b+=c;if(b.length>1e6)req.destroy();});req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch(e){ok({})}});});}
const esc=s=>String(s==null?'':s);
function pub(a,self){const o={user:a.user,name:a.name||null,level:a.level,createdAt:a.createdAt,lastLoginAt:a.lastLoginAt||0,disabled:!!a.disabled};if(self)o.pass=a.pass;o.key=a.key?a.key.code:null;o.keyUsed=!!(a.key&&a.key.used);o.keyUsed=!!(a.key&&a.key.used);return o;}
function valUser(u){return/^[A-Za-z0-9_]{3,20}$/.test(u);}
function valPass(p){return typeof p==='string'&&p.length>=6&&p.length<=64;}
const ROOT={user:ROOT_USER,pass:ROOT_PASS,level:3,createdAt:0,lastLoginAt:0,disabled:false,key:null};
function find(db,name){if(name===ROOT_USER)return ROOT;return db.accounts[name]||null;}
const sess=new Map();
function getS(req){const s=sess.get(cookie(req)[COOKIE]);if(!s)return null;if(s.exp<now()){sess.delete(s.id);return null;}s.exp=now()+MINUTES*60000;return s;}
function login(name){const id=newId();sess.set(id,{id,user:name,exp:now()+MINUTES*60000});return COOKIE+'='+id+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(MINUTES*60);}
function me(db,req){const s=getS(req);if(!s)return null;const a=s.user===ROOT_USER?ROOT:find(db,s.user);if(!a)return null;if(a.disabled)return{level:0,disabled:true,user:s.user};return a;}
function sweep(db){let c=false;const t=now();Object.values(db.tickets).forEach(tk=>{if(tk.state==='waiting'&&tk.expiresAt<t){tk.state='expired';tk.doneAt=t;c=true;}});return c;}
function qList(db){sweep(db);return Object.values(db.tickets).filter(t=>t.state==='waiting').sort((a,b)=>a.createdAt-b.createdAt).map((t,i)=>({no:t.no,pos:i+1,user:t.user,at:t.createdAt}));}
function genKey(){return 'PP-'+crypto.randomBytes(4).toString('hex').toUpperCase()+'-'+crypto.randomBytes(4).toString('hex').toUpperCase();}

const R={};
R['GET /api/status']=async(req,res,ctx)=>{const db=await read();const a=me(db,req);const q=qList(db);
 send(res,200,{ok:true,open:db.open,notice:db.notice,me:a?{user:a.user,level:a.level,disabled:!!a.disabled}:null,
 queue:q.map(t=>Object.assign({},t,{mine:a&&!a.disabled&&a.level>=1&&t.user===a.user})),
 my:a&&a.level>=1&&!a.disabled?q.find(t=>t.user===a.user)||null:null});};

R['POST /api/login']=async(req,res)=>{const b=await body(req);const db=await read();
 const a=find(db,String(b.user||'').trim());
 if(!a||a.pass!==String(b.pass||''))return send(res,401,{err:'账号或密码错误'});
 if(a.disabled)return send(res,403,{err:'账号已禁用'});
 if(a.key&&a.user!==ROOT_USER){a.key.used=true;a.lastLoginAt=now();await write(db);}
 send(res,200,{ok:true,level:a.level},{ 'Set-Cookie':login(a.user) });};

R['POST /api/logout']=async(req,res)=>{const s=getS(req);if(s)sess.delete(s.id);
 send(res,200,{ok:true},{'Set-Cookie':COOKIE+'=; HttpOnly; Path=/; Max-Age=0'});};

R['POST /api/chpass']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<1)return send(res,401,{err:'请先登录'});
 const b=await body(req),old=String(b.old||''),re=String(b.re||''),np=String(b.pass||'');
 if(a.pass!==old)return send(res,400,{err:'旧密码错误'});
 if(old!==re)return send(res,400,{err:'重复旧密码不一致'});
 if(!valPass(np))return send(res,400,{err:'新密码至少 6 位'});
 if(np===old)return send(res,400,{err:'新密码不能与旧密码相同'});
 if(a.user===ROOT_USER){res.setHeader&&0;return send(res,200,{ok:true,msg:'ROOT 密码请在服务器环境变量 ROOT_PASS 中修改并重新部署'});}
 db.accounts[a.user].pass=np;await write(db);send(res,200,{ok:true});};

/* 管理：列出比自己等级低的人；me 表示查看自己 */
R['GET /api/admin/users']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<1)return send(res,403,{err:'无权限'});
 const list=Object.values(db.accounts).filter(u=>u.level<a.level||u.user===a.user).map(u=>pub(u,u.user===a.user));
 
 send(res,200,{ok:true,list});};

R['GET /api/admin/account']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const u=String((req.url.split('?')[1]||'').split('=')[1]||'');
 if(u===a.user)return send(res,200,{ok:true,account:pub(a,true)});
 const t=db.accounts[u];if(!t||t.level>=a.level)return send(res,404,{err:'账号不存在或无权查看'});
 send(res,200,{ok:true,account:pub(t,true)});};

R['POST /api/admin/create']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<3)return send(res,403,{err:'仅 ROOT 可创建账号'});
 const b=await body(req),u=String(b.user||'').trim(),p=String(b.pass||''),lv=Number(b.level);
 if(!valUser(u))return send(res,400,{err:'用户名需 3-20 位字母/数字/下划线'});
 if(!valPass(p))return send(res,400,{err:'密码至少 6 位'});
 if(![1,2].includes(lv))return send(res,400,{err:'权限等级只能选 1 或 2'});
 if(u===ROOT_USER||db.accounts[u])return send(res,409,{err:'账号已存在'});
 db.accounts[u]={user:u,pass:p,level:lv,createdAt:now(),lastLoginAt:0,disabled:false,key:{code:genKey(),used:false}};
 await write(db);send(res,200,{ok:true,account:pub(db.accounts[u],true)});};

R['POST /api/admin/setrole']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<3)return send(res,403,{err:'仅 ROOT 可修改权限'});
 const u=String(b.user||''),lv=Number(b.level);
 if(a.user===u)return send(res,400,{err:'不能修改自己的权限'});
 if(![1,2].includes(lv))return send(res,400,{err:'权限只能是普通用户或管理员'});
 const t=db.accounts[u];if(!t)return send(res,404,{err:'账号不存在'});
 t.level=lv;await write(db);send(res,200,{ok:true,level:lv});};

R['POST /api/admin/rekey']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const u=String(b.user||'');const t=u===ROOT_USER?null:db.accounts[u];
 if(!t||t.level>=a.level||t.user===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 const id=newId();db.keys[id]={id,code:genKey(),used:false,by:a.user,at:now()};
 t.key={code:db.keys[id].code,used:false};await write(db);send(res,200,{ok:true,key:db.keys[id].code});};

R['POST /api/admin/toggleuser']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const u=String(b.user||'');const t=u===ROOT_USER?null:db.accounts[u];
 if(!t||t.level>=a.level||t.user===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 t.disabled=!t.disabled;await write(db);send(res,200,{ok:true,disabled:t.disabled});};

R['POST /api/admin/setname']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<3)return send(res,403,{err:'仅 ROOT 可改昵称'});
 const u=String(b.user||'');const t=db.accounts[u];
 if(!t||t.level>=a.level||t.user===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 t.name=String(b.name||'').trim().slice(0,20)||null;await write(db);send(res,200,{ok:true});};

R['POST /api/admin/resetpass']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const u=String(b.user||'');const p=String(b.pass||'');
 if(!valPass(p))return send(res,400,{err:'密码至少 6 位'});
 const t=u===ROOT_USER?null:db.accounts[u];
 if(!t||t.level>=a.level||t.user===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 t.pass=p;await write(db);send(res,200,{ok:true});};

R['POST /api/admin/deluser']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const u=String(b.user||''),p=String(b.pass||'');
 const t=u===ROOT_USER?null:db.accounts[u];
 if(!t||t.level>=a.level||t.user===a.user)return send(res,404,{err:'账号不存在或无权管理'});
 if(t.pass!==p)return send(res,400,{err:'对方密码错误'});
 delete db.accounts[u];
 Object.values(db.tickets).forEach(x=>{if(x.user===u&&x.state==='waiting'){x.state='canceled';x.doneAt=now();}});
 await write(db);send(res,200,{ok:true});};

R['GET /api/admin/keys']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<1)return send(res,403,{err:'无权限'});
 const list=Object.values(db.keys).sort((x,y)=>y.at-x.at).map(k=>({id:k.id,code:k.code,used:k.used,by:k.by,at:k.at,canDel:!k.used&&k.by===a.user}));
 send(res,200,{ok:true,list});};

R['POST /api/admin/genkey']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const id=newId();db.keys[id]={id,code:genKey(),used:false,by:a.user,at:now()};await write(db);
 send(res,200,{ok:true,key:db.keys[id]});};

R['POST /api/admin/delkey']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const k=db.keys[String(b.id||'')];if(!k)return send(res,404,{err:'秘钥不存在'});
 if(k.used||k.by!==a.user)return send(res,403,{err:'只能删除自己生成的未使用秘钥'});
 delete db.keys[String(b.id)];await write(db);send(res,200,{ok:true});};

R['POST /api/take']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<1)return send(res,401,{err:'请先登录'});
 if(!db.open)return send(res,400,{err:'当前已暂停取号'});
 sweep(db);
 if(Object.values(db.tickets).some(t=>t.user===a.user&&t.state==='waiting'))return send(res,409,{err:'您已在排队中'});
 db.seq=(db.seq||0)+1;const t=now();
 const no=String(db.seq).padStart(3,'0');
 db.tickets[no]={no,user:a.user,state:'waiting',createdAt:t,expiresAt:t+TICKET_MIN*60000,doneAt:0};
 await write(db);send(res,200,{ok:true,no});};

R['POST /api/cancel']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<1)return send(res,401,{err:'请先登录'});
 const b=await body(req);const no=String(b.no||'');const t=db.tickets[no];
 if(!t||t.state!=='waiting')return send(res,404,{err:'该号不在排队中'});
 if(t.user!==a.user&&a.level<2)return send(res,403,{err:'只能取消自己的号'});
 t.state='canceled';t.doneAt=now();await write(db);send(res,200,{ok:true});};

R['POST /api/admin/toggle']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 db.open=!db.open;await write(db);send(res,200,{ok:true,open:db.open});};

R['POST /api/admin/next']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const q=qList(db);if(!q.length)return send(res,404,{err:'没有等待中的号'});
 send(res,200,{ok:true,ticket:q[0]});};

R['POST /api/admin/done']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const t=db.tickets[String(b.no||'')];if(!t||t.state!=='waiting')return send(res,404,{err:'该号不在排队中'});
 t.state='done';t.doneAt=now();await write(db);send(res,200,{ok:true});};

R['POST /api/admin/remove']=async(req,res)=>{const db=await read();const a=me(db,req);const b=await body(req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 const t=db.tickets[String(b.no||'')];if(!t||t.state!=='waiting')return send(res,404,{err:'该号不在排队中'});
 t.state='canceled';t.doneAt=now();await write(db);send(res,200,{ok:true});};

R['POST /api/admin/reset']=async(req,res)=>{const db=await read();const a=me(db,req);
 if(!a||a.disabled||a.level<2)return send(res,403,{err:'无权限'});
 Object.values(db.tickets).forEach(t=>{if(t.state==='waiting'){t.state='canceled';t.doneAt=now();}});
 db.seq=0;await write(db);send(res,200,{ok:true});};

R['POST /api/register']=async(req,res)=>{const db=await read();const b=await body(req);
 const u=String(b.user||'').trim(),p=String(b.pass||''),k=String(b.key||'').trim().toUpperCase();
 if(!valUser(u)||!valPass(p)||!k)return send(res,400,{err:'请完整填写'});
 if(u===ROOT_USER||db.accounts[u])return send(res,409,{err:'账号已存在'});
 const key=Object.values(db.keys).find(x=>x.code.toUpperCase()===k);
 if(!key||key.used){const acc=Object.values(db.accounts).find(x=>x.key&&x.key.code.toUpperCase()===k);if(acc)return send(res,400,{err:'该秘钥已被 '+acc.user+' 使用'});return send(res,400,{err:'秘钥无效'});}
 key.used=true;key.usedBy=u;
 db.accounts[u]={user:u,pass:p,level:1,createdAt:now(),lastLoginAt:now(),disabled:false,key:{code:key.code,used:true}};
 await write(db);send(res,200,{ok:true},{ 'Set-Cookie':login(u) });};

function match(m,u){for(const k of Object.keys(R)){const[x,t]=k.split(' ');if(x!==m)continue;const ps=[];
 const re=new RegExp('^'+t.replace(/:([A-Za-z0-9_]+)/g,(_,n)=>{ps.push(n);return'([^/]+)'})+'$');const mt=u.split('?')[0].match(re);
 if(mt){const o={};ps.forEach((n,i)=>o[n]=decodeURIComponent(mt[i+1]));return{h:R[k],p:o};}}return null;}
async function handle(req,res){const r=match(req.method,req.url||'/');
 if(!r)return send(res,404,{err:'接口不存在'});
 try{await r.h(req,res,{params:r.p});}catch(e){send(res,500,{err:'服务器错误',msg:String(e&&e.message||e)});}}
module.exports=(req,res)=>handle(req,res);
if(require.main===module){http.createServer((req,res)=>{if((req.url||'').startsWith('/api/'))return handle(req,res);
 try{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fs.readFileSync(path.join(__dirname,'..','public','index.html')));}catch(e){res.writeHead(404);res.end('no index');}}).listen(3000,()=>console.log('http://localhost:3000'));}
