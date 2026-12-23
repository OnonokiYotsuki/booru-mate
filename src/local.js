// 本地数据：收藏、看过的记录、中文名缓存。关注在 subs.js。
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
  };
})();
