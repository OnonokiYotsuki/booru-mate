// 总控：状态 → 查询 → 抓取 → 本地筛选 → 图墙。站内页面和聚合页共用。
(() => {
  const BM = globalThis.BM, { h, icon } = BM;
  const AUTO_PAGES = 8; // 本地筛得太狠时，最多自动连翻几页就停下来问
  // 按下的这一次作废，连同松手后补发的点击。
  const mute = (e) => {
    const stop = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    stop(e);
    addEventListener('click', stop, { capture: true, once: true });
    addEventListener('pointerdown', () => removeEventListener('click', stop, true), { capture: true, once: true }); // 按下后拖走了，就没有点击
  };

  BM.App = class {
    constructor(o) {
      Object.assign(this, { site: null, canNative: false, canFollow: false, onUrl: () => {}, onNative: null, nativePosts: 0 }, o);
      this.state = o.state || BM.emptyState();
      this.reset();
      this.picked = new Set(); this.starred = new Set(); this.seen = new Set(); this.seenBefore = new Set(); this.expanded = new Set();
      this.ovHost = h('div');
      this.overlay = BM.shadow(this.ovHost);
      this.toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
      BM.say = (...a) => this.toast(...a);
      this.overlay.append(this.toasts);
      this.viewer = new BM.Viewer(this);
      this.grid = new BM.Grid(this);
      this.panel = new BM.Panel(this);
      this.learnedRatio = BM.debounce(() => (this.state.orient ? this.refilter() : 0), 300);
      this.searchSoon = BM.debounce(() => this.search(), 260);
      const retr = BM.debounce(() => { this.panel.sync(); this.panel.renderTags(this.visible); if (this.viewer.isOpen) this.viewer.renderSide(); }, 150);
      BM.onTr(retr);
      BM.onSubs(retr);
      BM.store.on('settings', (v) => { // 别的标签页改了设置
        const old = { ...BM.settings };
        Object.assign(BM.settings, v);
        if (['blacklist', 'blackMode', 'layout', 'cols', 'colsAt', 'seen', 'dedupe'].some((k) => old[k] !== BM.settings[k])) this.applyPref();
        this.panel.sync();
      });
      BM.store.on('presets', () => this.panel.renderPresets());
      BM.dl.onChange((ev) => this.dlPill(ev));
      // 给看图器里的标签行用，排除"只搜它"以外的行为差异
      this.tagApi = { app: this, state: this.state, addTag: (t) => { this.addTag(t); this.toast(t[0] === '-' ? `已排除 ${t.slice(1)}` : `已加入搜索 ${t}`); }, openTag: (t) => this.openTag(t), savePref: (p) => this.savePref(p), subHost: (t, p) => this.subHost(t, p), followTag: (...a) => this.followTag(...a) };
    }
    get native() { return this.canNative && BM.settings.layout === 'native'; }
    reset() { this.posts = []; this.links = new Map(); this.keys = new Set(); this.visible = []; this.page = 0; this.more = true; this.loading = false; this.stats = {}; this.waiting = []; this.lost = []; this.error = null; this.reveal = false; this.viewPage = 0; this.dry = 0; }

    // ---------- 状态 ----------
    setState(patch, { from } = {}) {
      const next = { ...this.state, ...patch };
      if (BM.sameState(next, this.state)) { this.panel.sync(); return; }
      const tagsChanged = JSON.stringify(next.tags) !== JSON.stringify(this.state.tags);
      this.state = next;
      this.tagApi.state = next;
      if (BM.settings.sticky && !tagsChanged && !this.plain) this.savePref({ stickyState: this.toKeep() }, true);
      this.panel.sync();
      if (from === 'url') return;
      tagsChanged ? this.search() : this.searchSoon();
    }
    filtersOnly() { const c = BM.compact(this.state); delete c.tags; return c; }
    toKeep() { const c = this.filtersOnly(); if (c.order === 'oldest') delete c.order; return c; } // 「保持筛选」会带到各个站，只有收藏页认得的排序不带
    parse(text) { return (this.site ? BM.engineOf(this.site) : BM.engines.danbooru).parse(text); }
    addTag(t) {
      const name = t.replace(/^[-~]/, ''), rest = this.state.tags.filter((x) => x.replace(/^[-~]/, '') !== name);
      this.setState({ tags: this.state.tags.includes(t) ? this.state.tags : [...rest, t] });
    }
    jumpTag(t) { this.setState({ tags: [t] }); scrollTo({ top: 0 }); }
    async openTag(t) {
      if (!this.site) return this.jumpTag(t);
      const s = { ...this.state, tags: [t] };
      BM.openTab(this.source.url(s, await this.source.plan(s), 1));
    }
    async jump(site) {
      const src = new BM.SiteSource(site, BM.http);
      BM.openTab(BM.buildListUrl(site, this.state, await src.plan(this.state)));
    }
    describe(s) { return BM.describe(s); }

    // ---------- 设置 ----------
    async savePref(p, quiet) {
      if ('seen' in p) p = { logViews: BM.settings.logViews, ...p }; // 一起存下，和旧版本选的「不标记」区分开
      await BM.saveSettings(p);
      if (p.seen === 'hide') { this.seenBefore = new Set(this.seen); this.reveal = false; } // 手动选了「隐藏」：已经变淡的也一起隐藏，之后新看的仍先变淡
      if (quiet) return;
      if ('limit' in p) { this.search(true); }
      else this.applyPref();
      this.panel.sync();
      if ('pinned' in p) this.panel.renderPinned();
    }
    applyPref() {
      const native = BM.settings.layout === 'native' && this.canNative;
      const draw = () => { if (!native) { this.grid.cards.clear(); this.grid.render([], true); } this.refilter(); };
      if (native === this.wasNative) return this.keepPlace(draw);
      this.wasNative = native;
      this.trim();
      this.onLayout?.(native);
      draw();
    }

    // ---------- 查询 ----------
    // silent：首次载入和前进后退时用，不改网址也不滚动。
    async search(force, startPage = 1, { silent } = {}) {
      const ask = (this.ask = (this.ask || 0) + 1);
      let plan;
      try { plan = await this.source.plan(this.state); } catch (e) { return this.fail(e); }
      if (ask !== this.ask) return;
      const same = !force && this.plan && plan.key === this.plan.key && !plan.random && this.page > 0;
      const native = this.canNative && BM.settings.layout === 'native';
      this.plan = same ? Object.assign(this.plan, { local: plan.local, cutoff: plan.cutoff, state: plan.state }) : plan;
      if (!silent) this.onUrl(this.state, this.plan, startPage);
      this.panel.sync();
      if (native && !same && !silent) return this.onNativeSearch(this.state, plan);
      this.remember();
      if (same) return this.refilter(); // 只动了本地条件：不发请求，立刻出结果。正在翻的页也不作废
      const seq = (this.seq = (this.seq || 0) + 1);
      this.plan.onLate = () => seq === this.seq && !this.loading && this.loadMore();
      this.abort?.abort();
      this.abort = new AbortController();
      this.reset();
      this.page = startPage - 1;
      this.expanded.clear();
      this.picked.clear();
      this.setPicking(false);
      this.grid.wall.classList.add('stale');
      if (!silent) { const top = this.grid.host.getBoundingClientRect().top; if (top < 0) scrollBy({ top: top - 8 }); }
      if (this.quick) await this.showQuick();
      await this.loadMore();
      this.booted = true;
    }
    // 数据还没到：先用列表页上现成的图排好，到了原地换成完整的。
    async showQuick() {
      const posts = this.quick;
      this.quick = null;
      if (!posts.length) return;
      this.loading = true;
      this.posts = posts;
      await this.loadMarks(posts);
      await this.compare(posts, 300); // 重复的先叠好再亮出来，图也正好取到了
      this.refilter();
      this.panel.renderTags(this.visible);
      this.loading = false;
      if (this.visible.length) this.onFirst?.();
    }
    async loadMore() {
      if (this.loading || !this.more) return this.pending;
      return (this.pending = this.fetchPages());
    }
    async fetchPages() {
      const seq = this.seq, signal = this.abort?.signal, quick = this.posts[0]?.quick && this.posts, before = quick ? 0 : this.visible.length;
      this.loading = true; this.error = null; this.paused = false;
      this.renderTail();
      this.grid.status();
      const deny = BM.settings.layout === 'native' && this.canNative;
      try {
        for (let i = 0; i < AUTO_PAGES; i++) {
          const r = await this.source.page(this.plan, this.page + 1, signal);
          if (seq !== this.seq) return;
          if (!r.late) this.page++; // 迟到的站补交的图，不算新的一页
          this.waiting = r.waiting || [];
          this.lost.push(...(r.lost || []));
          const fresh = r.posts.filter((p) => !this.keys.has(p.key) && this.keys.add(p.key));
          for (const p of fresh) p._page = this.page;
          if (quick && this.posts === quick) { // 比例沿用先排的那份，差一两个像素也会让图换列
            for (const q of quick) { const p = fresh.find((x) => x.key === q.key); if (p) p.box = q.ratio; }
            this.posts = [];
            this.links = new Map();
          }
          this.posts.push(...fresh);
          // 随机排序每次重新抽，有的站（yande.re）一次可能一张都不给，连空 4 次才算到底。
          this.dry = fresh.length ? 0 : this.dry + 1;
          this.more = this.plan.random ? !r.done && this.dry < 4 : r.more;
          for (const e of r.errors) this.toast(e, true);
          await this.loadMarks(fresh);
          // 先排好的图还摆着，多等一会儿也看不出来；其他时候先出图，比完再叠。
          await this.compare(fresh, this.grid.list[0]?.quick ? 1500 : this.onFirst ? 400 : 0);
          if (seq !== this.seq) return;
          this.loading = true;
          this.grid.wall.classList.remove('stale');
          this.refilter();
          if (this.visible.length) this.onFirst?.();
          if (!this.more || deny || r.late || this.visible.length - before >= 8) break;
          if (i === AUTO_PAGES - 1) this.paused = true;
        }
      } catch (e) {
        if (e.name === 'AbortError' || seq !== this.seq) return;
        this.error = e;
      } finally {
        if (seq === this.seq) {
          this.loading = false;
          this.grid.wall.classList.remove('stale');
          this.renderTail();
          this.grid.status();
          this.panel.renderTags(this.visible);
          this.grid.render(this.visible);
          if (this.plan.hasLate?.()) setTimeout(this.plan.onLate);
          else if (this.grid.near && BM.settings.infinite && !this.error && !this.paused && this.more && !deny) setTimeout(() => seq === this.seq && this.grid.near && this.loadMore(), 150);
        }
      }
    }
    onTail() { if (this.page && BM.settings.infinite && !this.loading && this.more && !this.error && !this.paused && !(this.canNative && BM.settings.layout === 'native')) this.loadMore(); }
    fail(e) { this.error = e; this.loading = false; this.renderTail(); }

    refilter() {
      if (!this.plan) return;
      const S = BM.settings, native = this.canNative && S.layout === 'native';
      const black = BM.parseBlacklist(S.blacklist), blur = S.blackMode === 'blur';
      const seen = S.seen === 'hide' && !this.noSeen ? this.seenBefore : null;
      const test = BM.makeFilter(this.state, { localTags: this.plan.local, when: this.source.when });
      const stats = { black: 0, cond: 0, seen: 0, dup: 0 };
      let out = [];
      for (const p of this.posts) {
        p.blur = false;
        const b = black.length && black.some((r) => BM.matchAll(r, p));
        const why = b && !blur ? 'black' : seen?.has(p.key) ? 'seen' : test(p);
        if (b) p.blur = true;
        if (why) { stats[why]++; if (!this.reveal) continue; p.blur ||= why === 'black'; }
        out.push(p);
      }
      if (S.dedupe && !native && !this.plain) { const r = BM.stackPosts(out, this.expanded, BM.linkSame(this.posts, this.links)); out = r.out; stats.dup = r.folded; } // 原站布局里没地方放「叠」，不动它
      else for (const p of out) p.stack = null;
      this.visible = out; this.stats = stats;
      if (native) this.onNative?.(this.posts, new Set(out.map((p) => p.id)), this);
      else this.grid.render(out);
      this.grid.status();
      if (this.viewer.isOpen) this.viewer.renderPile();
      if (!this.loading) { this.renderTail(); this.panel.renderTags(out); }
    }
    toggleReveal() { this.reveal = !this.reveal; this.refilter(); }
    expandStack(p) { if (!this.expanded.delete(p.key)) this.expanded.add(p.key); this.refilter(); }
    // 工具栏上的「隐藏看过」：在隐藏和原来的样子（淡化或不标记）之间来回切。
    async toggleSeen() {
      const now = BM.settings.seen, on = now !== 'hide';
      if (on) this.seenWas = now;
      await this.savePref({ seen: on ? 'hide' : this.seenWas || 'dim' }, true);
      this.keepPlace(() => this.refilter());
      this.panel.sync();
    }
    // 图墙增减以后，屏幕上还在的第一张留在原来的高度；一张都不在了，就接到后面离得最近的那张。
    keepPlace(run) {
      const { grid } = this, old = this.visible, edge = grid.bar.offsetHeight + 6;
      if (this.native || grid.wall.getBoundingClientRect().top >= 0) return run(); // 还没往下翻
      const seen = old.map((p) => [p, grid.topOf(p)]).filter(([p, y]) => y < innerHeight && y + grid.cards.get(p.key).offsetHeight > edge);
      run();
      const now = new Set(this.visible), stay = seen.find(([p]) => now.has(p));
      if (stay) return scrollBy(0, grid.topOf(stay[0]) - stay[1]);
      const i = old.indexOf(seen[0]?.[0]), next = old.slice(Math.max(0, i)).find((p) => now.has(p)) || this.visible[this.visible.length - 1];
      if (next) scrollBy(0, grid.topOf(next) - edge);
    }
    async toggleDedupe() {
      const on = !BM.settings.dedupe;
      this.savePref({ dedupe: on }, true);
      this.expanded.clear();
      this.refilter();
      if (on) await this.compare(this.posts, 0, true);
    }
    // 取画面来认重复的图。最多等 ms 毫秒就先显示，比完再叠。已经滚进屏幕里的图不再动（all 除外），免得正看着突然挪位。
    async compare(fresh, ms, all) {
      if (!BM.settings.dedupe || this.native || this.plain) return;
      const seq = this.seq;
      let late = false;
      const done = BM.getLooks(this.posts, fresh).then((got) => {
        if (seq !== this.seq) return;
        const still = late && !all && scrollY > 300, mine = new Set(fresh);
        for (const [p, l] of got) p.look = still && mine.has(p) && this.grid.topOf(p) < innerHeight ? null : l;
        BM.linkSame(this.posts, this.links, got.keys());
        if (late && got.size) this.refilter();
      });
      await Promise.race([done, BM.sleep(ms)]);
      late = true;
    }

    renderTail() {
      const g = this.grid, btn = (label, fn) => h('button', { type: 'button', onclick: fn }, label);
      if (this.error) {
        const e = this.error, acts = [btn('重试', () => { this.error = null; this.loadMore(); })];
        if (e.timeout && !this.state.ageN) acts.unshift(btn('仅搜最近一年', () => this.setState({ ageN: 1, ageU: 'y' })), btn('仅搜最近一个月', () => this.setState({ ageN: 1, ageU: 'm' })));
        return g.setTail(h('div', { class: 'err' }, e.message || '网络请求失败'), h('div', { class: 'set' }, acts));
      }
      if (this.loading && this.posts[0]?.quick) return g.setTail();
      if (this.loading) return g.setTail(h('div', { class: 'spin', 'aria-label': '加载中' }), this.page > 0 && h('div', {}, `正在加载第 ${this.page + 1} 页`));
      if (this.paused) return g.setTail(h('div', {}, `已检查 ${this.posts.length} 张，符合条件的较少`), btn('继续加载', () => this.loadMore()));
      const hidden = Object.values(this.stats).reduce((a, b) => a + b, 0);
      if (!this.visible.length) {
        return g.setTail(h('div', { class: 'empty' }, hidden ? `${hidden} 张结果均已被过滤` : this.tip?.() || (this.lost.length && this.lost.length === this.source.sites.length ? '所选站点均未返回结果' : '没有符合条件的图片')), hidden ? btn('显示已过滤的图片', () => this.toggleReveal()) : null,
          this.state.tags.length > 1 && btn(`移除标签「${this.state.tags.at(-1)}」`, () => this.setState({ tags: this.state.tags.slice(0, -1) })), BM.compact(this.filtersOnly()) && Object.keys(this.filtersOnly()).length ? btn('清空筛选', () => this.setState({ ...BM.emptyState(), tags: this.state.tags })) : null);
      }
      g.setTail(this.more ? (BM.settings.infinite ? null : btn('加载下一页', () => this.loadMore())) : h('div', {}, '已全部加载'));
    }

    remember() {
      if (!this.state.tags.length || !(this.site || this.source instanceof BM.MultiSource)) return; // 收藏、关注、观看历史里的搜索不记
      BM.store.get('history', []).then((l) => BM.store.set('history', [BM.compact(this.state), ...l.filter((x) => JSON.stringify(x.tags) !== JSON.stringify(this.state.tags))].slice(0, 30)));
    }

    // ---------- 看过 / 收藏 标记 ----------
    async loadMarks(posts) {
      const got = BM.kv.get(posts.map((p) => `c:${p.key}`));
      // seenBefore 只算打开这一页之前看过的：选了「隐藏」时，刚看完的图先变淡，刷新网页后才隐藏。
      for (const k of BM.seenAmong(posts)) if (!this.seen.has(k)) { this.seen.add(k); this.seenBefore.add(k); }
      for (const p of posts) if (got[`c:${p.key}`]) this.starred.add(p.key);
    }
    isSeen(p) { return this.seen.has(p.key); }
    // noSeen：收藏和观看历史里的图本来就多半看过，「看过」的淡化、隐藏在这两页都不起效。
    faded(p) { return BM.settings.seen !== 'off' && !this.noSeen && this.isSeen(p); }
    // plain 是观看历史页：不去重；在里面翻看也不算新看的，不然时间就乱了。
    logView(p) { if (BM.settings.logViews && !this.plain) BM.act.view(p); }
    markSeen(p) {
      this.logView(p);
      if ((BM.settings.seen === 'off' && !BM.settings.logViews) || this.plain || this.isSeen(p)) return; // 不标记也记下，改回淡化时还认得
      this.fade([p]);
    }
    canFade(posts) { return BM.settings.seen !== 'off' && !this.noSeen && posts.some((p) => !this.isSeen(p)); }
    // 标成看过，不记进观看历史。
    fade(posts) {
      for (const p of posts) if (!this.isSeen(p)) { this.seen.add(p.key); BM.act.seen(p.site, p.id); this.grid.refresh(p); } // 当场变淡
      if (this.native) this.onNative?.(this.posts, new Set(this.visible.map((x) => x.id)), this);
    }
    allStarred(posts) { return posts.length > 0 && posts.every((p) => this.starred.has(p.key)); }
    // 有没收藏的就收藏它们，已经收藏的不动；全都收藏过了才是取消。
    async star(posts) {
      if (this.allStarred(posts)) return this.unstar(posts);
      const fresh = posts.filter((p) => !this.starred.has(p.key));
      try {
        for (const p of fresh) if (p.partial) await this.source.resolve(p);
        BM.act.star(true, fresh.map(BM.packPost));
      } catch (e) { return this.toast(e.message, true); }
      this.markStar(fresh, true);
      this.toast(fresh.length > 1 ? `已收藏 ${fresh.length} 张` : '已收藏', false, 'star');
      this.syncFav(fresh, true);
    }
    unstar(posts) {
      const old = BM.act.star(false, posts);
      this.markStar(posts, false);
      this.syncFav(posts, false);
      const back = this.onUnstar?.(posts);
      this.toast(`已取消收藏${posts.length > 1 ? ` ${posts.length} 张` : ''}`, false, '', { label: '撤销', run: () => {
        BM.act.unstarred(old);
        this.markStar(posts, true);
        this.syncFav(posts, true);
        back?.();
        this.toast(posts.length > 1 ? `已恢复 ${posts.length} 张收藏` : '已恢复收藏');
      } });
    }
    markStar(posts, on) {
      for (const p of posts) { on ? this.starred.add(p.key) : this.starred.delete(p.key); this.grid.refresh(p); }
      this.pickBar(); // 「收藏」和「取消收藏」要跟着换
      if (this.viewer.isOpen) this.viewer.renderSide();
      this.onStar?.();
    }
    // 站内收藏在后台跟着加、跟着取消，没办成才提示。没登录的只说一次，免得每收藏一张都弹。
    async syncFav(posts, on) {
      const r = await BM.sendFav(posts, on);
      if (r?.fail) return this.toast(`${r.fail > 1 ? `${r.fail} 张` : ''}${on ? '未能加入' : '未能移出'}站内收藏：${r.why}`, true);
      if (!r?.login || !on || this.toldLogin || !posts.some((p) => this.starred.has(p.key))) return;
      this.toldLogin = true;
      this.toast(`未登录 ${r.site.short}，仅收藏到本地`, false, 'star');
    }

    async openSource(p) {
      try { if (p.partial) await this.source.resolve(p); } catch (e) { return this.toast(e.message, true); }
      this.grid.refresh(p);
      const url = BM.sourceUrl(p.source);
      url ? BM.openTab(url) : this.toast(p.source ? `来源不是网址：${p.source}` : '未填写来源');
    }

    // ---------- 下载 ----------
    async download(posts, zip) {
      const items = [];
      let bad = 0, n = 0;
      for (const p of posts) {
        n++;
        if (p.partial || !p.file || (!p.byType?.artist && /\{artist\}/.test(BM.settings.nameTpl))) {
          if (posts.length > 1) this.toast(`正在获取原图地址 ${n} / ${posts.length}`, false, 'dl');
          try { await this.source.resolve(p); } catch {}
        }
        const url = p.file || p.sample;
        if (!url) { bad++; continue; }
        items.push({ url, filename: BM.fileName(p, BM.settings.nameTpl), tags: BM.settings.sidecar ? p.tags.join(', ') : null });
      }
      if (items.length > 1 && !zip && !BM.dlFolders() && !(await BM.store.get('dlHint', 0))) { BM.store.set('dlHint', 1); this.toast('浏览器询问是否允许下载多个文件时，请选择「允许」', true); }
      if (items.length) BM.dl.add(items, zip);
      if (!items.length || bad) this.toast(items.length ? `${bad} 张无法获取原图，已跳过` : '无法获取原图地址，可能需要登录', true, 'dl');
      else BM.drop(this.toasts.querySelector('[data-slot=dl]'));
    }
    // 左下角的进度条：下完自己消失，有失败的留着等重试。
    dlPill(ev) {
      if (ev?.error) return this.toast(ev.error, true);
      if (ev?.finished) this.toast(`下载完成，共 ${ev.finished} 张`);
      const s = BM.dl.state, b = (t, fn) => h('button', { type: 'button', onclick: fn }, t);
      BM.drop(this.pill); this.pill = null;
      if (!s.waiting && !s.fail) return;
      this.pill = h('div', { class: 'pill', role: 'status' },
        s.waiting ? [h('div', { class: 'spin' }), ev?.zipping ? '正在打包…' : `正在下载 ${s.done} / ${s.total}`, s.waiting > 3 && b('停止', () => BM.dl.cancel())] : [`${s.fail} 张下载失败：${s.why}`, b('重试', () => BM.dl.retry()), b('关闭', () => BM.dl.drop())]);
      this.overlay.append(this.pill);
    }

    // ---------- 多选 ----------
    setPicking(on) {
      this.picking = on;
      if (!on) this.picked.clear();
      this.grid.wall.classList.toggle('picking', on);
      this.grid.refreshAll(); this.grid.status(); this.pickBar();
    }
    pick(p) { this.picked.has(p.key) ? this.picked.delete(p.key) : this.picked.add(p.key); this.afterPick(); this.grid.refresh(p); }
    pickMany(list) { for (const p of list) this.picked.add(p.key); this.afterPick(); this.grid.refreshAll(); }
    afterPick() { if (!this.picking) { this.picking = true; this.grid.wall.classList.add('picking'); this.grid.status(); } this.pickBar(); }
    pickBar() {
      BM.drop(this.bar); this.bar = null;
      if (!this.picking) return;
      const get = () => this.visible.filter((p) => this.picked.has(p.key)), n = get().length;
      const b = (ic, label, fn) => h('button', { type: 'button', disabled: !n && fn !== all, onclick: fn }, ic && icon(ic, 15), label);
      const all = () => (n === this.visible.length ? (this.picked.clear(), this.grid.refreshAll(), this.pickBar()) : this.pickMany(this.visible));
      const zip = b('down', '打包 zip', () => this.download(get(), true)), one = b(BM.dlFolders() ? 'down' : null, '逐张下载', () => this.download(get()));
      this.bar = h('div', { class: 'pickbar' }, h('b', {}, n ? `已选 ${n} 张` : '点击图片选择，按住 Shift 连选'), b(null, n && n === this.visible.length ? '全不选' : '全选', all),
        ...(BM.dlFolders() ? [one, zip] : [zip, one]), b('star', this.allStarred(get()) ? '取消收藏' : '收藏', () => this.star(get())), this.moveTo && b('folder', '移到分组', (e) => this.moveTo(get(), e.currentTarget)), b('copy', '复制链接', () => this.copy(get().map((p) => p.url).join('\n'))),
        h('button', { type: 'button', 'aria-label': '退出多选', onclick: () => this.setPicking(false) }, icon('close', 15)));
      this.overlay.append(this.bar);
    }

    // ---------- 杂项 ----------
    open(p) { this.viewer.open(p); }
    slideshow() { if (!this.visible.length) return this.toast('没有可放映的图片', true); this.viewer.open((!this.noSeen && this.visible.find((p) => !this.isSeen(p))) || this.visible[0]); this.viewer.startSlide(); }
    viewerClosed(p) {
      const c = this.grid.cards.get(p.key);
      this.grid.refreshAll();
      if (c?.isConnected) { const r = c.getBoundingClientRect(); if (r.bottom < 60 || r.top > innerHeight - 60) c.scrollIntoView({ block: 'center' }); }
    }
    // ---------- 关注 ----------
    // 关注图墙上方的整个搜索
    follow() {
      const state = BM.subState(this.state);
      if (!Object.keys(state).length) return this.toast('请先搜索画师、作品或标签', true);
      const t = state.tags?.length === 1 ? state.tags[0] : '', type = t && BM.canFollow(BM.typeOf(t)) ? BM.typeOf(t) : 'search';
      this.subscribe({ host: this.site.host, name: this.describe(BM.expand(state)), type, state });
    }
    subscribe(o) {
      try { BM.act.follow(o); } catch (e) { return this.toast(e.message, true); }
      this.toast(`已关注「${o.name}」`);
    }
    // after：名单变了以后还要做什么，取消和撤销时都会调用
    unfollow(sub, name, after) {
      const old = BM.act.unfollow(sub.id);
      after?.();
      this.toast(`已取消关注「${name}」`, false, '', { label: '撤销', run: () => { BM.act.refollow(old); after?.(); this.toast(`已恢复关注「${name}」`); } });
    }
    // 聚合页没有单一站点，就用图所在的站。
    subHost(t, post) { return post?.site || this.site?.host || this.visible.find((p) => p.tagSet.has(t))?.site; }
    // 标签旁的关注按钮：没订就订，订了就取消。正开着筛选时，问一下要不要一起带上。
    followTag(anchor, t, type, post) {
      const host = this.subHost(t, post), old = BM.subOf(host, t), name = BM.tr(t) || t.replace(/_/g, ' ');
      if (!host) return;
      if (old) return this.unfollow(old, name);
      const f = BM.subState(this.filtersOnly()), go = (extra) => this.subscribe({ host, name: Object.keys(extra).length ? this.describe(BM.expand({ ...extra, tags: [t] })) : name, type, state: { ...extra, tags: [t] } });
      if (!Object.keys(f).length) return go({});
      this.menu(anchor, [{ label: `关注「${name}」的全部作品`, run: () => go({}) }, { label: `仅关注符合筛选条件的：${this.describe(BM.expand(f))}`, run: () => go(f) }]);
    }
    // 加进黑名单，或者移出来。
    block(t, on) {
      const set = (v) => this.savePref({ blacklist: BM.setBlock(BM.settings.blacklist, t, v) }), name = BM.tr(t) || t.replace(/_/g, ' ');
      set(on);
      this.toast(on ? `已将「${name}」加入黑名单` : `已将「${name}」移出黑名单`, false, 'block', { label: '撤销', run: () => set(!on) });
    }
    askPage(anchor) {
      const i = h('input', { type: 'text', inputmode: 'numeric', placeholder: '页码，回车跳转' });
      i.addEventListener('keydown', (e) => { const n = parseInt(i.value); if (e.key === 'Enter' && n > 0) { this.closeMenu(); this.search(true, n); } if (e.key === 'Escape') this.closeMenu(); });
      this.menu(anchor, [], i);
      i.focus();
    }
    // 多站搜索时有的站没给结果：说明原因，可以打开那个站去验证或登录。
    askLost(anchor) {
      this.menu(anchor, [...this.lost.map(({ site }) => ({ label: `打开 ${site.short}`, href: site.base })), { label: '重新搜索', run: () => this.search(true) }],
        this.lost.map(({ site, why }) => h('p', { class: 'ask' }, `${site.short}：${why}`)));
    }
    copy(t) {
      navigator.clipboard.writeText(t).catch(() => { if (typeof GM_setClipboard !== 'function') throw 0; GM_setClipboard(t); }).then(() => this.toast('已复制'), () => this.toast('无法写入剪贴板', true));
    }
    // act：提示里带的按钮 {label, run}，比如「撤销」，这种提示多留一会儿。
    // acts 是一个或几个按钮；带 stay 的点了以后提示还留着。
    toast(t, bad, slot, acts) {
      const old = slot && this.toasts.querySelector(`[data-slot=${slot}]`);
      const el = h('div', { class: `toast${bad ? ' bad' : ''}`, dataset: slot ? { slot } : {} }, t, [].concat(acts || []).map((act) => h('button', { type: 'button', onclick: () => { if (!act.stay) BM.drop(el); act.run(); } }, act.label)));
      old ? old.replaceWith(el) : this.toasts.append(el);
      this.overlay.append(this.toasts);
      while (this.toasts.children.length > 3) BM.drop(this.toasts.firstChild);
      const ms = acts ? 8000 : bad ? 5000 : 2400;
      // 有按钮的，切到别的标签页时先不收，回来再计时
      const end = () => (acts && document.hidden ? document.addEventListener('visibilitychange', () => setTimeout(end, ms), { once: true }) : BM.drop(el));
      setTimeout(end, ms);
    }
    // 右键菜单：在鼠标的位置弹出。get 返回菜单项。
    menuAt(e, get) {
      if (!BM.ownsMenu(e)) return;
      e.preventDefault(); e.stopPropagation();
      const at = { x: e.clientX, y: e.clientY };
      this.menu(at, get(at));
    }
    // anchor 是按钮，或者鼠标的位置 {x, y}。
    // items：{label, run} 或 {label, href}，还可以有 icon、key（快捷键）、sub（下一级的 items）；{head} 是一行说明，'-' 是分隔线，空的跳过。
    menu(anchor, items, extra) {
      this.closeMenu();
      const point = !anchor.getBoundingClientRect, r = point ? { left: anchor.x, top: anchor.y, bottom: anchor.y } : anchor.getBoundingClientRect(), gap = point ? 0 : 4, W = document.documentElement.clientWidth || innerWidth; // 不算滚动条
      const off = new AbortController(), on = (type, fn) => addEventListener(type, fn, { capture: true, signal: off.signal });
      let fly = null, timer;
      const open = (it, row) => { // 展开 it 的下一级；it 没有下一级就只是收起
        clearTimeout(timer);
        if (fly?.it === it) return;
        if (fly) { BM.drop(fly.el); fly.row.classList.remove('on'); fly = null; }
        if (!it.sub) return;
        const el = h('div', { class: 'menu', onmouseenter: () => clearTimeout(timer) }, draw(it.sub)), a = m.getBoundingClientRect(), b = row.getBoundingClientRect();
        fly = { it, row, el };
        row.classList.add('on');
        m.append(el); // 放在 m 里面，点它就不算点外面
        el.style.left = Math.max(6, a.right + el.offsetWidth > W - 6 ? a.left - el.offsetWidth + 3 : a.right - 3) + 'px';
        el.style.top = Math.max(6, Math.min(b.top - 5, innerHeight - el.offsetHeight - 6)) + 'px';
      };
      const draw = (list, top) => {
        const l = list.filter(Boolean).filter((it, i, a) => it !== '-' || (i && a[i + 1] && a[i + 1] !== '-')); // 首尾和连着的分隔线不要
        return l.map((it) => {
          if (it === '-') return h('hr');
          if (it.head) return h('p', { class: 'ask' }, it.head);
          const kids = [it.icon && icon(it.icon, 15), h('span', {}, it.label), it.key && h('kbd', {}, it.key), it.sub && icon('right', 13)];
          const hover = top && { onmouseenter: (e) => { const row = e.currentTarget; clearTimeout(timer); timer = setTimeout(() => open(it, row), 120); } };
          if (it.href) return h('a', { href: it.href, target: '_blank', rel: 'noopener noreferrer', onclick: () => this.closeMenu(), ...hover }, kids);
          return h('button', { type: 'button', 'aria-haspopup': it.sub ? 'menu' : null, onclick: (e) => { if (it.sub) return open(it, e.currentTarget); this.closeMenu(); it.run(); }, ...hover }, kids);
        });
      };
      const m = h('div', { class: 'menu' }, extra, draw(items, true));
      this.overlay.append(m);
      const H = m.offsetHeight, down = r.bottom + gap, up = r.top - gap - H;
      m.style.left = Math.max(6, Math.min(r.left, W - m.offsetWidth - 8)) + 'px';
      m.style.top = Math.max(6, down + H <= innerHeight ? down : up >= 6 || !point ? up : innerHeight - H - 6) + 'px';
      this._menu = m;
      this._off = () => { clearTimeout(timer); off.abort(); };
      const inside = (e) => e.composedPath().includes(m);
      on('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.closeMenu(); } });
      setTimeout(() => this._menu === m && on('pointerdown', (e) => {
        if (inside(e)) return;
        this.closeMenu();
        if (point && !e.button) mute(e); // 右键菜单铺在图上，点旁边只是收起菜单，不能顺带打开底下的图
      }));
      if (!point) return;
      on('wheel', (e) => { if (!inside(e)) this.closeMenu(); });
      m.addEventListener('contextmenu', (e) => { if (!e.target.closest('a')) e.preventDefault(); }); // 链接上留着浏览器的菜单
    }
    closeMenu() { if (!this._menu) return false; BM.drop(this._menu); this._menu = null; this._off(); return true; }

    // 侧栏放不下面板时，把整个面板挪进左侧抽屉；关掉再放回原位。
    toggleDrawer(focus) {
      if (this.drawer) { this.home.replaceWith(this.panel.host); BM.drop(this.drawer); BM.drop(this.scrim); this.drawer = null; this.trim(); setTimeout(() => this.markPanel?.(), 100); return; }
      this.home = h('div', { style: { height: this.panel.host.offsetHeight + 'px' } });
      if (this.panel.host.isConnected) this.panel.host.replaceWith(this.home);
      this.scrim = h('div', { class: 'scrim', onclick: () => this.toggleDrawer() });
      this.drawer = h('div', { class: 'drawer' }, this.panel.host);
      this.overlay.append(this.scrim, this.drawer);
      this.trim();
      this.drawer.addEventListener('keydown', (e) => e.key === 'Escape' && this.toggleDrawer());
      if (focus) this.panel.search.input.focus();
    }
    // brief（聚合页）：窄屏上面板只留搜索框，其余的点「筛选」在抽屉里看，免得把图挤到好几屏以下。
    // stick（图站页面）：面板跟着屏幕走。原站布局下面还有站点自己的标签栏，跟着走会盖住它。
    trim() {
      const { host } = this.panel;
      host.toggleAttribute('data-brief', !!this.brief && !this.drawer);
      host.toggleAttribute('data-stick', !this.brief && !this.native && !this.drawer);
    }
    watchPanel() {
      const small = matchMedia('(max-width:820px)');
      let seen = false;
      const mark = this.markPanel = () => { if (!this.drawer) this.grid.fBtn.hidden = seen && !(this.brief && small.matches); };
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; mark(); }).observe(this.panel.host);
      small.addEventListener('change', mark);
      this.trim();
      // 滚动时记下看到第几页，写回网址，刷新后回到附近。
      addEventListener('scroll', BM.debounce(() => {
        if (!this.visible.length || this.viewer.isOpen) return;
        // 多试几个点：一个点可能正好落在图和图的缝隙里。
        const r = this.grid.host.getBoundingClientRect();
        let p;
        for (const [fx, y] of [[0.5, 160], [0.45, 190], [0.3, 240], [0.7, 300]]) if ((p = this.grid.root.elementFromPoint(r.left + r.width * fx, Math.min(innerHeight - 5, y))?.closest?.('.card')?._post)) { this.grid.pin(p, Math.min(innerHeight - 5, y)); break; }
        if (p?._page && p._page !== this.viewPage) { this.viewPage = p._page; this.grid.status(); this.onUrl(this.state, this.plan, p._page, true); }
      }, 250), { passive: true });
    }
  };
})();
