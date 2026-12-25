// 入口：判断页面类型，把面板和图墙挂到站点自己的位置上。
(async () => {
  const BM = globalThis.BM, root = document.documentElement;
  if (window.top !== window.self || !root || root.dataset.booruMate) return;
  const hub = BM.isHub();
  // 聚合页借用图站的页面：尽早把原内容藏掉，不闪。
  if (hub) BM.addCss(document, 'html:not([data-bm-off]){margin:0!important;padding:0!important;height:auto!important;overflow:auto!important;background:none!important}html:not([data-bm-off]) body{display:none!important}');
  // 借来的页面用不上：等 body 出现，把脚本、样式和整个 body 挪进一个不显示的空文档，它们就不再加载、也不会运行（慢的时候要十几秒）。
  // 不能一上来就 stop()：浏览器等不到「加载完成」，标签页图标就不会换。
  if (hub) {
    if (!document.body) await new Promise((r) => { const m = new MutationObserver(() => { if (document.body) { m.disconnect(); r(); } }); m.observe(root, { childList: true }); });
    if (!BM.hubReady()) return void (root.dataset.bmOff = ''); // 过完验证，页面会自己带着原来的网址重新打开
    const away = document.implementation.createHTMLDocument('');
    for (const el of [...document.head.querySelectorAll('script, link'), document.body]) away.adoptNode(el);
    root.append(document.createElement('body'));
    document.head.append(BM.h('link', { rel: 'icon', href: BM.ICON }));
    setTimeout(() => document.readyState !== 'complete' && stop(), 3000); // 网页本身传得太慢，就不等了
  }
  await BM.loadSettings();
  BM.fixSeen();
  const narrow = Math.min(innerWidth, screen.width) <= 760;

  // ---------- 抢在页面前面 ----------
  // 列表页刚开始加载就做两件事：把原站的列表藏住，免得先闪一下原来的布局；同时去要第一页的数据，不等页面加载完。
  const early = new Map(); // 提前要的数据，第一次用到时直接拿
  const unveil = () => root.removeAttribute('data-bm-wait');
  const sticky = (list) => { // 「保持筛选」打开时，网址里没写条件就带上记住的那些
    const own = Object.keys(BM.compact(list.state)).some((k) => k !== 'tags');
    return BM.settings.sticky && BM.settings.stickyState && !list.fromHash && !own ? { ...BM.expand(BM.settings.stickyState), tags: list.state.tags } : list.state;
  };
  const headStart = () => {
    const site = BM.siteOf(location.host), e = site && BM.engineOf(site), list = site && BM.readListUrl(site, location.href);
    if (!list || BM.settings.disabled[site.host] || BM.settings.layout === 'native') return;
    site.base = location.origin;
    BM.addCss(document, `${e.dom.css}\nhtml[data-bm-wait] :is(${[...e.dom.native, ...e.dom.hide, ...e.dom.tagList, ...(e.dom.head ? [e.dom.head.row, e.dom.head.body] : []), ...(narrow && e.dom.side ? [e.dom.side] : [])].join()}){visibility:hidden!important}`);
    root.dataset.bmWait = '';
    const st = sticky(list);
    if (st.order === 'random' || (e.counts && st.tags.length + !!st.order > 2) || st.tags.some(BM.hasCJK) || (e.useApi && !e.useApi(site))) return;
    const src = new BM.SiteSource(site, (url, kind = 'json') => { const p = BM.http(url, kind); early.set(`${kind} ${url}`, p); return p; });
    src.plan(st).then((plan) => src.page(plan, list.page)).catch(() => {});
  };
  // 页面解析完就动手，不等网站自己的脚本跑完。样式还没到时读不出网站的配色，要等；浏览器这时也不会画。
  const parsed = async () => {
    if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('readystatechange', r, { once: true }));
    const wait = [...document.querySelectorAll('link[rel~=stylesheet]')].filter((l) => !l.sheet && !l.disabled && matchMedia(l.media || 'all').matches);
    await Promise.race([Promise.all(wait.map((l) => new Promise((r) => { l.addEventListener('load', r); l.addEventListener('error', r); }))), BM.sleep(3000)]);
  };
  if (!hub) {
    headStart();
    if (BM.siteOf(location.host)) await parsed();
    else if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    if (!document.body) return;
  }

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
  for (const [v, t] of [['search', '多站搜索'], ['subs', '关注'], ['stars', '收藏'], ['views', '观看历史'], ['settings', '设置']]) menu(t, () => BM.openTab(BM.hubUrl(v)), v);
  const off = site && BM.settings.disabled[site.host];
  if (BM.newVersion()) menu(`更新到 ${BM.newVersion()}`, BM.getUpdate, 'update');
  if (site) menu(`${off ? '启用' : '停用'} ${site.short}`, async () => { const d = { ...BM.settings.disabled }; off ? delete d[site.host] : (d[site.host] = true); await BM.saveSettings({ disabled: d }); location.reload(); }, 'toggle');

  // 老图站没适配手机，浏览器会把整页缩到看不清。补上这一句，按手机宽度排版。
  const fitPhone = async () => {
    if (document.querySelector('meta[name=viewport]')) return;
    document.head.append(BM.h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }));
    for (let i = 0; i < 10 && innerWidth > 760; i++) await BM.sleep(30);
  };
  if (narrow && hub) await fitPhone();
  if (hub) { root.dataset.booruMate = '1'; BM.startSync(); BM.startUpdate(); return BM.runHub(); }
  addEventListener('hashchange', () => BM.isHub() && location.reload());
  if (off) return;
  BM.startSync();
  BM.startUpdate();
  site.base = location.origin;
  const e = BM.engineOf(site), $ = (s) => { for (const x of s ? s.split(/,\s*/) : []) { const el = document.querySelector(x); if (el) return el; } return null; };

  const list = BM.readListUrl(site, location.href), postId = e.readPost(new URL(location.href));
  if (!list && !postId) { if (BM.settings.uiZh) BM.translateUi(document); return; }
  // 人机验证页、维护页上没有这些元素，不插手。
  const thumb0 = document.querySelector('span.thumb, .thumb, article[data-id]');
  // 没有搜索结果的页面不会有图墙容器，退到提示文字的位置，面板照样要有。
  const anchor = list && ($(e.dom.gridBefore) || thumb0?.parentElement || $(e.dom.emptyBefore));
  if (list && !anchor) return unveil();
  root.dataset.booruMate = '1';
  if (narrow && list && BM.settings.layout !== 'native') await fitPhone();
  const get = (url, kind = 'json', opt) => { const k = `${kind} ${url}`, p = early.get(k); early.delete(k); return p ? p.catch(() => BM.http(url, kind, opt)) : BM.http(url, kind, opt); }, source = new BM.SiteSource(site, get);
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
    let state = sticky(list);
    // 网址里直接写了中文标签（比如从地址栏搜过来的）：先换成英文标签。
    const zhTags = state.tags.filter((t) => BM.hasCJK(t));
    if (zhTags.length) state = { ...state, tags: await Promise.all(state.tags.map(async (t) => {
      const neg = /^[-~]/.exec(t)?.[0] || '', w = t.slice(neg.length);
      if (!BM.hasCJK(w)) return t;
      const own = BM.searchZh(w), hit = own[0]?.exact ? own[0] : (await BM.act.zhSuggest(w).catch(() => []))?.[0] || own[0];
      return hit ? neg + hit.name : t;
    })) };

    const side = document.querySelector(e.dom.side || 'no-side'), small = matchMedia('(max-width:760px)');
    const natives = [...new Set([...(narrow && side ? [side] : []), ...e.dom.native.flatMap((s) => [...document.querySelectorAll(s)]), anchor])];
    BM.addCss(document, `${e.dom.css}\n[data-bm-off]{display:none!important}\nhtml[data-bm-slim] :is(#post-list,#container){display:block!important}html[data-bm-slim] #post-list .content{margin:0!important;width:auto!important;float:none!important;padding:0 6px!important}`);
    const off = (els, on) => { for (const x of els) x.toggleAttribute('data-bm-off', on); };
    // 窗口缩窄后侧栏放不下，藏起来，面板从「筛选」打开；拉宽后恢复。打开时就窄的，侧栏一直藏着。
    const slim = () => {
      if (!side) return;
      const on = narrow || (small.matches && !app.native);
      root.toggleAttribute('data-bm-slim', on);
      if (!narrow) off([side], on);
    };
    // 图墙上方原站自己的一行（Danbooru 的「图片、尺寸、⋯」）管不到图墙，藏掉。搜单个标签时里面有画师资料或百科，只留这个；换了标签就过期了，整行藏掉。
    const trimHead = (native, tags = list.state.tags) => {
      const hd = e.dom.head, row = hd && $(hd.row);
      if (!row) return;
      const stale = !row.querySelector(hd.keep) || JSON.stringify(tags) !== JSON.stringify(list.state.tags);
      off([row, $(hd.body)].filter(Boolean), !native && stale);
      off(row.querySelectorAll(hd.drop), !native);
    };

    let moved = false;
    const app = new BM.App({
      site, source, state, canNative: true, canFollow: true,
      onUrl(st, plan, page, replace) {
        const url = source.url(st, plan, page);
        trimHead(app.native, st.tags);
        if (url === location.href) return;
        moved = true;
        history[replace ? 'replaceState' : 'pushState'](history.state, '', url);
      },
      onLayout(native) {
        if (native && moved) return location.reload();
        source.nativeLimit = native ? list.native.per : 0;
        off([...natives, ...lists()], !native);
        trimHead(native, app.state.tags);
        app.grid.host.hidden = false;
        app.grid.wall.hidden = app.grid.tail.hidden = native;
        slim();
        if (!native && app.booted) app.search(true);
      },
      onNativeSearch: (st, plan) => location.assign(source.url(st, plan, 1)),
      onNative(posts, ok) {
        for (const p of posts) {
          const el = document.querySelector(`#post_${p.id}, #p${p.id}, #s${p.id}, article[data-id="${p.id}"]`);
          const box = el?.closest('article, li, .thumb') || el;
          if (box) { box.toggleAttribute('data-bm-off', !ok.has(p.id)); box.style.opacity = app.faded(p) ? '.45' : ''; }
        }
      },
    });
    document.documentElement.append(app.ovHost);

    // 手机这样的窄屏上侧栏会叠在图的上面，面板改放进抽屉。
    const slot = !narrow && $(e.dom.panelBefore);
    if (slot && slot.offsetParent !== null) {
      slot.before(app.panel.host);
      app.trim();
      off(e.dom.hide.map($).filter(Boolean), true);
    } else app.grid.fBtn.hidden = false;
    slim();
    small.addEventListener('change', slim);

    // 第一屏：原站的列表已经藏住了。它的图就是要搜的内容时，先拿来排好，数据到了原地补全；拿不到就等数据，超过 1.5 秒才出加载提示。
    const native = BM.settings.layout === 'native', box = app.grid.host;
    const same = !native && state === list.state && state.order !== 'random' && (list.page - 1) * e.perPage(site) === (list.native.page - 1) * list.native.per;
    if (same) {
      if (e.useApi && !e.useApi(site)) early.set(`text ${e.listUrl(site, list.tags, list.page)}`, Promise.resolve(root.outerHTML)); // 数据就在这个网页里，不用再取一遍
      else app.quick = e.onPage?.(site);
    }
    const tuck = (on) => Object.assign(box.style, { height: on ? '0' : '', overflow: on ? 'hidden' : '', visibility: on ? 'hidden' : '' }); // 要留着宽度，图墙按它算列数。配色也写在 style 里，不能整个清掉
    if (!native) { tuck(true); setTimeout(() => app.onFirst && tuck(false), 1500); }
    anchor.before(box);
    trimHead(native, state.tags);
    app.onFirst = () => {
      app.onFirst = null;
      tuck(false);
      if (!native && !(app.error && !app.posts.length)) off([...natives, ...lists()], true);
      unveil();
    };
    app.wasNative = native;
    if (native) { source.nativeLimit = list.native.per; app.grid.wall.hidden = app.grid.tail.hidden = true; }
    if (isNew) app.toast(`已识别 ${site.host}（${e.name}），脚本已启用`);
    await app.search(false, native ? list.native.page : list.page, { silent: !zhTags.length });
    app.onFirst?.();
    early.clear();
    app.grid.fit();
    app.watchPanel();

    addEventListener('popstate', () => {
      if (BM.isHub() || app.viewer.held?.same()) return; // 后一种：这次返回只是关看图器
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
    const star = btn('star', '收藏', () => app.star([post]));
    app.onStar = () => star.setAttribute('aria-pressed', String(app.starred.has(post.key))); // 撤销、在看图器里收藏，也走这里
    app.onStar();
    app.overlay.append(h('div', { class: 'dock' },
      h('button', { type: 'button', title: '缩放、译注、查找同图', onclick: () => app.viewer.open(post, [post]) }, icon('grid', 15), '看图器'),
      btn('down', '下载原图', () => app.download([post])), star,
      btn('search', '以图搜图', (ev) => app.menu(ev.currentTarget, BM.reverseLinks(post))),
      btn('copy', '复制标签', (ev) => app.menu(ev.currentTarget, [{ label: '原样标签', run: () => app.copy(post.tags.join(' ')) }, { label: 'AI 提示词', run: () => app.copy(BM.toPrompt(post)) }]))));
  }
})().catch((err) => { document.documentElement?.removeAttribute('data-bm-wait'); console.error('[Booru Mate]', err); });
