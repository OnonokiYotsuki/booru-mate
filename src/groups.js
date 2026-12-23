// 分组：关注和本地收藏各有一套，可以一层套一层。
// 一个分组存 {id, name, up, pos}：up 是外面那层的编号，pos 决定同一层里谁在前。关注和收藏的图各自记着自己的 up。
(() => {
  const BM = globalThis.BM, { store } = BM, KEY = { subs: 'subGroups', stars: 'starGroups' };
  const cache = {}, fns = new Set(), emit = () => { for (const f of fns) f(); };
  BM.groupList = (kind) => (cache[kind] ||= (typeof GM_getValue === 'function' && GM_getValue(KEY[kind])) || []);
  BM.onGroups = (fn) => fns.add(fn);
  for (const kind in KEY) store.on(KEY[kind], (v) => { cache[kind] = v || []; emit(); });
  const tidy = ({ id, name, up, pos }) => ({ id, name, ...(up ? { up } : {}), ...(pos != null ? { pos } : {}) });
  const write = (kind, fn) => { cache[kind] = store.update(KEY[kind], [], (l) => fn(l).map(tidy)); emit(); };

  // 没排过的放在排过的后面；分不出先后时返回 0 或 NaN，后面接着按名字比。
  BM.byPos = (a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity);
  // 把 id 插到 sibs（已经排好、不含它自己）的第 n 位，返回要改的 {编号: pos}。一般只改它一个，两台电脑各排各的也不容易撞。
  BM.posAt = (sibs, id, n) => {
    const a = sibs[n - 1], b = sibs[n];
    if (!a || a.pos != null) {
      const p = b?.pos == null ? (a ? a.pos + 1 : 1) : a ? (a.pos + b.pos) / 2 : b.pos - 1;
      if (!a || b?.pos == null || Math.min(p - a.pos, b.pos - p) > 1e-6) return { [id]: p };
    }
    // 前面有没排过的，或者中间已经挤不下了：从头编一遍号
    const l = [...sibs.slice(0, n), { id }, ...sibs.slice(n).filter((x) => x.pos != null)];
    return Object.fromEntries(l.map((x, i) => [x.id, i + 1]));
  };

  // 看成一棵树。外层已经没了的（别的电脑删了），或者两台电脑各挪各的、绕成了圈的，都当作在最外面。
  BM.groupTree = (list) => {
    const by = new Map(list.map((g) => [g.id, g])), kids = new Map();
    const up = (id) => {
      const g = by.get(id), seen = [id];
      if (!by.has(g?.up)) return '';
      for (let x = g.up; by.has(x); x = by.get(x).up) {
        if (x === id) return seen.every((y) => id <= y) ? '' : g.up; // 圈里编号最小的那个放到外面，圈就断了
        if (seen.includes(x)) break;
        seen.push(x);
      }
      return g.up;
    };
    for (const g of list) { const k = up(g.id); kids.has(k) ? kids.get(k).push(g) : kids.set(k, [g]); }
    for (const l of kids.values()) l.sort((a, b) => BM.byPos(a, b) || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    const T = {
      size: list.length, up,
      has: (id) => by.has(id),
      name: (id) => by.get(id)?.name || '',
      kids: (id) => kids.get(id) || [],
      under: (id) => new Set([id, ...T.kids(id).flatMap((g) => [...T.under(g.id)])]), // 自己和里面所有层
      flat: (id = '', d = 0) => T.kids(id).flatMap((g) => [[g, d], ...T.flat(g.id, d + 1)]),
    };
    return T;
  };

  const tree = (kind) => BM.groupTree(BM.groupList(kind)), move = (set, id, up) => (g) => (g.id === id ? { ...g, up, pos: set[id] } : g.id in set ? { ...g, pos: set[g.id] } : g);
  Object.assign(BM.act, {
    groupAdd(kind, name, up = '') {
      const id = Math.random().toString(36).slice(2, 10), sibs = tree(kind).kids(up), set = BM.posAt(sibs, id, sibs.length);
      write(kind, (l) => [...l, { id, name }].map(move(set, id, up)));
      return id;
    },
    groupName(kind, id, name) { write(kind, (l) => l.map((g) => (g.id === id ? { ...g, name } : g))); },
    // 挪到 up 里面的第 n 位，不写 n 就放最后。不能放进自己里面。
    groupMove(kind, id, up, n = Infinity) {
      const T = tree(kind), sibs = T.kids(up).filter((g) => g.id !== id);
      if (T.under(id).has(up)) return false;
      write(kind, (l) => l.map(move(BM.posAt(sibs, id, Math.min(n, sibs.length)), id, up)));
      return true;
    },
    // 删掉分组，里面的东西挪到上一层。
    groupDrop(kind, id) {
      const T = tree(kind), up = T.up(id), inner = T.kids(id);
      if (kind === 'subs') BM.act.liftSubs(id, up); else BM.act.moveStars(BM.starKeys((p) => p.up === id), up);
      let last = Math.max(0, ...T.kids(up).map((g) => g.pos ?? 0));
      const pos = new Map(inner.map((g) => [g.id, ++last]));
      write(kind, (l) => l.filter((g) => g.id !== id).map((g) => (pos.has(g.id) ? { ...g, up, pos: pos.get(g.id) } : g)));
      return up;
    },
  });
})();
