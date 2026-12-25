// 看图器：先显示预览再换原图，滚轮缩放，键盘操作，右侧信息和标签。
(() => {
  const BM = globalThis.BM, { h, icon } = BM;
  const REVERSE = [['SauceNAO', 'https://saucenao.com/search.php?url='], ['IQDB', 'https://iqdb.org/?url='], ['ascii2d', 'https://ascii2d.net/search/url/'], ['Google Lens', 'https://lens.google.com/uploadbyurl?url=']];
  BM.reverseLinks = (p) => {
    const u = p.thumbs[p.thumbs.length - 1]?.url || p.sample || p.file;
    return u ? REVERSE.map(([n, b]) => ({ label: n, href: b + encodeURIComponent(u) })) : [];
  };
  const HELP = [['← →', '上一张 / 下一张'], ['↑ ↓', '切换叠图'], ['滚轮', '缩放'], ['拖动', '移动'], ['双击', '适应窗口 / 原始大小'], ['W', '适应宽度'], ['D', '下载原图'], ['S', '收藏'], ['O', '打开原站页面'], ['空格', '自动放映'], ['I', '显示或隐藏信息栏'], ['N', '显示或隐藏译注'], ['右键', '打开菜单，按住 Shift 为浏览器菜单'], ['Esc', '关闭']];

  BM.Viewer = class {
    constructor(app) { this.app = app; this.volume = 0.5; }
    get isOpen() { return !!this.el; }
    get narrow() { return innerWidth <= 760; } // 窄屏上信息栏盖在图上面

    open(post, list) {
      this.fixed = list || null; // 单图页没有列表
      if (!this.el) this.mount();
      this.show(post);
    }
    mount() {
      this.stage = h('div', { class: 'stage' });
      this.hud = h('div', { class: 'hud' });
      this.strip = h('div', { class: 'pile', role: 'group', 'aria-label': '叠图', hidden: true });
      this.piled = '';
      this.side = h('aside', { class: 'side', hidden: !BM.settings.infoPane || this.narrow });
      const tb = (ic, t, fn) => h('button', { type: 'button', title: t, 'aria-label': t, onclick: fn }, icon(ic, 17));
      this.playBtn = tb('play', '自动放映（空格）', () => this.toggleSlide());
      this.swapBtn = tb('swap', '', () => { this.app.savePref({ infoLeft: !BM.settings.infoLeft }, true); this.placeSide(); });
      this.tools = h('div', { class: 'tools' }, this.playBtn, tb('info', '信息栏（I）', () => this.toggleSide()), tb('close', '关闭（Esc）', () => this.close()));
      this.prev = h('button', { class: 'nav prev', type: 'button', 'aria-label': '上一张', onclick: () => this.go(-1) }, icon('left', 34));
      this.next = h('button', { class: 'nav next', type: 'button', 'aria-label': '下一张', onclick: () => this.go(1) }, icon('right', 34));
      this.el = h('div', { class: 'vw', role: 'dialog', 'aria-label': '看图器' }, this.stage, this.side);
      this.placeSide();
      this.app.overlay.append(this.el);
      this.lastFocus = document.activeElement;
      this.key = (e) => this.onKey(e);
      // 捕获阶段拦下按键，站点自己的快捷键（如翻页）就不会同时触发。
      addEventListener('keydown', this.key, true);
      this.overflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      this.bindStage();
      this.ro = new ResizeObserver(() => this.fit());
      this.ro.observe(this.stage);
      this.holdBack();
    }
    // 触屏上打开看图器时多记一条浏览记录，按「返回」就是关掉看图器，不会离开网页。用别的办法关掉时，把这一条退回去。
    holdBack() {
      if (this.held || !(this.narrow || matchMedia('(hover:none)').matches)) return;
      const was = history.scrollRestoration, { state } = this.app;
      history.scrollRestoration = 'manual'; // 退回去时别跳到打开前的位置，要停在刚看的那张
      history.pushState(history.state, '');
      this.gone = new Promise((ok) => {
        const end = () => { removeEventListener('popstate', back, true); history.scrollRestoration = was; this.held = null; ok(); };
        const same = () => this.app.state === state; // 看图时没有往搜索里加标签，网址也就没变
        const back = () => {
          const mine = this.leaving;
          this.leaving = false;
          end();
          if (!mine) this.close(); else if (this.el) this.holdBack(); // 后一种：刚关掉又马上打开了一张
        };
        this.held = { same, end };
        addEventListener('popstate', back, true);
      });
    }
    close() {
      if (!this.el) return;
      if (this.held && !this.leaving) {
        if (this.held.same()) { this.leaving = true; history.back(); } else this.held.end(); // 换过搜索条件，退回去就成了上一次搜索
      }
      this.stopSlide();
      removeEventListener('keydown', this.key, true);
      document.documentElement.style.overflow = this.overflow;
      this.ro.disconnect();
      BM.drop(this.el);
      this.el = null; this.media = null;
      this.lastFocus?.focus?.();
      if (this.post) this.app.viewerClosed(this.list[this.index] || this.post);
      this.post = null;
    }

    get list() { return this.fixed || this.app.visible; }
    // 和当前这张叠在一起的一组，没有叠就是空的。
    get pile() { const p = this.post, top = this.list.find((x) => x.stack?.length && (x === p || x.stack.includes(p))); return top ? [top, ...top.stack] : []; }
    // 当前这张在列表里的位置。叠在下面的不在列表里，算它上面那张的。
    get index() { const i = this.list.indexOf(this.post); return i < 0 ? this.list.indexOf(this.pile[0]) : i; }
    turn(d) { const l = this.pile, n = l.length; if (n) this.show(l[(l.indexOf(this.post) + d + n) % n]); }
    async go(d) {
      const i = this.index, to = i < 0 ? this.at + (d > 0 ? 0 : -1) : i + d, n = this.list[to]; // 刚取消收藏的图已经不在列表里，从它原来的位置接着翻
      if (n) return this.show(n);
      if (d > 0 && !this.fixed && this.app.more) {
        const before = this.list.length;
        this.app.toast('正在加载下一页…');
        await this.app.loadMore();
        if (this.el && this.list.length > before) this.show(this.list[to]);
        else if (this.el) { this.stopSlide(); this.app.toast('没有更多图片'); }
      } else { this.stopSlide(); this.app.toast(d > 0 ? '已是最后一张' : '已是第一张'); }
    }

    async show(post) {
      this.post = post;
      this.at = Math.max(0, this.index);
      const { app } = this;
      app.closeMenu(); // 开着的菜单说的是上一张
      app.markSeen(post);
      this.stage.replaceChildren(this.prev, this.next, this.hud, this.tools, this.strip);
      this.renderPile();
      this.notesOn = false;
      this.mode = post.ratio && post.ratio < 0.42 ? 'width' : 'fit';
      this.setHud('');
      // 先占位显示缩略图，同一位置换成大图，不闪。
      const quick = BM.pickThumb(post, 700);
      if (post.kind === 'video') this.setPoster(quick); else this.setImage(quick, true);
      this.renderSide();
      if (post.partial || !post.byType?.artist) {
        try { await app.source.resolve(post); app.logView(post); } catch (e) { if (this.post === post && !post.file) this.setHud(e.message); } // 取到了画师、尺寸，历史里也补上
        if (this.post !== post || !this.el) return;
        this.renderSide();
      }
      if (this.post !== post) return;
      if (post.kind === 'video') this.setVideo(post.file || post.sample);
      else if (post.ext === 'zip' && post.sample) this.setVideo(post.sample, true);
      else if (!post.file && !post.sample) this.setHud('原图不可用：需要登录或更高会员等级');
      else this.load(post);
      const i = this.index, pile = this.pile;
      for (const p of [...this.list.slice(i + 1, i + 3), ...pile.slice(pile.indexOf(post) + 1).slice(0, 1)]) if (p.kind === 'still' && (p.sample || p.file) && BM.canShow(p.sample || p.file)) new Image().src = p.sample || p.file;
      if (!this.fixed && i > this.list.length - 6) app.onTail();
    }
    load(post) {
      const chain = [...new Set([post.sample, post.file].filter(Boolean))];
      const step = (k) => {
        if (!chain[k]) return;
        const im = new Image();
        im.onload = () => { if (this.post === post && this.el) { this.setImage(im.src, false, im); this.setHud(k + 1 < chain.length ? '正在加载原图…' : ''); step(k + 1); } };
        const fail = () => { if (this.post !== post) return; if (chain[k + 1]) step(k + 1); else this.setHud('原图加载失败，按 O 在原站打开'); };
        BM.setImg(im, chain[k], fail);
      };
      this.setHud('加载中…');
      step(0);
      this.armSlide();
    }
    setHud(t) {
      const i = this.index;
      this.hud.replaceChildren(h('span', {}, i >= 0 && this.list.length > 1 ? `${i + 1} / ${this.list.length}${this.app.more && !this.fixed ? '+' : ''}` : ''), h('span', {}, t));
    }
    // 底下一排小图：叠在一起的各张，点哪张看哪张。
    renderPile() {
      const l = this.pile, keys = l.map((p) => p.key).join(), was = this.strip.hidden;
      if (keys !== this.piled) {
        this.piled = keys;
        this.strip.hidden = !l.length;
        this.strip.replaceChildren(...l.map((p) => {
          const size = p.w ? `${p.w}×${p.h}` : '', src = BM.pickThumb(p, 64 * (globalThis.devicePixelRatio || 1)), im = src && h('img', { alt: '', draggable: 'false', class: p.blur ? 'blur' : null });
          if (im) BM.setImg(im, src);
          return h('button', { type: 'button', title: [`${BM.siteOf(p.site)?.short || p.site} #${p.id}`, size, p.ext?.toUpperCase()].filter(Boolean).join('，'), onclick: () => this.post !== p && this.show(p) }, im, size && h('span', {}, size));
        }));
      }
      l.forEach((p, i) => this.strip.children[i].setAttribute('aria-pressed', String(p === this.post)));
      this.strip.children[l.indexOf(this.post)]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (was !== this.strip.hidden && !this.touched) this.fit(); // 腾出或收回底下的位置
    }
    // 尺寸以原图为准，这样换图时画面不跳。
    base() { const p = this.post, m = this.media; return p.w ? [p.w, p.h] : [m?.naturalWidth || m?.videoWidth || 1, m?.naturalHeight || m?.videoHeight || 1]; }
    setImage(src, first, ready) {
      const im = ready || h('img', {});
      if (!ready) BM.setImg(im, src);
      im.className = 'pic'; im.draggable = false; im.alt = '';
      this.media?.isConnected && BM.drop(this.media);
      this.media = im;
      this.stage.prepend(im);
      if (first) { im.onload = () => this.media === im && !this.touched && this.fit(); this.touched = false; this.fit(); } else if (this.touched) this.apply(); else this.fit();
    }
    setPoster(src) { BM.drop(this.media); this.media = null; if (src) this.setImage(src, true); }
    setVideo(src, mute) {
      if (!src) return this.setHud('视频不可用');
      if (BM.isDan(location.host) && !BM.canShow(src)) return this.setHud('Danbooru 页面不允许播放其他站点的视频，按 O 在原站打开');
      if (this.clip) this.clip = URL.revokeObjectURL(this.clip);
      const v = h('video', { src, controls: true, loop: !this.sliding, autoplay: true, playsInline: true, class: 'pic' });
      v.volume = this.volume; v.muted = !!mute;
      v.addEventListener('volumechange', () => (this.volume = v.volume));
      v.addEventListener('loadedmetadata', () => { if (!this.touched) this.fit(); });
      const fail = () => this.media === v && this.setHud('视频加载失败，按 O 在原站打开');
      v.onerror = () => {
        v.onerror = fail;
        if (!BM.isHub()) return fail();
        this.setHud('加载中…'); // 只能整个取回来再放
        BM.blob(src).then((b) => { if (this.media !== v) return; v.src = this.clip = URL.createObjectURL(b); this.setHud(''); v.play().catch(() => {}); }, fail);
      };
      v.addEventListener('ended', () => this.sliding && this.go(1));
      BM.drop(this.media);
      this.media = v; this.touched = false;
      this.stage.prepend(v);
      this.fit();
      v.play().catch(() => {});
    }

    // ---------- 缩放和拖动 ----------
    fit() {
      if (!this.media) return;
      const [w, ht] = this.base(), W = this.stage.clientWidth, H = this.stage.clientHeight - (this.strip.hidden ? 0 : 88); // 底下留给叠图
      if (this.mode === 'width') { this.s = Math.min(1.5, Math.min(W, 1100) / w); this.x = (W - w * this.s) / 2; this.y = Math.max(0, (H - ht * this.s) / 2); }
      else { this.s = Math.min(W / w, H / ht, this.post.kind === 'still' ? 1.6 : 3); this.x = (W - w * this.s) / 2; this.y = (H - ht * this.s) / 2; }
      this.touched = false;
      this.apply();
    }
    apply() {
      const m = this.media;
      if (!m) return;
      const [w, ht] = this.base(), W = this.stage.clientWidth, H = this.stage.clientHeight, nav = Math.max(52, W * 0.13);
      // 视频的控制条最高 88 像素。它伸到左右翻页按钮底下时，按钮只占控制条以上的部分。
      const under = m.tagName === 'VIDEO' && (this.x < nav || this.x + w * this.s > W - nav);
      this.stage.style.setProperty('--ctl', (under ? Math.min(H, Math.max(0, H - this.y - ht * this.s + 96)) : 0) + 'px');
      if (m.tagName === 'VIDEO') { m.style.width = w * this.s + 'px'; m.style.height = ht * this.s + 'px'; m.style.transform = `translate(${this.x}px,${this.y}px)`; }
      else { m.style.width = w + 'px'; m.style.height = ht + 'px'; m.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.s})`; }
      this.placeNotes();
    }
    zoom(k, cx, cy) {
      const s = Math.min(12, Math.max(0.04, this.s * k));
      this.x = cx - ((cx - this.x) * s) / this.s; this.y = cy - ((cy - this.y) * s) / this.s;
      this.s = s; this.touched = true;
      this.apply();
    }
    bindStage() {
      const st = this.stage;
      st.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = st.getBoundingClientRect();
        if (this.mode === 'width' && !e.ctrlKey) {
          const H = st.clientHeight, ht = this.base()[1] * this.s;
          this.y = Math.min(0, Math.max(Math.min(0, H - ht), this.y - e.deltaY)); this.touched = true;
          this.apply();
        } else this.zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });
      let d = null, pinch = null, tap = null;
      const fingers = new Map();
      const spread = () => { const [a, b] = [...fingers.values()]; const r = st.getBoundingClientRect(); return { len: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top }; };
      st.addEventListener('pointerdown', (e) => {
        tap = null;
        if (e.button || e.target.closest('button, .nt') || e.target.tagName === 'VIDEO') return;
        if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        st.setPointerCapture(e.pointerId);
        if (fingers.size === 2) { d = null; pinch = spread(); return; }
        if (fingers.size > 2) return;
        d = { x: e.clientX, y: e.clientY, ox: this.x, oy: this.y, moved: false, onPic: e.target === this.media, swipe: e.pointerType === 'touch' && !this.touched && this.mode === 'fit' };
      });
      st.addEventListener('pointermove', (e) => {
        if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && fingers.size === 2) { const n = spread(); this.x += n.cx - pinch.cx; this.y += n.cy - pinch.cy; this.zoom(n.len / pinch.len, n.cx, n.cy); pinch = n; return; }
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true; this.touched = true;
        this.media?.classList.add('drag');
        this.x = d.ox + dx; this.y = d.swipe ? d.oy : d.oy + dy;
        this.apply();
      });
      const up = (e) => {
        fingers.delete(e.pointerId);
        if (fingers.size < 2) pinch = null;
        if (!d) return;
        const was = d; d = null;
        this.media?.classList.remove('drag');
        if (was.swipe && was.moved) { const dx = e.clientX - was.x; this.touched = false; this.fit(); if (e.type === 'pointerup' && Math.abs(dx) > 55) this.go(dx < 0 ? 1 : -1); return; }
        if (e.type === 'pointerup' && !was.moved) tap = was;
      };
      // 等到 click 再关：触屏上抬手后才补发点击，关早了会点到底下的图，又打开一张。
      st.addEventListener('click', () => {
        const was = tap;
        tap = null;
        if (!was) return;
        if (this.narrow && !this.side.hidden) this.toggleSide(); // 点信息栏旁边露出的地方，先收起信息栏
        else if (!was.onPic) this.close(); // 点空白处关闭
      });
      st.addEventListener('contextmenu', (e) => this.app.menuAt(e, (at) => BM.postMenu(this.app, this.post, at, this)));
      st.addEventListener('pointerup', up);
      st.addEventListener('pointercancel', up);
      st.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        const r = st.getBoundingClientRect();
        if (this.touched || this.mode === 'width') { this.mode = 'fit'; this.fit(); } else this.zoom(1 / this.s, e.clientX - r.left, e.clientY - r.top);
      });
    }

    onKey(e) {
      if (e.composedPath()[0]?.matches?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, p = this.post, { app } = this;
      const act = {
        ArrowLeft: () => this.go(-1), ArrowRight: () => this.go(1), Escape: () => (app.closeMenu() ? 0 : this.close()), ' ': () => this.toggleSlide(),
        d: () => app.download([p]), s: () => app.star([p]).then(() => this.el && this.renderSide()), o: () => open(p.url, '_blank', 'noopener'), i: () => this.toggleSide(), n: () => this.toggleNotes(),
        w: () => { this.mode = this.mode === 'width' ? 'fit' : 'width'; this.fit(); }, Home: () => this.list[0] && this.show(this.list[0]),
        ...(this.pile.length && { ArrowUp: () => this.turn(-1), ArrowDown: () => this.turn(1) }),
        '+': () => this.zoom(1.25, this.stage.clientWidth / 2, this.stage.clientHeight / 2), '=': () => this.zoom(1.25, this.stage.clientWidth / 2, this.stage.clientHeight / 2), '-': () => this.zoom(0.8, this.stage.clientWidth / 2, this.stage.clientHeight / 2),
      }[k];
      e.stopImmediatePropagation();
      if (act) { e.preventDefault(); act(); }
    }
    // 信息栏在左边还是右边。换边的按钮在信息栏标题右端。
    placeSide() {
      const left = !!BM.settings.infoLeft, t = `信息栏移到${left ? '右' : '左'}侧`;
      this.el.classList.toggle('flip', left);
      this.swapBtn.title = t; this.swapBtn.setAttribute('aria-label', t);
    }
    toggleSide() { this.side.hidden = !this.side.hidden; if (!this.narrow) this.app.savePref({ infoPane: !this.side.hidden }, true); }

    // ---------- 放映 ----------
    toggleSlide() { this.sliding ? this.stopSlide() : this.startSlide(); }
    startSlide() { this.sliding = true; this.playBtn.replaceChildren(icon('pause', 17)); this.app.toast(`自动放映，每 ${BM.settings.slideSec} 秒一张`); if (this.media?.tagName === 'VIDEO') this.media.loop = false; else this.armSlide(); }
    stopSlide() { this.sliding = false; clearTimeout(this.timer); this.playBtn?.replaceChildren(icon('play', 17)); if (this.media?.tagName === 'VIDEO') this.media.loop = true; }
    armSlide() { clearTimeout(this.timer); if (this.sliding) this.timer = setTimeout(() => (this.app._menu ? this.armSlide() : this.go(1)), BM.settings.slideSec * 1000); } // 正在选菜单时先不换

    // ---------- 图上译注 ----------
    async toggleNotes() {
      this.stage.querySelectorAll('.nt').forEach((n) => BM.drop(n));
      if (this.notesOn) return void (this.notesOn = false);
      const post = this.post;
      try {
        const list = (await this.app.source.notes(post)) || [];
        if (this.post !== post) return;
        if (!list.length) return this.app.toast('没有译注');
        this.notesOn = true;
        for (const n of list) {
          const el = h('div', { class: 'nt' }, h('span', {}, n.text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
          el._n = n;
          this.stage.append(el);
        }
        this.placeNotes();
      } catch (e) { this.app.toast(e.message, true); }
    }
    placeNotes() {
      for (const el of this.stage.querySelectorAll('.nt')) {
        const n = el._n;
        Object.assign(el.style, { left: this.x + n.x * this.s + 'px', top: this.y + n.y * this.s + 'px', width: n.w * this.s + 'px', height: n.h * this.s + 'px' });
      }
    }

    // ---------- 右栏 ----------
    renderSide() {
      const p = this.post, { app } = this, site = BM.siteOf(p.site);
      const kv = (k, v) => v ? [h('dt', {}, k), h('dd', {}, v)] : [];
      const btn = (ic, label, fn, props = {}) => h('button', { type: 'button', onclick: fn, ...props }, icon(ic, 15), label);
      const rating = { g: p.levels3 ? '安全' : '全年龄', s: '轻微', q: '存疑', e: '限制级' }[p.rating];
      const src = BM.sourceUrl(p.source), srcLink = src && h('a', { href: src, target: '_blank', rel: 'noopener noreferrer', title: src }, BM.hostName(src));
      const artist = BM.artistsOf(p), api = { ...app.tagApi, setState: ({ tags }) => this.jumpTag(tags[0]) };
      const groups = {};
      for (const t of p.tags) (groups[BM.typeOf(t, p)] ||= []).push(t);
      BM.wantTr(p.tags.filter((t) => BM.typeOf(t, p) !== 'artist'));
      const found = h('div', { class: 'found' });
      const starBtn = btn('star', app.starred.has(p.key) ? '已收藏' : '收藏', async () => { await app.star([p]); this.renderSide(); }, { 'aria-pressed': String(app.starred.has(p.key)), title: 'S' });
      const keep = this.side.scrollTop;
      this.side.replaceChildren(
        h('h3', {}, h('span', { style: { width: '9px', height: '9px', borderRadius: '50%', background: BM.RC[p.rating] || '#888' } }), `${site?.short || p.site} #${p.id}`, this.swapBtn),
        h('div', { class: 'acts' },
          btn('down', '下载原图', () => app.download([p]), { title: 'D' }), starBtn,
          btn('open', '原站页面', () => open(p.url, '_blank', 'noopener'), { title: 'O' }),
          btn('search', '以图搜图', (e) => app.menu(e.currentTarget, BM.reverseLinks(p))),
          btn('globe', '查找同图', () => this.findElsewhere(p, found), { title: '按 MD5 在其他站点查找' }),
          btn('copy', '复制标签', (e) => app.menu(e.currentTarget, BM.copyMenu(app, p)))),
        found,
        h('dl', { class: 'kv' },
          kv('画师', artist.length ? artist.map((a, i) => [i ? '、' : '', h('a', { href: '#', class: 't-artist', onclick: (e) => { e.preventDefault(); this.jumpTag(a); }, oncontextmenu: (e) => app.menuAt(e, (at) => BM.tagMenu(api, a, 'artist', p, at)) }, a.replace(/_/g, ' '))]).flat() : ''),
          kv('分级', rating), kv('评分', p.score != null ? `${p.score}${p.fav != null ? `，${p.fav} 人收藏` : ''}` : ''), kv('尺寸', p.w ? `${p.w} × ${p.h}` : ''), kv('文件', [p.ext?.toUpperCase(), BM.fmtSize(p.size), BM.fmtDur(p.duration)].filter(Boolean).join('，')),
          kv('上传', [BM.fmtDate(p.created), p.uploader].filter(Boolean).join('，')), kv('来源', srcLink || p.source),
          kv('同组', p.parent || p.hasChildren ? h('a', { href: '#', onclick: (e) => { e.preventDefault(); this.jumpTag(`parent:${p.parent || p.id}`); } }, '查看') : ''),
          kv('同图', p.twins ? p.twins.map((t) => h('a', { href: t.url, target: '_blank', rel: 'noopener', style: { marginRight: '8px' } }, BM.siteOf(t.site)?.short)) : '')),
        h('div', { class: 'tags' }, BM.TYPES.filter((t) => groups[t]).flatMap((ty) => [h('h4', {}, BM.TYPE_NAMES[ty]), ...groups[ty].map((t) => BM.tagRow(api, t, ty, 0, p))])),
        h('details', {}, h('summary', {}, '快捷键'), h('dl', { class: 'kv' }, HELP.map(([k, v]) => kv(k, v)))));
      this.side.scrollTop = keep;
    }
    async jumpTag(t) { this.close(); if (this.leaving) await this.gone; this.app.jumpTag(t); } // 等那条浏览记录退掉再换网址
    async findElsewhere(p, box) {
      if (!p.md5) { try { await this.app.source.resolve(p); } catch {} }
      if (!p.md5) return box.replaceChildren('缺少 MD5，无法查找。可改用以图搜图。');
      box.replaceChildren('正在查找…');
      const sites = BM.allSites().filter((s) => s.host !== p.site && !s.apiKey && !BM.settings.disabled[s.host]);
      const hits = [];
      let bad = 0, left = sites.length;
      const show = () => {
        if (this.post !== p) return;
        box.replaceChildren(...(hits.length ? ['同图：', ...hits.map(([s, x]) => h('a', { href: x.url, target: '_blank', rel: 'noopener', style: { marginRight: '10px' } }, `${s.short}（${x.tags} 个标签）`))] : left ? [] : [`在 ${sites.length - bad} 个站点中未找到相同文件`]), left ? ` 剩余 ${left} 个站点…` : '', !left && bad ? `（${bad} 个站点查询失败）` : '');
      };
      show();
      await Promise.all(sites.map(async (s) => {
        try { for (const x of (await Promise.race([BM.act.md5(s.host, p.md5), BM.sleep(10000).then(() => { throw 0; })])) || []) hits.push([s, x]); } catch { bad++; }
        left--;
        show();
      }));
    }
  };
})();
