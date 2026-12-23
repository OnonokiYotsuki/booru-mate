// 数据源：同一套 plan / page 接口，App 不关心图来自一个站、多个站还是本地收藏。
(() => {
  const BM = globalThis.BM;

  BM.SiteSource = class {
    constructor(site, get) {
      this.site = site; this.engine = BM.engineOf(site); this.get = get; this.countCache = {};
      this.sites = [site];
    }
    supports() { return this.engine.supports(this.site); }
    async plan(state) {
      const e = this.engine, limit = e.tagLimit(this.site);
      let counts = null;
      const plain = state.tags.filter((t) => !/^[-~]/.test(t));
      if (e.counts && state.tags.length > limit - (state.order ? 1 : 0) && !BM.isComplex(state.tags)) {
        const need = plain.filter((t) => !(t in this.countCache));
        if (need.length) try { Object.assign(this.countCache, await e.counts(this.site, need, this.get)); } catch {}
        counts = this.countCache;
      }
      const p = e.compile(state, { limit, counts });
      const newest = !p.order;
      return { ...p, key: `${this.site.host}|${p.tags}`, limit, random: p.order === 'random', cutoff: newest ? BM.ageCutoff(state) : 0, state };
    }
    async page(plan, n, signal) {
      const limit = this.nativeLimit || this.engine.perPage(this.site);
      const r = await this.engine.fetchPage(this.site, { tags: plan.tags, page: n, limit, random: plan.random }, (u, k) => this.get(u, k, { signal }));
      // 站点自己不支持按时间搜时：按最新排序翻到时间线以外就停，不白翻。
      if (plan.cutoff && r.posts.length && r.posts.every((p) => p.created && p.created < plan.cutoff)) r.more = false;
      return { ...r, errors: [] };
    }
    url(state, plan, page) { return BM.buildListUrl(this.site, state, plan, page); }
    resolve(post) { return this.engine.resolve?.(this.site, post, this.get); }
    suggest(q) { return this.engine.suggest(this.site, q, this.get); }
    notes(post) { return this.engine.notes?.(this.site, post.id, this.get); }
  };

  // 聚合：各站同时翻页，轮流出牌，按 md5 去掉跨站重复。
  BM.MultiSource = class {
    constructor(sites, get) { this.subs = sites.map((s) => new BM.SiteSource(s, get)); this.sites = sites; this.grace = 1500; }
    supports() {
      const all = this.subs.map((s) => s.supports());
      return { orders: Object.assign({}, ...all.map((x) => x.orders)), fav: all.some((x) => x.fav), age: all.some((x) => x.age), dims: true };
    }
    async plan(state) {
      const plans = await Promise.all(this.subs.map((s) => s.plan(state)));
      return { plans, key: plans.map((p) => p.key).join('\n'), tags: state.tags.join(' '), local: [], over: false, done: new Set(), md5: new Map(), state, hasLate() { return [...(this.jobs?.values() || [])].some((j) => j.out); } };
    }
    // 先到先出：有站出图后只再等一小会儿，没到的记着，到了由 plan.onLate 通知来取，不让一个慢站拖住所有站。
    async page(plan, n, signal) {
      if (n === 1 || !plan.jobs) { plan.done.clear(); plan.md5.clear(); plan.jobs = new Map(); plan.at = this.subs.map(() => n); }
      const { jobs, done, at } = plan;
      const late = plan.hasLate();
      if (!late) {
        this.subs.forEach((s, i) => {
          if (done.has(i) || jobs.has(i)) return;
          const job = {}, local = plan.plans[i].local;
          job.p = s.page(plan.plans[i], at[i], signal).then((r) => {
            job.out = { more: r.more, posts: local.length ? r.posts.filter((p) => local.every((t) => BM.matchToken(t, p) !== false)) : r.posts };
          }, (error) => { job.out = { error }; }).then(() => { if (job.left) plan.onLate?.(); });
          jobs.set(i, job);
        });
        const all = [...jobs.values()];
        const some = new Promise((ok) => all.forEach((j) => j.p.then(() => j.out.posts?.length && ok())));
        await Promise.race([Promise.all(all.map((j) => j.p)), some.then(() => BM.sleep(this.grace))]);
        signal?.throwIfAborted();
      }
      const errors = [], lists = this.subs.map(() => []);
      for (const [i, j] of [...jobs]) {
        if (!j.out) { j.left = true; continue; }
        jobs.delete(i);
        if (j.out.error) { done.add(i); errors.push(`${this.subs[i].site.short}：${j.out.error.message}`); continue; }
        lists[i] = j.out.posts;
        at[i]++;
        if (!j.out.more) done.add(i);
      }
      const posts = [], max = Math.max(...lists.map((l) => l.length));
      for (let k = 0; k < max; k++) for (const l of lists) {
        const p = l[k];
        if (!p) continue;
        const twin = p.md5 && plan.md5.get(p.md5);
        if (twin) { (twin.twins ||= []).push(p); continue; }
        if (p.md5) plan.md5.set(p.md5, p);
        posts.push(p);
      }
      return { posts, more: done.size < this.subs.length, errors, late, waiting: [...jobs.keys()].map((i) => this.subs[i].site.short) };
    }
    of(post) { return this.subs.find((s) => s.site.host === post.site) || new BM.SiteSource(BM.siteOf(post.site), BM.http); }
    resolve(post) { return this.of(post).resolve(post); }
    notes(post) { return this.of(post).notes(post); }
    suggest(q) { return (this.subs.find((s) => s.engine.id === 'danbooru') || this.subs[0])?.suggest(q) || []; }
  };

  // 本地收藏：全部条件都在本地算。
  BM.LocalSource = class {
    constructor(load, get) { this.load = load; this.get = get; this.sites = []; }
    supports() { return { orders: { score: 1, fav: 1, random: 1, mpixels: 1, filesize: 1 }, fav: true, age: true, dims: true }; }
    async plan(state) { return { key: `local|${state.order}`, tags: '', local: state.tags, over: false, state }; }
    async page(plan, n) {
      const SIZE = 80;
      if (n === 1) {
        const by = { score: (p) => p.score ?? -1, fav: (p) => p.fav ?? -1, mpixels: (p) => p.w * p.h, filesize: (p) => p.size || 0, random: () => Math.random() }[plan.state.order] || ((p) => p.savedAt || 0);
        plan.all = (await this.load()).map((p) => [by(p), p]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
      }
      return { posts: plan.all.slice((n - 1) * SIZE, n * SIZE), more: plan.all.length > n * SIZE, errors: [] };
    }
    of(post) { return new BM.SiteSource(BM.siteOf(post.site), this.get); }
    resolve(post) { return BM.siteOf(post.site) && this.of(post).resolve(post); }
    notes(post) { return BM.siteOf(post.site) && this.of(post).notes(post); }
    async suggest() { return []; }
  };

  // ---------- 去重：同一父子组收成一叠 ----------
  // 返回展示列表；被收起的挂在代表图的 stack 上。
  BM.stackFamilies = (posts, expanded) => {
    const heads = new Map(), md5 = new Map(), out = [];
    let folded = 0;
    for (const p of posts) {
      p.stack = null;
      const fam = p.parent ? `${p.site}:${p.parent}` : p.hasChildren ? `${p.site}:${p.id}` : null;
      const head = (fam && heads.get(fam)) || (p.md5 && md5.get(p.md5));
      if (head && head !== p && !expanded.has(head.key)) { (head.stack ||= []).push(p); folded++; continue; }
      if (fam && !head) heads.set(fam, p);
      if (p.md5 && !md5.has(p.md5)) md5.set(p.md5, p);
      if (head) (head.stack ||= []), (p.inStack = head.key);
      out.push(p);
    }
    return { out, folded };
  };

  // ---------- 导出用文本 ----------
  // 复制成 AI 提示词：下划线换空格、括号转义、去掉元信息。
  BM.toPrompt = (post) => {
    const drop = new Set(['tagme', 'highres', 'absurdres', 'commentary', 'commentary_request', 'translated', 'translation_request', 'watermark', 'signature', 'artist_name', 'web_address', 'twitter_username', 'dated']);
    const rank = { character: 1, copyright: 2, artist: 3, species: 1, general: 4 };
    return post.tags.map((t) => [t, BM.typeOf(t, post)]).filter(([t, ty]) => ty !== 'meta' && !drop.has(t))
      .sort((a, b) => (/^\d\+?(girl|boy|other)s?$|^solo$/.test(a[0]) ? 0 : rank[a[1]]) - (/^\d\+?(girl|boy|other)s?$|^solo$/.test(b[0]) ? 0 : rank[b[1]]))
      .map(([t]) => (t.length <= 3 ? t : t.replace(/_/g, ' ')).replace(/([()])/g, '\\$1')).join(', ');
  };
  const clean = (s, max = 80) => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, max);
  // 文件名模板。空字段连同多余的分隔符一起收掉。
  BM.fileName = (post, tpl) => {
    const g = (t) => clean((post.byType?.[t] || []).slice(0, 3).join(' '), 60);
    const v = {
      site: clean(post.site), id: post.id, md5: post.md5 || '', artist: g('artist') || '未知画师', character: g('character'), copyright: g('copyright'), rating: post.rating || '', score: post.score ?? '',
      ext: post.ext || BM.extOf(post.file) || 'jpg', date: BM.fmtDate(post.created), w: post.w || '', h: post.h || '', tags: clean(post.tags.slice(0, 12).join(' '), 100),
    };
    let s = (tpl || BM.DEFAULTS.nameTpl).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
    if (!/\{ext\}/.test(tpl || '{ext}')) s += '.' + v.ext;
    const parts = s.split('/').map((x) => clean(x.replace(/_{2,}/g, '_').replace(/_+(\.[a-z0-9]+)$/i, '$1').replace(/^_+/, ''), 150)).filter(Boolean);
    return ['booru', ...parts].join('/');
  };
})();
