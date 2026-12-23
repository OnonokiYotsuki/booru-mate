// 入口：判断页面类型，把面板和图墙挂到站点自己的位置上。
(async () => {
  const BM = globalThis.BM, root = document.documentElement;
  if (window.top !== window.self || !root || root.dataset.booruMate) return;
  const hub = BM.isHub();
  // 聚合页借用图站的页面：尽早把原内容藏掉，不闪。
  if (hub) BM.addCss(document, 'html:not([data-bm-off]){margin:0!important;padding:0!important;height:auto!important;overflow:auto!important;background:none!important}html:not([data-bm-off]) body{display:none!important}');
  // 借来的页面用不上：叫停它，不等脚本、样式和广告（慢的时候要十几秒）。
  // 必须等 body 出现再停，停早了浏览器会一直不画，整页空白。
  if (hub) {
    if (!document.body) await new Promise((r) => { const m = new MutationObserver(() => { if (document.body) { m.disconnect(); r(); } }); m.observe(root, { childList: true }); });
    if (!BM.hubReady()) return void (root.dataset.bmOff = ''); // 过完验证，页面会自己带着原来的网址重新打开
    stop();
  }
  else if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  if (!hub && !document.body) return;
  await BM.loadSettings();

  let site = BM.siteOf(location.host), isNew = false;
  if (!site && !hub) {
    // 用户在油猴里给别的站加了匹配：认得出程序就记下来，认不出就不插手。
    const engine = BM.detectEngine(document);
    if (!engine) return;
    BM.store.update('customSites', [], (l) => (BM.customSites = [...l.filter((c) => c.host !== location.host), { host: location.host, engine }]));
    site = BM.siteOf(location.host); isNew = true;
  }

  // ---------- 油猴菜单 ----------
  const menu = (label, fn, id) => { if (typeof GM_registerMenuCommand === 'function') return GM_registerMenuCommand(label, fn, { id, autoClose: true }); };
  for (const [v, t] of [['search', '多站一起搜'], ['subs', '关注'], ['stars', '本地收藏'], ['settings', '设置']]) menu(t, () => BM.openTab(BM.hubUrl(v)), v);
  const off = site && BM.settings.disabled[site.host];
  if (site) menu(`${off ? '启用' : '停用'} ${site.short}`, async () => { const d = { ...BM.settings.disabled }; off ? delete d[site.host] : (d[site.host] = true); await BM.saveSettings({ disabled: d }); location.reload(); }, 'toggle');

  // 老图站没适配手机，浏览器会把整页缩到看不清。补上这一句，按手机宽度排版。
  const narrow = Math.min(innerWidth, screen.width) <= 760;
  const fitPhone = async () => {
    if (document.querySelector('meta[name=viewport]')) return;
    document.head.append(BM.h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }));
    for (let i = 0; i < 10 && innerWidth > 760; i++) await BM.sleep(30);
  };
  if (narrow && hub) await fitPhone();
  if (hub) { root.dataset.booruMate = '1'; return BM.runHub(); }
  addEventListener('hashchange', () => BM.isHub() && location.reload());
  if (off) return;
  site.base = location.origin;
  const e = BM.engineOf(site), $ = (s) => { for (const x of s ? s.split(/,\s*/) : []) { const el = document.querySelector(x); if (el) return el; } return null; };

  const list = BM.readListUrl(site, location.href), postId = e.readPost(new URL(location.href));
  if (!list && !postId) { if (BM.settings.uiZh) BM.translateUi(document); return; }
  // 人机验证页、维护页上没有这些元素，不插手。
  const thumb0 = document.querySelector('span.thumb, .thumb, article[data-id]');
  // 没有搜索结果的页面不会有图墙容器，退到提示文字的位置，面板照样要有。
  const anchor = list && ($(e.dom.gridBefore) || thumb0?.parentElement || $(e.dom.emptyBefore));
  if (list && !anchor) return;
  root.dataset.booruMate = '1';
  if (narrow && list && BM.settings.layout !== 'native') await fitPhone();
  const get = BM.http, source = new BM.SiteSource(site, get);
  BM.setTheme(BM.readTheme(document));
  const retheme = BM.debounce(() => BM.setTheme(BM.readTheme(document)), 200);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retheme);
  new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
  new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-current-user-theme', 'data-theme'] });

  // 站点标签栏：记下分类，补上中文。
  const lists = () => e.dom.tagList.flatMap((s) => [...document.querySelectorAll(s)]);
  for (const l of lists()) { const by = BM.parseTagTypes(l.outerHTML); for (const t in by) for (const n of by[t]) BM.tagTypes.set(n, t); }
  const annotate = () => {
    if (!BM.settings.tagZh) return;
    const want = [];
    for (const a of lists().flatMap((l) => [...l.querySelectorAll('a[href*="tags="]')])) {
      if (a.dataset.bmZh || !/[a-z0-9]/i.test(a.textContent)) continue;
      const t = new URL(a.href).searchParams.get('tags')?.trim();
      if (!t || /\s|^[-~]/.test(t)) continue;
      const zh = BM.tr(t);
      if (!zh) { want.push(t); continue; }
      a.dataset.bmZh = '1';
      a.after(BM.h('span', { style: { opacity: '.62', marginLeft: '5px', fontSize: '.92em' } }, zh));
    }
    BM.wantTr(want);
  };

  if (postId) return postPage();
  await listPage();

  // ---------- 列表页 ----------
  async function listPage() {
    let state = list.state;
    if (BM.settings.sticky && BM.settings.stickyState && !list.fromHash) {
      const { tags, ...own } = BM.compact(state);
      if (!Object.keys(own).length) state = { ...BM.expand(BM.settings.stickyState), tags: state.tags };
    }
    // 网址里直接写了中文标签（比如从地址栏搜过来的）：先换成英文标签。
    const zhTags = state.tags.filter((t) => BM.hasCJK(t));
    if (zhTags.length) state = { ...state, tags: await Promise.all(state.tags.map(async (t) => {
      const neg = /^[-~]/.exec(t)?.[0] || '', w = t.slice(neg.length);
      if (!BM.hasCJK(w)) return t;
      const own = BM.searchZh(w), hit = own[0]?.exact ? own[0] : (await BM.act.zhSuggest(w).catch(() => []))?.[0] || own[0];
      return hit ? neg + hit.name : t;
    })) };

    const side = narrow && document.querySelector(e.dom.side || 'no-side');
    const natives = [...new Set([...(side ? [side] : []), ...e.dom.native.flatMap((s) => [...document.querySelectorAll(s)]), anchor])];
    BM.addCss(document, `${e.dom.css}\n[data-bm-off]{display:none!important}${side ? '\n#post-list,#container{display:block!important}#post-list .content{margin:0!important;width:auto!important;float:none!important;padding:0 6px!important}' : ''}`);
    const off = (els, on) => { for (const x of els) x.toggleAttribute('data-bm-off', on); };

    let moved = false;
    const app = new BM.App({
      site, source, state, canNative: true, canFollow: true,
      onUrl(st, plan, page, replace) {
        const url = source.url(st, plan, page);
        if (url === location.href) return;
        moved = true;
        history[replace ? 'replaceState' : 'pushState'](history.state, '', url);
      },
      onLayout(native) {
        if (native && moved) return location.reload();
        source.nativeLimit = native ? list.native.per : 0;
        off([...natives, ...lists()], !native);
        app.grid.host.hidden = false;
        app.grid.wall.hidden = app.grid.tail.hidden = native;
        if (!native && app.booted) app.search(true);
      },
      onNativeSearch: (st, plan) => location.assign(source.url(st, plan, 1)),
      onNative(posts, ok) {
        for (const p of posts) {
          const el = document.querySelector(`#post_${p.id}, #p${p.id}, #s${p.id}, article[data-id="${p.id}"]`);
          const box = el?.closest('article, li, .thumb') || el;
          if (box) { box.toggleAttribute('data-bm-off', !ok.has(p.id)); box.style.opacity = BM.settings.seen === 'dim' && app.isSeen(p) ? '.45' : ''; }
        }
      },
    });
    document.documentElement.append(app.ovHost);

    // 手机这样的窄屏上侧栏会叠在图的上面，面板改放进抽屉。
    const slot = !narrow && $(e.dom.panelBefore);
    if (slot && slot.offsetParent !== null) {
      slot.before(app.panel.host);
      off(e.dom.hide.map($).filter(Boolean), true);
    } else app.grid.fBtn.hidden = false;

    // 自己的第一页准备好之前，站点原来的图先留着，不闪白。
    anchor.before(app.grid.host);
    const native = BM.settings.layout === 'native';
    app.wasNative = native;
    if (native) { source.nativeLimit = list.native.per; app.grid.wall.hidden = app.grid.tail.hidden = true; }
    if (isNew) app.toast(`认出 ${site.host} 用的是 ${e.name} 程序，已启用`);
    await app.search(false, native ? list.native.page : list.page, { silent: !zhTags.length });
    if (!native && !(app.error && !app.posts.length)) off([...natives, ...lists()], true);
    app.grid.fit();
    app.watchPanel();

    addEventListener('popstate', () => {
      if (BM.isHub()) return;
      const l = BM.readListUrl(site, location.href);
      if (!l || native) return location.reload();
      app.setState({ ...BM.emptyState(), ...l.state }, { from: 'url' });
      app.search(true, l.page, { silent: true });
    });
    addEventListener('keydown', (ev) => {
      if (ev.target.closest?.('input, textarea, select, [contenteditable]') || ev.target.dataset?.bm !== undefined || ev.ctrlKey || ev.metaKey || ev.altKey || app.viewer.isOpen) return;
      if (ev.key === '/' || ev.key === 'q') {
        ev.preventDefault(); ev.stopImmediatePropagation();
        const h = app.panel.host, r = h.getBoundingClientRect();
        if (!h.isConnected || !h.offsetParent || r.bottom < 80) app.toggleDrawer(true); else app.panel.search.input.focus();
      }
    }, true);
    if (BM.settings.uiZh) { BM.translateUi(document); setTimeout(() => BM.translateUi(document), 1200); }
    if (native) { annotate(); BM.onTr(annotate); }
  }

  // ---------- 单图页 ----------
  async function postPage() {
    if (BM.settings.uiZh) BM.translateUi(document);
    annotate();
    BM.onTr(annotate);
    const app = new BM.App({ site, source, state: BM.emptyState() });
    app.more = false;
    app.jumpTag = async (t) => { const s = { ...BM.emptyState(), tags: [t] }; location.assign(source.url(s, await source.plan(s), 1)); };
    document.documentElement.append(app.ovHost);
    let post;
    try { post = await e.getPost(site, postId, get); } catch { return; }
    await app.loadMarks([post]);
    app.markSeen(post);
    const { h, icon } = BM;
    const btn = (ic, title, fn) => h('button', { type: 'button', title, 'aria-label': title, onclick: fn, style: { width: '32px', height: '30px', padding: '0' } }, icon(ic, 17));
    const star = btn('star', '本地收藏', async () => { await app.star([post]); paint(); });
    const paint = () => star.setAttribute('aria-pressed', String(app.starred.has(post.key)));
    paint();
    app.overlay.append(h('div', { class: 'dock' },
      h('button', { type: 'button', title: '缩放、译注、在别站找同图', onclick: () => app.viewer.open(post, [post]) }, icon('grid', 15), '看图器'),
      btn('down', '下载原图（按模板命名）', () => app.download([post])), star,
      btn('search', '以图搜图', (ev) => app.menu(ev.currentTarget, BM.reverseLinks(post))),
      btn('copy', '复制标签', (ev) => app.menu(ev.currentTarget, [{ label: '原样标签', run: () => app.copy(post.tags.join(' ')) }, { label: 'AI 提示词', run: () => app.copy(BM.toPrompt(post)) }]))));
  }
})().catch((err) => console.error('[Booru 伴侣]', err));
