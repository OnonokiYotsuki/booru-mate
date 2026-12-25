// 聚合页的样式，叠加在 styles.js 的通用样式上。
(() => {
  globalThis.BM.HUB_CSS = `
.page{font:14px/1.55 "Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;background:var(--bg);color:var(--fg);min-height:100vh;text-align:left}
button,input,select,textarea{font:inherit;color:inherit}
button{background:var(--ctl);border:0;border-radius:6px;height:30px;padding:0 12px;cursor:pointer}button:hover{background:var(--ctl2)}
button.main{background:var(--acc);color:var(--on)}
button[aria-pressed=true],button[aria-selected=true]{background:var(--acc);color:var(--on)}
button:disabled{opacity:.4;cursor:default}
input[type=text],input[type=password],input[type=number],select,textarea{background:var(--ctl);border:1px solid var(--line);border-radius:6px;padding:0 9px;height:32px;width:100%}
select option{background:var(--bg)}
textarea{height:auto;padding:8px 9px;font:12.5px/1.5 Consolas,"Cascadia Mono",monospace;resize:vertical}
input[type=checkbox]{width:16px;height:16px;accent-color:var(--acc);margin:0;flex:none}
:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
a{color:var(--acc)}
.dim{color:var(--dim)}.bad{color:#d9443f}.acts span{align-self:center}.small{font-size:12px}
.subs{max-height:calc(100vh - 8px);overflow:auto;margin:0 -7px;padding:0 7px 8px}.subs:is(.stars,.days){max-height:55vh;margin-bottom:10px;border-bottom:1px solid var(--line)}.subs.days{max-height:40vh}
.subs h3{font-size:14px;margin:14px 0 3px}.subs h3:first-child{margin-top:0}
.sub{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:0 2px;margin:0 -7px;padding-left:calc(var(--d,0)*20px);user-select:none}
.tw{flex:none;width:18px;height:28px;padding:0;background:none;color:var(--dim)}.tw:hover{background:none;color:var(--fg)}.tw svg{transition:transform .12s}.tw[aria-expanded=true] svg{transform:rotate(90deg)}.tw:disabled{visibility:hidden}
.sub .nm.add{flex:none;gap:5px;padding:0 7px 0 3px;color:var(--dim)}.sub .nm.add:hover{color:var(--fg)}.sub .none{padding:3px 7px}
.subs .gn{flex:1;width:0;height:28px;margin:0 7px 0 0;padding:0 6px}
.sub.into :is(.nm,.none),.subs h3.into{outline:2px solid var(--acc);outline-offset:-2px;border-radius:6px}
.sub.before::after,.sub.after::after{content:"";position:absolute;z-index:1;left:calc(var(--d,0)*20px + 4px);right:4px;height:2px;border-radius:1px;background:var(--acc);pointer-events:none}.sub.before::after{top:-1px}.sub.after::after{bottom:-1px}
.sub .nm{flex:1;min-width:0;justify-content:flex-start;gap:7px;height:28px;padding:0 7px;background:none}.sub .nm span{flex:0 1 auto;overflow:hidden;text-overflow:ellipsis}.sub .nm small{flex:0 9 auto;overflow:hidden;text-overflow:ellipsis;font-size:12px;color:var(--dim)}.sub .nm[aria-pressed=true] small{color:inherit}
.sub:hover .nm{background:var(--ctl)}.sub .nm[aria-pressed=true]{background:var(--acc);color:var(--on)}.sub .nm[aria-pressed=true] span{color:inherit}
.sub .ic{width:26px;height:28px;padding:0;background:none;color:var(--dim);opacity:0}.sub:hover .ic,.sub .ic:focus-visible{opacity:1}.sub .ic:hover{color:var(--fg);background:var(--ctl2)}
.sub .why{flex-basis:100%;font-size:12px;color:#d9443f;padding:0 7px 4px}
.feedbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:4px}.feedbar .dim{margin:0 auto 0 6px}.feedbar .ck{margin-left:6px}

.sw{display:flex;align-items:center;gap:8px;cursor:pointer}

header{display:flex;gap:18px;align-items:center;padding:10px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
header h1{font-size:16px;margin:0;font-weight:600}
nav{display:flex;gap:4px;flex-wrap:wrap}nav button{background:none}nav button:hover{background:var(--ctl)}nav button[aria-selected=true]{background:var(--acc)}
.cols{display:grid;grid-template-columns:300px minmax(0,1fr);gap:20px;padding:14px 20px}
/* 左栏整个留在屏幕上：站点按钮和名单在上面，筛选面板占剩下的高度，自己滚动 */
@media(min-width:821px){.left{position:sticky;top:0;align-self:start;display:flex;flex-direction:column;max-height:100vh;margin-top:-8px;padding-top:8px}.left>*{flex:none}
.left>.pbox{flex:0 1 auto;min-height:0;overflow:hidden auto;scrollbar-gutter:stable;margin:0 -12px 0 -7px;padding:0 5px 0 7px}}
.srcs{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px}.srcs button{height:28px;padding:0 10px}
.pagebody{max-width:820px;margin:0 auto;padding:22px 20px 80px}
.pagebody h2{font-size:17px;margin:30px 0 8px;font-weight:600}.pagebody h2:first-child{margin-top:0}
.pagebody p{margin:4px 0 10px;max-width:68ch}
.ver h3{font-size:15px;margin:22px 0 4px;font-weight:600}.ver h3 span{margin-left:10px;font-weight:400}.ver ul{margin:0;padding-left:20px;max-width:68ch}.ver li{margin:3px 0}
.f{display:grid;grid-template-columns:170px minmax(0,1fr);gap:6px 16px;align-items:center;margin:9px 0}
.f .h{grid-column:2;font-size:12.5px;color:var(--dim)}
.f code,.pagebody code{background:var(--ctl);border-radius:4px;padding:1px 5px;font:12.5px Consolas,monospace;overflow-wrap:anywhere}
.checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px 14px}
.bars{display:grid;grid-template-columns:minmax(0,190px) minmax(0,1fr) auto;gap:4px 10px;align-items:center}
.bars button{display:block;background:none;padding:0;height:24px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bars button:hover{text-decoration:underline;background:none}
.bars i{display:block;height:10px;border-radius:0 3px 3px 0;background:var(--acc)}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
@media(hover:none){.sub .ic{opacity:1;width:34px}}
@media(max-width:820px){.subs,.subs:is(.stars,.days){max-height:240px}.cols{grid-template-columns:minmax(0,1fr)}.f{grid-template-columns:1fr}.f .h{grid-column:1}}
`;
})();
