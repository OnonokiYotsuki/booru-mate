// 收藏页左边的分组：点分组看里面的图；图可以拖进去，也可以点图上的文件夹按钮，或者多选以后一起移。
(() => {
  const BM = globalThis.BM, { h } = BM;
  BM.makeStars = ({ reload, app }) => {
    let all = [], sel = ''; // sel：空的是全部，- 是未分组，其余是分组编号
    const upOf = (p, t) => (t.has(p.up) ? p.up : '');
    const inSel = () => {
      const t = tree.tree(), u = t.has(sel) && t.under(sel);
      return u ? (p) => u.has(p.up) : sel === '-' && t.size ? (p) => !upOf(p, t) : () => true;
    };
    const pick = (id) => { sel = id; tree.draw(); scrollTo({ top: 0 }); reload(); };
    const row = (z, text, n, on, id, title) => tree.line(0, { z }, tree.name([h('span', {}, text), h('small', {}, n)], on, () => pick(id), title));
    const tree = BM.makeTree({
      kind: 'stars', unit: '张图', app, pick,
      on: (id) => sel === id,
      count: (u) => all.filter((p) => u.has(p.up)).length,
      head: (t) => [row('all', '全部收藏', all.length, !t.has(sel) && !(sel === '-' && t.size), ''),
        t.size > 0 && row('loose', '未分组', all.filter((p) => !upOf(p, t)).length, sel === '-', '-', '还没放进分组的图。把图拖到这里就是移出分组')],
      where: ({ z }) => (z === 'loose' ? { up: '', mark: 'into' } : null),
      drop: (what, { up }) => move(what.keys, up),
      moved: () => {},
      gone: (id, up) => { if (sel === id) sel = up; tree.draw(); reload(); },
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
    return {
      side: tree.side, draw: tree.draw,
      source: new BM.LocalSource(async () => { all = BM.allStars(); tree.draw(); return all.filter(inSel()); }, BM.http),
      start() { sel = ''; tree.draw(); },
      tip: () => (sel && !all.some(inSel()) ? (sel === '-' ? '都放进分组里了' : '这个分组还是空的。把图拖到左边的分组上，或者点图上的文件夹按钮') : ''),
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
          return { keys, label: `${keys.length} 张图`, img: c.querySelector('img')?.src };
        });
      },
    };
  };
})();
