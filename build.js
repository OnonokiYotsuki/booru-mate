// 把 src/ 合成一个可直接装进油猴的脚本：node build.js
const fs = require('fs'), path = require('path'), at = (...p) => path.join(__dirname, ...p);
const VERSION = '0.3.40';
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
const body = FILES.map((f) => `// ===== ${f}.js =====\n${fs.readFileSync(at('src', f + '.js'), 'utf8').trim()}`).join('\n\n').replace(/globalThis\.BM\b/g, 'NS.BM');
const out = `// ==UserScript==\n${head.join('\n')}\n// ==/UserScript==\n\n(() => {\n'use strict';\nconst NS = {}; // 不往页面上挂任何全局变量\n\n${body}\n})();\n`;
new Function(out); // 语法不对就在这里报错
fs.writeFileSync(at('booru-mate.user.js'), out);
console.log(`booru-mate.user.js  ${(out.length / 1024).toFixed(0)} KB`);
