// 自动同步：用内存代替油猴的存储，云端是假的 GitHub；几台「电脑」轮流用同一套代码，各有各的存储。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), SRC = path.join(__dirname, '..');
for (const f of ['core', 'query', 'engines', 'dict', 'source']) require(path.join(SRC, 'src', f + '.js'));
const BM = globalThis.BM;
let mem = {}, cloud, seq = 0, hook = () => {};
const newCloud = () => { cloud = { files: {}, isPrivate: true, puts: 0, reads: 0, asks: 0 }; hook = () => {}; };
const answer = ({ method = 'GET', url, headers, data }) => {
  const p = url.replace('https://api.github.com/repos/me/data', ''), json = (status, x) => ({ status, body: JSON.stringify(x) });
  cloud.asks++;
  if (headers.Authorization !== 'Bearer good') return json(401, {});
  if (p === '') return json(200, { private: cloud.isPrivate });
  if (p === '/contents/booru-mate') return Object.keys(cloud.files).length ? json(200, Object.entries(cloud.files).map(([name, f]) => ({ name, sha: f.sha }))) : json(404, { message: 'Not Found' });
  if (p.startsWith('/git/blobs/')) { cloud.reads++; return { status: 200, body: Object.values(cloud.files).find((f) => f.sha === p.slice(11)).text }; }
  const name = p.replace('/contents/booru-mate/', ''), q = JSON.parse(data), old = cloud.files[name];
  assert.equal(method, 'PUT');
  if (old && !q.sha) return json(422, {});
  if (old && q.sha !== old.sha) return json(409, {});
  cloud.puts++;
  cloud.files[name] = { sha: `s${++seq}`, text: Buffer.from(q.content, 'base64').toString('utf8') };
  return json(200, { content: { sha: cloud.files[name].sha } });
};
Object.assign(globalThis, {
  GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem),
  GM_xmlhttpRequest: (o) => { setImmediate(async () => { const early = await hook(o, 'before'); if (early) return o.onerror({ error: early }); const r = answer(o), late = await hook(o, 'after'); late ? o.onerror({ error: late }) : o.onload({ status: r.status, response: r.status < 300 ? new Blob([r.body]) : r.body, responseHeaders: '' }); /* 油猴遇到失败的回复，不管要什么格式都给文字 */ }); return { abort() {} }; },
});
for (const f of ['local', 'subs', 'groups', 'sync']) require(path.join(SRC, 'src', f + '.js'));
BM.sleep = () => Promise.resolve();

const pc = (extra) => ({ sync: { repo: 'me/data', token: 'good' }, ...extra });
const on = (m) => { mem = m; for (const k of ['subs', 'subGroups', 'starGroups']) BM.store.fire(k, m[k]); BM.settings = { ...structuredClone(BM.DEFAULTS), ...m.settings }; };
const sync = async (m, force = true) => { on(m); return BM.syncNow(force); };
const post = (id, x) => ({ site: 'yande.re', id, tags: ['a'], savedAt: id * 1000, ...x });
const stars = (m) => Object.keys(m).filter((k) => k.startsWith('c:')).sort();
const sub = (name) => ({ id: `yande.re|{"tags":["${name}"]}`, host: 'yande.re', name, state: { tags: [name] } });
const names = (m) => (m.subs || []).map((s) => s.name);
const cloudOf = (f) => JSON.parse(cloud.files[f].text).data;

test('第二台电脑接上：两边的关注、收藏、预设、历史合在一起', async () => {
  newCloud();
  const A = pc({ settings: { slideSec: 5, cols: 6, colsAt: 1500, creds: { x: { key: 'secret' } }, stickyState: { score: 9 } }, subs: [{ ...sub('甲'), at: 123, err: '超时' }], presets: [{ name: 'p', state: { tags: ['x'] } }], history: [{ tags: ['a'] }], 'c:yande.re:1': post(1), 'seen:yande.re:0': '\u3401\u3402' });
  const B = pc({ settings: { slideSec: 3, cols: 2, colsAt: 350, quality: 'high' }, subs: [sub('乙')], history: [{ tags: ['b'] }], 'c:yande.re:2': post(2), 'seen:yande.re:0': '\u3402\u3403', 'seen:e621.net:9': '\u3400' });
  await sync(A); await sync(B); await sync(A);
  for (const m of [A, B]) {
    assert.deepEqual(names(m).sort(), ['乙', '甲'].sort());
    assert.deepEqual(stars(m), ['c:yande.re:1', 'c:yande.re:2']);
    assert.deepEqual([...m['seen:yande.re:0']].sort(), ['\u3401', '\u3402', '\u3403']);
    assert.equal(m['seen:e621.net:9'], '\u3400');
    assert.equal(m.presets[0].name, 'p');
    assert.equal(m.history.length, 2);
    assert.equal(m.settings.slideSec, 5, '都没记时间的听云端的'); assert.equal(m.settings.quality, 'high');
  }
  assert.deepEqual(A.settings.creds, { x: { key: 'secret' } }); assert.equal(B.settings.creds, undefined);
  assert.equal(A.subs.find((s) => s.name === '甲').at, 123, '更新时间留在本机');
  const all = Object.values(cloud.files).map((f) => f.text).join('');
  for (const x of ['secret', 'good', 'stickyState', '超时', '123']) assert.ok(!all.includes(x), `云端不该有 ${x}`);
  const n = cloud.puts;
  for (let i = 0; i < 3; i++) { await sync(A); await sync(B); }
  assert.equal(cloud.puts, n, '合好以后不会来回传');
});

test('一边删了，另一边也跟着删；没见过的不会被删', async () => {
  newCloud();
  const A = pc({ subs: [sub('甲'), sub('乙')], 'c:yande.re:1': post(1), 'c:yande.re:2': post(2) }), B = pc({});
  await sync(A); await sync(B);
  B[`f:${sub('甲').id}`] = [post(9)];
  on(A); BM.act.unfollow(sub('甲').id); BM.act.star(false, [post(1)]); await BM.syncNow(true);
  on(B); BM.act.star(true, [post(3)]); await BM.syncNow(true);
  await sync(A);
  for (const m of [A, B]) { assert.deepEqual(names(m), ['乙']); assert.deepEqual(stars(m), ['c:yande.re:2', 'c:yande.re:3']); }
  assert.ok(!(`f:${sub('甲').id}` in B), '存下的图一起清掉');
  cloud.files = {}; // 云端被清空：用本机的重新存，不能当成全删了
  await sync(A);
  assert.deepEqual(names(A), ['乙']); assert.deepEqual(Object.values(cloudOf('stars.json')).map((p) => p.id), [2, 3]);
});

test('设置：每一项都是后改的算数', async () => {
  newCloud();
  const A = pc({}), B = pc({}), now = Date.now;
  let t = 1e12; Date.now = () => (t += 1000);
  try {
    await sync(A); await sync(B);
    on(A); await BM.saveSettings({ slideSec: 4, uiZh: false });
    on(B); await BM.saveSettings({ slideSec: 6 }); await BM.syncNow(true);
    await sync(A); await sync(B);
  } finally { Date.now = now; }
  for (const m of [A, B]) assert.deepEqual([m.settings.slideSec, m.settings.uiZh], [6, false]);
});

test('列数看屏幕大小，各设备分别设置：不上传，云端留着的旧值也不理', async () => {
  newCloud();
  const PC = pc({ settings: { cols: 6, colsAt: 1500, slideSec: 9 } }), phone = pc({ settings: { cols: 2, colsAt: 350 } }), fresh = pc({}), cols = (m) => [m.settings.cols, m.settings.colsAt];
  await sync(PC); await sync(phone); await sync(PC);
  assert.deepEqual([cols(PC), cols(phone), phone.settings.slideSec], [[6, 1500], [2, 350], 9]);
  on(PC); await BM.saveSettings({ cols: 8, colsAt: 1500 }); await BM.syncNow(true); await sync(phone);
  assert.deepEqual([cols(PC), cols(phone)], [[8, 1500], [2, 350]]);
  assert.ok(!('cols' in cloudOf('settings.json').settings) && !('cols' in cloudOf('settings.json').setAt));
  const f = cloud.files['settings.json'], d = JSON.parse(f.text); // 0.3.31 以前传上去的
  d.data.settings.cols = 6; d.data.setAt.cols = Date.now() + 1e6; cloud.files['settings.json'] = { sha: `s${++seq}`, text: JSON.stringify(d) };
  await sync(phone); await sync(fresh);
  assert.deepEqual([cols(phone), cols(fresh), fresh.settings.slideSec], [[2, 350], [undefined, undefined], 9]);
});

test('黑名单、常用标签、停用的站：两边加的都留下，删的也同步', async () => {
  newCloud();
  const A = pc({}), B = pc({}), def = BM.DEFAULTS.blacklist.split('\n');
  await sync(A); await sync(B);
  on(A); await BM.saveSettings({ blacklist: [...def.slice(1), 'monochrome', ''].join('\n'), pinned: ['1girl', 'scenery', 'highres', 'cat'], disabled: { 'e621.net': true } }); await BM.syncNow(true); // 去掉第一条，加一条
  on(B); await BM.saveSettings({ blacklist: [...def, 'furry'].join('\n'), pinned: ['1girl', 'solo', 'scenery', 'highres', 'dog'], disabled: { 'yande.re': true } }); await BM.syncNow(true);
  await sync(A);
  for (const m of [A, B]) {
    assert.deepEqual(m.settings.blacklist.split('\n').filter(Boolean).sort(), [...def.slice(1), 'monochrome', 'furry'].sort());
    assert.deepEqual([...m.settings.pinned].sort(), ['1girl', 'cat', 'dog', 'highres', 'scenery']);
    assert.deepEqual(m.settings.disabled, { 'e621.net': true, 'yande.re': true });
  }
  const n = cloud.puts; for (let i = 0; i < 3; i++) { await sync(A); await sync(B); } assert.equal(cloud.puts, n, '不会来回传');
  on(B); await BM.saveSettings({ blacklist: '# 我的\n\nfurry\n' }); await BM.syncNow(true); await sync(A);
  assert.equal(A.settings.blacklist, '# 我的\n\nfurry\n', '只有一边改时原样照搬，空行和注释都在');
  // 正在框里打字时同步取回了新词
  assert.deepEqual(BM.mergeBlacklist('a\nb', 'a\nc', 'a\nb\nnew').split('\n').sort(), ['a', 'c', 'new']);
});

test('同名的预设：内容不同就都留下，内容一样只留一个', async () => {
  newCloud();
  const P = (name, ...tags) => ({ name, state: { tags } }), A = pc({ presets: [P('壁纸', 'a'), P('同', 'x')] }), B = pc({ presets: [P('壁纸', 'b'), P('同', 'x')] }), C = pc({ presets: [P('壁纸', 'c')] });
  for (let i = 0; i < 2; i++) for (const m of [A, B, C]) await sync(m);
  const show = (m) => m.presets.map((p) => `${p.name}:${p.state.tags}`).sort(), want = ['壁纸:a', '壁纸（2）:b', '壁纸（3）:c', '同:x'].sort();
  for (const m of [A, B, C]) assert.deepEqual(show(m), want);
  on(A); await BM.store.set('presets', A.presets.map((p) => (p.name === '同' ? P('同', 'y') : p))); await BM.syncNow(true); await sync(B); // 只有一边改：直接更新，不多出一个
  assert.deepEqual(show(B), want.map((x) => x.replace('同:x', '同:y')));
  on(B); await BM.store.set('presets', B.presets.filter((p) => p.name !== '壁纸（2）')); await BM.syncNow(true); await sync(A); await sync(C);
  for (const m of [A, B, C]) assert.equal(m.presets.length, 3, '删掉多余的，别处也删');
  const n = cloud.puts; for (const m of [A, B, C, A, B, C]) await sync(m); assert.equal(cloud.puts, n);
});

test('清空看过的记录，别的电脑也清空；之后再看的照常记', async () => {
  newCloud();
  const A = pc({ history: [{ tags: ['a'] }], 'seen:yande.re:0': '\u3401' }), B = pc({ 'seen:yande.re:3': '\u3409' });
  await sync(A); await sync(B);
  on(A); BM.clearSeen(); BM.clearHistory(); BM.act.seen('yande.re', 7); await BM.syncNow(true);
  await sync(B); await sync(A);
  for (const m of [A, B]) assert.deepEqual([Object.keys(m).filter((k) => k.startsWith('seen:')), m['seen:yande.re:0'], m.history?.length || 0], [['seen:yande.re:0'], '\u3407', 0]);
});

const seenIds = (m) => Object.keys(m).filter((k) => k.startsWith('v:')).map((k) => +k.split(':')[2]).sort((a, b) => a - b), look = (id, x) => BM.act.view(BM.makePost({ ...post(id), thumbs: [], url: `https://yande.re/post/show/${id}`, ...x }));
test('观看历史：两边合并，删一张另一边也删，重看更新时间，跟着「看过的记录」的开关', async () => {
  newCloud();
  const A = pc({}), B = pc({});
  on(A); look(1); look(2); await BM.syncNow(true); on(B); look(3); await BM.syncNow(true); await sync(A);
  assert.deepEqual([seenIds(A), seenIds(B)], [[1, 2, 3], [1, 2, 3]]);
  assert.equal(cloud.files['views.json'].text.split('\n').length, 6, '一张一行');
  on(A); BM.kv.remove('v:yande.re:2'); await BM.syncNow(true); await sync(B); assert.deepEqual(seenIds(B), [1, 3]);
  await BM.sleep(); const t = Date.now() + 5000; on(B); BM.kv.set({ 'v:yande.re:1': [t, ...B['v:yande.re:1'].slice(1)] }); await BM.syncNow(true); await sync(A); assert.equal(A['v:yande.re:1'][0], t, '只是重看了一次也会传');
  const n = cloud.puts; await sync(A); await sync(B); assert.equal(cloud.puts, n, '没变化不传');
  A.sync.seen = false; on(A); look(8); await BM.syncNow(true); assert.ok(!cloud.files['views.json'].text.includes(':8"'), '关掉以后不传');
});
test('清空看过的记录：观看历史在别的电脑上也清掉；之后导入旧备份不会又没了', async () => {
  newCloud();
  const A = pc({}), B = pc({}), old = (id) => ({ [`v:yande.re:${id}`]: [1000 + id, '', 0, '', '', 0, 0, `/post/show/${id}`, [], [], []] });
  on(A); BM.kv.set(old(1)); BM.act.seen('yande.re', 1); await BM.syncNow(true); await sync(B);
  on(B); BM.kv.set(old(2)); // B 还没传，A 就清空了
  on(A); BM.clearSeen(); look(5); await BM.syncNow(true); assert.deepEqual(seenIds(A), [5]);
  await sync(B); await sync(A); assert.deepEqual([seenIds(A), seenIds(B)], [[5], [5]]);
  on(A); BM.kv.set({ ...old(1), ...old(2) }); await BM.syncNow(true); const C = pc({});
  await sync(B); await sync(C); await sync(A); for (const m of [A, B, C]) assert.deepEqual(seenIds(m), [1, 2, 5], '导入的留着');
});

test('看过的记录和搜索历史各管各的：分别关，分别清空', async () => {
  newCloud();
  const both = () => ({ history: [{ tags: ['a'] }], 'seen:yande.re:0': '\u3401' }), A = pc(both()), B = pc({});
  A.sync.history = false; await sync(A);
  assert.deepEqual(Object.keys(cloud.files), ['seen.json']); assert.ok(!cloud.files['seen.json'].text.includes('history'));
  A.sync = { ...A.sync, seen: false, history: true }; on(A); BM.act.seen('yande.re', 9); await BM.syncNow(true);
  assert.equal(cloudOf('seen.json').seen['yande.re:0'], '\u3401', '关掉以后不传'); assert.ok(!cloud.files['history.json'].text.includes('seen'));
  A.sync.seen = true; await sync(A); await sync(B); assert.equal(B['seen:yande.re:0'], '\u3401\u3409', '重新打开就补上');
  on(B); BM.clearHistory(); await BM.syncNow(true); await sync(A);
  assert.deepEqual([A.history?.length || 0, A['seen:yande.re:0']], [0, '\u3401\u3409'], '只清搜索历史');
  on(A); BM.clearSeen(); await BM.syncNow(true); await sync(B); assert.equal(B['seen:yande.re:0'], undefined);
});

test('旧版合在一起的文件自动拆开', async () => {
  const old = (sync) => { newCloud(); cloud.files['history.json'] = { sha: 'old', text: JSON.stringify({ app: 'booru-mate', v: 1, data: { clearAt: 5, history: [{ tags: ['云端'] }], seen: { 'yande.re:0': '\u3401\u3402' } } }) }; return pc({ sync: { kind: 'github', repo: 'me/data', token: 'good', ...sync }, clearAt: 5, history: [{ tags: ['本机'] }], 'seen:yande.re:0': '\u3402\u3403', 'syncBase:log': { to: 'github me/data', rev: 'old', data: {} } }); };
  const A = old({ log: true }), B = pc({}); await sync(A); await sync(B);
  assert.deepEqual(cloudOf('history.json'), { clearAt: 5, history: [{ tags: ['本机'] }, { tags: ['云端'] }] }); assert.equal(JSON.parse(cloud.files['history.json'].text).v, 2, '旧版脚本看到会停下来提示更新');
  for (const m of [A, B]) assert.deepEqual([...m['seen:yande.re:0']].sort(), ['\u3401', '\u3402', '\u3403']);
  const n = cloud.puts; for (const m of [A, B, A, B]) await sync(m); assert.equal(cloud.puts, n);
  const C = old({ log: false }); await sync(C); assert.equal(cloud.files['history.json'].sha, 'old', '以前关掉的还是关着'); assert.deepEqual(Object.keys(cloud.files), ['history.json']);
});

test('传得不勤：没变化不传，看过的记录 10 分钟一次', async () => {
  newCloud();
  const A = pc({ subs: [sub('甲')], 'seen:yande.re:0': '\u3401' });
  await sync(A, false); assert.equal(cloud.puts, 2);
  on(A); BM.act.seen('yande.re', 5); await BM.syncNow(); assert.equal(cloud.puts, 2, '看过的记录还没到时间');
  BM.act.star(true, [post(1)]); await BM.syncNow(); assert.equal(cloud.puts, 3, '收藏照传');
  A.syncState.pushed.seen.at -= 11 * 6e4; await BM.syncNow(); assert.equal(cloud.puts, 4);
  const asks = cloud.asks, reads = cloud.reads; await BM.syncNow(); assert.deepEqual([cloud.puts, cloud.asks - asks, cloud.reads - reads], [4, 1, 0], '没变化时只问一句');
  A.sync.seen = false; BM.act.seen('yande.re', 6); await BM.syncNow(true); assert.equal(cloud.puts, 4, '关掉以后不传看过的记录');
});

test('出问题时不丢东西', async () => {
  newCloud();
  const A = pc({ 'c:yande.re:1': post(1) }), B = pc({});
  await sync(A); await sync(B);
  // 两台同时传：晚到的那台拿对方的再合一次
  on(A); BM.act.star(true, [post(2)]);
  let once = true;
  hook = (o, when) => { if (when === 'before' && o.method === 'PUT' && once) { once = false; const f = cloud.files['stars.json'], d = JSON.parse(f.text); d.data.push(post(5)); cloud.files['stars.json'] = { sha: `s${++seq}`, text: JSON.stringify(d) }; } };
  await BM.syncNow(true);
  assert.deepEqual(stars(A), ['c:yande.re:1', 'c:yande.re:2', 'c:yande.re:5']); assert.equal(cloudOf('stars.json').length, 3);
  // 传上去了但没收到回音，接着取消收藏：不能又冒出来
  BM.act.star(true, [post(6)]);
  hook = (o, when) => (when === 'after' && o.method === 'PUT' ? 'gone' : null);
  await assert.rejects(BM.syncNow(true), /无法连接/);
  hook = () => {}; BM.act.star(false, [post(6)]); await BM.syncNow(true);
  assert.ok(!stars(A).includes('c:yande.re:6')); assert.ok(!cloudOf('stars.json').some((p) => p.id === 6));
  // 刚传完，云端还给旧版本：别当成被删了
  const old = cloud.files['stars.json']; BM.act.star(true, [post(7)]); await BM.syncNow(true);
  const fresh = cloud.files['stars.json']; cloud.files['stars.json'] = old; await BM.syncNow(true); assert.ok(stars(A).includes('c:yande.re:7'));
  cloud.files['stars.json'] = fresh; await sync(B); assert.deepEqual(stars(B), stars(A));
  // 云端文件坏了：停下来，两边都不动
  cloud.files['stars.json'] = { sha: 'bad', text: '{"app":"boo' }; await assert.rejects(sync(A), /无法解析/);
  assert.equal(stars(A).length, 4); assert.equal(cloud.files['stars.json'].sha, 'bad'); assert.equal(A.syncState.stop, true);
  A.sync.token = 'old'; await assert.rejects(sync(A), /令牌无效/);
  A.sync.token = 'good'; cloud.files = {}; cloud.isPrivate = false; await assert.rejects(sync(A), /公开/); assert.equal(cloud.files['stars.json'], undefined, '公开的仓库不传');
});

const groups = (m, kind = 'subs') => { on(m); return BM.groupTree(BM.groupList(kind)).flat().map(([g, d]) => '-'.repeat(d) + g.name).join(' '); }, upOf = (m, name) => m.subs.find((s) => s.name === name).up;
test('分组：两边各建各的都留下；挪进分组、排序、删分组都同步', async () => {
  newCloud();
  const A = pc({ subs: [sub('甲'), sub('乙')], 'c:yande.re:1': post(1), 'c:yande.re:2': post(2) }), B = pc({}); await sync(A); await sync(B);
  assert.equal(JSON.parse(cloud.files['settings.json'].text).v, 1, '没用分组时，旧版脚本还能接着用');
  on(A); const g = BM.act.groupAdd('subs', '画师'), k = BM.act.groupAdd('stars', '壁纸'); BM.act.moveSub(sub('甲').id, g, [], 0); BM.act.moveStars(['yande.re:1'], k); await BM.syncNow(true);
  assert.equal(JSON.parse(cloud.files['settings.json'].text).v, 3, '旧版脚本会先停下来');
  on(B); const g2 = BM.act.groupAdd('subs', '别的'); BM.act.moveSub(sub('乙').id, g2, [], 0); await BM.syncNow(true); await sync(A);
  for (const m of [A, B]) assert.deepEqual([groups(m).split(' ').sort(), groups(m, 'stars'), upOf(m, '甲'), upOf(m, '乙'), m['c:yande.re:1'].up, m['c:yande.re:2'].up], [['别的', '画师'], '壁纸', g, g2, k, undefined]);
  on(A); BM.act.moveSub(sub('甲').id, '', []); BM.act.moveStars(['yande.re:1'], ''); BM.act.groupMove('subs', g2, g); await BM.syncNow(true); await sync(B);
  assert.deepEqual([groups(B), upOf(B, '甲'), B['c:yande.re:1'].up], ['画师 -别的', undefined, undefined]);
  on(B); BM.act.groupDrop('subs', g); await BM.syncNow(true); await sync(A); assert.equal(groups(A), '别的'); assert.equal(upOf(A, '乙'), g2);
  const n = cloud.puts; await sync(A); await sync(B); assert.equal(cloud.puts, n, '没变化不传');
});
test('分组：两台同时把两个分组互相套进去，一个都不丢，两边看到的一样；同一张图后挪的算数', async () => {
  newCloud();
  const A = pc({ 'c:yande.re:1': post(1) }), B = pc({}); on(A); const x = BM.act.groupAdd('stars', '子'), y = BM.act.groupAdd('stars', '丑'); await BM.syncNow(true); await sync(B);
  on(A); BM.act.groupMove('stars', x, y); BM.act.moveStars(['yande.re:1'], x); on(B); BM.act.groupMove('stars', y, x); BM.act.moveStars(['yande.re:1'], y); mem['c:yande.re:1'].movedAt += 5000;
  for (const m of [A, B, A, B]) await sync(m);
  assert.equal(groups(A, 'stars'), groups(B, 'stars')); assert.equal(groups(A, 'stars').split(' ').length, 2); assert.deepEqual([A['c:yande.re:1'].up, B['c:yande.re:1'].up], [y, y]);
});

test('收藏挪分组：时钟慢的电脑后挪的也算数，同一毫秒挪的最后两边一样', async () => {
  const real = Date.now, at = (t, fn) => { Date.now = () => t; try { return fn(); } finally { Date.now = real; } }, T0 = real(), move = (m, t, id, up) => { on(m); at(t, () => BM.act.moveStars([`yande.re:${id}`], up)); };
  const start = async () => { newCloud(); const A = pc({ 'c:yande.re:1': post(1), 'c:yande.re:2': post(2) }), B = pc({}); on(A); const x = BM.act.groupAdd('stars', '甲'), y = BM.act.groupAdd('stars', '乙'); await BM.syncNow(true); await sync(B); return { A, B, x, y, ups: (id) => [A, B].map((m) => m[`c:yande.re:${id}`].up) }; };
  let s = await start(); // B 的时钟慢 5 秒，接着 A 挪同一张
  move(s.A, T0, 1, s.x); await sync(s.A); await sync(s.B); move(s.B, T0 - 5000, 1, s.y); await sync(s.B); await sync(s.A); assert.deepEqual(s.ups(1), [s.y, s.y]);
  move(s.B, T0 - 4000, 2, s.x); await sync(s.B); await sync(s.A); assert.deepEqual(s.ups(2), [s.x, s.x], '挪的是另一张，也要传出去');
  s = await start(); // 两边同一毫秒挪到不同的分组
  move(s.A, T0, 1, s.x); move(s.B, T0, 1, s.y); for (const m of [s.A, s.B, s.A, s.B]) await sync(m); assert.equal(...s.ups(1)); assert.ok(s.ups(1)[0]);
});

test('三台电脑随便折腾，最后都一样，一个不多一个不少', async () => {
  let rnd = 7; const R = (n) => (rnd = (rnd * 48271) % 2147483647) % n;
  for (let round = 0; round < 25; round++) {
    newCloud();
    const P = [pc({}), pc({}), pc({})], made = new Set(), dead = new Set(), subMade = new Set(), subDead = new Set(), seen = new Set(), viewed = new Set(), unviewed = new Set(), ruleMade = new Set(BM.DEFAULTS.blacklist.split('\n')), ruleDead = new Set(), presetMade = new Set(), grpMade = new Set(), grpDead = new Set();
    hook = (o, when) => (when === 'before' && R(12) === 0 ? 'net' : null);
    for (let i = 1; i < 70; i++) {
      const m = P[R(3)]; on(m);
      const k = R(10), have = stars(m), fl = names(m);
      if (R(3) === 0) { // 顺手动一下分组
        const kind = R(2) ? 'subs' : 'stars', l = BM.groupList(kind), any = () => (l.length && R(4) ? l[R(l.length)].id : ''), g = any(), w = R(5);
        if (w === 0) { grpMade.add(`g${i}`); BM.act.groupAdd(kind, `g${i}`, any()); } else if (w === 1 && g) BM.act.groupMove(kind, g, any(), R(3));
        else if (w === 2 && g && R(2)) { grpDead.add(l.find((z) => z.id === g).name); BM.act.groupDrop(kind, g); } else if (kind === 'subs' && mem.subs?.length) BM.act.moveSub(mem.subs[R(mem.subs.length)].id, any(), []); else if (kind === 'stars' && have.length) BM.act.moveStars([have[R(have.length)].slice(2)], any());
      }
      if (k < 2) { BM.act.star(true, [post(i)]); made.add(`c:yande.re:${i}`); }
      else if (k === 2 && have.length) { const x = have[R(have.length)]; BM.act.star(false, [m[x]]); dead.add(x); }
      else if (k === 3) { mem.subs = [...(mem.subs || []), sub(`n${i}`)]; BM.store.fire('subs', mem.subs); BM.touch(['subs']); subMade.add(`n${i}`); }
      else if (k === 4 && fl.length) { const x = fl[R(fl.length)]; BM.act.unfollow(sub(x).id); subDead.add(x); }
      else if (k === 7) { await BM.saveSettings({ blacklist: `${BM.settings.blacklist}\nr${i}` }); ruleMade.add(`r${i}`); }
      else if (k === 8) { const l = BM.settings.blacklist.split('\n').filter(Boolean), x = l[R(l.length)]; if (x) { await BM.saveSettings({ blacklist: l.filter((y) => y !== x).join('\n') }); ruleDead.add(x); } }
      else if (k === 9) { const name = `p${R(3)}`; if (!(mem.presets || []).some((p) => p.name.startsWith(name))) { await BM.store.set('presets', [...(mem.presets || []), { name, state: { tags: [`t${i}`] } }]); presetMade.add(`t${i}`); } }
      else if (k === 5) { BM.act.seen('yande.re', i); seen.add(i); look(i); viewed.add(i); const v = seenIds(m); if (R(3) === 0) { const x = v[R(v.length)]; BM.kv.remove(`v:yande.re:${x}`); unviewed.add(x); } }
      else await BM.syncNow(true).catch(() => {});
    }
    hook = () => {};
    for (let i = 0; i < 2; i++) for (const m of P) await sync(m);
    const want = [...made].filter((x) => !dead.has(x)).sort(), wantSubs = [...subMade].filter((x) => !subDead.has(x)).sort(), wantRules = [...ruleMade].filter((x) => !ruleDead.has(x)).sort();
    const inside = (m) => JSON.stringify([(m.subs || []).map((s) => [s.name, s.up, s.pos]), stars(m).map((k) => [k, m[k].up]), groups(m), groups(m, 'stars')]);
    for (const m of P) {
      assert.equal(inside(m), inside(P[0]), '分组和里面的东西都一样'); assert.deepEqual(`${groups(m)} ${groups(m, 'stars')}`.split(' ').map((x) => x.replace(/^-+/, '')).filter(Boolean).sort(), [...grpMade].filter((x) => !grpDead.has(x)).sort());
      assert.deepEqual(seenIds(m), [...viewed].filter((x) => !unviewed.has(x))); assert.deepEqual(stars(m), want); assert.deepEqual(names(m).sort(), wantSubs);
      assert.deepEqual((m.settings?.blacklist ?? BM.DEFAULTS.blacklist).split('\n').filter(Boolean).sort(), wantRules); assert.deepEqual((m.presets || []).map((p) => p.state.tags[0]).sort(), [...presetMade].sort()); assert.equal(new Set((m.presets || []).map((p) => p.name)).size, presetMade.size, '名字不重复');
      on(m); assert.equal(BM.seenAmong([...seen].map((id) => ({ site: 'yande.re', id, key: id }))).length, seen.size);
      assert.deepEqual(names(m), names(P[0]), '顺序也一样');
    }
  }
});

test('导入备份：和本机合并，本机的一条不丢；备份里的分组、自定义站点、所选站点都回来', () => {
  const p = (name, tags) => ({ name, state: { tags } }), grp = (id, name) => ({ id, name, pos: 1 });
  const A = { settings: { cols: 5, colsAt: 350, blacklist: 'guro\nscat\nloli -rating:g\nshota -rating:g\n本机加的', pinned: ['solo'], creds: { x: { key: '密钥' } } }, subs: [{ ...sub('甲') }, { ...sub('乙'), up: 'g0' }], presets: [p('同名', ['a']), p('一样', ['b'])], subGroups: [grp('g0', '本机组')],
    history: [{ tags: ['新'] }, { tags: ['都有'] }], 'c:yande.re:1': post(1, { savedAt: 9000, up: 's0' }), 'c:yande.re:2': post(2), 'seen:yande.re:0': '\u3401', customSites: [{ host: 'a.test', engine: 'gelbooru' }], hubSites: ['yande.re'] };
  on(A);
  const data = { settings: { cols: 3, blacklist: 'guro\n备份里的', pinned: ['1girl'], creds: {}, 不认识: 1 }, subs: [{ ...sub('甲'), up: 'g1', pos: 2 }, { ...sub('乙'), up: 'g1' }, sub('丙'), null, { id: '坏的' }], presets: [p('同名', ['z']), p('一样', ['b']), p('多的', ['c'])], subGroups: [grp('g1', '备份组')], starGroups: [grp('s1', '壁纸')],
    history: [{ tags: ['都有'] }, { tags: ['旧'] }], 'c:yande.re:1': post(1, { savedAt: 100, up: 's1' }), 'c:yande.re:2': post(2, { up: 's1' }), 'c:yande.re:3': post(3), 'c:坏的': 1, 'v:yande.re:3': [5, '', 0, '', '', 0, 0, '', [], [], []], 'seen:yande.re:0': '\u3402', customSites: [{ host: 'b.test', engine: 'moebooru' }], hubSites: ['safebooru.org'], sync: { token: '别进来' } };
  const n = BM.mergeBackup(data);
  assert.deepEqual([n.subs, n.presets, n.stars, n.views, n.subGroups, n.starGroups, n.customSites], [1, 2, 1, 1, 1, 1, 1]);
  assert.deepEqual(A.subs.map((s) => [s.name, s.up]), [['甲', 'g1'], ['乙', 'g0'], ['丙', undefined]]);
  assert.deepEqual(A.presets.map((x) => [x.name, x.state.tags[0]]), [['同名', 'a'], ['一样', 'b'], ['同名（2）', 'z'], ['多的', 'c']]);
  assert.deepEqual(stars(A), ['c:yande.re:1', 'c:yande.re:2', 'c:yande.re:3']);
  assert.deepEqual([A['c:yande.re:1'].savedAt, A['c:yande.re:1'].up, A['c:yande.re:2'].up], [9000, 's0', 's1']);
  assert.deepEqual([A.subGroups.length, A.starGroups.length, A.customSites.map((x) => x.host), A.hubSites], [2, 1, ['a.test', 'b.test'], ['safebooru.org']]);
  assert.deepEqual(A.history.map((x) => x.tags[0]), ['新', '都有', '旧']);
  assert.equal(A['seen:yande.re:0'], '\u3401\u3402');
  assert.equal(A.settings.colsAt, 0, '旧备份没记宽度'); assert.deepEqual([A.settings.cols, A.settings.blacklist, A.settings.pinned, A.settings.creds.x.key, A.settings.不认识, A.sync], [3, 'guro\n备份里的\n本机加的', ['1girl'], '密钥', undefined, undefined]);
  // 再导一次：什么也不多
  const before = JSON.stringify({ ...A, setAt: 0 }), again = BM.mergeBackup(data);
  assert.ok(Object.values(again).every((x) => !x), JSON.stringify(again)); assert.equal(JSON.stringify({ ...A, setAt: 0 }), before);
});
test('导入到空白的浏览器：和备份一模一样', () => {
  const A = {}; on(A);
  const data = { settings: { cols: 3, blacklist: '只有这条', pinned: [], disabled: { 'e621.net': true } }, subs: [sub('甲')], presets: [{ name: 'p', state: {} }], hubSites: ['yande.re'], 'c:yande.re:1': post(1) };
  BM.mergeBackup(data);
  const { setAt, ...got } = A;
  got.subs = got.subs.map(({ at, err, ...s }) => s); // 更新时间不算
  assert.deepEqual(JSON.parse(JSON.stringify(got)), data);
});
test('导入以后同步：其他电脑只多不少', async () => {
  newCloud();
  const A = pc({ subs: [sub('甲')], 'c:yande.re:1': post(1) }), B = pc({ subs: [sub('乙')] });
  await sync(A); await sync(B); await sync(A);
  on(A); BM.mergeBackup({ subs: [sub('丙')], 'c:yande.re:3': post(3) }); await BM.syncNow(true); await sync(B);
  for (const m of [A, B]) { assert.deepEqual(names(m).sort(), ['丙', '乙', '甲'].sort()); assert.deepEqual(stars(m), ['c:yande.re:1', 'c:yande.re:3']); }
});
test('取消收藏再撤销：分组和收藏时间不变；中间同步过也能放回去', async () => {
  newCloud();
  const A = pc({ 'c:yande.re:1': post(1, { up: 'g', movedAt: 5000 }), 'c:yande.re:2': post(2) }), B = pc({});
  await sync(A); await sync(B);
  on(A); const was = structuredClone(A['c:yande.re:1']), old = BM.act.star(false, [post(1), post(2)]);
  assert.deepEqual(stars(A), []);
  await BM.syncNow(true); await sync(B); assert.deepEqual(stars(B), []);
  on(A); BM.act.unstarred(old); assert.deepEqual(A['c:yande.re:1'], was);
  await BM.syncNow(true); await sync(B); assert.deepEqual(B['c:yande.re:1'], was); assert.equal(stars(B).length, 2);
});
test('取消关注再撤销：删除已经同步出去的，再同步会恢复，分组和排序不变', async () => {
  newCloud();
  const A = pc({ subs: [sub('甲'), { ...sub('乙'), up: 'g', pos: 3 }] }), B = pc({});
  await sync(A); await sync(B);
  on(A); const old = BM.act.unfollow(sub('乙').id); await BM.syncNow(true); await sync(B);
  for (const m of [A, B]) assert.deepEqual(names(m), ['甲']);
  on(A); BM.act.refollow(old); await BM.syncNow(true); await sync(B); await sync(A);
  for (const m of [A, B]) { assert.deepEqual(names(m), ['甲', '乙']); const x = m.subs.find((s) => s.name === '乙'); assert.deepEqual([x.up, x.pos], ['g', 3]); }
});
