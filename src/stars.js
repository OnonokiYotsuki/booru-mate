// 收藏页左边的分组：点分组看里面的图；图可以拖进去，也可以点图上的文件夹按钮，或者多选以后一起移。
(() => {
  const BM = globalThis.BM, { h } = BM;
  // 收藏页的排序和「时间」都按收藏的时间算，不按上传时间。
  BM.StarSource = class extends BM.LocalSource {
    supports() { const s = super.supports(); return { ...s, orders: { ...s.orders, oldest: 1 }, saved: true }; }
    when(p) { return p.savedAt; }
    // 搜索框的提示：只列这些收藏里有的标签，英文、中文、中文别名都能找。
    own(q) {
      const zh = new Set(BM.hasCJK(q) ? BM.searchZh(q).map((x) => x.name) : []), w = q.replace(/_/g, ' '), count = new Map();
      for (const p of this.shown()) for (const t of p.tags) { const x = count.get(t); if (x) x.count++; else count.set(t, { name: t, count: 1, post: p }); }
      return [...count.values()].filter(({ name }) => name.replace(/_/g, ' ').includes(w) || zh.has(name) || BM.tr(name).toLowerCase().includes(w))
        .map(({ name, count, post }) => ({ name, count, type: BM.typeOf(name, post) })).sort((a, b) => (b.name === q) - (a.name === q) || b.count - a.count);
    }
  };
  const LAST = 'booru-mate:starGroup'; // 这个标签页里正在看的分组，刷新后接着看
  const last = (v) => { try { return v == null ? sessionStorage.getItem(LAST) || '' : sessionStorage.setItem(LAST, v); } catch { return ''; } };
  BM.makeStars = ({ reload, app }) => {
    let all = [], sel = ''; // sel：空的是全部，- 是未分组，其余是分组编号
    const upOf = (p, t) => (t.has(p.up) ? p.up : '');
    const inSel = () => {
      const t = tree.tree(), u = t.has(sel) && t.under(sel);
      return u ? (p) => u.has(p.up) : sel === '-' && t.size ? (p) => !upOf(p, t) : () => true;
    };
    const pick = (id) => { last((sel = id)); tree.draw(); scrollTo({ top: 0 }); reload(); };
    const row = (z, text, n, on, id, title) => tree.line(0, { z }, tree.name([h('span', {}, text), h('small', {}, n)], on, () => pick(id), title));
    const tree = BM.makeTree({
      kind: 'stars', unit: '张图片', app, pick,
      on: (id) => sel === id,
      count: (u) => all.filter((p) => u.has(p.up)).length,
      head: (t) => [row('all', '全部收藏', all.length, !t.has(sel) && !(sel === '-' && t.size), ''),
        t.size > 0 && row('loose', '未分组', all.filter((p) => !upOf(p, t)).length, sel === '-', '-', '将图片拖到此处可移出分组')],
      where: ({ z }) => (z === 'loose' ? { up: '', mark: 'into' } : null),
      drop: (what, { up }) => move(what.keys, up),
      moved: () => {},
      gone: (id, up) => { if (sel === id) last((sel = up)); tree.draw(); reload(); },
    });

    // 叠起来的重复图跟着一起走，不然上面那张移走了，下面的又冒出来。
    const keysOf = (posts) => [...new Set(posts.flatMap((p) => [p, ...(app().expanded.has(p.key) ? [] : p.stack || [])]).map((p) => p.key))];
    function move(keys, up) {
      const a = app(), K = new Set(keys), n = a.posts.length, t = tree.tree();
      BM.act.moveStars(keys, up);
      for (const p of [...all, ...a.posts]) if (K.has(p.key)) p.up = up || undefined;
      a.posts = a.posts.filter(inSel()); // 不在正看的分组里了就拿掉，别的图不动，滚动位置也不变
      a.picked.clear();
      if (a.posts.length !== n) { a.refilter(); a.onTail(); } else a.grid.refreshAll();
      a.pickBar();
      tree.draw();
      a.toast(`${keys.length > 1 ? `${keys.length} 张` : ''}${up ? `已移到「${t.name(up)}」` : '已移出分组'}`, false, 'move');
    }
    // 取消收藏：从图墙上拿掉这几张，别的不动，滚动位置也不变。返回的函数用来撤销，按原来的顺序放回去。
    function drop(posts) {
      const a = app(), K = new Set(posts.map((p) => p.key));
      all = all.filter((p) => !K.has(p.key));
      a.posts = a.posts.filter((p) => !K.has(p.key));
      for (const k of K) a.picked.delete(k);
      a.refilter(); a.onTail(); a.pickBar(); tree.draw();
      return () => {
        const list = a.plan.all || [];
        all = BM.allStars(); tree.draw();
        if (!posts.every((p) => list.includes(p))) return reload(); // 中间换过分组或条件
        const now = new Set(a.posts);
        a.posts = list.filter((p) => now.has(p) || K.has(p.key));
        a.refilter(); a.pickBar();
      };
    }
    const source = new BM.StarSource(async () => { all = BM.allStars(); tree.draw(); return all.filter(inSel()); }, BM.http);
    source.shown = () => all.filter(inSel());
    return {
      side: tree.side, draw: tree.draw, source, drop,
      start() { sel = last(); tree.draw(); },
      tip: () => (!all.length ? '暂无收藏。点击图片上的星形图标，即可加入本地收藏。' : sel && !all.some(inSel()) ? (sel === '-' ? '没有未分组的图片' : '分组为空。可将图片拖到左侧分组，或点击图片上的文件夹按钮') : ''),
      // 从别的标签页回来，那边可能收藏了新的图，或者同步取回了别的电脑挪的。
      check() {
        const sig = (l) => l.map((p) => `${p.key}${p.up || ''}`).sort().join();
        const now = BM.allStars();
        if (sig(now) === sig(all)) return;
        all = now; tree.draw();
        if (scrollY < 300) reload();
      },
      menu(posts, el) { const ups = new Set(posts.map((p) => upOf(p, tree.tree()))); tree.goto(el, { up: ups.size > 1 ? '*' : [...ups][0], run: (up) => move(keysOf(posts), up) }); },
      // 图墙建好以后接上：按住图拖到左边。选了好几张时，拖其中一张就是全部一起拖。
      attach(on) {
        tree.from(app().grid.wall, (e) => {
          const c = e.target.closest('.card'), a = app();
          if (!on() || !c || e.pointerType === 'touch' || e.target.closest('[data-act],.src')) return null;
          const p = c._post, keys = keysOf(a.picked.has(p.key) ? a.visible.filter((x) => a.picked.has(x.key)) : [p]);
          return { keys, label: `${keys.length} 张图片`, img: c.querySelector('img')?.src };
        });
      },
    };
  };
})();
