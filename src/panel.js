// 左侧筛选面板：搜索框（中文补全）、筛选按钮、预设、当前结果的标签。
(() => {
  const BM = globalThis.BM, { h, icon } = BM, SHUT = 'tagsShut'; // 「图中标签」里哪些分类是收起来的，all 是整段；只管这台电脑
  const ORDERS = [['', '最新'], ['oldest', '最早收藏'], ['score', '评分'], ['fav', '收藏'], ['rank', '热度'], ['random', '随机'], ['comment', '评论'], ['updated', '更新'], ['mpixels', '像素'], ['filesize', '大小']];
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
    // can() 返回"为什么用不了"：用不了的选项直接不显示，除非它正开着（从网址或别的站带过来的），那要留着让人关掉。
    btn(label, get, set, { can, ...props } = {}) {
      const b = h('button', { type: 'button', ...props, onclick: (e) => set(e) }, label);
      this.syncs.push(() => {
        const on = !!get(), why = can?.();
        b.setAttribute('aria-pressed', String(on));
        b.hidden = !!why && !on;
        b.title = why || props.title || '';
      });
      return b;
    }
    row(label, ...kids) { return h('div', { class: 'row' }, h('span', { class: 'lb' }, label), h('div', {}, ...kids)); }
    set(...kids) { return h('div', { class: 'set' }, ...kids); }
    // 折叠的一行：收起时也写着现在的值，不用点开看。
    fold(label, value, ...kids) {
      const v = h('span', { class: 'val' });
      this.syncs.push(() => (v.textContent = value()));
      return h('details', { class: 'fold' }, h('summary', {}, h('span', { class: 'lb' }, label), v), ...kids);
    }

    build() {
      const { app, el } = this, st = () => app.state, set = (p) => app.setState(p);
      this.syncs = [];
      el.replaceChildren();
      const site = app.site; // 聚合页没有单一站点
      const eng = site && BM.engineOf(site);
      const name = site ? site.short : '所选站点';
      const sup = () => app.source.supports();
      // bare：观看历史只存了名字、分级、格式和尺寸，要靠别的数据的那几行不显示。
      const full = (row) => { this.syncs.push(() => (row.hidden = !!sup().bare)); return row; };

      // ---------- 搜索 ----------
      this.search = new SearchBox(app);
      this.syncs.push(() => this.search.sync());
      this.note = h('div', {});
      this.syncs.push(() => this.syncNote());
      this.pinned = h('div', { class: 'in' });
      this.presets = h('div', { class: 'in' });
      this.syncs.push(() => this.renderPinned());
      this.saveBtn = h('button', { type: 'button', title: '保存当前标签和筛选条件', onclick: () => this.askPreset() }, '存为预设');
      el.append(h('h3', {}, '搜索', h('span', { class: 'r' }, this.saveBtn)), this.search.el, this.note, full(this.row('常用', this.set(this.pinned, this.presets))));
      this.renderPresets();

      // ---------- 筛选 ----------
      const clear = h('button', { type: 'button', title: '清空筛选，保留标签', onclick: () => set({ ...BM.emptyState(), tags: st().tags }) }, '清空');
      this.syncs.push(() => (clear.hidden = !Object.keys(app.filtersOnly()).length));
      el.append(h('h3', {}, '筛选', h('span', { class: 'r' }, clear,
        full(this.btn('保持筛选', () => BM.settings.sticky, () => app.savePref({ sticky: !BM.settings.sticky, stickyState: BM.settings.sticky ? null : app.toKeep() }), { title: '在所有支持的站点沿用当前筛选条件' })))));

      // 分级：和图墙右上角的彩点是同一套颜色。亮着 = 显示，划掉 = 不看。
      const levels = eng ? eng.ratings : BM.engines.danbooru.ratings;
      const has = (l) => !st().ratings.length || l.keys.some((k) => st().ratings.includes(k));
      const allKeys = levels.flatMap((l) => l.keys);
      el.append(this.row('分级', h('div', { class: 'set rate' }, levels.map((l) =>
        this.btn([h('i'), l.label], () => has(l), (e) => {
          const solo = e.shiftKey || e.ctrlKey;
          let on = solo ? l.keys : levels.filter((x) => (x === l ? !has(x) : has(x))).flatMap((x) => x.keys);
          if (!on.length || on.length === allKeys.length) on = [];
          set({ ratings: on });
        }, { title: `${l.tip}。点击切换显示，Shift 点击仅看此级`, style: { '--rc': BM.RC[l.keys[l.keys.length - 1] === 's' && levels.length === 3 ? 'g' : l.keys[0]] } })))));

      el.append(this.row('排序', this.set(ORDERS.map(([k, label]) =>
        this.btn(label, () => st().order === k, () => (k === 'random' && st().order === k ? app.search(true) : set({ order: st().order === k ? '' : k })), {
          class: k ? null : 'def',
          can: () => (k && !sup().orders[k] ? `${name} 不支持按${label}排序` : ''),
          title: { rank: '近期热门', oldest: '收藏时间从早到晚', mpixels: '像素从高到低', filesize: '文件从大到小', random: '再次点击可重新随机' }[k] || '',
        })))));

      const newest = el.lastChild.querySelector('.def');
      this.syncs.push(() => (newest.textContent = sup().saved ? '最近收藏' : '最新'));

      // 类型、画幅
      const flag = (label, key, val, tip) => this.btn(label, () => st()[key].includes(val), () => set({ [key]: toggle(st()[key], val) }), { title: tip });
      const one = (label, key, val, tip) => this.btn(label, () => st()[key] === val, () => set({ [key]: st()[key] === val ? BM.emptyState()[key] : val }), { title: tip });
      const shape = (label, val) => one([h('i', { class: `sh ${val}` }), label], 'orient', val);
      el.append(this.row('类型', this.set(flag('静图', 'media', 'still'), flag('动图', 'media', 'gif', 'GIF 和 ugoira'), flag('视频', 'media', 'video'))));
      el.append(this.row('画幅', this.set(shape('横', 'land'), shape('竖', 'port'), shape('方', 'square'), one('大图', 'hires', true, '400 万像素以上'))));

      // 时间：点单位就生效，再点一次取消；数字默认 1
      const noAge = () => (sup().age ? '' : `${name} 的网页不提供日期${site ? '，填写 API 密钥后可用' : ''}`);
      const ageN = h('input', { type: 'text', inputmode: 'numeric', title: '时间范围', 'aria-label': '时间范围', onchange: () => { const n = Math.max(0, parseInt(ageN.value) || 0); set({ ageN: n, ageU: st().ageU }); } });
      ageN.addEventListener('keydown', (e) => e.key === 'Enter' && ageN.blur());
      const byStar = h('span', { class: 'dim' }, '按收藏时间');
      this.syncs.push(() => (byStar.hidden = !sup().saved));
      const age = h('div', { class: 'age' }, '近', ageN, this.set([['d', '天'], ['w', '周'], ['m', '月'], ['y', '年']].map(([u, t]) =>
        this.btn(t, () => st().ageN > 0 && st().ageU === u, () => set(st().ageN && st().ageU === u ? { ageN: 0 } : { ageN: Math.max(1, parseInt(ageN.value) || 1), ageU: u })))), byStar);
      const ageNo = site ? h('button', { type: 'button', onclick: () => BM.openTab(BM.hubUrl('settings')) }, '需填写 API 密钥') : h('span', { class: 'dim' }, '所选站点不提供日期');
      this.syncs.push(() => {
        if (this.root.activeElement !== ageN) ageN.value = st().ageN || 1;
        const why = noAge();
        age.hidden = !!why && !st().ageN; ageNo.hidden = !age.hidden; ageNo.title = why;
      });
      el.append(full(this.row('时间', age, this.set(ageNo))));

      // 数值
      const range = (key, tip) => {
        const i = h('input', { type: 'text', placeholder: '不限', title: tip, 'aria-label': tip, onchange: () => {
          const r = BM.parseRange(i.value);
          if (i.value.trim() && !r) { app.toast('格式：10、>10、<5 或 10..50', true); i.value = st()[key]; return; }
          set({ [key]: BM.fmtRange(r) });
        } });
        i.addEventListener('keydown', (e) => e.key === 'Enter' && i.blur());
        this.syncs.push(() => { if (this.root.activeElement !== i) i.value = st()[key].replace('>=', '≥ ').replace('<=', '≤ '); i.classList.toggle('on', !!st()[key]); });
        return i;
      };
      const dim = (key, ph) => {
        const i = h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, title: `${ph}（像素）`, 'aria-label': ph, onchange: () => set({ [key]: Math.max(0, parseInt(i.value) || 0) }) });
        i.addEventListener('keydown', (e) => e.key === 'Enter' && i.blur());
        this.syncs.push(() => { if (this.root.activeElement !== i) i.value = st()[key] || ''; i.classList.toggle('on', !!st()[key]); });
        return i;
      };
      const favLb = h('span', { class: 'lb' }, '收藏'), fav = range('fav', '最低收藏数，或 <5、10..50');
      this.syncs.push(() => (favLb.hidden = fav.hidden = !sup().fav && !st().fav));
      el.append(full(this.row('评分', h('div', { class: 'duo' }, range('score', '最低评分，或 <5、10..50'), favLb, fav))));
      el.append(this.row('尺寸', h('div', { class: 'duo' }, dim('minW', '最小宽度'), h('span', { class: 'dim' }, '×'), dim('minH', '最小高度'))));

      el.append(full(this.row('排除', h('div', { class: 'set no' }, Object.entries(BM.EXCL).map(([k, v]) => flag(v.name, 'excl', k, `排除：${v.tags.slice(0, 3).join('、')}`))))));

      // ---------- 收起来的设置 ----------
      el.append(this.buildView(), this.buildBlack());

      if (site) {
        const others = BM.allSites().filter((s) => s.host !== site.host && !BM.settings.disabled[s.host]);
        const go = (view, label, title) => h('button', { type: 'button', title, onclick: () => BM.openTab(BM.hubUrl(view, view === 'search' ? app.state : null)) }, label);
        el.append(h('div', { class: 'hubs' }, go('subs', '关注'), go('stars', '本地收藏', '所有站点共用'), go('views', '观看历史'),
          h('button', { type: 'button', title: '在其他站点使用相同条件搜索', onclick: (e) => app.menu(e.currentTarget, others.map((s) => ({ label: s.short, run: () => app.jump(s) }))) }, '换站搜索'),
          go('search', '多站搜索', '同时搜索多个站点'), go('settings', '设置')));
      }

      this.tagBody = h('div', {});
      this.tags = this.shutter('all', 'tags', '图中标签', [this.tagBody]);
      el.append(this.tags);
      this.sync();
    }
    pref(label, key, val, props) {
      return this.btn(label, () => BM.settings[key] === val, () => this.app.savePref({ [key]: val }), props);
    }

    buildView() {
      const { app } = this;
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
      const def = { class: 'def' }, LAYOUT = { masonry: '瀑布流', square: '方格', native: '原站' };
      const cols = h('output', { title: '随窗口宽度增减。双击恢复自动', ondblclick: () => app.savePref({ cols: 0, colsAt: 0 }) });
      const step = (d) => { app.savePref({ cols: Math.min(12, Math.max(1, app.grid.autoCols() + d)), colsAt: app.grid.width }); };
      this.syncs.push(() => { cols.textContent = BM.settings.cols ? app.grid.autoCols() : '自动'; });
      const now = () => { const S = BM.settings, l = S.layout === 'native' && !app.canNative ? 'masonry' : S.layout; return LAYOUT[l] + (l === 'native' ? '' : S.cols ? `，${app.grid.autoCols()} 列` : '，自动列数'); };
      const seen = this.row('看过', this.set(this.pref('淡化', 'seen', 'dim', def), this.pref('隐藏', 'seen', 'hide', { ...def, title: '看过后淡化，刷新后隐藏' }), this.pref('不标记', 'seen', 'off', { ...def, title: '正常显示，仍记录观看历史' })));
      this.syncs.push(() => { seen.hidden = !!app.noSeen; }); // 收藏页里不起效，就不放出来
      return this.fold('显示', now,
        this.row('布局', this.set(this.pref('瀑布流', 'layout', 'masonry', def), this.pref('方格', 'layout', 'square', def), app.canNative && this.pref('原站', 'layout', 'native', { ...def, title: '使用站点原有排版' }))),
        this.row('列数', h('div', { class: 'set step' }, h('button', { type: 'button', 'aria-label': '少一列', onclick: () => step(-1) }, '−'), cols, h('button', { type: 'button', 'aria-label': '多一列', onclick: () => step(1) }, '+'))),
        seen,
        this.row('每页', h('div', { class: 'duo' }, sel('limit', [[20, '20 张'], [40, '40 张'], [60, '60 张'], [100, '100 张']], '每次加载数量'), sel('quality', [['auto', '画质自动'], ['low', '省流量'], ['high', '高清预览']], '缩略图画质'))),
        this.row('点图', sel('openIn', [['viewer', '打开看图器'], ['page', '打开原站页面']], '点击图片时')),
        ck('自动加载下一页', 'infinite'), ck('悬停时播放视频', 'hoverPlay'), ck('显示标签中文名', 'tagZh'), app.site && ck('站点界面显示中文（刷新后生效）', 'uiZh'));
    }
    buildBlack() {
      const { app } = this;
      let from = BM.settings.blacklist; // 开始改的时候是什么样
      const bl = h('textarea', { rows: 5, spellcheck: 'false', 'aria-label': '黑名单', placeholder: 'monochrome\nguro\nfurry rating:e', onfocus: () => (from = bl.value), onchange: () => { const v = BM.mergeBlacklist(from, bl.value, BM.settings.blacklist); bl.value = from = v; app.savePref({ blacklist: v }); } });
      this.syncs.push(() => { if (this.root.activeElement !== bl) bl.value = BM.settings.blacklist; });
      const black = { class: 'def' }, few = h('div', { class: 'note' }, '观看历史未保存普通标签，相关规则在此页无效');
      this.syncs.push(() => { few.hidden = !app.source.supports().bare; });
      return this.fold('屏蔽', () => { const n = BM.parseBlacklist(BM.settings.blacklist).length; return n ? `${n} 条规则` : '未设置'; },
        bl, h('div', { class: 'note' }, '对所有站点生效。每行一条，同一行的条件须同时满足；支持 -标签、rating:e、score:<0'), few,
        this.row('命中', this.set(this.pref('隐藏', 'blackMode', 'hide', black), this.pref('打码', 'blackMode', 'blur', { ...black, title: '悬停时显示' }))));
    }

    // 常用标签和预设排在一行：预设带书签图标。
    renderPinned() {
      const { app } = this, pins = BM.settings.pinned;
      this.pinned.replaceChildren(...pins.map((t) => h('span', { class: 'pre' },
        h('button', { type: 'button', class: `t-${BM.typeOf(t)}`, 'aria-pressed': String(app.state.tags.includes(t)), title: t, onclick: () => app.setState({ tags: toggle(app.state.tags, t) }), oncontextmenu: (e) => app.menuAt(e, (at) => BM.tagMenu(app, t, BM.typeOf(t), null, at)) }, BM.tr(t) || t.replace(/_/g, ' ')),
        h('button', { class: 'x', type: 'button', 'aria-label': `从常用里移除 ${t}`, onclick: () => app.savePref({ pinned: pins.filter((x) => x !== t) }) }, '×'))),
        pins.length || this.presetCount ? '' : h('span', { class: 'note' }, '点击标签旁的图钉可添加'));
      this.saveBtn.hidden = !!app.source.supports().bare || !Object.keys(BM.compact(app.state)).length;
    }
    async renderPresets() {
      const { app } = this, list = await BM.store.get('presets', []);
      this.presetCount = list.length;
      this.presets.replaceChildren(...list.map((p) => h('span', { class: 'pre' },
        h('button', { type: 'button', title: `预设：${p.state.tags?.join(' ') || '仅筛选条件，保留当前标签'}`, onclick: () => app.setState({ ...BM.expand(p.state), tags: p.state.tags?.length ? p.state.tags : app.state.tags }) }, icon('mark', 11), p.name),
        h('button', { class: 'x', type: 'button', 'aria-label': `删除预设 ${p.name}`, onclick: () => this.dropPreset(p) }, '×'))));
      this.renderPinned();
    }
    async dropPreset(p) {
      const list = await BM.store.get('presets', []), at = list.findIndex((x) => x.name === p.name), gone = list[at];
      if (!gone) return this.renderPresets();
      await BM.store.set('presets', list.filter((x) => x !== gone));
      this.renderPresets();
      this.app.toast(`已删除预设「${gone.name}」`, false, '', { label: '撤销', run: async () => {
        const now = await BM.store.get('presets', []);
        if (!now.some((x) => x.name === gone.name)) await BM.store.set('presets', now.toSpliced(at, 0, gone));
        this.renderPresets();
      } });
    }
    askPreset() {
      const { app } = this, i = h('input', { type: 'text', placeholder: '预设名称，回车保存', 'aria-label': '预设名称' });
      const done = async () => {
        const name = i.value.trim();
        if (name) { await BM.store.set('presets', [...(await BM.store.get('presets', [])).filter((p) => p.name !== name), { name, state: BM.compact(app.state) }]); app.toast(`已保存预设「${name}」`); }
        this.renderPresets();
      };
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') this.renderPresets(); });
      i.addEventListener('blur', () => !i.value.trim() && this.renderPresets());
      this.presets.replaceChildren(i);
      i.focus();
    }

    syncNote() {
      const { app } = this, p = app.plan;
      this.note.replaceChildren();
      if (!p || !app.site) return;
      if (p.over) this.note.append(h('div', { class: 'note warn' }, `${app.site.short} 最多同时搜索 ${p.limit} 个标签，当前组合超出限制，请减少标签。`));
      else if (p.local.length) this.note.append(h('div', { class: 'note' }, `${app.site.short} 最多同时搜索 ${p.limit} 个标签${app.state.order ? '（含排序）' : ''}，虚线框内的 ${p.local.length} 个在本地筛选。`));
    }

    // 可以收起的一段。收没收起记在这台电脑上，换页、刷新后不变。
    shutter(id, cls, title, kids, onOpen) {
      const box = h('details', { class: cls, open: !(GM_getValue(SHUT) || []).includes(id) }, h('summary', {
        onclick: () => { const shut = box.open; BM.store.update(SHUT, [], (l) => [...l.filter((x) => x !== id), ...(shut ? [id] : [])]); if (!shut) onOpen?.(); } // 这时还没变，开着就是要收起
      }, title), ...kids);
      return box;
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
        const names = list.map(([t]) => t), box = this.shutter(ty, 'grp', BM.TYPE_NAMES[ty], list.map(([t, n]) => BM.tagRow(app, t, ty, n)), () => BM.wantTr(names));
        if (box.open) shown.push(...names); // 收起来的先不去查中文，展开时再查
        out.push(box);
      }
      this.tagBody.replaceChildren(...(out.length ? out : [h('div', { class: 'note' }, '暂无标签')]));
      BM.wantTr(shown);
    }
    sync() { for (const f of this.syncs) f(); }
  };

  // 一行标签：＋加入 －排除 人像关注 图钉常用，点名字则换成只搜它。右键是完整的菜单。
  BM.tagRow = (app, t, type, n, post) => {
    const zh = BM.tr(t), has = app.state.tags;
    // 画师、作品、角色旁边的关注按钮
    const host = BM.canFollow(type) && app.subHost(t, post), on = host && !!BM.subOf(host, t);
    const fol = host && h('button', { type: 'button', class: 'fol', 'aria-pressed': String(on), title: on ? '取消关注' : '关注', 'aria-label': `${on ? '取消关注' : '关注'} ${t}`, onclick: (e) => app.followTag(e.currentTarget, t, type, post) }, icon(on ? 'followed' : 'follow', 14));
    return h('div', { class: 'tg', oncontextmenu: (e) => (app.app || app).menuAt(e, (at) => BM.tagMenu(app, t, type, post, at)) },
      h('button', { type: 'button', title: '加入搜索', 'aria-label': `加入搜索 ${t}`, onclick: () => app.addTag(t) }, '+'),
      h('button', { type: 'button', title: '排除', 'aria-label': `排除 ${t}`, onclick: () => app.addTag('-' + t) }, '−'),
      h('span', { class: `n t-${type}`, title: `${t}\n点击仅搜索此标签`, style: has.includes(t) ? { fontWeight: '700' } : {}, onclick: (e) => (e.ctrlKey || e.metaKey ? app.openTag(t) : app.setState({ tags: [t] }, { from: 'tag' })) }, t.replace(/_/g, ' '), zh && zh !== t && h('i', {}, zh)), fol,
      h('button', { type: 'button', class: 'pin', title: '加入常用', 'aria-label': `加入常用 ${t}`, onclick: () => { if (!BM.settings.pinned.includes(t)) app.savePref({ pinned: [...BM.settings.pinned, t] }); } }, icon('pin', 12)),
      n ? h('span', { class: 'c' }, n) : null);
  };

  // ---------- 搜索框 ----------
  class SearchBox {
    constructor(app) {
      this.app = app; this.items = []; this.sel = -1; this.seq = 0;
      this.input = h('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': '搜索标签', placeholder: '标签，支持中文' });
      this.box = h('div', { class: 'sbox', onclick: (e) => e.target === this.box && this.input.focus() });
      this.drop = h('div', { class: 'drop', hidden: true, role: 'listbox' });
      this.go = h('button', { class: 'go', type: 'button', 'aria-label': '搜索', onclick: () => this.commit(true) }, icon('search'));
      this.el = h('div', { class: 'search' }, this.box, this.go, this.drop);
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
      const src = this.app.source;
      if (BM.hasCJK(text) && !src.names) {
        const pre = text.match(/^[-~]/)?.[0] || '', word = text.replace(/^[-~]/, '');
        const local = BM.searchZh(word), hit = local.find((x) => x.exact) || this.items.find((x) => !x.history) || local[0] || (await this.remote(word))[0];
        if (!hit) return this.app.toast(`未找到「${word}」对应的标签，请尝试英文或日文`, true);
        text = pre + hit.name;
      }
      this.input.value = '';
      this.drop.hidden = true;
      const p = this.app.parse(text), cur = this.app.state;
      let c = BM.compact(p);
      if (src.keep) { const n = Object.keys(c).length; c = src.keep(c); if (Object.keys(c).length < n) this.app.toast('观看历史不支持按此条件筛选', true); }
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
      if (this.app.source.names) return this.show(q ? this.app.source.names(q).slice(0, 12) : []); // 观看历史：只提示看过的名字
      if (!q) {
        const hist = await BM.store.get('history', []);
        if (seq === this.seq) this.show(hist.slice(0, 8).map((s) => ({ history: true, state: s, name: this.app.describe(BM.expand(s)) })));
        return;
      }
      if (/^[a-z]+:/.test(q) && BM.parseRange(q.split(':')[1])) return this.show([]);
      if (this.app.source.own) return this.show(this.app.source.own(q).slice(0, 12)); // 本地收藏：只提示收藏里有的标签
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
        return h('span', { class: `chip ${p}${local.has(t) && app.site ? ' local' : ''}`, title: `${t}${zh ? '\n' + zh : ''}\n点击切换包含或排除` },
          h('b', { class: p === 'neg' ? '' : `t-${BM.typeOf(name)}`, onclick: () => put(p === 'neg' ? name : '-' + name) }, name.replace(/_/g, ' ')), h('button', { type: 'button', 'aria-label': `移除 ${name}`, onclick: () => put(null) }, '×'));
      }), this.input);
      if (focused) this.input.focus();
      this.input.placeholder = tags.length ? '添加标签' : app.source.names ? '画师、角色、作品，支持中文' : '标签，支持中文';
    }
  }
})();
