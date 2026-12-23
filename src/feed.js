// 关注页：左边是关注名单（可以分组），右边是所有关注的作品合成的一面图墙。图墙本身由聚合页的 App 负责，这里只管名单和顶栏。
(() => {
  const BM = globalThis.BM, { h } = BM;
  const GROUPS = [['artist', '画师'], ['copyright', '作品'], ['character', '角色'], ['search', '搜索']];
  const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? '刚更新过' : m < 60 ? `${m} 分钟前更新` : m < 2880 ? `${Math.round(m / 60)} 小时前更新` : `${Math.round(m / 1440)} 天前更新`; };

  // reload：重新铺图墙；app：聚合页的 App，弹提示和菜单用。
  BM.makeFeed = ({ reload: again, app }) => {
    const bar = h('div', { class: 'feedbar' }), nameOf = BM.subName, siteOf = (s) => BM.siteOf(s.host)?.short || s.host, toast = (...a) => app().toast(...a);
    let sel = {}, busy = '', shown = ''; // sel.s：只看这个关注；sel.g：看这个分组；都没有就是全部
    // 名字后面的小字：有重名时写上是哪个站，再写附带的筛选。
    const noteOf = (s) => [BM.subList().some((x) => x.id !== s.id && nameOf(x) === nameOf(s)) && siteOf(s), BM.subExtra(s)].filter(Boolean).join('，');
    // 正在看的那些。分组连里面套的一起算。
    const live = () => {
      const l = BM.subList(), t = tree.tree(), one = l.filter((s) => s.id === sel.s);
      if (one.length) return one;
      const u = t.has(sel.g) && t.under(sel.g);
      return u ? l.filter((s) => u.has(s.up)) : l;
    };
    const single = () => live().length === 1, whole = () => !tree.tree().has(sel.g) && !BM.subList().some((s) => s.id === sel.s), keyOf = () => live().map((s) => s.id).sort().join('\n');
    const reload = () => { shown = keyOf(); again(); };
    const show = (to) => { sel = to; draw(); scrollTo({ top: 0 }); reload(); };
    // 分组 up 里直接放着的关注，拖过的按拖的顺序，没拖过的按名字。没分组的按类型分开排。
    const upOf = (s, t) => (t.has(s.up) ? s.up : '');
    const items = (up, type) => { const t = tree.tree(); return BM.subList().filter((s) => upOf(s, t) === up && (up || BM.subType(s) === type)).sort((a, b) => BM.byPos(a, b) || nameOf(a).localeCompare(nameOf(b))); };
    const find = (id) => BM.subList().find((s) => s.id === id);

    const row = (s, d) => tree.line(d, { i: s.id },
      tree.name([h('span', { class: `t-${BM.subType(s)}` }, nameOf(s)), noteOf(s) && h('small', {}, noteOf(s))], sel.s === s.id || (whole() && single()), () => show({ s: s.id }), `${s.state.tags?.join(' ') || s.name}\n${siteOf(s)}\n点击只看它，按住可以拖动`),
      tree.ic('folder', '移到分组', (el) => tree.goto(el, { up: upOf(s, tree.tree()), run: (up) => { put(s.id, up); moved(); } }), `把 ${s.name} 移到分组`),
      tree.ic('open', `去 ${siteOf(s)} 看`, () => BM.act.openSub(s.id), `在原站看 ${s.name}`),
      tree.ic('close', '取消关注', () => { BM.act.unfollow(s.id); toast(`已取消关注「${nameOf(s)}」`); reload(); }, `取消关注 ${s.name}`),
      s.err && h('div', { class: 'why' }, `没取到：${s.err}`));
    const put = (id, up) => { const sibs = items(up).filter((s) => s.id !== id); BM.act.moveSub(id, up, sibs, up ? sibs.length : undefined); };
    const moved = () => { draw(); if (keyOf() !== shown) reload(); }; // 正看的分组里多了或少了谁，图墙跟着换
    const tree = BM.makeTree({
      kind: 'subs', unit: '个关注', app, row, items, moved,
      on: (id) => sel.g === id && !find(sel.s), pick: (g) => show({ g }),
      count: (u) => BM.subList().filter((s) => u.has(s.up)).length,
      note: '空的，把关注拖进来',
      head: () => [BM.subList().length + tree.tree().size > 1 && tree.line(0, { z: 'all' }, tree.name('全部关注', whole(), () => show({}), '所有关注的作品合在一起，新的在前'))],
      foot: () => GROUPS.flatMap(([k, label]) => { const l = items('', k); return l.length ? [h('h3', { dataset: { z: 'loose' } }, label), ...l.map((s) => row(s, 0))] : []; }),
      grab: (id) => ({ i: id, label: nameOf(find(id)) }),
      where({ i }, t, what) {
        const me = find(what.i), on = i && find(i), T = tree.tree(), up = on ? upOf(on, T) : '';
        if (i === what.i) return null;
        // 没分组的按类型分开排，拖到别的类型上只能算移出分组
        if (!on || (!up && BM.subType(on) !== BM.subType(me))) return upOf(me, T) ? { up: '', mark: 'into' } : null;
        const sibs = items(up, BM.subType(me)).filter((s) => s.id !== what.i), n = sibs.findIndex((s) => s.id === i), below = t > 0.5;
        return { up, sibs, n: n + below, mark: below ? 'after' : 'before' };
      },
      drop: (what, { up, sibs, n }) => (sibs ? BM.act.moveSub(what.i, up, sibs, n) : put(what.i, up)),
      gone: (id, up) => { if (sel.g === id) sel = up ? { g: up } : {}; moved(); },
    });

    function draw() {
      const subs = BM.subList();
      if (!subs.length && !tree.tree().size) {
        tree.side.replaceChildren(h('p', { class: 'dim' }, '还没有关注。打开任意图站，在左侧「图中标签」里点画师或作品名旁边的人像图标就行。看图器的信息栏里也有。'));
        return bar.replaceChildren();
      }
      tree.draw();
      const last = Math.max(0, ...live().map((s) => s.at || 0));
      bar.replaceChildren(h('span', { class: 'dim small' }, busy || (last ? ago(last) : '')),
        h('button', { type: 'button', disabled: !!busy || !live().length, onclick: () => refresh(live(), true) }, '刷新'));
    }

    async function refresh(subs, manual) {
      if (busy || !subs.length) return;
      let changed = false;
      busy = `正在更新 0 / ${subs.length}`; draw();
      try { changed = await BM.act.refreshSubs(subs, (i, n) => { busy = `正在更新 ${i} / ${n}`; draw(); }); } finally { busy = ''; draw(); }
      if (manual) return changed || single() ? reload() : toast('已经是最新的了');
      // 只看一个时本来就是现取的；已经往下翻了就不打断，免得图突然全换掉。
      if (changed && !single() && scrollY < 300) reload();
    }

    return {
      side: tree.side, bar, draw, source: new BM.FeedSource(live, BM.http),
      tip: () => (!live().length && tree.tree().has(sel.g) ? '这个分组还是空的。把左边的名字拖进来就行' : ''),
      // 打开关注页：先铺已经存下的，再去更新超过 5 分钟没更新、上次没取到、或者还没存过图的。
      start() {
        sel = {}; shown = keyOf(); draw();
        const subs = BM.subList(), got = BM.kv.get(subs.map((s) => `f:${s.id}`));
        refresh(subs.filter((s) => s.err || !got[`f:${s.id}`] || Date.now() - (s.at || 0) >= 5 * 60e3));
      },
    };
  };
})();
