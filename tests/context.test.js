// 右键菜单：什么时候接管，图片、多选、标签各出哪些项，黑名单加减一行。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
let mem = {};
Object.assign(globalThis, { GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem) });
for (const f of ['core', 'query', 'engines', 'dict', 'source', 'local', 'subs', 'context']) require(path.join(__dirname, '../src', f + '.js'));
const BM = globalThis.BM;
BM.settings = structuredClone(BM.DEFAULTS);
Object.assign(BM, { dlFolders: () => false, reverseLinks: () => [{ label: 'SauceNAO', href: 'https://saucenao.com/' }] }); // 在 download.js、viewer.js 里，要有页面才能载入
const post = (x) => BM.makePost({ site: 'yande.re', id: 5, tags: ['wlop', 'hatsune_miku', 'smile'], byType: { artist: ['wlop'], character: ['hatsune_miku'], general: ['smile'] }, rating: 'g', ext: 'jpg', w: 800, h: 1200, url: 'https://yande.re/post/show/5', file: 'https://files.yande.re/x.jpg', source: 'https://www.pixiv.net/artworks/1', ...x });
const fake = (o) => {
  const log = [], app = {
    log, site: BM.siteOf('yande.re'), state: BM.emptyState(), starred: new Set(), picked: new Set(), grid: {}, source: { resolve: async () => {} },
    canFade: () => true, allStarred: () => false, subHost: (t, p) => p?.site || 'yande.re', toast: (t) => log.push(['toast', t]), ...o,
  };
  for (const k of ['jumpTag', 'openTag', 'addTag', 'setState', 'followTag', 'copy', 'block', 'savePref', 'fade', 'star', 'download']) app[k] ||= (...a) => { log.push([k, ...a]); };
  return app;
};
const at = { x: 1, y: 2 }, names = (l) => l.filter((x) => x?.label).map((x) => x.label), pick = (l, s) => l.find((x) => x?.label?.startsWith(s));

test('只接管鼠标右键：Shift、触屏长按、键盘菜单键和关了开关时，留给浏览器', () => {
  const e = (o) => ({ button: 2, pointerType: 'mouse', ...o });
  assert.equal(BM.ownsMenu(e()), true);
  assert.equal(BM.ownsMenu(e({ button: 0, ctrlKey: true })), true); // Mac 上的 Ctrl 点击
  assert.equal(BM.ownsMenu(e({ shiftKey: true })), false);
  assert.equal(BM.ownsMenu(e({ pointerType: 'touch' })), false);
  assert.equal(BM.ownsMenu(e({ button: 0 })), false);
  BM.settings.ctxMenu = false;
  assert.equal(BM.ownsMenu(e()), false);
  BM.settings.ctxMenu = true;
});

test('黑名单：加一行、去掉一行，别的行不动', () => {
  assert.equal(BM.setBlock('guro\nscat\n', 'smile', true), 'guro\nscat\nsmile');
  assert.equal(BM.setBlock('', 'smile', true), 'smile');
  assert.equal(BM.setBlock('guro\nSmile # 注释', 'smile', true), 'guro\nSmile # 注释'); // 已经有了
  assert.equal(BM.setBlock('guro\nsmile\nsmile rating:e', 'smile', false), 'guro\nsmile rating:e');
  assert.equal(BM.isBlocked('smile rating:e', 'smile'), false);
});
test('黑名单：写进去会变成别的意思的标签不给加', () => {
  for (const t of ['smile', 're:zero', ':d', '^_^', 'hatsune_miku_(cosplay)', 'Kagamine']) assert.equal(BM.canBlock(t), true, t);
  for (const t of ['-_-', '~x', 'a*b', '#compass', 'c#', 'score:5']) assert.equal(BM.canBlock(t), false, t);
});

test('图片菜单：知道画师就写出名字，来源是真链接', () => {
  const app = fake(), m = BM.postMenu(app, post(), at);
  assert.equal(pick(m, '打开来源').href, 'https://www.pixiv.net/artworks/1');
  assert.equal(pick(m, '打开原站页面').href, 'https://yande.re/post/show/5');
  pick(m, '仅搜索画师：wlop').run(); pick(m, '关注画师：wlop').run();
  assert.deepEqual(app.log[0], ['jumpTag', 'wlop']);
  assert.deepEqual(app.log[1].slice(0, 4), ['followTag', at, 'wlop', 'artist']);
  assert.ok(names(m).includes('选中') && names(m).filter((x) => /收藏/.test(x)).join() === '收藏' && !names(m).includes('移到分组…') && !names(m).includes('显示信息栏'));
});
test('图片菜单：视频不能复制成图片；看过的不再标', () => {
  const m = names(BM.postMenu(fake({ canFade: () => false }), post({ ext: 'mp4', file: 'https://files.yande.re/x.mp4' }), at));
  assert.ok(!m.includes('复制图片') && !m.includes('标为看过'));
});
test('图片菜单：几位画师在下一级里挑；站点没有画师标签时不出这两项', () => {
  const two = BM.postMenu(fake(), post({ byType: { artist: ['a_b', 'c', 'banned_artist'] } }), at);
  assert.deepEqual(pick(two, '仅搜索画师').sub.map((x) => x.label), ['a b', 'c']);
  const none = names(BM.postMenu(fake(), post({ tags: ['smile'], byType: { general: ['smile'] } }), at));
  assert.ok(!none.some((x) => /画师/.test(x)));
});
test('图片菜单：列表里不带画师的站，点了再去取；已经关注的不会变成取消', async () => {
  const p = post({ site: 'safebooru.org', tags: ['smile'], byType: null, partial: true, source: '' });
  const app = fake({ source: { resolve: async (x) => { x.byType = { artist: ['someone'] }; x.partial = false; } } }), m = BM.postMenu(app, p, at);
  assert.ok(pick(m, '打开来源').run);
  mem = { subs: [{ id: '1', host: 'safebooru.org', name: 'someone', type: 'artist', state: { tags: ['someone'] } }] };
  BM.putSubs(mem.subs);
  await pick(m, '仅搜索该画师').run();
  await pick(m, '关注该画师').run();
  assert.deepEqual(app.log, [['jumpTag', 'someone'], ['toast', '已关注「someone」']]);
  const bare = fake(), n = BM.postMenu(bare, post({ site: 'safebooru.org', tags: ['smile'], byType: null, partial: true }), at);
  await pick(n, '仅搜索该画师').run();
  assert.deepEqual(bare.log, [['toast', '该图片未标注画师']]);
});
test('复制信息：没取全的先取全', async () => {
  const p = post({ partial: true, file: '', tags: ['wlop'] }), app = fake({ source: { resolve: async (x) => { Object.assign(x, { partial: false, file: 'https://f/x.png', tags: ['wlop', 'smile'] }); } } });
  const sub = BM.copyMenu(app, p);
  await pick(sub, '图片地址').run(); await pick(sub, '原样标签').run();
  assert.deepEqual(app.log, [['copy', 'https://f/x.png'], ['copy', 'wlop smile']]);
  const lost = fake();
  await pick(BM.copyMenu(lost, post({ file: '' })), '图片地址').run();
  assert.deepEqual(lost.log, [['toast', '无法获取图片地址，可能需要登录']]);
});

test('多选菜单：对选中的全部生效', () => {
  const app = fake(), l = [post(), post({ id: 6, url: 'https://yande.re/post/show/6' })], m = BM.picksMenu(app, l, at);
  assert.equal(m[0].head, '已选 2 张');
  pick(m, '复制页面地址').run(); pick(m, '标为看过').run();
  assert.deepEqual(app.log, [['copy', 'https://yande.re/post/show/5\nhttps://yande.re/post/show/6'], ['fade', l]]);
});

test('标签菜单：已经在搜的不再出「加入搜索」，常用和黑名单能加能减', () => {
  const app = fake({ state: { ...BM.emptyState(), tags: ['smile', '-solo'] } });
  assert.ok(!names(BM.tagMenu(app, 'smile', 'general', null, at)).includes('加入搜索'));
  assert.ok(!names(BM.tagMenu(app, 'solo', 'general', null, at)).includes('排除'));
  pick(BM.tagMenu(app, 'solo', 'general', null, at), '从常用中移除').run();
  assert.deepEqual(app.log.pop(), ['savePref', { pinned: ['1girl', 'scenery', 'highres'] }]);
  pick(BM.tagMenu(app, 'smile', 'general', null, at), '加入常用').run();
  assert.deepEqual(app.log.pop(), ['savePref', { pinned: ['1girl', 'solo', 'scenery', 'highres', 'smile'] }]);
  pick(BM.tagMenu(app, 'guro', 'general', null, at), '移出黑名单').run();
  assert.deepEqual(app.log.pop(), ['block', 'guro', false]);
  assert.ok(!names(BM.tagMenu(app, '-_-', 'general', null, at)).some((x) => /黑名单/.test(x)));
});
test('标签菜单：只有画师、作品、角色能关注；看图器里的动作走它自己那份', () => {
  const app = fake(), own = [], api = { app, state: app.state, setState: (s) => own.push(s), addTag: (t) => own.push(t) };
  assert.ok(!names(BM.tagMenu(api, 'smile', 'general', null, at)).includes('关注'));
  const m = BM.tagMenu(api, 'wlop', 'artist', post(), at);
  pick(m, '关注').run(); pick(m, '仅搜索此标签').run(); pick(m, '排除').run();
  assert.equal(app.log[0][0], 'followTag');
  assert.deepEqual(own, [{ tags: ['wlop'] }, '-wlop']);
});
