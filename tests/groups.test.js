// 分组：先后顺序、一层套一层、删分组、关注和收藏跟着走。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), SRC = path.join(__dirname, '..');
let mem = {};
Object.assign(globalThis, { GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem) });
for (const f of ['core', 'query', 'engines', 'dict', 'source', 'local', 'subs', 'groups']) require(path.join(SRC, 'src', f + '.js'));
const BM = globalThis.BM, A = BM.act;
const start = (m = {}) => { mem = m; BM.store.fire('subs', m.subs); for (const k of ['subGroups', 'starGroups']) BM.store.fire(k, m[k]); };
const show = (kind) => BM.groupTree(BM.groupList(kind)).flat().map(([g, d]) => '-'.repeat(d) + g.name).join(' ');
const sub = (id, x) => ({ id, host: 'yande.re', name: id, type: 'artist', state: { tags: [id] }, ...x }), of = (id) => mem.subs.find((s) => s.id === id);

test('插队：一般只改动的那一个；有没排过的、挤不下了才重新编号', () => {
  const l = (...p) => p.map((pos, i) => ({ id: 'abcdef'[i], ...(pos == null ? {} : { pos }) }));
  assert.deepEqual(BM.posAt([], 'x', 0), { x: 1 });
  assert.deepEqual(BM.posAt(l(1, 2), 'x', 0), { x: 0 });
  assert.deepEqual(BM.posAt(l(1, 2), 'x', 1), { x: 1.5 });
  assert.deepEqual(BM.posAt(l(1, 2), 'x', 2), { x: 3 });
  assert.deepEqual(BM.posAt(l(1, null), 'x', 1), { x: 2 }, '没排过的都在后面，不用动');
  assert.deepEqual(BM.posAt(l(null, null, null), 'x', 2), { a: 1, b: 2, x: 3 });
  assert.deepEqual(BM.posAt(l(1, 1), 'x', 1), { a: 1, x: 2, b: 3 });
  // 随便插很多次，顺序始终和想要的一样
  let rnd = 5; const R = (n) => (rnd = (rnd * 48271) % 2147483647) % n;
  let want = ['a', 'b', 'c', 'd', 'e'], all = want.map((id) => ({ id })); const sorted = () => [...all].sort((x, y) => BM.byPos(x, y) || (x.id < y.id ? -1 : 1));
  for (let i = 0; i < 600; i++) {
    const id = want[R(5)], n = i % 2 ? 1 : R(5), set = BM.posAt(sorted().filter((x) => x.id !== id), id, n);
    want = want.filter((x) => x !== id); want.splice(n, 0, id);
    all = all.map((x) => (x.id in set ? { ...x, pos: set[x.id] } : x));
    assert.deepEqual(sorted().map((x) => x.id), want);
  }
});
test('分组套分组：新建、挪动、排序；不能放进自己里面', () => {
  start();
  const a = A.groupAdd('subs', '甲'), b = A.groupAdd('subs', '乙'), c = A.groupAdd('subs', '丙', a), d = A.groupAdd('subs', '丁', c);
  assert.equal(show('subs'), '甲 -丙 --丁 乙');
  assert.equal(A.groupMove('subs', a, d), false); assert.equal(A.groupMove('subs', a, a), false);
  A.groupMove('subs', b, '', 0); assert.equal(show('subs'), '乙 甲 -丙 --丁');
  A.groupMove('subs', b, a, 0); assert.equal(show('subs'), '甲 -乙 -丙 --丁');
  A.groupMove('subs', d, ''); A.groupName('subs', d, '丁丁'); assert.equal(show('subs'), '甲 -乙 -丙 丁丁');
  assert.deepEqual([...BM.groupTree(BM.groupList('subs')).under(a)].sort(), [a, b, c].sort());
  assert.equal(show('stars'), '', '关注和收藏各是各的');
});
test('外层没了的放到最外面；绕成圈的会断开，一个都不丢', () => {
  const T = (l) => BM.groupTree(l.map(([id, up]) => ({ id, name: id, up }))).flat().map(([g, d]) => '-'.repeat(d) + g.id).join(' ');
  assert.equal(T([['a', 'gone'], ['b', 'a']]), 'a -b');
  assert.equal(T([['b', 'c'], ['c', 'b'], ['d', 'c']]), 'b -c --d');
  assert.equal(T([['a', 'a'], ['x', 'z'], ['z', 'y'], ['y', 'x']]), 'a x -y --z');
});
test('删分组：里面的关注、收藏和小分组都移到上一层', () => {
  start({ subs: [sub('s1'), sub('s2')], 'c:yande.re:1': { site: 'yande.re', id: 1, tags: ['t'], savedAt: 5 } });
  const a = A.groupAdd('subs', '甲'), b = A.groupAdd('subs', '乙', a), c = A.groupAdd('subs', '丙', b);
  A.moveSub('s1', b, [], 0); assert.deepEqual([of('s1').up, of('s1').pos], [b, 1]);
  assert.equal(A.groupDrop('subs', b), a); assert.equal(show('subs'), '甲 -丙'); assert.deepEqual([of('s1').up, 'pos' in of('s1')], [a, false]);
  A.groupDrop('subs', a); assert.equal(show('subs'), '丙'); assert.ok(!('up' in of('s1'))); assert.equal(mem.subs.length, 2);
  const x = A.groupAdd('stars', '子'), y = A.groupAdd('stars', '丑', x); A.moveStars(['yande.re:1'], y);
  A.groupDrop('stars', y); assert.equal(mem['c:yande.re:1'].up, x); A.groupDrop('stars', x); assert.ok(!('up' in mem['c:yande.re:1'])); assert.equal(mem['c:yande.re:1'].savedAt, 5);
});
test('关注：更新一遍、同步来新名单，都不会丢掉分组', () => {
  start({ subs: [sub('s1', { at: 9 }), sub('s2')] });
  const g = A.groupAdd('subs', '甲'); A.moveSub('s2', g, [], 0); A.moveSub('s1', g, [of('s2')], 0);
  assert.deepEqual(BM.subList().filter((s) => s.up === g).sort(BM.byPos).map((s) => s.id), ['s1', 's2']);
  BM.putSubs([sub('s1'), sub('s2', { up: g, pos: 1 })]); // 别的电脑把 s1 移出去了
  assert.deepEqual([of('s1').up, of('s1').pos, of('s1').at, of('s2').up], [undefined, undefined, 9, g]);
});
test('收藏：再收藏一次还在原来的分组里', () => {
  start({}); const p = BM.makePost({ site: 'yande.re', id: 3, tags: ['a'], thumbs: [] });
  A.star(true, [BM.packPost(p)]); A.moveStars(['yande.re:3', 'yande.re:404'], 'g1'); assert.ok(!mem['c:yande.re:404']);
  A.star(true, [BM.packPost(p)]); assert.equal(mem['c:yande.re:3'].up, 'g1');
  assert.deepEqual([BM.allStars()[0].up, BM.starKeys((x) => x.up === 'g1')], ['g1', ['yande.re:3']]);
});
