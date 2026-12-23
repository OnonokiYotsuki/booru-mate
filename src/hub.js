// 聚合页：多站一起搜、本地收藏、追更、口味、设置。
// 油猴没有自己的页面，所以借一个图站的帮助页，把原内容藏起来，自己铺满。
(() => {
  const BM = globalThis.BM, { h } = BM;
  const HASH = '#bmhub=';
  BM.isHub = () => location.hash.startsWith(HASH);
  // Danbooru、e621 的安全策略不让页面显示别站的图，这时借用 Safebooru.org。
  BM.hubUrl = (view, state) => {
    const here = BM.siteOf(location.host), ok = here && !here.custom && /^(moebooru|gelbooru|gelbooru02|safebooru)$/.test(here.engine), site = ok ? here : BM.siteOf('safebooru.org');
    const q = state && BM.compact(state);
    return site.base + (site.engine === 'moebooru' ? '/static/more' : '/index.php?page=help&topic=cheatsheet') + HASH + view + (q && Object.keys(q).length ? '=' + encodeURIComponent(JSON.stringify(q)) : '');
  };

  BM.runHub = async () => {
  const css = () => { const dark = matchMedia('(prefers-color-scheme: dark)').matches; BM.setTheme(dark ? { bg: '#1e1f2b', fg: '#d9dbe6', acc: '#3b9ce8', on: '#fff', dark } : { bg: '#fbfbfd', fg: '#262832', acc: '#0b6bc2', on: '#fff', dark }); };
  css();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', css);
  document.head.append(h('meta', { name: 'referrer', content: 'no-referrer' })); // 有的站看到别站来源就不给图
  document.querySelectorAll('link[rel~=icon]').forEach((l) => BM.drop(l));
  document.head.append(h('link', { rel: 'icon', href: BM.ICON }));

  const host = h('div'), root = BM.shadow(host), main = h('main'), nav = h('nav', { role: 'tablist' });
  BM.addCss(root, BM.HUB_CSS);
  // 图站自己的样式会盖过影子根外壳，所以背景画在里面这一层上。
  root.append(h('div', { class: 'page' }, h('header', {}, h('h1', {}, 'Booru 伴侣'), nav), main));
  host.style.setProperty('margin', '0', 'important');
  host.style.setProperty('padding', '0', 'important');
  document.documentElement.append(host);

  const VIEWS = { search: '多站一起搜', stars: '本地收藏', subs: '追更', taste: '我的口味', settings: '设置' };
  const tabs = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, h('button', { type: 'button', role: 'tab', onclick: () => (location.hash = HASH + k) }, v)]));
  nav.append(...Object.values(tabs));

  const allStars = async () => Object.entries(BM.kv.get(null)).filter(([k]) => k.startsWith('c:')).map(([, v]) => BM.makePost({ ...v }));

  // ---------- 图墙：搜索和收藏共用一个 App ----------
  let app, mode;
  const wrap = h('div', { class: 'cols' }), left = h('div', {}), right = h('div', {}), srcs = h('div', { class: 'srcs' });
  wrap.append(left, right);
  const usable = BM.allSites().filter((s) => !BM.settings.disabled[s.host] && (!s.apiKey || BM.settings.creds[s.host]?.key));
  let picked = (await BM.store.get('hubSites', ['safebooru.donmai.us', 'yande.re', 'safebooru.org', 'gelbooru.com'])).filter((x) => usable.some((s) => s.host === x));
  const multi = () => new BM.MultiSource(usable.filter((s) => picked.includes(s.host)), BM.http);
  const drawSrcs = () => srcs.replaceChildren(...usable.map((s) => h('button', { type: 'button', 'aria-pressed': String(picked.includes(s.host)), title: s.host, onclick: async () => {
    const next = picked.includes(s.host) ? picked.filter((x) => x !== s.host) : [...picked, s.host];
    if (!next.length) return app.toast('至少留一个站', true);
    picked = next;
    BM.store.set('hubSites', picked);
    drawSrcs();
    app.source = multi();
    app.panel.sync();
    app.search(true);
  } }, s.short)));
  drawSrcs();
  const saveHash = (st) => history.replaceState(null, '', `${HASH}${mode}${Object.keys(BM.compact(st)).length ? '=' + encodeURIComponent(JSON.stringify(BM.compact(st))) : ''}`);

  function wall(m, state) {
    main.replaceChildren(wrap);
    if (!app) {
      app = new BM.App({ source: multi(), state: state || BM.emptyState(), onUrl: (st) => saveHash(st), onUnstar: () => mode === 'stars' && app.search(true) });
      document.documentElement.append(app.ovHost);
      left.append(srcs, app.panel.host);
      right.append(app.grid.host);
      app.watchPanel();
    }
    srcs.hidden = m !== 'search';
    if (mode === m && !state) return;
    mode = m;
    app.source = m === 'search' ? multi() : new BM.LocalSource(allStars, BM.http);
    app.state = state || BM.emptyState();
    app.tagApi.state = app.state;
    app.panel.sync();
    app.plan = null;
    app.search(true, 1, { silent: true });
  }

  // ---------- 口味 ----------
  async function taste(box) {
    const posts = await allStars();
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
      h('h2', {}, '看图和追更'), h('p', { class: 'small dim' }, '追更只在你开着任意一个图站页面时检查。'), F('放映间隔（秒）', num('slideSec', 1, 120)), F('追更检查间隔（分钟）', num('subsMinutes', 15, 1440)),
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
        const keep = Object.fromEntries(Object.entries(d.data).filter(([k]) => /^(settings|presets|subs|history|c:.+|seen:.+)$/.test(k)));
        if (keep.settings) keep.settings = { ...keep.settings, creds: BM.settings.creds };
        BM.kv.set(keep);
        msg.textContent = `已导入 ${Object.keys(keep).filter((k) => k.startsWith('c:')).length} 张收藏和其他设置，刷新后生效`;
      } catch (e) { msg.textContent = `导入失败：${e.message}`; }
    } });
    const msg = h('span', { class: 'dim' });
    box.append(h('h2', {}, '备份'), h('div', { class: 'acts' },
      h('button', { type: 'button', onclick: async () => {
        const all = BM.kv.get(null);
        for (const k of ['trCache', 'trPause', 'subsAt']) delete all[k];
        if (all.settings) all.settings = { ...all.settings, creds: {} }; // 密钥不进备份文件
        BM.saveBlob(new Blob([JSON.stringify({ app: 'booru-mate', at: new Date().toISOString(), data: all })], { type: 'application/json' }), `booru-mate-${BM.fmtDate(Date.now())}.json`);
        msg.textContent = '已导出（不含 API 密钥）';
      } }, '导出收藏和设置'), h('button', { type: 'button', onclick: () => file.click() }, '导入'), file,
      h('button', { type: 'button', onclick: () => { BM.kv.remove(GM_listValues().filter((x) => x.startsWith('seen:') || x === 'history')); msg.textContent = '已清除'; } }, '清除看过记录和搜索历史'), msg));
  }

  // ---------- 切换 ----------
  async function route() {
    const [v, q] = location.hash.slice(HASH.length).split(/=(.*)/s), view = VIEWS[v] ? v : 'search';
    for (const k in tabs) tabs[k].setAttribute('aria-selected', String(k === view));
    document.title = `${VIEWS[view]} - Booru 伴侣`;
    let st = null;
    if (q) try { st = BM.expand(JSON.parse(decodeURIComponent(q))); } catch {}
    if (view === 'search' || view === 'stars') return wall(view, st);
    mode = null;
    const box = h('div', { class: 'pagebody' });
    main.replaceChildren(box);
    if (view === 'taste') await taste(box);
    else if (view === 'settings') await settings(box);
    else {
      const l = h('div', {}), now = h('button', { type: 'button', onclick: async () => { now.disabled = true; now.textContent = '检查中…'; await BM.act.checkSubs(); now.disabled = false; now.textContent = '现在检查'; BM.renderSubs(l); } }, '现在检查');
      box.append(h('h2', {}, '追更'), h('p', {}, `开着图站页面时，每 ${BM.settings.subsMinutes} 分钟检查一次。点名字打开搜索，并标为已看。`), h('div', { class: 'acts' }, now), l);
      BM.renderSubs(l);
      redrawSubs = () => l.isConnected && BM.renderSubs(l);
    }
  }
  let redrawSubs = () => {};
  BM.store.on('subs', () => redrawSubs());
  addEventListener('hashchange', () => (BM.isHub() ? route() : location.reload()));
  route();
  };
})();
