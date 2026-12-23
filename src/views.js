// 观看历史页：左边按日期挑、按名字搜，右边是看过的图，最近看的在前。图墙由聚合页的 App 负责。
(() => {
  const BM = globalThis.BM, { h } = BM, HEAD = 'v:', DAYS = 14;
  const load = () => Object.entries(BM.kv.get(GM_listValues().filter((k) => k.startsWith(HEAD)))).map(([k, x]) => BM.viewPost(k, x)).sort((a, b) => b.savedAt - a.savedAt);

  // 历史里只存了缩略图和名字，点开时才去原站取完整的。
  BM.ViewSource = class extends BM.LocalSource {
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
  // 英文名、中文名、编号都能搜；空格隔开的几个词要都有。
  BM.viewMatch = (p, text) => {
    const hay = [p.id, ...p.tags.flatMap((t) => [t, t.replace(/_/g, ' '), BM.tr(t)])].join('\n').toLowerCase();
    return text.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  };

  BM.makeViews = ({ reload, app }) => {
    let all = [], sel = '', word = '';
    const list = h('div', {}), bar = h('div', { class: 'feedbar' });
    const find = h('input', { type: 'text', placeholder: '搜画师、角色、作品', 'aria-label': '搜观看历史', oninput: BM.debounce(() => { word = find.value.trim(); sel = ''; draw(); reload(); }, 250) });
    const side = h('div', { class: 'subs' }, find, list);
    const hits = () => all.filter((p) => !word || BM.viewMatch(p, word)), shown = () => hits().filter((p) => BM.fmtDate(p.savedAt).startsWith(sel));

    const pick = (d) => { sel = d; draw(); scrollTo({ top: 0 }); reload(); };
    const row = (d, text, n) => h('div', { class: 'sub' }, h('button', { type: 'button', class: 'nm', 'aria-pressed': String(sel === d), onclick: () => pick(d) }, h('span', {}, text), h('small', {}, n)));
    const wipe = () => {
      const gone = shown();
      BM.kv.remove(gone.map((p) => HEAD + p.key));
      all = all.filter((p) => !gone.includes(p));
      sel = ''; draw(); reload();
      app().toast(`已删除 ${gone.length} 条观看历史`);
    };
    function draw() {
      const l = hits(), n = shown().length;
      find.hidden = !all.length;
      if (!all.length) {
        list.replaceChildren(h('p', { class: 'dim' }, BM.settings.seen === 'off' ? '「看过」设成了「不标记」，所以没有记录。到图站的面板里改成「淡化」或「隐藏」就会开始记。' : '还没有观看历史。以后在图站点开看的图，都会出现在这里。'));
        return bar.replaceChildren();
      }
      list.replaceChildren(row('', '全部', l.length), ...BM.viewGroups(l).map(([d, c]) => row(d, label(d), c)));
      // 删除要点两下，免得手滑。
      const what = word ? '删除搜到的' : sel ? `删除${label(sel)}的` : '清空历史';
      const del = h('button', { type: 'button', disabled: !n, onclick: () => { if (del.dataset.sure) return wipe(); del.dataset.sure = 1; del.textContent = `确定删除 ${n} 条？`; setTimeout(() => { delete del.dataset.sure; del.textContent = what; }, 4000); } }, what);
      bar.replaceChildren(h('span', { class: 'dim small' }, '最近看的在前，最多留 5000 张'), del);
    }
    return {
      side, bar, source: new BM.ViewSource(async () => shown(), BM.http),
      start() { all = load(); sel = ''; word = find.value = ''; draw(); },
      // 从别的标签页看完图回来：有新的就补上；已经往下翻了就只更新左边的数字。
      check() {
        const now = load();
        if (now.length === all.length && now[0]?.savedAt === all[0]?.savedAt) return;
        all = now; draw();
        if (scrollY < 300) reload();
      },
      forget(p) {
        BM.kv.remove(HEAD + p.key);
        all = all.filter((x) => x.key !== p.key);
        const a = app();
        a.posts = a.posts.filter((x) => x.key !== p.key);
        a.refilter();
        draw();
      },
    };
  };
})();
