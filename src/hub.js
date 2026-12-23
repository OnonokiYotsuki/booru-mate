// 聚合页：多站一起搜、本地收藏、关注、观看历史、口味、设置。
// 油猴没有自己的页面，所以借一个图站的帮助页，把原内容藏起来，自己铺满。
(() => {
  const BM = globalThis.BM, { h } = BM;
  const HASH = '#bmhub=';
  BM.isHub = () => location.hash.startsWith(HASH);
  // 借哪个站的页面：
  // Danbooru 的图片服务器要过人机验证，只有在它自己的页面上，浏览器才会带上验证记录。所以名单里有它的图，就借它的页面。
  // 其他情况借当前这个站的；e621、AIBooru 的页面不让显示别的站的图，改借 Safebooru.org。
  const PAGES = { moebooru: '/static/more', danbooru: '/static/keyboard_shortcuts' };
  const HEAD = { stars: 'c:', views: 'v:' };
  const danOf = (view) => (view === 'subs' ? BM.subList().map((s) => s.host) : HEAD[view] ? GM_listValues().filter((k) => k.startsWith(HEAD[view])).map((k) => k.split(':')[1]) : []).filter(BM.isDan);
  BM.hubUrl = (view, state) => {
    const here = BM.siteOf(location.host), dan = danOf(view);
    let site = here && !here.custom && (BM.isDan(here.host) || /^(moebooru|gelbooru|gelbooru02|safebooru)$/.test(here.engine)) ? here : BM.siteOf('safebooru.org');
    if (dan.length && !dan.includes(site.host)) site = BM.siteOf(dan.includes('danbooru.donmai.us') ? 'danbooru.donmai.us' : dan[0]);
    const q = state && BM.compact(state);
    return site.base + (PAGES[site.engine] || '/index.php?page=help&topic=cheatsheet') + HASH + view + (q && Object.keys(q).length ? '=' + encodeURIComponent(JSON.stringify(q)) : '');
  };
  // 借来的页面是不是真的打开了。人机验证页、维护页不能盖住，否则验证永远过不去。
  BM.hubReady = () => !/^just a moment/i.test(document.title) && (!BM.isDan(location.host) || !!document.querySelector('meta[name="csrf-token"]'));

  BM.runHub = async () => {
  const css = () => { const dark = matchMedia('(prefers-color-scheme: dark)').matches; BM.setTheme(dark ? { bg: '#1e1f2b', fg: '#d9dbe6', acc: '#3b9ce8', on: '#fff', dark } : { bg: '#fbfbfd', fg: '#262832', acc: '#0b6bc2', on: '#fff', dark }); };
  css();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', css);
  if (!BM.isDan(location.host)) document.head.append(h('meta', { name: 'referrer', content: 'no-referrer' })); // 有的站看到别站来源就不给图
  document.querySelectorAll('link[rel~=icon]').forEach((l) => BM.drop(l));
  document.head.append(h('link', { rel: 'icon', href: BM.ICON }));

  const host = h('div'), root = BM.shadow(host), main = h('main'), nav = h('nav', { role: 'tablist' });
  BM.addCss(root, BM.HUB_CSS);
  // 图站自己的样式会盖过影子根外壳，所以背景画在里面这一层上。
  root.append(h('div', { class: 'page' }, h('header', {}, h('h1', {}, 'Booru 伴侣'), nav), main));
  host.style.setProperty('margin', '0', 'important');
  host.style.setProperty('padding', '0', 'important');
  document.documentElement.append(host);

  const VIEWS = { search: '多站一起搜', subs: '关注', stars: '本地收藏', views: '观看历史', taste: '我的口味', settings: '设置' };
  const tabs = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, h('button', { type: 'button', role: 'tab', onclick: () => { const to = new URL(BM.hubUrl(k)); if (to.origin === location.origin) location.hash = to.hash; else location.href = to.href; } }, v)]));
  nav.append(...Object.values(tabs));

  // ---------- 图墙：搜索和收藏共用一个 App ----------
  let app, mode;
  const wrap = h('div', { class: 'cols' }), left = h('div', {}), right = h('div', {}), srcs = h('div', { class: 'srcs' }), pbox = h('div', {});
  const feed = BM.makeFeed({ reload: () => mode === 'subs' && app.search(true), app: () => app });
  const stars = BM.makeStars({ reload: () => mode === 'stars' && app.search(true), app: () => app });
  const views = BM.makeViews({ reload: () => mode === 'views' && app.search(true), app: () => app });
  wrap.append(left, right);
  const usable = BM.allSites().filter((s) => !BM.settings.disabled[s.host] && (!s.apiKey || BM.settings.creds[s.host]?.key));
  const canUse = (x) => usable.some((s) => s.host === x);
  let saved = await BM.store.get('hubSites', ['safebooru.donmai.us', 'yande.re', 'safebooru.org', 'gelbooru.com']), picked = saved.filter(canUse);
  const multi = () => new BM.MultiSource(usable.filter((s) => picked.includes(s.host)), BM.http);
  const drawSrcs = () => srcs.replaceChildren(...usable.map((s) => h('button', { type: 'button', 'aria-pressed': String(picked.includes(s.host)), title: s.host, onclick: async () => {
    const next = picked.includes(s.host) ? picked.filter((x) => x !== s.host) : [...picked, s.host];
    if (!next.length) return app.toast('至少留一个站', true);
    picked = next;
    BM.store.set('hubSites', (saved = [...picked, ...saved.filter((x) => !canUse(x))])); // 这台电脑用不了的站也留着，别的电脑可能在用
    drawSrcs();
    app.source = multi();
    app.panel.sync();
    app.search(true);
  } }, s.short)));
  drawSrcs();
  BM.store.on('hubSites', (v) => { saved = v || []; picked = saved.filter(canUse); drawSrcs(); });
  const saveHash = (st) => history.replaceState(null, '', `${HASH}${mode}${Object.keys(BM.compact(st)).length ? '=' + encodeURIComponent(JSON.stringify(BM.compact(st))) : ''}`);

  function wall(m, state) {
    main.replaceChildren(wrap);
    if (!app) {
      app = new BM.App({ source: multi(), state: state || BM.emptyState(), onUrl: (st) => saveHash(st), onUnstar: () => mode === 'stars' && app.search(true) });
      document.documentElement.append(app.ovHost);
      pbox.append(app.panel.host);
      app.onForget = views.forget;
      app.tip = () => (mode === 'subs' ? feed.tip() : mode === 'stars' ? stars.tip() : mode === 'views' ? views.tip() : '');
      stars.attach(() => mode === 'stars');
      left.append(srcs, feed.side, stars.side, views.side, pbox);
      right.append(feed.bar, views.bar, app.grid.host);
      app.watchPanel();
    }
    srcs.hidden = m !== 'search';
    // 关注页左边放名单，筛选面板收进图墙上方的「筛选」按钮里。
    feed.side.hidden = feed.bar.hidden = m !== 'subs';
    views.side.hidden = views.bar.hidden = m !== 'views';
    stars.side.hidden = m !== 'stars';
    pbox.hidden = m === 'subs';
    pbox.className = m === 'views' ? 'tuck' : ''; // 窄屏上历史页的面板也收进「筛选」按钮，不把图挤下去
    app.moveTo = m === 'stars' ? stars.menu : null;
    app.plain = m === 'views';
    app.noSeen = m === 'views' || m === 'stars';
    if (mode === m && !state) return;
    mode = m;
    app.source = m === 'search' ? multi() : m === 'subs' ? feed.source : m === 'views' ? views.source : stars.source;
    app.state = state || BM.emptyState();
    if (app.source.keep) app.state = BM.expand(app.source.keep(BM.compact(app.state)));
    app.tagApi.state = app.state;
    app.panel.sync();
    app.plan = null;
    if (m === 'views') views.start();
    if (m === 'stars') stars.start();
    app.search(true, 1, { silent: true });
    if (m === 'subs') feed.start();
  }

  // ---------- 口味 ----------
  async function taste(box) {
    const posts = BM.allStars();
    if (posts.length < 5) return box.append(h('h2', {}, '我的口味'), h('p', {}, `这里按你的本地收藏统计常看的画师、角色和标签，再据此推荐搜索。现在有 ${posts.length} 张收藏，到 5 张就能用。`));
    const cnt = { artist: new Map(), character: new Map(), copyright: new Map(), general: new Map() };
    for (const p of posts) for (const t of p.tags) { const ty = BM.typeOf(t, p); if (cnt[ty]) cnt[ty].set(t, (cnt[ty].get(t) || 0) + 1); }
    const top = (m, n) => [...m].filter(([t]) => !/^(original|highres)$/.test(t)).sort((a, b) => b[1] - a[1]).slice(0, n);
    // 一般标签按"比全站平均多多少"排，否则永远是 1girl 和 solo。
    let general = top(cnt.general, 90), lifted = false;
    try {
      const all = await BM.engines.danbooru.counts(BM.SITES[0], general.map((x) => x[0]), BM.http), TOTAL = 9.5e6;
      general = general.filter(([t, n]) => n >= Math.max(2, posts.length * 0.03) && all[t]).map(([t, n]) => [t, n, n / posts.length / (all[t] / TOTAL)]).sort((a, b) => b[2] * Math.sqrt(b[1]) - a[2] * Math.sqrt(a[1]));
      lifted = true;
    } catch {}
    general = general.slice(0, 15);
    const go = (tags) => (location.hash = `${HASH}search=${encodeURIComponent(JSON.stringify({ tags }))}`);
    const chart = (title, list) => {
      if (!list.length) return [];
      const max = Math.max(...list.map((x) => x[1]));
      return [h('h2', {}, title), h('div', { class: 'bars' }, list.flatMap(([t, n]) => [h('button', { type: 'button', title: `搜 ${t}`, onclick: () => go([t]) }, BM.tr(t) || t.replace(/_/g, ' ')), h('i', { style: { width: `${(n / max) * 100}%` } }), h('span', { class: 'dim small' }, `${n} 张`)]))];
    };
    const A = top(cnt.artist, 12), C = top(cnt.character, 12), W = top(cnt.copyright, 8);
    const pick = (l) => { let r = Math.random() * l.reduce((a, x) => a + x[1], 0); for (const x of l) if ((r -= x[1]) <= 0) return x[0]; return l[0]?.[0]; };
    const lucky = () => { const r = Math.random(); if (r < 0.4 && A.length) return go([pick(A)]); if (r < 0.7 && C.length) return go([pick(C)]); const a = pick(general), b = pick(general.filter((x) => x[0] !== a)); go([a, b].filter(Boolean)); };
    box.append(h('h2', {}, '我的口味'), h('p', {}, `根据 ${posts.length} 张本地收藏统计，只在你的浏览器里算。点名字就去搜。`), h('div', { class: 'acts' }, h('button', { class: 'main', type: 'button', onclick: lucky }, '按口味抽一组')),
      ...chart('常收藏的画师', A), ...chart('常收藏的角色', C), ...chart('常收藏的作品', W), ...chart(lifted ? '比别人更偏爱的标签' : '常出现的标签', general));
  }

  // ---------- 设置 ----------
  async function settings(box) {
    const S = BM.settings, save = (p) => BM.saveSettings(p);
    const text = (key, props = {}) => h('input', { type: 'text', value: String(S[key]), onchange: (e) => save({ [key]: e.target.value }), ...props });
    const num = (key, min, max) => h('input', { type: 'number', min: String(min), max: String(max), value: String(S[key]), style: { width: '110px' }, onchange: async (e) => { const v = Math.min(max, Math.max(min, +e.target.value || min)); e.target.value = v; await save({ [key]: v }); } });
    const ck = (key, label) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: S[key], onchange: (e) => save({ [key]: e.target.checked }) }), label);
    const folders = BM.dlFolders(), shown = (n) => (folders ? n : BM.flatName(n));
    const demo = BM.makePost({ site: 'yande.re', id: 12345, md5: '9593c6f5c5362c50797fd1367ef03026', tags: 'hatsune_miku vocaloid sheep_artist twintails', byType: { artist: ['sheep_artist'], character: ['hatsune_miku'], copyright: ['vocaloid'], general: ['twintails'] }, rating: 'g', score: 88, w: 2000, h: 3000, ext: 'png', created: Date.now() });
    const show = h('code', {});
    const tpl = text('nameTpl', { oninput: (e) => (show.textContent = shown(BM.fileName(demo, e.target.value))) });
    show.textContent = shown(BM.fileName(demo, S.nameTpl));
    const F = (label, ctl, hint) => h('div', { class: 'f' }, h('span', {}, label), ctl, hint && h('div', { class: 'h' }, hint));

    box.append(h('h2', {}, '下载'),
      F('文件名', tpl, ['保存为 ', show]),
      F('', h('div', { class: 'small dim' }, '可用：{site} {id} {md5} {artist} {character} {copyright} {rating} {score} {date} {w} {h} {tags} {ext}，斜杠分文件夹')),
      F('', h('div', { class: 'small dim' }, folders ? '油猴的下载模式是「浏览器 API」，会按斜杠存进子文件夹。' : '油猴现在的下载模式存不了子文件夹，斜杠会换成横杠。想分文件夹：批量下载时用「打包 zip」，或到油猴的设置里（配置模式选「高级」）把下载模式改成「浏览器 API」。')),
      F('', ck('sidecar', '同时存一个同名 .txt，写入全部标签')),
      h('p', { class: 'small dim' }, '逐张下载时，浏览器第一次会问能不能下载多个文件，选允许；如果每张都弹保存窗口，到浏览器的下载设置里关掉「下载前询问每个文件的保存位置」。'),
      h('h2', {}, '看图'), F('放映间隔（秒）', num('slideSec', 1, 120)),
      F('联网查标签中文名', ck('onlineZh', '内置词典没有时，把标签名发给 Danbooru 百科查别名')));

    box.append(h('h2', {}, 'API 密钥'), h('p', {}, 'Gelbooru 填了以后能按时间和尺寸筛；Rule34 填了以后能拿到完整信息，也能加入多站一起搜。不填也能用网页方式浏览。密钥只存在这个浏览器里。'));
    for (const s of BM.allSites().filter((x) => x.keyOpt)) {
      const c = S.creds[s.host] || {}, user = h('input', { type: 'text', value: c.user || '', placeholder: 'user_id' }), key = h('input', { type: 'password', value: c.key || '', placeholder: 'api_key', autocomplete: 'off' });
      const put = () => save({ creds: { ...BM.settings.creds, [s.host]: { user: user.value.trim(), key: key.value.trim() } } });
      user.onchange = key.onchange = put;
      box.append(F(s.short, h('div', { style: { display: 'grid', gridTemplateColumns: '120px 1fr', gap: '6px' } }, user, key), ['在 ', h('a', { href: `${s.base}/index.php?page=account&s=options`, target: '_blank', rel: 'noopener' }, '账号选项页'), ' 底部可以找到']));
    }

    box.append(h('h2', {}, '在哪些站启用'), h('div', { class: 'checks' }, BM.allSites().map((s) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: !S.disabled[s.host], onchange: (e) => { const d = { ...BM.settings.disabled }; e.target.checked ? delete d[s.host] : (d[s.host] = true); save({ disabled: d }); } }), s.short))),
      h('p', { class: 'small dim' }, '其他用同类程序搭的站：到油猴里打开本脚本的「设置」，在「用户匹配」里加上 https://网址/*，再打开那个站的图片列表，会自动识别。'));

    const file = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => {
      try {
        const d = JSON.parse(await file.files[0].text());
        if (d.app !== 'booru-mate') throw new Error('不是 Booru 伴侣导出的文件');
        const keep = Object.fromEntries(Object.entries(d.data).filter(([k]) => /^(settings|presets|subs|history|subGroups|starGroups|c:.+|v:.+)$/.test(k)));
        BM.mergeSeen(Object.fromEntries(Object.entries(d.data).filter(([k]) => k.startsWith('seen:')))); // 看过的记录是并进来，不是换掉
        if (keep.settings) { keep.settings = { ...keep.settings, creds: BM.settings.creds }; BM.stampSettings(Object.keys(keep.settings)); }
        BM.kv.set(keep);
        msg.textContent = `已导入 ${Object.keys(keep).filter((k) => k.startsWith('c:')).length} 张收藏和其他设置，刷新后生效`;
      } catch (e) { msg.textContent = `导入失败：${e.message}`; }
    } });
    box.append(...BM.syncBox(F));
    const msg = h('span', { class: 'dim' });
    box.append(h('h2', {}, '备份'), h('div', { class: 'acts' },
      h('button', { type: 'button', onclick: async () => {
        const all = BM.kv.get(null);
        for (const k in all) if (/^(trCache|trPause|subsAt|setAt|groupsShut|clear\w+|sync.*|f:.+)$/.test(k)) delete all[k]; // 能重新查到的、同步用的令牌都不进备份
        if (all.settings) all.settings = { ...all.settings, creds: {} }; // 密钥不进备份文件
        BM.saveBlob(new Blob([JSON.stringify({ app: 'booru-mate', at: new Date().toISOString(), data: all })], { type: 'application/json' }), `booru-mate-${BM.fmtDate(Date.now())}.json`);
        msg.textContent = '已导出（不含 API 密钥）';
      } }, '导出收藏和设置'), h('button', { type: 'button', onclick: () => file.click() }, '导入'), file,
      h('button', { type: 'button', onclick: () => { BM.clearSeen(); msg.textContent = '已清除看过的记录和观看历史'; }, title: '图不再标成看过，观看历史也一起清空' }, '清除看过的记录'),
      h('button', { type: 'button', onclick: () => { BM.clearHistory(); msg.textContent = '已清除搜索历史'; } }, '清除搜索历史'), msg));
  }

  // ---------- 切换 ----------
  async function route() {
    const [v, q] = location.hash.slice(HASH.length).split(/=(.*)/s), view = VIEWS[v] ? v : 'search';
    const to = BM.hubUrl(view, null);
    if (danOf(view).length && new URL(to).origin !== location.origin) return location.replace(to); // 直接打开了旧网址，换到能看图的那一页
    for (const k in tabs) tabs[k].setAttribute('aria-selected', String(k === view));
    document.title = `${VIEWS[view]} - Booru 伴侣`;
    let st = null;
    if (q) try { st = BM.expand(JSON.parse(decodeURIComponent(q))); } catch {}
    if (view === 'search' || view === 'stars' || view === 'subs' || view === 'views') return wall(view, st);
    mode = null;
    const box = h('div', { class: 'pagebody' });
    main.replaceChildren(box);
    if (view === 'taste') await taste(box);
    else await settings(box);
  }
  BM.onSubs(() => mode === 'subs' && feed.draw());
  BM.onGroups(() => (mode === 'subs' ? feed.draw() : mode === 'stars' && stars.draw()));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (mode === 'views') views.check(); if (mode === 'stars') stars.check(); } });
  addEventListener('hashchange', () => (BM.isHub() ? route() : location.reload()));
  route();
  };
})();
