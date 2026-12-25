// 所有界面都在 Shadow DOM 里，和站点样式互不影响。颜色从站点取：--bg --fg --acc 由 theme() 写入。
(() => {
  const BM = globalThis.BM;
  BM.ICON = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48cmVjdCB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCIgcng9IjI4IiBmaWxsPSIjMWYyMTMwIi8+PHJlY3QgeD0iMjIiIHk9IjIyIiB3aWR0aD0iMzgiIGhlaWdodD0iNTAiIHJ4PSI3IiBmaWxsPSIjM2I5Y2U4Ii8+PHJlY3QgeD0iMjIiIHk9IjgwIiB3aWR0aD0iMzgiIGhlaWdodD0iMjYiIHJ4PSI3IiBmaWxsPSIjYzc5N2ZmIi8+PHJlY3QgeD0iNjgiIHk9IjIyIiB3aWR0aD0iMzgiIGhlaWdodD0iMjYiIHJ4PSI3IiBmaWxsPSIjNGZkMjY4Ii8+PHJlY3QgeD0iNjgiIHk9IjU2IiB3aWR0aD0iMzgiIGhlaWdodD0iNTAiIHJ4PSI3IiBmaWxsPSIjZmY4YThiIi8+PC9zdmc+Cg==';
  BM.CSS = `
:host{all:initial;display:block;font:13px/1.45 "Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;color:var(--fg);
 --ctl:color-mix(in srgb,var(--fg) 10%,var(--bg));--ctl2:color-mix(in srgb,var(--fg) 18%,var(--bg));--line:color-mix(in srgb,var(--fg) 17%,var(--bg));--dim:color-mix(in srgb,var(--fg) 66%,var(--bg));
 --t-artist:#d9534f;--t-copyright:#a85fd0;--t-character:#2fa84a;--t-species:#d9702b;--t-general:var(--acc);--t-meta:#b98a1d}
:host([data-dark]){--t-artist:#ff8a8b;--t-copyright:#c797ff;--t-character:#4fd268;--t-species:#ffa06b;--t-meta:#ead084}
:host([hidden]),[hidden]{display:none!important}
*,*::before,*::after{box-sizing:border-box}
/* 滚动条：细，没有底槽和箭头，颜色跟随所在区域。Firefox 只能用后一种写法 */
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-thumb{border:3px solid transparent;border-radius:5px;background:color-mix(in srgb,var(--fg) 26%,transparent) padding-box}
::-webkit-scrollbar-thumb:hover{border-width:2px;background-color:color-mix(in srgb,var(--fg) 48%,transparent)}
@supports not selector(::-webkit-scrollbar){*{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fg) 30%,transparent) transparent}}
button,input,select,textarea{font:inherit;color:inherit;margin:0}
button{cursor:pointer;background:var(--ctl);border:0;border-radius:5px;padding:0 9px;height:26px;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
button:hover{background:var(--ctl2)}
button[aria-pressed=true]{background:var(--acc);color:var(--on)}
button:disabled{opacity:.38;cursor:not-allowed}
button.plain{background:none;padding:0 5px}
button.plain:hover{background:var(--ctl)}
button.plain[aria-pressed=true]{background:none;color:var(--acc)}
input,select,textarea{background:color-mix(in srgb,var(--fg) 4%,var(--bg));border:1px solid var(--line);border-radius:5px;height:26px;padding:0 7px;min-width:0;width:100%}
select option{background:var(--bg);color:var(--fg)}
textarea{height:auto;padding:6px 7px;resize:vertical;font:12px/1.5 Consolas,"Cascadia Mono",monospace}
input::placeholder,textarea::placeholder{color:var(--dim);opacity:1}
input:hover,select:hover{border-color:var(--dim)}
input:disabled{opacity:.45}
:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
input:focus-visible,textarea:focus-visible,select:focus-visible{outline-offset:-1px}
input[type=checkbox]{width:15px;height:15px;accent-color:var(--acc);margin:0;flex:none}
a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}
svg{flex:none}
.dim{color:var(--dim)}
.t-artist{color:var(--t-artist)}.t-copyright{color:var(--t-copyright)}.t-character{color:var(--t-character)}.t-species{color:var(--t-species)}.t-general{color:var(--t-general)}.t-meta{color:var(--t-meta)}

/* ---- 筛选面板：照站点自己的侧栏来。不加框，粗体小标题，选项是链接色的文字；只有真正生效的条件才有底色 ---- */
.panel{--h:23px;--edge:color-mix(in srgb,var(--fg) 38%,var(--bg));--no:color-mix(in srgb,#e0322d 26%,var(--bg));font:var(--fs,13px)/1.45 var(--font,"Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif);margin:0 0 16px;text-align:left;container-type:inline-size}
.panel h3,.panel .tags>summary{display:flex;align-items:center;font-size:1.2em;line-height:1.5;font-weight:700;color:var(--fg);margin:14px 0 3px}
.panel h3:first-child{margin-top:0}
.panel h3 .r{margin:0 -5px 0 auto;display:flex;gap:2px;font-size:.834em;font-weight:400}
.panel button{background:none;color:var(--acc);height:var(--h);padding:0 5px;border-radius:var(--r,3px)}
.panel button:hover{background:var(--ctl)}
.panel button[aria-pressed=true]{background:var(--acc);color:var(--on)}
.panel button.def[aria-pressed=true]{background:none;color:var(--fg);font-weight:700}
.panel button.dim{color:var(--dim)}
.panel button.t-artist{color:var(--t-artist)}.panel button.t-copyright{color:var(--t-copyright)}.panel button.t-character{color:var(--t-character)}.panel button.t-species{color:var(--t-species)}.panel button.t-meta{color:var(--t-meta)}
.panel button[class^=t-][aria-pressed=true]{color:var(--on)}
.panel :is(input,select,textarea){background:var(--bg);border-color:var(--edge);border-radius:var(--r,3px);height:var(--h)}
.panel textarea{height:auto}
.panel input[type=checkbox]{height:14px;width:14px}
.panel input.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}
.search{position:relative;margin-bottom:7px}
.sbox{display:flex;flex-wrap:wrap;gap:3px;align-items:center;background:var(--bg);border:1px solid var(--edge);border-radius:var(--r,3px);padding:3px 32px 3px 3px;min-height:32px;cursor:text}
.sbox:focus-within{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc)}
.panel .sbox input{flex:1 1 70px;width:70px;background:none;border:0;padding:0 3px;height:24px;outline:none}
.panel .search .go{position:absolute;right:0;top:0;height:32px;width:30px;padding:0;background:none;color:var(--acc)}
.chip{display:inline-flex;align-items:center;max-width:100%;height:24px;border-radius:var(--r,3px);background:color-mix(in srgb,var(--fg) 9%,var(--bg));padding:0 0 0 6px;overflow:hidden}
.chip b{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
.chip.neg{background:var(--no)}.chip.neg b{text-decoration:line-through}
.chip.or{background:color-mix(in srgb,#2a9d6f 26%,var(--bg))}
.chip.local{outline:1px dashed var(--acc);outline-offset:-1px}
.panel .chip button{height:24px;width:20px;padding:0;border-radius:0;color:var(--dim)}.panel .chip button:hover{color:var(--fg);background:var(--ctl2)}
.drop{position:absolute;z-index:30;left:0;right:0;top:calc(100% + 2px);min-width:270px;background:var(--bg);border:1px solid var(--edge);border-radius:var(--r,3px);box-shadow:0 6px 18px #0005;overflow:auto;max-height:340px}
.drop[hidden]{display:none}
.opt{display:flex;gap:7px;align-items:baseline;padding:3px 7px;cursor:pointer}
.opt[aria-selected=true],.opt:hover{background:var(--ctl2)}
.opt .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.opt .z{color:var(--dim);white-space:nowrap}.opt .c{margin-left:auto;color:var(--dim);font-size:.92em}
.row,.fold>summary{display:grid;grid-template-columns:2em minmax(0,1fr);gap:0 13px;align-items:start;margin:3px 0}
.lb{font-weight:700;line-height:var(--h);white-space:nowrap}
.set{display:flex;flex-wrap:wrap;gap:1px 2px;margin-left:-5px}
.set>.in{display:contents}
.panel .set input{width:150px;margin-left:5px}
.panel .rate button{color:var(--fg);gap:5px;padding:0 7px 0 5px}
.rate i{width:9px;height:9px;border-radius:50%;background:var(--rc);border:2px solid var(--rc)}
.panel .rate button[aria-pressed=true]{background:none;color:var(--fg)}.panel .rate button[aria-pressed=true]:hover{background:var(--ctl)}
.panel .rate button[aria-pressed=false]{color:var(--dim);text-decoration:line-through}.rate button[aria-pressed=false] i{background:none}
.panel .no button[aria-pressed=true]{background:var(--no);color:var(--fg);text-decoration:line-through}
.sh{border:1.5px solid currentColor;border-radius:1px}.sh.land{width:14px;height:9px}.sh.port{width:9px;height:13px}.sh.square{width:11px;height:11px}
.duo{display:flex;gap:7px;align-items:center}.duo>:is(input,select){flex:1 1 0}.duo:has(>[hidden])>input{max-width:calc(50% - 11px)}
.age{display:flex;gap:6px;align-items:center}.panel .age input{width:36px;flex:none;text-align:center;padding:0 2px}.age .set{margin:0}
.step{align-items:center}.step output{min-width:2.4em;text-align:center;font-weight:700;cursor:default}
.panel .step button{width:23px;padding:0}
.note{font-size:.92em;line-height:1.5;color:var(--dim);margin:5px 0}
.set .note{margin:0 0 0 5px;line-height:var(--h)}
.note.warn{color:var(--fg);background:color-mix(in srgb,#e0a030 22%,var(--bg));border-radius:var(--r,3px);padding:5px 8px}
details{border-top:1px solid var(--line);margin-top:9px;padding-top:7px}
summary{cursor:pointer;color:var(--dim);list-style:none;display:flex;align-items:center;gap:5px;line-height:24px;border-radius:4px}
summary::-webkit-details-marker{display:none}
summary::before{content:"";border:4px solid transparent;border-left-color:currentColor;margin:0 -1px 0 2px}
details[open]>summary::before{transform:rotate(90deg);transform-origin:25% 50%}
summary:hover{color:var(--fg)}
.panel details{border:0;margin:0;padding:0}
.panel summary::before{content:none}
.panel summary::after{content:"";width:6px;height:6px;border:solid var(--dim);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:0 5px 3px auto;flex:none}
.panel details[open]>summary::after{transform:rotate(225deg);margin-bottom:-3px}
.fold>summary{grid-template-columns:2em minmax(0,1fr) auto;align-items:center;line-height:var(--h);color:var(--fg);margin:0}.panel .fold{margin:3px 0}
.fold .val{color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fold>summary:hover .val{color:var(--fg)}
.fold[open]{border-left:2px solid var(--line)!important;padding-left:9px!important;margin:5px 0 9px!important}
.ck{display:flex;gap:7px;align-items:center;line-height:var(--h);cursor:pointer}
.hubs{display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;justify-items:start;gap:1px 0;margin:9px 0 0;padding:6px 0;border:solid var(--line);border-width:1px 0}
.panel .hubs button{padding:0 3px;margin:0 -3px}
.pre{position:relative}.panel .pre .x{position:absolute;z-index:2;right:-5px;top:-6px;width:16px;height:16px;line-height:1;font-size:12px;padding:0;border-radius:50%;background:var(--fg);color:var(--bg);opacity:0;pointer-events:none}.panel .pre:hover .x,.panel .pre .x:focus-visible{opacity:1;pointer-events:auto;transition:opacity .1s .35s}
.tags h4{font-size:12px;font-weight:600;margin:9px 0 2px;color:var(--dim)}
.panel .grp>summary{font-weight:700;color:var(--fg);line-height:20px;margin:6px 0 0}
.tg{display:flex;align-items:center;gap:1px;line-height:23px}
.tg .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;padding-left:3px}
.tg .n:hover{text-decoration:underline}.tg .n i{font-style:normal;color:var(--dim);margin-left:5px;font-size:.92em}
.tg .c{color:var(--dim);font-size:.92em;padding-left:5px}
.tg button{width:20px;height:21px;padding:0;background:none;color:var(--dim)}.tg button:hover{background:var(--ctl2);color:var(--fg)}
.tg .fol{opacity:.45}.tg:hover .fol,.tg .fol:focus-visible,.tg .fol[aria-pressed=true]{opacity:1}.tg .fol[aria-pressed=true]{background:none;color:var(--acc)}
.tg .pin{opacity:0}.tg:hover .pin,.tg .pin:focus-visible{opacity:1}
.panel .tg{line-height:20px}.panel .tg button{width:15px;height:20px;padding:0;color:var(--acc)}.panel .tg :is(.pin,.fol){width:20px;color:var(--dim)}.panel .tg .fol[aria-pressed=true]{background:none;color:var(--acc)}.panel .tg .c{min-width:26px;text-align:right}
/* 往下翻时面板留在屏幕左侧，和抽屉里一样自己滚动。四周往外多占一点，按钮边缘才不会被裁掉，也给滚动条留出位置 */
@media(min-width:821px){:host([data-stick]){position:sticky!important;top:0!important;z-index:3!important;margin:-8px -12px 8px -7px!important}
:host([data-stick]) .panel{max-height:100vh;overflow:hidden auto;scrollbar-gutter:stable;margin:0;padding:8px 5px 8px 7px;background:var(--bg)}:host([data-stick]) .drop{min-width:0}}
@media(max-width:820px){:host([data-brief]) .panel{margin-bottom:0}:host([data-brief]) .panel>:not(.search){display:none!important}}
@container (max-width:215px){.row{grid-template-columns:1fr}.hubs{grid-template-columns:repeat(2,auto)}}

/* ---- 图墙 ---- */
/* 宽度带小数时，背景会比图窄 1 像素，两侧用阴影多盖 2 像素 */
.bar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;padding:6px 0;margin-bottom:6px;background:var(--bg);box-shadow:-2px 0 var(--bg),2px 0 var(--bg)}
.bar .stat{margin-right:auto;color:var(--dim);display:flex;gap:10px;flex-wrap:wrap;align-items:center}.bar .stat b{color:var(--fg);font-weight:600}
.bar>button{background:none;color:var(--acc);padding:0 7px;border-radius:var(--r,5px)}.bar>button:hover{background:var(--ctl)}.bar>button[aria-pressed=true]{background:var(--acc);color:var(--on)}
.bar>button[aria-busy=true]{opacity:1;color:var(--dim);background:none;cursor:default}.bar>button[aria-busy=true] svg{animation:sp 1s linear infinite}
@media(max-width:480px){.bar{gap:4px}.bar>button{padding:0 3px}.bar .tx{display:none}.bar>button:has(.tx){padding:0 6px}} /* 手机上有些按钮只留图标，工具栏才放得进一行 */
.bar .stat button{height:auto;padding:0;background:none;color:inherit;text-decoration:underline dotted;text-underline-offset:3px}
.bar .stat .lost{color:color-mix(in srgb,#e0322d 72%,var(--fg))}
.wall{display:flex;gap:var(--gap,8px);align-items:flex-start;min-height:60px}
.col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:var(--gap,8px)}
.card{position:relative;display:block;border-radius:5px;overflow:hidden;background:var(--ctl);content-visibility:auto;contain-intrinsic-size:0 auto 240px;outline-offset:-3px}
.card>a{display:block}
.card img,.card video{display:block;width:100%;height:auto;object-fit:cover}
.wall.sq .card,.wall.sq .card>a{aspect-ratio:1}.wall.sq .card img,.wall.sq .card video{height:100%}
.card.seen:not(:hover)>a{opacity:.42}
.card.blur:not(:hover)>a{filter:blur(18px)}
.card.sel{outline:3px solid var(--acc)}
.card .top{position:absolute;left:5px;top:5px;display:flex;gap:3px;pointer-events:none}
.badge{background:#000a;color:#fff;border-radius:3px;font-size:11px;line-height:17px;padding:0 5px;font-weight:600}
.card img{color:transparent}
.card .top{max-width:calc(100% - 26px)}.badge{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge.stack{pointer-events:auto;cursor:pointer;height:17px;gap:2px}.badge.stack:hover{background:var(--acc);color:var(--on)}
.dot{position:absolute;right:7px;top:7px;width:9px;height:9px;border-radius:50%;background:var(--rc);box-shadow:0 0 0 1.5px #0007;pointer-events:none}
.wall.one .dot{display:none}
.wall.stale{opacity:.35;pointer-events:none;transition:opacity .15s .1s}
.card .ov{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:1px;padding:22px 5px 4px;background:linear-gradient(transparent,#000b);color:#fff;font-size:12px;opacity:0;pointer-events:none}
.card:hover .ov,.card:focus-within .ov{opacity:1}
.card .ov span{margin-right:auto;padding-left:3px;text-shadow:0 1px 2px #000;white-space:nowrap;overflow:hidden}
.card .ov .src{display:contents}.card .ov a{display:inline-flex;align-items:center;justify-content:center;border-radius:5px}
.card .ov :is(button,a){pointer-events:auto;flex:none;background:none;color:#fff;width:27px;height:25px;padding:0}.card .ov :is(button,a):hover{background:#fff4}
.card .ov button[aria-pressed=true]{color:#ffd24a}
.card.on-star::before{content:"";position:absolute;z-index:1;right:0;bottom:0;border:9px solid transparent;border-right-color:#ffd24a;border-bottom-color:#ffd24a;pointer-events:none}
.card:hover::before{display:none}
.card .pk{position:absolute;right:5px;top:5px;width:24px;height:24px;padding:0;background:#0009;color:#fff;display:none}
.wall.picking .card .pk{display:flex}.wall.picking .dot{display:none}.card.sel .pk{background:var(--acc);color:var(--on)}
.missing{display:flex;align-items:center;justify-content:center;text-align:center;min-height:110px;color:var(--dim);padding:10px;font-size:12px}
.tail{padding:22px 0 60px;text-align:center;color:var(--dim);display:flex;flex-direction:column;gap:8px;align-items:center}
.tail .err{color:var(--fg);max-width:56ch}
.empty{padding:46px 0 10px;text-align:center;color:var(--fg);line-height:1.8;width:100%}
.spin{width:20px;height:20px;border-radius:50%;border:2.5px solid var(--line);border-top-color:var(--acc);animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(1turn)}}
.pill{position:fixed;z-index:2147483400;left:16px;bottom:16px;display:flex;gap:9px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:8px 12px;box-shadow:0 6px 26px #0006;max-width:min(92vw,520px)}
.pill .spin{width:15px;height:15px;border-width:2px}

/* ---- 浮层 ---- */
.drawer{position:fixed;z-index:2147483000;left:0;top:0;bottom:0;width:320px;max-width:92vw;background:var(--bg);box-shadow:4px 0 30px #0008;overflow:auto;padding:10px}
.scrim{position:fixed;inset:0;z-index:2147482999;background:#0006}
.toasts{position:fixed;z-index:2147483600;left:50%;bottom:78px;transform:translateX(-50%);width:max-content;display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none}
.toast{background:#1d1f27;color:#fff;border-radius:6px;padding:8px 14px;box-shadow:0 4px 18px #0007;max-width:min(92vw,900px)}.toast.bad{background:#8e2f2f}.toast button{pointer-events:auto;height:28px;margin:-5px -9px -5px 8px;background:none;color:#8cc8ff;font-weight:600}.toast button:hover{background:#ffffff24}
.pickbar{position:fixed;z-index:2147482900;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:5px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:7px 9px 7px 14px;box-shadow:0 6px 26px #0007;max-width:96vw;flex-wrap:wrap}
.pickbar b{margin-right:8px}
.dock{position:fixed;z-index:2147482900;right:16px;bottom:16px;display:flex;gap:4px;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:6px;box-shadow:0 6px 26px #0006}
.menu{position:fixed;z-index:2147483500;min-width:170px;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:7px;padding:4px;box-shadow:0 8px 28px #0008;display:flex;flex-direction:column;max-width:min(420px,calc(100vw - 12px));max-height:calc(100vh - 12px);overflow:auto;user-select:none}
.menu>*{flex:none}.menu hr{border:0;border-top:1px solid var(--line);margin:4px 0;width:100%}
.menu span{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis}.menu svg{flex:none;opacity:.75}.menu kbd{font:inherit;color:var(--dim);padding-left:14px}
.menu .ask{margin:5px 9px 7px;max-width:240px;color:var(--dim);line-height:1.6}
.ghost{position:fixed;left:0;top:0;z-index:2147483600;pointer-events:none;display:flex;gap:8px;align-items:center;max-width:240px;padding:4px 10px 4px 5px;background:var(--acc);color:var(--on);border-radius:6px;box-shadow:0 4px 16px #0007;white-space:nowrap}.ghost.no{background:var(--ctl2);color:var(--fg)}.ghost img{width:40px;height:40px;object-fit:cover;border-radius:3px;margin:0 0 0 0}
.dragging,.dragging *{cursor:grabbing!important;user-select:none}
.menu button,.menu a{height:28px;justify-content:flex-start;background:none;border-radius:4px;padding:0 9px;color:inherit;display:flex;align-items:center;gap:7px}.menu button:hover,.menu a:hover,.menu .on{background:var(--ctl2);text-decoration:none}

/* ---- 看图器：固定深色，图片才是主角 ---- */
.vw a:not([class]){color:color-mix(in srgb,var(--acc) 55%,#fff)}
.vw{--bg:#16171c;--fg:#e8e9ee;position:fixed;inset:0;z-index:2147483200;background:#0d0e12f5;color:var(--fg);display:grid;grid-template-columns:minmax(0,1fr) auto;
 --ctl:#ffffff17;--ctl2:#ffffff2b;--line:#ffffff24;--dim:#a4a7b3;--t-artist:#ff8a8b;--t-copyright:#c797ff;--t-character:#4fd268;--t-species:#ffa06b;--t-general:#e8e9ee;--t-meta:#ead084}
.vw .stage{position:relative;overflow:hidden;touch-action:none;user-select:none}
.vw .pic{position:absolute;left:0;top:0;transform-origin:0 0;cursor:grab;max-width:none;display:block}
.vw .pic.drag{cursor:grabbing}
.vw .nav{position:absolute;top:0;bottom:var(--ctl,0);width:13%;min-width:52px;background:none;border-radius:0;height:auto;color:#fff;opacity:0}
.vw .nav:hover,.vw .nav:focus-visible{opacity:.85;background:linear-gradient(90deg,#0007,transparent)}.vw .nav.next{right:0}.vw .nav.next:hover{background:linear-gradient(-90deg,#0007,transparent)}.vw .nav.prev{left:0}
.vw .hud{position:absolute;left:12px;top:10px;display:flex;gap:8px;align-items:center;font-size:12px;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none}
.vw .tools{position:absolute;right:10px;top:8px;display:flex;gap:3px;background:#0008;border-radius:7px;padding:3px}
.vw .tools button{width:30px;height:28px;padding:0;background:none}.vw .tools button:hover{background:#fff3}
.vw .pile{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);display:flex;gap:6px;max-width:calc(100% - 16px);overflow:auto hidden;padding:4px;border-radius:9px;background:#0009;touch-action:pan-x}
.vw .pile button{position:relative;flex:none;width:64px;height:64px;padding:0;border:2px solid transparent;overflow:hidden;background:#fff2;opacity:.65}.vw .pile button:hover{opacity:1}.vw .pile button[aria-pressed=true]{border-color:var(--acc);opacity:1}
.vw .pile img{width:100%;height:100%;object-fit:cover}.vw .pile .blur{filter:blur(8px)}.vw .pile span{position:absolute;left:0;right:0;bottom:0;background:#000a;color:#fff;font-size:10px;line-height:14px}
.vw .side{width:300px;background:var(--bg);overflow:auto;padding:12px 12px 30px;border-left:1px solid var(--line)}
@media(min-width:761px){.vw.flip{grid-template-columns:auto minmax(0,1fr)}.vw.flip>*{grid-row:1}.vw.flip .stage{grid-column:2}.vw.flip .side{grid-column:1;border-left:0;border-right:1px solid var(--line)}}
.vw .side h3{margin:0 0 8px;font-size:14px;font-weight:600;display:flex;gap:8px;align-items:center}.vw .side h3 button{flex:none;width:30px;height:26px;margin:-3px 0 -3px auto;padding:0;background:none;color:var(--dim)}.vw .side h3 button:hover{background:var(--ctl2);color:var(--fg)}
.vw .kv{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:12px;margin:8px 0 10px}.vw .kv dt{color:var(--dim)}.vw .kv dd{margin:0;overflow-wrap:anywhere}
.vw .acts{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:8px 0}
.vw .nt{position:absolute;border:1px solid #fff9;background:#fff3;cursor:help}
.vw .nt:hover{background:#fff5;z-index:2}
.vw .nt span{display:none;position:absolute;left:0;top:calc(100% + 3px);background:#fffff0;color:#111;padding:5px 9px;border-radius:4px;width:max-content;max-width:300px;font-size:14px;white-space:pre-wrap;line-height:1.45}.vw .nt:hover span{display:block}
.found{font-size:12px;line-height:1.7}
@media(max-width:760px){.vw{grid-template-columns:1fr}.vw .side{position:absolute;right:0;top:46px;bottom:0;max-width:84vw;border-top:1px solid var(--line);border-top-left-radius:9px}.vw.flip .side{right:auto;left:0;border-left:0;border-right:1px solid var(--line);border-radius:0 9px 0 0}}
@media(max-width:760px){.pill{left:8px;bottom:74px}.pickbar{width:max-content;padding:7px 9px}.pickbar b{margin-right:2px}}
/* 触屏没有悬停：操作按钮常显，按钮加大 */
@media(hover:none){.card .ov{opacity:1}.card .ov :is(button,a){width:34px;height:32px;flex:0 1 34px}.card .ov span{flex:0 9999 auto}.panel{--h:32px}.tg .pin{opacity:1}.panel .tg{line-height:30px}.panel .tg button{width:28px;height:30px}.bar button,.pickbar button{min-height:32px}.vw .nav{display:none}}
@media(prefers-reduced-motion:reduce){.spin{animation-duration:3s}}
`;
  BM.RC = { g: '#46b36b', s: '#d8b02c', q: '#e07f2f', e: '#d9443f' };

  // 有的浏览器不让脚本用构造样式表，退回普通 <style>。
  const sheets = new Map();
  BM.addCss = (root, css) => {
    try {
      let s = sheets.get(css);
      if (!s) { s = new CSSStyleSheet(); s.replaceSync(css); sheets.set(css, s); }
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, s];
      if (root.adoptedStyleSheets.length) return;
    } catch {}
    (root.head || root.documentElement || root).append(BM.h('style', {}, css));
  };
  BM.shadow = (host) => {
    const root = host.attachShadow({ mode: 'open' });
    BM.addCss(root, BM.CSS);
    host.dataset.bm = '';
    // 在面板里打字时，别触发站点自己的快捷键。
    for (const t of ['keydown', 'keyup', 'keypress']) host.addEventListener(t, (e) => e.stopPropagation());
    BM.paint(host);
    return root;
  };

  // ---------- 取站点配色 ----------
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const hosts = new Set(), TYPED = ['t-artist', 't-copyright', 't-character', 't-species', 't-general', 't-meta'];
  let theme = { bg: '#1e1e2c', fg: '#d6d8e4', acc: '#3b9ce8', on: '#fff', dark: true };
  BM.paint = (host) => {
    hosts.add(host);
    for (const k of ['bg', 'fg', 'acc', 'on', 'font', 'fs', 'r', ...TYPED]) theme[k] ? host.style.setProperty(`--${k}`, theme[k]) : host.style.removeProperty(`--${k}`);
    host.toggleAttribute('data-dark', theme.dark);
  };
  BM.setTheme = (t) => { theme = { ...theme, ...t }; for (const h of hosts) h.isConnected || h.parentNode ? BM.paint(h) : hosts.delete(h); };
  // 字体、字号、圆角和各类标签的颜色，照着站点的侧栏来。颜色的量法：往它的标签列表里放一个假标签，读完就拿走。
  const readSide = (doc) => {
    const out = {}, list = doc.querySelector('#tag-sidebar, #tag-list, .tag-list, #tag-box'), box = doc.querySelector('input[name=tags], #tags, #tags-search');
    const cs = getComputedStyle(list?.querySelector('li') || list || doc.body), px = parseFloat(cs.fontSize);
    // 站点写的通用字体（sans-serif）后面再接中文字体就轮不到了，先去掉。
    const font = cs.fontFamily.split(',').map((x) => x.trim()).filter((x) => x && !/^(ui-)?(sans-serif|serif|system-ui|monospace)$/.test(x)).join(', ');
    out.font = `${font ? font + ', ' : ''}"Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif`;
    out.fs = `${Math.min(14, Math.max(12, px || 13))}px`;
    if (box) out.r = `${Math.min(6, parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0)}px`;
    for (const k of TYPED) out[k] = '';
    if (!list) return out;
    const ul = list.matches('ul') ? list : list.querySelector('ul') || list;
    const look = (cls) => { const li = BM.h('li', { class: cls }, BM.h('a', { href: '#', class: cls }, 'x')); ul.append(li); const c = getComputedStyle(li.firstChild).color; BM.drop(li); return c; };
    const base = (out['t-general'] = look('tag-type-general tag-type-0'));
    // 有的站（Safebooru.org）所有标签一个色，那就保留自己的配色，好歹分得清。
    for (const [k, cls] of [['artist', 'tag-type-artist tag-type-1'], ['copyright', 'tag-type-copyright tag-type-3'], ['character', 'tag-type-character tag-type-4'], ['species', 'tag-type-species'], ['meta', 'tag-type-metadata']]) { const c = look(cls); if (c !== base) out[`t-${k}`] = c; }
    return out;
  };
  BM.readTheme = (doc) => {
    let bg = null;
    for (const el of [doc.body, doc.documentElement]) {
      const c = rgb(getComputedStyle(el).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) { bg = c.slice(0, 3); break; }
    }
    bg ||= [255, 255, 255];
    const dark = lum(bg) < 0.45;
    let fg = rgb(getComputedStyle(doc.body).color).slice(0, 3);
    if (Math.abs(lum(fg) - lum(bg)) < 0.4) fg = dark ? [225, 227, 235] : [34, 36, 42];
    const link = [...doc.querySelectorAll('nav a, #navbar a, #main-menu a, .sidebar a, aside a, a')].find((a) => a.offsetParent && !a.closest('[data-bm]'));
    let acc = link ? rgb(getComputedStyle(link).color).slice(0, 3) : [59, 156, 232];
    if (Math.abs(lum(acc) - lum(bg)) < 0.18 || Math.max(...acc) - Math.min(...acc) < 30) acc = dark ? [77, 163, 236] : [20, 104, 190];
    const s = (c) => `rgb(${c.join(',')})`;
    return { bg: s(bg), fg: s(fg), acc: s(acc), on: lum(acc) > 0.55 ? '#14151a' : '#fff', dark, ...readSide(doc) };
  };
})();
