// 把 src/ 合成一个可直接装进油猴的脚本：node build.js
const fs = require('fs'), path = require('path'), at = (...p) => path.join(__dirname, ...p);
// 更新日志：版本号就是最上面一条，所以不写日志就出不了新版本。写错格式、中间漏了版本，都停在这里。
const LOG = [], follows = (a, b) => { const [x, y, z] = a.split('.').map(Number), [p, q, r] = b.split('.').map(Number); return z ? x === p && y === q && z === r + 1 : y ? x === p && y === q + 1 : x === p + 1; }; // a 是不是紧接着 b 的版本
const bad = (n, why) => { throw new Error(`CHANGELOG.md 第 ${n + 1} 行：${why}`); };
fs.readFileSync(at('CHANGELOG.md'), 'utf8').split(/\r?\n/).forEach((line, n) => {
  const [, ver, date] = line.match(/^## (\d+\.\d+\.\d+) \((\d{4}-\d\d-\d\d)\)$/) || [], last = LOG.at(-1);
  if (ver) {
    if (last && !last.items.length) bad(n, `${last.ver} 没有内容`);
    if (last && !follows(last.ver, ver)) bad(n, `${last.ver} 和 ${ver} 不连续`);
    LOG.push({ ver, date, items: [] });
  } else if (last && /^- \S/.test(line)) last.items.push(line.slice(2));
  else if (line && line !== '# 更新日志') bad(n, '应为“## 版本号 (年-月-日)”或“- 内容”');
});
if (!LOG.at(-1)?.items.length) throw new Error('CHANGELOG.md 最后一条没有内容');
const VERSION = LOG[0].ver;
const FILES = ['core', 'query', 'engines', 'dict', 'source', 'same', 'styles', 'local', 'fav', 'subs', 'groups', 'sync', 'update', 'download', 'context', 'panel', 'grid', 'viewer', 'app', 'hub-css', 'tree', 'feed', 'stars', 'views', 'hub', 'main'];
globalThis.document = undefined;
for (const f of ['core', 'query', 'engines']) require(at('src', f + '.js'));
const hosts = globalThis.BM.SITES.map((s) => s.host);
const icon = fs.readFileSync(at('src/styles.js'), 'utf8').match(/BM\.ICON = '([^']+)'/)[1];
// 图片和接口所在的域名；写主域名就包含子域名。最后的 * 让油猴在遇到新站点时询问，而不是直接拒绝。
const connect = [...new Set(hosts.map((h) => h.replace(/^(danbooru|safebooru)\.donmai/, 'donmai'))), 'aibooru.download', 'api.github.com', 'update.greasyfork.org', '*'];
// 油猴靠 name 加 namespace 认脚本，name 一改就会当成新脚本装，原来的收藏和关注都留在旧脚本里。所以 name 不动，显示的名字写在各语言的 name 里。
const head = [
  ['name', 'Booru 伴侣'], ...['en', 'zh', 'zh-CN', 'zh-TW'].map((l) => [`name:${l}`, 'Booru Mate']), ['namespace', 'booru-mate'], ['version', VERSION], ['author', 'booru-mate'], ['license', 'GPL-3.0-only'],
  ['description', '为 Danbooru、Gelbooru、yande.re、Konachan、Safebooru、e621 等图站提供筛选面板、瀑布流、看图器、中文标签、多站搜索、关注、批量下载和自动同步'],
  ['description:en', 'Filter panel, masonry wall, image viewer, Chinese tag translations, multi-site search, following, batch download and sync for Danbooru, Gelbooru, yande.re, Konachan, Safebooru, e621 and other booru sites. The interface is in Chinese.'],
  ['description:zh-TW', '為 Danbooru、Gelbooru、yande.re、Konachan、Safebooru、e621 等圖站提供篩選面板、瀑布流、看圖器、中文標籤、多站搜尋、關注、批次下載和自動同步（介面為簡體中文）'],
  ['icon', icon], ...hosts.map((h) => ['match', `https://${h}/*`]),
  ['inject-into', 'content'], ['run-at', 'document-start'], ['noframes', ''],
  ...['GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_listValues', 'GM_addValueChangeListener', 'GM_xmlhttpRequest', 'GM_download', 'GM_registerMenuCommand', 'GM_openInTab', 'GM_setClipboard', 'GM_info'].map((g) => ['grant', g]),
  ...connect.map((c) => ['connect', c]),
].map(([k, v]) => `// @${k.padEnd(12)} ${v}`.trimEnd());
// 脚本里带最近 100 个版本的日志，放在 update.js 前面
const changes = `// ===== CHANGELOG.md =====\nNS.BM.changes = [\n${LOG.slice(0, 100).map((x) => `  ${JSON.stringify(x)},\n`).join('')}];\n\n`;
const body = FILES.map((f) => `${f === 'update' ? changes : ''}// ===== ${f}.js =====\n${fs.readFileSync(at('src', f + '.js'), 'utf8').trim()}`).join('\n\n').replace(/globalThis\.BM\b/g, 'NS.BM');
const out = `// ==UserScript==\n${head.join('\n')}\n// ==/UserScript==\n\n(() => {\n'use strict';\nconst NS = {}; // 不往页面上挂任何全局变量\n\n${body}\n})();\n`;
new Function(out); // 语法不对就在这里报错
fs.writeFileSync(at('booru-mate.user.js'), out);
console.log(`booru-mate.user.js ${VERSION}  ${(out.length / 1024).toFixed(0)} KB`);
