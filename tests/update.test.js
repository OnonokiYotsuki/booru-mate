// 版本检查：版本号怎么比、一天查几次、提醒几次、出错怎么办。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), SRC = path.join(__dirname, '..');
let mem = {}, reply, asked = [];
Object.assign(globalThis, {
  GM_getValue: (k) => (k in mem ? structuredClone(mem[k]) : undefined), GM_setValue: (k, v) => { mem[k] = structuredClone(v); }, GM_deleteValue: (k) => { delete mem[k]; }, GM_listValues: () => Object.keys(mem),
  GM_info: { script: { version: '0.3.9' } }, document: { hidden: false },
  GM_xmlhttpRequest: (o) => { asked.push(o.url); setImmediate(() => (reply ? o.onload({ status: reply.status || 200, response: new Blob([reply.text || '']) }) : o.onerror({}))); },
});
const doc = globalThis.document; delete globalThis.document;
for (const f of ['core', 'update']) require(path.join(SRC, 'src', f + '.js'));
globalThis.document = doc;
const BM = globalThis.BM, meta = (v) => ({ text: `// ==UserScript==\r\n// @name         x\r\n// @version      ${v}\r\n// ==/UserScript==\r\n` });
BM.settings = structuredClone(BM.DEFAULTS);
// 打开一个页面：定时器立刻走完，返回弹出的提示。
const visit = async () => {
  const said = [], real = globalThis.setTimeout; let run;
  BM.say = (...a) => said.push(a);
  globalThis.setTimeout = (fn) => { run = fn(); };
  try { BM.startUpdate(); } finally { globalThis.setTimeout = real; }
  await run;
  return said;
};

test('版本号逐段比数字，不按文字比', () => {
  for (const [a, b, r] of [['0.3.10', '0.3.9', true], ['0.3.9', '0.3.10', false], ['0.4', '0.3.33', true], ['1.0', '1.0.0', false], ['0.3.33', '0.3.33', false], ['0.3.1', '0.3', true]]) assert.equal(BM.newer(a, b), r, `${a} ${b}`);
});
test('有新版本：一天只查一次，一个版本只提醒一次', async () => {
  mem = {}; asked = []; reply = meta('0.3.10');
  const [a, ...more] = await visit();
  assert.equal(a[0], 'Booru Mate 有新版本 0.3.10'); assert.deepEqual(a[3].map((x) => x.label), ['更新内容', '更新']); assert.equal(more.length, 0);
  assert.deepEqual([asked, BM.newVersion()], [['https://update.greasyfork.org/scripts/612712/script.meta.js'], '0.3.10']);
  assert.deepEqual([await visit(), asked.length], [[], 1]);
  mem.update.at -= 25 * 36e5; // 过了一天，还是这个版本
  assert.deepEqual([await visit(), asked.length], [[], 2]);
  mem.update.at -= 25 * 36e5; reply = meta('0.4.0');
  assert.equal((await visit())[0][0], 'Booru Mate 有新版本 0.4.0');
});
test('已是最新，或装的比线上还新：不提醒', async () => {
  for (const v of ['0.3.9', '0.3.8']) { mem = {}; reply = meta(v); assert.deepEqual([await visit(), BM.newVersion()], [[], '']); }
  mem = { update: { at: Date.now(), ver: '0.3.10', told: '', ran: '0.3.10' } }; GM_info.script.version = '0.3.10'; // 查到以后已经更新了
  assert.deepEqual([await visit(), BM.newVersion()], [[], '']);
  GM_info.script.version = '0.3.9';
});
test('更新以后提示一次，第一次安装和换回旧版不提示', async () => {
  const run = async (v) => { GM_info.script.version = v; return (await visit()).map((x) => x[0]); };
  mem = {}; reply = meta('0.3.9');
  assert.deepEqual([await run('0.3.9'), mem.update.ran], [[], '0.3.9'], '第一次安装');
  assert.deepEqual([await run('0.3.10'), await run('0.3.10')], [['Booru Mate 已更新到 0.3.10'], []]);
  assert.deepEqual([await run('0.3.9'), mem.update.ran], [[], '0.3.9'], '换回旧版');
  mem = { update: { at: Date.now(), ver: '0.3.10', told: '0.3.10' } }; // 从没记过 ran 的旧版本更新上来
  assert.deepEqual(await run('0.3.10'), ['Booru Mate 已更新到 0.3.10']);
  BM.settings.checkUpdate = false; asked = []; // 关了自动检查，也不联网
  assert.deepEqual([await run('0.3.11'), await run('0.3.11'), asked.length], [['Booru Mate 已更新到 0.3.11'], [], 0]);
  BM.settings.checkUpdate = true; GM_info.script.version = '0.3.9';
});
test('没查成：不打扰，一小时后再试；手动检查会说明原因', async () => {
  mem = {}; asked = []; reply = { status: 503 };
  assert.deepEqual([await visit(), await visit(), asked.length], [[], [], 1]);
  mem.update.at -= 61 * 6e4; reply = meta('0.3.10');
  assert.deepEqual([(await visit()).length, asked.length], [1, 2]);
  reply = { status: 503 }; await assert.rejects(BM.checkUpdate(), /Greasy Fork 返回 503/);
  reply = { text: '<html>' }; await assert.rejects(BM.checkUpdate(), /无法读取/);
  assert.equal(BM.newVersion(), '0.3.10', '出错不丢掉已知的新版本');
});
test('关掉以后，或页面在后台时，不查也不提醒', async () => {
  mem = {}; asked = []; reply = meta('0.3.10');
  BM.settings.checkUpdate = false; assert.deepEqual([await visit(), asked.length], [[], 0]); BM.settings.checkUpdate = true;
  document.hidden = true; assert.deepEqual([await visit(), asked.length], [[], 0]); document.hidden = false;
});
