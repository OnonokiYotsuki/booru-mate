// 本地数据和追更：收藏、看过的记录、中文名缓存、追更检查。
(() => {
  const BM = globalThis.BM, DAN = BM.SITES[0], { store } = BM;
  const pageOf = async (site, state) => { const src = new BM.SiteSource(site, BM.http), plan = await src.plan(state); return { src, plan, r: await src.page(plan, 1) }; };

  BM.act = {
    seen: (site, id) => store.update(`seen:${site}`, [], (l) => (l.includes(id) ? l : [...l, id].slice(-8000))),
    star(add, posts) {
      if (add) BM.kv.set(Object.fromEntries(posts.map((p) => [`c:${p.site}:${p.id}`, { ...p, savedAt: Date.now() }])));
      else BM.kv.remove(posts.map((p) => `c:${p.site}:${p.id}`));
    },
    zhSuggest: (q) => BM.engines.danbooru.suggest(DAN, q, BM.http),
    async md5(host, md5) {
      const { r } = await pageOf(BM.siteOf(host), { ...BM.emptyState(), tags: [`md5:${md5}`] });
      return r.posts.slice(0, 2).map((p) => ({ url: p.url, tags: p.tags.length }));
    },

    // 查标签中文名：先看缓存，再问 Danbooru 百科。在 donmai.us 的页面上直接问本站，带着登录状态。
    async translate(tags) {
      const cache = await store.get('trCache', {}), miss = tags.filter((t) => !(t in cache));
      if (miss.length && Date.now() > (await store.get('trPause', 0))) {
        try {
          const got = await BM.fetchWikiZh(/\.donmai\.us$/.test(location.host) ? location.origin : DAN.base, miss, BM.http);
          Object.assign(cache, got);
          store.update('trCache', {}, (old) => { const n = { ...old, ...got }, k = Object.keys(n); return k.length > 8000 ? Object.fromEntries(k.slice(-6000).map((x) => [x, n[x]])) : n; });
        } catch { store.set('trPause', Date.now() + 30 * 60e3); } // 连不上就歇半小时，不反复撞
      }
      return Object.fromEntries(tags.filter((t) => t in cache).map((t) => [t, cache[t]]));
    },

    // ---------- 追更 ----------
    follow({ host, name, state, last }) {
      const id = `${host}|${JSON.stringify(state)}`;
      store.update('subs', [], (l) => { if (l.some((s) => s.id === id)) throw new Error('已经在追更这个搜索了'); return [...l, { id, host, name, state, last, newest: last, fresh: 0, thumbs: [], at: Date.now() }]; });
    },
    unfollow: (id) => store.update('subs', [], (l) => l.filter((s) => s.id !== id)),
    async openSub(id) {
      const s = (await store.get('subs', [])).find((x) => x.id === id), src = new BM.SiteSource(BM.siteOf(s.host), BM.http), state = BM.expand(s.state);
      BM.openTab(src.url(state, await src.plan(state), 1));
      store.update('subs', [], (l) => l.map((x) => (x.id === id ? { ...x, last: x.newest || x.last, fresh: 0, thumbs: [] } : x)));
    },
    async checkSubs() {
      for (const s of await store.get('subs', [])) {
        const site = BM.siteOf(s.host);
        if (!site) continue;
        let out;
        try {
          const state = { ...BM.expand(s.state), order: '' }, { plan, r } = await pageOf(site, state);
          const test = BM.makeFilter(state, { localTags: plan.local, blacklist: BM.parseBlacklist(BM.settings.blacklist) });
          const fresh = r.posts.filter((p) => +p.id > s.last && !test(p));
          out = { fresh: fresh.length, newest: Math.max(s.last, ...r.posts.map((p) => +p.id)), thumbs: fresh.slice(0, 4).map((p) => p.thumbs[0]?.url).filter(Boolean), err: '', at: Date.now() };
        } catch (e) { out = { err: e.message, at: Date.now() }; }
        // 查一个存一个：中途关掉页面，前面的结果不丢。查的时候用户点开看过，就不把旧数字写回去。
        store.update('subs', [], (l) => l.map((x) => (x.id === s.id && x.last === s.last ? { ...x, ...out } : x)));
      }
    },
  };
  BM.freshCount = (subs) => (subs || []).reduce((a, s) => a + (s.fresh || 0), 0);

  // 油猴没有后台，只能趁图站页面开着的时候查。几个标签页同时开着也只查一次。
  BM.watchSubs = () => {
    const due = async () => {
      if (!(await store.get('subs', [])).length) return;
      if (Date.now() - (await store.get('subsAt', 0)) < Math.max(15, BM.settings.subsMinutes || 60) * 60e3) return;
      store.set('subsAt', Date.now());
      await BM.act.checkSubs();
    };
    setTimeout(due, 5000);
    setInterval(due, 60e3);
  };

  BM.renderSubs = async (box) => {
    const subs = [...(await store.get('subs', []))].sort((a, b) => (b.fresh || 0) - (a.fresh || 0));
    const { h } = BM, ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? '刚查过' : m < 60 ? `${m} 分钟前查过` : m < 2880 ? `${Math.round(m / 60)} 小时前查过` : `${Math.round(m / 1440)} 天前查过`; };
    box.replaceChildren(...(subs.length ? subs.map((s) => h('div', { class: 'sub' },
      h('button', { class: 'nm', type: 'button', title: '打开并标为已看', onclick: () => BM.act.openSub(s.id) }, s.name),
      s.fresh ? h('span', { class: 'n' }, `${s.fresh}${s.fresh >= (BM.settings.limit || 40) ? '+' : ''} 张新图`) : h('span'),
      h('button', { class: 'rm', type: 'button', title: '不再追更', 'aria-label': `不再追更 ${s.name}`, onclick: () => { BM.act.unfollow(s.id); BM.renderSubs(box); } }, '×'),
      s.thumbs?.length ? h('div', { class: 'th' }, s.thumbs.map((u) => h('img', { src: u, alt: '', referrerPolicy: 'no-referrer' }))) : null,
      h('div', { class: 'm dim small' }, `${BM.siteOf(s.host)?.short || s.host}，${s.err ? s.err : ago(s.at)}`)))
      : [h('div', { class: 'dim small' }, '还没有追更。在图站搜好标签后，点图墙上方的「追更」。')]));
  };
})();
