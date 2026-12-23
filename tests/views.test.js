// 观看历史：存得省不省、还原得对不对、分日期、搜索、上限、点开时取完整数据。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), SRC = path.join(__dirname, '..');
let mem = {};
Object.assign(globalThis, { GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem) });
for (const f of ['core', 'query', 'engines', 'dict', 'source', 'local', 'views']) require(path.join(SRC, 'src', f + '.js'));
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
test('搜索：几个词都要有，下划线和空格一样，编号也行', () => {
  mem = {}; BM.act.view(post());
  const p = BM.viewPost('v:yande.re:5', mem['v:yande.re:5']), hit = (t) => BM.viewMatch(p, t);
  assert.deepEqual(['miku', 'hatsune miku', 'hatsune_miku', 'WLOP vocaloid', '5', 'wlop rem'].map(hit), [true, true, true, true, true, false]);
});
test('点开时去原站取完整的，缩略图和看的时间不变', async () => {
  mem = {}; BM.act.view(post());
  const p = BM.viewPost('v:yande.re:5', mem['v:yande.re:5']), t = p.seenAt;
  const raw = { id: 5, tags: 'wlop smile', md5: 'm', rating: 's', score: 3, width: 800, height: 1200, file_url: 'https://files.yande.re/x.jpg', sample_url: 'https://files.yande.re/s.jpg', sample_width: 700, sample_height: 1000, preview_url: 'https://files.yande.re/p.jpg', actual_preview_width: 200, created_at: 1 };
  let asked = 0; const src = new BM.ViewSource(async () => [p], async () => { asked++; return { posts: [raw], tags: {}, pools: [], pool_posts: [] }; });
  await src.resolve(p); await src.resolve(p);
  assert.deepEqual([p.file, p.partial, p.seenAt, p.thumbs[0].url, p.tags.includes('smile'), asked], ['https://files.yande.re/x.jpg', false, t, 'https://files.yande.re/preview.jpg', true, 1]);
  await assert.rejects(src.resolve({ site: 'gone.example', id: 1, partial: true }), /不认识/);
});
