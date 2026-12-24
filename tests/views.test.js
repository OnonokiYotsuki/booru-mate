// 观看历史：存得省不省、还原得对不对、分日期、搜索、上限、点开时取完整数据。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), SRC = path.join(__dirname, '..');
let mem = {};
Object.assign(globalThis, { GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem) });
for (const f of ['core', 'query', 'engines', 'dict', 'source', 'local', 'views', 'stars']) require(path.join(SRC, 'src', f + '.js'));
const BM = globalThis.BM;
BM.settings = structuredClone(BM.DEFAULTS);
const post = (x) => BM.makePost({ site: 'yande.re', id: 5, tags: ['hatsune_miku', 'smile', 'sky'], byType: { artist: ['wlop'], character: ['hatsune_miku'], copyright: ['vocaloid'], general: ['smile', 'sky'] }, rating: 's', ext: 'jpg', w: 800, h: 1200,
  thumbs: [{ url: 'https://files.yande.re/preview.jpg', w: 300 }, { url: 'https://files.yande.re/sample.jpg', w: 1500 }], url: 'https://yande.re/post/show/5', file: 'https://files.yande.re/x.jpg', ...x });

test('存进去再取出来：缩略图、名字、尺寸、链接都在，普通标签和大图不存', () => {
  mem = {}; BM.act.view(post());
  const raw = mem['v:yande.re:5'], p = BM.viewPost('v:yande.re:5', raw);
  assert.ok(JSON.stringify(raw).length < 200);
  assert.deepEqual([p.key, p.url, p.thumbs, p.w, p.h, p.rating, p.kind, p.partial], ['yande.re:5', 'https://yande.re/post/show/5', [{ url: 'https://files.yande.re/preview.jpg', w: 300 }], 800, 1200, 's', 'still', true]);
  assert.deepEqual(p.tags, ['wlop', 'hatsune_miku', 'vocaloid']);
  assert.ok(Math.abs(p.savedAt - Date.now()) < 1000);
});
test('再看一次：还是一条，时间更新；单图页给的大图不顶掉已有的小图', () => {
  mem = {}; BM.act.view(post()); mem['v:yande.re:5'][0] = 1000;
  BM.act.view(post({ thumbs: [{ url: 'https://files.yande.re/big.jpg', w: 850 }] }));
  assert.equal(Object.keys(mem).length, 1);
  assert.ok(mem['v:yande.re:5'][0] > 1000); assert.equal(mem['v:yande.re:5'][1], 'https://files.yande.re/preview.jpg');
});
test('认不出的站也能还原链接', () => {
  mem = {}; BM.act.view(post({ site: 'gone.example', url: 'https://gone.example/p/5' }));
  assert.equal(BM.viewPost('v:gone.example:5', mem['v:gone.example:5']).url, 'https://gone.example/p/5');
});
test('最多留 5000 张，丢掉的是最早看的', () => {
  mem = {}; for (let i = 1; i <= 5100; i++) mem[`v:yande.re:${i}`] = [i, '', 0, '', '', 0, 0, '', [], [], []];
  BM.act.view(post({ id: 9999 }));
  assert.equal(Object.keys(mem).length, 5000); assert.ok(mem['v:yande.re:9999']); assert.ok(!mem['v:yande.re:101']); assert.ok(mem['v:yande.re:102']);
});
test('分日期：最近 14 个有记录的日子一天一行，再早的按月', () => {
  const at = (d) => ({ savedAt: +new Date(`${d}T12:00:00`) }), l = [];
  for (let i = 20; i >= 5; i--) l.push(at(`2026-12-${String(i).padStart(2, '0')}`));
  l.push(at('2026-10-02'), at('2026-10-01'), at('2025-10-01'));
  const g = BM.viewGroups(l);
  assert.equal(g.length, 17); assert.deepEqual(g[0], ['2026-12-20', 1]); assert.deepEqual(g.slice(13), [['2026-12-07', 1], ['2026-12', 16], ['2026-10', 2], ['2025-10', 1]]);
});
// 三张图：1 初音 竖图 s，2 初音（另一个名字） 横图 g，3 没存尺寸和分级
const three = () => {
  mem = {}; BM.act.view(post({ id: 1 }));
  BM.act.view(post({ id: 2, w: 3000, h: 2000, rating: 'g', byType: { artist: ['wlop_fan'], character: ['hatsune_miku_(racing)'], copyright: ['vocaloid'] } }));
  BM.act.view(post({ id: 3, w: 0, h: 0, rating: '', byType: { artist: ['huke'], character: [], copyright: [] } }));
  return Object.entries(mem).map(([k, x]) => BM.viewPost(k, x)).sort((a, b) => a.id - b.id);
};
const pick = (l, c) => l.filter(BM.viewTest(l, BM.expand(c))).map((p) => p.id);
test('搜索：正好是名字就只认它，不然含有就算；几个词都要有，能排除，编号也行', () => {
  const l = three(), f = (...tags) => pick(l, { tags });
  assert.deepEqual([f('wlop'), f('wlo'), f('hatsune_miku'), f('miku'), f('MIKU', 'vocal'), f('wlop', 'huke'), f('-wlop'), f('~wlop', '~huke'), f('3'), f('smile'), f('hats*')],
    [[1], [1, 2], [1], [1, 2], [1, 2], [], [2, 3], [1, 3], [3], [], [1, 2]]);
  assert.deepEqual(f('初音未来'), BM.tr('hatsune_miku').includes('初音未来') ? [1] : []);
  assert.deepEqual(BM.viewFind(BM.viewNames(l), 'wlop').map((x) => [x.name, x.type, x.count]), [['wlop', 'artist', 1], ['wlop_fan', 'artist', 1]]);
});
test('点开过的图取回了全部标签，搜索和提示还是只认名字', () => {
  const l = three(); Object.assign(l[0], post({ id: 1 }), { partial: false });
  assert.deepEqual([pick(l, { tags: ['smile'] }), BM.viewFind(BM.viewNames(l), 'smile')], [[], []]);
});
test('按条件筛：不知道尺寸、分级的照常显示，删除时不算进去', () => {
  const l = three(), sure = (c) => l.filter(BM.viewTest(l, BM.expand(c))).filter((p) => BM.viewSure(p, BM.expand(c))).map((p) => p.id);
  for (const [c, see, del] of [[{ orient: 'port' }, [1, 3], [1]], [{ hires: true }, [2, 3], [2]], [{ ratings: ['s'] }, [1, 3], [1]], [{ minW: 2000 }, [2, 3], [2]], [{ media: ['still'] }, [1, 2, 3], [1, 2, 3]], [{}, [1, 2, 3], [1, 2, 3]]]) assert.deepEqual([pick(l, c), sure(c)], [see, del], JSON.stringify(c));
});
test('筛不准的条件不收，换条件要重新取数', async () => {
  const s = new BM.ViewSource(async () => [], null, () => []);
  assert.deepEqual(s.keep({ tags: ['a'], score: '>=5', ageN: 1, excl: ['ai'], orient: 'land', order: 'score' }), { tags: ['a'], orient: 'land' });
  assert.equal(s.keep({ order: 'random' }).order, 'random');
  const k = async (c) => (await s.plan(BM.expand(c))).key;
  assert.notEqual(await k({ orient: 'land' }), await k({})); assert.equal((await s.plan(BM.expand({ tags: ['a'] }))).local.length, 0);
});
test('黑名单：没存的标签当作不知道，不会因为「-标签」误伤', () => {
  const l = three(), hit = (rule) => l.filter((p) => BM.matchAll(BM.tokenize(rule), p)).map((p) => p.id);
  assert.deepEqual([hit('wlop'), hit('rating:s -solo'), hit('smile'), hit('rating:g')], [[1], [], [], [2]]);
});
test('点开时去原站取完整的，缩略图和看的时间不变', async () => {
  mem = {}; BM.act.view(post());
  const p = BM.viewPost('v:yande.re:5', mem['v:yande.re:5']), t = p.seenAt;
  const raw = { id: 5, tags: 'wlop smile', md5: 'm', rating: 's', score: 3, width: 800, height: 1200, file_url: 'https://files.yande.re/x.jpg', sample_url: 'https://files.yande.re/s.jpg', sample_width: 700, sample_height: 1000, preview_url: 'https://files.yande.re/p.jpg', actual_preview_width: 200, created_at: 1 };
  let asked = 0; const src = new BM.ViewSource(async () => [p], async () => { asked++; return { posts: [raw], tags: {}, pools: [], pool_posts: [] }; });
  await src.resolve(p); await src.resolve(p);
  assert.deepEqual([p.file, p.partial, p.seenAt, p.thumbs[0].url, p.tags.includes('smile'), asked], ['https://files.yande.re/x.jpg', false, t, 'https://files.yande.re/preview.jpg', true, 1]);
  await assert.rejects(src.resolve({ site: 'gone.example', id: 1, partial: true }), /不支持/);
});

test('收藏页：默认最近收藏在前，能反过来；「时间」按收藏时间算；提示只列收藏里有的标签', async () => {
  const day = 864e5, now = Date.now(), l = [post({ id: 1, savedAt: now - 9 * day, created: now }), post({ id: 2, savedAt: now - 1000, created: 1000, tags: ['hatsune_miku', 'long_hair'] }), post({ id: 3, savedAt: now - 2 * day, tags: ['mika'] })];
  const src = new BM.StarSource(async () => l, null); src.shown = () => l;
  const ids = async (c) => { const st = BM.expand(c), plan = await src.plan(st), test = BM.makeFilter(st, { when: src.when }); return (await src.page(plan, 1)).posts.filter((p) => !test(p)).map((p) => p.id); };
  assert.deepEqual([await ids({}), await ids({ order: 'oldest' }), await ids({ ageN: 1, ageU: 'w' })], [[2, 3, 1], [1, 3, 2], [2, 3]]);
  assert.deepEqual(src.own('mik').map((x) => [x.name, x.count, x.type]), [['hatsune_miku', 2, 'character'], ['mika', 1, 'general']]);
  assert.equal(src.own('mika')[0].name, 'mika'); assert.deepEqual(src.own('long_h').map((x) => x.name), ['long_hair']); assert.deepEqual(src.own('没有的'), []);
  assert.ok(src.own('初音').some((x) => x.name === 'hatsune_miku'));
});
test('「不标记」只管显示：以前选的仍不记录，现在选的照常记录', async () => {
  const load = async (settings) => { mem = settings ? { settings } : {}; BM.settings = structuredClone(BM.DEFAULTS); await BM.loadSettings(); return BM.settings.logViews; };
  assert.equal(await load(), true);
  assert.equal(await load({ seen: 'dim' }), true);
  assert.equal(await load({ seen: 'off' }), false, '旧版本选的'); assert.equal(mem.settings.logViews, false, '存下来，之后改成淡化也不会自己开始记');
  assert.equal(await load({ seen: 'off', logViews: true }), true, '新版本选的');
  BM.settings = structuredClone(BM.DEFAULTS);
});
