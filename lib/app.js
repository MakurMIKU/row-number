<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><script>window.__APP_VER="2.21.132";</script>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>取号排队</title>
<meta name="theme-color" content="#0a1113">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="取号">
<style>
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
:root{--cw:100vw;--cl:0px;--sideL:61.8%;--sideW:38.2%;--bg:#0a1113;--card:#101c1f;--card2:#16282b;--line:#213c3e;--txt:#eaf7f6;--sub:#89a8a8;--pri:#39C5BB;--pri2:#209C94;--priL:#7fe6dc;--ok:#25c281;--warn:#ffb43d;--bad:#ff5a6e;--gold:#ffd166;--ease:cubic-bezier(.4,0,.2,1)}
body{overflow-x:hidden;background:var(--bg);color:var(--txt);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;padding:env(safe-area-inset-top) 14px calc(env(safe-area-inset-bottom) + 16px);max-width:var(--fw,720px);margin:0 auto;min-height:100vh;transition:padding .3s var(--ease)}
body.withbar{padding-bottom:calc(env(safe-area-inset-bottom) + 78px)}
body.netoff{padding-top:calc(env(safe-area-inset-top) + 32px)}
body.home:after{content:'';position:fixed;inset:0;z-index:0;pointer-events:none;
 background:
 radial-gradient(460px 380px at 16% 80%,rgba(77,140,255,.13),transparent 70%),
 radial-gradient(540px 440px at 86% 20%,rgba(57,197,187,.14),transparent 68%),
 radial-gradient(320px 320px at 50% 56%,rgba(57,197,187,.07),transparent 72%),
 radial-gradient(1px 1px at 12% 22%,rgba(234,247,246,.55) 99%,transparent),
 radial-gradient(1px 1px at 27% 14%,rgba(127,230,220,.45) 99%,transparent),
 radial-gradient(1px 1px at 41% 31%,rgba(234,247,246,.4) 99%,transparent),
 radial-gradient(1px 1px at 63% 12%,rgba(127,230,220,.5) 99%,transparent),
 radial-gradient(1px 1px at 78% 36%,rgba(234,247,246,.35) 99%,transparent),
 radial-gradient(1px 1px at 89% 62%,rgba(127,230,220,.45) 99%,transparent),
 radial-gradient(1px 1px at 8% 66%,rgba(234,247,246,.4) 99%,transparent),
 radial-gradient(1px 1px at 33% 84%,rgba(127,230,220,.38) 99%,transparent),
 radial-gradient(1px 1px at 71% 88%,rgba(234,247,246,.42) 99%,transparent),
 radial-gradient(1px 1px at 54% 8%,rgba(234,247,246,.3) 99%,transparent),
 radial-gradient(1px 1px at 94% 16%,rgba(234,247,246,.35) 99%,transparent),
 radial-gradient(1px 1px at 18% 48%,rgba(127,230,220,.3) 99%,transparent);
 animation:ambDrift 12s ease-in-out infinite alternate}
@keyframes ambDrift{from{opacity:.6;transform:translate3d(-8px,0,0)}to{opacity:1;transform:translate3d(10px,-6px,0)}}
body:before{content:'';position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(680px 340px at 15% -8%,rgba(57,197,187,.16),transparent 60%),radial-gradient(520px 300px at 100% 8%,rgba(32,156,148,.12),transparent 60%)}
.hd{display:flex;align-items:center;justify-content:flex-start;gap:10px;padding:18px 2px 12px;position:relative;z-index:1}
.hd .pill{margin-left:auto}
.logo{font-size:19px;font-weight:800;letter-spacing:.5px}.logo i{font-style:normal;font-size:22px}
/* 顶部跑道形状态胶囊：边缘流光加载动画 */
@property --pillAng{syntax:'<angle>';initial-value:0deg;inherits:false}
.pill{display:inline-flex;align-items:center;gap:7px;padding:6px 13px;border-radius:999px;font-size:12.5px;font-weight:700;border:1px solid var(--line);background:var(--card);transition:.25s;position:relative;isolation:isolate}
.pill::before{content:'';position:absolute;inset:0;border-radius:inherit;padding:1.5px;
 background:conic-gradient(from var(--pillAng),transparent 0 58%,var(--pri) 76%,var(--priL) 86%,var(--pri) 96%,transparent 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
 mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;
 opacity:1;pointer-events:none;animation:pillEdge 1.25s linear infinite}
.pill b{animation:pillDot 1.25s ease-in-out infinite}
@keyframes pillEdge{to{--pillAng:360deg}}
@keyframes pillDot{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(.72)}}
.pill b{width:7px;height:7px;border-radius:50%;background:var(--sub);display:block}
.pill.on{border-color:rgba(37,194,129,.4);background:rgba(37,194,129,.1);color:#7cf3bf}.pill.on b{background:var(--ok)}
.pill.off{border-color:rgba(255,90,110,.4);background:rgba(255,90,110,.1);color:#ff98a6}.pill.off b{background:var(--bad)}
.card{position:relative;isolation:isolate;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;margin-bottom:14px;position:relative;z-index:1;animation:cardIn .28s var(--ease) both}
@keyframes cardIn{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
.card.hi{background:linear-gradient(165deg,#123033,#101b1e);border-color:#22504f}
.card.big{padding:14px}
h2{font-size:16px;margin-bottom:12px;display:flex;align-items:center;gap:8px}
h2 span.n{margin-left:auto;font-size:12px;font-weight:600;color:var(--sub)}
h3{font-size:14px;margin-bottom:10px;color:var(--txt);font-weight:700}
label{display:block;font-size:12.5px;color:var(--sub);margin:12px 0 6px;font-weight:600}
input,select{width:100%;padding:13px 14px;border-radius:12px;border:1px solid var(--line);background:#0c181a;color:var(--txt);font-size:16px;outline:none;font-family:inherit;transition:.2s}
input:focus{border-color:var(--pri);box-shadow:0 0 0 3px rgba(57,197,187,.14)}
.mono{font-family:ui-monospace,Menlo,monospace;letter-spacing:1px}
.btn{width:100%;padding:14px;border:0;border-radius:13px;background:var(--pri);color:#04201f;font-size:15.5px;font-weight:700;font-family:inherit;cursor:pointer;transition:transform .15s,filter .15s,background .25s,box-shadow .25s;margin-top:14px}
.btn:active{transform:scale(.975)}.btn:disabled{opacity:.45}
.btn.g{background:linear-gradient(135deg,var(--pri),var(--pri2));color:#fff}.btn.ok{background:var(--ok);color:#04231a}.btn.warn{background:var(--warn);color:#2a1c00}.btn.bad{background:var(--bad);color:#fff}
.btn.ghost{background:transparent;border:1px solid var(--line);color:var(--sub)}
.btn.ghost:hover{border-color:var(--pri);color:var(--pri)}
.btn.sm{padding:9px 12px;font-size:13px;margin-top:0;border-radius:10px;width:auto;white-space:nowrap}
.row{display:flex;gap:8px;flex-wrap:wrap}.row .btn{flex:1}
.msg{padding:11px 14px;border-radius:11px;font-size:13.5px;margin-bottom:12px;line-height:1.55}
.msg.e{background:rgba(255,90,110,.12);border:1px solid rgba(255,90,110,.32);color:#ff98a6}
.msg.s{background:rgba(37,194,129,.12);border:1px solid rgba(37,194,129,.32);color:#7cf3bf}
.msg.w{background:rgba(255,180,61,.12);border:1px solid rgba(255,180,61,.32);color:#ffd08a}
.muted{color:var(--sub);font-size:13px}
.mytk{text-align:center;padding:8px 0 4px}
.mytk .no{font-size:70px;font-weight:900;line-height:1;background:linear-gradient(140deg,#fff,var(--priL) 55%,var(--pri));-webkit-background-clip:text;background-clip:text;color:transparent}
.mytk .lb{font-size:12px;color:var(--sub);letter-spacing:3px;margin-top:6px;font-weight:700}
.qlist{display:flex;flex-direction:column;gap:8px}
/* 排队行固定三行：①位次+名字 ②按钮 ③时间；各占整行，互不挤压 */
.qi{display:flex;flex-direction:column;align-items:stretch;gap:8px;padding:12px 14px;border-radius:13px;background:var(--card2);border:1px solid transparent;transition:.2s}
.qi.me{border-color:rgba(57,197,187,.5);background:rgba(57,197,187,.1)}
.q1{display:flex;align-items:baseline;gap:10px;min-width:0}
.qi .n{font-size:13px;font-weight:800;color:var(--priL);flex:none;white-space:nowrap}
/* 统一文字显示规则：不省略号截断，仅在整行放不下时才折行（不逐字拆） */
.txt{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;overflow-wrap:break-word;word-break:break-word;min-width:0}
.qi .nm{font-weight:600;flex:1;min-width:0}
.q2{display:flex;gap:6px;flex-wrap:wrap}
.q3{font-size:11.5px;color:var(--sub)}
.qi .mini{flex:none}
.empty{text-align:center;padding:26px 10px;color:var(--sub);font-size:13.5px}
.utb{display:flex;flex-direction:column;gap:9px}
.ur{background:var(--card2);border-radius:13px;padding:12px 14px;border:1px solid var(--line)}
.ur.off{opacity:.45}
.u1{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.un{font-weight:700;font-size:15px;overflow-wrap:break-word}
.tag{font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:7px}
.t3{background:rgba(255,209,102,.16);color:var(--gold)}.t2{background:rgba(57,197,187,.16);color:var(--priL)}.t1{background:rgba(139,147,171,.14);color:var(--sub)}.t-dis{background:rgba(255,90,110,.14);color:#ff98a6}
.u2{font-size:12px;color:var(--sub);margin-top:5px;word-break:break-all;white-space:normal}
.uv{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12.5px}.uv code{flex:1;font-family:Menlo,monospace;color:var(--gold);word-break:break-all}
.acts{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}
.mini{padding:6px 11px;font-size:12px;border-radius:9px;border:1px solid var(--line);background:var(--card2);color:var(--sub);font-family:inherit;cursor:pointer;font-weight:600;transition:.2s}
.mini:hover{border-color:var(--pri);color:var(--priL)}
.mini:active{transform:scale(.95)}.mini.d{color:#ff98a6;border-color:rgba(255,90,110,.3)}.mini.p{color:#7cf3bf;border-color:rgba(37,194,129,.3)}
.kr{display:flex;align-items:center;gap:10px;background:var(--card2);border-radius:12px;padding:11px 13px;border:1px solid var(--line);margin-bottom:8px;transition:.2s}
.kr .id{font-family:Menlo,monospace;font-size:13px;flex:1;word-break:break-all;white-space:normal}
.kr .who{font-size:11px;color:var(--sub);margin-top:3px}
.st{font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:7px;white-space:nowrap}
.s-free{background:rgba(37,194,129,.15);color:#7cf3bf}.s-used{background:rgba(139,147,171,.15);color:var(--sub)}
/* 我的 · 顶上框 */
.idbox{padding:6px 2px 4px}
.idbox .nm{font-size:24px;font-weight:800;letter-spacing:.5px;word-break:break-all}
.idbox .rl{display:inline-block;margin-top:8px;font-size:12.5px;font-weight:700;color:var(--priL);background:rgba(57,197,187,.14);border:1px solid rgba(57,197,187,.32);padding:4px 12px;border-radius:999px}
/* 详情页字段行 */
.kv{display:flex;align-items:center;gap:10px;padding:11px 2px;border-bottom:1px solid var(--line);font-size:13.5px}
.kv:last-child{border-bottom:0}
.kv>span{width:82px;flex:none;color:var(--sub);font-size:12.5px}
.kv>code .inline-btn{font-family:inherit;vertical-align:middle;margin-left:2px}
.kv>code{flex:1;font-family:Menlo,monospace;color:var(--txt);word-break:break-all;font-size:13.5px}
.danger{color:#ff8a99;font-size:13px;line-height:1.6}
.btn.logout{background:rgba(255,90,110,.1);border:1px solid rgba(255,90,110,.28);color:#ff98a6;font-weight:600;transition:.25s}
.btn.logout.armed{background:#c02b40;border-color:#ff5a6e;color:#fff}
/* 二次点击：首次边缘高光常驻，直到点别处或第二次点它才渐隐（默认 150ms，可配置） */
.armed{outline:2px solid var(--priL);outline-offset:1px;position:relative;animation:armBreath 2.4s ease-in-out infinite;transition:box-shadow .25s,outline-color .25s,background .25s}
@keyframes armBreath{0%,100%{box-shadow:0 0 0 4px rgba(57,197,187,.16),0 0 18px rgba(57,197,187,.42)}50%{box-shadow:0 0 0 5px rgba(57,197,187,.24),0 0 28px rgba(57,197,187,.62)}}
.btn.logout.armed{outline-color:#ff5a6e;animation:armBreathRed 2.4s ease-in-out infinite}
@keyframes armBreathRed{0%,100%{box-shadow:0 0 0 4px rgba(255,90,110,.22),0 0 20px rgba(255,90,110,.5)}50%{box-shadow:0 0 0 5px rgba(255,90,110,.3),0 0 30px rgba(255,90,110,.72)}}
.armed::after{content:'';position:absolute;inset:-3px;border-radius:inherit;padding:1.5px;
 background:conic-gradient(from var(--pillAng),transparent 0 52%,var(--priL) 76%,#fff 88%,transparent 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
 mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;
 pointer-events:none;animation:armIn .18s ease both,pillEdge 1.4s linear infinite}
@keyframes armIn{from{opacity:0}to{opacity:.95}}
.btn.logout.armed::after{background:conic-gradient(from var(--pillAng),transparent 0 52%,#ff98a6 76%,#fff 88%,transparent 100%)}
.armed.fading::after{opacity:0;animation:none;transition:opacity var(--armFade,150ms) var(--ease)}
.armed.fading{animation:none;outline-color:transparent;box-shadow:0 0 0 4px rgba(57,197,187,0),0 0 18px rgba(57,197,187,0)!important;transition:outline-color var(--armFade,150ms) var(--ease),box-shadow var(--armFade,150ms) var(--ease)}
.btn.logout.armed.fading{box-shadow:0 0 0 4px rgba(255,90,110,0),0 0 20px rgba(255,90,110,0)!important;transition:outline-color var(--armFade,150ms) var(--ease),box-shadow var(--armFade,150ms) var(--ease)}
/* 数值框（点击后弹窗输入） */
.numbox{min-width:64px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--priL);font:700 12.5px inherit;cursor:pointer;transition:.22s}
.numbox:hover{border-color:var(--pri);background:rgba(57,197,187,.1)}
#armFadeIn{font-variant-numeric:tabular-nums}
/* 设置 / 帮助 */
.sbox{background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.setrow{display:flex;align-items:center;gap:10px;padding:8px 0;font-size:13px}
.setrow+.setrow{border-top:1px solid var(--line)}
.setrow>span{flex:1;color:var(--sub)}
.setrow>b{min-width:46px;text-align:right;color:var(--priL);font-size:12.5px}
input[type=range]{-webkit-appearance:none;appearance:none;width:130px;height:5px;padding:0;border:0;border-radius:99px;background:var(--line);outline:none}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:17px;height:17px;border-radius:50%;background:var(--pri);border:2px solid #0c181a;box-shadow:0 0 0 2px rgba(57,197,187,.35);cursor:pointer}
input[type=range]::-moz-range-thumb{width:17px;height:17px;border-radius:50%;background:var(--pri);border:2px solid #0c181a;cursor:pointer}
.sw{min-width:52px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--sub);font:700 12.5px inherit;cursor:pointer;transition:.22s}
.sw.on{background:rgba(57,197,187,.16);border-color:rgba(57,197,187,.5);color:var(--priL)}
.helpbox{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:12px;font-size:12.5px;color:var(--sub);line-height:1.8}
.mail{font-size:11px;color:var(--sub);text-align:right;padding:2px 4px 0}
/* 底部导航：左半圆 + 上下两条线 + 右半圆 */
.fbar{position:fixed;left:0;right:0;width:auto;max-width:var(--fw,720px);margin:0 auto;bottom:0;z-index:5;display:flex;background:rgba(10,20,22,.94);backdrop-filter:blur(14px);border-top:1px solid var(--line);padding:8px 6px calc(8px + env(safe-area-inset-bottom))}
.fbind{position:absolute;left:6px;top:8px;bottom:calc(8px + env(safe-area-inset-bottom));border-radius:999px;background:rgba(57,197,187,.13);border:1px solid rgba(57,197,187,.55);box-shadow:inset 0 0 14px rgba(57,197,187,.1);pointer-events:none;will-change:transform}
.fb{flex:1;border:0;background:transparent;color:var(--sub);font:600 11px inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer;padding:2px 0;position:relative;z-index:1;transition:color .25s}
.fb i{font-style:normal;font-size:19px;line-height:1;transition:transform .25s var(--ease)}
.fb.a{color:var(--priL)}.fb.a i{transform:translateY(-2px) scale(1.12)}
.fb:active i{transform:scale(.9)}
.mask{position:fixed;inset:0;z-index:50;background:rgba(3,10,11,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
 display:flex;align-items:center;justify-content:center;padding:18px;animation:maskIn .22s var(--ease) both}
.mask.closing{animation:maskOut .18s var(--ease) both}
@keyframes maskIn{from{opacity:0}to{opacity:1}}
@keyframes maskOut{from{opacity:1}to{opacity:0}}
@keyframes fade{from{opacity:0}to{opacity:1}}
.dlg{position:relative;background:linear-gradient(160deg,rgba(22,40,43,.98),var(--card) 44%);
 border:1px solid rgba(57,197,187,.28);border-radius:20px;padding:22px 20px 20px;width:100%;
 max-width:420px;max-height:86vh;overflow:auto;
 box-shadow:0 24px 70px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.06);
 animation:dlgIn .34s var(--ease) both;will-change:transform,opacity}
.dlg::before{content:'';position:absolute;top:0;left:22px;right:22px;height:2px;border-radius:0 0 2px 2px;
 background:linear-gradient(90deg,transparent,var(--pri),var(--priL),transparent);opacity:.85;pointer-events:none}
.mask.closing .dlg{animation:dlgOut .18s var(--ease) both}
@keyframes dlgIn{from{opacity:0;transform:translateY(18px) scale(.955)}to{opacity:1;transform:none}}
@keyframes dlgOut{from{opacity:1;transform:none}to{opacity:0;transform:translateY(8px) scale(.98)}}
.dlg h3{font-size:16.5px;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--line);
 display:flex;align-items:center;gap:8px}
.spin{display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,.25);border-top-color:#fff;border-radius:50%;animation:sp .7s linear infinite;vertical-align:-2px}
@keyframes sp{to{transform:rotate(360deg)}}
@keyframes mkflash{0%,100%{opacity:0}45%{opacity:.9}}

/* 线性图标系统：24x24、圆角端点、随文字色，标题处统一取主色 */
.ic{width:1.08em;height:1.08em;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;vertical-align:-.18em}
.card h2 .ic,.dlg h3 .ic{width:1.15em;height:1.15em;stroke:var(--priL);vertical-align:-.24em}
.logo .ic{width:1.15em;height:1.15em;stroke:var(--pri);vertical-align:-.18em}
.fb .ic{width:20px;height:20px;vertical-align:0;transition:transform .25s var(--ease)}
.fb.a .ic{transform:translateY(-2px) scale(1.12)}
.fb:active .ic{transform:scale(.9)}
#offlineBar .ic{width:1.15em;height:1.15em;vertical-align:-.22em}

/* ===== 主页门户层（风格沿用 A 板块） ===== */
.hometop{display:flex;align-items:center;gap:11px;padding:16px 2px 12px;position:relative;z-index:6}
.morb{width:46px;height:46px;flex:none;border-radius:50%;position:relative;display:grid;place-items:center;background:var(--card);border:1px solid var(--line)}
.morb::before{content:'';position:absolute;inset:0;border-radius:50%;padding:1.5px;
 background:conic-gradient(from var(--pillAng),transparent 0 55%,var(--pri) 72%,#4d8cff 84%,#fff 94%,transparent 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
 mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;
 animation:pillEdge 2s linear infinite}
.morb b{font-size:21px;font-weight:900;letter-spacing:-1px;
 background:linear-gradient(115deg,#39C5BB,#4d8cff,#fff,#39C5BB);background-size:300% 300%;
 -webkit-background-clip:text;background-clip:text;color:transparent;animation:mFlow 3s ease infinite}
@keyframes mFlow{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
.htxt{flex:1;min-width:0;font-size:14px;font-weight:700;white-space:normal;overflow-wrap:break-word;word-break:break-word;line-height:1.4}
.htxt span{color:var(--sub);font-weight:600;font-size:12.5px;margin-left:9px}
.gearb{width:42px;height:42px;flex:none;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--priL);display:grid;place-items:center;cursor:pointer;transition:.25s}
.gearb .ic{width:22px;height:22px}
.gTeeth{transform-box:fill-box;transform-origin:center}
.gHole{opacity:.85}
.gearb.spinning .gTeeth{animation:gearKick .26s var(--ease) both,gearSpin 1.1s linear .26s infinite}
@keyframes gearKick{from{transform:rotate(-32deg) scale(.9)}to{transform:rotate(0) scale(1)}}
@keyframes gearSpin{to{transform:rotate(360deg)}}
/* 右状态栏：右:左 = 0.382:0.618，按内容区宽度换算 */
#sideDim{position:fixed;top:0;bottom:0;left:0;right:0;width:auto;max-width:var(--fw,720px);margin:0 auto;z-index:19;background:rgba(4,9,10,.42);opacity:0;pointer-events:none;transition:opacity .38s var(--ease)}
#sideDim.on{opacity:1;pointer-events:auto}
#side{position:fixed;top:0;bottom:0;left:auto;right:0;width:38.2%;max-width:calc(var(--fw,720px) * .382);z-index:20;background:var(--card);
 border-left:1px solid var(--line);box-shadow:-14px 0 40px rgba(0,0,0,.45);
 /* 贴内容列右缘后，按自身宽度推出即可，不混用视口坐标 */
 transform:translateX(calc(100% + 24px));visibility:hidden;pointer-events:none;
 transition:transform .38s var(--ease),visibility .38s;
 padding:calc(env(safe-area-inset-top) + 20px) 12px calc(env(safe-area-inset-bottom) + 20px);
 display:flex;flex-direction:column;gap:10px}
#side.on{transform:none;visibility:visible;pointer-events:auto}
.srow{display:flex;flex-direction:column;gap:4px;padding:11px 2px;border-bottom:1px solid var(--line)}
.srow span{font-size:11px;color:var(--sub)}
.srow b{font-size:13px;word-break:break-all}
.srow b.lv{color:var(--priL);font-size:19px}
#side .sbtn{width:100%;margin-top:6px;padding:11px 4px;border:0;border-radius:12px;
 background:linear-gradient(135deg,var(--pri),var(--pri2));color:#fff;font:700 13px inherit;cursor:pointer}
/* 三球：无盒、无轮廓线，靠柔辉与内发光成形；中间最近最大最低、两侧远小略高 */
.balls{position:relative;height:330px;margin:26px 0 4px;border:0;background:transparent}
.balls::before{content:'';position:absolute;left:50%;top:56%;width:88%;height:54%;
 transform:translate(-50%,-50%);border:0;border-radius:50%;
 background:radial-gradient(ellipse at center,transparent 50%,rgba(57,197,187,.075) 68%,transparent 80%);
 filter:blur(10px);pointer-events:none;animation:orbPulse 3.5s ease-in-out infinite}
@keyframes orbPulse{0%,100%{opacity:.55;transform:translate(-50%,-50%) scale(1)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.04)}}
.balls::after{content:'';position:absolute;left:50%;bottom:4%;width:80%;height:76px;
 transform:translateX(-50%);border-radius:50%;
 background:radial-gradient(ellipse at center,rgba(57,197,187,.15),transparent 70%);
 filter:blur(16px);pointer-events:none;z-index:0}
.ball{position:absolute;left:50%;top:50%;width:150px;height:150px;margin:0;border-radius:50%;border:0;
 transform:translate(-50%,-50%);
 background:radial-gradient(circle at 34% 26%,#215352,#0d2023 72%);
 box-shadow:0 20px 46px rgba(0,0,0,.5),0 0 30px rgba(57,197,187,.13),
  inset 0 0 34px rgba(57,197,187,.16),inset 0 2px 20px rgba(127,230,220,.07);
 display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
 cursor:pointer;user-select:none;will-change:transform,opacity}
.ball.p0::after{content:'';position:absolute;inset:0;border-radius:50%;padding:1.5px;
 background:conic-gradient(from var(--pillAng),transparent 0 55%,var(--priL) 80%,#fff 90%,transparent 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
 mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;
 pointer-events:none;animation:pillEdge 2s linear infinite}
.ball .ic{width:34px;height:34px;stroke:var(--priL)}
.ball em{font-style:normal;font-size:14px;font-weight:700;letter-spacing:.5px}
.ball.p0{filter:none}
.ball.ps{filter:brightness(.8) saturate(1.05)}
.pt{position:absolute;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;
 background:#c9fff7;box-shadow:0 0 10px var(--priL),0 0 18px var(--pri);pointer-events:none;z-index:2;opacity:1;
 animation:ptFly .55s var(--ease) forwards}
@keyframes ptFly{to{opacity:0;transform:translate(var(--px,0),var(--py,0)) scale(.3)}}
/* 运动轨迹：只在旋转时出现，结束后 0.6s 渐隐，不是常驻框 */
.trail{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;overflow:visible;opacity:1}
.trail .tl{fill:none;stroke:var(--priL);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;
 opacity:.5;filter:drop-shadow(0 0 5px var(--pri))}
.trail.fade{opacity:0;transition:opacity .6s var(--ease)}
/* 底部轻量状态行：只读，不参与双击 */
.hfoot{display:flex;align-items:center;justify-content:center;gap:8px;position:relative;z-index:1;
 padding:8px 0 calc(env(safe-area-inset-bottom) + 18px);font-size:11.5px;color:var(--sub);letter-spacing:.5px}
.hfoot .fdot{width:6px;height:6px;border-radius:50%;background:var(--ok);box-shadow:0 0 8px var(--ok);transition:.25s}
.hfoot .fver{margin-left:12px;opacity:.72;font-variant-numeric:tabular-nums}
.hfoot.down .fdot{background:var(--bad);box-shadow:0 0 8px var(--bad)}
.homebtn{width:34px;height:34px;flex:none;border-radius:50%;border:1px solid var(--line);
 background:var(--card);color:var(--priL);display:grid;place-items:center;cursor:pointer}
.homebtn .ic{width:18px;height:18px}
/* ===== 公告板：两栏、面包屑、右下角操作 ===== */
.bcrumb{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:14px;font-weight:700}
.bcrumb button{border:0;background:transparent;color:var(--priL);font:700 14px inherit;padding:2px 1px;cursor:pointer}
.bcrumb span.sep{color:var(--sub);font-weight:400}
.bcrumb em{font-style:normal;color:var(--txt)}
.bgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bitem{position:relative;min-height:92px;padding:13px 12px 12px;border:1px solid var(--line);border-radius:14px;
 background:var(--card2);display:flex;flex-direction:column;gap:6px;cursor:pointer;transition:border-color .2s,transform .15s,background .2s}
.bitem:active{transform:scale(.97)}
.bitem:hover{border-color:var(--pri)}
.bitem .bic{width:26px;height:26px;stroke:var(--priL)}
.bitem.dir .bic{stroke:var(--gold)}
.bname{font-size:13.5px;font-weight:700;line-height:1.4;word-break:break-all;padding-right:22px}
.bmeta{font-size:10.5px;color:var(--sub);margin-top:auto}
.bdel{position:absolute;right:7px;bottom:7px;width:27px;height:27px;display:flex;align-items:center;justify-content:center;
 border:1px solid rgba(255,90,110,.3);border-radius:9px;background:rgba(255,90,110,.08);color:#ff98a6;cursor:pointer;padding:0}
.bdel .ic{width:14px;height:14px}
.badd{min-height:92px;border:1px dashed rgba(57,197,187,.5);border-radius:14px;background:rgba(57,197,187,.05);
 color:var(--priL);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:.2s}
.badd:active{transform:scale(.97)}.badd:hover{background:rgba(57,197,187,.12)}
.badd .ic{width:26px;height:26px}
.btext{white-space:pre-wrap;word-break:break-word;font-size:14px;line-height:1.75;color:var(--txt);margin:0;font-family:inherit}
.bempty{color:var(--sub);font-size:13px}
textarea.bedit{width:100%;min-height:230px;padding:13px 14px;border-radius:12px;border:1px solid var(--line);
 background:#0c181a;color:var(--txt);font-size:15px;line-height:1.7;outline:none;font-family:inherit;resize:vertical}
textarea.bedit:focus{border-color:var(--pri);box-shadow:0 0 0 3px rgba(57,197,187,.14)}
.bfab{position:fixed;right:18px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:6;display:flex;gap:9px}
.bfab button{width:46px;height:46px;border-radius:15px;border:1px solid var(--line);background:var(--card);
 color:var(--priL);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.45);padding:0}
.bfab button:active{transform:scale(.94)}.bfab button.done{border-color:var(--pri);background:var(--pri);color:#04201f}
.bfab .ic{width:21px;height:21px}

/* 头像：圆形小图 + 占位首字母，上传前统一压到 96px */
.avbox{display:flex;align-items:center;gap:14px;padding:6px 2px 4px}
.avimg{position:relative;flex:0 0 56px;width:56px;height:56px;border-radius:50%;overflow:hidden;background:rgba(57,197,187,.14);border:1px solid rgba(57,197,187,.32);cursor:pointer}
.avimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;z-index:1}
.avph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:var(--priL)}
.avinfo{min-width:0}
.avinfo .nm{font-size:24px;font-weight:800;letter-spacing:.5px;word-break:break-all}
.avinfo .rl{display:inline-block;margin-top:8px;font-size:12.5px;font-weight:700;color:var(--priL);background:rgba(57,197,187,.14);border:1px solid rgba(57,197,187,.32);padding:4px 12px;border-radius:999px}
.avops{display:flex;gap:8px;margin-top:10px}
/* ===== 头像管理：与公告同款两栏，左下删除 / 右下刷新 ===== */
.avq,.avu{display:inline-flex;width:26px;height:26px;border-radius:50%;overflow:hidden;vertical-align:middle;margin-right:7px;flex:0 0 26px;border:1px solid var(--line);background:rgba(255,255,255,.04)}
.avq img,.avu img,.avq canvas,.avu canvas{width:100%;height:100%;object-fit:cover;display:block}
.avq .avfail,.avu .avfail,.avq .avdiag,.avu .avdiag{display:none}
.avcard{min-height:172px;padding-bottom:42px;cursor:default}
.avcard:hover{border-color:var(--line)}
.avthumb{width:100%;height:88px;border-radius:9px;overflow:hidden;background:rgba(57,197,187,.08);display:flex;align-items:center;justify-content:center;flex:none}
.avthumb img{width:100%;height:100%;object-fit:contain;display:block}
.avfail{display:none;position:absolute;color:var(--sub);font-size:11px;letter-spacing:1px}
.avthumb{position:relative}
.avthumb .avfail.on{display:block}
.avthumb canvas,.avimg canvas{width:100%;height:100%;object-fit:contain;display:block}
.avcard{min-height:196px}
.avdiag{font-size:10px;line-height:1.35;color:var(--sub);margin-top:3px;word-break:break-all;padding-right:2px}
.avdiag.bad{color:#ff8f8f}
.avdiag.ok{color:#57d6b4}
.avreup{display:inline-block;margin-top:4px;padding:3px 8px;font:600 10px inherit;letter-spacing:.5px;
 border:1px solid rgba(57,197,187,.5);border-radius:7px;background:rgba(57,197,187,.1);color:#8ff0e2}
.avcard.avbad{border-color:rgba(255,120,120,.4)}
.avpull{float:right;margin-top:2px;padding:5px 11px;font:600 11px inherit;letter-spacing:.6px;
 border:1px solid rgba(57,197,187,.5);border-radius:9px;background:rgba(57,197,187,.1);color:#8ff0e2;cursor:pointer}
.avpull:active{transform:scale(.95)}
.avpull[disabled]{opacity:.45;cursor:default}
.avbig{width:100%;max-height:62vh;display:flex;align-items:center;justify-content:center;
 border-radius:12px;background:rgba(57,197,187,.07);overflow:hidden;padding:8px}
.avbig img{max-width:100%;max-height:58vh;object-fit:contain;border-radius:8px;display:block}
.avthumb canvas{width:100%;height:100%;object-fit:contain}
.avimg canvas{position:absolute;inset:0;border-radius:50%;z-index:1}
.avcard .bname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;word-break:normal;font-size:13px;padding-right:0}
.avcard .bdel{left:7px;right:auto;width:auto;height:27px;padding:0 10px;font:600 11px inherit;letter-spacing:.5px}
.avrefr{position:absolute;right:7px;bottom:7px;height:27px;padding:0 10px;display:flex;align-items:center;justify-content:center;
 border:1px solid rgba(57,197,187,.42);border-radius:9px;background:rgba(57,197,187,.1);color:var(--priL);
 font:600 11px inherit;letter-spacing:.5px;cursor:pointer;transition:.2s}
.avrefr:active{transform:scale(.95)}.avrefr:hover{background:rgba(57,197,187,.2)}
.bempty{color:var(--sub);font-size:13px}
textarea.bedit{width:100%;min-height:230px;padding:13px 14px;border-radius:12px;border:1px solid var(--line);
 background:#0c181a;color:var(--txt);font-size:15px;line-height:1.7;outline:none;font-family:inherit;resize:vertical}
textarea.bedit:focus{border-color:var(--pri);box-shadow:0 0 0 3px rgba(57,197,187,.14)}
.bfab{position:fixed;right:18px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:6;display:flex;gap:9px}
.bfab button{width:46px;height:46px;border-radius:15px;border:1px solid var(--line);background:var(--card);
 color:var(--priL);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.45);padding:0}
.bfab button:active{transform:scale(.94)}.bfab button.done{border-color:var(--pri);background:var(--pri);color:#04201f}
.bfab .ic{width:21px;height:21px}

/* 头像：圆形小图 + 占位首字母，上传前统一压到 96px */
.avbox{display:flex;align-items:center;gap:14px;padding:6px 2px 4px}
.avimg{position:relative;flex:0 0 56px;width:56px;height:56px;border-radius:50%;overflow:hidden;background:rgba(57,197,187,.14);border:1px solid rgba(57,197,187,.32);cursor:pointer}
.avimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;z-index:1}
.avph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:var(--priL)}
.avinfo{min-width:0}
.avinfo .nm{font-size:24px;font-weight:800;letter-spacing:.5px;word-break:break-all}
.avinfo .rl{display:inline-block;margin-top:8px;font-size:12.5px;font-weight:700;color:var(--priL);background:rgba(57,197,187,.14);border:1px solid rgba(57,197,187,.32);padding:4px 12px;border-radius:999px}
.avops{display:flex;gap:8px;margin-top:10px}


/* zoom 缩放下的层隔离：absolute 装饰不得跨分区外溢 */
#app{overflow-x:clip}
.card{position:relative;isolation:isolate}
.morb,.hdMBall{contain:paint}
/* ===== 2.21.59 UI：球形流光 M / 加载骨架 / 公告色板 ===== */
@property --hdAng{syntax:'<angle>';initial-value:0deg;inherits:false}
.hdMBall{width:30px;height:30px;flex:none;display:inline-flex;align-items:center;justify-content:center;
 border-radius:50%;position:relative;isolation:isolate;margin-right:7px;vertical-align:middle;
 border:1px solid rgba(57,197,187,.5);background:radial-gradient(circle at 30% 25%,rgba(127,230,220,.20),rgba(57,197,187,.05) 62%,transparent);
 box-shadow:0 0 10px rgba(57,197,187,.22)}
.hdMBall::before{content:'';position:absolute;inset:-1px;border-radius:50%;padding:1.4px;
 background:conic-gradient(from var(--hdAng),transparent 0 55%,var(--pri) 74%,var(--priL) 88%,var(--pri) 97%,transparent 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
 mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;
 animation:hdGlow 2.8s linear infinite;pointer-events:none}
@keyframes hdGlow{to{--hdAng:360deg}}
.hdMF{font-size:16px;line-height:1;margin:0;vertical-align:middle;font-weight:800;
 background:linear-gradient(110deg,#39C5BB,#7fe6dc,#eafffd,#39C5BB);background-size:280% 100%;
 -webkit-background-clip:text;background-clip:text;color:transparent;animation:mFlow 3s ease infinite}
.logo{display:flex;align-items:center}
.zload{animation:none}
.zloadbox{display:flex;flex-direction:column;gap:7px;align-items:center;justify-content:center;
 min-height:76px;color:var(--sub);font-size:12px;letter-spacing:1px;width:100%;
 animation:zloadIn .26s var(--ease) both}
@keyframes zloadIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
.zloadbox b{color:var(--txt);font-size:14px;font-weight:700;letter-spacing:.5px}
.zloadbox span{animation:zloadText 1.4s var(--ease) infinite}
@keyframes zloadText{0%,100%{opacity:.4}50%{opacity:1}}
.zload::after{top:auto;bottom:14px;height:3px;margin-top:0}
.brule{width:27px;height:27px;flex:none;margin-left:auto;padding:0;border-radius:50%;
 border:1px solid rgba(57,197,187,.5);background:rgba(57,197,187,.1);color:var(--priL);
 font:700 14px inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.brule:active{transform:scale(.94)}
.clrbox{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:10px 0;max-height:42vh;overflow:auto}
.clritem{display:flex;align-items:center;gap:6px;padding:5px 7px;border:1px solid var(--line);border-radius:8px;font-size:11px;min-width:0}
.clritem i{width:12px;height:12px;border-radius:50%;flex:none}
.clritem span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pg{color:var(--ok);font-style:normal;font-weight:700}
.pr{color:var(--bad);font-style:normal;font-weight:700}
.bgrid{min-width:0;overflow:hidden}
.bitem{min-width:0;overflow:hidden}
.bname{min-width:0;overflow-wrap:anywhere}
.btext{overflow-wrap:anywhere}
#side{min-width:0;overflow-x:hidden}
</style></head><body>
<div id="offlineBar" style="display:none;position:fixed;top:0;left:0;right:0;width:auto;max-width:var(--fw,720px);margin:0 auto;z-index:98;background:#c0392b;color:#fff;font-size:12px;text-align:center;padding:6px 10px"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 17.5a4 4 0 0 1 .3-8A6 6 0 0 1 18 10a3.5 3.5 0 0 1 .4 7.5H6.5Z"/><path d="M3.5 3.5 20.5 20.5"/></svg> 网络已断开 · 当前为本地界面，操作暂不可用</div>
<div class="hd" id="ahd" style="display:none"><button class="homebtn" id="homeBtn"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11 12 3.5 20.5 11"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-6h4v6"/></svg></button><div class="logo"><span class="hdMBall" aria-hidden="true"><span class="hdMF">M</span></span><i><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6Z"/><path d="M12 5v2M12 10v1M12 13v1M12 18v2"/></svg></i> 取号排队</div><span class="pill off" id="pill"><b></b><span>连接中…</span></span></div>
<div class="hometop" id="hometop">
 <div class="morb"><b>M</b></div>
 <div class="htxt" id="hUser"></div>
 <button class="gearb" id="gearBtn" aria-label="设置"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><g class="gTeeth"><path d="M10.54 5.67 L10.79 3.38 L13.21 3.38 L13.46 5.67 L14.95 6.21 L16.61 4.62 L18.47 6.18 L17.19 8.09 L17.98 9.46 L20.27 9.31 L20.69 11.70 L18.49 12.34 L18.22 13.90 L20.07 15.26 L18.86 17.36 L16.75 16.43 L15.54 17.45 L16.08 19.68 L13.81 20.51 L12.79 18.45 L11.21 18.45 L10.19 20.51 L7.92 19.68 L8.46 17.45 L7.25 16.43 L5.14 17.36 L3.93 15.26 L5.78 13.90 L5.51 12.34 L3.31 11.70 L3.73 9.31 L6.02 9.46 L6.81 8.09 L5.53 6.18 L7.39 4.62 L9.05 6.21 Z"/></g><circle class="gHole" cx="12" cy="12" r="2.6"/></svg></button>
</div>
<div id="app" style="position:relative;z-index:1"></div>
<div id="sideDim"></div>
<div id="side">
 <div class="srow"><span>用户名</span><b id="sUser"></b></div>
 <div class="srow"><span>权限等级</span><b class="lv" id="sLv"></b></div>
 <button class="sbtn" id="sideLoginBtn">登录 / 注册</button>
</div>
<div id="modal"></div>
<script>
/* ===== 统一线性图标（替换全部 emoji） ===== */
const ICON={
 ticket:'<path d="M3 9V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6Z"/><path d="M12 5v2M12 10v1M12 13v1M12 18v2"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0"/><path d="M16.5 5.2a3 3 0 0 1 0 5.6"/><path d="M17.5 14.2A5.5 5.5 0 0 1 21.5 19.5"/>',
 sliders:'<path d="M4 7h9M18 7h2M4 12h3M12 12h8M4 17h8M17 17h3"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="14.5" cy="17" r="2"/>',
 key:'<circle cx="8" cy="15" r="4"/><path d="M11 12 20 3"/><path d="M16.5 6.5 19 9"/><path d="M14 9l2.5 2.5"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h2M3.5 12h2M3.5 18h2"/>',
 check:'<path d="M4 12.5 9.5 18 20 6.5"/>',
 ban:'<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6 18.4 18.4"/>',
 megaphone:'<path d="M3 11v2a2 2 0 0 0 2 2h2l7 4V5L7 9H5a2 2 0 0 0-2 2Z"/><path d="M17 9a4 4 0 0 1 0 6"/><path d="M7 15.5V19h3"/>',
 sparkle:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.6 1.6 1.6.6-1.6.6L19 20.4l-.6-1.6-1.6-.6 1.6-.6L19 16Z"/>',
 offline:'<path d="M6.5 17.5a4 4 0 0 1 .3-8A6 6 0 0 1 18 10a3.5 3.5 0 0 1 .4 7.5H6.5Z"/><path d="M3.5 3.5 20.5 20.5"/>',
 pause:'<path d="M9 5v14M15 5v14"/>',
 play:'<path d="M8 5.5 19 12 8 18.5V5.5Z"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
 idcard:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M5.5 16a3.5 3.5 0 0 1 7 0"/><path d="M15 10h4M15 14h4"/>',
 userplus:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0"/><path d="M18 8v6M15 11h6"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><path d="M12 15v2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 swap:'<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
 refresh:'<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
 pencil:'<path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="M14 6l4 4"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 warn:'<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4M12 17h.01"/>',
 gear:'<g class="gTeeth"><path d="M10.54 5.67 L10.79 3.38 L13.21 3.38 L13.46 5.67 L14.95 6.21 L16.61 4.62 L18.47 6.18 L17.19 8.09 L17.98 9.46 L20.27 9.31 L20.69 11.70 L18.49 12.34 L18.22 13.90 L20.07 15.26 L18.86 17.36 L16.75 16.43 L15.54 17.45 L16.08 19.68 L13.81 20.51 L12.79 18.45 L11.21 18.45 L10.19 20.51 L7.92 19.68 L8.46 17.45 L7.25 16.43 L5.14 17.36 L3.93 15.26 L5.78 13.90 L5.51 12.34 L3.31 11.70 L3.73 9.31 L6.02 9.46 L6.81 8.09 L5.53 6.18 L7.39 4.62 L9.05 6.21 Z"/></g><circle class="gHole" cx="12" cy="12" r="2.6"/>',
 home:'<path d="M3.5 11 12 3.5 20.5 11"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-6h4v6"/>',
 download:'<path d="M12 3v12M7.5 10.5 12 15l4.5-4.5"/><path d="M4 18v2.5h16V18"/>',
 folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M3 11h18"/>',
 note:'<path d="M5 3h10l4 4v14H5V3Z"/><path d="M15 3v4h4"/><path d="M8 11h8M8 15h8M8 19h5"/>',
 undo:'<path d="M3 10h10a5 5 0 0 1 0 10h-3"/><path d="M7 6 3 10l4 4"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',
};
function ic(n,cls){return `<svg class="ic${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]||''}</svg>`;}

const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* ===== 公告显示规则：{颜色}字{N}，{N} 是截断符，无 N 绘制到末尾 =====
   只认 caps.json 预设的 30 色；先转义再解析，管理员可编辑文本也开不了注入口。 */
function noticeColors(){
 try{const c=caps().features.notice;return (c&&c.colors)||[];}catch(e){return [];}
}
function colorMap(){
 const m={};noticeColors().forEach(x=>{
  const h=String(x.hex||'');if(!/^#[0-9a-fA-F]{6}$/.test(h))return;
  m[String(x.name||'').toLowerCase()]=h;m[h.toUpperCase()]=h;m[String(x.rgb||'').toUpperCase()]=h;
 });return m;
}
function colorize(t){
 const s=esc(t==null?'':String(t)),m=colorMap();
 let out='',pos=0,re=/\{([^{}]*)\}/g,x;
 while((x=re.exec(s))){
  const k=String(x[1]).trim();
  const h=m[k.toUpperCase()]||m[k.toLowerCase()];
  if(!h)continue;                       /* 表外标记原样保留 */
  const st=x.index+x[0].length,cut=s.indexOf('{N}',st),end=cut<0?s.length:cut;
  out+=s.slice(pos,x.index)+'<span style="color:'+h+'">'+s.slice(st,end)+'</span>';
  pos=cut<0?end:cut+3;re.lastIndex=pos;
 }
 return out+s.slice(pos);
}
function ruleDlg(){
 const cs=noticeColors();
 modal(`<h3>公告显示规则</h3>
  <div class="danger">{颜色}字{N} · {N} 是截断符，没有 {N} 就绘制到末尾</div>
  <div class="subbox">颜色支持中文名 / #RRGGBB / R..G..B.. 三种写法，仅识别表内 30 色；其余按字面显示。</div>
  <div class="clrbox">${cs.map(c=>`<div class="clritem"><i style="background:${c.hex}"></i><span>${esc(c.name)} ${esc(c.hex)}</span></div>`).join('')}</div>
  <div class="subbox">示例：{青/#39C5BB/R57G197B187}带颜色字体{N}不受影响</div>
  <button class="btn ghost" id="clrNo">关闭</button>`);
 const b=$('#clrNo');if(b)b.onclick=closeModal;
}
function ruleBtn(){return bCan()?'<button class="brule" id="bdRule" data-now aria-label="显示规则" title="显示规则">ⓘ</button>':'';}
function loadingBox(name){return '<div class="zloadbox"><b>'+esc(name)+'</b><span>加载中…</span></div>';}

const LV={0:'访客',1:'普通用户',2:'管理员',3:'ROOT'};
let ME=null,ST={open:true,notice:'',queue:[],my:null},tab='take',auth='login',sub='',poller=null;
let page='home';   /* home=主页 / app=A板块 / auth=主页登录注册 */
/* 版本清单唯一真源：网页端显示、下载按钮、APP 探针都读这一份 */
const UPDATE_SOURCES=[
 '/api/update',
 'https://raw.githubusercontent.com/MakurMIKU/row-number/main/update.txt',
 'https://cdn.jsdelivr.net/gh/MakurMIKU/row-number@main/update.txt',
 'https://fastly.jsdelivr.net/gh/MakurMIKU/row-number@main/update.txt',
 'https://gcore.jsdelivr.net/gh/MakurMIKU/row-number@main/update.txt',
 'https://testingcf.jsdelivr.net/gh/MakurMIKU/row-number@main/update.txt',
 'https://ghproxy.net/https://raw.githubusercontent.com/MakurMIKU/row-number/main/update.txt',
 'https://github.moeyy.xyz/https://raw.githubusercontent.com/MakurMIKU/row-number/main/update.txt'
];
let WEB_VER='',APK_URL='',UP_READY=false;   /* 清单没到之前：无版本号、无链接、不跳转 */
function fetchOne(u){
 return new Promise((res,rej)=>{
  const to=setTimeout(()=>rej(new Error('timeout')),4000);
  fetch(u+'?t='+Date.now(),{cache:'no-store'})
   .then(r=>{if(!r.ok)throw new Error('bad');return r.text();})
   .then(t=>{clearTimeout(to);(t&&/version\s*=/i.test(t))?res(t):rej(new Error('empty'));})
   .catch(e=>{clearTimeout(to);rej(e);});
 });
}
function manVerOf(t){
 const m=String(t||'').match(/^\s*version\s*=\s*(\d+(?:\.\d+)*)/im);
 return m?m[1]:'0';
}
function manCmp(a,b){
 const x=manVerOf(a).split('.').map(n=>parseInt(n,10)||0),y=manVerOf(b).split('.').map(n=>parseInt(n,10)||0);
 for(let i=0;i<3;i++){const p=x[i]||0,q=y[i]||0;if(p!==q)return p<q?-1:1;}return 0;
}
/* 同源 /api/update 读 raw 真源，一到即定案；它挂了才在其它源里按 version 取最新。
   CDN 缓存的旧快照（version=2.21.15）不再有机会抢答。 */
function fetchManifest(){
 return new Promise(resolve=>{
  let best=null,left=UPDATE_SOURCES.length,done=false;
  const finish=()=>{if(!done){done=true;resolve(best);}};
  UPDATE_SOURCES.forEach((u,i)=>{
   fetchOne(u).then(t=>{
    if(i===0){if(!done){done=true;resolve(t);}return;}
    if(!done&&(!best||manCmp(t,best)>0))best=t;
   }).catch(()=>{}).then(()=>{if(--left===0)finish();});
  });
  setTimeout(finish,4000);
 });
}
async function loadUpdateTxt(){
 try{const t=await fetchManifest();if(!t)return false;const o={};
  t.split(/[;\r\n]/).forEach(ln=>{const m=ln.match(/^\s*(version|url)\s*=\s*(.+?)\s*$/i);if(m)o[m[1].toLowerCase()]=m[2];});
  /* 陈旧快照防线：同源挂了、只剩 CDN 旧缓存时，宁可显示「—」也不显示 2.21.15。
     清单必须带 apkSha256/apkSize 且与已显示的 WEB_VER 不倒退。 */
  const stale=(v)=>{
   if(!/^\d+(\.\d+){1,2}$/.test(String(v||'')))return true;
   return WEB_VER?manCmp(v,WEB_VER)<0:false;
  };
  if(o.version&&stale(o.version))return false;
  if(o.version)WEB_VER=o.version;
  if(o.url){APK_URL=o.url;UP_READY=true;}
  const e=document.getElementById('fver');if(e)e.textContent=WEB_VER||'—';
  return UP_READY;
 }catch(e){return false;}
}

const API='/api';
async function call(p,b){let r;
 try{r=await fetch(API+p,{method:b?'POST':'GET',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});}
 catch(e){throw new Error('网络已断开');}
 const ct=r.headers.get('content-type')||'';if(!ct.includes('json'))throw new Error('后端未连接（HTTP '+r.status+'）');
 const j=await r.json().catch(()=>({err:'返回格式错误'}));if(j&&j.ok){if(b)viewTouchAll();return j;}if(!r.ok){const er=new Error((j&&j.err)||'请求失败（HTTP '+r.status+'）');er.status=r.status;throw er;}if(j&&j.err)throw new Error(j.err);return j;}
let toastBox=null;
/* 顶部提示统一进一个纵向容器：连续来几条按序往下排，不再叠在同一坐标 */
function toast(m,t,ms){
 let box=toastBox;
 if(!box||!box.isConnected){
  box=document.createElement('div');box.id='toastBox';
  box.style.cssText='position:fixed;left:14px;right:14px;top:calc(env(safe-area-inset-top) + 12px);z-index:99;display:flex;flex-direction:column;gap:8px;pointer-events:none';
  document.body.appendChild(box);toastBox=box;
 }
 const d=document.createElement('div');d.className='msg '+(t||'s');
 d.style.cssText='margin:0;box-shadow:0 8px 30px rgba(0,0,0,.5);animation:dlgIn .22s ease both';
 d.textContent=m;box.appendChild(d);
 while(box.children.length>3)box.firstChild.remove();
 setTimeout(()=>{d.style.transition='opacity .25s';d.style.opacity='0';setTimeout(()=>d.remove(),260);},ms||2500);
}
function fmt(ts){if(!ts)return'';const d=new Date(ts),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;}
function copy(t){navigator.clipboard?.writeText(t).then(()=>toast('已复制')).catch(()=>toast('复制失败，请长按选中','w'));}
let modalCloseT=0;
function closeModal(){clearTimeout(modalCloseT);const box=$('#modal'),m=$('#mask');
 if(!m){box.innerHTML='';return;}
 if(m.classList.contains('closing'))return;
 m.classList.add('closing');
 modalCloseT=setTimeout(()=>{if(box.querySelector('#mask')===m)box.innerHTML='';},190);}
function modal(html){clearTimeout(modalCloseT);$('#modal').innerHTML=`<div class="mask" id="mask"><div class="dlg">${html}</div></div>`;
 $('#mask').onclick=e=>{if(e.target.id==='mask')closeModal();};}
function confirmBox(title,text,fn,danger){
 modal(`<h3>${esc(title)}</h3><div class="muted" style="margin:8px 0 4px">${text}</div>
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ${danger?'bad':''}" id="cYes">确认</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await fn();closeModal();}catch(e){toast(e.message,'e');b.disabled=false;b.textContent='确认';}};}
let pillKey='';
function applyPill(cls,txt){const p=$('#pill');if(!p)return;const s=p.querySelector('span');if(!s)return;
 const k=cls+'|'+txt;if(pillKey===k)return;pillKey=k;p.className=cls;s.textContent=txt;}
function setPill(){if(ST.__net===false){applyPill('pill off','网络已断开');return;}
 if(ST.__net===0){applyPill('pill off','连接中…');return;}
 applyPill('pill '+(ST.open?'on':'off'),ST.open?'正在取号':'暂停取号');}
/* 断网优先，其次未登录；所有写操作统一过这道闸 */
function guard(fn,min){
 if(ST.__net===false){toast('网络已断开','e');return;}
 if(!ME||ME.level<(min||1)){toast('请进入我的-登录/注册','w');return;}
 return fn();
}

/* ===== 本地提醒偏好：音量 0-100 / 震动 / 页面闪烁 / 高光渐隐 0-1000ms =====
   vol 默认 60：分贝线性下滑杆中段即适中音量，不再一上来就满幅吵。 */
let vol=60,vibOn=true,flashOn=true,armFade=150,showPass=false;
try{const v=localStorage.getItem('mkq_vol');if(v!==null)vol=Math.max(0,Math.min(100,Number(v)));
 vibOn=localStorage.getItem('mkq_vib')!=='0';flashOn=localStorage.getItem('mkq_flash')!=='0';
 const f=localStorage.getItem('mkq_armfade');if(f!==null&&/^\d+$/.test(f))armFade=Math.min(1000,Number(f));}catch(e){}
function savePref(){touchState();try{localStorage.setItem('mkq_vol',String(vol));localStorage.setItem('mkq_vib',vibOn?'1':'0');localStorage.setItem('mkq_flash',flashOn?'1':'0');localStorage.setItem('mkq_armfade',String(armFade));}catch(e){}}

/* ===== 字体大小：按比例缩放，填宽度（280-560 px，默认 360） ===== */
const FONT_DEF=360,FONT_MIN=280,FONT_MAX=560;
let fontW=FONT_DEF;
try{const f=localStorage.getItem('mkq_fontw');if(f&&/^\d+$/.test(f))fontW=Math.max(FONT_MIN,Math.min(FONT_MAX,Number(f)));}catch(e){}
function saveFontW(){touchState();try{localStorage.setItem('mkq_fontw',String(fontW));}catch(e){}}
function fontScale(){return fontW/FONT_DEF;}
function applyFontScale(){
 const s=fontScale();
 try{document.documentElement.style.zoom=String(s);}catch(e){}
 const rt=document.documentElement.style;
 rt.setProperty('--fscale',String(s));
 rt.setProperty('--fw',(720/s).toFixed(1)+'px');   /* 缩放后不撑出屏幕 */
 try{document.cookie='mkq_fscale='+s.toFixed(3)+';path=/;max-age=31536000';}catch(e){}
}
applyFontScale();
function fontWDlg(){
 modal(`<h3>字体大小（填宽度 px）</h3>
  <div class="danger">按比例缩放 · 范围 ${FONT_MIN}-${FONT_MAX} px · 默认 ${FONT_DEF} px · 特殊元素按比例缩放</div>
  <input id="fontWIn" type="text" inputmode="numeric" autocomplete="off" value="${fontW}">
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">确认</button></div>`);
 const inp=$('#fontWIn');
 inp.oninput=()=>{const c=inp.value.replace(/\D/g,'');if(c!==inp.value)inp.value=c;};
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=()=>{
  const n=Number(inp.value.replace(/\D/g,'')||FONT_DEF);
  if(n<FONT_MIN||n>FONT_MAX){toast('需在 '+FONT_MIN+'-'+FONT_MAX+' px 之间','e');return;}
  fontW=n;saveFontW();applyFontScale();alignFixed();closeModal();render();toast('字体已按比例缩放至 '+fontW+'px');
 };
}
/* ===== 状态码云同步：按账号、按时间先后决定覆盖 =====
   本地 ts = 最后一次改动设置的时刻，随状态码走；服务端按账号存 {code,ts}。
   进入时拉一次服务端码：新的覆盖本地；随后每次进入都上传本地码，服务端原子裁决。 */
function stateTs(){try{const v=Number(localStorage.getItem('mkq_state_ts'));return isFinite(v)&&v>0?v:0;}catch(e){return 0;}}
function touchState(){try{const t=Math.max(Date.now(),stateTs()+1);localStorage.setItem('mkq_state_ts',String(t));}catch(e){}}
function setStateTs(t){try{localStorage.setItem('mkq_state_ts',String(Math.max(0,Number(t)||0)));}catch(e){}}
function stateSyncOn(){const f=caps().features&&caps().features.stateSync;return !f||f.enabled!==false;}
/* ===== 状态码云同步：按 namespace 分别裁决（2.21.132）=====
   不让一份旧 ts 整份盖掉别的模块设置；ts 相同不动；断网静默。 */
async function syncStateCloud(){
 if(!stateSyncOn())return;
 try{
  const r=await call('/state');                  /* 拉服务端各 namespace */
  const ns=(r&&r.ns)||{};
  const pick=r&&r.byNs?(ns.ui||ns.legacy||null):null;
  const sc=pick?String(pick.code||''):String((r&&r.code)||'');
  const sts=Number(pick?pick.ts:(r&&r.ts))||0;
  if(sc&&sts>stateTs()){
   const o=stateParse(sc);
   if(o){stateApply(o);setStateTs(sts);render();}
  }
  const up=await call('/state',{ns:'ui',code:stateCode(),ts:stateTs()});
  if(up&&up.winner==='server'&&up.code&&Number(up.ts)>stateTs()){
   const o=stateParse(up.code);
   if(o){stateApply(o);setStateTs(Number(up.ts));render();}
  }
 }catch(e){}
}
/* ===== 当前状态码：包含本端所有「有选项」的改动值 =====
   两端自适应：网页端没有悬浮球选项，码里就不含 FLT；同一份码可跨端互导。 */
function stateObj(){
 const o={vol:vol,vib:vibOn?1:0,flash:flashOn?1:0,arm:armFade,font:fontW,ts:stateTs()};
 if(typeof FLT!=='undefined'){
  o.flt={};for(const k of Object.keys(FLT_DEF))o.flt[k]=FLT[k];
 }
 return o;
}
function stateCheck(t){let h=0;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))>>>0;return h.toString(36);}
function stateCode(){
 const j=JSON.stringify(stateObj());
 let b='';try{b=btoa(unescape(encodeURIComponent(j)));}catch(e){b=btoa(j);}
 return 'MKQ1.'+b+'.'+stateCheck(b);
}
function stateParse(c){
 const m=/^MKQ1\.([A-Za-z0-9+/=]+)\.([a-z0-9]+)$/.exec(String(c||'').trim());
 if(!m||stateCheck(m[1])!==m[2])return null;
 try{return JSON.parse(decodeURIComponent(escape(atob(m[1]))));}catch(e){try{return JSON.parse(atob(m[1]));}catch(e2){return null;}}
}
function stateApply(o){
 if(!o||typeof o!=='object')return false;
 const num=(v,d,lo,hi)=>{const n=Number(v);return isFinite(n)?Math.max(lo,Math.min(hi,n)):d;};
 vol=num(o.vol,60,0,100);vibOn=o.vib!==0;flashOn=o.flash!==0;
 armFade=Math.round(num(o.arm,150,0,1000));fontW=Math.round(num(o.font,FONT_DEF,FONT_MIN,FONT_MAX));
 savePref();saveFontW();applyFontScale();alignFixed();applyArmFade();
 if(typeof FLT!=='undefined'&&o.flt&&typeof o.flt==='object'){
  const F=Object.assign({},FLT_DEF);
  const dd={alpha:[0,100],r:[10,500],idle:[0,10000],fade:[0,1000]};
  for(const k of Object.keys(FLT_DEF)){
   if(!(k in o.flt))continue;
   const v=o.flt[k];
   if(dd[k])F[k]=Math.round(num(v,FLT_DEF[k],dd[k][0],dd[k][1]));
   else if(k==='mode')F[k]=(v==='fixed'||v==='edge')?v:FLT_DEF[k];
   else if(k==='callPref')F[k]=(v===1||v===2)?v:FLT_DEF[k];
   else if(k==='x'||k==='y')F[k]=(v===null||v===undefined)?null:num(v,null,-100000,100000);
   else F[k]=!!v;
  }
  FLT=F;
  try{saveFLT();applyFloatVars();applyArmFade();pushFloatConfig();applyFloat();}catch(e){}
 }
 return true;
}
function stateCopyDlg(){
 modal(`<h3>当前状态码</h3>
  <div class="danger">包含本端所有可改动的设置值</div>
  <textarea id="stOut" rows="4" readonly style="width:100%;font-size:11px;word-break:break-all"></textarea>
  <div class="row"><button class="btn ok" id="stCopy">复制</button><button class="btn ghost" id="stNo">关闭</button></div>`);
 const t=$('#stOut');if(t)t.value=stateCode();
 $('#stNo').onclick=closeModal;
 $('#stCopy').onclick=()=>{copy(stateCode());};
}
function stateImportDlg(){
 modal(`<h3>导入状态码</h3>
  <div class="danger">整份覆盖本端所有可改动设置值</div>
  <textarea id="stIn" rows="4" placeholder="粘贴 MKQ1. 开头的状态码" style="width:100%;font-size:11px"></textarea>
  <div class="row"><button class="btn ok" id="stGo">导入</button><button class="btn ghost" id="stNo">取消</button></div>`);
 $('#stNo').onclick=closeModal;
 $('#stGo').onclick=()=>{
  const o=stateParse($('#stIn').value);
  if(!o){toast('状态码无效或已损坏','e');return;}
  stateApply(o);touchState();closeModal();render();toast('状态码已导入');
 };
}

function applyArmFade(){document.documentElement.style.setProperty('--armFade',armFade+'ms');}
applyArmFade();
/* 「稍后」只压当前这一次叫号：用 pending 的类型+时间戳做身份，新一轮叫号 at 变化即失效 */
let pendingShownKey=null,AC=null;
const pendingKey=p=>p?p.type+':'+p.at:'';
const pendingSuppressed=p=>p&&p.type==='called'&&pendingShownKey===pendingKey(p);
function audio(){
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;
  if(!AC)AC=new C();
  if(AC.state==='suspended')AC.resume().catch(()=>{});
  return AC;
 }catch(e){return null;}
}
['pointerdown','touchend','click','keydown'].forEach(ev=>
 document.addEventListener(ev,()=>{const c=audio();if(c&&c.state==='suspended')c.resume().catch(()=>{});},{passive:true,once:false}));
/* 0-100 按分贝线性映射（D=40dB）：每 1% 约 0.4dB，全程听感均匀。
   直接拿 vol/100 当幅度会让 1%~5% 跳变、5%~100% 几乎听不出差别。 */
function volGain(v){if(v<=0)return 0;if(v>=100)return .9;
 return .9*Math.pow(10,-40*(1-v/100)/20);}
function beep(c,t){
 const g0=volGain(vol);if(g0<=0)return;
 try{
  const g=c.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(g0,t+.015);
  g.gain.setValueAtTime(g0,t+.20);
  g.gain.exponentialRampToValueAtTime(.0001,t+.34);
  g.connect(c.destination);
  [[880,'triangle',.7],[1320,'sine',.35]].forEach(([f,ty,v])=>{
   const o=c.createOscillator(),gg=c.createGain();
   o.type=ty;o.frequency.setValueAtTime(f,t);gg.gain.value=v;
   o.connect(gg);gg.connect(g);o.start(t);o.stop(t+.35);
  });
 }catch(e){}
}
function playDing(){
 if(vol<=0)return;
 const c=audio();if(!c)return;
 const fire=()=>{for(let i=0;i<5;i++)beep(c,c.currentTime+.04+i*.42);};
 if(c.state==='running')fire();
 else c.resume().then(()=>setTimeout(fire,60)).catch(()=>{});
}
function capPlugin(n){try{return (window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins[n])||null;}catch(e){return null;}}
const capOn=()=>!!(window.Capacitor&&window.Capacitor.Plugins);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function vibrate5(){
 if(!vibOn)return false;
 const H=capPlugin('Haptics');
 if(H){try{for(let i=0;i<5;i++){await H.vibrate({duration:180});await sleep(240);}return true;}catch(e){}}
 try{if(typeof navigator.vibrate==='function')return !!navigator.vibrate([180,240,180,240,180,240,180,240,180]);}catch(e){}
 return false;
}
function flash5(){
 if(!flashOn)return;
 try{
  let d=document.getElementById('mkflash');
  if(!d){d=document.createElement('div');d.id='mkflash';
   d.style.cssText='position:fixed;inset:0;z-index:60;pointer-events:none;background:rgba(57,197,187,.30);opacity:0';
   document.body.appendChild(d);}
  d.style.animation='none';void d.offsetWidth;d.style.animation='mkflash .42s ease 5';
  setTimeout(()=>{try{d.style.animation='';}catch(e){}},2400);
 }catch(e){}
}
function statusNotice(){/* 静默：状态栏提示整条链已移除，任何残留调用都不发声不报错 */}
function notifyCall(no){playDing();vibrate5();flash5();}

/* ===== 信号弹窗 ===== */
let appAck=[];
function ackEvent(id){if(!id)return;appAck.push(id);call('/app/sync',{ack:[id]}).catch(()=>{});}
function ackFlush(){if(!appAck.length)return[];const a=appAck.splice(0);call('/app/sync',{ack:a}).catch(()=>appAck.push(...a));return a;}
function showPending(p,ackId){
 if(p.type==='called'){
  modal(`<h3>${ic('sparkle')} 已经轮到你喽</h3><div class="muted">叫号人：${esc(p.by||'管理员')} · ${fmt(p.at)}</div>
   <button class="btn g" id="fbYes">提示管理员</button><button class="btn ghost" id="fbLater">稍后</button>`);
  $('#fbLater').onclick=()=>{closeModal();pendingShownKey=pendingKey(p);};
  $('#fbYes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;
   try{await call('/feedback',{});closeModal();pendingShownKey=null;ST.pending=null;ackEvent(ackId);toast('已提示管理员');await refresh();}
   catch(x){toast(x.message,'e');b.disabled=false;}};
 }else{
  modal(`<h3>${ic(p.type==='done'?'check':'ban')} ${p.type==='done'?'你已经被消号':'你已经被移出队列'}</h3>
   <div class="muted">操作人：${esc(p.by||'?')} · ${fmt(p.at)}</div>
   <button class="btn" id="akOk">知道了</button>`);
  $('#akOk').onclick=async()=>{closeModal();ST.pending=null;try{await call('/ack',{});}catch(e){}ackEvent(ackId);};
 }
}
function showFeedback(f,ackId){
 modal(`<h3>${ic('megaphone')} 已经收到（账户 ${esc(f.user)}）的叫号反馈</h3>
  <div class="muted">是否消号？队首仍是该账户才会执行，避免误消新队首。</div>
  <div class="row"><button class="btn ghost" id="fbNo">暂不</button><button class="btn ok" id="fbDone">确认消号</button></div>`);
 $('#fbNo').onclick=async()=>{closeModal();ST.feedback=null;try{await call('/feedbackack',{});}catch(e){}ackEvent(ackId);};
 $('#fbDone').onclick=async e=>{const b=e.currentTarget;b.disabled=true;
  try{await call('/admin/done',{user:f.user});ST.feedback=null;closeModal();ackEvent(ackId);toast('已消号');await refresh();render();}
  catch(x){toast(x.message,'e');ST.feedback=null;try{await call('/feedbackack',{});}catch(_){}b.disabled=false;ackEvent(ackId);}};
}
async function appSyncFlow(){
 let j;try{j=await call('/app/sync',{ack:ackFlush()});}catch(e){return;}
 for(const ev of (j.events||[])){
  if(ev.type==='call'){
   try{const r=await call('/callconsume',{token:ev.token});pendingShownKey=null;notifyCall(r.no||ev.no);}catch(e){}
   ackEvent(ev.id);
  }else if(ev.type==='pending'){
   if(!$('#mask')&&!pendingSuppressed({type:ev.kind,at:ev.at}))showPending({type:ev.kind,by:ev.by,at:ev.at},ev.id);
  }else if(ev.type==='feedback'){
   if(!$('#mask'))showFeedback({user:ev.user},ev.id);
  }
 }
}
async function checkSignals(){
 if(!ME||ME.disabled)return;
 if(capOn()&&ST.appSync){await appSyncFlow();return;}
 if(ST.call&&ST.call.token&&ST.my&&ST.my.pos===1&&ST.call.user===ME.user){
  const no=ST.my.no;
  try{const j=await call('/callconsume',{token:ST.call.token});ST.call=null;pendingShownKey=null;
   ST.pending={type:'called',by:j.by,at:j.at};notifyCall(no);}catch(e){}
 }
 if($('#mask'))return;
 if(ST.pending&&!pendingSuppressed(ST.pending))showPending(ST.pending);
 else if(ST.feedback)showFeedback(ST.feedback);
}

/* ===== 登录 / 注册 ===== */
function authHTML(){
 const reg=auth==='reg';
 return `<div class="card"><h2>${ic(reg?'sparkle':'key')} ${reg?'秘钥注册':'登录'}</h2>
 ${reg?`<label>秘钥</label><input id="key" class="mono" placeholder="PP-XXXX-XXXX" autocomplete="off">`:''}
 <label>用户名</label><input id="user" autocomplete="username">
 <label>密码</label><input id="pass" type="password" autocomplete="${reg?'new-password':'current-password'}" placeholder="至少 6 位">
 <button class="btn g" id="authBtn">${reg?'注册并进入':'登录'}</button>
 <button class="btn ghost" id="swapBtn" style="margin-top:10px">${reg?'已有账号？去登录':'没有账号？用秘钥注册'}</button>
 <button class="btn ghost" id="authBackBtn" style="margin-top:10px">返回</button></div>`;
}
function bindAuth(){
 const back=$('#authBackBtn');if(back)back.onclick=()=>{sub='';if(page==='auth')page='home';render();};
 $('#swapBtn').onclick=()=>{auth=auth==='reg'?'login':'reg';render();};
 const go=async b=>{const user=$('#user').value.trim(),pass=$('#pass').value;
  if(auth==='reg'){const key=$('#key').value.trim();if(!key||!user||!pass)return toast('请完整填写','e');}
  else if(!user||!pass)return toast('请填写用户名和密码','e');
  b.disabled=true;b.innerHTML='<span class="spin"></span>';
  try{const j=await call(auth==='reg'?'/register':'/login',{user,pass,key:$('#key')?$('#key').value.trim():undefined});
   ME=j.auth||null;saveMe();netFail=0;netTip('');sub='';if(page==='auth')page='home';else tab='take';ST=Object.assign({},ST,{auth:ME});render();avatarBoot();await bootSilent();syncStateCloud();}catch(e){toast(e.message,'e');b.disabled=false;b.textContent=auth==='reg'?'注册并进入':'登录';}};
 $('#authBtn').onclick=e=>go(e.target);
 $('#pass').onkeydown=e=>{if(e.key==='Enter')go($('#authBtn'));};
}
function viewAuth(){return authHTML();}

/* ===== 取号页 ===== */
function queueHTML(){
 if(!ST.queue.length)return '<div class="empty">还没人排队</div>';
 return '<div class="qlist">'+ST.queue.map(t=>`<div class="qi ${t.mine?'me':''}">
  <div class="q1"><span class="avq">${avThumbHTML(t.user)}</span><span class="n">第 ${t.pos} 位</span><span class="nm txt">${disp(t.user,t.prefix)}${t.mine?'（我）':''}</span></div>
  <div class="q2">${(ME&&ME.level>=2&&t.pos===1)?`<button class="mini p" data-done="${t.no}">消号</button>`:''}
  ${(t.mine||(ME&&ME.level>=2))?`<button class="mini d" data-cancel="${t.no}">${t.mine?'移出队列':'移除'}</button>`:''}
  <button class="mini" data-qdetail="${t.no}">详情</button></div>
  <div class="q3 tm txt">${fmt(t.at)}</div>
 </div>`).join('')+'</div>';
}
/* 排队详情：完整展示字段，不再依赖省略号 */
function fmtFull(ts){if(!ts)return'—';const d=new Date(ts),p=n=>String(n).padStart(2,'0');
 return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;}
function waited(ts){
 const sec=Math.max(0,Math.floor((Date.now()-(ts||Date.now()))/1000));
 return sec>=60?`${Math.floor(sec/60)} 分钟`:`${sec} 秒`;  /* ≥1 分钟按分钟、秒钟向下舍；<1 分钟按秒 */
}
function queueDetail(b){
 const no=b.dataset.qdetail;
 const t=(ST.queue||[]).find(x=>x.no===no||String(x.pos)===String(no));
 if(!t)return;
 modal(`<h3>${ic('list')} 排队详情</h3>
  <div class="kv"><span>队列顺序</span><code class="txt">第 ${t.pos} 位 · ${esc(t.no)} 号</code></div>
  <div class="kv"><span>排队用户名</span><code class="txt">${disp(t.user,t.prefix)}</code></div>
  <div class="kv"><span>用户名前缀</span><code class="txt">${t.prefix?esc(t.prefix):'（无）'}</code></div>
  <div class="kv"><span>排队时间</span><code class="txt">${fmtFull(t.at)}</code></div>
  <div class="kv"><span>已等待</span><code class="txt" id="qWait">${waited(t.at)}</code></div>
  <button class="btn ghost" id="cNo">关闭</button>`);
 $('#cNo').onclick=closeModal;
 /* 已等待实时刷新：弹窗关掉后自动收尾，不依赖全局状态 */
 let waitTimer=setInterval(()=>{
  const el=$('#qWait');if(!el){clearInterval(waitTimer);return;}
  el.textContent=waited(t.at);
 },250);
}
function viewTake(){
 const canAd=ME&&ME.level>=2;
 return `<div class="card hi"><h2>${ic('ticket')} 取号排队 <span class="n">${ST.queue.length} 人在排</span></h2>
  ${ST.notice?`<div class="msg w">${ic('megaphone')} ${colorize(ST.notice)}</div>`:''}
  ${ST.my?`<div class="mytk"><div class="no">${esc(ST.my.no)}</div><div class="lb">我 的 号 · 第 ${ST.my.pos} 位</div></div>`
   :`<div class="empty">${ST.open?'点下面按钮取一个号':'当前暂停取号'}</div>`}
  ${!ST.my?`<button class="btn ok" id="takeBtn" ${(canAd||(ME&&ME.level>=1))&&!ST.open?'disabled':''}>立即取号</button>`:''}
  ${canAd?`<button class="btn ${ST.open?'warn':'ok'}" id="toggleBtn">${ic(ST.open?'pause':'play')} ${ST.open?'关闭取号':'开启取号'}</button>`:''}
  ${canAd?`<div class="row" style="margin-top:8px"><button class="btn ghost sm" id="nextBtn">叫下一个</button><button class="btn ghost sm" id="resetBtn">${ic('trash')} 清空队列</button></div>`:''}
 </div>
 <div class="card"><h2>${ic('list')} 排队列表</h2>${queueHTML()}</div>`;
}

/* ===== 我的 ===== */
function settingsHTML(){
 return `<div class="card big">
  <div class="sbox"><h3>设置</h3>
   <div class="setrow"><span>音量大小</span><input type="range" id="volRange" min="0" max="100" step="1" value="${vol}"><b id="volVal">${vol}%</b></div>
   <div class="setrow"><span>震动开关</span><button class="sw ${vibOn?'on':''}" id="vibBtn">${vibOn?'开':'关'}</button></div>
   <div class="setrow"><span>页面闪烁</span><button class="sw ${flashOn?'on':''}" id="flashBtn">${flashOn?'开':'关'}</button></div>
   <div class="setrow"><span>高光渐隐时间</span><button class="numbox" id="armFadeBtn">${armFade} ms</button></div>
   <div class="setrow"><span>字体大小</span><button class="numbox" id="fontWBtn">${fontW} px</button></div>
   <div class="subbox">按比例缩放，填宽度（${FONT_MIN}-${FONT_MAX} px，默认 ${FONT_DEF} px）· 特殊元素按比例缩放</div>
  </div>
  <div class="sbox"><h3>状态码</h3>
   <div class="subbox">当前状态码包含本端所有可改动的设置值</div>
   <div class="setrow"><span>当前状态码</span><button class="numbox sm" id="stCopyBtn" data-now>复制</button><button class="numbox sm" id="stImportBtn" data-now>导入</button></div>
  </div>
  <div class="sbox"><h3>帮助</h3>
   <div class="helpbox">注意事项<br>该项目较为依赖网络稳定性，如若有使用不便，请予以理解。</div>
  </div>
  <div class="mail">作者邮箱:3777844004@qq.com</div>
 </div>`;
}
/* ===== 用户名前缀 / 邮箱登录 / 第三方登录 ===== */
function disp(u,p){return (p?`[${esc(String(p))}]`:'')+esc(u||'');}
function pfxLimit(lv){const c=caps().features.prefix;
 return (c&&c.limits&&Number(c.limits[String(lv)]))||(lv>=3?64:lv>=2?8:5);}
function pfxDlg(target,cur){
 const lv=target?ME.level:ME.level,lim=pfxLimit(lv);
 modal(`<h3>${ic('idcard')} ${target?'给 '+esc(target)+' 设置前缀':'设置用户名前缀'}</h3>
  <div class="danger">权限 ${ME.level} · 可设 1-${lim} 字符（中文算 1 字）${ME.level>=3?' · ROOT 不限字符种类':''}</div>
  <label>前缀</label><input id="pfxIn" maxlength="${lim*4}" value="${esc(cur||'')}" placeholder="例如：常德 / 一班 / A组">
  <button class="btn g" id="pfxGo">保存</button>
  <button class="btn ghost" id="pfxNo">取消</button>`);
 $('#pfxNo').onclick=closeModal;
 $('#pfxGo').onclick=async b=>{
  const x=$('#pfxIn').value;
  if(Array.from(x).length<1||Array.from(x).length>lim){toast('需 1-'+lim+' 字符','e');return;}
  b.disabled=true;
  try{await call(target?'/admin/prefix':'/prefix',target?{user:target,prefix:x}:{prefix:x});
   closeModal();toast('前缀已设置');if(ME&&!target)ME.prefix=x;await refresh();render();}
  catch(e){toast(e.message,'e');b.disabled=false;}
 };
}
async function pfxDel(target){
 try{await call(target?'/admin/prefix/del':'/prefix/del',target?{user:target}:{});
  if(ME&&!target)ME.prefix=null;toast('前缀已清除');await refresh();render();}
 catch(e){toast(e.message,'e');}
}
/* 进详情页时补一次头像标记（仅作兼容，显示不再依赖它） */
async function meSync(){
 try{const j=await call('/me');if(ME){ME.avatarAt=j.avatarAt||0;saveMe();}}
 catch(e){}
}
/* ===== 头像：按「用户名.png」寻址，进 APP 请求一次并缓存下来显示 =====
   缓存优先离线可见；每次进 APP 都重新拉一次，后来上传的会覆盖同名文件。 */
function avFileUrl(u){return API+'/avatar/'+encodeURIComponent(u)+'.png';}
function avCacheKey(u){return 'mkq_av_'+u;}
function avCached(u){
 try{const v=localStorage.getItem(avCacheKey(u));return v&&v.indexOf('data:image/')===0?v:'';}catch(e){return '';}
}
function avSetCache(u,d){
 try{d?localStorage.setItem(avCacheKey(u),d):localStorage.removeItem(avCacheKey(u));}catch(e){}
}
/* 显示一律走「程序解码后的 dataURL」：由持久化文本算出，view 生成时就带在 img src 上。
   根因：paint() 每次重绘都会 el.innerHTML=z.innerHTML，把 onerror 改 src / append canvas
   这类 DOM 副作用全部复原 → img 反复重试 → 破图标一闪一闪，画布也活不过一帧。 */
let avStamp=0;
let AVST={};                     /* u -> {stage,data,why}；只存状态，不存 DOM */
function avState(u){return AVST[u]||{stage:'url',data:'',why:''};}
function avSetState(u,o){AVST[u]=o;if(typeof render==='function')render();}
/* 数据换掉后必须把旧的 fail/canvas 状态清掉，否则 avThumbHTML 永远返回"预览失败" */
function avResetShow(u){AVST[u]={stage:'url',data:'',why:''};}
/* 不加 ?t=：托管平台只对无 query 的 /api/avatar/xxx.png 正确转发，带参那条会 404。
   缓存新鲜度靠 fetch 的 no-store + 服务端 ETag，刷新由 data-at 触发重绘。 */
function avShowUrl(u){return avFileUrl(u);}
/* 按状态算 src：文本/缓存里的合法 dataURL 优先，完全没有才退回 URL */
function avSrc(u){
 /* 本地持久内存与缓存都来自服务端拉取；服务端明确 404 时 avPullText 已清掉，
    所以这里不会再出现"只有 APP 有图、网页没有"的假显示 */
 const d=avTxtData(u)||avCached(u);
 return d||avShowUrl(u);
}
function avUrl(){
 if(!ME||!ME.user)return '';
 return avSrc(ME.user);
}
/* 最后一条路：不依赖 <img> 解码，直接 fetch 字节 → createImageBitmap → 画到 canvas。
   WebView 即使拦掉 img 子资源，只要 fetch 通就一定能显示。 */
async function avCanvasFallback(el,u){
 if(!u||!el||!el.parentNode)return false;
 const box=el.parentNode;
 try{
  const r=await fetch(avFileUrl(u),{cache:'no-store',credentials:'same-origin'});
  if(!r.ok||typeof r.arrayBuffer!=='function')return false;
  const ab=await r.arrayBuffer();
  const mime=avMime((r.headers&&r.headers.get)?r.headers.get('content-type'):'',new Uint8Array(ab));
  if(!mime||typeof createImageBitmap!=='function'||typeof Blob==='undefined')return false;
  const bmp=await createImageBitmap(new Blob([ab],{type:mime}));
  const cv=document.createElement('canvas');
  const side=Math.max(56,Math.min(256,box.clientWidth||56));
  cv.width=side;cv.height=Math.max(56,Math.min(256,box.clientHeight||side));
  const cx=cv.getContext&&cv.getContext('2d');
  if(!cx)return false;
  cx.drawImage(bmp,0,0,cv.width,cv.height);
  if(bmp.close)bmp.close();
  const old=box.querySelector('canvas.avcv');if(old)old.remove();
  cv.className='avcv';box.appendChild(cv);
  el.style.display='none';
  const f=box.querySelector('.avfail');if(f)f.classList.remove('on');
  return true;
 }catch(e){return false;}
}
/* img 加载失败：URL → 本地缓存 → 画布兜底；三条全挂才提示 */
function avImgFail(el,u){
 if(!el||!u)return;
 const st=avState(u);
 if(st.stage==='url'){avSetState(u,{stage:'cache',data:avCached(u),why:'URL 未渲染'});return;}
 if(st.stage==='cache'){
  avSetState(u,{stage:'canvas',data:'',why:'缓存未渲染'});
  avCanvasFallback(el,u).then(ok=>{
   if(ok)return;
   avSetState(u,{stage:'fail',data:'',why:'URL/缓存/画布均未渲染'});
  });
  return;
 }
 if(st.stage!=='fail')avSetState(u,{stage:'fail',data:'',why:'URL/缓存/画布均未渲染'});
}
/* 头像字节 → 确定可用的 dataURL。
   .png 只是对外寻址后缀，不是强制格式：真实内容按响应头或魔数识别
   （webp/jpeg/png 都行），自己 base64 编码，不依赖 WebView 的 blob.type 与 FileReader。 */
function avMime(ct,b){
 let m=String(ct||'').split(';')[0].trim().toLowerCase();
 if(/^image\/(webp|jpeg|png|gif)$/.test(m))return m;
 if(b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57)return 'image/webp';
 if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47)return 'image/png';
 if(b[0]===0xff&&b[1]===0xd8)return 'image/jpeg';
 if(b[0]===0x47&&b[1]===0x49&&b[2]===0x46)return 'image/gif';
 return '';
}
/* 结构体检：魔数只证明"像"，RIFF/EOI/IEND 才证明"完整"。
   与服务端 avStruct 同口径，坏字节不再被当成图片缓存或显示。 */
function avStructJS(b,mime){
 const n=b.length;const u32=i=>((b[i]|(b[i+1]<<8)|(b[i+2]<<16)|(b[i+3]<<24))>>>0);
 const asc=(a,z)=>{let t='';for(let i=a;i<z;i++)t+=String.fromCharCode(b[i]);return t;};
 if(n<100)return{ok:false,why:'字节过短'};
 if(mime==='image/webp'){
  if(!(asc(0,4)==='RIFF'&&asc(8,12)==='WEBP'))return{ok:false,why:'WEBP 头无效'};
  if(n<20)return{ok:false,why:'WEBP 头不完整'};
  const sz=u32(4);
  if(sz!==n-8)return{ok:false,why:'RIFF 长度不符（声明'+sz+'，实际'+(n-8)+'）'};
  const ch=asc(12,16);
  if(ch!=='VP8 '&&ch!=='VP8L'&&ch!=='VP8X')return{ok:false,why:'无有效编码块'};
  if(20+u32(16)>n)return{ok:false,why:'编码块数据不完整'};
  return{ok:true,why:'webp '+ch.trim()};
 }
 if(mime==='image/jpeg'){
  if(b[0]!==0xff||b[1]!==0xd8)return{ok:false,why:'JPEG 头无效'};
  let e=false;for(let i=n-2;i>=Math.max(0,n-16);i--)if(b[i]===0xff&&b[i+1]===0xd9){e=true;break;}
  return e?{ok:true,why:'jpeg'}:{ok:false,why:'JPEG 缺结束标记（尾部被截断）'};
 }
 if(mime==='image/png'){
  if(!(b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47))return{ok:false,why:'PNG 头无效'};
  return asc(n-8,n-4)==='IEND'?{ok:true,why:'png'}:{ok:false,why:'PNG 缺 IEND（尾部被截断）'};
 }
 return{ok:false,why:'未知格式'};
}
async function avFromResponse(r){
 if(!r.ok)return null;
 const ct=(r.headers&&r.headers.get)?(r.headers.get('content-type')||''):'';
 const ab=await r.arrayBuffer();
 const b=new Uint8Array(ab||0);
 if(!b.length)return null;
 const mime=avMime(ct,b);
 if(!mime)return null;
 let t='';const CH=0x8000;
 for(let i=0;i<b.length;i+=CH)t+=String.fromCharCode.apply(null,b.subarray(i,i+CH));
 return {mime,type:mime.split('/')[1],size:b.length,raw:b,
   chk:avStructJS(b,mime),data:'data:'+mime+';base64,'+btoa(t)};
}
/* ===== 文本镜像：用户名.txt → 自身持久内存 → 程序解码显示 =====
   文本格式 mkqav1|user|mime|base64；结构校验通过才允许进入显示链。 */
function avTxtKey(u){return 'mkq_avtxt_'+String(u||'');}
function avTxtRaw(u){try{return localStorage.getItem(avTxtKey(u))||'';}catch(e){return '';}}
function avTxtSet(u,t){try{if(t)localStorage.setItem(avTxtKey(u),t);else localStorage.removeItem(avTxtKey(u));}catch(e){}}
function avTxtClear(u){avTxtSet(u,'');}
function avUnpack(t){
 const m=/^mkqav1\|([^|]*)\|([^|]*)\|([A-Za-z0-9+/=]+)$/.exec(String(t||''));
 if(!m)return null;
 const mime=m[2];
 if(!/^image\/(webp|jpeg|png)$/.test(mime))return null;
 let bin;try{bin=atob(m[3]);}catch(e){return null;}
 const b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
 const chk=avStructJS(b,mime);
 if(!chk.ok)return {invalid:true,why:chk.why,size:b.length,mime};
 return {user:m[1],mime,data:'data:'+mime+';base64,'+m[3],size:b.length,why:chk.why};
}
/* 程序解码：只返回本地持久内存里已验证合法的 dataURL */
function avTxtData(u){
 const t=avTxtRaw(u);if(!t)return '';
 const x=avUnpack(t);
 return x&&!x.invalid?x.data:'';
}
function avTxtInfo(u){
 const x=avUnpack(avTxtRaw(u));return x||null;
}
/* 每次进入 APP 请求一次头像；拿到就写缓存并刷新，404/失败就清缓存回落首字母 */
let avBooting=false;
async function avatarBoot(){
 if(!ME||!ME.user||avBooting)return;
 const u=ME.user;avBooting=true;
 try{
  /* 主链：账户验证后拉「用户名.txt」，写进自身持久内存，之后显示不再依赖网络子资源 */
  const t=await avPullText(u);
  if(t){avTxtSet(u,t);avStamp=Date.now();if(typeof render==='function')render();}
  else if(t===null){avTxtClear(u);avSetCache(u,'');avResetShow(u);}
  /* 兼容兜底：老资源仍可按 .png 拿一份缓存，不作为显示源 */
  try{
   const r=await fetch(avFileUrl(u),{cache:'no-store',credentials:'same-origin'});
   const x=await avFromResponse(r);
   if(x&&x.chk.ok)avSetCache(u,x.data);else avSetCache(u,'');
  }catch(e){}
 }catch(e){/* 断网时保留持久内存里的文本，头像照常显示 */}
 finally{avBooting=false;}
}
/* 拉取单个文本文件；失败返回 ''，绝不编造 */
async function avPullText(u){
 try{
  const r=await fetch(API+'/avatar/text?u='+encodeURIComponent(u),{cache:'no-store',credentials:'same-origin'});
  /* 404 / 接口不存在：服务端明确没有这份文件，本地残留必须清掉，
     否则 APP 会拿旧 localStorage 冒充头像，看起来"能显示"却和网页/服务端不一致 */
  if(r.status===404||r.status===501||r.status===410)return null;
  if(!r.ok)return '';
  const t=await r.text();
  const x=avUnpack(t);
  return x&&!x.invalid?t:null;   /* 文本不合法也按"服务端无有效文件"处理 */
 }catch(e){return '';}
}
/* 网页版：账户就绪后同样拉一份服务端文本，保证与 APP 同账户看到同一张图 */
function avWebBoot(){if(ME&&ME.user&&typeof avatarBoot==='function')avatarBoot();}
async function avUpload(d){
 if(!d)return;
 try{const j=await call('/avatar',{img:d});
  if(ME){ME.avatarAt=j.at||Date.now();saveMe();}
  if(ME){avSetCache(ME.user,'');avResetShow(ME.user);
   const t=await avPullText(ME.user);if(t)avTxtSet(ME.user,t);else if(t===null)avTxtClear(ME.user);await avatarBoot();}
  /* 关键：卡片在 data-dyn 动态区，render() 根本不碰它，必须显式重拉 */
  const x=ME?await avRefreshOne(ME.user,true):null;
  toast(x?(x.invalid?'仍损坏：'+x.why:'头像已生效（'+esc(x.type||'webp')+'）'):
   (j.valid?'头像已保存（'+Math.round((j.size||0)/1024)+'KB），未读取到新文件':'头像未被接受'),
   x&&!x.invalid?'s':'w');
 }catch(e){toast(e.message||'上传失败','e');}
}
async function avDel(){
 try{await call('/avatar/del',{});
  if(ME){ME.avatarAt=0;avSetCache(ME.user,'');avTxtClear(ME.user);avResetShow(ME.user);saveMe();}
  toast('头像已清除');if(tab==='admin')await loadAvatarAdmin();else render();}
 catch(e){toast(e.message,'e');}
}
/* 我的页「刷新头像」：强制丢缓存重拉一次 */
async function avForceRefresh(){
 if(!ME||!ME.user){toast('请先登录','w');return;}
 avSetCache(ME.user,'');
 if(avBooting)await new Promise(r=>setTimeout(r,700));
 await avatarBoot();
 const hit=avCached(ME.user);
 if(hit){toast('头像已刷新','s');}
 else{
  let why='当前无头像';
  try{const t=await avPullText(ME.user);if(t){avTxtSet(ME.user,t);avResetShow(ME.user);
  toast('已拉取文本文件','s');if(tab==='admin')await loadAvatarAdmin();else render();return;}
  else if(t===null){avTxtClear(ME.user);avSetCache(ME.user,'');}}catch(e){}
  try{const j=await call('/avatar/check?u='+encodeURIComponent(ME.user));
   if(j.exists&&!j.valid)why='头像数据损坏：'+j.why+'，请重新上传';
   else if(j.exists)why='服务端图片合法，但本机未能渲染';
  }catch(e){}
  toast(why,'w');
 }
 render();
}
/* ===== 头像管理：与「我的」页共用同一份文本主链 =====
   之前栏目走 /avatar/<u>.png 读 av/<hash>.json，而我的页走 用户名.txt，
   两份数据不同步 → 我的页正常、卡片却永远"数据损坏"。 */
let AVADMIN={ready:false,busy:false,list:[],at:0};
function avIngest(u,t,meta){
 const x=avUnpack(t||'');
 const mt=String((x&&x.mime)||((meta&&meta.type)?'image/'+meta.type:'image/webp')).split('/')[1]||'webp';
 if(x&&!x.invalid){
  avTxtSet(u,t);avSetCache(u,x.data);avResetShow(u);
  return {user:u,type:mt,data:x.data,size:x.size,valid:true,why:x.why};
 }
 avTxtClear(u);avSetCache(u,'');avResetShow(u);
 return {user:u,invalid:true,why:(x&&x.why)||(meta&&meta.why)||'文本格式无效',
   size:(x&&x.size)||(meta&&meta.size)||0,type:mt,data:''};
}
async function avFetchOne(u){
 /* 单项刷新也走「用户名.txt」；服务端明确无文件才回落旧的 .png 字节链 */
 const t=await avPullText(u);
 if(t)return avIngest(u,t);
 if(t===null){avTxtClear(u);avSetCache(u,'');avResetShow(u);}
 else{const lt=avTxtRaw(u);if(lt){const x=avUnpack(lt);if(x&&!x.invalid)return avIngest(u,lt);}return null;}
 try{
  const r=await fetch(avFileUrl(u),{cache:'no-store',credentials:'same-origin'});
  if(!r.ok){
   let j={};try{j=await r.json();}catch(e){}
   if(r.status===410)return {user:u,invalid:true,why:j.why||'结构校验未通过',
     size:j.size||0,type:(String(j.mime||'').split('/')[1]||'webp').split(';')[0],data:''};
   return null;
  }
  const x=await avFromResponse(r);
  if(!x)return null;
  if(!x.chk.ok)return {user:u,invalid:true,why:x.chk.why,size:x.size,type:x.type,data:''};
  avSetCache(u,x.data);          /* 卡片与「我的」共用同一份离线兜底 */
  return {user:u,type:x.type,data:x.data,size:x.size,valid:true,why:x.chk.why};
 }catch(e){return null;}
}
async function loadAvatarAdmin(){
 if(AVADMIN.busy||!ME||ME.level<2)return;
 AVADMIN.busy=true;
 try{
  const j=await viewFetch('avatars','/avatar/files');   /* 段未变直接用快照，不真拉 */
  const out=[];
  for(const f of (j.list||[])){
   const u=String(f.user||String(f.name||'').replace(/\.txt$/i,''));
   if(!u)continue;
   out.push(avIngest(u,f.text,f));
  }
  AVADMIN.list=out;AVADMIN.at=Date.now();
  avStamp=AVADMIN.at;
 }catch(e){/* 保留上一帧 */}
 finally{AVADMIN.ready=true;AVADMIN.busy=false;if(tab==='admin')loadAdmin();}
}
/* 缩略图完全由状态生成：paint() 重绘不会把 img/canvas 打回原形 */
function avThumbHTML(u){
 const st=avState(u);
 if(st.stage==='fail')return `<span class="avfail on">预览失败</span><span class="avdiag bad">${esc(st.why||'未渲染')}</span>`;
 if(st.stage==='canvas')return `<canvas data-avcv="${esc(u)}" width="256" height="256"></canvas><span class="avfail">画布解码中</span>`;
 const src=st.stage==='cache'&&st.data?st.data:avSrc(u);
 return `<img src="${src}" data-avu="${esc(u)}" data-avlong="${esc(u)}" alt="" onerror="avImgFail(this,this.dataset.avu)"><span class="avfail">预览失败</span>`;
}
/* 每次 paint 之后重画状态为 canvas 的卡片（画布是程序解码，不依赖 <img> 子资源） */
function avDrawCanvases(){
 document.querySelectorAll('canvas[data-avcv]').forEach(cv=>{
  const u=cv.dataset.avcv;if(!u||cv.dataset.done==='1')return;
  cv.dataset.done='1';
  avCanvasFallback({parentNode:cv.parentNode,style:{},dataset:{}},u).then(ok=>{
   if(!ok)avSetState(u,{stage:'fail',data:'',why:'画布解码失败'});
  });
 });
}
function avAdminHTML(){
 let g='';
 if(!AVADMIN.ready)g='<div class="empty">加载中…</div>';
 else if(!AVADMIN.list.length)g='<div class="empty">暂无头像</div>';
 else g=AVADMIN.list.map(x=>`<div class="bitem avcard${x.invalid?' avbad':''}">
  <div class="bname" data-at="${Number(AVADMIN.at||0)}">${esc(x.user)}（${esc(x.type)}）</div>
  <div class="avthumb">${x.invalid?'<span class="avfail on">数据损坏</span>':avThumbHTML(x.user)}</div>
  <div class="bmeta">${(x.size/1024).toFixed(1)}KB</div>
  <div class="avdiag ${x.invalid?'bad':'ok'}">${x.invalid?'损坏：'+esc(x.why):'✓ 合法 '+esc(x.why||'')}</div>
  ${x.invalid&&ME&&x.user===ME.user?`<button class="avreup" data-now data-avup="${esc(x.user)}">重新上传</button>`:''}
  <button class="bdel" data-now data-avdel="${esc(x.user)}" aria-label="删除">删除</button>
  <button class="avrefr" data-now data-avrefr="${esc(x.user)}" aria-label="刷新">刷新</button>
 </div>`).join('');
 return `<div class="card"><h2>${ic('user')} 头像管理 <span class="n">${AVADMIN.list.length} 项</span>
  <button class="avpull" data-now id="avPullBtn" aria-label="拉取文件">拉取文件</button></h2><div class="bgrid" id="avGrid">${g}</div></div>`;
}
/* 拉取图片文件夹下的所有文件：逐个收进自身持久内存，之后显示全靠程序解码 */
async function avPullAll(){
 if(!ME||ME.level<2){toast('需要管理员权限','w');return;}
 const b=document.getElementById('avPullBtn');if(b)b.disabled=true;
 try{
  const j=await call('/avatar/files');
  const list=j.list||[];
  let ok=0,bad=0;
  for(const f of list){
   const u=String(f.user||String(f.name||'').replace(/\.txt$/i,''));
   if(!u){bad++;continue;}
   const x=avIngest(u,f.text,f);
   if(!x.invalid)ok++;else bad++;
  }
  AVADMIN.at=Date.now();
  await loadAvatarAdmin();
  toast('已拉取 '+ok+' 个文件'+(bad?'，'+bad+' 个失败':''),bad?'w':'s');
  render();
 }catch(e){toast(e.message,'e');}
 finally{const b2=document.getElementById('avPullBtn');if(b2)b2.disabled=false;}
}
/* 长按图片 → 大图预览 */
function avBigDlg(u){
 const d=avTxtData(u)||avCached(u);
 const src=d||avShowUrl(u);
 const info=avTxtInfo(u);
 const type=info?info.mime.split('/')[1]:(AVADMIN.list.find(x=>x.user===u)||{}).type||'';
 modal(`<h3>${ic('user')} 大图预览</h3>
  <div class="avbig"><img src="${src}" alt="" onerror="this.style.display='none'"></div>
  <div class="muted" style="margin:8px 0 2px">${esc(u)}${type?'（'+esc(type)+'）':''}${info?' · '+Math.round(info.size/1024*10)/10+'KB · 已缓存':' · 未缓存'}</div>
  <div class="row"><button class="btn ghost" id="cNo">关闭</button><button class="btn g" data-now id="bigRe">重新拉取</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#bigRe').onclick=async()=>{const t=await avPullText(u);if(t)avTxtSet(u,t);else if(t===null){avTxtClear(u);avSetCache(u,'');}
  avResetShow(u);toast(t?'已重新拉取':'未获取到文件',t?'s':'w');closeModal();
  if(tab==='admin')await loadAvatarAdmin();else render();};
}
/* 长按绑定：pointerdown 计时 550ms / 右键菜单兜底 */
function avBindLongPress(){
 let tm=null,el=null;
 document.addEventListener('pointerdown',e=>{
  const t=e.target.closest&&e.target.closest('[data-avlong]');if(!t)return;
  el=t;tm=setTimeout(()=>{tm=null;if(el)avBigDlg(el.dataset.avlong);},550);
 });
 const cancel=()=>{if(tm){clearTimeout(tm);tm=null;}el=null;};
 document.addEventListener('pointerup',cancel);
 document.addEventListener('pointermove',e=>{if(el&&Math.abs(e.movementX||0)+Math.abs(e.movementY||0)>8)cancel();});
 document.addEventListener('pointercancel',cancel);
 document.addEventListener('contextmenu',e=>{const t=e.target.closest&&e.target.closest('[data-avlong]');
  if(t){e.preventDefault();cancel();avBigDlg(t.dataset.avlong);}});
}
/* 单项刷新：只重拉这一个文件，随后重绘栏目 */
async function avRefreshOne(u,quiet){
 const x=await avFetchOne(u);
 avStamp=Date.now();
 AVADMIN.list=AVADMIN.list.filter(y=>y.user!==u);
 if(x)AVADMIN.list.push(x);
 if(u===ME.user){x&&!x.invalid?avSetCache(u,x.data):avSetCache(u,'');}
 if(x&&!x.invalid)avResetShow(u);
 AVADMIN.list.sort((a,b)=>String(a.user).localeCompare(String(b.user)));
 AVADMIN.at=avStamp;
 if(!quiet)toast(x?(x.invalid?'数据损坏：'+x.why:'已刷新 '+u+' 的头像'):'未获取到 '+u+' 的头像',x&&!x.invalid?'s':'w');
 if(tab==='admin')loadAdmin();else render();   /* 管理页是 data-dyn 动态区，只有 loadAdmin 会重注入 */
 return x;
}
/* 单项删除：服务端尚未开放删他人，先只放行自己的，绝不误删自己 */
async function avDelOne(u){
 if(!ME||u!==ME.user){toast('服务端尚未开放删除他人头像（待改服务端）','w');return;}
 try{await call('/avatar/del',{});
  ME.avatarAt=0;avSetCache(u,'');avTxtClear(u);avResetShow(u);saveMe();
  AVADMIN.list=AVADMIN.list.filter(x=>x.user!==u);
  AVADMIN.at=Date.now();
  toast('头像已删除');if(tab==='admin')loadAdmin();render();}
 catch(e){toast(e.message,'e');}
}
/* ===== 能力配置 =====
   caps.json 是功能清单：页面读它拿参数、决定哪些功能可用；原生按它放行通用原语。
   以后加功能只改 caps.json + 页面资源（可热更新），DEX 不用动。 */
let CAPS=null,CBQ={};
function caps(){return CAPS||{features:{},primitives:{}};}
/* ===== 显示数据快照 + 指纹按需真拉（v13）=====
   拉 ≠ 画：这里只写快照/设脏标记，视图 paint() 自己取；
   段变 ≠ 数据变，段没变数据变了才是漏更新。不新增请求路径。 */
const VIEW={dirty:{}};
function viewOn(){const f=caps().features||{};return !f.viewCache||f.viewCache.enabled!==false;}
function viewAcct(){return ME&&ME.user?String(ME.user):'guest';}
function vk(k){return 'mkq_view_'+viewAcct()+'_'+k;}
/* 版本更新后同步：快照带版本标记，版本变化即判失效并按 /fp 段表重拉 */
function viewVer(){try{return String(window.__APP_VER||'');}catch(e){return '';}}
/* 旧快照没有 ver 一律判失效：版本更新后不能让无标记的空壳继续胜出 */
function viewGet(k){try{const v=localStorage.getItem(vk(k));if(!v)return null;const o=JSON.parse(v);
  return (o&&o.ver===viewVer())?o:null;}catch(e){return null;}}
/* 指纹段相同但快照损坏/空壳时，仍要真拉：段对齐不等于快照对齐 */
function viewUsable(k,c){if(!c||typeof c!=='object')return false;
  return Array.isArray(k==='board'?c.nodes:c.list);}
function viewSet(k,v){try{localStorage.setItem(vk(k),JSON.stringify(Object.assign({},v,{ver:viewVer(),ts:Date.now()})));}catch(e){}}
function fpKey(){return 'mkq_fp_'+viewAcct();}
function fpLocal(){try{return localStorage.getItem(fpKey())||'';}catch(e){return '';}}
function viewDirty(k){return !viewOn()||VIEW.dirty[k]!==false;}
function viewDone(k,v){viewSet(k,v);VIEW.dirty[k]=false;}
async function viewFetch(k,p){
 if(!viewDirty(k)){const c=viewGet(k);if(viewUsable(k,c))return c;}
 const j=await call(p);viewDone(k,j);return j;
}
/* 只比对、只设脏标记、只对齐本地副本：不真拉数据、不碰任何 DOM */
async function syncByFp(){
 const f=caps().features||{},c=f.fpSegments;
 if(!viewOn()||!c||c.enabled===false){VIEW.dirty={};return;}
 let t='';
 try{const r=await fetch(API+(c.path||'/fp'),{cache:'no-store',credentials:'same-origin'});
  t=String(await r.text()).trim();}catch(e){return;}   /* 断网保留旧快照 */
 const n=(c.order||[]).length,L=Number(c.len)||5;
 const valid=n>0&&t.length===n*L&&/^[A-Z0-9]+$/.test(t);
 const seg=(x,i)=>x.length===n*L?x.slice(i*L,i*L+L):'';
 const loc=fpLocal();VIEW.dirty={};
 (c.order||[]).forEach((o,i)=>{
  const k=o.seg==='users'?'users':o.seg==='board'?'board':o.seg==='keys'?'keys':o.seg==='avatars'?'avatars':'status';
  /* 段相同必须显式置 false：留 undefined 会被 viewDirty 当成脏而真拉 */
  VIEW.dirty[k]=!!(VIEW.dirty[k]||(!valid||seg(t,i)!==seg(loc,i)));
 });
 /* 本地副本整份对齐，否则下次比对会串位；格式不合法按「全段变」全量真拉 */
 if(valid)try{localStorage.setItem(fpKey(),t);}catch(e){}
}
/* 本端写操作后重新对齐指纹，下一次读取立刻真拉，不用等服务端推 */
function viewTouchAll(){VIEW.dirty={};syncByFp();}

function loadCaps(){
 if(window.MKQ&&MKQ.call){MKQ.call('readConf','{}');return;}
 fetch('caps.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null)
  .then(o=>{if(o&&o.features){CAPS=o;if(typeof render==='function')render();}}).catch(()=>{});
}
/* 通用原语调用：统一的 Promise 回调入口，不随能力增减改代码 */
function mkq(name,args){
 return new Promise(res=>{
  CBQ[name]=res;
  if(window.MKQ&&MKQ.call){MKQ.call(name,JSON.stringify(args||{}));return;}
  res({err:'当前环境不支持该能力'});
 });
}
window.__mkqCall=function(n,r){let j={};try{j=JSON.parse(r||'{}');}catch(e){}
 if(n==='readConf'){try{CAPS=JSON.parse(r||'{}');}catch(e){}if(typeof render==='function')render();}
 const q=CBQ[n];if(q){delete CBQ[n];q(j);}};
function avPick(btn){const f=$('#avFile');if(!f){toast('上传控件未就绪','w');return;}
 toast('请选择一张图片','w');if(btn){btn.disabled=true;btn.dataset.avtxt=btn.textContent;btn.textContent='上传中…';}
 setTimeout(()=>{if(btn&&btn.dataset.avtxt){btn.disabled=false;btn.textContent=btn.dataset.avtxt;delete btn.dataset.avtxt;}},25000);
 f.click();}
function compressAvatar(file){
 return new Promise((res,rej)=>{
  const c0=caps().features.avatar||{size:256,quality:.88,maxKB:64};
  if(file.size>20*1024*1024){rej(new Error('原图过大，请换一张'));return;}
  const rd=new FileReader();
  rd.onerror=()=>rej(new Error('读取失败'));
  rd.onload=()=>{
   const im=new Image();
   im.onerror=()=>rej(new Error('图片解码失败'));
   im.onload=()=>{
    const S=Math.max(32,Math.min(1024,Number(c0.size)||256)),q0=Math.max(.1,Math.min(1,Number(c0.quality)||.88)),lim=(Number(c0.maxKB)||64)*1024;
    const c=document.createElement('canvas');c.width=S;c.height=S;
    const g=c.getContext('2d');if(!g){rej(new Error('浏览器不支持画布压缩'));return;}
    const side=Math.min(im.width,im.height),sx=(im.width-side)/2,sy=(im.height-side)/2;
    g.drawImage(im,sx,sy,side,side,0,0,S,S);
    const enc=q=>{let d=c.toDataURL('image/webp',q);if(d.indexOf('data:image/webp')!==0)d=c.toDataURL('image/jpeg',q);return d;};
    let out=enc(q0),b64=out.split(',')[1]||'';
    for(let q=q0-.14;q>=.26&&b64.length*3/4>lim;q-=.12){out=enc(q);b64=out.split(',')[1]||'';}
    if(b64.length*3/4>lim){rej(new Error('压缩后仍超过上限，请换一张'));return;}
    res(out);
   };
   im.src=rd.result;
  };
  rd.readAsDataURL(file);
 });
}
function viewMe(){
 const lv=ME?ME.level:0;
 const au=avUrl(),ini=ME?esc(String(ME.user).slice(0,1).toUpperCase()):'?';
 return `<div class="card hi"><h2>${ic('user')} 我的</h2>
  <div class="avbox">
   <div class="avimg" id="avBtn" title="点击更换头像">${au?`<img src="${au}" data-avu="${esc(ME.user)}" data-avlong="${esc(ME.user)}" onerror="avImgFail(this,this.dataset.avu)">`:''}<span class="avph">${ini}</span></div>
   <div class="avinfo"><div class="nm">${ME?disp(ME.user,ME.prefix):'（无数据）'}</div><div class="rl">${LV[lv]}</div></div>
  </div>
  ${!ME?`<button class="btn g" id="toAuthBtn">登录 / 注册</button>`:''}
  ${ME?`<div class="avops"><button class="mini" id="avSetBtn">更换头像</button><button class="mini" id="avDelBtn">清除头像</button><button class="mini" id="avRefrBtn">刷新头像</button></div>`:''}
  ${ME&&caps().features.prefix&&caps().features.prefix.enabled?`<div class="avops"><button class="mini" id="pfxSetBtn">${ME.prefix?'修改前缀':'设置前缀'}</button>${ME.prefix?`<button class="mini" id="pfxDelBtn">清除前缀</button>`:''}</div>`:''}
  ${!ME?'':`<input type="file" id="avFile" accept="image/*" style="display:none">`}
  <button class="btn ghost" id="toDetailBtn">详情</button></div>
 ${settingsHTML()}`;
}
function viewDetail(){
 const lv=ME.level;
 return `<div class="card hi"><h2>${ic('idcard')} 详情<button class="mini" id="backMeBtn" style="margin-left:auto">返回</button></h2></div>
 <div class="card">
  <div class="kv"><span>用户名</span><code>${esc(ME.user)}</code></div>
  <div class="kv"><span>权限等级</span><code>${lv}</code></div>
  <div class="kv"><span>权限名称</span><code>${LV[lv]}</code></div>
  <div class="kv"><span>密码</span><code>${showPass?esc(ME.pass||'******'):'******'}</code>
   <button class="mini" id="passTglBtn">${showPass?'关':'开'}</button>
   ${!ME.isRoot?`<button class="mini p" id="chpassBtn">修改</button>`:''}</div>
  <div class="kv"><span>秘钥</span><code>${ME.key?'（已设置）':(ME.keyUsed?'（已使用）':'（无秘钥）')}</code></div>
 </div>
 <div class="card">
  <div class="danger">!!!点击后将取消登录状态!!!</div>
  <button class="btn logout" id="logoutBtn">退出登录</button>
  <div class="danger" style="margin-top:14px">忘记密码可联系管理员查询</div>
 </div>`;
}

/* ===== 管理 ===== */
async function usersHTML(){
   const j=await viewFetch('users','/admin/users');
 return j.list.map(u=>{
  const tags=`<span class="tag t${u.level}">${LV[u.level]}</span>${u.disabled?'<span class="tag t-dis">已禁用</span>':''}`;
  const info=`<div class="u1"><span class="avu">${avThumbHTML(u.user)}</span><span class="un">${disp(u.user,u.prefix)}</span>${tags}<span class="u2">${u.level} · ${LV[u.level]}</span></div>
   <div class="u2">密码：${esc(u.pass)}</div>
   <div class="uv"><span>秘钥：</span><code>${u.key?esc(u.key):(u.keyUsed?'（已使用）':'（无秘钥）')}</code>
   ${u.key?`<button class="mini" data-copy="${esc(u.key)}">复制</button>`:(u.keyUsed?`<button class="mini" data-reissue="${esc(u.user)}">补发秘钥</button>`:'')}</div>`;
  const acts=`<div class="acts">
   ${ME.isRoot&&!u.isRoot?`<button class="mini p" data-setkey="${esc(u.user)}" data-has="${u.key||u.keyUsed?1:0}">${ic('key')} 设置秘钥</button>`:''}
   ${ME.isRoot&&!u.isRoot?`<button class="mini p" data-role="${esc(u.user)}" data-lv="${u.level}">${ic('swap')} 修改权限</button>`:''}
   ${!u.isRoot&&(ME.level>=2||u.level<ME.level)?`<button class="mini" data-reset="${esc(u.user)}">${ic('refresh')} 重置密码</button>`:''}
   ${!u.isRoot&&ME.level>=2?`<button class="mini d" data-del="${esc(u.user)}">${ic('trash')} 删除账户</button>`:''}
   ${!u.isRoot&&ME.level>=2?`<button class="mini" data-pfx="${esc(u.user)}" data-cur="${esc(u.prefix||'')}">${u.prefix?'改前缀':'加前缀'}</button>${u.prefix?`<button class="mini d" data-pfxdel="${esc(u.user)}">清前缀</button>`:''}`:''}</div>`;
  return `<div class="ur ${u.disabled?'off':''}">${info}${!u.isRoot&&(ME.level>=2||u.level<ME.level)?acts:''}</div>`;
 }).join('')||'<div class="empty">暂无下属账号</div>';
}
async function keysHTML(){if(ME.level<2)return '';
   const j=await viewFetch('keys','/admin/keys');
 const list=ME.level>=3?j.list:j.list.filter(k=>!k.used||k.by===ME.user);
 if(!list.length)return '<div class="empty">还没有秘钥，点上面生成一个</div>';
 return list.map(k=>`<div class="kr"><div style="flex:1;min-width:0">
  <div class="id">${esc(k.code)}</div>
  <div class="who">${k.used?`已被 ${esc(k.usedBy||'?')} 使用`:(k.bound?`已绑定 ${esc(k.bound)}`:'未启用 · '+fmt(k.at))}</div></div>
  <span class="st ${k.used?'s-used':'s-free'}">${k.used?'已启用':'未启用'}</span>
  <button class="mini" data-copy="${esc(k.code)}">复制</button>
  ${k.canDel?`<button class="mini d" data-delkey="${k.id}" data-used="${k.used?1:0}">删除</button>`:''}</div>`).join('');
}
async function adminHTML(){
 const [us,ks]=await Promise.all([usersHTML(),keysHTML()]);
 return `<div class="card"><h2>${ic('users')} 账号管理 <span class="n">${ME.level>=3?'ROOT 可见全部':'仅显示普通用户和自己'}</span></h2><div class="utb">${us}</div></div>
 <div class="card"><h2>${ic('key')} 秘钥管理</h2>
  <h2 style="margin-top:18px">秘钥队列</h2>${ks}</div>
 ${avAdminHTML()}`;
}
function viewAdmin(){
 return `<div class="card"><h2>${ic('sliders')} 管理</h2>
  <button class="btn g" id="newUserBtn">${ic('userplus')} 新建账号</button>
  <div class="row"><button class="btn ok" id="genKeyBtn">${ic('plus')} 生成秘钥</button><button class="btn g" id="customKeyBtn">${ic('pencil')} 自定义秘钥</button></div></div>
 <div id="adArea" data-dyn="1"><div class="empty">加载中…</div></div>`;
}

/* ===== 弹窗 ===== */
function chpassDlg(){
 modal(`<h3>${ic('lock')} 修改密码</h3>
  <label>旧密码</label><input id="o1" type="password">
  <label>重复旧密码</label><input id="o2" type="password">
  <label>新密码（至少 6 位，不能与旧密码相同）</label><input id="n1" type="password">
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">确认修改</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;const o1=$('#o1').value,o2=$('#o2').value,n1=$('#n1').value;
  if(!o1||o1!==o2)return toast('两次旧密码不一致','e');
  if(n1.length<6)return toast('新密码至少 6 位','e');
  if(n1===o1)return toast('新密码不能与旧密码相同','e');
  b.disabled=true;try{const j=await call('/chpass',{old:o1,re:o2,pass:n1});closeModal();toast(j.msg||'密码已修改');if(!ME.isRoot)ME.pass=n1;}catch(e){toast(e.message,'e');b.disabled=false;b.textContent='确认修改';}};
}
function newUserDlg(){
 modal(`<h3>${ic('plus')} 新建账号</h3>
  <label>用户名（3-20 位字母 / 数字 / 下划线）</label><input id="nu" value="">
  <label>密码（至少 6 位）</label><input id="np" value="">
  <label>权限等级</label><select id="nl"><option value="1">1 · 普通用户</option><option value="2">2 · 管理员</option></select>
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">确认创建</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;const user=$('#nu').value.trim(),pass=$('#np').value,level=Number($('#nl').value);
  if(!/^[A-Za-z0-9_]{3,20}$/.test(user))return toast('用户名格式不对','e');
  if(pass.length<6)return toast('密码至少 6 位','e');
  b.disabled=true;try{const j=await call('/admin/create',{user,pass,level});
   modal(`<h3>${ic('check')} 账号已创建</h3>
    <div class="uv"><span style="width:56px;color:var(--sub)">用户名</span><code>${esc(j.account.user)}</code></div>
    <div class="uv"><span style="width:56px;color:var(--sub)">密码</span><code>${esc(j.account.pass)}</code></div>
    <div class="uv"><span style="width:56px;color:var(--sub)">秘钥</span><code>${esc(j.account.key)}</code></div>
    <div class="uv"><span style="width:56px;color:var(--sub)">权限</span><code>${j.account.level} · ${LV[j.account.level]}</code></div>
    <div class="msg w" style="margin-top:12px">请现在截图保存。</div>
    <button class="btn" id="cpAll">${ic('copy')} 复制账号信息</button><button class="btn ghost" id="cNo2">关闭</button>`);
   $('#cpAll').onclick=()=>copy(`用户名：${j.account.user}\n密码：${j.account.pass}\n秘钥：${j.account.key}\n权限：${j.account.level} ${LV[j.account.level]}`);
   $('#cNo2').onclick=closeModal;
   loadAdmin();}catch(e){toast(e.message,'e');b.disabled=false;b.textContent='确认创建';}};
}
function roleDlg(u,cur){
 const to=cur===1?2:1;
 modal(`<h3>${ic('swap')} 修改权限</h3><div class="muted">将 <b>${esc(u)}</b> 从「${LV[cur]}」改为：</div>
  <button class="btn g" id="cYes">${to} · ${LV[to]}</button><button class="btn ghost" id="cNo" style="margin-top:10px">取消</button>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await call('/admin/setrole',{user:u,level:to});closeModal();toast(`${u} 已变为${LV[to]}，已即时生效`);loadAdmin();}catch(e){toast(e.message,'e');b.disabled=false;}};
}
function resetDlg(u){
 modal(`<h3>${ic('refresh')} 重置密码</h3><div class="muted">给 <b>${esc(u)}</b> 设置新密码</div>
  <label>新密码（至少 6 位）</label><input id="np" type="password">
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">确认重置</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;const p=$('#np').value;if(p.length<6)return toast('密码至少 6 位','e');
  b.disabled=true;try{await call('/admin/resetpass',{user:u,pass:p});closeModal();modal(`<h3>${ic('check')} 已重置</h3><div class="muted">${esc(u)} 的新密码：</div><div class="uv"><code>${esc(p)}</code><button class="mini" data-copy="${esc(p)}">复制</button></div><button class="btn ghost" id="cNo2" style="margin-top:14px">关闭</button>`);$('#cNo2').onclick=closeModal;}catch(e){toast(e.message,'e');b.disabled=false;}};
}
function delDlg(u){
 modal(`<h3>${ic('trash')} 删除账户</h3><div class="muted">删除 <b>${esc(u)}</b> 需要输入<b>该用户的密码</b>确认。</div>
  <label>${esc(u)} 的密码</label><input id="dp" type="text" autocomplete="off">
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn bad" id="cYes">确认删除</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;const p=$('#dp').value;if(!p)return toast('请输入对方密码','e');
  b.disabled=true;try{await call('/admin/deluser',{user:u,pass:p});closeModal();toast('账户已删除');loadAdmin();}catch(e){toast(e.message,'e');b.disabled=false;b.textContent='确认删除';}};
}
function customKeyDlg(){
 modal(`<h3>${ic('pencil')} 自定义秘钥</h3>
  <label>自定义段（1-20 位字母 / 数字 / 下划线）</label><input id="ck" class="mono" placeholder="MAKUR" autocomplete="off">
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">生成</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget, tag=$('#ck').value.trim();
  if(!/^[A-Za-z0-9_]{1,20}$/.test(tag))return toast('自定义段格式不对','e');
  b.disabled=true;try{const j=await call('/admin/customkey',{tag});
   modal(`<h3>${ic('check')} 秘钥已生成</h3><div class="uv"><code style="font-size:16px">${esc(j.key.code)}</code><button class="mini" data-copy="${esc(j.key.code)}">复制</button></div><button class="btn ghost" id="cNo" style="margin-top:0">关闭</button>`);
   $('#cNo').onclick=closeModal;on('[data-copy]',b=>copy(b.dataset.copy));loadAdmin();
  }catch(e){toast(e.message,'e');b.disabled=false;b.textContent='生成';}};
}
async function setKeyDlg(u,has){
 if(has){confirmBox('清除该账号的秘钥？',`将删除 <b>${esc(u)}</b> 正在使用的秘钥，账号侧同步显示「无秘钥」。`,async()=>{await call('/admin/setkey',{user:u});toast('已清除秘钥');loadAdmin();},true);return;}
 let free;try{const j=await call('/admin/keys');free=j.list.filter(k=>!k.used&&!k.bound);}catch(e){return toast(e.message,'e');}
 if(!free.length)return toast('没有未使用的秘钥，先生成一枚','w');
 modal(`<h3>${ic('key')} 设置秘钥</h3><div class="muted">给 <b>${esc(u)}</b> 分配一枚未使用的秘钥。</div>
  <label>选择秘钥</label><select id="sk">${free.map(k=>`<option value="${esc(k.id)}">${esc(k.code)}</option>`).join('')}</select>
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">确认分配</button></div>`);
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const j=await call('/admin/setkey',{user:u,id:$('#sk').value});
   modal(`<h3>${ic('check')} 秘钥已启用</h3><div class="muted">已分配给 <b>${esc(u)}</b>。</div>
    <div class="uv" style="margin-top:10px"><code style="font-size:16px">${esc(j.code)}</code><button class="mini" data-copy="${esc(j.code)}">复制</button></div>
    <button class="btn ghost" id="cNo" style="margin-top:14px">关闭</button>`);
   $('#cNo').onclick=closeModal;on('[data-copy]',b=>copy(b.dataset.copy));loadAdmin();
  }catch(e){toast(e.message,'e');b.disabled=false;b.textContent='确认分配';}};
}


/* ===== 主页门户层：椭圆轨道三球 + 齿轮 + 右状态栏 ===== */
const BALLS=[{k:'dl',n:'下载APP',i:'download'},{k:'web',n:'网页端',i:'ticket'},{k:'fb',n:'反馈',i:'megaphone'}];
const TAU=Math.PI*2;
let ballRot=0,ballAnimating=false,sideOpen=false;
const LVN=()=>LV[ME?ME.level:0];
function viewHome(){
 return '<div class="balls" id="balls">'+
  '<svg class="trail" id="trail" preserveAspectRatio="none">'+[0,1,2].map(i=>`<path class="tl" data-i="${i}" d=""/>`).join('')+'</svg>'+
  BALLS.map((b,i)=>`<div class="ball" data-b="${i}">${ic(b.i)}<em>${b.n}</em></div>`).join('')+'</div>'+
  '<div class="hfoot" id="hfoot"><span class="fdot"></span><span id="hNet">已连接</span><span class="fver" id="fver">'+esc(WEB_VER||'—')+'</span></div>';
}
/* 轨道：phi=0 为最近点（最大、最低），±120° 为远端（小、略高） */
function orbit(phi){
 const c=Math.cos(phi),far=1-c;
 return {x:ORB.ax*Math.sin(phi),y:-ORB.ay*far,s:1-.20*far,z:Math.round(10*(1-.2*far))};
}
function orbAt(i,rot){return orbit((i-rot)*TAU/3);}
function ballPos(i){const d=(i-ballRot+3)%3;return d===0?0:(d===1?1:-1);}
function applyBalls(rot){
 const c=$('#balls');if(!c)return;
 const W=c.clientWidth||320,H=c.clientHeight||300;
 document.querySelectorAll('.ball').forEach((el,i)=>{
  const o=orbAt(i,rot);
  el.style.transform=`translate(-50%,-50%) translate(${o.x}px,${o.y}px) scale(${o.s})`;
  el.style.opacity=String(.72+.28*o.s);
  el.style.zIndex=String(o.z);
  const mid=Math.abs(Math.sin((i-rot)*TAU/3))<.01&&Math.cos((i-rot)*TAU/3)>.99;
  el.classList.toggle('p0',mid);el.classList.toggle('ps',!mid);
 });
 c.dataset.w=W;c.dataset.h=H;
}
function layoutBalls(){applyBalls(ballRot);}
/* 按运动反方向抛洒粒子 */
function spawnPt(o,dx,dy){
 const c=$('#balls');if(!c)return;
 const len=Math.hypot(dx,dy)||1;
 const e=document.createElement('i');e.className='pt';
 e.style.left=(Number(c.dataset.w||320)/2+o.x)+'px';
 e.style.top=(Number(c.dataset.h||300)/2+o.y)+'px';
 e.style.setProperty('--px',(dx/len*22)+'px');
 e.style.setProperty('--py',(dy/len*22)+'px');
 c.appendChild(e);
 setTimeout(()=>e.remove(),560);
}
function easeKick(t){const c1=1.35,c3=c1+1;return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2);}
let trailSeq=0;
function drawTrail(c,pts){
 const paths=c.querySelectorAll('.tl');
 pts.forEach((arr,i)=>{
  if(arr.length<2)return;
  paths[i].setAttribute('d','M'+arr.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join(' L'));
 });
}
function rotateBalls(delta){
 if(ballAnimating)return;
 ballAnimating=true;
 const start=ballRot,DUR=560,raf=window.requestAnimationFrame||(cb=>setTimeout(cb,16));
 const tr=$('#trail');const seq=++trailSeq;
 if(tr)tr.classList.remove('fade');
 const pts=[[],[],[]];
 let prev=[0,1,2].map(i=>orbAt(i,start)),t0=0;
 const step=ts=>{
  if(page!=='home'){ballAnimating=false;return;}   /* 旋转中切页不留下残影 */
  if(!t0)t0=ts;
  const p=Math.min(1,(ts-t0)/DUR),rot=start+delta*easeKick(p);
  applyBalls(rot);
  const cur=[0,1,2].map(i=>orbAt(i,rot));
  const c=$('#balls'),W=Number(c&&c.dataset.w||320),H=Number(c&&c.dataset.h||330);
  cur.forEach((o,i)=>{
   pts[i].push([W/2+o.x,H/2+o.y]);
   spawnPt(o,prev[i].x-o.x,prev[i].y-o.y);
  });
  if(tr)drawTrail(tr,pts);
  prev=cur;
  if(p<1)raf(step);
  else{
   ballRot=(start+delta+3)%3;applyBalls(ballRot);ballAnimating=false;
   if(tr)tr.classList.add('fade');
   setTimeout(()=>{if(seq!==trailSeq||!tr)return;tr.querySelectorAll('.tl').forEach(q=>q.setAttribute('d',''));},620);
  }
 };
 raf(step);
}
function ballClick(ev){
 if(ballAnimating)return;                       /* 动画播放中操作无反馈 */
 const el=ev.currentTarget,i=Number(el.dataset.b),p=ballPos(i);
 if(p!==0){rotateBalls(p===1?1:-1);return;}       /* 右球顺时针、左球逆时针，方向对称 */
 arm2(el,()=>runBall(BALLS[i].k),ev);           /* 中间球：一次高亮、两次才运行 */
}
async function runBall(k){
 if(k==='dl'){
  if(!UP_READY)await loadUpdateTxt();
  if(!UP_READY||!APK_URL){toast('下载链接尚未就绪，请稍后重试','w');return;}
  location.href=APK_URL;return;   /* 只认仓库清单，无任何本地兜底链接 */
 }
 if(k==='web'){page='app';tab='take';sub='';render();return;}
 if(k==='fb'){
  modal(`<h3>${ic('megaphone')} 反馈</h3><div class="muted" style="line-height:1.9;margin:6px 0 12px">管理员暂未接入API<br>精力不足 请谅解</div><button class="btn ghost" id="cNo">关闭</button>`);
  $('#cNo').onclick=closeModal;
 }
}
function fillSide(){
 const a=$('#sUser'),b=$('#sLv'),lg=$('#sideLoginBtn');
 if(a)a.textContent=ME?ME.user:'无数据';
 if(b)b.textContent=String(ME?ME.level:0);
 if(lg)lg.style.display=ME?'none':'';           /* 已有账户不显示登录/注册 */
}
function fillHomeInfo(){
 const u=$('#hUser');if(u)u.innerHTML=`${ME?esc(ME.user):'无数据'} <span>${LVN()}</span>`;
 if(sideOpen)fillSide();
}
function openSide(){sideOpen=true;fillSide();$('#side').classList.add('on');$('#sideDim').classList.add('on');}
function closeSide(){if(!sideOpen)return;sideOpen=false;$('#side').classList.remove('on');$('#sideDim').classList.remove('on');}
/* 齿轮：第一次高亮并转起来，第二次划入右状态栏 */
function gearClick(ev){
 const el=$('#gearBtn');if(!el)return;
 if(sideOpen){closeSide();return;}
 arm2(el,()=>openSide(),ev,()=>el.classList.add('spinning'));
}
/* 右状态栏展示时，点击非右状态栏处即缩回（带动画） */
document.addEventListener('click',e=>{
 if(!sideOpen)return;
 const side=$('#side'),gear=$('#gearBtn');
 if(side&&side.contains(e.target))return;
 if(gear&&gear.contains(e.target))return;
 closeSide();
},true);
function bindHome(){
 const g=$('#gearBtn');if(g)g.onclick=gearClick;
 const lg=$('#sideLoginBtn');if(lg)lg.onclick=()=>{closeSide();page='auth';auth='login';render();};
 const dm=$('#sideDim');if(dm)dm.onclick=closeSide;
 document.querySelectorAll('.ball').forEach(el=>el.onclick=ballClick);
 fillHomeInfo();layoutBalls();
}

/* ===== 事件 ===== */
/* 二次点击：第一次只做边缘高光，高光常驻不会自己消失；
   只有「第二次点的是别处」才让旧高光渐隐（时长取 armFade，默认 150ms），
   第二次点它本身则渐隐并执行动作。 */
const armMap=new Map();
function fadeArm(el){
 const st=armMap.get(el);if(!st)return;
 if(st.timer)clearTimeout(st.timer);
 st.timer=null;st.armed=false;
 el.classList.remove('spinning');
 el.classList.add('fading');
 st.timer=setTimeout(()=>{el.classList.remove('armed','fading');armMap.delete(el);},armFade);
}
/* 点别处（非当前高光按钮）→ 旧高光进入渐隐；全局只保留一个高光 */
document.addEventListener('click',e=>{
 for(const [el,st] of [...armMap]){
  if(st.armed&&!el.contains(e.target))fadeArm(el);
 }
},true);
function arm2(el,fn,ev,onArm){
 if(!el||el.disabled)return;
 let st=armMap.get(el);
 if(!st){st={armed:false,timer:null};armMap.set(el,st);}
 if(!st.armed){
  if(st.timer)clearTimeout(st.timer);
  st.timer=null;st.armed=true;
  el.classList.remove('fading');el.classList.add('armed');
  if(onArm)onArm(el);
  return;
 }
 fadeArm(el);fn(el,ev);
}
function on(sel,fn){
 document.querySelectorAll(sel).forEach(el=>el.onclick=ev=>{
  const t=ev.target.closest(sel);if(!t)return;
  /* 绑定/更换这类入口单击即生效，不走危险操作的二次确认高光 */
  if(t.hasAttribute('data-now'))fn(t,ev);else arm2(t,fn,ev);
 });
}
function bindLogout(){
 on('#logoutBtn',()=>{call('/logout',{}).then(()=>{ME=null;saveMe();auth='login';tab='take';sub='';render();})
  .catch(e=>toast(e.message,'e'));});
}
/* 渐隐时间设置：只允许数字，>1000 收敛到 1000，默认 150 */
function armFadeDlg(){
 modal(`<h3>请输入渐隐时间（ms）</h3>
  <input id="armFadeIn" type="text" inputmode="numeric" autocomplete="off" placeholder="0-1000" value="${armFade}">
  <div class="row"><button class="btn ghost" id="cNo">取消</button><button class="btn ok" id="cYes">确认</button></div>`);
 const inp=$('#armFadeIn');
 inp.oninput=()=>{const c=inp.value.replace(/\D/g,'');if(c!==inp.value)inp.value=c;};
 $('#cNo').onclick=closeModal;
 $('#cYes').onclick=()=>{
  const raw=inp.value.replace(/\D/g,'');
  armFade=raw===''?150:Math.min(1000,Number(raw));
  inp.value=String(armFade);savePref();applyArmFade();closeModal();render();
 };
}
function bind(){
 on('[data-copy]',b=>copy(b.dataset.copy));
 on('#toAuthBtn',()=>{sub='auth';auth='login';render();});
 const avf=$('#avFile');if(avf)avf.onchange=async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';document.querySelectorAll('[data-avtxt]').forEach(b=>{b.disabled=false;b.textContent=b.dataset.avtxt;delete b.dataset.avtxt;});
 if(!f)return;try{toast('正在压缩图片…','w');const d=await compressAvatar(f);await avUpload(d);}catch(er){toast(er.message,'e');}};
 on('#avBtn',()=>{if(!ME){toast('请先登录','w');return;}avPick();});
 on('#avSetBtn',()=>avPick());
  on('#avDelBtn',()=>avDel());
 on('#avRefrBtn',()=>avForceRefresh());
 on('[data-avrefr]',b=>avRefreshOne(b.dataset.avrefr));
 on('[data-avdel]',b=>avDelOne(b.dataset.avdel));
 on('[data-avup]',b=>{if(typeof avPick==='function')avPick(b);});
 on('#avPullBtn',()=>avPullAll());
 if(!window.__avLongBound){window.__avLongBound=1;avBindLongPress();}
 avDrawCanvases();
 on('#pfxSetBtn',()=>pfxDlg(null,ME&&ME.prefix));
 on('#pfxDelBtn',()=>pfxDel(null));
 on('[data-pfx]',b=>pfxDlg(b.dataset.pfx,b.dataset.cur));
 on('[data-pfxdel]',b=>pfxDel(b.dataset.pfxdel));
 on('#toDetailBtn',async()=>{if(!ME||ME.level<1){toast('请先登录','w');return;}
  sub='detail';render();await meSync();if(sub==='detail')render();});
 on('#backMeBtn',()=>{sub='';render();});
 on('#passTglBtn',()=>{showPass=!showPass;render();});
 on('#vibBtn',()=>{vibOn=!vibOn;savePref();render();});
 on('#flashBtn',()=>{flashOn=!flashOn;savePref();render();});
 on('#armFadeBtn',armFadeDlg);
 on('#fontWBtn',fontWDlg);
 on('#stCopyBtn',stateCopyDlg);
 on('#stImportBtn',stateImportDlg);
 const vr=$('#volRange');if(vr)vr.oninput=e=>{vol=Number(e.target.value);savePref();const v=$('#volVal');if(v)v.textContent=vol+'%';};
 on('#takeBtn',async b=>guard(async()=>{b.disabled=true;try{const j=await call('/take',{});toast('取号成功！你是 '+j.no+' 号');await refresh();render();}catch(e){toast(e.message,'e');b.disabled=false;}}));
 on('#toggleBtn',()=>guard(async()=>{const j=await call('/admin/toggle',{});ST.open=j.open;render();},2));
 on('#nextBtn',()=>guard(async()=>{const q=ST.queue;if(!q.length)return toast('队列空了','w');
  const j=await call('/admin/next',{});modal(`<h3>${ic('megaphone')} 请 ${esc(j.ticket.user)}</h3><div class="muted">号：${esc(j.ticket.no)}</div><button class="btn ok" id="cNo">知道了</button>`);$('#cNo').onclick=closeModal;},2));
 on('#resetBtn',()=>guard(async()=>{await call('/admin/reset',{});toast('队列已清空');await refresh();render();},2));
 on('[data-done]',b=>guard(async()=>{await call('/admin/done',{no:b.dataset.done});toast('已消号');await refresh();render();},2));
 on('[data-cancel]',b=>guard(async()=>{await call('/cancel',{no:b.dataset.cancel});toast('已移出');await refresh();render();},1));
 on('[data-qdetail]',queueDetail);
 on('#chpassBtn',chpassDlg);
 bindLogout();
 on('#newUserBtn',newUserDlg);
 on('#genKeyBtn',async()=>{const j=await call('/admin/genkey',{});
  modal(`<h3>${ic('check')} 秘钥已生成</h3><div class="uv"><code style="font-size:16px">${esc(j.key.code)}</code><button class="mini" data-copy="${esc(j.key.code)}">复制</button></div><button class="btn ghost" id="cNo" style="margin-top:0">关闭</button>`);
  $('#cNo').onclick=closeModal;on('[data-copy]',b=>copy(b.dataset.copy));loadAdmin();});
 on('[data-role]',b=>roleDlg(b.dataset.role,Number(b.dataset.lv)));
 on('[data-reset]',b=>resetDlg(b.dataset.reset));
 on('[data-del]',b=>delDlg(b.dataset.del));
 on('#customKeyBtn',customKeyDlg);
 on('[data-setkey]',b=>setKeyDlg(b.dataset.setkey,b.dataset.has==='1'));
 on('[data-reissue]',async b=>{const j=await call('/admin/rekey',{user:b.dataset.reissue});
  modal(`<h3>${ic('check')} 新秘钥</h3><div class="uv"><code style="font-size:16px">${esc(j.key.code)}</code><button class="mini" data-copy="${esc(j.key.code)}">复制</button></div><button class="btn ghost" id="cNo" style="margin-top:14px">关闭</button>`);$('#cNo').onclick=closeModal;on('[data-copy]',b=>copy(b.dataset.copy));loadAdmin();});
 on('[data-delkey]',async b=>{await call('/admin/delkey',{id:b.dataset.delkey});toast('已删除');loadAdmin();});
 bindBoard();
}
let adminDrawn='',adminSeq=0,paintedView='';
async function loadAdmin(){const el=$('#adArea');if(!el)return;
 const seq=++adminSeq;
 if(!ME||ME.level<2){if(el.innerHTML!==''){el.innerHTML='';adminDrawn='';}return;}
 try{const h=await adminHTML();if(seq!==adminSeq||!el.isConnected)return;
  if(adminDrawn===h&&el.dataset.drawn==='1')return;
  patchDOM(el,h);el.dataset.drawn='1';adminDrawn=h;bind();}
 catch(e){el.innerHTML=`<div class="msg e">${esc(e.message)}</div>`;}}

/* ===================== 公告板 =====================
   扁平节点 + 两栏排布；同级按创建时间升序，左→右、上→下；分区可无限嵌套。
   管理员的加号/垃圾桶/笔记本只在有权限时出现；文本项目类似文件夹里的 txt。 */
let BOARD={nodes:[],can:false,ready:false,stale:false},bcur='',btxt=null,bEdit=false,bDraft='';
function bCan(){return !!(ME&&!ME.disabled&&ME.level>=2);}
function bNode(id){return BOARD.nodes.find(n=>n.id===id)||null;}
function bChildren(p){return BOARD.nodes.filter(n=>n.parent===p);}
function bPath(id){const out=[];let cur=id,g=0;
 while(cur&&g++<50){const n=bNode(cur);if(!n)break;out.unshift(n);cur=n.parent;}return out;}
async function loadBoard(){
 BOARD.stale=false;
   try{const j=await viewFetch('board','/board');BOARD.nodes=j.nodes||[];BOARD.can=!!j.can;BOARD.ready=true;}
 catch(e){BOARD.ready=true;toast(e.message,'e');}
 if(tab==='board')render();
}
function bCrumbs(leaf){
 const chain=bPath(bcur);let h='<div class="bcrumb"><button data-bcrumb="">公告</button>';
 chain.forEach(n=>{h+='<span class="sep">/</span><button data-bcrumb="'+esc(n.id)+'">'+esc(n.name)+'</button>';});
 if(leaf)h+='<span class="sep">/</span><em>'+esc(leaf)+'</em>';
 return h+'</div>';
}
function bitemHTML(n){
 return `<div class="bitem ${n.kind}" data-bopen="${esc(n.id)}">${ic(n.kind==='dir'?'folder':'note','bic')}
  <div class="bname">${esc(n.name)}</div><div class="bmeta">${fmt(n.at)}</div>
  ${bCan()?`<button class="bdel" data-bdel="${esc(n.id)}" aria-label="删除">${ic('trash')}</button>`:''}</div>`;
}
function viewBoard(){
 const head='<div class="card" id="bdHead" style="display:flex;align-items:center;gap:8px">'+(BOARD.ready?bCrumbs():'<div class="bcrumb">公告</div>')+ruleBtn()+'</div>';
 let grid='';
 if(!BOARD.ready)grid=loadingBox('公告');
 if(BOARD.ready){
  const list=bChildren(bcur);
  grid=list.map(bitemHTML).join('');
  if(bCan())grid+='<button class="badd" id="bdPlus">'+ic('plus')+'</button>';
  if(!list.length&&!bCan())grid='<div class="bempty" style="padding:16px 4px">暂无内容</div>';
 }
 return head+'<div class="card" id="bdGrid"><div class="bgrid">'+grid+'</div></div>';
}
function viewBText(){
 const n=bNode(btxt);
 const head='<div class="card" id="btHead" style="display:flex;align-items:center;gap:8px">'+(BOARD.ready?bCrumbs(n?n.name:''):'<div class="bcrumb">公告</div>')+ruleBtn()+'</div>';
 if(!BOARD.ready)return head+'<div class="card" id="btBody">'+loadingBox('公告内容')+'</div>';
 if(!n)return head+'<div class="card" id="btBody"><div class="bempty">项目不存在</div></div>';
 const body=bEdit?`<textarea class="bedit" id="btArea" placeholder="请输入内容">${esc(bDraft)}</textarea>`
  :(n.text?`<pre class="btext">${colorize(n.text)}</pre>`:'<div class="bempty">暂无内容</div>');
 const fab=!bCan()?'':(bEdit
  ? `<div class="bfab"><button id="btUndo" title="撤回">${ic('undo')}</button><button class="done" id="btDone" title="完成">${ic('check')}</button></div>`
  : `<div class="bfab"><button id="btNote" title="编辑">${ic('note')}</button></div>`);
 return head+'<div class="card" id="btBody">'+body+'</div>'+fab;
}
/* 单击即执行，但保留本体的 armed 高光 → 渐隐反馈，不要求点两下 */
function bOn(sel,fn){
 document.querySelectorAll(sel).forEach(el=>el.onclick=ev=>{
  const t=ev.target.closest(sel);if(!t||t.disabled)return;
  t.classList.remove('fading');t.classList.add('armed');
  if(!armMap.has(t))armMap.set(t,{armed:true,timer:null});
  fadeArm(t);fn(t,ev);
 });
}
function bdAddDlg(){
 const cur=bcur?bNode(bcur):null;
 modal(`<h3>新增</h3><div class="muted">在「${esc(cur?cur.name:'公告')}」中创建</div>
  <button class="btn g" id="baDir">创建分区</button><button class="btn ghost" id="baTxt">新增文本项目</button>
  <button class="btn ghost" id="baNo">取消</button>`);
 $('#baNo').onclick=closeModal;$('#baDir').onclick=()=>bdNameDlg('dir');$('#baTxt').onclick=()=>bdNameDlg('txt');
}
function bdNameDlg(kind){
 modal(`<h3>请输入名称</h3><input id="baName" maxlength="40" placeholder="${kind==='dir'?'分区名称':'文本项目名称'}">
  <div class="row"><button class="btn ghost" id="baNo">取消</button><button class="btn g" id="baYes">确认</button></div>`);
 const inp=$('#baName');inp.focus();$('#baNo').onclick=closeModal;
 $('#baYes').onclick=async e=>{const b=e.currentTarget,v=inp.value.trim();if(!v)return toast('请输入名称','w');
  b.disabled=true;try{await call('/board/add',{parent:bcur,kind,name:v});closeModal();await loadBoard();toast('已创建');}
  catch(err){toast(err.message,'e');b.disabled=false;}};
 inp.onkeydown=e=>{if(e.key==='Enter')$('#baYes').click();};
}
function bdNormalize(){
 if(bcur&&!bNode(bcur))bcur='';               /* 路径失效退回公告主页 */
 if(btxt&&!bNode(btxt)){btxt=null;bEdit=false;sub='';}
}
function bdDelDlg(id){
 const n=bNode(id);if(!n)return;
 confirmBox('删除','是否删除该'+(n.kind==='dir'?'分区':'文本项目')+'？',async()=>{
  await call('/board/del',{id});await loadBoard();bdNormalize();render();toast('已删除');},true);
}
function bindBoard(){
 bOn('[data-bcrumb]',b=>{bcur=b.dataset.bcrumb;sub='';btxt=null;bEdit=false;render();});
 bOn('[data-bopen]',b=>{const n=bNode(b.dataset.bopen);if(!n)return;
  if(n.kind==='dir'){bcur=n.id;sub='';render();}
  else{btxt=n.id;bDraft=n.text||'';bEdit=false;sub='btxt';render();}});
 bOn('[data-bdel]',(b,ev)=>{ev.stopPropagation();bdDelDlg(b.dataset.bdel);});
 bOn('#bdPlus',bdAddDlg);
 bOn('#btNote',()=>{const n=bNode(btxt);if(!n)return;bEdit=true;bDraft=n.text||'';render();});
 bOn('#btUndo',()=>{bEdit=false;bDraft='';render();});
 bOn('#btDone',async b=>{b.disabled=true;try{await call('/board/save',{id:btxt,text:bDraft});bEdit=false;await loadBoard();toast('已保存');}
  catch(e){toast(e.message,'e');b.disabled=false;}});
 const r=$('#bdRule');if(r)r.onclick=ruleDlg;
 const ta=$('#btArea');if(ta){ta.oninput=e=>{bDraft=e.target.value;};}
}

/* ===== 底部导航：胶囊指示器 + 逐站平移动画 ===== */
function navItems(){return (ME&&ME.level>=2)
 ?[['take','ticket','取号'],['board','megaphone','公告'],['admin','sliders','管理'],['me','user','我的']]
 :[['take','ticket','取号'],['board','megaphone','公告'],['me','user','我的']];}
let barAnimating=false;
function barIndex(items){const i=items.findIndex(x=>x[0]===tab);return i<0?0:i;}
function renderBar(){
 if(page!=='app'){const oldBar=$('#fbar');if(oldBar)oldBar.remove();return;}
 const items=navItems(),sig=items.map(x=>x[0]).join(',');
 let b=$('#fbar');
 if(b&&b.dataset.sig!==sig){b.remove();b=null;}
 if(!b){
  b=document.createElement('div');b.className='fbar';b.id='fbar';b.dataset.sig=sig;
  b.innerHTML='<div class="fbind" id="fbind"></div>'+items.map(([k,i,n])=>`<button class="fb" data-t="${k}"><i>${ic(i)}</i><span>${n}</span></button>`).join('');
  const ind=b.querySelector('#fbind');
  ind.style.width=`calc((100% - 12px) / ${items.length})`;
  ind.style.transition='none';ind.style.transform=`translateX(${barIndex(items)*100}%)`;
  b.onclick=e=>{
   const x=e.target.closest('[data-t]');if(!x)return;
   const k=x.dataset.t;if(k===tab)return;
   const from=barIndex(items),to=items.findIndex(i=>i[0]===k);
   tab=k;sub='';barAnimating=true;render();
   glide(from,to).then(()=>{barAnimating=false;barPos=null;snapBar();});
  };
  document.body.appendChild(b);
  barPos=barIndex(items)*100;
 }
 b.querySelectorAll('.fb').forEach(el=>el.classList.toggle('a',el.dataset.t===tab));
}
let barPos=null;
function snapBar(){
 if(barAnimating)return;
 const ind=$('#fbind');if(!ind)return;
 const x=barIndex(navItems())*100;
 if(barPos===x)return;barPos=x;
 ind.style.transition='none';ind.style.transform=`translateX(${x}%)`;
}
async function glide(from,to){
 const ind=$('#fbind');if(!ind)return;
 ind.style.willChange='transform';
 let cur=from;const step=to>from?1:-1;
 /* 起手先落一帧，避免 transform 从 none 直接跳到首站 */
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 while(cur!==to){
  await new Promise(r=>{
   ind.style.transition='transform .26s var(--ease)';
   ind.style.transform=`translateX(${(cur+step)*100}%)`;
   setTimeout(r,275);
  });
  cur+=step;
 }
}

/* 内容区宽度换算：fixed 层与 720px 内容列对齐 */
let ORB={ax:104,ay:46};
function alignFixed(){
 /* 统一用布局视口 clientWidth：与 zoom 后的 CSS px 同一坐标系，不混用 innerWidth */
 const vw=document.documentElement.clientWidth||window.innerWidth||360;
 const fs=(typeof fontScale==='function')?fontScale():1;
 /* fixed 层已改用与 body 同款的 max-width:--fw + margin:auto，
    不再按 clientWidth 换算 px，避开 WebView 上 zoom 不改变 clientWidth 的差异 */
 const cw=Math.max(1,Math.min(vw,720/fs));
 ORB.ax=Math.min(104,Math.max(60,(cw-28)/2-52));
 if(page==='home')layoutBalls();
}
/* ===== 启动 ===== */
async function refresh(){try{const j=await call('/status');ST=Object.assign({},j,{__net:1});}catch(e){/* 保留上一帧画面，是否断网由连续失败计数决定 */}}
let netFail=0,netDown=false,loopTimer=null;
const T_NORMAL=5000,T_RECHECK=3000,T_DOWN=8000;
function netTip(txt){const ob=document.getElementById('offlineBar');if(ob)ob.style.display=txt?'block':'none';document.body.classList.toggle('netoff',!!txt);
 const hf=$('#hfoot'),hn=$('#hNet');if(hf)hf.classList.toggle('down',!!txt);if(hn)hn.textContent=txt||'已连接';let d=document.querySelector('#netTip');if(!txt){if(d)d.remove();return;}if(!d){d=document.createElement('div');d.id='netTip';d.className='msg w';d.style.cssText='position:fixed;left:14px;right:14px;top:calc(env(safe-area-inset-top) + 10px);z-index:99;margin:0';document.body.appendChild(d);}d.textContent=txt;}
function saveMe(){try{ME?sessionStorage.setItem('me',JSON.stringify(ME)):sessionStorage.removeItem('me');}catch(e){}}
function loadMe(){try{const v=sessionStorage.getItem('me');return v?JSON.parse(v):null;}catch(e){return null;}}
function pillState(net){applyPill('pill '+(net==='fail'?'off':(ST.open?'on':'off')),
 net==='fail'?'网络已断开':net==='ing'?'连接中…':ST.open?'正在取号':'暂停取号');}
function showNetDown(){
 netDown=true;ST=Object.assign({},ST,{__net:false});
 pillState('fail');netTip('网络已断开 · 界面与登录状态已本地保留');setPill();
}
function hideNetDown(){netDown=false;netTip('');pillState('ok');}
/* 只做一次验证，返回成败；不在这里改画面 */
async function bootSilent(){const cache=loadMe();if(cache&&!ME)ME=cache;
   try{const j=await call('/status');ST=Object.assign({},ST,j,{__net:1});viewDone('status',j);
  const srv=(j&&j.auth&&j.auth.user)?j.auth:null;
  if(!srv){if(ME){ME=null;saveMe();BOARD.can=false;BOARD.stale=true;render();}return true;}
  const same=ME&&ME.user===srv.user&&ME.level===srv.level&&ME.isRoot===srv.isRoot&&ME.disabled===srv.disabled&&(ME.ver||1)===(srv.ver||1)&&Number(ME.avatarAt||0)===Number(srv.avatarAt||0);
  if(!same){ME=srv;saveMe();BOARD.stale=true;render();}
  return true;
 }catch(e){return false;}}
/* 基线 5s 验证一次；连续 2 次失败才切换画面。
   第 1 次失败：3s 后立刻复核；确认断网后：8s 间隔持续探测；恢复成功即回到 5s。 */
async function verifyOnce(){
 const ok=await bootSilent();
 if(ok){
  const wasDown=netDown;netFail=0;
  if(wasDown)hideNetDown();
  await refresh();await checkSignals();
  if(wasDown){render();return true;}
  if(ME&&!ME.disabled&&!$('#mask')){
   if(tab==='take')render();
   else if(tab==='admin'&&ME.level>=2)loadAdmin();
  }
  return true;
 }
 netFail++;
 if(netFail>=2&&!netDown)showNetDown();
 return false;
}
function nextDelay(ok){return ok?T_NORMAL:(netFail===1?T_RECHECK:T_DOWN);}
async function loop(){
 let ok=false;try{ok=await verifyOnce();}catch(e){}
 loopTimer=setTimeout(loop,nextDelay(ok));
}
/* 绘制：只有目标 HTML 真正变化才重建 #app。
   轮询每 5 秒回来一次也不再整页重放 cardIn 入场动画，
   焦点、滚动位置、退出按钮的 3 秒计时态都不会被冲掉。 */
/* ===== 局部绘制：逐节点比对，只改真正变化的部分 =====
   不整块 innerHTML 重建 → 卡片入场动画不重放、焦点/滚动/高光态全保留。*/
let drawnHTML='';
function syncAttrs(x,y){
 const clsOf=e=>(e.getAttribute('class')||'').split(/\s+/).filter(Boolean);
 for(const at of [...x.attributes])if(!y.hasAttribute(at.name))x.removeAttribute(at.name);
 for(const at of [...y.attributes]){
  if(at.name==='class'){
   const want=clsOf(y);                       /* 以目标类名为准，不再只增不减 */
   for(const c of clsOf(x))if((c==='armed'||c==='fading')&&!want.includes(c))want.push(c);
   if(clsOf(x).join(' ')!==want.join(' '))x.setAttribute('class',want.join(' '));
  }else if(at.name==='value'&&x.tagName==='INPUT'&&document.activeElement===x){/* 不打断输入 */}
  else if(x.getAttribute(at.name)!==at.value)x.setAttribute(at.name,at.value);
 }
}
function syncChildren(a,b){
 const ac=[...a.childNodes],bc=[...b.childNodes],n=Math.max(ac.length,bc.length);
 for(let i=0;i<n;i++){
  const x=ac[i],y=bc[i];
  if(!y){if(x)a.removeChild(x);continue;}
  if(!x){a.appendChild(y.cloneNode(true));continue;}
  if(x.nodeType!==y.nodeType){a.replaceChild(y.cloneNode(true),x);continue;}
  if(x.nodeType===3){if(x.nodeValue!==y.nodeValue)x.nodeValue=y.nodeValue;continue;}
  if(x.nodeType!==1)continue;
  if(x.tagName!==y.tagName){a.replaceChild(y.cloneNode(true),x);continue;}
  syncAttrs(x,y);
  if(x.dataset.dyn!==undefined)continue;  /* 动态区由 loadAdmin 独占，tab 比对不碰它 */
  syncChildren(x,y);
 }
}
function patchDOM(root,html){
 const tmp=document.createElement('div');tmp.innerHTML=html;
 syncChildren(root,tmp);
}
function paint(html,after){
 const app=$('#app');
 const v=page+':'+tab+':'+sub;
 if(paintedView!==v){          /* 换页：整块重建，绝不复用上一页节点 */
  paintedView=v;adminSeq++;drawnHTML='';adminDrawn='';
  app.innerHTML=html;
  app.dataset.drawn='1';drawnHTML=html;
  if(after)after();
 }else if(drawnHTML!==html||app.dataset.drawn!=='1'){
  const act=document.activeElement;
  const typing=act&&app.contains(act)&&/^(INPUT|SELECT|TEXTAREA)$/.test(act.tagName);
  if(!(app.dataset.drawn==='1'&&typing)){
   patchDOM(app,html);
   app.dataset.drawn='1';drawnHTML=html;
   if(after)after();
  }
 }
 renderBar();if(!barAnimating)snapBar();
}
async function render(){
 setPill();
 alignFixed();
 document.body.classList.toggle('withbar',page==='app');
 document.body.classList.toggle('home',page==='home');
 const isHome=(page==='home');
 const ht=$('#hometop'),ah=$('#ahd');
 if(ht)ht.style.display=isHome?'flex':'none';
 if(ah)ah.style.display=isHome?'none':'flex';
 if(isHome)fillHomeInfo();
 if(page==='home'){paint(viewHome(),bindHome);return;}
 if(page==='auth'){paint(viewAuth(),bindAuth);return;}
 if(ME&&ME.disabled){paint('<div class="card"><div class="msg e">账号已被禁用，请联系管理员</div></div>');return;}
 if(sub==='auth'&&tab==='me'){paint(viewAuth(),bindAuth);return;}
 if(sub==='detail'&&tab==='me'){
  if(!ME||ME.level<1){sub='';toast('请先登录','w');paint(viewMe(),bind);}
  else paint(viewDetail(),bind);
  return;
 }
 if(tab==='admin'&&ME&&ME.level>=2){paint(viewAdmin(),()=>{bind();loadAdmin();if(!AVADMIN.ready)loadAvatarAdmin();});return;}
 if(tab==='board'){
  if(BOARD.stale||!BOARD.ready){BOARD.stale=false;loadBoard();}
  paint(sub==='btxt'?viewBText():viewBoard(),bind);return;
 }
 paint(tab==='take'?viewTake():viewMe(),bind);
}
$('#homeBtn').onclick=()=>{closeSide();page='home';render();};
window.addEventListener('resize',alignFixed);
(async()=>{
 loadCaps();
 avatarBoot();   /* 每次进入 APP 请求一次头像并缓存 */
 loadUpdateTxt();
 const ok=await verifyOnce();syncByFp();syncStateCloud();avatarBoot();   /* ME 由 /status 重建后补一次 */render();
 loopTimer=setTimeout(loop,nextDelay(ok));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncByFp();syncStateCloud();clearTimeout(loopTimer);avatarBoot();loop();}});})();
</script>
<script>
/* 更新适配：网页端同源按变体取包，两 APK 共用 version/minCode，不互相串包 */
window.__hostPickUpdate=function(mf){
 var v=window.__APP_VARIANT||'full', full=v!=='queue';
 var sha=full?(mf.apkFullSha256||mf.apkSha256):(mf.apkQueueSha256||mf.apkSha256);
 var url=full?(mf.apkFullUrl||mf.url):(mf.apkQueueUrl||mf.url);
 var size=full?(mf.apkFullSize||mf.apkSize):(mf.apkQueueSize||mf.apkSize);
 if(mf.variant&&mf.variant!=='both'&&mf.variant!==v)return{ok:false,why:'variant mismatch'};
 return{ok:true,variant:v,version:mf.version,minCode:mf.minCode,sha:sha,url:url,size:size,sharedVersion:true};
};
</script>
<script>
/* ===== 全局 i18n 运行时 2.21.132 =====
   中文 → 5 语言（zh / en / ja / ko / ru）最长匹配替换，覆盖主体全部文本；
   原始文本存在 WeakMap，切回中文还原；MutationObserver 扛住 paint() 重绘。 */
(function () {
  'use strict';
  var L = ['zh', 'en', 'ja', 'ko', 'ru'];
  var D = {"en": {"点「去获取权限」允许「显示在其他应用上层」": "Tap Get permission, allow Display over other apps", "运行代码请在 Terminal 输入命令": "Run code by typing a command in Terminal", "仅识别表内 30 色；其余按字面显示": "Only the 30 listed colors; others shown literally", "整份覆盖本端所有可改动设置值": "Overwrites every local setting", "重开应用后悬浮球即可显示在": "After restart the ball shows in", "服务端尚未开放删除他人头像": "Cannot delete others avatars", "包含本端所有可改动的设置值": "Contains every local setting", "请到「我的」页点更换头像": "Change avatar in Mine", "请在「我的」页点更换头像": "Change avatar in Mine", "忘记密码可联系管理员查询": "Ask an admin if you forgot your password", "界面与登录状态已本地保留": "UI and login kept locally", "当前版本不支持系统悬浮窗": "System overlay not supported", "含本端所有可改动的设置值": "Contains every local setting", "账号侧同步显示「无秘钥」": "Account shows \"No key\"", "新密码不能与旧密码相同": "New password must differ", "拖动悬浮球到想要的位置": "Drag the ball where you want it", "当前版本不支持内置下载": "Built-in download unsupported", "分配一枚未使用的秘钥": "Assign an unused key", "悬浮球仅在应用内显示": "Ball shows in-app only", "松手后按当前模式吸附": "Snaps on release", "当前运行环境版本过低": "Runtime too old", "当前环境不支持该能力": "Not supported here", "当前版本不支持热更新": "Hot update unsupported", "需开启边缘模式才生效": "Needs edge mode", "点下面按钮取一个号": "Tap the button below to take a number", "新密码至少 6 位": "New password needs 6+ chars", "字体已按比例缩放至": "Font scaled to", "特殊元素按比例缩放": "Special elements scale too", "悬浮球侧边隐藏深度": "Edge hiding depth", "未获取到最新版清单": "No update manifest", "当前版本不支持提交": "Submit unsupported", "当前版本不支持清理": "Cleanup unsupported", "请填写用户名和密码": "Enter username and password", "状态码无效或已损坏": "Invalid state code", "清除该账号的秘钥？": "Clear this account's key?", "点击取号加入队列": "Tap to join the queue", "我的-设置-语言": "Mine · Settings · Language", "Terminal": "Terminal", "密码至少 6 位": "Password needs 6+ chars", "不能与旧密码相同": "Must differ from old", "两次旧密码不一致": "Old passwords do not match", "请进入我的-登录": "Go to Mine · Log in", "没有未使用的秘钥": "No unused keys", "悬浮球位置已保存": "Ball position saved", "收起与展开悬浮球": "Collapse / expand ball", "正在读取更新清单": "Reading update manifest", "未获取到下载链接": "No download link", "缓存安装包已删除": "Cached APK deleted", "无法打开安装界面": "Cannot open installer", "当前无需整包更新": "No full update needed", "填充资源已是最新": "Fill resources up to date", "服务端无有效文件": "No valid files on server", "编码块数据不完整": "Chunk incomplete", "你已经被移出队列": "You were removed from queue", "是否提示管理员？": "Notify admin?", "自定义段格式不对": "Bad custom segment", "取号成功！你是": "Ticket taken · No.", "请选择一张图片": "Pick an image", "用户名格式不对": "Invalid username", "需要管理员权限": "Admin required", "正在使用的秘钥": "Key in use", "中文算 1 字": "1 char per CJK char", "请输入渐隐时间": "Enter fade time", "悬浮球收起时间": "Ball collapse time", "悬浮球渐隐时间": "Ball fade time", "正在连接下载源": "Connecting to source", "等待下载源响应": "Waiting for source", "请覆盖安装新版": "Please install the new build over this one", "当前无需热更新": "No hot update needed", "填充资源已就绪": "Fill resources ready", "填充资源已生效": "Fill resources applied", "请输入对方密码": "Enter the other user's password", "按 ts 裁决": "By timestamp", "已切到极速检测": "Switched to fast scan", "已切到精细检测": "Switched to fine scan", "结构校验未通过": "Structure check failed", "未读取到新文件": "No new file read", "服务端图片合法": "Server image valid", "点「立即生效」": "Tap Apply now", "点上面生成一个": "Tap above to generate one", "已拉取文本文件": "Text file fetched", "自身已是最新版": "Already latest", "自身不是最新版": "Not latest", "发现不一样写入": "diff → write", "外；授权前仅在": "outside; before permission only in", "避免误消新队首": "Avoid clearing the new head", "但本机未能渲染": "but this device could not render", "颜色支持中文名": "Colors accept Chinese names", "当前暂停取号": "Queue is paused", "已经轮到你喽": "It's your turn", "当前排队人数": "People waiting", "头像数据损坏": "Avatar data corrupt", "头像未被接受": "Avatar rejected", "至少 6 位": "6+ chars", "账号已被禁用": "Account disabled", "请联系管理员": "Contact an admin", "高光渐隐时间": "Glow fade", "悬浮球透明度": "Ball opacity", "正在验证隧道": "Verifying tunnel", "当前无需确认": "Nothing to confirm", "正在对比资源": "Comparing resources", "正在拉取文件": "Fetching files", "文本格式无效": "Invalid text format", "返回格式错误": "Bad response", "状态码已导入": "State code imported", "资源对比完成": "Resource diff done", "差异部署完成": "Diff applied", "资源替换失败": "Resource replace failed", "资源盘点失败": "Resource scan failed", "未获取到文件": "No file fetched", "无有效编码块": "No valid chunk", "画布解码失败": "Canvas decode failed", "画布均未渲染": "No canvas rendered", "公告显示规则": "Notice rules", "新增文本项目": "Add text item", "暂无下属账号": "No sub-accounts", "你已经被消号": "Your ticket was cleared", "已提示管理员": "Admin notified", "该用户的密码": "user's password", "当前版本可在": "Available in", "目录手动安装": "folder · manual install", "是否消号？": "Clear this ticket?", "队列已清空": "Queue cleared", "当前队列号": "Current ticket", "APP文件": "App files", "网页端文件": "Web-side files", "应用端文件": "App-side files", "账户已删除": "Account deleted", "头像已保存": "Avatar saved", "头像已删除": "Avatar deleted", "头像已刷新": "Avatar refreshed", "头像已清除": "Avatar cleared", "头像已生效": "Avatar applied", "当前无头像": "No avatar", "请重新上传": "Please re-upload", "密码已修改": "Password changed", "注册并进入": "Sign up & enter", "秘钥已生成": "Key generated", "秘钥已启用": "Key enabled", "已清除秘钥": "Key cleared", "自定义秘钥": "Custom key", "还没有秘钥": "No keys yet", "前缀已设置": "Prefix set", "前缀已清除": "Prefix cleared", "按比例缩放": "Scale proportionally", "悬浮球半径": "Ball radius", "已是最新版": "Up to date", "请先热更新": "Hot-update first", "网络已断开": "Offline", "后端未连接": "Backend offline", "请稍后重试": "Please retry", "请完整填写": "Fill all fields", "请输入名称": "Enter a name", "当前状态码": "Current state code", "导入状态码": "Import state code", "已即时生效": "Applied instantly", "对比 新版": "vs. new", "未选择图片": "No image picked", "尾部被截断": "Truncated tail", "画布解码中": "Canvas decoding", "缓存未渲染": "Cache not rendered", "项目不存在": "Item not found", "还没人排队": "Nobody in queue", "提示管理员": "Notify admin", "的叫号反馈": "call feedback", "请长按选中": "Long-press to select", "点「关闭」": "Tap Close", "点「确认」": "Tap Confirm", "是否删除该": "Delete this", "待改服务端": "Server-side pending", "做逐行自检": "Line self-check", "已重新拉取": "Refetched", "无逐行差异": "No line diff", "文字规范化": "Text normalization", "取号排队": "Ticket Queue", "立即取号": "Take a number", "开启取号": "Open queue", "关闭取号": "Close queue", "暂停取号": "Queue paused", "排队列表": "Queue list", "叫下一个": "Call next", "确认消号": "Confirm clear", "移出队列": "Leave queue", "清空队列": "Clear queue", "队列空了": "Queue is empty", "网页文件": "Web files", "数据文件": "Data files", "命令历史": "History", "新建账号": "New account", "创建账户": "Create account", "创建分区": "Create section", "创建文档": "Create document", "确认创建": "Confirm create", "确认删除": "Confirm delete", "删除账户": "Delete account", "重新拉取": "Refetch", "拉取文件": "Fetch files", "上传头像": "Upload avatar", "头像管理": "Avatars", "暂无头像": "No avatars", "大图预览": "Large preview", "预览失败": "Preview failed", "修改密码": "Change password", "重置密码": "Reset password", "确认重置": "Confirm reset", "权限等级": "Role", "修改权限": "Change role", "普通用户": "User", "退出登录": "Log out", "请先登录": "Please log in first", "秘钥管理": "Keys", "秘钥队列": "Key queue", "生成秘钥": "Generate key", "设置秘钥": "Set key", "选择秘钥": "Pick a key", "确认分配": "Confirm assign", "已分配给": "Assigned to", "复制失败": "Copy failed", "修改前缀": "Edit prefix", "设置前缀": "Set prefix", "清除前缀": "Clear prefix", "字体大小": "Font size", "音量大小": "Volume", "震动开关": "Vibration", "页面闪烁": "Screen flash", "运行模式": "Mode", "当前版本": "Current version", "目标版本": "Target version", "版本详情": "Version details", "页面资源": "Page resources", "检查版本": "Check update", "自检完成": "Self-check done", "检查中…": "Checking…", "检查失败": "Check failed", "隧道验证": "Tunnel check", "开始下载": "Start download", "下载进程": "Download", "下载失败": "Download failed", "平均速度": "Average speed", "可热更新": "Hot-updatable", "正在拉取": "Fetching", "正在取号": "Taking a number", "加载中…": "Loading…", "连接中…": "Connecting…", "请求失败": "Request failed", "需要输入": "Input required", "导出数据": "Export data", "导入数据": "Import data", "文件路径": "File path", "无需覆盖": "No overwrite needed", "当前文件": "Current file", "逐帧逐行": "Frame by frame, line by line", "仅看差异": "Diff only", "显示全部": "Show all", "极速检测": "Fast scan", "精细检测": "Fine scan", "哈希验证": "Hash check", "未获取到": "Not fetched:", "选择失败": "Pick failed", "选择超时": "Pick timed out", "上传中…": "Uploading…", "上传失败": "Upload failed", "数据损坏": "Data corrupt", "字节过短": "Too short", "未知格式": "Unknown format", "公告内容": "Notice text", "文本项目": "Text item", "暂无内容": "No content", "尚未取号": "No ticket yet", "账号管理": "Accounts", "数据管理": "Data", "队列顺序": "Queue order", "的新密码": "'s new password", "」中创建": "\" create", "已经收到": "Received", "确认修改": "Confirm change", "逐行自检": "Line-by-line self-check", "填充资源": "Fill resources", "自定义段": "Custom segment", "没有 {": "No {", "网页没有": "Page has no", "排队中": "Waiting", "人在排": "in queue", "控制台": "Console", "网页端": "Web side", "应用端": "App side", "输入行": "Command", "已保存": "Saved", "知道了": "Got it", "已刷新": "Refreshed", "用户名": "Username", "旧密码": "Old password", "新密码": "New password", "管理员": "Admin", "已启用": "Enabled", "未启用": "Disabled", "已使用": "Used", "未使用": "Unused", "已复制": "Copied", "改前缀": "Edit prefix", "清前缀": "Clear prefix", "加前缀": "Add prefix", "填宽度": "Set width", "悬浮球": "Floating ball", "已获取": "Granted", "未获取": "Not granted", "版本号": "Version", "热更新": "Hot update", "请重试": "Retry", "请输入": "Enter", "已覆盖": "Overwritten", "未覆盖": "Not overwritten", "无差异": "No difference", "文件级": "File level", "仍损坏": "Still corrupt", "已取号": "Ticket taken", "未取号": "No ticket", "已消号": "Cleared", "已移出": "Removed", "已等待": "Waited", "个文件": "files", "个失败": "failed", "下划线": "underscore", "操作人": "Operator", "叫号人": "Caller", "我的号": "My ticket", "已提醒": "Reminded", "的头像": "'s avatar", "的密码": "'s password", "将删除": "Will delete", "」改为": "\" to", "已创建": "Created", "已删除": "Deleted", "已拉取": "Fetched", "已重置": "Reset", "已清除": "Cleared", "已变为": "Changed to", "内拖动": "drag inside", "内可用": "available in", "已切到": "Switched to", "能显示": "can display", "取号": "Take a number", "消号": "Clear ticket", "移除": "Remove", "我的": "Mine", "设置": "Settings", "语言": "Language", "公告": "Notice", "管理": "Manage", "输出": "Output", "发送": "Send", "清屏": "Clear", "编辑": "Edit", "保存": "Save", "添加": "Add", "排查": "Inspect", "创建": "Create", "取消": "Cancel", "关闭": "Close", "确认": "Confirm", "确定": "OK", "详情": "Details", "返回": "Back", "删除": "Delete", "刷新": "Refresh", "密码": "Password", "权限": "Permission", "访客": "Guest", "登录": "Log in", "注册": "Sign up", "退出": "Exit", "秘钥": "Key", "生成": "Generate", "复制": "Copy", "前缀": "Prefix", "字符": "chars", "标准": "Standard", "自检": "Self-check", "导入": "Import", "导出": "Export", "口令": "Passphrase", "差异": "Difference", "缓存": "Cache", "新增": "Add", "分区": "Section", "分钟": "min", "当前": "Current", "目标": "Target", "实际": "Actual", "完整": "Full", "范围": "Range", "数字": "Number", "示例": "Example", "默认": "Default", "通过": "Pass", "更新": "Update", "内容": "Content", "提示": "Tip", "账户": "Account", "在「": "in \"", "从「": "from \"", "只有": "Only", "稍后": "Later", "暂不": "Not now", "可在": "in", "清理": "Cleanup", "翻译": "Translate", "缺少": "Missing", "请到": "Please go to", "声明": "Declared", "秒": "s", "位": "#", "第": "#", "号": "", "中": "in", "项": "items", "行": "lines", "分": "min", "将": "Will", "给": "to", "需": "Needs", "请": "Please"}, "ja": {"点「去获取权限」允许「显示在其他应用上层」": "「権限を取得」で「他のアプリの上に表示」を許可", "运行代码请在 Terminal 输入命令": "コード実行は Terminal にコマンドを入力", "仅识别表内 30 色；其余按字面显示": "表内の 30 色のみ、他は字面通り", "整份覆盖本端所有可改动设置值": "本端の全設定を上書き", "重开应用后悬浮球即可显示在": "再起動後にボールが表示:", "服务端尚未开放删除他人头像": "他人のアバター削除は未開放", "包含本端所有可改动的设置值": "本端の全設定値を含む", "请到「我的」页点更换头像": "「マイページ」でアバターを変更", "请在「我的」页点更换头像": "「マイページ」でアバターを変更", "忘记密码可联系管理员查询": "忘れた場合は管理者へ", "界面与登录状态已本地保留": "画面とログイン状態を本地保存", "当前版本不支持系统悬浮窗": "システムオーバーレイ非対応", "含本端所有可改动的设置值": "本端の全設定値を含む", "账号侧同步显示「无秘钥」": "アカウント側は「秘鍵なし」", "新密码不能与旧密码相同": "新パスワードは旧と別に", "拖动悬浮球到想要的位置": "ボールを好きな位置へドラッグ", "当前版本不支持内置下载": "内蔵 DL 非対応", "分配一枚未使用的秘钥": "未使用の秘鍵を割り当てる", "悬浮球仅在应用内显示": "ボールはアプリ内のみ", "松手后按当前模式吸附": "離すとモードに従い吸着", "当前运行环境版本过低": "実行環境が古すぎます", "当前环境不支持该能力": "この環境では非対応", "当前版本不支持热更新": "ホット更新非対応", "需开启边缘模式才生效": "エッジモードが必要", "点下面按钮取一个号": "下のボタンで番号を取る", "新密码至少 6 位": "新パスワードは 6 文字以上", "字体已按比例缩放至": "文字を拡大縮小:", "特殊元素按比例缩放": "特殊要素も比率で拡大縮小", "悬浮球侧边隐藏深度": "端の隠れ深さ", "未获取到最新版清单": "最新リストがありません", "当前版本不支持提交": "送信非対応", "当前版本不支持清理": "クリーンアップ非対応", "请填写用户名和密码": "ユーザー名とパスワードを入力", "状态码无效或已损坏": "状態コードが壊れています", "清除该账号的秘钥？": "このアカウントの秘鍵を消去？", "点击取号加入队列": "タップで待ちに参加", "我的-设置-语言": "マイ・設定・言語", "Terminal": "Terminal", "密码至少 6 位": "パスワードは 6 文字以上", "不能与旧密码相同": "旧パスワードと別に", "两次旧密码不一致": "旧パスワードが一致しません", "请进入我的-登录": "「マイ・ログイン」へ", "没有未使用的秘钥": "未使用の秘鍵がありません", "悬浮球位置已保存": "ボール位置を保存", "收起与展开悬浮球": "ボールの収納と展開", "正在读取更新清单": "更新リストを読込中", "未获取到下载链接": "DL リンクがありません", "缓存安装包已删除": "キャッシュ APK を削除", "无法打开安装界面": "インストール画面を開けません", "当前无需整包更新": "全体更新は不要", "填充资源已是最新": "填充リソースは最新", "服务端无有效文件": "サーバーに有効ファイルなし", "编码块数据不完整": "チャンクデータ不完全", "你已经被移出队列": "待ちから外されました", "是否提示管理员？": "管理者に通知しますか？", "自定义段格式不对": "カスタムセグメント形式不正", "取号成功！你是": "受付完了、", "请选择一张图片": "画像を選んでください", "用户名格式不对": "ユーザー名の形式が不正", "需要管理员权限": "管理者権限が必要", "正在使用的秘钥": "使用中の秘鍵", "中文算 1 字": "日本語 1 文字 = 1", "请输入渐隐时间": "減衰時間を入力", "悬浮球收起时间": "ボール収納時間", "悬浮球渐隐时间": "ボール減衰時間", "正在连接下载源": "ダウンロード元へ接続中", "等待下载源响应": "ダウンロード元の応答待ち", "请覆盖安装新版": "新版を上書きインストール", "当前无需热更新": "ホット更新は不要", "填充资源已就绪": "填充リソース準備完了", "填充资源已生效": "填充リソースが反映", "请输入对方密码": "相手のパスワードを入力", "按 ts 裁决": "ts で判定", "已切到极速检测": "高速検出に切替", "已切到精细检测": "精密検出に切替", "结构校验未通过": "構造検証に失敗", "未读取到新文件": "新ファイルを読めません", "服务端图片合法": "サーバー画像は有効", "点「立即生效」": "「すぐ反映」をタップ", "点上面生成一个": "上で生成", "已拉取文本文件": "テキストファイル取得", "自身已是最新版": "自身が最新版", "自身不是最新版": "自身が最新版でない", "发现不一样写入": "差分を書き込み", "外；授权前仅在": "外；許可前は", "避免误消新队首": "新しい先頭の誤消去を防ぐ", "但本机未能渲染": "ただし本機で描画できず", "颜色支持中文名": "色は中国語名可", "当前暂停取号": "現在受付停止中", "已经轮到你喽": "お番が来ました", "当前排队人数": "待ち人数", "头像数据损坏": "アバターデータが壊れています", "头像未被接受": "アバターが受理されませんでした", "至少 6 位": "6 文字以上", "账号已被禁用": "アカウントが無効です", "请联系管理员": "管理者に連絡してください", "高光渐隐时间": "ハイライト減衰", "悬浮球透明度": "ボール透明度", "正在验证隧道": "トンネルを検証中", "当前无需确认": "確認は不要", "正在对比资源": "リソース比較中", "正在拉取文件": "ファイル取得中", "文本格式无效": "テキスト形式が不正", "返回格式错误": "応答形式エラー", "状态码已导入": "状態コードを导入しました", "资源对比完成": "リソース比較完了", "差异部署完成": "差分を配布しました", "资源替换失败": "リソース置換失敗", "资源盘点失败": "リソース棚卸し失敗", "未获取到文件": "ファイルを取得できません", "无有效编码块": "有効なチャンクなし", "画布解码失败": "キャンバス復号失敗", "画布均未渲染": "キャンバス未描画", "公告显示规则": "お知らせ表示ルール", "新增文本项目": "テキスト項目を追加", "暂无下属账号": "下属アカウントなし", "你已经被消号": "あなたの番号が完了しました", "已提示管理员": "管理者に通知済み", "该用户的密码": "このユーザーのパスワード", "当前版本可在": "現在のバージョンで可", "目录手动安装": "ディレクトリから手動インストール", "是否消号？": "この番号を完了にしますか？", "队列已清空": "待ちをクリアしました", "当前队列号": "現在の番号", "APP文件": "APPファイル", "网页端文件": "ウェブ側ファイル", "应用端文件": "アプリ側ファイル", "账户已删除": "アカウントを削除しました", "头像已保存": "アバターを保存しました", "头像已删除": "アバターを削除しました", "头像已刷新": "アバターを更新しました", "头像已清除": "アバターを消去しました", "头像已生效": "アバターが反映されました", "当前无头像": "アバターなし", "请重新上传": "再アップロードしてください", "密码已修改": "パスワードを変更しました", "注册并进入": "登録して入る", "秘钥已生成": "秘鍵を生成しました", "秘钥已启用": "秘鍵が有効", "已清除秘钥": "秘鍵を消去しました", "自定义秘钥": "カスタム秘鍵", "还没有秘钥": "秘鍵がまだありません", "前缀已设置": "接頭辞を設定しました", "前缀已清除": "接頭辞を消去しました", "按比例缩放": "比率で拡大縮小", "悬浮球半径": "ボール半径", "已是最新版": "最新版です", "请先热更新": "先にホット更新", "网络已断开": "ネットワーク切断", "后端未连接": "サーバー未接続", "请稍后重试": "少し後で再試行", "请完整填写": "すべて入力してください", "请输入名称": "名前を入力", "当前状态码": "現在の状態コード", "导入状态码": "状態コードを导入", "已即时生效": "即時反映", "对比 新版": "新版と比較", "未选择图片": "画像が選ばれていません", "尾部被截断": "末尾が切り詰め", "画布解码中": "キャンバス復号中", "缓存未渲染": "キャッシュ未描画", "项目不存在": "項目がありません", "还没人排队": "待ちはいません", "提示管理员": "管理者に通知", "的叫号反馈": "呼び出しフィードバック", "请长按选中": "長押しで選択", "点「关闭」": "「閉じる」をタップ", "点「确认」": "「確認」をタップ", "是否删除该": "これを削除しますか", "待改服务端": "サーバー側対応待ち", "做逐行自检": "行ごと自己診断", "已重新拉取": "再取得しました", "无逐行差异": "行差分なし", "文字规范化": "テキスト正規化", "取号排队": "番号待ち", "立即取号": "すぐに番号を取る", "开启取号": "受付を開く", "关闭取号": "受付を閉じる", "暂停取号": "受付一時停止", "排队列表": "待ちリスト", "叫下一个": "次の方を呼ぶ", "确认消号": "完了を確認", "移出队列": "待ちから外れる", "清空队列": "待ちをクリア", "队列空了": "待ちは空です", "网页文件": "ウェブファイル", "数据文件": "データファイル", "命令历史": "履歴", "新建账号": "アカウント作成", "创建账户": "アカウント作成", "创建分区": "分区を作成", "创建文档": "文書を作成", "确认创建": "作成を確認", "确认删除": "削除を確認", "删除账户": "アカウント削除", "重新拉取": "再取得", "拉取文件": "ファイルを取得", "上传头像": "アバターをアップロード", "头像管理": "アバター管理", "暂无头像": "アバターなし", "大图预览": "拡大プレビュー", "预览失败": "プレビュー失敗", "修改密码": "パスワード変更", "重置密码": "パスワードをリセット", "确认重置": "リセットを確認", "权限等级": "権限レベル", "修改权限": "権限を変更", "普通用户": "一般ユーザー", "退出登录": "ログアウト", "请先登录": "先にログインしてください", "秘钥管理": "秘鍵管理", "秘钥队列": "秘鍵キュー", "生成秘钥": "秘鍵を生成", "设置秘钥": "秘鍵を設定", "选择秘钥": "秘鍵を選択", "确认分配": "割り当てを確認", "已分配给": "割り当て先", "复制失败": "コピー失敗", "修改前缀": "接頭辞を変更", "设置前缀": "接頭辞を設定", "清除前缀": "接頭辞を消去", "字体大小": "文字サイズ", "音量大小": "音量", "震动开关": "振動", "页面闪烁": "画面フラッシュ", "运行模式": "動作モード", "当前版本": "現在のバージョン", "目标版本": "目標バージョン", "版本详情": "バージョン詳細", "页面资源": "ページリソース", "检查版本": "更新を確認", "自检完成": "自己診断完了", "检查中…": "確認中…", "检查失败": "確認失敗", "隧道验证": "トンネル検証", "开始下载": "ダウンロード開始", "下载进程": "ダウンロード", "下载失败": "ダウンロード失敗", "平均速度": "平均速度", "可热更新": "ホット更新可", "正在拉取": "取得中", "正在取号": "番号取得中", "加载中…": "読み込み中…", "连接中…": "接続中…", "请求失败": "リクエスト失敗", "需要输入": "入力が必要", "导出数据": "データをエクスポート", "导入数据": "データをインポート", "文件路径": "ファイルパス", "无需覆盖": "上書き不要", "当前文件": "現在のファイル", "逐帧逐行": "フレーム・行ごと", "仅看差异": "差分のみ", "显示全部": "すべて表示", "极速检测": "高速検出", "精细检测": "精密検出", "哈希验证": "ハッシュ検証", "未获取到": "未取得:", "选择失败": "選択失敗", "选择超时": "選択がタイムアウト", "上传中…": "アップロード中…", "上传失败": "アップロード失敗", "数据损坏": "データ破損", "字节过短": "バイト数が不足", "未知格式": "不明な形式", "公告内容": "お知らせ内容", "文本项目": "テキスト項目", "暂无内容": "内容なし", "尚未取号": "未取号", "账号管理": "アカウント管理", "数据管理": "データ管理", "队列顺序": "待ち順", "的新密码": "の新パスワード", "」中创建": "」に作成", "已经收到": "受信済み", "确认修改": "変更を確認", "逐行自检": "行ごと自己診断", "填充资源": "填充リソース", "自定义段": "カスタムセグメント", "没有 {": "なし {", "网页没有": "ページにない", "排队中": "待機中", "人在排": "人が待機中", "控制台": "コンソール", "网页端": "ウェブ側", "应用端": "アプリ側", "输入行": "入力行", "已保存": "保存しました", "知道了": "わかりました", "已刷新": "更新しました", "用户名": "ユーザー名", "旧密码": "旧パスワード", "新密码": "新パスワード", "管理员": "管理者", "已启用": "有効", "未启用": "無効", "已使用": "使用済み", "未使用": "未使用", "已复制": "コピーしました", "改前缀": "接頭辞を変更", "清前缀": "接頭辞を消去", "加前缀": "接頭辞を追加", "填宽度": "幅を指定", "悬浮球": "フローティングボール", "已获取": "許可済み", "未获取": "未許可", "版本号": "バージョン", "热更新": "ホットアップデート", "请重试": "再試行", "请输入": "入力", "已覆盖": "上書きしました", "未覆盖": "上書き不要", "无差异": "差分なし", "文件级": "ファイル級", "仍损坏": "依然として破損", "已取号": "番号を取りました", "未取号": "未取号", "已消号": "完了済み", "已移出": "外しました", "已等待": "待機", "个文件": "ファイル", "个失败": "件失敗", "下划线": "アンダースコア", "操作人": "操作者", "叫号人": "呼び出し担当", "我的号": "自分の番号", "已提醒": "リマインド済み", "的头像": "のアバター", "的密码": "のパスワード", "将删除": "削除します", "」改为": "」を", "已创建": "作成しました", "已删除": "削除しました", "已拉取": "取得しました", "已重置": "リセットしました", "已清除": "消去しました", "已变为": "変更後", "内拖动": "内でドラッグ", "内可用": "内で利用可", "已切到": "切替:", "能显示": "表示できる", "取号": "番号を取る", "消号": "呼び出し完了", "移除": "削除", "我的": "マイページ", "设置": "設定", "语言": "言語", "公告": "お知らせ", "管理": "管理", "输出": "出力", "发送": "送信", "清屏": "クリア", "编辑": "編集", "保存": "保存", "添加": "追加", "排查": "点検", "创建": "作成", "取消": "キャンセル", "关闭": "閉じる", "确认": "確認", "确定": "OK", "详情": "詳細", "返回": "戻る", "删除": "削除", "刷新": "更新", "密码": "パスワード", "权限": "権限", "访客": "ゲスト", "登录": "ログイン", "注册": "登録", "退出": "終了", "秘钥": "秘鍵", "生成": "生成", "复制": "コピー", "前缀": "接頭辞", "字符": "文字", "标准": "標準", "自检": "自己診断", "导入": "インポート", "导出": "エクスポート", "口令": "パスフレーズ", "差异": "差分", "缓存": "キャッシュ", "新增": "追加", "分区": "分区", "分钟": "分", "当前": "現在", "目标": "目標", "实际": "実際", "完整": "完全", "范围": "範囲", "数字": "数字", "示例": "例", "默认": "デフォルト", "通过": "通過", "更新": "更新", "内容": "内容", "提示": "ヒント", "账户": "アカウント", "在「": "「", "从「": "「", "只有": "のみ", "稍后": "後で", "暂不": "今はしない", "可在": "で", "清理": "クリーンアップ", "翻译": "翻訳", "缺少": "不足", "请到": "へ", "声明": "宣言", "秒": "秒", "位": "位", "第": "第", "号": "番", "中": "中", "项": "件", "行": "行", "分": "分", "将": "します", "给": "へ", "需": "必要", "请": "してください"}, "ko": {"点「去获取权限」允许「显示在其他应用上层」": "「권한 얻기」에서 「다른 앱 위에 표시」 허용", "运行代码请在 Terminal 输入命令": "코드 실행은 Terminal 에 명령 입력", "仅识别表内 30 色；其余按字面显示": "표의 30색만, 나머지는 문자 그대로", "整份覆盖本端所有可改动设置值": "모든 로컬 설정 덮어쓰기", "重开应用后悬浮球即可显示在": "재시작 후 볼 표시:", "服务端尚未开放删除他人头像": "타인 아바타 삭제 미지원", "包含本端所有可改动的设置值": "모든 로컬 설정 포함", "请到「我的」页点更换头像": "내 정보에서 아바타 변경", "请在「我的」页点更换头像": "내 정보에서 아바타 변경", "忘记密码可联系管理员查询": "분실 시 관리자에게 문의", "界面与登录状态已本地保留": "화면·로그인 로컬 유지", "当前版本不支持系统悬浮窗": "시스템 오버레이 미지원", "含本端所有可改动的设置值": "모든 로컬 설정 포함", "账号侧同步显示「无秘钥」": "계정에 「비밀키 없음」 표시", "新密码不能与旧密码相同": "새 비밀번호는 기존과 달라야 함", "拖动悬浮球到想要的位置": "볼을 원하는 곳으로 드래그", "当前版本不支持内置下载": "내장 다운로드 미지원", "分配一枚未使用的秘钥": "미사용 비밀키 배정", "悬浮球仅在应用内显示": "볼은 앱 내에서만", "松手后按当前模式吸附": "손을 떼면 모드대로 고정", "当前运行环境版本过低": "실행 환경 버전过低", "当前环境不支持该能力": "이 환경에서 미지원", "当前版本不支持热更新": "핫 업데이트 미지원", "需开启边缘模式才生效": "에지 모드 필요", "点下面按钮取一个号": "아래 버튼으로 번호표 받기", "新密码至少 6 位": "새 비밀번호 6자 이상", "字体已按比例缩放至": "글자 크기 조정:", "特殊元素按比例缩放": "특수 요소도 비율 적용", "悬浮球侧边隐藏深度": "가장자리 숨김 깊이", "未获取到最新版清单": "최신 목록 없음", "当前版本不支持提交": "제출 미지원", "当前版本不支持清理": "정리 미지원", "请填写用户名和密码": "아이디와 비밀번호 입력", "状态码无效或已损坏": "상태 코드가 잘못됨", "清除该账号的秘钥？": "이 계정의 비밀키를 지울까요?", "点击取号加入队列": "탭하여 대기열 참여", "我的-设置-语言": "내 정보-설정-언어", "Terminal": "Terminal", "密码至少 6 位": "비밀번호 6자 이상", "不能与旧密码相同": "기존과 달라야 함", "两次旧密码不一致": "기존 비밀번호 불일치", "请进入我的-登录": "내 정보-로그인으로", "没有未使用的秘钥": "미사용 비밀키 없음", "悬浮球位置已保存": "볼 위치 저장됨", "收起与展开悬浮球": "볼 접기 / 펼치기", "正在读取更新清单": "업데이트 목록 읽는 중", "未获取到下载链接": "다운로드 링크 없음", "缓存安装包已删除": "캐시 APK 삭제됨", "无法打开安装界面": "설치 화면 열기 실패", "当前无需整包更新": "전체 업데이트 불필요", "填充资源已是最新": "채움 리소스 최신", "服务端无有效文件": "서버에 유효 파일 없음", "编码块数据不完整": "청크 데이터 불완전", "你已经被移出队列": "대기열에서 제거됨", "是否提示管理员？": "관리자에게 알릴까요?", "自定义段格式不对": "사용자 지정 구간 형식 오류", "取号成功！你是": "번호표 발급 완료, ", "请选择一张图片": "이미지를 선택하세요", "用户名格式不对": "사용자 이름 형식 오류", "需要管理员权限": "관리자 권한 필요", "正在使用的秘钥": "사용 중인 비밀키", "中文算 1 字": "한글 1자 = 1", "请输入渐隐时间": "감쇠 시간 입력", "悬浮球收起时间": "볼 접힘 시간", "悬浮球渐隐时间": "볼 감쇠 시간", "正在连接下载源": "다운로드 원본 연결 중", "等待下载源响应": "원본 응답 대기", "请覆盖安装新版": "새 버전 덮어설치", "当前无需热更新": "핫 업데이트 불필요", "填充资源已就绪": "채움 리소스 준비됨", "填充资源已生效": "채움 리소스 적용됨", "请输入对方密码": "상대 비밀번호 입력", "按 ts 裁决": "ts 기준", "已切到极速检测": "빠른 검사로 전환", "已切到精细检测": "정밀 검사로 전환", "结构校验未通过": "구조 검증 실패", "未读取到新文件": "새 파일 읽지 못함", "服务端图片合法": "서버 이미지 유효", "点「立即生效」": "「즉시 적용」누르기", "点上面生成一个": "위에서 생성", "已拉取文本文件": "텍스트 파일 가져옴", "自身已是最新版": "자신이 최신", "自身不是最新版": "자신이 최신 아님", "发现不一样写入": "차이 기록", "外；授权前仅在": "외부；허가 전에는", "避免误消新队首": "새 선두 오완료 방지", "但本机未能渲染": "하지만 이 기기에서 렌더링 실패", "颜色支持中文名": "색상은 중국어 이름 지원", "当前暂停取号": "현재 접수 중지", "已经轮到你喽": "차례가 왔어요", "当前排队人数": "대기 인원", "头像数据损坏": "아바타 데이터 손상", "头像未被接受": "아바타가 거부됨", "至少 6 位": "6자 이상", "账号已被禁用": "계정이 비활성화됨", "请联系管理员": "관리자에게 문의", "高光渐隐时间": "하이라이트 감쇠", "悬浮球透明度": "볼 투명도", "正在验证隧道": "터널 검증 중", "当前无需确认": "확인 불필요", "正在对比资源": "리소스 비교 중", "正在拉取文件": "파일 가져오는 중", "文本格式无效": "텍스트 형식 오류", "返回格式错误": "응답 형식 오류", "状态码已导入": "상태 코드 가져옴", "资源对比完成": "리소스 비교 완료", "差异部署完成": "차이 배포 완료", "资源替换失败": "리소스 교체 실패", "资源盘点失败": "리소스 조사 실패", "未获取到文件": "파일 가져오지 못함", "无有效编码块": "유효 청크 없음", "画布解码失败": "캔버스 디코딩 실패", "画布均未渲染": "캔버스 미렌더링", "公告显示规则": "공지 표시 규칙", "新增文本项目": "텍스트 항목 추가", "暂无下属账号": "하위 계정 없음", "你已经被消号": "번호가 완료됨", "已提示管理员": "관리자 알림됨", "该用户的密码": "해당 사용자 비밀번호", "当前版本可在": "현재 버전에서 가능", "目录手动安装": "폴더 수동 설치", "是否消号？": "이 번호를 완료할까요?", "队列已清空": "대기열을 비웠습니다", "当前队列号": "현재 번호", "APP文件": "앱 파일", "网页端文件": "웹 측 파일", "应用端文件": "앱 측 파일", "账户已删除": "계정이 삭제됨", "头像已保存": "아바타 저장됨", "头像已删除": "아바타 삭제됨", "头像已刷新": "아바타 새로고침됨", "头像已清除": "아바타 지워짐", "头像已生效": "아바타 적용됨", "当前无头像": "아바타 없음", "请重新上传": "다시 업로드하세요", "密码已修改": "비밀번호 변경됨", "注册并进入": "가입하고 들어가기", "秘钥已生成": "비밀키 생성됨", "秘钥已启用": "비밀키 활성화", "已清除秘钥": "비밀키 지워짐", "自定义秘钥": "사용자 지정 비밀키", "还没有秘钥": "아직 비밀키 없음", "前缀已设置": "접두사 설정됨", "前缀已清除": "접두사 지워짐", "按比例缩放": "비율 조정", "悬浮球半径": "볼 반지름", "已是最新版": "최신 버전", "请先热更新": "먼저 핫 업데이트", "网络已断开": "네트워크 끊김", "后端未连接": "서버 미연결", "请稍后重试": "잠시 후 다시 시도", "请完整填写": "모두 입력하세요", "请输入名称": "이름 입력", "当前状态码": "현재 상태 코드", "导入状态码": "상태 코드 가져오기", "已即时生效": "즉시 적용됨", "对比 新版": "새 버전과 비교", "未选择图片": "이미지 미선택", "尾部被截断": "끝이 잘림", "画布解码中": "캔버스 디코딩 중", "缓存未渲染": "캐시 미렌더링", "项目不存在": "항목 없음", "还没人排队": "아무도 대기 중 아님", "提示管理员": "관리자 알림", "的叫号反馈": "호출 피드백", "请长按选中": "길게 눌러 선택", "点「关闭」": "「닫기」누르기", "点「确认」": "「확인」누르기", "是否删除该": "이것을 삭제할까요", "待改服务端": "서버 측 대기", "做逐行自检": "줄 단위 점검", "已重新拉取": "다시 가져옴", "无逐行差异": "줄 차이 없음", "文字规范化": "문자 정규화", "取号排队": "번호표 대기", "立即取号": "바로 번호표 받기", "开启取号": "접수 열기", "关闭取号": "접수 닫기", "暂停取号": "접수 일시정지", "排队列表": "대기 목록", "叫下一个": "다음 사람 호출", "确认消号": "완료 확인", "移出队列": "대기열에서 나가기", "清空队列": "대기열 비우기", "队列空了": "대기열이 비었습니다", "网页文件": "웹 파일", "数据文件": "데이터 파일", "命令历史": "명령 기록", "新建账号": "계정 만들기", "创建账户": "계정 생성", "创建分区": "구역 만들기", "创建文档": "문서 만들기", "确认创建": "생성 확인", "确认删除": "삭제 확인", "删除账户": "계정 삭제", "重新拉取": "다시 가져오기", "拉取文件": "파일 가져오기", "上传头像": "아바타 업로드", "头像管理": "아바타 관리", "暂无头像": "아바타 없음", "大图预览": "크게 보기", "预览失败": "미리보기 실패", "修改密码": "비밀번호 변경", "重置密码": "비밀번호 초기화", "确认重置": "초기화 확인", "权限等级": "권한 등급", "修改权限": "권한 변경", "普通用户": "일반 사용자", "退出登录": "로그아웃", "请先登录": "먼저 로그인하세요", "秘钥管理": "비밀키 관리", "秘钥队列": "비밀키 대기열", "生成秘钥": "비밀키 생성", "设置秘钥": "비밀키 설정", "选择秘钥": "비밀키 선택", "确认分配": "배정 확인", "已分配给": "배정됨:", "复制失败": "복사 실패", "修改前缀": "접두사 변경", "设置前缀": "접두사 설정", "清除前缀": "접두사 지우기", "字体大小": "글자 크기", "音量大小": "볼륨", "震动开关": "진동", "页面闪烁": "화면 깜빡임", "运行模式": "실행 모드", "当前版本": "현재 버전", "目标版本": "목표 버전", "版本详情": "버전 상세", "页面资源": "페이지 리소스", "检查版本": "업데이트 확인", "自检完成": "자체 점검 완료", "检查中…": "확인 중…", "检查失败": "확인 실패", "隧道验证": "터널 검증", "开始下载": "다운로드 시작", "下载进程": "다운로드", "下载失败": "다운로드 실패", "平均速度": "평균 속도", "可热更新": "핫 업데이트 가능", "正在拉取": "가져오는 중", "正在取号": "번호표 받는 중", "加载中…": "불러오는 중…", "连接中…": "연결 중…", "请求失败": "요청 실패", "需要输入": "입력 필요", "导出数据": "데이터 내보내기", "导入数据": "데이터 가져오기", "文件路径": "파일 경로", "无需覆盖": "덮어쓰기 불필요", "当前文件": "현재 파일", "逐帧逐行": "프레임·줄 단위", "仅看差异": "차이만 보기", "显示全部": "전체 보기", "极速检测": "빠른 검사", "精细检测": "정밀 검사", "哈希验证": "해시 검증", "未获取到": "가져오지 못함:", "选择失败": "선택 실패", "选择超时": "선택 시간 초과", "上传中…": "업로드 중…", "上传失败": "업로드 실패", "数据损坏": "데이터 손상", "字节过短": "바이트 부족", "未知格式": "알 수 없는 형식", "公告内容": "공지 내용", "文本项目": "텍스트 항목", "暂无内容": "내용 없음", "尚未取号": "아직 번호표 없음", "账号管理": "계정 관리", "数据管理": "데이터 관리", "队列顺序": "대기 순서", "的新密码": "의 새 비밀번호", "」中创建": "」에 만들기", "已经收到": "수신됨", "确认修改": "변경 확인", "逐行自检": "줄 단위 자체 점검", "填充资源": "채움 리소스", "自定义段": "사용자 지정 구간", "没有 {": "없음 {", "网页没有": "페이지에 없음", "排队中": "대기 중", "人在排": "명 대기 중", "控制台": "콘솔", "网页端": "웹 측", "应用端": "앱 측", "输入行": "입력줄", "已保存": "저장됨", "知道了": "알겠어요", "已刷新": "새로고침됨", "用户名": "사용자 이름", "旧密码": "기존 비밀번호", "新密码": "새 비밀번호", "管理员": "관리자", "已启用": "사용 중", "未启用": "비활성", "已使用": "사용됨", "未使用": "미사용", "已复制": "복사됨", "改前缀": "접두사 변경", "清前缀": "접두사 지우기", "加前缀": "접두사 추가", "填宽度": "너비 입력", "悬浮球": "플로팅 볼", "已获取": "허용됨", "未获取": "미허용", "版本号": "버전", "热更新": "핫 업데이트", "请重试": "다시 시도", "请输入": "입력", "已覆盖": "덮어씀", "未覆盖": "덮어쓰지 않음", "无差异": "차이 없음", "文件级": "파일 단위", "仍损坏": "여전히 손상", "已取号": "번호표 받음", "未取号": "번호표 없음", "已消号": "완료됨", "已移出": "제거됨", "已等待": "대기함", "个文件": "파일", "个失败": "실패", "下划线": "밑줄", "操作人": "작업자", "叫号人": "호출자", "我的号": "내 번호", "已提醒": "알림됨", "的头像": "의 아바타", "的密码": "의 비밀번호", "将删除": "삭제합니다", "」改为": "」를", "已创建": "만들어짐", "已删除": "삭제됨", "已拉取": "가져옴", "已重置": "초기화됨", "已清除": "지워짐", "已变为": "변경됨:", "内拖动": "내부 드래그", "内可用": "내부 사용 가능", "已切到": "전환:", "能显示": "표시 가능", "取号": "번호표 받기", "消号": "호출 완료", "移除": "제거", "我的": "내 정보", "设置": "설정", "语言": "언어", "公告": "공지", "管理": "관리", "输出": "출력", "发送": "보내기", "清屏": "지우기", "编辑": "편집", "保存": "저장", "添加": "추가", "排查": "점검", "创建": "만들기", "取消": "취소", "关闭": "닫기", "确认": "확인", "确定": "확인", "详情": "상세", "返回": "뒤로", "删除": "삭제", "刷新": "새로고침", "密码": "비밀번호", "权限": "권한", "访客": "방문자", "登录": "로그인", "注册": "회원가입", "退出": "나가기", "秘钥": "비밀키", "生成": "생성", "复制": "복사", "前缀": "접두사", "字符": "자", "标准": "표준", "自检": "자체 점검", "导入": "가져오기", "导出": "내보내기", "口令": "암호", "差异": "차이", "缓存": "캐시", "新增": "추가", "分区": "구역", "分钟": "분", "当前": "현재", "目标": "목표", "实际": "実際", "完整": "전체", "范围": "범위", "数字": "숫자", "示例": "예시", "默认": "기본값", "通过": "통과", "更新": "업데이트", "内容": "내용", "提示": "안내", "账户": "계정", "在「": "「", "从「": "「", "只有": "만", "稍后": "나중에", "暂不": "지금 안 함", "可在": "에서", "清理": "정리", "翻译": "번역", "缺少": "부족", "请到": "로 가세요", "声明": "선언", "秒": "초", "位": "번째", "第": "第", "号": "번", "中": "중", "项": "항", "行": "줄", "分": "분", "将": "합니다", "给": "에게", "需": "필요", "请": "해주세요"}, "ru": {"点「去获取权限」允许「显示在其他应用上层」": "Нажмите «Получить разрешение» и разрешите поверх других приложений", "运行代码请在 Terminal 输入命令": "Запуск кода — команда в Terminal", "仅识别表内 30 色；其余按字面显示": "Только 30 цветов из таблицы; остальные буквенно", "整份覆盖本端所有可改动设置值": "Перезаписывает все настройки", "重开应用后悬浮球即可显示在": "После перезапуска шар в", "服务端尚未开放删除他人头像": "Удаление чужих аватаров недоступно", "包含本端所有可改动的设置值": "Содержит все локальные настройки", "请到「我的」页点更换头像": "Смените аватар в «Моё»", "请在「我的」页点更换头像": "Смените аватар в «Моё»", "忘记密码可联系管理员查询": "Если забыли пароль, обратитесь к администратору", "界面与登录状态已本地保留": "Интерфейс и вход сохранены локально", "当前版本不支持系统悬浮窗": "Системное окно не поддерживается", "含本端所有可改动的设置值": "Содержит все локальные настройки", "账号侧同步显示「无秘钥」": "У аккаунта «Без ключа»", "新密码不能与旧密码相同": "Новый пароль должен отличаться", "拖动悬浮球到想要的位置": "Перетащите шар куда нужно", "当前版本不支持内置下载": "Встроенная загрузка недоступна", "分配一枚未使用的秘钥": "Назначить свободный ключ", "悬浮球仅在应用内显示": "Шар только внутри приложения", "松手后按当前模式吸附": "Прилипнет при отпускании", "当前运行环境版本过低": "Среда слишком старая", "当前环境不支持该能力": "Здесь не поддерживается", "当前版本不支持热更新": "Горячее обновление недоступно", "需开启边缘模式才生效": "Нужен пограничный режим", "点下面按钮取一个号": "Нажмите кнопку ниже, чтобы взять номер", "新密码至少 6 位": "Новый пароль от 6 символов", "字体已按比例缩放至": "Масштаб шрифта:", "特殊元素按比例缩放": "Особые элементы тоже масштабируются", "悬浮球侧边隐藏深度": "Глубина скрытия у края", "未获取到最新版清单": "Нет манифеста обновления", "当前版本不支持提交": "Отправка недоступна", "当前版本不支持清理": "Очистка недоступна", "请填写用户名和密码": "Введите имя и пароль", "状态码无效或已损坏": "Неверный код состояния", "清除该账号的秘钥？": "Очистить ключ аккаунта?", "点击取号加入队列": "Нажмите, чтобы встать в очередь", "我的-设置-语言": "Моё · Настройки · Язык", "Terminal": "Terminal", "密码至少 6 位": "Пароль от 6 символов", "不能与旧密码相同": "Должен отличаться от старого", "两次旧密码不一致": "Старые пароли не совпадают", "请进入我的-登录": "Зайдите в «Моё · Вход»", "没有未使用的秘钥": "Нет свободных ключей", "悬浮球位置已保存": "Позиция шара сохранена", "收起与展开悬浮球": "Свернуть / развернуть шар", "正在读取更新清单": "Чтение манифеста обновления", "未获取到下载链接": "Нет ссылки на загрузку", "缓存安装包已删除": "Кэш APK удалён", "无法打开安装界面": "Не удалось открыть установку", "当前无需整包更新": "Полное обновление не требуется", "填充资源已是最新": "Ресурсы актуальны", "服务端无有效文件": "Нет файлов на сервере", "编码块数据不完整": "Блок неполон", "你已经被移出队列": "Вас убрали из очереди", "是否提示管理员？": "Уведомить администратора?", "自定义段格式不对": "Неверный сегмент", "取号成功！你是": "Номер выдан · №", "请选择一张图片": "Выберите изображение", "用户名格式不对": "Неверное имя пользователя", "需要管理员权限": "Нужны права администратора", "正在使用的秘钥": "Используемый ключ", "中文算 1 字": "1 иероглиф = 1 симв.", "请输入渐隐时间": "Введите время затухания", "悬浮球收起时间": "Время сворачивания", "悬浮球渐隐时间": "Время затухания", "正在连接下载源": "Подключение к источнику", "等待下载源响应": "Ожидание источника", "请覆盖安装新版": "Установите новую сборку поверх", "当前无需热更新": "Горячее обновление не требуется", "填充资源已就绪": "Ресурсы готовы", "填充资源已生效": "Ресурсы применены", "请输入对方密码": "Введите пароль другого", "按 ts 裁决": "По ts", "已切到极速检测": "Быстрая проверка включена", "已切到精细检测": "Точная проверка включена", "结构校验未通过": "Проверка структуры не пройдена", "未读取到新文件": "Новый файл не прочитан", "服务端图片合法": "Изображение сервера корректно", "点「立即生效」": "Нажмите «Применить»", "点上面生成一个": "Нажмите выше для создания", "已拉取文本文件": "Текстовый файл получен", "自身已是最新版": "Уже последняя", "自身不是最新版": "Не последняя", "发现不一样写入": "различия → запись", "外；授权前仅在": "вне; до разрешения только в", "避免误消新队首": "Не списать нового первого", "但本机未能渲染": "но устройство не отрисовало", "颜色支持中文名": "Цвета по-китайски", "当前暂停取号": "Очередь приостановлена", "已经轮到你喽": "Ваша очередь", "当前排队人数": "Ожидающих", "头像数据损坏": "Данные аватара повреждены", "头像未被接受": "Аватар не принят", "至少 6 位": "От 6 символов", "账号已被禁用": "Аккаунт отключён", "请联系管理员": "Обратитесь к администратору", "高光渐隐时间": "Затухание подсветки", "悬浮球透明度": "Прозрачность шара", "正在验证隧道": "Проверка туннеля", "当前无需确认": "Подтверждение не требуется", "正在对比资源": "Сравнение ресурсов", "正在拉取文件": "Получение файлов", "文本格式无效": "Неверный формат текста", "返回格式错误": "Неверный ответ", "状态码已导入": "Код состояния импортирован", "资源对比完成": "Сравнение завершено", "差异部署完成": "Различия применены", "资源替换失败": "Замена ресурсов не удалась", "资源盘点失败": "Сканирование не удалось", "未获取到文件": "Файл не получен", "无有效编码块": "Нет корректного блока", "画布解码失败": "Декодирование не удалось", "画布均未渲染": "Канвас не отрисован", "公告显示规则": "Правила показа", "新增文本项目": "Добавить текст", "暂无下属账号": "Нет подчинённых", "你已经被消号": "Ваш номер списан", "已提示管理员": "Администратор уведомлён", "该用户的密码": "пароль пользователя", "当前版本可在": "Доступно в", "目录手动安装": "папка · ручная установка", "是否消号？": "Списать этот номер?", "队列已清空": "Очередь очищена", "当前队列号": "Текущий номер", "APP文件": "Файлы приложения", "网页端文件": "Файлы веб-стороны", "应用端文件": "Файлы приложения", "账户已删除": "Аккаунт удалён", "头像已保存": "Аватар сохранён", "头像已删除": "Аватар удалён", "头像已刷新": "Аватар обновлён", "头像已清除": "Аватар очищен", "头像已生效": "Аватар применён", "当前无头像": "Нет аватара", "请重新上传": "Загрузите заново", "密码已修改": "Пароль изменён", "注册并进入": "Зарегистрироваться и войти", "秘钥已生成": "Ключ создан", "秘钥已启用": "Ключ включён", "已清除秘钥": "Ключ очищен", "自定义秘钥": "Свой ключ", "还没有秘钥": "Ключей пока нет", "前缀已设置": "Префикс задан", "前缀已清除": "Префикс очищен", "按比例缩放": "Масштаб по ширине", "悬浮球半径": "Радиус шара", "已是最新版": "Актуальная версия", "请先热更新": "Сначала горячее обновление", "网络已断开": "Нет сети", "后端未连接": "Сервер недоступен", "请稍后重试": "Повторите позже", "请完整填写": "Заполните все поля", "请输入名称": "Введите имя", "当前状态码": "Текущий код состояния", "导入状态码": "Импорт кода состояния", "已即时生效": "Применено сразу", "对比 新版": "с новой", "未选择图片": "Изображение не выбрано", "尾部被截断": "Хвост обрезан", "画布解码中": "Декодирование канваса", "缓存未渲染": "Кэш не отрисован", "项目不存在": "Элемент не найден", "还没人排队": "Никого в очереди", "提示管理员": "Уведомить администратора", "的叫号反馈": "отклик вызова", "请长按选中": "Долгое нажатие для выбора", "点「关闭」": "Нажмите «Закрыть»", "点「确认」": "Нажмите «Подтвердить»", "是否删除该": "Удалить это", "待改服务端": "Ожидает сервер", "做逐行自检": "Построчная проверка", "已重新拉取": "Получено повторно", "无逐行差异": "Нет построчных различий", "文字规范化": "Нормализация текста", "取号排队": "Очередь номеров", "立即取号": "Взять номер", "开启取号": "Открыть очередь", "关闭取号": "Закрыть очередь", "暂停取号": "Очередь приостановлена", "排队列表": "Список очереди", "叫下一个": "Вызвать следующего", "确认消号": "Подтвердить списание", "移出队列": "Выйти из очереди", "清空队列": "Очистить очередь", "队列空了": "Очередь пуста", "网页文件": "Веб-файлы", "数据文件": "Файлы данных", "命令历史": "История", "新建账号": "Новый аккаунт", "创建账户": "Создать аккаунт", "创建分区": "Создать раздел", "创建文档": "Создать документ", "确认创建": "Подтвердить создание", "确认删除": "Подтвердить удаление", "删除账户": "Удалить аккаунт", "重新拉取": "Повторно получить", "拉取文件": "Получить файлы", "上传头像": "Загрузить аватар", "头像管理": "Аватары", "暂无头像": "Нет аватаров", "大图预览": "Большой предпросмотр", "预览失败": "Предпросмотр не удался", "修改密码": "Сменить пароль", "重置密码": "Сбросить пароль", "确认重置": "Подтвердить сброс", "权限等级": "Уровень прав", "修改权限": "Изменить права", "普通用户": "Обычный пользователь", "退出登录": "Выйти", "请先登录": "Сначала войдите", "秘钥管理": "Ключи", "秘钥队列": "Очередь ключей", "生成秘钥": "Создать ключ", "设置秘钥": "Задать ключ", "选择秘钥": "Выбрать ключ", "确认分配": "Подтвердить назначение", "已分配给": "Назначено:", "复制失败": "Не удалось скопировать", "修改前缀": "Изменить префикс", "设置前缀": "Задать префикс", "清除前缀": "Очистить префикс", "字体大小": "Размер шрифта", "音量大小": "Громкость", "震动开关": "Вибрация", "页面闪烁": "Вспышка экрана", "运行模式": "Режим", "当前版本": "Текущая версия", "目标版本": "Целевая версия", "版本详情": "Сведения о версии", "页面资源": "Ресурсы страниц", "检查版本": "Проверить обновление", "自检完成": "Самопроверка завершена", "检查中…": "Проверка…", "检查失败": "Проверка не удалась", "隧道验证": "Проверка туннеля", "开始下载": "Начать загрузку", "下载进程": "Загрузка", "下载失败": "Загрузка не удалась", "平均速度": "Средняя скорость", "可热更新": "Можно горяче обновить", "正在拉取": "Получение", "正在取号": "Получение номера", "加载中…": "Загрузка…", "连接中…": "Подключение…", "请求失败": "Запрос не удался", "需要输入": "Нужен ввод", "导出数据": "Экспорт данных", "导入数据": "Импорт данных", "文件路径": "Путь к файлу", "无需覆盖": "Перезапись не нужна", "当前文件": "Текущий файл", "逐帧逐行": "Покадрово, построчно", "仅看差异": "Только различия", "显示全部": "Показать все", "极速检测": "Быстрая проверка", "精细检测": "Точная проверка", "哈希验证": "Проверка хэша", "未获取到": "Не получено:", "选择失败": "Выбор не удался", "选择超时": "Время выбора истекло", "上传中…": "Загрузка…", "上传失败": "Загрузка не удалась", "数据损坏": "Данные повреждены", "字节过短": "Слишком коротко", "未知格式": "Неизвестный формат", "公告内容": "Текст объявления", "文本项目": "Текстовый элемент", "暂无内容": "Нет содержимого", "尚未取号": "Номер не взят", "账号管理": "Аккаунты", "数据管理": "Данные", "队列顺序": "Порядок очереди", "的新密码": "новый пароль", "」中创建": "» создать", "已经收到": "Получено", "确认修改": "Подтвердить изменение", "逐行自检": "Построчная самопроверка", "填充资源": "Ресурсы заполнения", "自定义段": "Свой сегмент", "没有 {": "Нет {", "网页没有": "На странице нет", "排队中": "В очереди", "人在排": "в очереди", "控制台": "Консоль", "网页端": "Веб-сторона", "应用端": "Сторона приложения", "输入行": "Команда", "已保存": "Сохранено", "知道了": "Понятно", "已刷新": "Обновлено", "用户名": "Имя пользователя", "旧密码": "Старый пароль", "新密码": "Новый пароль", "管理员": "Администратор", "已启用": "Включено", "未启用": "Отключено", "已使用": "Использован", "未使用": "Не использован", "已复制": "Скопировано", "改前缀": "Изменить префикс", "清前缀": "Очистить префикс", "加前缀": "Добавить префикс", "填宽度": "Укажите ширину", "悬浮球": "Плавающий шар", "已获取": "Разрешено", "未获取": "Не разрешено", "版本号": "Версия", "热更新": "Горячее обновление", "请重试": "Повторите", "请输入": "Введите", "已覆盖": "Перезаписано", "未覆盖": "Не перезаписано", "无差异": "Без различий", "文件级": "На уровне файлов", "仍损坏": "Всё ещё повреждено", "已取号": "Номер взят", "未取号": "Без номера", "已消号": "Списано", "已移出": "Удалено", "已等待": "Ожидание", "个文件": "файлов", "个失败": "ошибок", "下划线": "подчёркивание", "操作人": "Оператор", "叫号人": "Вызывающий", "我的号": "Мой номер", "已提醒": "Напомнено", "的头像": "аватар", "的密码": "пароль", "将删除": "Будет удалено", "」改为": "» на", "已创建": "Создано", "已删除": "Удалено", "已拉取": "Получено", "已重置": "Сброшено", "已清除": "Очищено", "已变为": "Изменено на", "内拖动": "перетаскивание внутри", "内可用": "доступно в", "已切到": "Переключено на", "能显示": "может показать", "取号": "Взять номер", "消号": "Списать номер", "移除": "Удалить", "我的": "Моё", "设置": "Настройки", "语言": "Язык", "公告": "Объявления", "管理": "Управление", "输出": "Вывод", "发送": "Отправить", "清屏": "Очистить", "编辑": "Правка", "保存": "Сохранить", "添加": "Добавить", "排查": "Проверка", "创建": "Создать", "取消": "Отмена", "关闭": "Закрыть", "确认": "Подтвердить", "确定": "ОК", "详情": "Подробности", "返回": "Назад", "删除": "Удалить", "刷新": "Обновить", "密码": "Пароль", "权限": "Права", "访客": "Гость", "登录": "Войти", "注册": "Регистрация", "退出": "Выход", "秘钥": "Ключ", "生成": "Создать", "复制": "Копировать", "前缀": "Префикс", "字符": "симв.", "标准": "Стандартный", "自检": " Самопроверка", "导入": "Импорт", "导出": "Экспорт", "口令": "Пароль", "差异": "Разница", "缓存": "Кэш", "新增": "Добавить", "分区": "Раздел", "分钟": "мин", "当前": "Текущий", "目标": "Цель", "实际": "Фактически", "完整": "Полный", "范围": "Диапазон", "数字": "Число", "示例": "Пример", "默认": "По умолчанию", "通过": "Пройдено", "更新": "Обновление", "内容": "Содержимое", "提示": "Подсказка", "账户": "Аккаунт", "在「": "в «", "从「": "из «", "只有": "Только", "稍后": "Позже", "暂不": "Не сейчас", "可在": "в", "清理": "Очистка", "翻译": "Перевод", "缺少": "Не хватает", "请到": "Перейдите в", "声明": "Объявлено", "秒": "с", "位": "№", "第": "№", "号": "№", "中": "в", "项": "эл.", "行": "строк", "分": "мин", "将": "Будет", "给": "кому", "需": "Нужно", "请": "Пожалуйста"}};
  var lg = 'zh';
  try { var v = localStorage.getItem('mkq_lang'); if (L.indexOf(v) >= 0) lg = v; } catch (e) { }
  var orig = new WeakMap(), hist = [];
  function hasCJK(s) { return /[\u4e00-\u9fff]/.test(s); }
  function tr(s) {
    if (lg === 'zh' || !hasCJK(s)) return s;
    var d = D[lg], out = '', i = 0;
    while (i < s.length) {
      var hit = null;
      for (var k in d) { if (s.substr(i, k.length) === k) { hit = k; break; } }
      if (hit) { out += d[hit]; i += hit.length; } else { out += s[i]; i++; }
    }
    return out;
  }
  function applyText(n) {
    var v = String(n.nodeValue || '');
    if (!hasCJK(v)) return;
    if (!orig.has(n)) orig.set(n, v);
    var nv = tr(orig.get(n));
    if (nv !== n.nodeValue) { try { n.nodeValue = nv; } catch (e) { } }
  }
  function restore(n) { if (orig.has(n)) { try { n.nodeValue = orig.get(n); } catch (e) { } } }
  function applyAttrs(root) {
    var els = root.querySelectorAll ? root.querySelectorAll('input[placeholder],button[title],[title],[aria-label]') : [];
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      for (var a of ['placeholder', 'title', 'aria-label']) {
        var v = e.getAttribute(a); if (!v || !hasCJK(v)) continue;
        var key = 'mkq_o_' + a; if (!e.dataset[key]) e.dataset[key] = v;
        var nv = lg === 'zh' ? e.dataset[key] : tr(e.dataset[key]);
        if (nv !== v) e.setAttribute(a, nv);
      }
    }
  }
  function apply(root) {
    root = root || document.body; if (!root) return;
    try {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false), n;
      while ((n = w.nextNode())) {
        var p = n.parentNode && n.parentNode.nodeName;
        if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') continue;
        if (lg === 'zh') restore(n); else applyText(n);
      }
      applyAttrs(root);
    } catch (e) { }
  }
  function setLang(id) {
    if (L.indexOf(id) < 0) return false;
    lg = id; try { localStorage.setItem('mkq_lang', id); } catch (e) { }
    apply(document.body);
    try { document.documentElement.lang = id; } catch (e) { }
    return true;
  }
  function observe() {
    if (!window.MutationObserver) return;
    var o = new MutationObserver(function (ms) {
      for (var m of ms) {
        for (var n of m.addedNodes) {
          if (n.nodeType === 3) { if (lg !== 'zh') applyText(n); }
          else if (n.nodeType === 1) apply(n);
        }
        if (m.type === 'characterData' && lg !== 'zh') applyText(m.target);
      }
    });
    o.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.__mkqI18nObs = o;
  }
  window.__mkqI18n = {
    langs: L, dict: D, getLang: function () { return lg; }, setLang: setLang,
    translate: tr, apply: apply,
    /* 覆盖率自检：给定中文串，返回被词库覆盖的字符数比例 */
    coverage: function (s) {
      if (lg === 'zh') { var d = D.en; } else { d = D[lg]; }
      var out = '', i = 0, hitc = 0;
      while (i < s.length) { var h = null; for (var k in d) if (s.substr(i, k.length) === k) { h = k; break; }
        if (h) { hitc += h.length; i += h.length; } else i++; }
      return s.length ? hitc / s.length : 1;
    }
  };
  /* 语言键：网页版 / queue 包 / full 包 共用同一个按钮，自绘弹窗不依赖 window.modal */
  var NAMES = { zh: '中文', en: 'English', ja: '日本語', ko: '한국어', ru: 'Русский язык' };
  function langBox() {
    var d = document.createElement('div');
    d.className = 'modal'; d.id = 'mkqLangModal';
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(0,0,0,.6)';
    d.innerHTML = '<div style="background:var(--card,#122024);border:1px solid var(--line,#284);border-radius:14px;padding:16px;min-width:230px;max-width:88vw">' +
      '<h3 style="margin:0 0 10px;font-size:15px">' + (lg === 'zh' ? '语言' : 'Language') + '</h3>' +
      L.map(function (x) { return '<button class="btn ' + (x === lg ? 'g' : 'ghost') + '" data-mkqlang="' + x +
        '" style="width:100%;margin:5px 0">' + NAMES[x] + (x === lg ? ' ✓' : '') + '</button>'; }).join('') +
      '<button class="btn ghost" id="mkqLangClose" style="width:100%;margin-top:6px">' + (lg === 'zh' ? '关闭' : 'Close') + '</button></div>';
    document.body.appendChild(d);
    d.querySelectorAll('[data-mkqlang]').forEach(function (b) {
      b.onclick = function () { setLang(b.getAttribute('data-mkqlang')); d.remove(); };
    });
    var c = document.getElementById('mkqLangClose'); if (c) c.onclick = function () { d.remove(); };
  }
  function ensureLangBtn() {
    if (document.getElementById('mkqLangBtn')) return;
    var box = document.querySelector('#app .sbox'); if (!box) return;
    var row = document.createElement('div'); row.className = 'setrow';
    row.innerHTML = '<span>' + (lg === 'zh' ? '语言' : (lg === 'ja' ? '言語' : lg === 'ko' ? '언어' : lg === 'ru' ? 'Язык' : 'Language')) +
      '</span><button class="numbox" id="mkqLangBtn">' + NAMES[lg] + '</button>';
    box.appendChild(row);
    var b = document.getElementById('mkqLangBtn'); if (b) b.onclick = langBox;
  }
  window.__mkqI18n.ensureLangBtn = ensureLangBtn; window.__mkqI18n.langBox = langBox;
  function boot() {
    observe(); apply(document.body); ensureLangBtn();
    if (window.MutationObserver) {
      /* 观察 body：#app 后期才创建、被 paint() 整体重建也照样补挂 */
      var o2 = new MutationObserver(function () { try { ensureLangBtn(); } catch (e) { } });
      o2.observe(document.body, { childList: true, subtree: true });
      window.__mkqI18nBtnObs = o2;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

</script>
</body></html>
