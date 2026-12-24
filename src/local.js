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

  // ---------- 观看历史 ----------
  // 一张图一条，只存认得出它的几样：缩略图、画师、角色、作品。大图点开时再去原站取，所以很省地方。
  const MAX = 5000;
  const pack = (p, t) => {
    const thumbs = [...p.thumbs].sort((a, b) => (a.w || 0) - (b.w || 0)), th = thumbs.filter((x) => (x.w || 0) <= 400).pop() || thumbs[0] || { url: '', w: 0 };
    const base = BM.siteOf(p.site)?.base || '', by = (k, n) => (p.byType?.[k] || []).filter((x) => !/^tagme/.test(x)).slice(0, n);
    return [t, th.url, th.w || 0, p.rating || '', p.ext || '', p.w || 0, p.h || 0, base && p.url?.startsWith(base) ? p.url.slice(base.length) : p.url || '', by('artist', 2), by('character', 4), by('copyright', 3)];
  };
  BM.viewPost = (key, [t, thumb, tw, rating, ext, w, h, url, artist, character, copyright]) => {
    const cut = key.lastIndexOf(':'), site = key.slice(2, cut), id = key.slice(cut + 1);
    const names = [...new Set([...artist, ...character, ...copyright])];
    return BM.makePost({
      site, id: +id || id, rating, ext, w, h, url: /^\//.test(url) ? (BM.siteOf(site)?.base || `https://${site}`) + url : url, byType: { artist, character, copyright }, tags: names, names,
      thumbs: [{ url: thumb, w: tw }], guess: /\/thumbnails\/.*thumbnail_/.test(thumb) ? thumb.replace('/thumbnails/', '/samples/').replace('thumbnail_', 'sample_') : '', partial: true, savedAt: t, seenAt: t,
    });
  };
  // 超出上限时该丢掉的：最早看的那些。
  BM.staleViews = (all) => Object.keys(all).sort((a, b) => all[b][0] - all[a][0]).slice(MAX);

  // 清空也要同步出去，所以记下时间。
  BM.clearSeen = () => { BM.kv.remove(GM_listValues().filter((k) => /^(seen|v):/.test(k))); BM.store.set('clearSeen', Date.now()); };
  BM.clearHistory = () => { BM.kv.remove('history'); BM.store.set('clearHistory', Date.now()); };

  const starred = () => BM.kv.get(GM_listValues().filter((k) => k.startsWith('c:')));
  BM.allStars = () => Object.values(starred()).map((p) => BM.makePost({ ...p }));
  BM.starKeys = (test) => Object.entries(starred()).filter(([, p]) => test(p)).map(([k]) => k.slice(2));

  BM.act = {
    seen: (site, id) => addSeen(...cell(site, id)),
    // 记进观看历史。看过的再看一次，时间更新成现在。
    view(p) {
      const key = `v:${p.site}:${p.id}`, old = GM_getValue(key), x = pack(p, Date.now());
      if (old?.[1] && (!x[1] || x[2] > 400)) { x[1] = old[1]; x[2] = old[2]; } // 单图页给的是大图，已经有小的就用小的
      BM.kv.set({ [key]: x });
      if (old) return;
      const keys = GM_listValues().filter((k) => k.startsWith('v:'));
      if (keys.length > MAX + 100) BM.kv.remove(BM.staleViews(BM.kv.get(keys)));
    },
    // 取消收藏时返回删掉的记录，撤销时原样放回去（unstarred），分组和收藏时间都不变。
    star(add, posts) {
      if (add) return void BM.kv.set(Object.fromEntries(posts.map((p) => { const k = `c:${p.site}:${p.id}`; return [k, { ...p, up: GM_getValue(k)?.up || p.up, savedAt: Date.now() }]; }))); // 已经收藏过的，留在原来的分组里
      const keys = posts.map((p) => `c:${p.site}:${p.id}`), old = BM.kv.get(keys);
      BM.kv.remove(keys);
      return old;
    },
    unstarred: (old) => BM.kv.set(old),
    // 收藏的图放进分组 up，空的就是移出分组。记下时间，几台电脑同步时后挪的算数；这台时钟慢了也要比上一次晚。
    moveStars(keys, up) {
      const got = BM.kv.get(keys.map((k) => `c:${k}`)), now = Date.now();
      for (const k in got) { const p = got[k]; got[k] = { ...p, up, movedAt: Math.max(now, (p.movedAt || 0) + 1, (p.savedAt || 0) + 1) }; if (!up) delete got[k].up; }
      BM.kv.set(got);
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
