// 运行：node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
for (const f of ['core', 'query', 'engines', 'dict', 'source', 'same']) require(path.join(__dirname, '../src', f + '.js'));
const BM = globalThis.BM, E = BM.engines;
const st = (o) => ({ ...BM.emptyState(), ...o });
const tags = (e, o, opt) => E[e].compile(st(o), opt).tags;
const post = (o) => BM.makePost({ site: 'x', id: 1, tags: '1girl solo', rating: 'g', thumbs: [], ext: 'jpg', w: 100, h: 200, score: 5, ...o });

test('范围输入的各种写法', () => {
  assert.deepEqual(BM.parseRange('10'), { min: 10 });
  assert.deepEqual(BM.parseRange('>10'), { min: 11 });
  assert.deepEqual(BM.parseRange('≥10'), { min: 10 });
  assert.deepEqual(BM.parseRange('< 5'), { max: 4 });
  assert.deepEqual(BM.parseRange('10..50'), { min: 10, max: 50 });
  assert.deepEqual(BM.parseRange('..50'), { max: 50 });
  assert.equal(BM.parseRange('abc'), null);
  assert.equal(BM.parseRange('..'), null);
});

test('Danbooru 语法', () => {
  assert.equal(tags('danbooru', { tags: ['1girl'], ratings: ['g', 's'], score: '>=10', fav: '>=50', ageN: 7, ageU: 'd', orient: 'land', hires: true, order: 'score' }), '1girl order:score rating:g,s score:>=10 favcount:>=50 age:<7d ratio:>1 mpixels:>=4');
  assert.equal(tags('danbooru', { media: ['gif', 'video'], ageN: 2, ageU: 'm' }), 'age:<2mo filetype:gif,zip,mp4,webm');
});
test('Moebooru 语法：分级不写两个 -rating', () => {
  assert.equal(tags('moebooru', { ratings: ['g', 's'] }), 'rating:s');
  assert.equal(tags('moebooru', { ratings: ['q', 'e'] }), '-rating:s');
  assert.equal(tags('moebooru', { ratings: ['g', 's', 'q'] }), '-rating:e');
  assert.equal(tags('moebooru', { score: '10..50', minW: 1920 }), 'score:10..50 width:1920..');
  assert.match(tags('moebooru', { ageN: 1, ageU: 'w' }), /^date:>=\d{4}-\d\d-\d\d$/);
});
test('Gelbooru 语法', () => {
  assert.equal(tags('gelbooru', { ratings: ['g'] }), 'rating:general');
  assert.equal(tags('gelbooru', { ratings: ['g', 's'] }), '-rating:questionable -rating:explicit');
  assert.equal(tags('gelbooru', { order: 'score', score: '10..50', excl: ['ai'] }), 'sort:score:desc score:>=10 score:<=50 -ai-generated -ai-assisted');
  assert.equal(tags('gelbooru02', { ratings: ['g', 's'] }), 'rating:safe');
});
test('e621 语法', () => {
  assert.equal(tags('e621', { media: ['still'], order: 'rank' }), 'order:hot -type:gif -type:webm -type:mp4');
});

test('网址读回来和原状态一致', () => {
  const cases = [
    ['danbooru', { tags: ['1girl', '-comic'], ratings: ['g', 's'], score: '>=10', fav: '>=50', ageN: 3, ageU: 'm', orient: 'port', hires: true, order: 'fav', media: ['still'] }],
    ['danbooru', { tags: ['hatsune_miku_(cosplay)', 're:zero_kara_hajimeru_isekai_seikatsu'], order: 'random' }],
    ['moebooru', { tags: ['dress'], ratings: ['q', 'e'], score: '>=30', minW: 1920, order: 'score', ageN: 5, ageU: 'd' }],
    ['gelbooru', { tags: ['solo'], ratings: ['g', 's'], score: '10..50', order: 'updated' }],
    ['gelbooru02', { ratings: ['q'], order: 'mpixels' }],
    ['e621', { tags: ['canine'], ratings: ['g', 's', 'q'], order: 'rank', fav: '<=9' }],
  ];
  for (const [e, o] of cases) assert.ok(BM.sameState(E[e].parse(tags(e, o)), st(o)), `${e} ${tags(e, o)} => ${JSON.stringify(BM.compact(E[e].parse(tags(e, o))))}`);
});
test('网址表达不了的条件走 #bm，且标签被改动后作废', () => {
  const site = BM.siteOf('yande.re'), s = st({ tags: ['dress'], orient: 'land', excl: ['comic'] });
  const url = BM.buildListUrl(site, s, E.moebooru.compile(s), 3), r = BM.readListUrl(site, url);
  assert.ok(BM.sameState(r.state, s)); assert.equal(r.page, 3);
  const other = BM.readListUrl(site, url.replace('tags=dress', 'tags=hat'));
  assert.deepEqual(other.state.tags, ['hat']); assert.equal(other.state.orient, '');
});
test('读懂用户手写的查询', () => {
  const p = E.danbooru.parse('1girl rating:general,sensitive order:score score:>10 user:abc source:"a b" date:2020-01-01');
  assert.deepEqual(p.tags, ['1girl', 'user:abc', 'source:"a b"', 'date:2020-01-01']);
  assert.deepEqual(p.ratings, ['g', 's']); assert.equal(p.order, 'score'); assert.equal(p.score, '>=11');
  assert.deepEqual(E.danbooru.parse('-rating:e').ratings, ['g', 's', 'q']);
  assert.deepEqual(E.moebooru.parse('rating:safe').ratings, ['g', 's']);
});

test('标签超限：最少见的留给服务器，其余本地筛', () => {
  const s = st({ tags: ['1girl', 'solo', 'hatsune_miku', '-comic'], ratings: ['g'] });
  const r = E.danbooru.compile(s, { limit: 2, counts: { '1girl': 7e6, solo: 6e6, hatsune_miku: 15e4 } });
  assert.equal(r.tags, 'solo hatsune_miku rating:g'); assert.deepEqual(r.local.sort(), ['-comic', '1girl']); assert.equal(r.over, false);
  const o = E.danbooru.compile({ ...s, order: 'score' }, { limit: 2, counts: { '1girl': 7e6, solo: 6e6, hatsune_miku: 15e4 } });
  assert.equal(o.tags, 'hatsune_miku order:score rating:g');
});
test('标签超限：免费元标签不占名额，服务器专属的优先保留', () => {
  assert.equal(E.danbooru.compile(st({ tags: ['a', 'b', 'id:>5', 'width:>=100'] }), { limit: 2 }).local.length, 0);
  const r = E.danbooru.compile(st({ tags: ['1girl', 'solo', 'pool:123'] }), { limit: 2 });
  assert.ok(r.tags.includes('pool:123')); assert.equal(r.over, false);
  assert.equal(E.danbooru.compile(st({ tags: ['pool:1', 'user:a', 'fav:b'] }), { limit: 2 }).over, true);
  assert.equal(E.danbooru.compile(st({ tags: ['(', 'a', 'or', 'b', ')', 'c'] }), { limit: 2 }).over, true);
});
test('标签超限：别名（图数为 0）不能放到本地误杀', () => {
  const r = E.danbooru.compile(st({ tags: ['1girl', 'solo', 'miku'] }), { limit: 2, counts: { '1girl': 7e6, solo: 6e6, miku: 0 } });
  assert.ok(r.tags.includes('miku'), r.tags);
});

test('本地筛选', () => {
  const f = (o, p, opt) => BM.makeFilter(st(o), opt)(post(p));
  assert.equal(f({ orient: 'port' }, {}), ''); assert.equal(f({ orient: 'land' }, {}), 'cond');
  assert.equal(f({ orient: 'square' }, { w: 1000, h: 1010 }), '');
  assert.equal(f({ score: '>=6' }, {}), 'cond'); assert.equal(f({ fav: '>=6' }, { fav: null }), '', '没有收藏数时放行');
  assert.equal(f({ media: ['video'] }, { ext: 'mp4' }), ''); assert.equal(f({ media: ['still'] }, { ext: 'gif' }), 'cond');
  assert.equal(f({ hires: true }, { w: 0, h: 0 }), '', '没有尺寸时放行');
  assert.equal(f({ excl: ['ai'] }, { tags: 'x ai-generated' }), 'cond');
  assert.equal(f({}, {}, { localTags: ['solo', '-comic'] }), ''); assert.equal(f({}, {}, { localTags: ['-solo'] }), 'cond');
  assert.equal(f({}, {}, { localTags: ['~hat', '~solo'] }), ''); assert.equal(f({}, {}, { localTags: ['~hat', '~shoes'] }), 'cond');
  assert.equal(f({}, {}, { localTags: ['so*'] }), '');
  assert.equal(f({ ratings: ['g', 's'] }, { rating: 'g', levels3: true }), ''); assert.equal(f({ ratings: ['q'] }, { rating: 'g' }), 'cond');
});
test('黑名单：同行都满足才命中', () => {
  const b = BM.parseBlacklist('guro\nfurry rating:e\nscore:<0 # 注释\nsolo -1girl');
  const hit = (p) => BM.makeFilter(st({}), { blacklist: b })(post(p)) === 'black';
  assert.equal(hit({}), false); assert.equal(hit({ tags: 'guro' }), true); assert.equal(hit({ tags: 'furry' }), false); assert.equal(hit({ tags: 'furry', rating: 'e' }), true);
  assert.equal(hit({ score: -1 }), true); assert.equal(hit({ tags: 'solo 1boy' }), true);
  assert.equal(BM.matchToken('ratio:>1', post({ w: 150, h: 100 })), true);
  assert.equal(BM.matchToken('rating:s', post({ levels3: true })), true);
});
const stack = (l, open = []) => BM.stackPosts(l, new Set(open), BM.linkSame(l, new Map()));
test('去重：父子图、同一文件叠起来，能展开再收起', () => {
  const P = [post({ id: 1, parent: 9 }), post({ id: 2, w: 300 }), post({ id: 9, hasChildren: true }), post({ id: 3, md5: 'a', w: 500 }), post({ id: 4, md5: 'a', w: 700 }), post({ id: 5, parent: 9 })];
  const r = stack(P);
  assert.deepEqual(r.out.map((p) => p.id), [1, 2, 3]); assert.equal(r.folded, 3); assert.deepEqual(P[0].stack.map((p) => p.id), [9, 5]);
  const o = stack(P, ['x:1']);
  assert.deepEqual(o.out.map((p) => p.id), [1, 9, 5, 2, 3]); assert.equal(o.folded, 1); assert.equal(P[0].stack.length, 2);
});
test('去重：看画面认重传和换尺寸，后来的图不改动前面的', () => {
  const px = (f) => { const a = new Uint8ClampedArray(32 * 32 * 4); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) a.set([...f(x, y), 255], (y * 32 + x) * 4); return a; };
  const A = BM.lookFrom(px((x, y) => [x * 8, y * 8, 90])), A2 = BM.lookFrom(px((x, y) => [x * 7 + 20, y * 7 + 20, 100])), B = BM.lookFrom(px((x, y) => [255 - x * 8, y * 4, 30]));
  assert.ok(BM.alike(A, A2) > 0.98); assert.ok(BM.alike(A, B) < 0.9);
  assert.equal(BM.lookFrom(px(() => [200, 200, 200])), null); // 纯色比不出来
  const P = [post({ id: 1, tags: 'a' }), post({ id: 2, tags: 'b', w: 1000, h: 2010 }), post({ id: 3, tags: 'c' }), post({ id: 4, tags: 'd', w: 200, h: 100 })];
  P[0].look = P[3].look = A; P[1].look = A2; P[2].look = B;
  assert.deepEqual(stack(P).out.map((p) => p.id), [1, 3, 4]); // 4 的长宽比不同
  for (let n = 1; n <= P.length; n++) { const s = stack(P.slice(0, n)).out; assert.deepEqual(s, stack(P).out.slice(0, s.length)); }
});
test('去重：标成父子图但画面完全不同的不叠；画面晚到会重比，比过的不重复比', () => {
  const v = (n) => { const a = new Float32Array(192); a[n] = 1; return a; };
  const P = [post({ id: 1, tags: 'a', hasChildren: true }), post({ id: 2, tags: 'b', parent: 1 }), post({ id: 3, tags: 'c', parent: 1 })], links = new Map(), ids = () => BM.stackPosts(P, new Set(), links).out.map((p) => p.id);
  BM.linkSame(P, links); assert.deepEqual(ids(), [1]); // 还没画面，先信原站
  P[0].look = v(0); P[1].look = v(0); P[2].look = v(5);
  BM.linkSame(P, links, P); assert.deepEqual(ids(), [1, 3]); assert.deepEqual(links.get(P[0]), [P[1]]);
  P.push(post({ id: 4, tags: 'd', look: v(5) })); BM.linkSame(P, links); assert.deepEqual(ids(), [1, 3]); assert.deepEqual(P[2].stack.map((p) => p.id), [4]);
  assert.deepEqual(BM.stackPosts(P.slice(1), new Set(), links).out.map((p) => p.id), [2, 3]); // 代表图被筛掉时，由下一张顶上
});
test('去重：拿不到画面时，同画师、同比例、标签几乎一样才算', () => {
  const T = 'sheep_artist 1girl solo hat dress blue_eyes long_hair smile sky tree', mk = (id, tags, o) => post({ id, tags, byType: { artist: ['sheep_artist'] }, w: 1000, h: 1500, ...o });
  const ids = (l) => stack(l).out.map((p) => p.id);
  assert.deepEqual(ids([mk(1, T), mk(2, `${T} highres commentary_request`, { w: 2000, h: 3000 })]), [1]);
  assert.deepEqual(ids([mk(1, T), mk(2, T.replace('hat dress smile', '').replace('sky tree', 'sitting chair'))]), [1, 2]);
  assert.deepEqual(ids([mk(1, T), mk(2, T, { w: 1100 })]), [1, 2]);
  assert.deepEqual(ids([mk(1, T), post({ id: 2, tags: T.replace('sheep_artist ', ''), w: 1000, h: 1500 })]), [1, 2]);
});

test('文件名：去掉非法字符和多余分隔符', () => {
  const p = post({ site: 'yande.re', id: 7, md5: 'ff', byType: { artist: ['a/b:c'], character: [] }, ext: 'png' });
  assert.equal(BM.fileName(p, '{site}/{artist}/{id}_{character}_{md5}.{ext}'), 'booru/yande.re/a_b_c/7_ff.png');
  assert.equal(BM.fileName(p, '{id}_{character}.{ext}'), 'booru/7.png');
  assert.equal(BM.fileName(p, '../{id}'), 'booru/7.png');
  assert.equal(BM.fileName({ ...p, byType: null }, '{artist}/{id}'), 'booru/未知画师/7.png');
});
test('AI 提示词', () => {
  const p = post({ tags: 'highres long_hair hatsune_miku_(append) 1girl', byType: { character: ['hatsune_miku_(append)'], general: ['long_hair', '1girl'], meta: ['highres'] } });
  assert.equal(BM.toPrompt(p), '1girl, hatsune miku \\(append\\), long hair');
});
test('Gelbooru 网页解析', () => {
  const html = `<article class="thumbnail-preview"><a id="p15" href="x"><img src="https://img4.gelbooru.com/thumbnails/12/23/thumbnail_122365d53015d7e0b8655a63fb097c25.jpg" title=" 1girl fiona_(zoids) it&#039;s  score:7 rating:sensitive" alt="Rule 34 | x"/></a></article>
  <li class="tag-type-artist"><a href="index.php?page=wiki&amp;s=list&amp;search=a">?</a> <a href="index.php?page=post&amp;s=list&amp;tags=ibuki_%28sgw%29">ibuki (sgw)</a></li>`;
  const [p] = BM.parseGelbooruList(html);
  assert.deepEqual([p.id, p.score, p.rating, p.md5], [15, '7', 's', '122365d53015d7e0b8655a63fb097c25']);
  assert.deepEqual(p.tags, ['1girl', 'fiona_(zoids)', "it's"]);
  assert.deepEqual(BM.parseTagTypes(html), { artist: ['ibuki_(sgw)'] });
});

test('Moebooru 随机：按总数自己洗牌，不重复、不漏、能到底', async () => {
  const site = BM.siteOf('yande.re'), all = Array.from({ length: 95 }, (_, i) => ({ id: i + 1, tags: 'a', rating: 's', width: 1, height: 1 }));
  const get = async (u) => {
    const q = new URL(u).searchParams, n = +q.get('limit');
    assert.equal(q.get('tags'), 'rating:s date:>=2026-12-16');
    return u.includes('post.xml') ? '<posts count="95" offset="0">' : { posts: all.slice((q.get('page') - 1) * n, q.get('page') * n) };
  };
  const seen = []; let r, page = 0;
  do { r = await E.moebooru.fetchPage(site, { tags: 'rating:s date:>=2026-12-16 order:random', page: ++page, limit: 40, random: true }, get); seen.push(...r.posts.map((p) => p.id)); } while (!r.done && page < 9);
  assert.equal(page, 3);
  assert.equal(new Set(seen).size, 95);
  assert.equal(seen.length, 95);
  assert.notDeepEqual(seen, [...seen].sort((a, b) => a - b));
});
test('Moebooru 随机：结果极多时用站点自带的', async () => {
  const urls = [];
  const draw = (page) => E.moebooru.fetchPage(BM.siteOf('yande.re'), { tags: 'rating:s order:random', page, limit: 40, random: true }, async (u) => { urls.push(decodeURIComponent(u)); return u.includes('post.xml') ? '<posts count="455353" offset="0">' : { posts: [{ id: 1, tags: 'a', rating: 's' }] }; });
  const r = await draw(1);
  assert.match(urls[1], /order:random/);
  assert.equal(r.more, true);
  await draw(2);
  assert.equal(urls.filter((u) => u.includes('post.xml')).length, 1, '总数只问一次');
});

// ---------- 油猴脚本版 ----------
const fs = require('node:fs'), SRC = path.join(__dirname, '..');
test('聚合：慢站不拖住别人，到了再补，不漏不重', async () => {
  const src = new BM.MultiSource(['yande.re', 'konachan.net', 'safebooru.org'].map((h) => BM.siteOf(h)), () => {});
  src.grace = 30;
  const asked = [[], [], []], delay = [150, 1, 1];
  src.subs.forEach((s, i) => {
    s.plan = async () => ({ key: String(i), local: [] });
    s.page = async (p, n, signal) => {
      asked[i].push(n);
      await BM.sleep(delay[i]);
      signal?.throwIfAborted();
      if (i === 1 && n === 2) throw new Error('坏了');
      return { posts: [1, 2].map((k) => post({ site: s.site.host, id: n * 10 + k, md5: k === 1 ? `same${n}` : `${i}-${n}` })), more: n < 3 };
    };
  });
  const plan = await src.plan(st({ tags: ['a'] })), t0 = Date.now();
  let rang = 0; plan.onLate = () => rang++;
  const a = await src.page(plan, 1);
  assert.ok(Date.now() - t0 < 120, '不该等慢站');
  assert.deepEqual(a.waiting, ['yande.re']);
  assert.equal(a.posts.length, 3); // 两站各 2 张，其中 1 张相同
  assert.equal(a.more, true);
  await BM.sleep(200);
  assert.equal(rang, 1);
  assert.equal(plan.hasLate(), true);
  const b = await src.page(plan, 2);
  assert.equal(b.late, true);
  assert.deepEqual(b.posts.map((p) => p.site + p.id), ['yande.re12']); // 重复的那张并进先来的
  assert.deepEqual(asked, [[1], [1], [1]]); // 取迟到的图时不多翻别站
  delay[0] = 1;
  const c = await src.page(plan, 2);
  assert.deepEqual(asked, [[1, 2], [1, 2], [1, 2]]);
  assert.equal(c.errors.length, 1);
  const d = await src.page(plan, 3);
  assert.deepEqual(asked, [[1, 2, 3], [1, 2], [1, 2, 3]]); // 出错的站不再问
  assert.equal(d.more, false);
  const ac = new AbortController(), p2 = await src.plan(st({ tags: ['a'] })), run = src.page(p2, 1, ac.signal);
  ac.abort();
  await assert.rejects(run, { name: 'AbortError' });
});
test('不用会被图站自带的 Prototype.js 改坏的写法', () => {
  for (const f of fs.readdirSync(path.join(SRC, 'src'))) {
    const code = fs.readFileSync(path.join(SRC, 'src', f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\bArray\.from\(/, f);
    assert.doesNotMatch(code, /\.remove\(\)/, f);
    assert.doesNotMatch(code, /\bchrome\./, f);
  }
});
test('zip 能被标准工具读，重名自动改名', async () => {
  globalThis.addEventListener ||= () => {};
  require(path.join(SRC, 'src/download.js'));
  const z = await BM.zip([{ name: '站/画师/图 1.txt', blob: new Blob(['你好']) }, { name: '站/画师/图 1.txt', blob: new Blob(['two']) }, { name: 'b.bin', blob: new Blob([new Uint8Array(70000).fill(7)]) }]);
  const f = path.join(require('node:os').tmpdir(), `bm-${process.pid}.zip`);
  fs.writeFileSync(f, Buffer.from(await z.arrayBuffer()));
  try {
    const py = `import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps([[n,len(z.read(n))] for n in z.namelist()]))`;
    const r = require('node:child_process').spawnSync('python', ['-I', '-c', py, f], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), [['站/画师/图 1.txt', 6], ['站/画师/图 1 (2).txt', 3], ['b.bin', 70000]]);
  } finally { fs.unlinkSync(f); }
});
test('默认下载模式下把文件夹换成横杠', () => assert.equal(BM.flatName('booru/yande.re/某画师/7_初音.png'), 'yande.re - 某画师 - 7_初音.png'));
test('来源取第一个网址，pixiv 图片直链换成作品页', () => {
  const S = BM.sourceUrl;
  assert.equal(S('https://twitter.com/a/status/1'), 'https://twitter.com/a/status/1');
  assert.equal(S('https://i.pximg.net/img-original/img/2024/01/02/03/04/05/114514_p0.png'), 'https://www.pixiv.net/artworks/114514');
  assert.equal(S('https://i.pximg.net/img-original/img/2024/01/02/03/04/05/114514-0a1b2c_p0.jpg'), 'https://www.pixiv.net/artworks/114514');
  assert.equal(S('http://img18.pixiv.net/img/someone/233.jpg'), 'https://www.pixiv.net/artworks/233');
  assert.equal(S('https://pixiv.pximg.net/fanbox/public/images/post/99/cover/abc.jpeg'), 'https://pixiv.pximg.net/fanbox/public/images/post/99/cover/abc.jpeg');
  assert.equal(S('https://a.example/1 https://b.example/2'), 'https://a.example/1');
  assert.equal(S('https://a.example/#id=1&amp;g=all'), 'https://a.example/#id=1&g=all');
  for (const x of ['Comic Market 99', 'javascript:alert(1)', 'http://', '', null, undefined]) assert.equal(S(x), '', String(x));
});
test('取图：Gelbooru 带上来源页面，别的站不带；拿回来的是网页就算失败', async () => {
  const sent = [], reply = { type: 'image/jpeg' };
  globalThis.GM_xmlhttpRequest = (o) => { sent.push(o.headers); o.onload({ status: 200, response: reply }); };
  await BM.blob('https://img4.gelbooru.com/images/a.jpg');
  await BM.blob('https://files.yande.re/image/a.jpg');
  await BM.blob('https://gelbooru.com.example.com/a.jpg');
  assert.deepEqual(sent, [{ Referer: 'https://gelbooru.com/' }, undefined, undefined]);
  reply.type = 'text/html; charset=UTF-8';
  await assert.rejects(BM.blob('https://img4.gelbooru.com/images/a.jpg'), /不是图片/);
});

test('聚合：没给结果的站连同原因一起交出来，别的站照常', async () => {
  const src = new BM.MultiSource(['yande.re', 'konachan.net'].map((h) => BM.siteOf(h)), () => {});
  src.subs.forEach((s, i) => { s.plan = async () => ({ key: String(i), local: [] }); s.page = async () => { if (i) throw new Error('需要人机验证'); return { posts: [post({ site: s.site.host, id: 1, md5: 'x' })], more: false }; }; });
  const r = await src.page(await src.plan(st({ tags: ['a'] })), 1);
  assert.deepEqual([r.posts.length, r.lost.map((x) => [x.site.host, x.why]), r.more], [1, [['konachan.net', '需要人机验证']], false]);
});

test('列数随宽度增减', () => {
  const c = BM.colsFor, six = { cols: 6, colsAt: 1500 };
  assert.deepEqual([350, 750, 1100, 1500, 3000].map((w) => c(w)), [2, 3, 5, 6, 10], '自动');
  assert.deepEqual([350, 750, 1100, 1480, 1500, 1520].map((w) => c(w, six)), [2, 3, 4, 6, 6, 6], '选定的列数按比例增减，差一个滚动条不变');
  for (let n = 1; n <= 12; n++) for (const w of [350, 800, 1500, 2600]) assert.equal(c(w, { cols: n, colsAt: w }), n, '选的时候是几列就是几列');
  assert.equal(c(1500, { cols: 3, colsAt: 750 }), 6, '窗口拉宽后变多');
  assert.equal(c(350, { cols: 1, colsAt: 350 }), 1); assert.equal(c(1500, { cols: 2, colsAt: 350 }), 6, '手机上选的两列，到电脑上不会只剩两列');
  assert.equal(c(1500, { cols: 7 }, 1500), 7, '以前选的，窗口最大化时不变'); assert.equal(c(750, { cols: 7 }, 1500), 4); assert.equal(c(350, { cols: 6 }, 350), 2);
});
