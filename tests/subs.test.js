// 关注：名单、更新、合并时间线。用内存代替油猴的存储，站点的返回也是假的。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), SRC = path.join(__dirname, '..');
for (const f of ['core', 'query', 'engines', 'dict', 'source']) require(path.join(SRC, 'src', f + '.js'));
const BM = globalThis.BM;
const mem = {};
Object.assign(globalThis, { GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem) });
for (const f of ['local', 'subs']) require(path.join(SRC, 'src', f + '.js'));
const post = (id, x = {}) => BM.makePost({ site: 'yande.re', id, md5: 'm' + id, tags: 'a', rating: 'g', score: 5, w: 10, h: 10, created: id * 1000, thumbs: [], ...x });
// 让站点返回指定的图，跑完还原
const serve = async (posts, more, run) => { const e = BM.engines.moebooru, old = e.fetchPage; e.fetchPage = async () => { if (posts instanceof Error) throw posts; return { posts, more }; }; try { return await run(); } finally { e.fetchPage = old; } };
const refresh = (posts, more = true) => serve(posts, more, () => BM.act.refreshSubs(BM.subList()));
const only = () => BM.subList()[0], kept = () => mem[`f:${only().id}`].map((p) => p.id);

test('关注：存下最近的图；更新后报告有没有变化', async () => {
  await serve([post(12), post(11)], true, () => BM.act.follow({ host: 'yande.re', name: '某画师', type: 'artist', state: { tags: ['x'], order: 'score', ageN: 3, ageU: 'd' } }));
  assert.deepEqual(only().state, { tags: ['x'] }, '排序和时间范围不带进关注');
  assert.deepEqual(kept(), [12, 11]);
  assert.throws(() => BM.act.follow({ host: 'yande.re', name: '某画师', state: { tags: ['x'] } }), /已关注/);
  assert.equal(await refresh([post(12), post(11)]), false);
  assert.equal(await refresh([post(13), post(12), post(11)]), true);
  assert.deepEqual(kept(), [13, 12, 11]);
  assert.equal(await refresh(BM.times(40, (i) => post(100 - i))), true);
  assert.equal(kept().length, 20, '每个只存 20 张');
});
test('关注：站点报错或突然一张都没有时，留着旧的', async () => {
  await refresh([post(13), post(12)]);
  assert.equal(await refresh(new Error('连不上')), false);
  assert.match(only().err, /连不上/);
  assert.equal(await refresh([], false), false);
  assert.equal(only().err, '');
  assert.deepEqual(kept(), [13, 12]);
});
test('关注：黑名单里的不存', async () => {
  const old = BM.settings.blacklist;
  BM.settings.blacklist = 'bad';
  try { await refresh([post(30, { tags: 'a bad' }), post(20)]); } finally { BM.settings.blacklist = old; }
  assert.deepEqual(kept(), [20]);
});
test('关注：更新途中取消，不会又冒出来', async () => {
  const e = BM.engines.moebooru, old = e.fetchPage, id = only().id;
  e.fetchPage = async () => { BM.act.unfollow(id); return { posts: [post(40)], more: true }; };
  try { await BM.act.refreshSubs(BM.subList()); } finally { e.fetchPage = old; }
  assert.equal(BM.subList().length, 0);
  assert.deepEqual(Object.keys(mem).filter((k) => k.startsWith('f:')), []);
});
test('关注：以前的追更和订阅都保留，新图记录清掉', () => {
  mem.subs = [{ id: 'a', host: 'yande.re', name: '追更的', state: { tags: ['x'] }, last: 50, newest: 52, fresh: 2, thumbs: [], at: 1 }, { id: 'b', host: 'yande.re', name: '订阅的', type: 'artist', state: { tags: ['y'] }, known: [1, 2], floor: 1, ids: [1, 2], keys: ['m1'], fresh: 1, plus: true, readAt: 5, at: 1 }];
  BM.act.unfollow('不存在'); // 顺带让内存里的名单重新读一遍
  assert.deepEqual(BM.subList().map((s) => s.name), ['追更的', '订阅的']);
  assert.deepEqual(Object.keys(mem.subs[1]).sort(), ['at', 'err', 'host', 'id', 'name', 'state', 'type']);
  for (const s of BM.subList()) BM.act.unfollow(s.id);
});
test('聚合页借哪个站：关注或收藏里有 Danbooru 就借它的页面，其他照旧', () => {
  require(path.join(SRC, 'src', 'hub.js'));
  const at = (host, view) => { globalThis.location = new URL(`https://${host}/`); return new URL(BM.hubUrl(view)).host; };
  const put = (...hosts) => { for (const s of BM.subList()) BM.act.unfollow(s.id); mem.subs = hosts.map((host, i) => ({ id: 's' + i, host, name: 'x', state: { tags: ['x'] } })); BM.act.unfollow('不存在'); };
  put('yande.re');
  assert.deepEqual(['yande.re', 'e621.net', 'danbooru.donmai.us'].map((x) => at(x, 'subs')), ['yande.re', 'safebooru.org', 'danbooru.donmai.us']);
  put('yande.re', 'danbooru.donmai.us');
  assert.deepEqual(['yande.re', 'safebooru.org', 'safebooru.donmai.us', 'danbooru.donmai.us'].map((x) => at(x, 'subs')), Array(4).fill('danbooru.donmai.us'));
  assert.equal(at('yande.re', 'search'), 'yande.re');
  assert.equal(at('yande.re', 'stars'), 'yande.re');
  mem['c:danbooru.donmai.us:1'] = {};
  assert.equal(at('yande.re', 'stars'), 'danbooru.donmai.us');
  put('safebooru.donmai.us');
  assert.equal(at('yande.re', 'subs'), 'safebooru.donmai.us');
  put();
});
test('图能不能直接放在当前页面上', () => {
  const can = (host, url) => { globalThis.location = new URL(`https://${host}/`); return BM.canShow(url); };
  const dan = 'https://cdn.donmai.us/a.jpg', gel = 'https://img4.gelbooru.com/a.jpg', yan = 'https://files.yande.re/a.jpg';
  assert.deepEqual([dan, gel, yan].map((u) => can('danbooru.donmai.us', u)), [true, false, false]);
  assert.deepEqual([dan, gel, yan].map((u) => can('safebooru.org', u)), [true, false, true]);
  assert.deepEqual([dan, gel, yan].map((u) => can('gelbooru.com', u)), [true, true, true]);
});
test('关注：只看一个时翻原站，张数和原站一样；取不到就先用存下的', async () => {
  const e = BM.engines.moebooru, old = e.fetchPage, asked = [];
  const s = { id: 'one', host: 'yande.re', name: 'x', type: 'artist', state: { tags: ['x'], ratings: ['g', 's'], minW: 20 } };
  mem['f:one'] = [BM.packPost(post(99))];
  const src = new BM.FeedSource(() => [s], BM.http);
  try {
    e.fetchPage = async (site, { tags, page }) => { asked.push([tags, page]); return { posts: BM.times(40, (i) => 100 - (page - 1) * 40 - i).filter((id) => id > 5).map((id) => post(id, { w: id === 50 ? 10 : 30 })), more: page < 3 }; };
    const plan = await src.plan({ ...BM.emptyState(), tags: ['y'] }), got = [];
    for (let n = 1, r; !r || r.more; n++) got.push(...(r = await src.page(plan, n)).posts);
    assert.equal(got.length, 94, '95 张里只有一张不符合关注自带的宽度条件');
    assert.deepEqual(asked.map((x) => x[1]), [1, 2, 3]);
    assert.match(asked[0][0], /\bx\b/); assert.match(asked[0][0], /\by\b/); assert.match(asked[0][0], /rating:s/);
    e.fetchPage = async () => { throw new Error('连不上'); };
    const r = await src.page(plan, 1);
    assert.deepEqual([r.posts.length, r.more], [1, false]);
    assert.match(r.errors[0], /连不上/);
    await assert.rejects(src.page(plan, 2), /连不上/);
  } finally { e.fetchPage = old; }
});
test('关注：全部合成完整的时间线，一张不漏、不重复、新的在前', async () => {
  const e = BM.engines.moebooru, old = e.fetchPage, asked = [];
  // 甲 100 张、乙 30 张，其中 5 张两边都有；甲存了最近 20 张，乙什么都没存
  const all = { 甲: BM.times(100, (i) => 300 - i * 2), 乙: [...BM.times(25, (i) => 299 - i * 6), 300, 298, 296, 200, 150].sort((a, b) => b - a) };
  const subs = ['甲', '乙'].map((t) => ({ id: t, host: 'yande.re', name: t, type: 'artist', state: { tags: [t] } }));
  mem['f:甲'] = all.甲.slice(0, 20).map((id) => ({ ...BM.packPost(post(id)), savedAt: 1 }));
  const src = new BM.FeedSource(() => subs, BM.http), run = async (from = 1) => { const plan = await src.plan(BM.emptyState()), got = []; for (let n = from, r; !r || r.more; n++) { r = await src.page(plan, n); got.push(...r.posts); assert.deepEqual(r.errors, []); } return got; };
  try {
    e.fetchPage = async (site, { tags, page }) => { asked.push(tags + page); const l = all[tags.trim()]; return { posts: l.slice((page - 1) * 40, page * 40).map((id) => post(id)), more: l.length > page * 40 }; };
    const got = await run(), ids = got.map((p) => p.id), want = [...new Set([...all.甲, ...all.乙])].sort((a, b) => b - a);
    assert.deepEqual(ids, want);
    assert.deepEqual(asked, ['乙1', '甲1', '甲2', '甲3'], '甲先用存下的，用完才去原站');
    assert.deepEqual((await run(2)).map((p) => p.id), want.slice(want.length - (await run(2)).length), '直接跳到第 2 页，后面的一样');
    e.fetchPage = async (site, { tags }) => { if (tags.trim() === '乙') throw new Error('要验证'); return { posts: [], more: false }; };
    const r = await src.page(await src.plan(BM.emptyState()), 1);
    assert.deepEqual([r.posts.length, r.errors], [20, ['yande.re：要验证']], '一个关注出错，别的照常');
  } finally { e.fetchPage = old; delete mem['f:甲']; }
});
test('关注：Gelbooru 按编号推算日期', () => {
  const day = (id) => new Date(BM.whenOf({ site: 'gelbooru.com', id })).toISOString().slice(0, 7);
  assert.deepEqual([day(1000000), day(8500000), day(15270000)], ['2010-12', '2023-04', '2026-11']);
  assert.ok(BM.whenOf({ site: 'gelbooru.com', id: 99e6 }) <= Date.now());
  assert.equal(BM.whenOf({ site: 'gelbooru.com', id: 5, created: 7 }), 7);
});

test('看过的记录：没有上限，不重复，只读用得到的块', () => {
  for (const k in mem) if (k.startsWith('seen:')) delete mem[k];
  const P = (site, id) => ({ site, id, key: `${site}:${id}` });
  for (let id = 1; id <= 60000; id += 3) BM.act.seen('yande.re', id);
  BM.act.seen('yande.re', 1); BM.act.seen('gelbooru.com', 15542153); BM.act.seen('yande.re', '65535'); BM.act.seen('yande.re', 32767); BM.act.seen('yande.re', 32768);
  const all = Object.entries(mem).filter(([k]) => k.startsWith('seen:yande.re:')), n = all.reduce((a, [, v]) => a + v.length, 0);
  assert.equal(n, 20000 + 2); // 32767 本来就在里面；早就超过原来的 8000
  assert.deepEqual(BM.seenAmong([1, 2, 4, 32767, 32768, 59998, 59999, 65535].map((id) => P('yande.re', id))), [1, 4, 32767, 32768, 59998, 65535].map((id) => `yande.re:${id}`));
  assert.deepEqual(BM.seenAmong([P('gelbooru.com', 15542153), P('yande.re', 15542153)]), ['gelbooru.com:15542153']);
  for (const [, v] of all) assert.equal(new TextDecoder().decode(new TextEncoder().encode(JSON.parse(JSON.stringify(v)).normalize('NFC'))), v, '存成文件再读回来不走样');
});
test('看过的记录：旧格式自动转换；导入备份是并进来', () => {
  for (const k in mem) if (k.startsWith('seen:')) delete mem[k];
  mem['seen:yande.re'] = ['5', '40000', '5']; mem['seen:localhost:8080'] = ['7'];
  BM.act.seen('yande.re', 6);
  BM.fixSeen();
  assert.deepEqual(Object.keys(mem).filter((k) => k.startsWith('seen:')).sort(), ['seen:localhost:8080:0', 'seen:yande.re:0', 'seen:yande.re:1']);
  const seen = (ids) => BM.seenAmong(ids.map((id) => ({ site: 'yande.re', id, key: id })));
  assert.deepEqual(seen([5, 6, 7, 40000]), [5, 6, 40000]);
  BM.mergeSeen({ 'seen:yande.re': ['7'], 'seen:yande.re:0': mem['seen:yande.re:0'] });
  assert.deepEqual(seen([5, 6, 7, 40000]), [5, 6, 7, 40000]); assert.equal(mem['seen:yande.re:0'].length, 3);
});

test('取消关注再撤销：分组、排序、在名单里的位置和存下的图都不变；已经又关注上了就不重复', () => {
  for (const s of BM.subList()) BM.act.unfollow(s.id);
  const mk = (n, x) => ({ id: `yande.re|{"tags":["${n}"]}`, host: 'yande.re', name: n, type: 'artist', state: { tags: [n] }, at: 5, err: '', ...x });
  BM.putSubs([mk('甲'), mk('乙', { up: 'g', pos: 3 }), mk('丙')]);
  const id = mk('乙').id; mem[`f:${id}`] = [{ id: 1 }];
  const was = structuredClone(mem), old = BM.act.unfollow(id);
  assert.deepEqual([mem.subs.map((s) => s.name), `f:${id}` in mem], [['甲', '丙'], false]);
  BM.act.refollow(old); assert.deepEqual(mem, was);
  BM.act.refollow(old); assert.equal(mem.subs.length, 3);
  for (const s of BM.subList()) BM.act.unfollow(s.id);
});
