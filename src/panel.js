// 左侧筛选面板：搜索框（中文补全）、筛选按钮、预设、当前结果的标签。
(() => {
  const BM = globalThis.BM, { h, icon } = BM;
  const ORDERS = [['', '最新'], ['score', '评分'], ['fav', '收藏'], ['rank', '热度'], ['random', '随机'], ['comment', '评论'], ['updated', '更新'], ['mpixels', '高清'], ['filesize', '大文件']];
  const toggle = (arr, x) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);

  BM.Panel = class {
    constructor(app) {
      this.app = app;
      this.host = h('div');
      this.root = BM.shadow(this.host);
      this.syncs = [];
      this.root.append((this.el = h('div', { class: 'panel' })));
      this.build();
    }
    btn(label, get, set, props = {}) {
      const b = h('button', { type: 'button', ...props, onclick: (e) => set(e) }, label);
      this.syncs.push(() => {
        b.setAttribute('aria-pressed', String(!!get()));
        if (props.can) { const why = props.can(); b.disabled = !!why; b.title = why || props.title || ''; }
      });
      return b;
    }
    row(label, ...kids) { return h('div', { class: 'row' }, h('span', { class: 'lb' }, label), h('div', {}, ...kids)); }

    build() {
      const { app, el } = this, st = () => app.state, set = (p) => app.setState(p);
      this.syncs = [];
      el.replaceChildren();
      const site = app.site; // 聚合页没有单一站点
      const eng = site && BM.engineOf(site);
      const name = site ? site.short : '这些来源';

      // 搜索框
      this.search = new SearchBox(app);
      this.syncs.push(() => this.search.sync());
      el.append(this.search.el);
      this.note = h('div', {});
      this.syncs.push(() => this.syncNote());
      el.append(this.note);

      // 预设
      this.presets = h('div', { class: 'set' });
      this.renderPresets();
      el.append(this.row('预设', this.presets));

      // 常用标签
      this.pinned = h('div', { class: 'set' });
      this.syncs.push(() => this.renderPinned());
      el.append(this.row('常用', this.pinned));

      // 分级
      const levels = eng ? eng.ratings : BM.engines.danbooru.ratings;
      const has = (l) => !st().ratings.length || l.keys.some((k) => st().ratings.includes(k));
      const allKeys = levels.flatMap((l) => l.keys);
      el.append(this.row('分级', h('div', { class: 'rate' }, levels.map((l) =>
        this.btn(l.label, () => has(l), (e) => {
          const solo = e.shiftKey || e.ctrlKey;
          let on = solo ? l.keys : levels.filter((x) => (x === l ? !has(x) : has(x))).flatMap((x) => x.keys);
          if (!on.length || on.length === allKeys.length) on = [];
          set({ ratings: on });
        }, { title: `${l.tip}。Shift 点击只看这一级`, style: { '--rc': BM.RC[l.keys[l.keys.length - 1] === 's' && levels.length === 3 ? 'g' : l.keys[0]] } })))));

      // 排序
      const sup = () => app.source.supports();
      el.append(this.row('排序', h('div', { class: 'set' }, ORDERS.map(([k, label]) =>
        this.btn(label, () => st().order === k, () => (k === 'random' && st().order === k ? app.search(true) : set({ order: st().order === k ? '' : k })), {
          can: () => (k && !sup().orders[k] ? `${name} 不支持按${label}排序` : ''),
          title: { rank: '近期热门', mpixels: '像素多的在前', random: '再点一次换一批' }[k] || '',
        })))));

      // 数值
      const range = (key, ph, tip, can) => {
        const i = h('input', { type: 'text', placeholder: ph, title: tip, 'aria-label': tip, onchange: () => {
          const r = BM.parseRange(i.value);
          if (i.value.trim() && !r) { app.toast('写成 10、>10、<5 或 10..50', true); i.value = st()[key]; return; }
          set({ [key]: BM.fmtRange(r) });
        } });
        i.addEventListener('keydown', (e) => e.key === 'Enter' && i.blur());
        this.syncs.push(() => { if (this.root.activeElement !== i) i.value = st()[key].replace('>=', '≥').replace('<=', '≤'); const why = can?.(); i.disabled = !!why; i.title = why || tip; });
        return i;
      };
      el.append(this.row('数值', h('div', { class: 'duo' },
        range('score', '评分 10', '评分至少多少，也可写 <5、10..50'),
        range('fav', '收藏 50', '收藏数至少多少，也可写 <5、10..50', () => (sup().fav ? '' : `${name} 不公开收藏数`)))));

      // 时间：点单位就生效，再点一次取消；数字默认 1
      const noAge = () => (sup().age ? '' : `${name} 的网页不提供日期，在设置里填 API 密钥后可用`);
      const ageN = h('input', { type: 'text', inputmode: 'numeric', 'aria-label': '最近多少天、周、月或年', onchange: () => { const n = Math.max(0, parseInt(ageN.value) || 0); set({ ageN: n, ageU: st().ageU }); } });
      ageN.addEventListener('keydown', (e) => e.key === 'Enter' && ageN.blur());
      this.syncs.push(() => { if (this.root.activeElement !== ageN) ageN.value = st().ageN || 1; ageN.disabled = !!noAge(); ageN.title = noAge() || '最近多少天、周、月、年'; });
      el.append(this.row('最近', h('div', { class: 'age' }, ageN, [['d', '天'], ['w', '周'], ['m', '月'], ['y', '年']].map(([u, t]) =>
        this.btn(t, () => st().ageN > 0 && st().ageU === u, () => set(st().ageN && st().ageU === u ? { ageN: 0 } : { ageN: Math.max(1, parseInt(ageN.value) || 1), ageU: u }), { can: noAge })))));

      // 类型和画幅
      const flag = (label, key, val, tip) => this.btn(label, () => st()[key].includes(val), () => set({ [key]: toggle(st()[key], val) }), { title: tip });
      const one = (label, key, val, tip) => this.btn(label, () => st()[key] === val, () => set({ [key]: st()[key] === val ? BM.emptyState()[key] : val }), { title: tip });
      el.append(this.row('类型', h('div', { class: 'set' }, flag('静图', 'media', 'still'), flag('动图', 'media', 'gif', 'GIF 和 ugoira'), flag('视频', 'media', 'video'))));
      el.append(this.row('画幅', h('div', { class: 'set' }, one('横', 'orient', 'land'), one('竖', 'orient', 'port'), one('方', 'orient', 'square'), one('大图', 'hires', true, '400 万像素以上'))));
      el.append(this.row('排除', h('div', { class: 'set' }, Object.entries(BM.EXCL).map(([k, v]) => flag(v.name, 'excl', k, `不看：${v.tags.slice(0, 3).join('、')}`)))));
      el.append(this.row('整理', h('div', { class: 'set' },
        one('去重', 'dedupe', true, '同一组差分、父子图收成一叠'),
        this.pref('淡化看过的', 'seen', 'dim', 'off'), this.pref('隐藏看过的', 'seen', 'hide', 'off'))));

      // 布局
      const cols = h('output', {});
      const step = (d) => { const cur = BM.settings.cols || app.grid.cols; app.savePref({ cols: Math.min(12, Math.max(1, cur + d)) }); };
      this.syncs.push(() => { cols.textContent = BM.settings.cols ? `${BM.settings.cols} 列` : '自动'; });
      el.append(this.row('布局', h('div', { class: 'set' },
        this.pref('瀑布流', 'layout', 'masonry'), this.pref('方格', 'layout', 'square'), app.canNative && this.pref('原站', 'layout', 'native', null, '用站点自己的排版，筛选仍然有效'),
        h('span', { class: 'step', title: '双击数字恢复自动', ondblclick: () => app.savePref({ cols: 0 }) }, h('button', { type: 'button', 'aria-label': '少一列', onclick: () => step(-1) }, '−'), cols, h('button', { type: 'button', 'aria-label': '多一列', onclick: () => step(1) }, '+')))));

      el.append(this.buildMore());

      // 底部
      const others = BM.allSites().filter((s) => s.host !== site?.host && !BM.settings.disabled[s.host]);
      el.append(h('div', { class: 'foot' },
        this.btn([icon('pin', 14), '保持筛选'], () => BM.settings.sticky, () => app.savePref({ sticky: !BM.settings.sticky, stickyState: BM.settings.sticky ? null : app.filtersOnly() }), { title: '打开后，在这个浏览器里去任何支持的站都自动带上当前筛选' }),
        site && h('button', { type: 'button', onclick: (e) => app.menu(e.currentTarget, others.map((s) => ({ label: s.short, run: () => app.jump(s) }))), title: '带着同样的条件去别的站' }, icon('globe', 14), '去别站搜'),
        h('button', { type: 'button', title: '清空筛选，保留标签', onclick: () => app.setState({ ...BM.emptyState(), tags: st().tags }) }, '重置筛选')));
      if (site) {
        const go = (view, label, title) => h('button', { type: 'button', class: 'plain', title, onclick: () => BM.openTab(BM.hubUrl(view, view === 'search' ? app.state : null)) }, label);
        const fresh = h('i', { class: 'fresh', hidden: true }), subs = go('subs', ['追更', fresh], '查看追更的搜索');
        const count = (l) => { const n = BM.freshCount(l); fresh.textContent = n > 99 ? '99+' : n; fresh.hidden = !n; };
        BM.store.get('subs', []).then(count);
        BM.store.on('subs', count);
        el.append(h('div', { class: 'hubs' }, go('search', '多站一起搜', '几个站同时搜，重复的图自动合并'), go('stars', '本地收藏', '存在油猴里的收藏，所有站共用'), subs, go('settings', '设置', '下载命名、API 密钥、备份、在哪些站启用')));
      }

      this.tags = h('details', { class: 'tags', open: true }, h('summary', {}, '这些图里的标签'));
      this.tagBody = h('div', {});
      this.tags.append(this.tagBody);
      el.append(this.tags);
      this.sync();
    }
    pref(label, key, val, off, tip) {
      return this.btn(label, () => BM.settings[key] === val, () => this.app.savePref({ [key]: BM.settings[key] === val && off ? off : val }), { title: tip });
    }

    buildMore() {
      const { app } = this, S = BM.settings;
      const sel = (key, opts, tip) => {
        const s = h('select', { title: tip, 'aria-label': tip, onchange: () => app.savePref({ [key]: typeof opts[0][0] === 'number' ? +s.value : s.value }) }, opts.map(([v, t]) => h('option', { value: String(v) }, t)));
        this.syncs.push(() => (s.value = String(BM.settings[key])));
        return s;
      };
      const ck = (label, key) => {
        const c = h('input', { type: 'checkbox', onchange: () => app.savePref({ [key]: c.checked }) });
        this.syncs.push(() => (c.checked = BM.settings[key]));
        return h('label', { class: 'ck' }, c, label);
      };
      const dim = (key, ph) => {
        const i = h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, 'aria-label': ph, onchange: () => app.setState({ [key]: Math.max(0, parseInt(i.value) || 0) }) });
        this.syncs.push(() => { if (this.root.activeElement !== i) i.value = app.state[key] || ''; });
        return i;
      };
      const bl = h('textarea', { rows: 5, spellcheck: 'false', 'aria-label': '黑名单', placeholder: '一行一条规则\nmonochrome\nguro\nfurry rating:e', onchange: () => app.savePref({ blacklist: bl.value }) });
      bl.value = S.blacklist;
      const D = (...k) => h('div', { style: { display: 'flex', gap: '4px' } }, ...k);
      return h('details', {}, h('summary', {}, '更多选项'),
        this.row('尺寸', D(dim('minW', '宽至少'), dim('minH', '高至少'))),
        this.row('每页', D(sel('limit', [[20, '20 张'], [40, '40 张'], [60, '60 张'], [100, '100 张']], '每次加载多少'), sel('quality', [['auto', '画质自动'], ['low', '省流量'], ['high', '高清预览']], '缩略图画质'))),
        this.row('点图', sel('openIn', [['viewer', '打开看图器'], ['page', '打开原站页面']], '点击图片时')),
        ck('滚到底自动加载', 'infinite'), ck('鼠标悬停播放视频', 'hoverPlay'), ck('标签显示中文', 'tagZh'), app.site && ck('站点界面翻成中文（刷新生效）', 'uiZh'),
        h('div', { class: 'note' }, '黑名单，所有站通用。一行一条，同行的词要同时满足；可用 -标签、rating:e、score:<0'), bl,
        this.row('命中', sel('blackMode', [['hide', '直接隐藏'], ['blur', '打码，悬停显示']], '黑名单命中的图')));
    }

    renderPinned() {
      const { app } = this;
      this.pinned.replaceChildren(...BM.settings.pinned.map((t) => {
        const on = app.state.tags.includes(t);
        return h('span', { class: 'pre' }, h('button', { type: 'button', 'aria-pressed': String(on), title: t, onclick: () => app.setState({ tags: toggle(app.state.tags, t) }) }, BM.tr(t) || t.replace(/_/g, ' ')),
          h('button', { class: 'x', type: 'button', 'aria-label': `从常用里移除 ${t}`, onclick: () => app.savePref({ pinned: BM.settings.pinned.filter((x) => x !== t) }) }, '×'));
      }), BM.settings.pinned.length ? '' : h('span', { class: 'note', style: { margin: '4px 0' } }, '在下方标签旁点图钉，放到这里'));
    }
    async renderPresets() {
      const { app } = this, list = await BM.store.get('presets', []);
      const save = () => {
        const i = h('input', { type: 'text', placeholder: '起个名字，回车保存', style: { width: '150px' } });
        const done = async () => {
          const name = i.value.trim();
          if (name) { await BM.store.set('presets', [...list.filter((p) => p.name !== name), { name, state: BM.compact(app.state) }]); app.toast(`已保存预设「${name}」`); }
          this.renderPresets();
        };
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') this.renderPresets(); });
        i.addEventListener('blur', () => !i.value.trim() && this.renderPresets());
        this.presets.replaceChildren(i);
        i.focus();
      };
      this.presets.replaceChildren(...list.map((p) => h('span', { class: 'pre' },
        h('button', { type: 'button', title: p.state.tags?.join(' ') || '只含筛选条件，会保留当前标签', onclick: () => app.setState({ ...BM.expand(p.state), tags: p.state.tags?.length ? p.state.tags : app.state.tags }) }, p.name),
        h('button', { class: 'x', type: 'button', 'aria-label': `删除预设 ${p.name}`, onclick: async () => { await BM.store.set('presets', list.filter((x) => x !== p)); this.renderPresets(); } }, '×'))),
        h('button', { type: 'button', title: '把当前标签和筛选存成一个按钮', onclick: save }, '+ 存当前'));
    }

    syncNote() {
      const { app } = this, p = app.plan;
      this.note.replaceChildren();
      if (!p || !app.site) return;
      if (p.over) this.note.append(h('div', { class: 'note warn' }, `${app.site.short} 一次最多搜 ${p.limit} 个标签，这个组合没法拆到本地筛，请减少标签。`));
      else if (p.local.length) this.note.append(h('div', { class: 'note' }, `${app.site.short} 一次最多搜 ${p.limit} 个标签${app.state.order ? '（排序占一个）' : ''}，虚线框的 ${p.local.length} 个改在本地筛。`));
    }

    renderTags(posts) {
      const { app } = this, count = new Map(), type = new Map();
      for (const p of posts) for (const t of p.tags) { count.set(t, (count.get(t) || 0) + 1); if (!type.has(t)) type.set(t, BM.typeOf(t, p)); }
      const groups = {};
      for (const [t, n] of count) (groups[type.get(t)] ||= []).push([t, n]);
      const LIMIT = { artist: 12, copyright: 8, character: 12, species: 8, general: 36, meta: 0 };
      const shown = [], out = [];
      for (const ty of BM.TYPES) {
        const list = (groups[ty] || []).sort((a, b) => b[1] - a[1]).slice(0, LIMIT[ty]);
        if (!list.length) continue;
        out.push(h('h4', {}, BM.TYPE_NAMES[ty]), ...list.map(([t, n]) => { shown.push(t); return BM.tagRow(app, t, ty, n); }));
      }
      this.tagBody.replaceChildren(...(out.length ? out : [h('div', { class: 'note' }, '加载出图后，这里列出最常见的标签')]));
      this.shownTags = shown;
      BM.wantTr(shown);
    }
    sync() { for (const f of this.syncs) f(); }
  };

  // 一行标签：＋加入 －排除 图钉常用，点名字则换成只搜它。
  BM.tagRow = (app, t, type, n) => {
    const zh = BM.tr(t), has = app.state.tags;
    return h('div', { class: 'tg' },
      h('button', { type: 'button', title: '加进搜索', 'aria-label': `加进搜索 ${t}`, onclick: () => app.addTag(t) }, '+'),
      h('button', { type: 'button', title: '排除', 'aria-label': `排除 ${t}`, onclick: () => app.addTag('-' + t) }, '−'),
      h('span', { class: `n t-${type}`, title: `${t}\n点击只搜它`, style: has.includes(t) ? { fontWeight: '700' } : {}, onclick: (e) => (e.ctrlKey || e.metaKey ? app.openTag(t) : app.setState({ tags: [t] }, { from: 'tag' })) }, t.replace(/_/g, ' '), zh && zh !== t && h('i', {}, zh)),
      n && h('span', { class: 'c' }, n),
      h('button', { type: 'button', title: '放进常用', 'aria-label': `放进常用 ${t}`, onclick: () => { if (!BM.settings.pinned.includes(t)) app.savePref({ pinned: [...BM.settings.pinned, t] }); } }, icon('pin', 12)));
  };

  // ---------- 搜索框 ----------
  class SearchBox {
    constructor(app) {
      this.app = app; this.items = []; this.sel = -1; this.seq = 0;
      this.input = h('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': '搜索标签', placeholder: '标签，可输中文' });
      this.box = h('div', { class: 'sbox', onclick: (e) => e.target === this.box && this.input.focus() });
      this.drop = h('div', { class: 'drop', hidden: true, role: 'listbox' });
      this.go = h('button', { class: 'go', type: 'button', 'aria-label': '搜索', onclick: () => this.commit(true) }, icon('search'));
      this.el = h('div', { class: 'search' }, this.box, this.go, this.drop);
      this.go.style.cssText = 'position:absolute;right:4px;top:4px;height:26px;width:28px;padding:0;background:var(--acc);color:var(--on)';
      const ask = BM.debounce(() => this.suggest(), 160);
      this.input.addEventListener('input', (e) => { if (!e.isComposing) ask(); });
      this.input.addEventListener('compositionend', ask);
      // 只在用户点击或按 ↓ 时展开搜索历史；搜索后程序把焦点放回来，不该弹出东西挡住面板。
      this.input.addEventListener('click', () => this.suggest());
      this.input.addEventListener('blur', () => setTimeout(() => (this.drop.hidden = true), 150));
      this.input.addEventListener('keydown', (e) => this.key(e));
      this.input.addEventListener('paste', () => setTimeout(() => /\s/.test(this.input.value.trim()) && this.commit(false), 0));
    }
    key(e) {
      if (e.isComposing) return;
      const open = !this.drop.hidden && this.items.length;
      if (e.key === 'ArrowDown' && open) { e.preventDefault(); this.mark(this.sel + 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); this.suggest(); }
      else if (e.key === 'ArrowUp' && open) { e.preventDefault(); this.mark(this.sel - 1); }
      else if (e.key === 'Tab' && open && this.input.value) { e.preventDefault(); this.pick(this.items[Math.max(0, this.sel)]); }
      else if (e.key === 'Enter') { e.preventDefault(); open && this.sel >= 0 ? this.pick(this.items[this.sel]) : this.commit(true); }
      else if (e.key === ' ' && this.input.value.trim() && !BM.hasCJK(this.input.value)) { e.preventDefault(); this.commit(false); }
      else if (e.key === 'Escape') { this.drop.hidden = true; this.input.blur(); }
      else if (e.key === 'Backspace' && !this.input.value && this.app.state.tags.length) {
        e.preventDefault();
        const tags = [...this.app.state.tags];
        this.input.value = tags.pop();
        this.app.setState({ tags });
      }
    }
    // 文字里若有 score:>10 这类条件，直接落到对应的按钮上。
    async commit(force) {
      this.seq++; // 作废还没回来的补全
      let text = this.input.value.trim();
      if (!text) { if (force) this.app.search(true); return; }
      if (BM.hasCJK(text)) {
        const pre = text.match(/^[-~]/)?.[0] || '', word = text.replace(/^[-~]/, '');
        const local = BM.searchZh(word), hit = local.find((x) => x.exact) || this.items.find((x) => !x.history) || local[0] || (await this.remote(word))[0];
        if (!hit) return this.app.toast(`没找到「${word}」对应的标签，试试英文或日文`, true);
        text = pre + hit.name;
      }
      this.input.value = '';
      this.drop.hidden = true;
      const p = this.app.parse(text), c = BM.compact(p), cur = this.app.state;
      delete c.tags;
      const opposite = p.tags.map((t) => (t[0] === '-' ? t.slice(1) : '-' + t));
      this.app.setState({ ...c, tags: [...new Set([...cur.tags.filter((t) => !opposite.includes(t)), ...p.tags])] }, { from: 'search' });
    }
    pick(it) {
      if (!it) return;
      if (it.history) { this.input.value = ''; this.drop.hidden = true; return this.app.setState(BM.expand(it.state)); }
      const pre = this.input.value.trim().match(/^[-~]/)?.[0] || '';
      this.input.value = '';
      this.drop.hidden = true;
      this.app.addTag(pre + it.name);
      this.input.focus();
    }
    mark(i) {
      const n = this.items.length;
      this.sel = (i + n) % n;
      [...this.drop.children].forEach((c, k) => c.setAttribute('aria-selected', String(k === this.sel)));
      this.drop.children[this.sel]?.scrollIntoView({ block: 'nearest' });
    }
    async remote(q) {
      try {
        // 站点自己的补全不认识中文，中文交给 Danbooru 的别名库。
        if (BM.hasCJK(q)) return (await BM.act.zhSuggest(q)) || [];
        return (await this.app.source.suggest(q)) || [];
      } catch { return []; }
    }
    async suggest() {
      const seq = ++this.seq, raw = this.input.value.trim(), q = raw.replace(/^[-~]/, '').toLowerCase().replace(/\s+/g, '_');
      if (!q) {
        const hist = await BM.store.get('history', []);
        if (seq === this.seq) this.show(hist.slice(0, 8).map((s) => ({ history: true, state: s, name: this.app.describe(BM.expand(s)) })));
        return;
      }
      if (/^[a-z]+:/.test(q) && BM.parseRange(q.split(':')[1])) return this.show([]);
      const local = BM.hasCJK(q) ? BM.searchZh(q) : [];
      if (local.length) this.show(local);
      const r = await this.remote(q);
      if (seq !== this.seq || this.input.getRootNode().activeElement !== this.input) return;
      const seen = new Set(), list = [...local.filter((x) => x.exact), ...r, ...local].filter((x) => !seen.has(x.name) && seen.add(x.name));
      this.show(list.slice(0, 12));
      BM.wantTr(list.map((x) => x.name));
    }
    show(items) {
      this.items = items; this.sel = -1;
      this.drop.replaceChildren(...items.map((it) => h('div', { class: 'opt', role: 'option', onmousedown: (e) => { e.preventDefault(); this.pick(it); } },
        it.history ? h('span', { class: 'n dim' }, it.name) : [h('span', { class: `n t-${it.type || BM.typeOf(it.name)}` }, it.name.replace(/_/g, ' ')), h('span', { class: 'z' }, BM.tr(it.name) || it.zh || it.via || ''), it.count ? h('span', { class: 'c' }, BM.fmtNum(it.count)) : null])));
      this.drop.hidden = !items.length;
    }
    sync() {
      const { app } = this, local = new Set(app.plan?.local || []), tags = app.state.tags;
      const focused = this.input.getRootNode().activeElement === this.input;
      this.box.replaceChildren(...tags.map((t, i) => {
        const p = t[0] === '-' ? 'neg' : t[0] === '~' ? 'or' : '', name = t.replace(/^[-~]/, ''), zh = BM.tr(name);
        const put = (v) => app.setState({ tags: tags.map((x, k) => (k === i ? v : x)).filter(Boolean) });
        return h('span', { class: `chip ${p}${local.has(t) && app.site ? ' local' : ''}`, title: `${t}${zh ? '\n' + zh : ''}\n点击在"包含"和"排除"之间切换` },
          h('b', { onclick: () => put(p === 'neg' ? name : '-' + name) }, name.replace(/_/g, ' ')), h('button', { type: 'button', 'aria-label': `移除 ${name}`, onclick: () => put(null) }, '×'));
      }), this.input);
      if (focused) this.input.focus();
      this.input.placeholder = tags.length ? '继续加' : '标签，可输中文';
    }
  }
})();
