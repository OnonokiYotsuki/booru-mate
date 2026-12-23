// 观看历史页：左边按日期挑，下面是搜索面板，右边是看过的图，最近看的在前。图墙和面板由聚合页的 App 负责。
(() => {
  const BM = globalThis.BM, { h } = BM, HEAD = 'v:', DAYS = 14;
  const load = () => Object.entries(BM.kv.get(GM_listValues().filter((k) => k.startsWith(HEAD)))).map(([k, x]) => BM.viewPost(k, x)).sort((a, b) => b.savedAt - a.savedAt);

  // 历史里只存了缩略图、名字、分级、格式和尺寸，点开时才去原站取完整的。能筛的也就是这几样。
  const KEEP = ['tags', 'ratings', 'order', 'media', 'orient', 'hires', 'minW', 'minH'];
  BM.ViewSource = class extends BM.LocalSource {
    constructor(load, get, names) { super(load, get); this.names = names; }
    supports() { return { orders: { random: 1, mpixels: 1 }, fav: false, age: false, dims: true, bare: true }; }
    keep(c) { return Object.fromEntries(Object.entries(c).filter(([k, v]) => KEEP.includes(k) && (k !== 'order' || this.supports().orders[v]))); }
    // 条件在取数时就全部算好：图墙、左边每天的张数、「删除」说的才是同一批图。
    async plan(state) { return { key: `views|${JSON.stringify(BM.compact(state))}`, tags: '', local: [], over: false, state }; }
    async resolve(post) {
      if (!post.partial) return;
      const site = BM.siteOf(post.site);
      if (!site) throw new Error(`不认识 ${post.site} 这个站，去原站看吧`);
      const { thumbs, ...full } = await BM.engineOf(site).getPost(site, post.id, this.get);
      Object.assign(post, full, { partial: false });
    }
  };

  // 日期写成 2026-12-24；挑某一天或某个月时，拿开头去比就行。
  const label = (d) => {
    const [y, m, day] = d.split('-').map(Number), here = new Date().getFullYear() === y ? '' : `${y} 年 `;
    if (d === BM.fmtDate(Date.now())) return '今天';
    if (d === BM.fmtDate(Date.now() - 864e5)) return '昨天';
    return `${here}${m} 月${day ? ` ${day} 日` : ''}`;
  };
  // 最近 14 个有记录的日子一天一行，再早的一个月一行。
  BM.viewGroups = (posts) => {
    const days = new Map(), months = new Map();
    for (const p of posts) { const d = BM.fmtDate(p.savedAt); days.set(d, (days.get(d) || 0) + 1); months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) || 0) + 1); }
    const near = [...days].slice(0, DAYS), far = new Set([...days.keys()].slice(DAYS).map((d) => d.slice(0, 7)));
    return [...near, ...[...months].filter(([m]) => far.has(m))];
  };
  const flat = (t) => t.toLowerCase().replace(/[_\s]+/g, ' ');
  // 看过的图里有哪些画师、角色、作品，各几张。
  BM.viewNames = (posts) => {
    const out = new Map();
    for (const p of posts) for (const n of p.names) { const x = out.get(n); if (x) x.count++; else out.set(n, { name: n, type: BM.typeOf(n, p), count: 1 }); }
    return out;
  };
  // 英文名、中文名里含有这几个字的，张数多的在前。
  BM.viewFind = (names, q) => { const w = flat(q); return [...names.values()].filter((x) => flat(x.name).includes(w) || BM.tr(x.name).toLowerCase().includes(w)).sort((a, b) => b.count - a.count); };
  // 把一组条件变成一个判断。写的正好是某个名字就只认它，不然名字里含有就算；编号要一模一样。
  BM.viewTest = (posts, state) => {
    const names = BM.viewNames(posts), rest = BM.makeFilter(state);
    const one = (t) => {
      const w = t.replace(/^[-~]/, ''), hit = new Set(names.has(w) ? [w] : BM.viewFind(names, w).map((x) => x.name)), odd = /[:*]/.test(w);
      return (p) => String(p.id) === w || p.names.some((n) => hit.has(n)) || (odd && BM.matchToken(w, p) === true);
    };
    const pick = (re) => state.tags.filter((t) => re.test(t)).map(one), all = pick(/^[^-~]/), no = pick(/^-/), any = pick(/^~/);
    return (p) => !rest(p) && all.every((f) => f(p)) && !no.some((f) => f(p)) && (!any.length || any.some((f) => f(p)));
  };
  // 有的图没记下尺寸或分级。筛的时候照常显示，删的时候不能算进去。
  BM.viewSure = (p, s) => !((s.ratings.length && !p.rating) || (s.media.length && !p.ext) || (s.orient && !p.ratio) || ((s.hires || s.minW || s.minH) && !p.w));

  BM.makeViews = ({ reload, app }) => {
    let all = [], sel = '', cond = BM.emptyState(), test = () => true;
    const list = h('div', {}), bar = h('div', { class: 'feedbar' }), side = h('div', { class: 'subs days' }, list);
    const hits = () => all.filter(test), shown = () => hits().filter((p) => BM.fmtDate(p.savedAt).startsWith(sel));
    // 图或条件变了就重算一遍。挑着的那天一张都不剩时，回到全部。
    const aim = () => { test = BM.viewTest(all, cond); if (sel && !shown().length) sel = ''; draw(); };

    const pick = (d) => { sel = d; draw(); scrollTo({ top: 0 }); reload(); };
    const row = (d, text, n) => h('div', { class: 'sub' }, h('button', { type: 'button', class: 'nm', 'aria-pressed': String(sel === d), onclick: () => pick(d) }, h('span', {}, text), h('small', {}, n)));
    const wipe = (gone) => {
      BM.kv.remove(gone.map((p) => HEAD + p.key));
      all = all.filter((p) => !gone.includes(p));
      sel = ''; aim(); reload();
      app().toast(`已删除 ${gone.length} 条观看历史`);
    };
    function draw() {
      const l = hits(), n = shown().length;
      if (!all.length) {
        list.replaceChildren(h('p', { class: 'dim' }, BM.settings.seen === 'off' ? '「看过」设成了「不标记」，所以没有记录。到图站的面板里改成「淡化」或「隐藏」就会开始记。' : '还没有观看历史。以后在图站点开看的图，都会出现在这里。'));
        return bar.replaceChildren();
      }
      list.replaceChildren(row('', '全部', l.length), ...BM.viewGroups(l).map(([d, c]) => row(d, label(d), c)));
      // 删除要点两下，免得手滑。第一下定好删哪些，第二下就删这些。
      const some = Object.keys(BM.compact({ ...cond, order: '' })).length, what = some ? '删除筛出的' : sel ? `删除${label(sel)}的` : '清空历史';
      let gone;
      const del = h('button', { type: 'button', disabled: !n, onclick: () => {
        if (gone) return wipe(gone);
        const sure = shown().filter((p) => BM.viewSure(p, cond));
        if (!sure.length) return app().toast('这些图没记下尺寸或分级，不能按条件删，请一张张删', true);
        gone = sure;
        del.textContent = `确定删除 ${gone.length} 条？`;
        setTimeout(() => { gone = null; del.textContent = what; }, 4000);
      } }, what);
      bar.replaceChildren(h('span', { class: 'dim small' }, `${cond.order ? '' : '最近看的在前，'}最多留 5000 张`), del);
    }
    return {
      side, bar, source: new BM.ViewSource(async (state) => { cond = state; aim(); return shown(); }, BM.http, (q) => BM.viewFind(BM.viewNames(all), q)),
      start() { all = load(); sel = ''; cond = app().state; aim(); },
      tip: () => (cond.tags.length && !all.some(BM.viewTest(all, { ...BM.emptyState(), tags: cond.tags })) ? '看过的图里没有这个名字。这里只记了画师、角色和作品，搜不到普通标签' : ''),
      // 从别的标签页看完图回来：有新的就补上；已经往下翻了就只更新左边的数字。
      check() {
        const now = load();
        if (now.length === all.length && now[0]?.savedAt === all[0]?.savedAt) return;
        all = now; aim();
        if (scrollY < 300) reload();
      },
      forget(p) {
        BM.kv.remove(HEAD + p.key);
        all = all.filter((x) => x.key !== p.key);
        const a = app();
        a.posts = a.posts.filter((x) => x.key !== p.key);
        a.refilter();
        const was = sel;
        aim();
        if (sel !== was) reload();
      },
    };
  };
})();
