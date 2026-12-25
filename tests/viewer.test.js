// 看图器：叠在一起的图怎么认、怎么切换，← → 从哪里接着翻。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
Object.assign(globalThis, { GM_getValue: () => undefined, GM_setValue: () => {}, GM_deleteValue: () => {}, GM_listValues: () => [] });
for (const f of ['core', 'viewer']) require(path.join(__dirname, '..', 'src', f + '.js'));
const BM = globalThis.BM;
const make = () => {
  const [a, b, b2, b3, c] = ['a', 'b', 'b2', 'b3', 'c'].map((key) => ({ key }));
  b.stack = [b2, b3];
  const v = new BM.Viewer({ visible: [a, b, c], more: false, toast: () => {} });
  v.stopSlide = () => {};
  v.show = (p) => { v.post = p; v.at = Math.max(0, v.index); };
  return { v, a, b, b2, b3, c };
};

test('一组里不管正在看哪张，都认得出整组；没叠的是空的', () => {
  const { v, a, b, b2, b3 } = make();
  for (const p of [b, b2, b3]) { v.show(p); assert.deepEqual(v.pile, [b, b2, b3]); assert.equal(v.index, 1); }
  v.show(a); assert.deepEqual(v.pile, []);
});
test('↑ ↓ 在组里循环，没叠时不动', () => {
  const { v, a, b, b2, b3 } = make();
  v.show(b); v.turn(1); assert.equal(v.post, b2); v.turn(1); assert.equal(v.post, b3); v.turn(1); assert.equal(v.post, b); v.turn(-1); assert.equal(v.post, b3);
  v.show(a); v.turn(1); assert.equal(v.post, a);
});
test('看着叠在下面的图时，← → 翻到这一组的前后', async () => {
  const { v, a, b3, c } = make();
  v.show(b3); await v.go(1); assert.equal(v.post, c);
  v.show(b3); await v.go(-1); assert.equal(v.post, a);
});
test('在图墙上展开了，← → 逐张翻，仍认得出是一组', async () => {
  const { v, a, b, b2, b3, c } = make();
  v.app.visible = [a, b, b2, b3, c];
  v.show(b2); assert.deepEqual(v.pile, [b, b2, b3]); assert.equal(v.index, 2);
  await v.go(1); assert.equal(v.post, b3);
});
