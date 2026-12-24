// 左边的分组树，和按住拖动。关注页、收藏页共用。
(() => {
  const BM = globalThis.BM, { h, icon } = BM, SHUT = 'groupsShut'; // 哪些分组是收起来的，只管这台电脑

  // ---------- 按住拖动 ----------
  // 鼠标挪开几像素就算拖；手指要先按住一会儿，免得和滚动打架。
  // pick(e)：从这里能拖走什么，返回 {label, img…}；aim(x, y, what)：指着哪里，顺便画出提示；drop(what, spot)：放下。
  BM.onDrag = (el, { pick, aim, drop, layer, scroller, busy }) => {
    let live = null;
    el.addEventListener('dragstart', (e) => live && e.preventDefault()); // 链接自带的拖动让开
    el.addEventListener('touchmove', (e) => live?.ghost && e.cancelable && e.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || live || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const what = pick(e);
      if (!what) return;
      const me = (live = {}), x0 = e.clientX, y0 = e.clientY;
      let x = x0, y = y0;
      what.touch = e.pointerType === 'touch';
      const put = () => { me.ghost.style.transform = `translate(${Math.min(x + 14, innerWidth - 60)}px,${y + 12}px)`; };
      const tick = () => {
        if (live !== me) return;
        const box = scroller(), r = box.getBoundingClientRect();
        if (x > r.left && x < r.right) { if (y > r.top - 20 && y < r.top + 26) box.scrollTop -= 7; else if (y > r.bottom - 26 && y < r.bottom + 20) box.scrollTop += 7; } // 拖到边上，名单自己滚
        me.ghost.classList.toggle('no', !aim(x, y, what));
        requestAnimationFrame(tick);
      };
      const begin = () => {
        me.ghost = h('div', { class: 'ghost' }, what.img && h('img', { src: what.img, alt: '' }), what.label);
        layer().append(me.ghost);
        try { el.setPointerCapture(e.pointerId); } catch {}
        busy(true); put(); tick();
      };
      const wait = what.touch && setTimeout(begin, 350);
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        x = ev.clientX; y = ev.clientY;
        if (!me.ghost) {
          const far = Math.hypot(x - x0, y - y0);
          if (what.touch) { if (far > 10) end(false); return; }
          if (far < 6) return;
          begin();
        }
        put();
      };
      const up = (ev) => ev.pointerId === e.pointerId && end(ev.type === 'pointerup');
      const key = (ev) => { if (ev.key === 'Escape' && me.ghost) { ev.stopPropagation(); end(false); } };
      const hold = (ev) => me.ghost && ev.preventDefault();
      const all = { pointermove: move, pointerup: up, pointercancel: up, keydown: key, contextmenu: hold };
      const end = (ok) => {
        clearTimeout(wait);
        live = null;
        for (const t in all) removeEventListener(t, all[t], true);
        if (!me.ghost) return;
        const spot = ok && aim(x, y, what);
        aim(-1, -1, what);
        BM.drop(me.ghost);
        const mute = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); }; // 松手会带出一次点击，不算
        addEventListener('click', mute, true);
        setTimeout(() => removeEventListener('click', mute, true), 60);
        busy(false);
        if (spot) drop(what, spot);
      };
      for (const t in all) addEventListener(t, all[t], true);
    });
  };

  // 这个标签页里正在看哪个分组，刷新后接着看。不给 v 就是读。
  BM.lastPick = (kind, v) => {
    const k = `booru-mate:${kind}`;
    try { return v === undefined ? JSON.parse(sessionStorage.getItem(k)) : sessionStorage.setItem(k, JSON.stringify(v)); } catch { return null; }
  };

  // ---------- 分组树 ----------
  // kind：subs 或 stars。items(up)、row(x, d)：分组里要列出来的东西和怎么画（收藏太多，不列）。count(ids)：这些分组里一共有多少。
  // head、foot：树上面、下面的几行。on(id)、pick(id)：是不是正在看这个分组、点了它。
  // grab(id)、where(data, t, what)、drop(what, spot)：拖自己那种东西时用。gone(id, up)：分组删掉了。
  BM.makeTree = (o) => {
    const { kind, app, unit } = o, side = h('div', { class: `subs ${kind}` }), T = () => BM.groupTree(BM.groupList(kind));
    let naming = null, drag = false, late = false, over = null, shut = new Set(GM_getValue(SHUT) || []);
    const fold = (id, on) => { shut = new Set(GM_getValue(SHUT) || []); on ? shut.add(id) : shut.delete(id); BM.store.set(SHUT, [...shut]); };

    const line = (d, data, ...kids) => h('div', { class: 'sub', dataset: data, style: { '--d': String(d) } }, ...kids);
    const name = (kids, on, fn, title) => h('button', { type: 'button', class: 'nm', 'aria-pressed': String(on), onclick: fn, title }, kids);
    const ic = (i, title, fn, label) => h('button', { type: 'button', class: 'ic', title, 'aria-label': label || title, onclick: (e) => fn(e.currentTarget) }, icon(i, 14));

    // 画的时候别打断正在起的名字、正在拖的东西，完事了再补画。
    const draw = () => { if (naming || drag) late = true; else paint(); };
    const paint = () => {
      const t = T(), at = side.scrollTop, fresh = (up, d) => naming && !naming.id && naming.up === up && line(d, {}, h('i', { class: 'tw' }), naming.el);
      late = false;
      const group = (g, d) => {
        const inner = t.kids(g.id), list = o.items?.(g.id) || [], open = !shut.has(g.id), any = inner.length || list.length;
        return [line(d, { g: g.id },
          h('button', { type: 'button', class: 'tw', 'aria-expanded': String(open), 'aria-label': `${open ? '收起' : '展开'} ${g.name}`, disabled: !any, onclick: () => { fold(g.id, open); draw(); } }, icon('right', 13)),
          ...(naming?.id === g.id ? [naming.el] : [
            name([h('span', {}, g.name), h('small', {}, o.count(t.under(g.id)))], o.on(g.id), () => o.pick(g.id), '点击查看分组，拖动排序'),
            ic('plus', '新建子分组', () => add(g.id), `在 ${g.name} 中新建子分组`), ic('more', '更多操作', (el) => more(g, el), `${g.name} 的更多操作`)])),
          ...(open ? [...inner.flatMap((x) => group(x, d + 1)), fresh(g.id, d + 1), ...list.map((x) => o.row(x, d + 1)), !any && !naming && o.note && line(d + 1, { g: g.id }, h('small', { class: 'dim none' }, o.note))] : [])];
      };
      side.replaceChildren(...[...o.head(t), ...t.kids('').flatMap((g) => group(g, 0)), fresh('', 0),
        !(naming && !naming.id && !naming.up) && line(0, { z: 'new' }, h('button', { type: 'button', class: 'nm add', onclick: () => add('') }, icon('plus', 13), '新建分组')), ...(o.foot?.(t) || [])].filter(Boolean));
      side.scrollTop = at;
    };

    // 就地起名字：回车或点别处保存，Esc 取消。
    const ask = (n) => {
      const el = h('input', { type: 'text', class: 'gn', value: n.name, maxlength: '40', placeholder: '分组名称，回车保存', 'aria-label': '分组名称' });
      const done = (ok) => {
        if (naming !== n) return;
        naming = null;
        const v = el.value.trim();
        if (ok && v && v !== n.name) n.run(v);
        paint();
      };
      el.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return; // 输入法选字的回车不算
        if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false);
      });
      el.addEventListener('blur', () => setTimeout(() => document.hasFocus() && done(true), 150)); // 等一下，让刚点的那一下先生效
      naming = Object.assign(n, { el });
      if (!n.id && n.up) fold(n.up, false);
      paint();
      el.focus(); el.select();
      el.scrollIntoView({ block: 'nearest' });
    };
    const add = (up, then) => ask({ up, run: (v) => { const id = BM.act.groupAdd(kind, v, up); then?.(id); } });
    const more = (g, el) => {
      const t = T(), up = t.up(g.id), n = o.count(t.under(g.id)), sure = t.kids(g.id).length || n;
      const wipe = () => { BM.act.groupDrop(kind, g.id); o.gone(g.id, up); app().toast(`已删除分组「${g.name}」${sure ? `，内容已移到${up ? `「${t.name(up)}」` : '分组外'}` : ''}`); };
      app().menu(el, [
        { label: '重命名', run: () => ask({ id: g.id, name: g.name, run: (v) => BM.act.groupName(kind, g.id, v) }) },
        { label: '新建子分组', run: () => add(g.id) },
        { label: '移到…', run: () => goto(el, { up, not: t.under(g.id), out: '顶层', run: (to) => { BM.act.groupMove(kind, g.id, to); o.moved(); } }) },
        { label: '删除分组', run: () => (sure ? app().menu(el, [{ label: `确定删除「${g.name}」`, run: wipe }], h('p', { class: 'ask' }, `分组内的 ${n} ${unit}将移到${up ? `「${t.name(up)}」` : '分组外'}。`)) : wipe()) },
      ]);
    };
    // 不用拖也能移：弹出分组名单来选。
    const goto = (el, { up, not = new Set(), out = '移出分组', run }) => app().menu(el, [
      ...(up ? [{ label: out, run: () => run('') }] : []),
      ...T().flat().filter(([g]) => !not.has(g.id)).map(([g, d]) => ({ label: `${'　'.repeat(d)}${g.name}${g.id === up ? ' ✓' : ''}`, run: () => g.id !== up && run(g.id) })),
      { label: '＋ 新建分组', run: () => add('', run) },
    ]);

    // ---------- 拖到哪里 ----------
    const spotOf = (row, y, what) => {
      const { g, z } = row.dataset, r = row.getBoundingClientRect(), t = (y - r.top) / r.height, into = (up) => ({ up, mark: 'into' });
      if (what.g) { // 拖的是分组：放在别的分组的前后，或者放进去
        const tree = T();
        if (z === 'new') return { up: '', mark: 'before' };
        if (!g || tree.under(what.g).has(g)) return null;
        const up = tree.up(g), n = tree.kids(up).filter((x) => x.id !== what.g).findIndex((x) => x.id === g);
        if (t < 0.3) return { up, n, mark: 'before' };
        if (t > 0.7 && (shut.has(g) || !(tree.kids(g).length || o.items?.(g).length))) return { up, n: n + 1, mark: 'after' };
        return into(g);
      }
      return z === 'new' ? { fresh: true, mark: 'into' } : g ? into(g) : o.where(row.dataset, t, what);
    };
    const aim = (x, y, what) => {
      for (const el of side.querySelectorAll('.into,.before,.after')) el.classList.remove('into', 'before', 'after');
      const hit = x < 0 ? null : side.getRootNode().elementFromPoint(x, y), row = hit && side.contains(hit) ? hit.closest('[data-g],[data-i],[data-z]') : null, spot = row && spotOf(row, y, what);
      const g = spot?.mark === 'into' && !what.touch && shut.has(spot.up) ? spot.up : null; // 在收起来的分组上停一会儿，自动展开
      if (over?.g !== g) over = { g, at: Date.now() };
      else if (g && Date.now() - over.at > 700) { fold(g, false); paint(); return aim(x, y, what); }
      if (spot) row.classList.add(spot.mark);
      return spot;
    };
    const drop = (what, spot) => {
      if (spot.fresh) return add('', (id) => { o.drop(what, { up: id }); o.moved(); });
      if (what.g) BM.act.groupMove(kind, what.g, spot.up, spot.n); else o.drop(what, spot);
      o.moved();
    };
    // 别处的东西（收藏页的图）也能拖进来：el 是从哪里拖，pick 说拖的是什么。
    const from = (el, pick) => BM.onDrag(el, { pick, aim, drop, layer: () => app().overlay, scroller: () => side, busy: (on) => { drag = on; el.classList.toggle('dragging', on); if (!on && late) draw(); } });
    from(side, (e) => {
      const row = e.target.closest('.sub'), { g, i } = row?.dataset || {};
      if (naming || !e.target.closest('.nm')) return null;
      return g ? { g, label: T().name(g) } : i ? o.grab(i) : null;
    });
    return { side, draw, from, goto, line, name, ic, tree: T };
  };
})();
