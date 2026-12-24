// 站内收藏：各站发什么请求、回什么算办成，排队、改主意、没登录和太快时怎么办。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
Object.assign(globalThis, { GM_getValue: () => undefined, GM_setValue() {}, GM_deleteValue() {}, GM_listValues: () => [] });
for (const f of ['core', 'query', 'engines', 'fav']) require(path.join(__dirname, '../src', f + '.js'));
const BM = globalThis.BM;
let sent, reply;
const visit = (host) => { globalThis.location = { host, origin: `https://${host}` }; };
globalThis.document = { querySelector: (s) => (/csrf-token/.test(s) ? { content: 'tok' } : null) };
globalThis.fetch = async (url, o) => {
  sent.push(`${o.method || 'GET'} ${url.replace(/^https:\/\/[^/]+/, '')}${o.body ? ` ${o.body}` : ''}`);
  assert.equal(o.credentials, 'include'); assert.equal(o.headers['X-CSRF-Token'], 'tok');
  const [status, body = '', head = {}] = await reply(url, sent.length);
  return { status, ok: status >= 200 && status < 300, text: async () => body, headers: { get: (k) => head[k] ?? null } };
};
const post = (site, id) => ({ site, id, key: `${site}:${id}` });
test.beforeEach(() => {
  sent = []; reply = () => [200, '3']; BM.settings = structuredClone(BM.DEFAULTS); BM.favWait = 1;
  for (const e of Object.values(BM.engines)) e.favGap = 0;
});

test('各站的收藏和取消收藏', async () => {
  const want = {
    'danbooru.donmai.us': ['POST /favorites.json?post_id=7', 'DELETE /favorites/7.json'],
    'e621.net': ['POST /favorites.json?post_id=7', 'DELETE /favorites/7.json'],
    'yande.re': ['POST /post/vote.json id=7&score=3', 'POST /post/vote.json id=7&score=0'],
    'gelbooru.com': ['GET /public/addfav.php?id=7', 'GET /index.php?page=favorites&s=delete&id=7'],
    'rule34.xxx': ['GET /public/addfav.php?id=7', 'GET /index.php?page=favorites&s=delete&id=7'],
  };
  for (const host in want) {
    visit(host); sent = [];
    for (const on of [true, false]) { const r = await BM.sendFav([post(host, 7)], on); assert.deepEqual([r.login, r.fail], [false, 0], host); }
    assert.deepEqual(sent, want[host], host);
  }
});
test('本来就在、本来就不在，算办成；别的报错说出原因', async () => {
  const go = async (host, on, ...r) => { visit(host); reply = () => r; const x = await BM.sendFav([post(host, 7)], on); return x.login ? '未登录' : x.why; };
  assert.equal(await go('e621.net', true, 422, '{"message":"You have already favorited this post"}'), '');
  assert.equal(await go('danbooru.donmai.us', false, 404), '');
  assert.equal(await go('gelbooru.com', true, 200, '1'), '');
  assert.equal(await go('e621.net', true, 422, '{"message":"You can only keep up to 80000 favorites."}'), '数量已达上限');
  assert.equal(await go('danbooru.donmai.us', true, 500), 'Danbooru 返回 500');
  assert.equal(await go('danbooru.donmai.us', true, 403, '', { 'cf-mitigated': 'challenge' }), '请刷新页面并完成人机验证');
  assert.equal(await go('gelbooru.com', true, 200, '<html>'), 'Gelbooru 未返回结果');
  assert.equal(await go('danbooru.donmai.us', true, 403), '未登录');
  assert.equal(await go('gelbooru.com', true, 200, '2'), '未登录');
});
test('只管当前这个站的图；关了开关就都不发', async () => {
  visit('yande.re');
  await BM.sendFav([post('yande.re', 1), post('konachan.com', 2)], true);
  assert.deepEqual(sent, ['POST /post/vote.json id=1&score=3']);
  assert.equal(await BM.sendFav([post('konachan.com', 2)], true), null);
  BM.settings.siteFav = false;
  assert.equal(await BM.sendFav([post('yande.re', 1)], true), null);
  assert.equal(sent.length, 1);
});
test('没登录：剩下的不再试，下一批照常再试', async () => {
  visit('yande.re'); reply = () => [403];
  const l = [1, 2, 3].map((i) => post('yande.re', i));
  assert.equal((await BM.sendFav(l, true)).login, true);
  assert.equal(sent.length, 1);
  reply = () => [200];
  assert.equal((await BM.sendFav(l, true)).login, false);
  assert.equal(sent.length, 4);
});
test('排队时又取消了：还没发的不发，最后按后一次的来', async () => {
  visit('yande.re');
  const l = [1, 2, 3].map((i) => post('yande.re', i)), a = BM.sendFav(l, true), b = BM.sendFav(l.slice(1), false);
  await Promise.all([a, b]);
  assert.deepEqual(sent, ['id=1&score=3', 'id=2&score=0', 'id=3&score=0'].map((x) => `POST /post/vote.json ${x}`));
});
test('站点嫌太快：等一下再试，一直不行才算失败；一张失败不耽误别的', async () => {
  visit('yande.re'); reply = (u, n) => [n < 3 ? 429 : 200];
  assert.equal((await BM.sendFav([post('yande.re', 1)], true)).fail, 0);
  assert.equal(sent.length, 3);
  sent = []; reply = () => [429];
  assert.match((await BM.sendFav([post('yande.re', 1)], true)).why, /过于频繁/);
  assert.equal(sent.length, 5);
  sent = []; reply = (u, n) => [n === 1 ? 500 : 200];
  const r = await BM.sendFav([post('yande.re', 1), post('yande.re', 2)], true);
  assert.deepEqual([r.fail, r.why, sent.length], [1, 'yande.re 返回 500', 2]);
});
