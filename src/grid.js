// 图墙：瀑布流 / 方格，顶栏状态，悬停操作，多选。
(() => {
  const BM = globalThis.BM, { h, icon } = BM;

  BM.pickThumb = (p, px) => {
    const q = BM.settings.quality, t = [...p.thumbs].sort((a, b) => (a.w || 0) - (b.w || 0));
    if (!t.length) return p.kind === 'still' ? p.sample || p.file || '' : '';
    if (q === 'low') return t[0].url;
    const need = px * (q === 'high' ? 1.5 : 0.85);
    return (t.find((x) => (x.w || 0) >= need) || t[t.length - 1]).url;
  };

  BM.Grid = class {
    constructor(app) {
      this.app = app;
      this.host = h('div');
      this.root = BM.shadow(this.host);
      this.cols = 4; this.list = []; this.heights = []; this.colEls = []; this.cards = new Map(); this.lastPick = null;
      this.stat = h('div', { class: 'stat', role: 'status' });
      const b = (ic, label, fn, title) => h('button', { type: 'button', onclick: fn, title }, icon(ic, 15), label);
      this.fBtn = b('filter', '筛选', () => app.toggleDrawer());
      this.fBtn.hidden = true;
      this.pickBtn = b('check', '多选', () => app.setPicking(!app.picking), '批量下载或收藏。Shift 点击图片可直接选择');
      this.dupBtn = b('stack', '去重', () => app.toggleDedupe());
      const s = (t) => h('span', { class: 'tx' }, t); // 手机上只留图标
      this.seenBtn = b('hide', s('隐藏看过'), () => app.toggleSeen());
      this.seenBtn.setAttribute('aria-label', '隐藏看过');
      this.bar = h('div', { class: 'bar' }, this.fBtn, this.stat, this.seenBtn, this.dupBtn,
        b('play', s('放映'), () => app.slideshow(), '放映：全屏自动播放'),
        app.canFollow && b('follow', '关注', () => app.follow(), '关注当前搜索条件'),
        this.pickBtn);
      this.wall = h('div', { class: 'wall' });
      this.tail = h('div', { class: 'tail' });
      this.root.append(this.bar, this.wall, this.tail);

      new ResizeObserver(BM.debounce(() => this.fit(), 120)).observe(this.host);
      new IntersectionObserver((es) => { this.near = es.some((e) => e.isIntersecting); if (this.near) app.onTail(); }, { rootMargin: '2400px 0px' }).observe(this.tail);
      this.wall.addEventListener('click', (e) => this.click(e));
      this.wall.addEventListener('mouseover', (e) => this.hover(e));
      this.wall.addEventListener('contextmenu', (e) => this.context(e));
    }

    get width() { return this.host.clientWidth || 900; }
    autoCols() {
      const w = this.width;
      return BM.colsFor(w, BM.settings, w + Math.max(0, screen.availWidth - innerWidth));
    }
    fit() {
      if (!this.host.clientWidth || BM.settings.layout === 'native') return;
      const { at, width } = this, moved = this.fitW !== width;
      this.fitW = width;
      if (this.autoCols() !== this.cols || !this.colEls.length) this.render(this.list, true);
      const r = moved && at && this.cards.get(at.p.key)?.getBoundingClientRect();
      if (r?.height) { scrollBy(0, r.top + at.f * r.height - at.y); this.fitY = scrollY; }
      if (BM.settings.cols) this.app.panel.sync(); // 面板上显示的是眼下的列数
    }

    // 记住这张图停在哪（屏幕上 y 处是它的几分之几），改了窗口宽度后还停在那里。宽度变了还没重排时不记，那时图已经挤歪了。
    pin(p, y) {
      if (this.width !== this.fitW) return;
      if (this.wall.getBoundingClientRect().top >= 0) { this.at = null; return; } // 还没往下翻
      if (this.at && Math.abs(scrollY - this.fitY) < 2) return; // 是重排时自己滚的，仍认原来那张，连着改几次也不会漂走
      const r = this.cards.get(p.key).getBoundingClientRect();
      this.at = { p, y, f: (y - r.top) / r.height };
    }

    // 前面没变的图原样留着，只重排从第一处不同开始的部分，滚动位置和已加载的图都不动。
    render(list, force) {
      const old = this.list, cols = this.autoCols();
      const square = BM.settings.layout === 'square';
      let k = 0;
      if (!force && cols === this.cols && square === this.square && this.colEls.length) while (k < old.length && k < list.length && old[k] === list[k]) k++;
      this.px = (this.width / cols) * (globalThis.devicePixelRatio || 1);
      this.list = list;
      if (!k) {
        this.cols = cols; this.square = square;
        this.wall.className = `wall${square ? ' sq' : ''}${this.app.picking ? ' picking' : ''}`;
        this.colEls = BM.times(cols, () => h('div', { class: 'col' }));
        this.heights = Array(cols).fill(0);
        this.wall.replaceChildren(...this.colEls);
      } else if (k < old.length) {
        for (const p of old.slice(k)) { const c = this.cards.get(p.key); if (c) BM.drop(c); }
        this.heights = Array(cols).fill(0);
        for (const p of list.slice(0, k)) this.slot(p);
      }
      for (const p of list.slice(k)) this.place(p);
      for (const p of list.slice(0, k)) this.refresh(p);
      this.markLevels();
      if (!list.length) { this.wall.replaceChildren(); this.colEls = []; }
    }
    // 这张排在哪一列（最短的那列），顺便把列高加上。
    slot(p) {
      const i = this.square ? this.heights.reduce((m, x, k) => (x < this.heights[m] ? k : m), 0) : this.heights.indexOf(Math.min(...this.heights));
      this.heights[i] += this.square ? 1 : 1 / Math.max(0.42, p.box || p.ratio || 0.8) + 0.03;
      return i;
    }
    place(p) {
      const i = this.slot(p);
      let c = this.cards.get(p.key);
      if (!c || c._post !== p) { c = this.card(p, c?._post.quick && c.querySelector('img')); this.cards.set(p.key, c); }
      this.refresh(p);
      this.colEls[i].append(c);
    }

    act(ic, title, name, on) { return h('button', { type: 'button', title, 'aria-label': title, dataset: { act: name }, 'aria-pressed': on }, icon(ic, 16)); }
    // 知道来源就放真链接，中键、右键都能用；Gelbooru 这类列表里不带来源的放按钮，点了再去取。
    srcLink(p) {
      const url = BM.sourceUrl(p.source);
      if (url) { const title = `打开来源：${BM.hostName(url)}`; return [h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title, 'aria-label': title }, icon('link', 16))]; }
      return p.partial ? [this.act('link', '打开来源', 'src')] : [];
    }
    // was：数据到之前先排好的那张 <img>
    card(p, was) {
      const { app } = this;
      const src = BM.pickThumb(p, this.px);
      const ratio = p.box || p.ratio, long = ratio && ratio < 0.42;
      const box = !this.square && ratio ? { aspectRatio: String(Math.max(0.42, ratio)) } : {};
      let media;
      if (src && was && (was._src === src || was.naturalWidth)) { // 接着用，不闪；有更清楚的，取到了再换上
        media = was;
        media.alt = p.tags.slice(0, 8).join(' ');
        if (was._src !== src) { const hi = new Image(); hi.onload = () => { media.src = hi.src; }; hi.src = media._src = src; }
      } else if (src) {
        media = h('img', { alt: p.tags.slice(0, 8).join(' '), loading: 'lazy', decoding: 'async', style: box, draggable: 'false' });
        const big = p.guess && BM.settings.quality !== 'low' && this.px > 320 ? p.guess : '';
        media._src = src;
        const missing = () => media.replaceWith(h('div', { class: 'missing' }, '缩略图加载失败'));
        media.addEventListener('load', () => {
          // Gelbooru 网页不给尺寸，用缩略图的比例补上，横竖筛选才能用。
          if (!p.ratio && media.naturalWidth) { p.ratio = media.naturalWidth / media.naturalHeight; app.learnedRatio(); }
        });
        BM.setImg(media, big || src, big ? () => BM.setImg(media, src, missing) : missing);
      } else media = h('div', { class: 'missing' }, p.file ? '无缩略图' : '需要登录或更高会员等级');
      const a = h('a', { href: p.url, target: app.site ? null : '_blank', rel: 'noreferrer' }, media);
      // 高度一开始就定准，否则第一帧按占位的 240 像素排，会抖一下
      const c = h('div', { class: 'card', style: box, dataset: { key: p.key } }, a, h('div', { class: 'top' }), h('i', { class: 'dot', style: { '--rc': BM.RC[p.rating] || '#888' }, title: p.rating }),
        h('button', { class: 'pk', type: 'button', dataset: { act: 'pick' }, 'aria-label': '选中' }, icon('check', 15)),
        h('div', { class: 'ov' }, h('span', {}, [app.plain && p.seenAt && `${new Date(p.seenAt).toTimeString().slice(0, 5)} 观看`, p.score != null && `▲${BM.fmtNum(p.score)}`, p.fav && ` ♥${BM.fmtNum(p.fav)}`, p.w > 0 && ` ${p.w}×${p.h}`].filter(Boolean).join(' ')),
          h('i', { class: 'src' }), app.canFav(p) && this.act('heart', '站内收藏（需登录）', 'fav'), this.act('star', '本地收藏', 'star', 'false'), app.moveTo && this.act('folder', '移到分组', 'move'), this.act('down', '下载原图', 'down'), app.plain && this.act('close', '从观看历史中删除', 'forget')));
      c._post = p; c._long = long;
      return c;
    }
    refresh(p) {
      const c = this.cards.get(p.key), { app } = this;
      if (!c) return;
      c.classList.toggle('seen', app.faded(p));
      c.classList.toggle('blur', !!p.blur);
      c.classList.toggle('sel', app.picked.has(p.key));
      const star = app.starred.has(p.key);
      c.classList.toggle('on-star', star && !app.inStars); // 收藏页里全是收藏的，不用再标
      c.querySelector('[data-act=star]')?.setAttribute('aria-pressed', String(star));
      const from = `${p.source || ''}|${!!p.partial}`;
      if (c._from !== from) { c._from = from; c.querySelector('.src').replaceChildren(...this.srcLink(p)); }
      const tags = [];
      if (!app.site) tags.push(h('span', { class: 'badge' }, p.from || BM.siteOf(p.site)?.short || p.site));
      if (p.kind === 'video') tags.push(h('span', { class: 'badge' }, '▶ ' + (BM.fmtDur(p.duration) || '视频')));
      else if (p.kind === 'gif') tags.push(h('span', { class: 'badge' }, '动图'));
      if (c._long) tags.push(h('span', { class: 'badge' }, '长图'));
      if (p.stack?.length) tags.push(h('button', { class: 'badge stack', type: 'button', dataset: { act: 'stack' }, title: app.expanded.has(p.key) ? '收起' : '展开重复图片' }, `${app.expanded.has(p.key) ? '收起' : '叠'} ${p.stack.length + 1}`));
      const sig = tags.map((t) => t.textContent).join();
      if (c._sig !== sig) { c._sig = sig; c.querySelector('.top').replaceChildren(...tags); }
    }
    // 只看一个分级时，角上的分级点没有信息量，收起来。
    markLevels() { this.wall.classList.toggle('one', new Set(this.list.map((p) => p.rating)).size < 2); }
    topOf(p) { const c = this.cards.get(p.key); return c?.isConnected ? c.getBoundingClientRect().top : Infinity; }
    refreshAll() { for (const p of this.list) this.refresh(p); }

    click(e) {
      const c = e.target.closest?.('.card');
      if (!c || e.target.closest('.src a')) return;
      const p = c._post, act = e.target.closest('[data-act]')?.dataset.act, { app } = this;
      if (p.quick && !(e.ctrlKey || e.metaKey || e.button)) { // 数据还没到：等到了再照刚才点的来
        e.preventDefault();
        return void app.pending?.then(() => {
          const n = this.cards.get(p.key);
          if (n && !n._post.quick) n.querySelector(act ? `[data-act=${act}]` : 'a')?.click(); else if (!act) location.href = p.url;
        });
      }
      if (act) {
        e.preventDefault();
        if (act === 'down') app.download([p]);
        else if (act === 'star') app.star([p]);
        else if (act === 'fav') app.siteFav(p);
        else if (act === 'forget') app.onForget(p);
        else if (act === 'move') app.moveTo([p], e.target.closest('[data-act]'));
        else if (act === 'src') app.openSource(p);
        else if (act === 'stack') app.expandStack(p);
        else if (act === 'pick') app.pick(p);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.button) return; // 交还给浏览器：新标签打开
      if (app.picking || e.shiftKey) {
        e.preventDefault();
        if (e.shiftKey && this.lastPick && this.list.includes(this.lastPick)) {
          const [i, j] = [this.list.indexOf(this.lastPick), this.list.indexOf(p)].sort((x, y) => x - y);
          app.pickMany(this.list.slice(i, j + 1));
        } else app.pick(p);
        this.lastPick = p;
        return;
      }
      if (BM.settings.openIn === 'viewer') { e.preventDefault(); app.open(p); } else app.markSeen(p);
    }
    context(e) {
      const c = e.target.closest?.('.card'), { app } = this;
      if (!c || e.target.closest('.src a') || !BM.ownsMenu(e)) return;
      const show = (at, p) => {
        const many = app.picked.has(p.key) ? app.visible.filter((x) => app.picked.has(x.key)) : [];
        return many.length > 1 ? BM.picksMenu(app, many, at) : BM.postMenu(app, p, at);
      };
      const p = c._post;
      if (!p.quick) return app.menuAt(e, (at) => show(at, p));
      e.preventDefault(); // 数据还没到：等到了再弹出
      const at = { x: e.clientX, y: e.clientY };
      app.pending?.then(() => app.menu(at, show(at, this.cards.get(p.key)?._post || p)));
    }
    hover(e) {
      const c = e.target.closest?.('.card');
      if (!c || c === this.hot) return;
      this.hot = c;
      const p = c._post, a = c.querySelector('a');
      if (!BM.settings.hoverPlay || (p.kind !== 'video' && p.kind !== 'gif')) return;
      const off = () => { clearTimeout(t); BM.drop(c._play); c._play = null; const i = a.querySelector('img'); if (i) i.style.display = ''; if (this.hot === c) this.hot = null; };
      const t = setTimeout(async () => {
        try { if (p.partial) await this.app.source.resolve(p); } catch { return; }
        const src = p.kind === 'video' || BM.extOf(p.sample) === 'webm' || BM.extOf(p.sample) === 'mp4' ? (BM.extOf(p.sample) === 'webm' ? p.sample : p.file) : p.file;
        if (this.hot !== c || !src || p.ext === 'zip' && !/\.(webm|mp4)/.test(src)) return;
        const vid = /\.(webm|mp4)(\?|$)/.test(src), img = a.querySelector('img');
        const el = vid ? h('video', { src, muted: true, loop: true, autoplay: true, playsInline: true }) : h('img', { src });
        el.style.aspectRatio = this.square ? '' : String(p.ratio || '');
        el.addEventListener(vid ? 'playing' : 'load', () => { if (img) img.style.display = 'none'; el.style.position = ''; el.style.visibility = ''; }, { once: true });
        el.style.position = 'absolute'; el.style.visibility = 'hidden';
        a.append((c._play = el));
        if (vid) el.play().catch(() => {});
      }, 180);
      c.addEventListener('mouseleave', off, { once: true });
    }

    status() {
      const { app } = this, s = app.stats, n = app.visible.length;
      const names = { black: '黑名单', cond: '不符合条件', seen: '看过' };
      const hid = Object.entries(s).filter(([k, v]) => v && names[k]), total = hid.reduce((a, [, v]) => a + v, 0);
      const hide = BM.settings.seen === 'hide';
      this.seenBtn.hidden = !!app.noSeen;
      this.seenBtn.setAttribute('aria-pressed', String(hide));
      this.seenBtn.title = hide ? `已隐藏看过的图片${s.seen ? `（${s.seen} 张）` : ''}，点击恢复显示` : '隐藏看过的图片';
      this.dupBtn.hidden = app.native || !!app.plain;
      this.dupBtn.setAttribute('aria-pressed', String(BM.settings.dedupe));
      this.dupBtn.title = BM.settings.dedupe ? `已合并重复或差异较小的图片${s.dup ? `（${s.dup} 张）` : ''}` : '合并重复或差异较小的图片';
      if (app.loading && !app.posts.length) return this.stat.replaceChildren('正在搜索…');
      const parts = [h('span', {}, h('b', {}, n), ' 张')];
      if (app.page) parts.push(h('button', { type: 'button', title: '跳到指定页', onclick: (e) => app.askPage(e.currentTarget) }, `第 ${app.viewPage || app.page} 页`));
      if (total || app.reveal) parts.push(h('button', { type: 'button', title: `${hid.map(([k, v]) => `${names[k]} ${v}`).join('，')}\n点击${app.reveal ? '重新隐藏' : '临时显示'}`, onclick: () => app.toggleReveal() }, app.reveal ? '正在显示已过滤的图片' : `已过滤 ${total}`));
      if (app.waiting?.length) parts.push(h('span', {}, `正在等待 ${app.waiting.join('、')}`));
      if (app.lost.length) parts.push(h('button', { type: 'button', class: 'lost', title: app.lost.map((x) => `${x.site.short}：${x.why}`).join('\n'), onclick: (e) => app.askLost(e.currentTarget) }, `${app.lost.length > 2 ? `${app.lost.length} 个站点` : app.lost.map((x) => x.site.short).join('、')} 未返回结果`));
      this.stat.replaceChildren(...parts);
      this.pickBtn.setAttribute('aria-pressed', String(app.picking));
    }
    setTail(...kids) { this.tail.replaceChildren(...kids.filter(Boolean)); }
  };
})();
