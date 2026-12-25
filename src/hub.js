// 聚合页：多站一起搜、收藏、关注、观看历史、收藏统计、设置、更新日志。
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

  const host = h('div'), root = BM.shadow(host), main = h('main'), nav = h('nav', { role: 'tablist' });
  BM.addCss(root, BM.HUB_CSS);
  // 图站自己的样式会盖过影子根外壳，所以背景画在里面这一层上。
  root.append(h('div', { class: 'page' }, h('header', {}, h('h1', {}, 'Booru Mate'), nav), main));
  host.style.setProperty('margin', '0', 'important');
  host.style.setProperty('padding', '0', 'important');
  document.documentElement.append(host);

  const VIEWS = { search: '多站搜索', subs: '关注', stars: '收藏', views: '观看历史', taste: '收藏统计', settings: '设置', log: '更新日志' };
  const tabs = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, h('button', { type: 'button', role: 'tab', onclick: () => { const to = new URL(BM.hubUrl(k)); if (to.origin === location.origin) location.hash = to.hash; else location.href = to.href; } }, v)]));
  nav.append(...Object.values(tabs).filter((b) => b !== tabs.log)); // 更新日志从设置页进，不占页签

  // ---------- 图墙：搜索和收藏共用一个 App ----------
  let app, mode;
  const wrap = h('div', { class: 'cols' }), left = h('div', { class: 'left' }), right = h('div', {}), srcs = h('div', { class: 'srcs' }), pbox = h('div', { class: 'pbox' });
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
    if (!next.length) return app.toast('至少选择一个站点', true);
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
      app = new BM.App({ source: multi(), state: state || BM.emptyState(), onUrl: (st) => saveHash(st), onUnstar: (posts) => (mode === 'stars' ? stars.drop(posts) : null), brief: true });
      document.documentElement.append(app.ovHost);
      pbox.append(app.panel.host);
      app.onForget = views.forget;
      app.tip = () => (mode === 'subs' ? feed.tip() : mode === 'stars' ? stars.tip() : mode === 'views' ? views.tip() : '');
      stars.attach(() => mode === 'stars');
      left.append(srcs, feed.side, stars.side, views.side, pbox);
      right.append(views.bar, app.grid.host);
      app.grid.seenBtn.before(feed.btn);
      app.watchPanel();
    }
    srcs.hidden = m !== 'search';
    // 关注页左边放名单，筛选面板收进图墙上方的「筛选」按钮里。
    feed.show(m === 'subs');
    views.side.hidden = views.bar.hidden = m !== 'views';
    stars.side.hidden = m !== 'stars';
    pbox.hidden = m === 'subs';
    app.moveTo = m === 'stars' ? stars.menu : null;
    app.inStars = m === 'stars';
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

  // ---------- 收藏统计 ----------
  async function taste(box) {
    const posts = BM.allStars();
    if (posts.length < 5) return box.append(h('h2', {}, '收藏统计'), h('p', {}, `至少需要 5 张收藏，当前 ${posts.length} 张。`));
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
    box.append(h('h2', {}, '收藏统计'), h('p', {}, `基于 ${posts.length} 张收藏。点击名称可搜索。`), h('div', { class: 'acts' }, h('button', { class: 'main', type: 'button', onclick: lucky }, '按收藏偏好随机搜索')),
      ...chart('收藏最多的画师', A), ...chart('收藏最多的角色', C), ...chart('收藏最多的作品', W), ...chart(lifted ? '占比高于全站的标签' : '收藏最多的标签', general));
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

    box.append(...BM.updateBox(), h('h2', {}, '下载'),
      F('文件名', tpl, ['保存为 ', show]),
      F('', h('div', { class: 'small dim' }, '可用变量：{site} {id} {md5} {artist} {character} {copyright} {rating} {score} {date} {w} {h} {tags} {ext}。用 / 分隔文件夹')),
      F('', h('div', { class: 'small dim' }, folders ? '当前油猴下载模式支持子文件夹。' : '当前油猴下载模式不支持子文件夹，/ 将替换为 -。如需子文件夹，请使用「打包 zip」，或在油猴设置（配置模式：高级）中将下载模式改为「浏览器 API」。')),
      F('', ck('sidecar', '同时保存同名 .txt 标签文件')),
      h('p', { class: 'small dim' }, '逐张下载需允许浏览器下载多个文件。如每张都弹出保存窗口，请在浏览器下载设置中关闭「下载前询问每个文件的保存位置」。'),
      h('h2', {}, '看图'), F('放映间隔（秒）', num('slideSec', 1, 120)),
      F('站内收藏', ck('siteFav', '收藏和取消收藏时，同步更改图片所在站点的收藏'), '需在该站点的页面中操作并已登录。关闭后仅收藏到本地'),
      F('右键菜单', ck('ctxMenu', '在图片、看图器和标签上使用脚本的右键菜单'), '按住 Shift 点击右键，可打开浏览器菜单'),
      F('联网查询标签中文名', ck('onlineZh', '内置词典未收录的标签名将发送到 Danbooru 查询')));

    box.append(h('h2', {}, 'API 密钥'), h('p', {}, '选填，仅保存在本机。填写后，Gelbooru 可按时间和尺寸筛选，Rule34 可获取完整信息并加入多站搜索。'));
    for (const s of BM.allSites().filter((x) => x.keyOpt)) {
      const c = S.creds[s.host] || {}, user = h('input', { type: 'text', value: c.user || '', placeholder: 'user_id' }), key = h('input', { type: 'password', value: c.key || '', placeholder: 'api_key', autocomplete: 'off' });
      const put = () => save({ creds: { ...BM.settings.creds, [s.host]: { user: user.value.trim(), key: key.value.trim() } } });
      user.onchange = key.onchange = put;
      box.append(F(s.short, h('div', { style: { display: 'grid', gridTemplateColumns: '120px 1fr', gap: '6px' } }, user, key), ['见', h('a', { href: `${s.base}/index.php?page=account&s=options`, target: '_blank', rel: 'noopener' }, '账号选项页'), '底部']));
    }

    box.append(h('h2', {}, '启用的站点'), h('div', { class: 'checks' }, BM.allSites().map((s) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: !S.disabled[s.host], onchange: (e) => { const d = { ...BM.settings.disabled }; e.target.checked ? delete d[s.host] : (d[s.host] = true); save({ disabled: d }); } }), s.short))),
      h('p', { class: 'small dim' }, '添加其他同类站点：在油猴中打开本脚本的「设置」，在「用户匹配」中加入 https://网址/*，然后打开该站的图片列表。'));

    const file = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => {
      try {
        const d = JSON.parse(await file.files[0].text());
        if (d?.app !== 'booru-mate') throw new Error('不是 Booru Mate 导出的文件');
        const n = BM.mergeBackup(d.data || {}), add = [['stars', '张收藏'], ['subs', '个关注'], ['presets', '个预设'], ['views', '条观看历史']].filter(([k]) => n[k]).map(([k, t]) => `${n[k]} ${t}`);
        if (n.subGroups + n.starGroups) add.push(`${n.subGroups + n.starGroups} 个分组`);
        if (n.customSites) add.push(`${n.customSites} 个自定义站点`);
        msg.textContent = `导入完成，${add.length ? `新增 ${add.join('、')}` : '没有新增内容'}。刷新页面后生效`;
      } catch (e) { msg.textContent = `导入失败：${e.message}`; }
      file.value = ''; // 同一个文件可以再选一次
    } });
    box.append(...BM.syncBox(F));
    const msg = h('span', { class: 'dim', role: 'status' });
    // 开着同步时，清空也会传到其他设备
    const wipe = (label, kind, run, done) => BM.twice(label, () => (BM.syncs(kind) ? '确定清除？其他设备将同步清除' : '确定清除？'), () => { run(); msg.textContent = done; });
    box.append(h('h2', {}, '备份'), h('p', {}, '导入的内容将与本机数据合并，不会删除本机的收藏、关注、分组和预设。显示、下载等单项设置以备份为准。'), h('div', { class: 'acts' },
      h('button', { type: 'button', onclick: async () => {
        const all = BM.kv.get(null);
        for (const k in all) if (/^(trCache|trPause|subsAt|update|setAt|groupsShut|clear\w+|sync.*|f:.+)$/.test(k)) delete all[k]; // 能重新查到的、同步用的令牌都不进备份
        if (all.settings) all.settings = { ...all.settings, creds: {} }; // 密钥不进备份文件
        BM.saveBlob(new Blob([JSON.stringify({ app: 'booru-mate', at: new Date().toISOString(), data: all })], { type: 'application/json' }), `booru-mate-${BM.fmtDate(Date.now())}.json`);
        msg.textContent = '已导出（不含 API 密钥）';
      } }, '导出收藏和设置'), h('button', { type: 'button', onclick: () => file.click() }, '导入'), file,
      wipe('清除看过记录和观看历史', 'seen', BM.clearSeen, '已清除看过记录和观看历史'),
      wipe('清除搜索历史', 'history', BM.clearHistory, '已清除搜索历史'), msg));
  }

  // ---------- 切换 ----------
  async function route() {
    const [v, q] = location.hash.slice(HASH.length).split(/=(.*)/s), view = VIEWS[v] ? v : 'search';
    const to = BM.hubUrl(view, null);
    if (danOf(view).length && new URL(to).origin !== location.origin) return location.replace(to); // 直接打开了旧网址，换到能看图的那一页
    for (const k in tabs) tabs[k].setAttribute('aria-selected', String(k === (view === 'log' ? 'settings' : view)));
    document.title = `${VIEWS[view]} - Booru Mate`;
    let st = null;
    if (q) try { st = BM.expand(JSON.parse(decodeURIComponent(q))); } catch {}
    if (view === 'search' || view === 'stars' || view === 'subs' || view === 'views') return wall(view, st);
    mode = null;
    const box = h('div', { class: 'pagebody' });
    main.replaceChildren(box);
    if (view === 'taste') await taste(box);
    else if (view === 'log') box.append(...BM.logBox());
    else await settings(box);
  }
  BM.onSubs(() => mode === 'subs' && feed.draw());
  BM.onGroups(() => (mode === 'subs' ? feed.draw() : mode === 'stars' && stars.draw()));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (mode === 'views') views.check(); if (mode === 'stars') stars.check(); } });
  addEventListener('hashchange', () => (BM.isHub() ? route() : location.reload()));
  route();
  };
})();
