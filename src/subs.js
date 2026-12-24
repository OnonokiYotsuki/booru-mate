// 关注：画师、作品、角色或一组搜索条件，它们的作品在关注页合成一面图墙。
// 名单存在 subs；每个关注最近的几张图存在 f:<id>，打开关注页时先用它们铺第一屏。
(() => {
  const BM = globalThis.BM, { store } = BM;
  const KEEP = 20; // 每个关注存多少张：油猴每开一页都会载入全部存储，不能多放
  const FOLLOWABLE = ['artist', 'copyright', 'character'];

  // ---------- 名单 ----------
  // 标签行要同步知道"关注了没有"，所以在内存里留一份，读写都走这里。
  let list = null;
  const fns = new Set(), emit = () => { for (const f of fns) f(list); };
  BM.subList = () => (list ||= (typeof GM_getValue === 'function' && GM_getValue('subs')) || []);
  BM.onSubs = (fn) => { fns.add(fn); fn(BM.subList()); };
  store.on('subs', (v) => { list = v || []; emit(); });
  // 只留用得着的几项；以前记的新图之类顺手清掉。
  const slim = ({ id, host, name, type, state, up, pos, at = 0, err = '' }) => ({ id, host, name, type, state, ...(up ? { up } : {}), ...(pos != null ? { pos } : {}), at, err });
  const write = (fn) => { list = store.update('subs', [], (l) => fn(l).map(slim)); emit(); return list; };

  // 换成同步来的名单：还在的保留更新时间，不在了的连存下的图一起清掉。
  BM.putSubs = (next) => {
    const gone = BM.subList().filter((s) => !next.some((x) => x.id === s.id));
    write((l) => next.map((s) => { const { at, err } = l.find((x) => x.id === s.id) || {}; return { ...s, at, err }; }));
    BM.kv.remove(gone.map((s) => `f:${s.id}`));
  };

  // 把一组条件说成人话
  BM.describe = (s) => {
    const bits = s.tags.map((t) => { const n = t.replace(/^[-~]/, ''); return (t[0] === '-' ? '排除 ' : '') + (BM.tr(n) || n.replace(/_/g, ' ')); });
    if (s.ratings.length) bits.push('分级 ' + s.ratings.join('').toUpperCase());
    if (s.order) bits.push({ score: '按评分', fav: '按收藏', rank: '热度', random: '随机', comment: '按评论', updated: '按更新', mpixels: '按像素', filesize: '按大小', oldest: '最早收藏' }[s.order]);
    if (s.score) bits.push('评分 ' + s.score); if (s.fav) bits.push('收藏 ' + s.fav);
    if (s.ageN) bits.push(`近 ${s.ageN}${{ d: '天', w: '周', m: '月', y: '年' }[s.ageU]}`);
    if (s.orient) bits.push({ land: '横图', port: '竖图', square: '方图' }[s.orient]);
    if (s.hires) bits.push('大图');
    if (s.media.length) bits.push('仅' + s.media.map((k) => ({ still: '静图', gif: '动图', video: '视频' }[k])).join('、'));
    if (s.minW) bits.push(`宽 ≥ ${s.minW}`); if (s.minH) bits.push(`高 ≥ ${s.minH}`);
    if (s.excl.length) bits.push('排除 ' + s.excl.map((k) => BM.EXCL[k]?.name).join('、'));
    return bits.join('，') || '全部图片';
  };

  // 关注页按时间排，搜索里的排序和时间范围用不上，去掉。
  BM.subState = (state) => { const { order, ageN, ageU, ...rest } = BM.compact(state); return rest; };
  BM.canFollow = (type) => FOLLOWABLE.includes(type);
  BM.subType = (s) => s.type || (s.state.tags?.length === 1 && BM.canFollow(BM.typeOf(s.state.tags[0])) ? BM.typeOf(s.state.tags[0]) : 'search');
  // 名单和图上显示的名字；关注单个标签时，附带的筛选另外写。
  const tagOf = (s) => (BM.subType(s) !== 'search' && s.state.tags.length === 1 ? s.state.tags[0] : '');
  BM.subName = (s) => { const t = tagOf(s); return t ? BM.tr(t) || t.replace(/_/g, ' ') : s.name; };
  BM.subExtra = (s) => (tagOf(s) && Object.keys(s.state).length > 1 ? BM.describe(BM.expand({ ...s.state, tags: [] })) : '');
  BM.subOf = (host, tag) => BM.subList().find((s) => s.host === host && s.state.tags?.length === 1 && s.state.tags[0] === tag);

  // ---------- 关注页的图源 ----------
  // 上传时间。Gelbooru 的列表不给日期，但编号是按时间递增的，照这张表推算（只用来排序，不显示）。
  const GEL = [[0, '2007-06-01'], [1e6, '2010-12-11'], [2e6, '2013-09-14'], [3e6, '2016-01-04'], [4e6, '2017-12-04'], [5e6, '2019-11-15'], [6e6, '2021-04-02'], [7e6, '2022-03-04'], [8e6, '2022-12-06'], [9e6, '2023-09-13'], [10e6, '2024-05-04'], [11e6, '2024-11-15'], [12e6, '2025-05-26'], [13e6, '2025-11-22'], [14e6, '2026-05-04'], [15e6, '2026-09-30'], [15540842, '2026-12-23']].map(([id, d]) => [id, Date.parse(d)]);
  BM.whenOf = (p) => {
    if (p.created) return p.created;
    if (p.site !== 'gelbooru.com' || !+p.id) return p.savedAt || 0;
    let k = GEL.findIndex(([id]) => id > +p.id);
    if (k < 1) k = GEL.length - 1; // 比表里最新的还新：按最后一段的速度往后推
    const [a, x] = GEL[k - 1], [b, y] = GEL[k];
    return Math.min(Date.now(), x + ((+p.id - a) / (b - a)) * (y - x));
  };
  const keyOf = (p) => p.md5 || `${p.site}:${p.id}`;

  // 平时显示所有关注的全部作品，按时间排，新的在前。每个关注是一条流，先出存下的，出完了再去原站一页一页接着翻，所以打开时不用等。
  // 只看一个时直接翻原站，筛选也交给原站。live() 返回正在看的那些关注。
  const SIZE = 40;
  BM.FeedSource = class extends BM.LocalSource {
    constructor(live, get) { super(async () => [], get); this.live = live; }
    kept(s) { const k = `f:${s.id}`; return (BM.kv.get([k])[k] || []).map((p) => Object.assign(BM.makePost({ ...p }), { from: BM.subName(s) })); }
    site(s) { return new BM.SiteSource(BM.siteOf(s.host), this.get); }
    supports() {
      const l = this.live();
      return l.length === 1 ? this.site(l[0]).supports() : l.length ? { ...super.supports(), orders: {} } : super.supports(); // 几条流合在一起，只能按时间排
    }
    async plan(state) {
      const l = this.live();
      if (l.length === 1) return this.planOne(l[0], state);
      const p = await super.plan(state);
      return l.length ? { ...p, key: 'all', subs: l } : p;
    }
    page(plan, n, signal) { return plan.src ? this.pageOne(plan, n, signal) : plan.subs ? this.pageAll(plan, n, signal) : super.page(plan, n); }

    async planOne(s, state) {
      const src = this.site(s), own = BM.expand(s.state), more = BM.compact(state), both = (k) => [...new Set([...own[k], ...(more[k] || [])])];
      const plan = await src.plan(BM.expand({ ...s.state, ...more, tags: both('tags'), excl: both('excl') }));
      return { ...plan, key: `${s.id}|${plan.key}`, src, sub: s, test: BM.makeFilter({ ...own, tags: [] }, { localTags: [], blacklist: [] }) };
    }
    async pageOne(plan, n, signal) {
      const { sub } = plan, from = BM.subName(sub);
      try {
        const r = await plan.src.page(plan, n, signal);
        return { ...r, posts: r.posts.filter((p) => !plan.test(p)).map((p) => Object.assign(p, { from })) };
      } catch (e) {
        const kept = n === 1 && e.name !== 'AbortError' ? this.kept(sub) : [];
        if (!kept.length) throw e;
        return { posts: kept, more: false, errors: [`${e.message}。当前显示已缓存的 ${kept.length} 张`] };
      }
    }

    async pageAll(plan, n, signal) {
      if (!plan.flows || n <= plan.at) {
        plan.at = 0; plan.seen = new Map();
        plan.flows = plan.subs.map((sub) => { const f = { sub, src: this.site(sub), n: 0, done: false, last: Date.now(), ids: new Set(), buf: [] }; this.put(f, this.kept(sub)); return f; });
      }
      let r;
      do { r = await this.next(plan, signal); plan.at++; } while (plan.at < n && r.more); // 直接跳到第 n 页时，前面的也得排一遍
      return r;
    }
    // 把一批图排进这条流
    put(f, posts) {
      const from = BM.subName(f.sub);
      for (const p of posts) {
        if (f.ids.has(p.id)) continue;
        f.ids.add(p.id);
        f.last = BM.whenOf(p) || f.last - 6e4; // 没有日期就紧跟在前一张后面
        f.buf.push([f.last, Object.assign(p, { from })]);
      }
      f.buf.sort((a, b) => b[0] - a[0]);
    }
    async fill(f, plan, signal, errors) {
      try {
        f.plan ||= await f.src.plan(BM.expand(f.sub.state));
        const r = await f.src.page(f.plan, f.n + 1, signal), test = BM.makeFilter(BM.expand(f.sub.state), { localTags: f.plan.local, blacklist: [] });
        f.n++;
        f.done = !r.more;
        this.put(f, r.posts.filter((p) => !test(p)));
      } catch (e) {
        if (signal?.aborted || e.name === 'AbortError') throw e;
        f.done = true;
        errors.add(`${BM.siteOf(f.sub.host).short}：${e.message}`); // 同一个站的几个关注一起出错，只说一次
      }
    }
    async next(plan, signal) {
      const posts = [], errors = new Set(), { flows, seen } = plan;
      while (posts.length < SIZE) {
        // 有一条流空了，就不知道下一张该轮到谁，得先补上。手里已经有一些图时先交出去，下次再补。
        const dry = flows.filter((f) => !f.buf.length && !f.done);
        if (dry.length) { if (posts.length >= 8) break; await Promise.all(dry.map((f) => this.fill(f, plan, signal, errors))); continue; }
        const f = flows.reduce((a, b) => (b.buf.length && (!a || b.buf[0][0] > a.buf[0][0]) ? b : a), null);
        if (!f) break;
        const p = f.buf.shift()[1], twin = seen.get(keyOf(p));
        if (!twin) { seen.set(keyOf(p), p); posts.push(p); continue; }
        if (twin.site !== p.site) (twin.twins ||= []).push(p);
      }
      return { posts, more: flows.some((f) => f.buf.length || !f.done), errors: [...errors] };
    }
  };

  // ---------- 动作 ----------
  Object.assign(BM.act, {
    follow({ host, name, state, type }) {
      const clean = BM.subState(state), id = `${host}|${JSON.stringify(clean)}`;
      if (BM.subList().some((s) => s.id === id)) throw new Error('已关注，无需重复添加');
      const s = { id, host, name, type, state: clean };
      write((l) => [...l, s]);
      return BM.act.refreshSub(s); // 先存下最近的几张，打开关注页时马上能看到
    },
    // 返回删掉的那一条，撤销时交给 refollow 原样放回去，分组、排序和存下的图都不变。
    unfollow(id) {
      const at = BM.subList().findIndex((s) => s.id === id), sub = BM.subList()[at], kept = BM.kv.get(`f:${id}`);
      write((l) => l.filter((s) => s.id !== id));
      BM.kv.remove(`f:${id}`);
      return { at, sub, kept };
    },
    refollow({ at, sub, kept }) {
      if (!sub || BM.subList().some((s) => s.id === sub.id)) return; // 已经又关注上了
      BM.kv.set(kept);
      write((l) => [...l.slice(0, at), sub, ...l.slice(at)]);
    },
    // 放进分组 up（空的就是移出分组），排在 sibs 的第 n 位；不写 n 就不排，按名字的顺序走。
    moveSub(id, up, sibs, n) {
      const set = n == null ? {} : BM.posAt(sibs, id, n);
      write((l) => l.map((s) => (s.id === id ? { ...s, up, pos: set[id] } : s.id in set ? { ...s, pos: set[s.id] } : s)));
    },
    liftSubs(from, up) { write((l) => l.map((s) => (s.up === from ? { ...s, up, pos: undefined } : s))); },
    async openSub(id) {
      const s = BM.subList().find((x) => x.id === id), src = new BM.SiteSource(BM.siteOf(s.host), BM.http), state = BM.expand(s.state);
      BM.openTab(src.url(state, await src.plan(state), 1));
    },
    // 重新存一遍最近的几张。返回和原来的一不一样。
    async refreshSub(s) {
      const site = BM.siteOf(s.host), key = `f:${s.id}`, at = Date.now();
      if (!site) return false;
      let err = '', changed = false;
      try {
        const state = BM.expand(s.state), src = new BM.SiteSource(site, BM.http), plan = await src.plan(state), r = await src.page(plan, 1);
        if (!BM.subList().some((x) => x.id === s.id)) return false; // 取的时候已经取消关注了
        const test = BM.makeFilter(state, { localTags: plan.local, blacklist: BM.parseBlacklist(BM.settings.blacklist) });
        const posts = r.posts.filter((p) => !test(p)).slice(0, KEEP), old = BM.kv.get([key])[key] || [], ids = (l) => l.map((p) => p.id).join();
        // 之前有图、这次一张都没有，多半是站点抽风，留着旧的。
        if (posts.length || !old.length) { changed = ids(posts) !== ids(old); BM.kv.set({ [key]: posts.map((p, i) => ({ ...BM.packPost(p), partial: p.partial, guess: p.guess, savedAt: BM.whenOf(p) || at - i * 6e4 })) }); }
      } catch (e) { err = e.message; }
      write((l) => l.map((x) => (x.id === s.id ? { ...x, at, err } : x)));
      return changed;
    },
    // 同一个站一个一个来，不同的站同时进行。返回有没有哪个变了。
    async refreshSubs(subs, onStep) {
      const by = new Map();
      let n = 0, changed = false;
      for (const s of subs) by.has(s.host) ? by.get(s.host).push(s) : by.set(s.host, [s]);
      await Promise.all([...by.values()].map(async (l) => { for (const s of l) {
        if (BM.subList().some((x) => x.id === s.id) && (await BM.act.refreshSub(s))) changed = true;
        onStep?.(++n, subs.length);
      } }));
      return changed;
    },
  });
})();
