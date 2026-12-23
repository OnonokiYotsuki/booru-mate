// 本地数据：收藏、看过的记录、中文名缓存。关注在 subs.js。
(() => {
  const BM = globalThis.BM, DAN = BM.SITES[0], { store } = BM;
  const pageOf = async (site, state) => { const src = new BM.SiteSource(site, BM.http), plan = await src.plan(state); return { src, plan, r: await src.page(plan, 1) }; };

  // 看过的记录：每张图只占一个字符，所以不设上限。图的编号每 32768 个分一块，在块里的位置换成一个字符，存进这一块的字符串。
  // 看一张只改一小块，打开页面也只读用得到的几块。字符取 U+3400 往后这一段，存取和导出都不会走样。
  const SPAN = 32768, FROM = 0x3400;
  const cell = (site, id) => [`seen:${site}:${Math.floor(id / SPAN)}`, String.fromCharCode(FROM + (id % SPAN))];
  const addSeen = (key, chars) => store.update(key, '', (s) => { let out = s; for (const c of chars) if (!out.includes(c)) out += c; return out; });
  // 这些图里哪些看过，返回图的 key。
  BM.seenAmong = (posts) => {
    const at = posts.map((p) => cell(p.site, p.id)), got = BM.kv.get([...new Set(at.map((x) => x[0]))]);
    return posts.filter((p, i) => got[at[i][0]]?.includes(at[i][1])).map((p) => p.key);
  };
  // 并入备份里的记录。
  BM.mergeSeen = (data) => {
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string') { addSeen(k, v); continue; }
      const by = {}; // 0.3.1 以前：一个站一份编号列表
      for (const id of v) { const [key, c] = cell(k.slice(5), +id); by[key] = (by[key] || '') + c; }
      for (const key in by) addSeen(key, by[key]);
    }
  };
  // 旧格式转成新格式，每次打开顺带看一眼。
  BM.fixSeen = () => {
    const old = GM_listValues().filter((k) => k.startsWith('seen:') && Array.isArray(GM_getValue(k)));
    if (!old.length) return;
    BM.mergeSeen(BM.kv.get(old));
    BM.kv.remove(old);
  };

  // 清空也要同步出去，所以记下时间。
  BM.clearSeen = () => { BM.kv.remove(GM_listValues().filter((k) => k.startsWith('seen:'))); BM.store.set('clearSeen', Date.now()); };
  BM.clearHistory = () => { BM.kv.remove('history'); BM.store.set('clearHistory', Date.now()); };

  BM.act = {
    seen: (site, id) => addSeen(...cell(site, id)),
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
