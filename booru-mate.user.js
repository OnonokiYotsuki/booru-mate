// ==UserScript==
// @name         Booru 伴侣
// @name:en      Booru Mate
// @name:zh      Booru Mate
// @name:zh-CN   Booru Mate
// @name:zh-TW   Booru Mate
// @namespace    booru-mate
// @version      0.3.43
// @author       booru-mate
// @license      GPL-3.0-only
// @description  为 Danbooru、Gelbooru、yande.re、Konachan、Safebooru、e621 等图站提供筛选面板、瀑布流、看图器、中文标签、多站搜索、关注、批量下载和自动同步
// @description:en Filter panel, masonry wall, image viewer, Chinese tag translations, multi-site search, following, batch download and sync for Danbooru, Gelbooru, yande.re, Konachan, Safebooru, e621 and other booru sites. The interface is in Chinese.
// @description:zh-TW 為 Danbooru、Gelbooru、yande.re、Konachan、Safebooru、e621 等圖站提供篩選面板、瀑布流、看圖器、中文標籤、多站搜尋、關注、批次下載和自動同步（介面為簡體中文）
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48cmVjdCB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCIgcng9IjI4IiBmaWxsPSIjMWYyMTMwIi8+PHJlY3QgeD0iMjIiIHk9IjIyIiB3aWR0aD0iMzgiIGhlaWdodD0iNTAiIHJ4PSI3IiBmaWxsPSIjM2I5Y2U4Ii8+PHJlY3QgeD0iMjIiIHk9IjgwIiB3aWR0aD0iMzgiIGhlaWdodD0iMjYiIHJ4PSI3IiBmaWxsPSIjYzc5N2ZmIi8+PHJlY3QgeD0iNjgiIHk9IjIyIiB3aWR0aD0iMzgiIGhlaWdodD0iMjYiIHJ4PSI3IiBmaWxsPSIjNGZkMjY4Ii8+PHJlY3QgeD0iNjgiIHk9IjU2IiB3aWR0aD0iMzgiIGhlaWdodD0iNTAiIHJ4PSI3IiBmaWxsPSIjZmY4YThiIi8+PC9zdmc+Cg==
// @match        https://danbooru.donmai.us/*
// @match        https://safebooru.donmai.us/*
// @match        https://aibooru.online/*
// @match        https://gelbooru.com/*
// @match        https://safebooru.org/*
// @match        https://yande.re/*
// @match        https://konachan.com/*
// @match        https://konachan.net/*
// @match        https://rule34.xxx/*
// @match        https://tbib.org/*
// @match        https://xbooru.com/*
// @match        https://hypnohub.net/*
// @match        https://e621.net/*
// @match        https://e926.net/*
// @inject-into  content
// @run-at       document-start
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_download
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_setClipboard
// @grant        GM_info
// @connect      donmai.us
// @connect      aibooru.online
// @connect      gelbooru.com
// @connect      safebooru.org
// @connect      yande.re
// @connect      konachan.com
// @connect      konachan.net
// @connect      rule34.xxx
// @connect      tbib.org
// @connect      xbooru.com
// @connect      hypnohub.net
// @connect      e621.net
// @connect      e926.net
// @connect      aibooru.download
// @connect      api.github.com
// @connect      update.greasyfork.org
// @connect      *
// ==/UserScript==

(() => {
'use strict';
const NS = {}; // 不往页面上挂任何全局变量

// ===== core.js =====
// 公共底座：命名空间、DOM 助手、设置存储、限速请求。各文件共用 NS.BM，build.js 把它们合成一个脚本。
(() => {
  const BM = (NS.BM = NS.BM || {});

  // ---------- DOM ----------
  // h('button', {class:'x', onclick:fn, title:'..'}, '文字', childNode)
  // 站点数据一律走 textContent / 属性，不碰 innerHTML。
  BM.h = (tag, props, ...kids) => {
    const svg = tag === 'svg' || tag === 'path';
    const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') {
        for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x);
      } else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (!svg && k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
    return el;
  };

  const ICONS = {
    hide: 'M12 7a5 5 0 0 1 4.6 6.9l2.9 2.9A11.8 11.8 0 0 0 23 12c-1.7-4.4-6-7.5-11-7.5-1.4 0-2.7.3-4 .7l2.2 2.2A5 5 0 0 1 12 7ZM2 4.3l2.7 2.7A11.8 11.8 0 0 0 1 12c1.7 4.4 6 7.5 11 7.5 1.5 0 3-.3 4.4-.8l3.3 3.3 1.3-1.3L3.3 3 2 4.3ZM7.5 9.8l1.6 1.6a3 3 0 0 0 3.5 3.5l1.6 1.6A5 5 0 0 1 7.5 9.8Zm4.3-.8 3.2 3.1V12a3 3 0 0 0-3-3h-.2Z',
    swap: 'M7 11 3 15l4 4v-3h7v-2H7v-3Zm14-2-4-4v3h-7v2h7v3l4-4Z',
    reload: 'M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z',
    search: 'M10 4a6 6 0 1 0 3.7 10.7l4.8 4.8 1.4-1.4-4.8-4.8A6 6 0 0 0 10 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z',
    down: 'M11 4h2v8.2l3-3 1.4 1.4L12 16l-5.4-5.4L8 9.2l3 3V4ZM5 18h14v2H5z',
    star: 'm12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1L7.6 14 3 9.6l6.3-.8L12 3Z',
    close: 'm6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z',
    left: 'M15.4 5 17 6.6 11.5 12l5.5 5.4-1.6 1.6L8.4 12l7-7Z',
    right: 'M8.6 5 7 6.6l5.5 5.4L7 17.4 8.6 19l7-7-7-7Z',
    open: 'M5 5h6v2H7v10h10v-4h2v6H5V5Zm8 0h6v6h-2V8.4l-6.3 6.3-1.4-1.4L15.6 7H13V5Z',
    play: 'M8 5v14l11-7L8 5Z',
    pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
    copy: 'M8 4h11v13H8V4Zm2 2v9h7V6h-7ZM5 8h1.5v10.5H15V20H5V8Z',
    stack: 'M3 3h12v3h-2V5H5v8h1v2H3V3Zm5 5h13v13H8V8Zm2 2v9h9v-9h-9Z',
    follow: 'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM3 20v-1.5C3 15.5 6.5 14 10 14s7 1.5 7 4.5V20H3ZM18 5h2v3h3v2h-3v3h-2v-3h-3V8h3V5Z',
    followed: 'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM3 20v-1.5C3 15.5 6.5 14 10 14s7 1.5 7 4.5V20H3Zm15-7.2-3.2-3.2 1.4-1.4 1.8 1.8L22 6l1.4 1.4-5.4 5.4Z',
    filter: 'M4 5h16v2l-6 6.5V20l-4-2v-4.5L4 7V5Z',
    folder: 'M3 5h7l2 2h9v12H3V5Zm2 2v10h14V9h-7.8l-2-2H5Z',
    plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z',
    minus: 'M5 11h14v2H5v-2Z',
    note: 'M4 4h16v12H9l-5 4V4Zm2 2v10l2.3-2H18V6H6Zm2 2h8v1.8H8V8Zm0 3h5v1.8H8V11Z',
    fit: 'M4 4h6v2H6v4H4V4Zm10 0h6v6h-2V6h-4V4ZM4 14h2v4h4v2H4v-6Zm14 0h2v6h-6v-2h4v-4Z',
    wide: 'M3 5h2v14H3V5Zm16 0h2v14h-2V5ZM9.5 8 6 12l3.5 4v-3h5v3l3.5-4-3.5-4v3h-5V8Z',
    real: 'M4 5h16v14H4V5Zm2 2v10h12V7H6Zm2.2 1.8H10v6.4H8.2V8.8Zm5.8 0h1.8v6.4H14V8.8ZM11.2 10h1.6v1.6h-1.6V10Zm0 2.4h1.6V14h-1.6v-1.6Z',
    more: 'M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
    check: 'm9.5 17.4-5-5L6 11l3.5 3.5L18 6l1.5 1.4-10 10Z',
    pin: 'M9 3h6v2l-1 1v5l3 3v2h-4v5l-1 1-1-1v-5H7v-2l3-3V6L9 5V3Z',
    link: 'M3.9 12A3.1 3.1 0 0 1 7 8.9h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12ZM8 13h8v-2H8v2Zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10Z',
    mark: 'M6 3h12v18l-6-4.5L6 21V3Z',
    dice: 'M5 5h14v14H5V5Zm3 2a1.4 1.4 0 1 0 0 2.9A1.4 1.4 0 0 0 8 7Zm8 0a1.4 1.4 0 1 0 0 2.9A1.4 1.4 0 0 0 16 7Zm-4 3.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8ZM8 14a1.4 1.4 0 1 0 0 2.9A1.4 1.4 0 0 0 8 14Zm8 0a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9Z',
    info: 'M11 10h2v8h-2zM11 6h2v2h-2zM12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z',
    grid: 'M4 4h7v9H4zM13 4h7v5h-7zM4 15h7v5H4zM13 11h7v9h-7z',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm6.7 8h-3a14 14 0 0 0-1.2-5A7 7 0 0 1 18.7 11ZM12 5c.7 0 1.6 2 1.8 6h-3.6c.2-4 1.1-6 1.8-6ZM9.5 6a14 14 0 0 0-1.2 5h-3A7 7 0 0 1 9.5 6Zm-4.2 7h3a14 14 0 0 0 1.2 5 7 7 0 0 1-4.2-5ZM12 19c-.7 0-1.6-2-1.8-6h3.6c-.2 4-1.1 6-1.8 6Zm2.5-1a14 14 0 0 0 1.2-5h3a7 7 0 0 1-4.2 5Z',
  };
  BM.icon = (name, size = 16) =>
    BM.h('svg', { viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'currentColor', 'aria-hidden': 'true' }, BM.h('path', { d: ICONS[name] }));

  // ---------- 小工具 ----------
  // yande.re、Konachan 自带的 Prototype.js 会改掉内置方法：Array.from 不认第二个参数，
  // 元素的 remove() 在已经移除时会报错。油猴默认和页面共用一套内置方法，所以这两种写法一律用下面的代替。
  BM.times = (n, fn) => { const out = []; for (let i = 0; i < n; i++) out.push(fn(i)); return out; };
  BM.drop = (el) => { el?.parentNode?.removeChild(el); };
  BM.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  BM.debounce = (fn, ms) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };
  // 清空、批量删除的按钮要点两下：第一下问一句，4 秒内再点才算。ask 返回要问的话，返回空就什么也不做。
  BM.twice = (label, ask, run, props) => {
    let armed;
    const b = BM.h('button', { type: 'button', ...props, onclick: () => {
      if (armed) { clearTimeout(armed); armed = null; b.textContent = label; return run(); }
      const t = ask();
      if (!t) return;
      b.textContent = t;
      armed = setTimeout(() => { armed = null; b.textContent = label; }, 4000);
    } }, label);
    return b;
  };
  BM.fmtNum = (n) => (n == null ? '' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'm' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n));
  BM.fmtSize = (b) => (!b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB');
  BM.fmtDate = (ms) => {
    if (!ms) return '';
    const d = new Date(ms), p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  BM.fmtDur = (s) => (!s ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
  BM.hasCJK = (s) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);

  // ---------- 设置 ----------
  BM.DEFAULTS = {
    layout: 'masonry', // masonry | square | native
    cols: 0, // 0 = 按宽度自动
    colsAt: 0, // 选定列数时图墙有多宽。换了宽度就按比例增减
    quality: 'auto', // auto | low | high
    infinite: true,
    limit: 40,
    uiZh: true,
    tagZh: true,
    onlineZh: true,
    seen: 'dim', // dim | hide | off，只管怎么显示
    logViews: true, // 记录观看历史
    checkUpdate: true, // 每天检查一次新版本
    sticky: false,
    stickyState: null,
    openIn: 'viewer', // viewer | page
    hoverPlay: true,
    siteFav: true, // 收藏时连同站内收藏一起加、一起取消
    ctxMenu: true, // 在图片、看图器和标签上用自己的右键菜单
    blacklist: 'guro\nscat\nloli -rating:g\nshota -rating:g',
    blackMode: 'hide', // hide | blur
    pinned: ['1girl', 'solo', 'scenery', 'highres'],
    nameTpl: '{site}/{artist}/{id}_{character}_{md5}.{ext}',
    sidecar: false,
    slideSec: 5,
    infoPane: true,
    infoLeft: false, // 看图器的信息栏放在左边
    dedupe: true, // 重复的图叠成一张
    creds: {}, // host -> {user, key}
    disabled: {}, // host -> true
  };
  BM.settings = structuredClone(BM.DEFAULTS);
  // 图墙这么宽时排几列。full 是窗口最大化时图墙的宽度，0.3.30 以前选的列数没记宽度，就当是在那时选的。
  BM.colsFor = (w, { cols, colsAt } = {}, full = w) => {
    const auto = (x) => Math.min(10, Math.max(2, x / 235));
    if (!cols) return Math.round(auto(w));
    const at = colsAt || (full < 700 ? 1400 : full); // 手机上没有宽度可参照，按电脑上选的算
    return Math.min(Math.max(12, cols), Math.max(Math.min(2, cols), Math.round((cols * auto(w)) / auto(at))));
  };

  // 油猴的存储所有站点共用，每次打开页面都会整份载入，所以别往里塞大块数据。
  BM.kv = {
    get(keys) {
      const out = {};
      for (const k of keys === null ? GM_listValues() : [].concat(keys)) { const v = GM_getValue(k); if (v !== undefined) out[k] = v; }
      return out;
    },
    set(obj) { for (const k in obj) GM_setValue(k, obj[k]); BM.touch(Object.keys(obj)); },
    remove(keys) { for (const k of [].concat(keys)) GM_deleteValue(k); BM.touch([].concat(keys)); },
  };
  BM.touch = () => {}; // 哪些键刚改过，sync.js 会接过去
  const hooks = {};
  BM.store = {
    async get(key, def) { const v = GM_getValue(key); return v === undefined ? def : v; },
    async set(key, val) { GM_setValue(key, val); BM.touch([key]); },
    // 读和写之间不等待，别的标签页插不进来，不会互相盖掉。
    update(key, def, fn) { const v = GM_getValue(key), n = fn(v === undefined ? def : v); GM_setValue(key, n); BM.touch([key]); return n; },
    fire(key, val) { for (const fn of hooks[key] || []) fn(val); },
    on(key, fn) { (hooks[key] ||= []).push(fn); if (typeof GM_addValueChangeListener === 'function') GM_addValueChangeListener(key, (k, old, val) => fn(val, old)); },
  };
  BM.loadSettings = async () => {
    const S = await BM.store.get('settings', {});
    Object.assign(BM.settings, S);
    if (S.seen === 'off' && !('logViews' in S)) await BM.saveSettings({ logViews: false }); // 0.3.31 以前「不标记」也表示不记录，那时选的沿用原意
    BM.customSites = await BM.store.get('customSites', []);
    return BM.settings;
  };
  // 只写入变化的键，避免多个标签页互相覆盖。
  BM.saveSettings = async (patch) => {
    Object.assign(BM.settings, patch);
    BM.store.update('settings', {}, (cur) => ({ ...cur, ...patch }));
    BM.stampSettings(Object.keys(patch));
  };
  // 每项设置记下改的时间，几台电脑同步时后改的算数。
  BM.stampSettings = (keys) => BM.store.update('setAt', {}, (cur) => ({ ...cur, ...Object.fromEntries(keys.map((k) => [k, Date.now()])) }));
  // 开新标签页走油猴接口：中间等过网络请求时，window.open 会被当成弹窗拦掉。
  BM.openTab = (url) => { if (typeof GM_openInTab === 'function') GM_openInTab(url, { active: true, insert: true, setParent: true }); else open(url, '_blank', 'noopener'); };

  // ---------- 网络 ----------
  // 本站请求用 fetch（带登录状态）；别的站只能走油猴的跨域接口。两边返回同样的 {status, ok, body}。
  const gmFetch = (url, { signal, headers, ms, blob, onprogress, method = 'GET', data, own }) => new Promise((ok, no) => {
    const host = new URL(url).host, stop = () => { req?.abort?.(); no(new DOMException('已取消', 'AbortError')); };
    const fail = (e) => no(Object.assign(new Error(/connect list|blacklist|refused to connect|not permitted|denied/i.test(`${e?.error || ''} ${e?.statusText || ''}`) ? `油猴未允许访问 ${host}。请在询问时选择「总是允许」，然后重试` : `无法连接 ${host}，请检查网络`), { net: !/connect list|blacklist|refused to connect|not permitted|denied/i.test(`${e?.error || ''} ${e?.statusText || ''}`) }));
    const req = GM_xmlhttpRequest({
      method, url, headers, data, timeout: ms, responseType: blob ? 'blob' : 'text', onprogress, ...(own ? { anonymous: true, nocache: true } : {}),
      onload: (r) => ok({ status: r.status, ok: r.status >= 200 && r.status < 300, body: blob ? r.response : r.responseText ?? r.response ?? '' }),
      onerror: fail, ontimeout: () => no(new Error(`${host} 响应超时（${ms / 1000} 秒）`)), onabort: () => no(new DOMException('已取消', 'AbortError')),
    });
    signal?.addEventListener('abort', stop, { once: true });
  });
  const netFetch = async (url, { signal, headers, ms }) => {
    const limit = AbortSignal.timeout(ms), host = new URL(url).host;
    try {
      const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, limit]) : limit, headers, credentials: 'include' });
      return { status: r.status, ok: r.ok, body: await r.text() };
    } catch (e) {
      if (signal?.aborted) throw e;
      throw Object.assign(new Error(limit.aborted ? `${host} 响应超时（${ms / 1000} 秒）` : `无法连接 ${host}，请检查网络`), { net: !limit.aborted });
    }
  };
  // 连接偶尔会断一下：断线（不是超时，也不是站点拒绝）自动再试一次。
  const again = async (fn, signal) => {
    try { return await fn(); } catch (e) {
      if (!e.net || signal?.aborted) throw e;
      await BM.sleep(800);
      signal?.throwIfAborted();
      return fn();
    }
  };
  // 自动同步用：不带 cookie、不用浏览器缓存，内容一律按 UTF-8 读。
  BM.send = async (url, opt) => {
    const r = await gmFetch(url, { ms: 120000, ...opt, blob: true, own: true }), b = r.body; // 成功时是 Blob；404 之类失败的回复，油猴给的是文字
    return { ...r, body: typeof b === 'string' ? b : typeof b?.text === 'function' ? await b.text() : '' };
  };
  // 图片文件放在各站的 CDN 上，一律走跨域接口。
  // Gelbooru 的图片服务器要看到请求来自它自己的页面才给图，否则转到一个网页。
  BM.refOf = (url) => (/^https:\/\/([\w-]+\.)*gelbooru\.com\//.test(url) ? 'https://gelbooru.com/' : '');
  BM.blob = async (url, opt = {}) => {
    const ref = BM.refOf(url), headers = ref ? { Referer: ref } : undefined;
    const r = await again(() => gmFetch(url, { ms: 180000, headers, ...opt, blob: true }), opt.signal);
    if (!r.ok) throw new Error(`${new URL(url).host} 返回 ${r.status}`);
    if (/^text\/html/.test(r.body?.type || '')) throw new Error(`${new URL(url).host} 返回的是网页，不是图片`); // 别当成图片存下来
    return r.body;
  };
  // 图能不能直接放在当前页面上。Gelbooru 的图只能放在它自己的页面上；Danbooru 的页面只许放它自己的图。
  BM.isDan = (host) => /(^|\.)donmai\.us$/.test(host);
  BM.canShow = (url) => (BM.isDan(location.host) ? BM.isDan(new URL(url, location.href).host) : !BM.refOf(url) || !!BM.refOf(location.href));
  let sight;
  const jobs = new WeakMap();
  const onSight = (im, run) => { // 滚到附近才去取
    if (im.loading !== 'lazy') return run();
    sight ||= new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { sight.unobserve(e.target); jobs.get(e.target)?.(); } }, { rootMargin: '1000px' });
    jobs.set(im, run);
    sight.observe(im);
  };
  // 给 <img> 装上地址。不能直接放的，由脚本取回来再放；聚合页里直接放失败的，也这样再试一次。
  BM.setImg = (im, url, fail = () => {}) => {
    const take = () => {
      im.onerror = fail;
      im.removeAttribute('src'); // 取的时候别露出裂图标
      BM.blob(url).then((b) => { const u = URL.createObjectURL(b); im.addEventListener('load', () => URL.revokeObjectURL(u), { once: true }); im.src = u; }, fail);
    };
    if (!BM.canShow(url)) return onSight(im, take);
    im.onerror = () => (BM.isHub() ? take() : fail());
    im.src = url;
  };

  // ---------- 限速请求 ----------
  // 同一站点两次请求至少间隔 GAP 毫秒；429/503 退避重试两次。
  const GAP = 400, last = new Map();
  BM.http = async (url, kind = 'json', { signal, headers } = {}) => {
    const host = new URL(url).host;
    for (let attempt = 0; ; attempt++) {
      const now = Date.now(), at = Math.max(now, (last.get(host) || 0) + GAP);
      last.set(host, at);
      if (at > now) await BM.sleep(at - now);
      signal?.throwIfAborted();
      const res = await again(() => (new URL(url).origin === location.origin ? netFetch : gmFetch)(url, { signal, headers, ms: 20000 }), signal);
      if ((res.status === 429 || res.status === 503) && attempt < 2) {
        await BM.sleep(1500 * (attempt + 1));
        continue;
      }
      const text = res.body;
      if (kind === 'text') {
        if (!res.ok) throw new BM.HttpError(res.status, host, text);
        return text;
      }
      let data = null;
      if (text.trim()) {
        try { data = JSON.parse(text); } catch { throw new BM.HttpError(res.status, host, text); }
      }
      if (!res.ok) throw new BM.HttpError(res.status, host, text, data);
      return data;
    }
  };
  BM.HttpError = class extends Error {
    constructor(status, host, body, data) {
      const msg = data?.message || '';
      super(
        /TagLimitError/.test(body) ? '超出该站的标签数上限'
          : /QueryCanceled|timed out running/.test(body) ? '站点查询超时，请缩小时间范围或更换标签'
          : status === 401 ? `${host} 的接口需要 API 密钥`
          : status === 403 || /just a moment|cf-chl|challenge-platform/i.test(body || '') ? `${host} 需要人机验证，请在该站完成验证后重试`
          : status === 429 ? `${host} 限制了请求频率，请稍后重试`
          : status === 200 ? `无法解析 ${host} 返回的内容`
          : `${host} 返回 ${status}${msg ? '：' + msg : ''}`
      );
      this.status = status;
      this.timeout = /QueryCanceled|timed out running/.test(body || '');
      this.tagLimit = /TagLimitError/.test(body || '');
    }
  };
})();

// ===== query.js =====
// 与站点无关的搜索状态，以及在本地判断一张图是否符合条件。
// 各站语法的翻译在 engines.js，这里只管"条件是什么"。
(() => {
  const BM = NS.BM;

  BM.emptyState = () => ({
    tags: [], // 原样标签，可带 - 或 ~ 前缀
    ratings: [], // g s q e 的子集，空 = 全部
    order: '', // '' = 最新；oldest = 最早收藏，只有收藏页有
    score: '', // '>=10' '<5' '10..50'
    fav: '',
    ageN: 0,
    ageU: 'd', // d w m y
    media: [], // still gif video，空 = 全部
    orient: '', // land port square
    hires: false, // 400 万像素以上
    minW: 0,
    minH: 0,
    excl: [], // 快捷排除，见 BM.EXCL
  });
  BM.FILTER_KEYS = ['ratings', 'order', 'score', 'fav', 'ageN', 'ageU', 'media', 'orient', 'hires', 'minW', 'minH', 'excl'];

  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // 只留下和默认值不同的键，用于网址、预设和比较。
  BM.compact = (s) => {
    const base = BM.emptyState(), out = {};
    for (const k in base) if (s[k] !== undefined && !eq(s[k], base[k])) out[k] = s[k];
    if (!out.ageN) delete out.ageU;
    return out;
  };
  BM.expand = (c) => ({ ...BM.emptyState(), ...structuredClone(c || {}) });
  BM.sameState = (a, b) => {
    const n = (s) => { const c = BM.compact(s); for (const k of ['tags', 'ratings', 'media', 'excl']) if (c[k]) c[k] = [...c[k]].sort(); return c; };
    const x = n(a), y = n(b);
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    return [...keys].every((k) => eq(x[k], y[k]));
  };

  // 快捷排除：tags 用于本地判断（各站写法不一，都列上）。
  BM.EXCL = {
    ai: { name: 'AI 图', tags: ['ai-generated', 'ai-assisted', 'ai_generated', 'ai_assisted', 'ai-created', 'ai_created', 'stable_diffusion', 'novelai', 'midjourney'] },
    comic: { name: '漫画', tags: ['comic', '4koma', 'manga', 'comic_page', 'multiple_4koma'] },
    mono: { name: '黑白', tags: ['monochrome', 'greyscale', 'grayscale', 'black_and_white'] },
    wm: { name: '水印', tags: ['watermark', 'sample_watermark', 'patreon_logo', 'third-party_watermark'] },
    furry: { name: '兽人', tags: ['furry', 'anthro', 'furry_female', 'furry_male'] },
    male: { name: '男性主角', tags: ['male_focus', 'solo_male', 'male_only', 'yaoi'] },
    '3d': { name: '3D', tags: ['3d', '3d_(artwork)', 'blender_(medium)', 'koikatsu', 'mmd', 'source_filmmaker', 'source_filmmaker_(artwork)'] },
  };

  // ---------- 范围 ----------
  // 接受 10  >10  >=10  <10  <=10  10..50  10..  ..50 ；裸数字按"至少"理解。
  BM.parseRange = (s, float) => {
    s = String(s ?? '').replace(/[\s,，]/g, '').replace(/＞/g, '>').replace(/＜/g, '<').replace(/≥/g, '>=').replace(/≤/g, '<=');
    if (!s) return null;
    let m;
    const N = '(-?\\d+(?:\\.\\d+)?)';
    if ((m = s.match(new RegExp(`^${N}$`)))) return { min: +m[1] };
    if ((m = s.match(new RegExp(`^(>=|<=|>|<)${N}$`)))) {
      const v = +m[2], step = float || !Number.isInteger(v) ? 1e-6 : 1;
      return m[1] === '>=' ? { min: v } : m[1] === '<=' ? { max: v } : m[1] === '>' ? { min: v + step } : { max: v - step };
    }
    if ((m = s.match(new RegExp(`^${N}?\\.\\.${N}?$`))) && (m[1] || m[2])) {
      const r = {};
      if (m[1]) r.min = +m[1];
      if (m[2]) r.max = +m[2];
      return r;
    }
    return null;
  };
  BM.fmtRange = (r) => (!r ? '' : r.min != null && r.max != null ? `${r.min}..${r.max}` : r.min != null ? `>=${r.min}` : `<=${r.max}`);
  BM.inRange = (r, v) => (r.min == null || v >= r.min) && (r.max == null || v <= r.max);

  // ---------- 时间 ----------
  const DAY = 864e5;
  BM.ageMs = (n, u) => n * { h: DAY / 24, d: DAY, w: 7 * DAY, m: 30 * DAY, y: 365 * DAY }[u];
  BM.ageCutoff = (s) => (s.ageN ? Date.now() - BM.ageMs(s.ageN, s.ageU) : 0);

  // ---------- 切词 ----------
  BM.tokenize = (s) => String(s || '').match(/(?:"[^"]*"|[^\s"])+/g) || [];
  // 括号分组和 or 没法安全拆开，遇到就整体交给服务器。
  BM.isComplex = (tags) => tags.some((t) => t === 'or' || t === 'and' || t === '(' || t === ')' || t === '~' || /^-?\($/.test(t) || /^[{(].|.[})]$/.test(t) && !/_\(|\w\(/.test(t));

  // ---------- 本地判断 ----------
  const RL = { g: 'g', general: 'g', safe: 'g', s: 's', sensitive: 's', q: 'q', questionable: 'q', e: 'e', explicit: 'e' };
  BM.ratingLetter = (v) => RL[String(v || '').toLowerCase()] || '';

  // 只有服务器能判断的元标签。不在这里的冒号前缀（re:zero、honkai:_star_rail）是普通标签名。
  const SERVER_ONLY = new Set('pool ordpool fav ordfav favgroup ordfavgroup favoritedby approver commenter comm noter noteupdater upvote upvoter downvote downvoter flagger appealer search source status parent child is has date age md5 pixiv pixiv_id embedded duration filesize upvotes downvotes tagcount gentags arttags chartags copytags metatags note comment artcomm commentary locked disapproved ai exif random limit order sort set inpool hassource hasdescription ischild isparent description delreason holds vote vote3 subscribed general artist character copyright'.split(' '));

  const wildcard = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  // 返回 true / false；信息不足返回 null（由调用方决定，一律放行）。
  BM.matchToken = (tok, p) => {
    if (tok[0] === '-') {
      const r = BM.matchToken(tok.slice(1), p);
      return r === null ? null : !r;
    }
    if (tok[0] === '~') tok = tok.slice(1);
    const m = tok.match(/^([a-z_]+):(.+)$/);
    if (m) {
      const num = { score: p.score, favcount: p.fav, width: p.w, height: p.h, id: p.id, mpixels: p.w && (p.w * p.h) / 1e6, ratio: p.ratio }[m[1]];
      if (m[1] === 'rating') return p.rating ? m[2].split(',').some((x) => (p.levels3 ? BM.ratingLetter(x).replace('s', 'g') : BM.ratingLetter(x)) === p.rating) : null;
      if (['score', 'favcount', 'width', 'height', 'id', 'mpixels', 'ratio'].includes(m[1])) {
        const r = BM.parseRange(m[2], m[1] === 'ratio' || m[1] === 'mpixels');
        if (!r || num == null || !Number.isFinite(+num)) return null;
        // 裸数字在标签语法里是"等于"
        return /^-?[\d.]+$/.test(m[2]) && !m[2].includes('..') ? +num === +m[2] : BM.inRange(r, +num);
      }
      if (m[1] === 'filetype' || m[1] === 'type' || m[1] === 'ext') return p.ext ? m[2].split(',').includes(p.ext) : null;
      if (m[1] === 'user' || m[1] === 'uploader') return p.uploader && !/^#/.test(p.uploader) ? String(p.uploader).toLowerCase() === m[2].toLowerCase() : null;
      if (m[1] === 'site') return p.site.includes(m[2]);
      if (SERVER_ONLY.has(m[1])) return null;
    }
    const miss = p.names && p.partial ? null : false; // 观看历史只存了名字：没有这个标签，不等于图里真没有
    if (tok.includes('*')) {
      const re = wildcard(tok);
      return p.tags.some((t) => re.test(t)) || miss;
    }
    return p.tagSet.has(tok) || miss;
  };
  // 一行黑名单 / 一组条件：全部命中才算命中；~ 开头的命中任意一个即可。
  BM.matchAll = (tokens, p) => {
    const any = tokens.filter((t) => t[0] === '~'), all = tokens.filter((t) => t[0] !== '~');
    return all.every((t) => BM.matchToken(t, p) === true) && (!any.length || any.some((t) => BM.matchToken(t, p) === true));
  };
  BM.parseBlacklist = (text) =>
    String(text || '').split('\n').map((l) => l.replace(/#.*/, '').trim().toLowerCase()).filter(Boolean).map((l) => BM.tokenize(l));

  // 返回 (post) => '' 或者被滤掉的原因。未知信息一律放行，不误杀。
  BM.makeFilter = (state, { localTags = [], blacklist = [], when = (p) => p.created } = {}) => { // when：「时间」按什么算
    const score = BM.parseRange(state.score), fav = BM.parseRange(state.fav);
    const cutoff = BM.ageCutoff(state);
    const excl = state.excl.flatMap((k) => BM.EXCL[k]?.tags || []);
    const orTags = localTags.filter((t) => t[0] === '~'), andTags = localTags.filter((t) => t[0] !== '~');
    return (p) => {
      if (blacklist.some((rule) => BM.matchAll(rule, p))) return 'black';
      if (state.ratings.length && p.rating && !state.ratings.includes(p.rating) && !(p.levels3 && p.rating === 'g' && state.ratings.includes('s'))) return 'cond';
      if (score && p.score != null && !BM.inRange(score, p.score)) return 'cond';
      if (fav && p.fav != null && !BM.inRange(fav, p.fav)) return 'cond';
      if (cutoff && when(p) && when(p) < cutoff) return 'cond';
      if (state.media.length && p.kind && !state.media.includes(p.kind)) return 'cond';
      if (state.orient && p.ratio) {
        const o = Math.abs(p.ratio - 1) <= 0.02 ? 'square' : p.ratio > 1 ? 'land' : 'port';
        if (o !== state.orient) return 'cond';
      }
      if (state.hires && p.w && p.w * p.h < 4e6) return 'cond';
      if (state.minW && p.w && p.w < state.minW) return 'cond';
      if (state.minH && p.h && p.h < state.minH) return 'cond';
      if (excl.length && excl.some((t) => p.tagSet.has(t))) return 'cond';
      if (andTags.some((t) => BM.matchToken(t, p) === false)) return 'cond';
      if (orTags.length && orTags.every((t) => BM.matchToken(t, p) === false)) return 'cond';
      return '';
    };
  };
})();

// ===== engines.js =====
// 各家 booru 引擎的适配层：语法翻译、列表抓取、单图补全、补全词、页面上的挂载点。
// 语法以 2026-12 实测为准，几处反直觉的地方写在对应注释里。
(() => {
  const BM = NS.BM;
  const enc = encodeURIComponent;
  const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}=${enc(v)}`).join('&');
  // 站内收藏的请求：带上登录状态和页面里的令牌。keepalive：刚点完就翻页，也能送到。
  const needLogin = () => Object.assign(new Error('未登录'), { login: true });
  const favSend = async (url, { headers, ...opt } = {}) => {
    const token = document.querySelector('meta[name="csrf-token"]')?.content, host = new URL(url).host;
    let r;
    try { r = await fetch(url, { credentials: 'include', keepalive: true, signal: AbortSignal.timeout(30000), headers: { ...headers, ...(token && { 'X-CSRF-Token': token }) }, ...opt }); } catch (e) { throw new Error(e.name === 'TimeoutError' ? `${host} 响应超时` : `无法连接 ${host}`); }
    if (r.status === 429) throw Object.assign(new Error('请求过于频繁，请稍后再试'), { busy: true });
    if (r.headers.get('cf-mitigated')) throw new Error('请刷新页面并完成人机验证');
    if (r.status === 401 || r.status === 403) throw needLogin();
    return r;
  };

  // ---------- 图片归一化 ----------
  const STILL = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'bmp'], GIF = ['gif', 'apng', 'zip'], VIDEO = ['mp4', 'webm', 'm4v', 'mov'];
  BM.shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  BM.extOf = (url) => (String(url || '').split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || '').toLowerCase();
  const kindOf = (ext, tags) =>
    STILL.includes(ext) ? 'still' : GIF.includes(ext) ? 'gif' : VIDEO.includes(ext) ? 'video' : ext ? 'other'
      : tags.has('video') ? 'video' : tags.has('animated') || tags.has('animated_gif') ? 'gif' : 'still';
  BM.TYPES = ['artist', 'copyright', 'character', 'species', 'general', 'meta'];
  BM.TYPE_NAMES = { artist: '画师', copyright: '作品', character: '角色', species: '物种', general: '标签', meta: '元信息' };

  // 标签分类缓存：页面侧栏、接口返回、详情页都往里填。
  const types = (BM.tagTypes = new Map());
  const learn = (byType) => { for (const t in byType) for (const n of byType[t]) types.set(n, t); };
  BM.typeOf = (tag, post) => {
    if (post?.byType) for (const t of BM.TYPES) if (post.byType[t]?.includes(tag)) return t;
    return types.get(tag) || 'general';
  };
  const groupByCache = (tags) => {
    const by = {};
    let known = 0;
    for (const t of tags) { const k = types.get(t); if (k) known++; (by[k || 'general'] ||= []).push(t); }
    return known ? by : null;
  };

  BM.makePost = (p) => {
    p.tags = Array.isArray(p.tags) ? p.tags : BM.tokenize(p.tags);
    p.tagSet = new Set(p.tags);
    if (!(p.w > 0 && p.h > 0)) p.w = p.h = 0;
    p.ratio = p.w ? p.w / p.h : p.ratio || 0;
    p.ext = (p.ext || BM.extOf(p.file)).toLowerCase();
    p.kind = kindOf(p.ext, p.tagSet);
    p.thumbs = (p.thumbs || []).filter((t) => t && t.url);
    p.key = `${p.site}:${p.id}`;
    p.score = p.score == null || p.score === '' ? null : +p.score;
    return p;
  };
  // 存进收藏的精简版
  // 来源一栏什么都有人填：网址、几条网址连着写、"Comic Market 99"。取第一个网址，没有就返回空。
  // pixiv 的图片直链打开是 403，换成作品页。Safebooru.org 的接口会把 & 写成 &amp;，要还原。
  BM.sourceUrl = (s) => {
    let u;
    try { u = new URL(String(s || '').replace(/&amp;/g, '&').match(/https?:\/\/[^\s"'<>]+/i)[0]); } catch { return ''; }
    const id = /(^|\.)pximg\.net$|^(i|img)\d*\.pixiv\.net$/.test(u.hostname) && u.pathname.match(/\/(\d+)(?:[-_][^/]*)?\.\w+$/)?.[1];
    return id ? `https://www.pixiv.net/artworks/${id}` : u.href;
  };
  BM.hostName = (url) => new URL(url).hostname.replace(/^www\./, '');
  BM.packPost = (p) => ({
    site: p.site, id: p.id, md5: p.md5, tags: p.tags, byType: p.byType, rating: p.rating, levels3: p.levels3, score: p.score, fav: p.fav, w: p.w, h: p.h,
    ratio: p.ratio, ext: p.ext, size: p.size, created: p.created, source: p.source, uploader: p.uploader, parent: p.parent, hasChildren: p.hasChildren,
    thumbs: p.thumbs, sample: p.sample, file: p.file, duration: p.duration, url: p.url, up: p.up, // up 是收藏所在的分组
  });

  const pageOffset = (u, native) => { const per = +u.searchParams.get('limit') || native; return { per, offset: ((+u.searchParams.get('page') || 1) - 1) * per }; };

  // ---------- 语法翻译骨架 ----------
  // 方言 d 提供各部分写法；返回服务器标签和只能本地判断的标签。
  const localDate = (ms) => BM.fmtDate(ms);
  function compile(state, d, { limit = Infinity, counts = null } = {}) {
    const meta = [];
    if (state.ratings.length) meta.push(...d.rating(state.ratings));
    const order = state.order && d.orders[state.order];
    const range = (k, v) => { const r = BM.parseRange(v); if (r && d.range[k]) meta.push(...d.range[k](r)); };
    range('score', state.score);
    range('fav', state.fav);
    if (state.ageN && d.age) meta.push(d.age(state.ageN, state.ageU));
    if (state.media.length && state.media.length < 3) meta.push(...d.media(state.media));
    if (state.orient && d.ratio) meta.push({ land: 'ratio:>1', port: 'ratio:<1', square: 'ratio:1' }[state.orient]);
    if (state.hires) meta.push(...d.hires);
    if (state.minW) meta.push(...d.range.width({ min: state.minW }));
    if (state.minH) meta.push(...d.range.height({ min: state.minH }));
    if (d.excl) for (const k of state.excl) meta.push(...(d.excl[k] || []).map((t) => '-' + t));

    const isFree = (t) => d.free && d.free.has(t.replace(/^[-~]/, '').match(/^([a-z_]+):/)?.[1]);
    const user = state.tags, charged = user.filter((t) => !isFree(t));
    const room = limit - (order ? 1 : 0);
    let server = user, local = [], over = false;
    if (charged.length > room) {
      if (BM.isComplex(user)) over = true;
      else {
        // 标签数超限：把最能缩小范围的留给服务器，其余在本地筛。
        // 服务器专属的元标签（user: pool: fav: 等）本地判断不了，必须优先。
        const rank = (t) => {
          if (/^[-~]/.test(t)) return 1e12; // 排除项、或条件放本地
          if (/^[a-z_]+:/.test(t) && BM.matchToken(t, BM.PROBE) === null) return -1;
          const c = counts?.[t];
          if (c != null) return c; // 0 张多半是别名写法，只有服务器认得，所以排在最前
          const ty = types.get(t);
          return ty === 'artist' ? 1e3 : ty === 'character' ? 1e4 : ty === 'copyright' ? 5e4 : /\(.+\)/.test(t) ? 2e4 : 1e6;
        };
        const sorted = [...charged].sort((a, b) => rank(a) - rank(b));
        const keep = new Set(sorted.slice(0, Math.max(room, 0)));
        local = charged.filter((t) => !keep.has(t));
        server = user.filter((t) => isFree(t) || keep.has(t));
        over = local.some((t) => rank(t) === -1);
      }
    }
    const seen = new Set();
    const list = [...server, ...(order ? [order] : []), ...meta].filter((t) => !seen.has(t) && seen.add(t));
    return { tags: list.join(' '), local, over, order: state.order && order ? state.order : '' };
  }
  BM.PROBE = { tags: [], tagSet: new Set(), site: '', id: 1, score: 1, fav: 1, w: 1, h: 1, ratio: 1, ext: 'jpg', rating: 'g', uploader: '' };

  // 反向：把地址栏里的标签串读回面板状态，读不懂的原样留在 tags。
  function parse(str, d) {
    const s = BM.emptyState(), toks = BM.tokenize(str), neg = [];
    const put = (k, r) => {
      const old = BM.parseRange(s[k]);
      s[k] = BM.fmtRange(old ? { ...old, ...r } : r);
    };
    for (const t of toks) {
      const m = t.match(/^(-?)([a-z]+):(.+)$/i);
      if (!m) { s.tags.push(t); continue; }
      const [, no, k, v] = m, key = k.toLowerCase(), exact = !/^[<>]|\.\./.test(v);
      if (key === 'rating') {
        const ls = v.split(',').flatMap((x) => d.readRating(x.toLowerCase()));
        if (ls.length) { no ? neg.push(...ls) : s.ratings.push(...ls); continue; }
      } else if (!no && (key === 'order' || key === 'sort')) {
        const hit = Object.keys(d.orders).find((o) => d.orders[o] === t || d.orders[o] === `${t}:desc` || d.alias?.[t] === o);
        if (hit) { s.order = hit; continue; }
      } else if (!no && key === 'random' && d.orders.random?.startsWith('random:')) { s.order = 'random'; continue; }
      else if (!no && (key === 'score' || key === 'favcount') && !exact && BM.parseRange(v)) { put(key === 'score' ? 'score' : 'fav', BM.parseRange(v)); continue; }
      else if (!no && key === 'age') {
        const a = v.match(/^<=?(\d+)(d|w|mo|m|y)[a-z]*$/i);
        if (a) { s.ageN = +a[1]; s.ageU = a[2].toLowerCase()[0]; continue; }
      } else if (!no && key === 'date') {
        const a = v.match(/^(?:>=|>)?(\d{4}-\d\d-\d\d)(\.\.)?$/);
        if (a && /^>|\.\.$/.test(v)) { s.ageN = Math.max(1, Math.floor((Date.now() - new Date(a[1] + 'T00:00')) / 864e5)); s.ageU = 'd'; continue; }
      } else if (!no && key === 'ratio' && ['>1', '<1', '1', '1:1', '1/1'].includes(v)) { s.orient = v === '>1' ? 'land' : v === '<1' ? 'port' : 'square'; continue; }
      else if (!no && key === 'mpixels' && v === '>=4') { s.hires = true; continue; }
      else if (!no && (key === 'width' || key === 'height') && /^(>=\d+|\d+\.\.)$/.test(v)) { s[key === 'width' ? 'minW' : 'minH'] = +v.match(/\d+/)[0]; continue; }
      else if (!no && key === 'filetype' && d.mediaExts) {
        const have = v.toLowerCase().split(',').sort().join();
        const combos = [['still'], ['gif'], ['video'], ['still', 'gif'], ['still', 'video'], ['gif', 'video']];
        const hit = combos.find((c) => c.flatMap((x) => d.mediaExts[x]).sort().join() === have);
        if (hit) { s.media = hit; continue; }
      } else if (key === 'limit') continue;
      s.tags.push(t);
    }
    const ALL = ['g', 's', 'q', 'e'];
    if (neg.length) s.ratings = (s.ratings.length ? s.ratings : ALL).filter((x) => !neg.includes(x));
    s.ratings = ALL.filter((x) => s.ratings.includes(x));
    if (s.ratings.length === 4) s.ratings = [];
    return s;
  }

  // 分级：四级站 g/s/q/e，三级站的"安全"对应 g+s。
  const R4 = [['g', 'G', '全年龄'], ['s', 'S', '轻微'], ['q', 'Q', '存疑'], ['e', 'E', '限制级']].map(([k, label, tip]) => ({ keys: [k], label, tip }));
  const R3 = [{ keys: ['g', 's'], label: 'S', tip: '安全' }, { keys: ['q'], label: 'Q', tip: '存疑' }, { keys: ['e'], label: 'E', tip: '限制级' }];
  const read4 = (x) => { const l = BM.ratingLetter(x); return l ? [l] : []; };
  const read3 = (x) => { const l = BM.ratingLetter(x); return l === 'g' || l === 's' ? ['g', 's'] : l ? [l] : []; };
  // 只支持单选或排除的站：选一个用正向，选多个用"排除剩下的"。
  const rate3 = (n) => (rs) => {
    const on = { s: rs.includes('g') || rs.includes('s'), q: rs.includes('q'), e: rs.includes('e') };
    const yes = Object.keys(on).filter((k) => on[k]), no = Object.keys(on).filter((k) => !on[k]);
    return yes.length === 1 ? [`rating:${n[yes[0]]}`] : no.map((k) => `-rating:${n[k]}`);
  };
  const cmp = (key) => (r) => [r.min != null && r.max != null ? `${key}:${r.min}..${r.max}` : r.min != null ? `${key}:>=${r.min}` : `${key}:<=${r.max}`];
  const cmpDots = (key) => (r) => [`${key}:${r.min ?? ''}..${r.max ?? ''}`];
  const cmpPair = (key) => (r) => [r.min != null && `${key}:>=${r.min}`, r.max != null && `${key}:<=${r.max}`].filter(Boolean);
  const ageUnit = { d: 'd', w: 'w', m: 'mo', y: 'y' };

  // ---------- Danbooru ----------
  const danExts = { still: ['jpg', 'png', 'webp', 'avif'], gif: ['gif', 'zip'], video: ['mp4', 'webm'] };
  const DAN_CAT = { 0: 'general', 1: 'artist', 3: 'copyright', 4: 'character', 5: 'meta' };
  const danbooru = {
    id: 'danbooru', name: 'Danbooru', ratings: R4,
    d: {
      rating: (rs) => [`rating:${rs.join(',')}`], readRating: read4,
      orders: { score: 'order:score', fav: 'order:favcount', rank: 'order:rank', comment: 'order:comment_bumped', updated: 'order:change', random: 'random:40', mpixels: 'order:mpixels', filesize: 'order:filesize' },
      alias: { 'order:random': 'random', 'order:comment': 'comment' },
      range: { score: cmp('score'), fav: cmp('favcount'), width: cmp('width'), height: cmp('height') },
      age: (n, u) => `age:<${n}${ageUnit[u]}`,
      media: (ms) => [`filetype:${ms.flatMap((m) => danExts[m]).join(',')}`], mediaExts: danExts,
      ratio: true, hires: ['mpixels:>=4'],
      // 官方帮助页列出的"不占标签名额"的元标签。order: 是占名额的。
      free: new Set('rating status is age date id limit score downvotes upvotes favcount width height ratio mpixels filesize filetype duration md5 pixiv_id pixiv parent child embedded tagcount'.split(' ')),
    },
    tagLimit(site) {
      const b = globalThis.document?.body?.dataset;
      if (!b || !('currentUserLevel' in b) || globalThis.location.host !== site.host) return 2;
      return b.currentUserIsPlatinum === 'true' ? 100 : b.currentUserIsGold === 'true' ? 6 : 2;
    },
    // 拆分前查一次各标签的图数，好把最少见的交给服务器。
    async counts(site, tags, get) {
      const names = tags.map((t) => t.replace(/^[-~]/, '')).filter((t) => !/^[a-z]+:/.test(t) && !t.includes('*'));
      if (!names.length) return {};
      const r = await get(`${site.base}/tags.json?${qs({ 'search[name_comma]': names.join(','), limit: 100, only: 'name,post_count,category' })}`);
      const out = {};
      for (const n of names) out[n] = 0;
      for (const t of r || []) { out[t.name] = t.post_count; types.set(t.name, DAN_CAT[t.category] || 'general'); }
      return out;
    },
    perPage: () => Math.min(BM.settings.limit || 40, 100),
    // 翻到第 2 页以后把每页张数写进网址，刷新或分享时位置不变。
    listUrl(site, tags, page) { return `${site.base}/posts?${qs({ tags, page: page > 1 ? page : '', limit: page > 1 ? this.perPage(site) : '' })}`; },
    readList: (u) => (/^\/(posts\/?)?$/.test(u.pathname) ? { tags: u.searchParams.get('tags') || '', ...pageOffset(u, +globalThis.document?.body?.dataset.currentUserPerPage || 20) } : null),
    readPost: (u) => u.pathname.match(/^\/posts\/(\d+)/)?.[1],
    async fetchPage(site, { tags, page, limit, random }, get) {
      // random:N 每次请求都重新抽，所以永远取第 1 页。
      const r = await get(`${site.base}/posts.json?${qs({ tags, limit, page: random ? 1 : page })}`);
      return { posts: (r || []).filter((p) => p.id).map((p) => this.norm(site, p)), more: random ? r.length > 0 : (r || []).length >= limit };
    },
    norm(site, p) {
      const v = p.media_asset?.variants || [], sample = v.find((x) => x.type === 'sample');
      const byType = Object.fromEntries(['artist', 'copyright', 'character', 'general', 'meta'].map((t) => [t, BM.tokenize(p['tag_string_' + t])]));
      learn({ ...byType, general: [] });
      const small = v.filter((x) => /^\d+x\d+$/.test(x.type)).map((x) => ({ url: x.url, w: x.width }));
      const ugoira = p.file_ext === 'zip';
      return BM.makePost({
        site: site.host, id: p.id, md5: p.md5, tags: p.tag_string, byType, rating: p.rating, score: p.score, fav: p.fav_count, w: p.image_width, h: p.image_height,
        ext: p.file_ext, size: p.file_size, created: Date.parse(p.created_at), source: p.source, uploader: p.uploader_id && `#${p.uploader_id}`, parent: p.parent_id, hasChildren: p.has_children,
        thumbs: small.length ? small : p.preview_file_url ? [{ url: p.preview_file_url, w: 180 }] : [],
        sample: ugoira ? p.large_file_url : sample?.url || p.large_file_url, file: p.file_url, duration: p.media_asset?.duration, notes: !!p.last_noted_at,
        url: `${site.base}/posts/${p.id}`,
      });
    },
    // 列表页上现成的图：接口还没回来时先拿来排版，quick 表示信息不全。没写尺寸的不要，排出来会跳。
    onPage(site) {
      const out = [], r3 = this.ratings === R3;
      for (const a of document.querySelectorAll('article[data-id][data-tags]')) {
        const d = a.dataset, img = a.querySelector('img'), w = +img?.getAttribute('width') || 0, h = +img?.getAttribute('height') || 0;
        if (!w || !h) continue;
        const set = (a.querySelector('source[srcset]')?.getAttribute('srcset') || '').split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean), tags = BM.tokenize(d.tags);
        const thumbs = set.length > 1 ? [{ url: set[0], w }, { url: set[1], w: w * 2 }] : [{ url: img.src, w }];
        out.push(BM.makePost({
          site: site.host, id: +d.id, md5: thumbs[0].url.match(/([0-9a-f]{32})/)?.[1] || '', tags, byType: groupByCache(tags), rating: r3 && d.rating === 's' ? 'g' : d.rating, levels3: r3,
          score: d.score, fav: null, ratio: w / h, thumbs, url: `${site.base}/posts/${d.id}`, quick: true,
        }));
      }
      return out;
    },
    getPost: async (site, id, get) => danbooru.norm(site, await get(`${site.base}/posts/${id}.json`)),
    async suggest(site, q, get) {
      const r = await get(`${site.base}/autocomplete.json?${qs({ 'search[query]': q, 'search[type]': 'tag_query', limit: 12 })}`);
      return (r || []).filter((x) => x.value).map((x) => ({ name: x.value, count: x.post_count, type: DAN_CAT[x.category] || 'general', via: x.antecedent }));
    },
    notes: async (site, id, get) =>
      ((await get(`${site.base}/notes.json?${qs({ 'search[post_id]': id, limit: 200 })}`)) || []).filter((n) => n.is_active).map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height, text: n.body })),
    // 加入（on）或移出站内收藏。本来就在、本来就不在，都算办成。
    favGap: 1100, // 两次之间至少隔多少毫秒：Danbooru、e621 每分钟最多 60 次
    async favorite(site, id, on) {
      const r = await favSend(on ? `${site.base}/favorites.json?post_id=${id}` : `${site.base}/favorites/${id}.json`, { method: on ? 'POST' : 'DELETE' });
      if (r.ok || (!on && r.status === 404)) return;
      const why = await r.text();
      if (on && /already favorited/i.test(why)) return;
      throw new Error(/only keep up to/i.test(why) ? '数量已达上限' : `${site.short} 返回 ${r.status}`);
    },
    dom: {
      detect: (doc) => doc.body?.dataset.currentUserId !== undefined && !!doc.querySelector('#search-box'),
      native: ['#posts'], gridBefore: '#posts', head: { row: '#post-sections', keep: '#show-excerpt-link', drop: '.popup-menu, .mobile-only', body: '#excerpt' }, panelBefore: '#search-box', hide: ['#search-box'], tagList: ['#tag-list', '#tag-box'],
      css: '@media(min-width:660px){#sidebar{width:280px!important;max-width:280px!important;flex:none!important}}',
    },
  };

  // ---------- e621（Danbooru 分支，2026 年接口已换成 files/stats 结构） ----------
  const E6_CAT = { 0: 'general', 1: 'artist', 2: 'meta', 3: 'copyright', 4: 'character', 5: 'species', 6: 'meta', 7: 'meta', 8: 'meta' };
  const e621 = {
    ...danbooru, id: 'e621', name: 'e621', ratings: R3, tagLimit: () => 40, counts: null,
    d: {
      rating: rate3({ s: 's', q: 'q', e: 'e' }), readRating: read3,
      orders: { score: 'order:score', fav: 'order:favcount', rank: 'order:hot', comment: 'order:comment_bumped', updated: 'order:updated', random: 'order:random', mpixels: 'order:mpixels', filesize: 'order:filesize' },
      alias: { 'order:rank': 'rank' },
      range: { score: cmp('score'), fav: cmp('favcount'), width: cmp('width'), height: cmp('height') },
      age: (n, u) => `date:>=${localDate(Date.now() - BM.ageMs(n, u))}`,
      // ~type: 会和用户自己的 ~ 标签混成一组，所以用排除法
      media: (ms) => { const no = []; if (!ms.includes('still')) no.push('jpg', 'png', 'webp'); if (!ms.includes('gif')) no.push('gif'); if (!ms.includes('video')) no.push('webm', 'mp4'); return no.map((t) => `-type:${t}`); },
      ratio: true, hires: ['mpixels:>=4'],
      excl: { ai: ['ai_generated', 'ai_assisted'], comic: ['comic'], mono: ['monochrome'], wm: ['watermark'], '3d': ['3d_(artwork)'] },
    },
    async fetchPage(site, { tags, page, limit, random }, get) {
      const r = await get(`${site.base}/posts.json?${qs({ tags, limit, page: random ? 1 : page })}`);
      const list = Array.isArray(r) ? r : r?.posts || [];
      return { posts: list.map((p) => this.norm(site, p)), more: list.length >= limit };
    },
    norm(site, p) {
      const f = p.files, grouped = p.tags && !Array.isArray(p.tags);
      const byType = grouped ? Object.fromEntries(Object.entries(p.tags).map(([k, v]) => [BM.TYPES.includes(k) ? k : k === 'contributor' ? 'artist' : 'meta', v])) : null;
      if (byType) learn({ ...byType, general: [] });
      const tags = grouped ? Object.values(p.tags).flat() : p.tags || [];
      // f 是新结构，后半截兼容旧结构
      const o = f
        ? { md5: f.meta.md5, ext: f.meta.ext, size: f.meta.size, duration: f.meta.duration, w: f.original.width, h: f.original.height, file: f.original.url, thumb: f.preview && { url: f.preview.webp || f.preview.jpg, w: f.preview.width }, sample: f.sample && { url: f.sample.webp || f.sample.jpg, w: f.sample.width } }
        : { md5: p.file.md5, ext: p.file.ext, size: p.file.size, duration: p.duration, w: p.file.width, h: p.file.height, file: p.file.url, thumb: { url: p.preview?.url, w: p.preview?.width }, sample: { url: p.sample?.url, w: p.sample?.width } };
      return BM.makePost({
        site: site.host, id: p.id, md5: o.md5, tags, byType: byType || groupByCache(tags), rating: p.rating === 's' ? 'g' : p.rating, levels3: true,
        score: p.stats?.score.total ?? p.score?.total, fav: p.stats?.fav_count ?? p.fav_count, w: o.w, h: o.h, ext: o.ext, size: o.size, duration: o.duration, created: Date.parse(p.created_at),
        source: p.sources?.[0] || '', uploader: p.uploader_name || (p.uploader_id && `#${p.uploader_id}`), parent: p.relationships?.parent_id, hasChildren: p.relationships?.children?.length > 0,
        thumbs: [o.thumb, o.sample].filter((t) => t?.url), sample: ['webm', 'mp4'].includes(o.ext) ? '' : o.sample?.url, file: o.file, notes: !!p.has?.notes,
        url: `${site.base}/posts/${p.id}`,
      });
    },
    getPost: async (site, id, get) => { const r = await get(`${site.base}/posts/${id}.json`); return e621.norm(site, r.post || r); },
    // 列表接口只给一串平铺标签，需要画师名时再查一次分类。
    async resolve(site, post, get) {
      if (post.byType?.artist || post.typed) return;
      const by = {};
      for (let i = 0; i < post.tags.length; i += 100) {
        const r = await get(`${site.base}/tags.json?${qs({ 'search[name]': post.tags.slice(i, i + 100).join(','), limit: 320 })}`);
        for (const t of (Array.isArray(r) ? r : r?.tags || [])) types.set(t.name, E6_CAT[t.category] || 'general');
      }
      for (const t of post.tags) (by[types.get(t) || 'general'] ||= []).push(t);
      post.byType = by; post.typed = true;
    },
    async suggest(site, q, get) {
      if (q.length < 3) return [];
      const r = await get(`${site.base}/tags/autocomplete.json?${qs({ 'search[name_matches]': q, expiry: 7 })}`);
      return (Array.isArray(r) ? r : []).map((x) => ({ name: x.name, count: x.post_count, type: E6_CAT[x.category] || 'general', via: x.antecedent_name }));
    },
    dom: {
      detect: (doc) => /e621|e926/i.test(doc.querySelector('meta[property="og:site_name"]')?.content || doc.title) && !!doc.querySelector('#posts, .posts-container, .post-index'),
      native: ['#posts', '.posts-container', 'nav.pagination'], gridBefore: '#posts, .posts-container', panelBefore: '#search-box, .search-controls, #sidebar > *, aside.sidebar > *', hide: ['#search-box'], tagList: ['#tag-list', '#tag-box', '.tag-list'],
      // 搜索区只有自己那么高，面板在里面没处可跟：让它占满左栏。下面那格是对原站列表用的，图墙用不上，收起来。单栏的全屏模式不动。
      css: '@media(min-width:821px){body:not([data-st-fullscreen=true]) .post-index:has(>.search>[data-stick]){&>.search{grid-area:1/1/-1/2!important;position:relative!important;top:0!important}&>.sidebar,.search-controls{display:none!important}}}',
    },
  };

  // ---------- Moebooru（yande.re / konachan） ----------
  const moebooru = {
    id: 'moebooru', name: 'Moebooru', ratings: R3, tagLimit: () => Infinity,
    d: {
      // 实测：同时写两个 -rating 只有一个生效，所以两选一时只排除剩下的那一个。
      rating: rate3({ s: 's', q: 'q', e: 'e' }), readRating: read3,
      orders: { score: 'order:score', random: 'order:random', mpixels: 'order:mpixels' },
      range: { score: cmpDots('score'), width: cmpDots('width'), height: cmpDots('height') },
      age: (n, u) => `date:>=${localDate(Date.now() - BM.ageMs(n, u))}`,
      media: () => [], ratio: false,
      hires: [], // 没有像素数语法，本地判断
    },
    perPage: () => Math.min(BM.settings.limit || 40, 100),
    listUrl(site, tags, page) { return `${site.base}/post?${qs({ tags, page: page > 1 ? page : '', limit: page > 1 ? this.perPage(site) : '' })}`; },
    readList: (u) => (/^\/post(\/index)?\/?$/.test(u.pathname) ? { tags: u.searchParams.get('tags') || '', ...pageOffset(u, /konachan/.test(u.host) ? 21 : 40) } : null),
    readPost: (u) => u.pathname.match(/^\/post\/show\/(\d+)/)?.[1],
    // 站点自带的随机是先抽一小撮再套条件，条件一窄（比如"最近一周"）就永远是 0 张。
    // 所以先问总数，自己随机翻页；一次从两个不同位置各取半页，免得全是同一批投稿。
    async drawRandom(site, { tags, page, limit }, get) {
      const base = BM.tokenize(tags).filter((t) => t !== 'order:random').join(' '), key = `${site.host}|${base}|${limit}`;
      const size = Math.max(1, Math.ceil(limit / 2));
      let deck = page > 1 ? this.decks.get(key) : undefined;
      if (deck === undefined) {
        const xml = await get(`${site.base}/post.xml?${qs({ tags: base, limit: 1 })}`, 'text');
        const total = +(/<posts[^>]*\bcount="(\d+)"/.exec(xml)?.[1] ?? NaN);
        // 拿不到总数，或者够宽：站点自带的随机就好用
        deck = !(total <= 100000) ? null : BM.shuffle(BM.times(Math.ceil(total / size), (i) => i + 1));
        if (this.decks.size > 20) this.decks.clear();
        this.decks.set(key, deck);
      }
      if (!deck) return null;
      const got = await Promise.all(deck.slice(0, 2).map((n) => this.fetchPage(site, { tags: base, page: n, limit: size }, get)));
      deck.splice(0, 2);
      return { posts: BM.shuffle(got.flatMap((r) => r.posts)), more: deck.length > 0, done: !deck.length };
    },
    decks: new Map(),
    learnTags(o) { for (const [n, t] of Object.entries(o)) types.set(n, BM.TYPES.includes(t) ? t : t === 'circle' ? 'artist' : 'meta'); },
    // 列表页的脚本里就写着每张图的完整信息。
    onPage(site) {
      const by = new Map();
      for (const s of document.scripts) for (const m of s.textContent.matchAll(/Post\.(register|register_tags)\((\{.*\})\)/g)) {
        try { const o = JSON.parse(m[2]); if (m[1] === 'register') by.set(o.id, o); else this.learnTags(o); } catch {}
      }
      return [...document.querySelectorAll('#post-list-posts > li[id^=p]')].map((li) => by.get(+li.id.slice(1))).filter(Boolean).map((p) => Object.assign(this.norm(site, p), { quick: true }));
    },
    async fetchPage(site, { tags, page, limit, random }, get) {
      if (random) { const r = await this.drawRandom(site, { tags, page, limit }, get); if (r) return r; }
      const r = await get(`${site.base}/post.json?${qs({ tags, limit, page: random ? 1 : page, api_version: 2, include_tags: 1 })}`);
      const list = Array.isArray(r) ? r : r?.posts || [];
      this.learnTags((!Array.isArray(r) && r?.tags) || {});
      return { posts: list.map((p) => this.norm(site, p)), more: random ? list.length > 0 : list.length >= limit };
    },
    norm(site, p) {
      const tags = BM.tokenize(p.tags);
      return BM.makePost({
        site: site.host, id: p.id, md5: p.md5, tags, byType: groupByCache(tags), rating: p.rating === 's' ? 'g' : p.rating, levels3: true, score: p.score, fav: null, w: p.width, h: p.height,
        ext: p.file_ext || BM.extOf(p.file_url), size: p.file_size, created: p.created_at * 1000, source: p.source, uploader: p.author, parent: p.parent_id, hasChildren: p.has_children,
        thumbs: [{ url: p.preview_url, w: p.actual_preview_width || p.preview_width }, { url: p.sample_url, w: p.sample_width }], sample: p.jpeg_url && p.sample_url === p.file_url ? p.jpeg_url : p.sample_url,
        file: p.file_url, notes: p.last_noted_at > 0, url: `${site.base}/post/show/${p.id}`,
      });
    },
    async getPost(site, id, get) {
      const r = await this.fetchPage(site, { tags: `id:${id}`, page: 1, limit: 1 }, get);
      if (!r.posts[0]) throw new Error(`未找到 #${id}`);
      return r.posts[0];
    },
    async suggest(site, q, get) {
      const r = await get(`${site.base}/tag.json?${qs({ name: `${q}*`, order: 'count', limit: 12 })}`);
      const T = { 0: 'general', 1: 'artist', 3: 'copyright', 4: 'character', 5: 'artist', 6: 'meta' };
      return (r || []).map((x) => ({ name: x.name, count: x.count, type: T[x.type] || 'general' }));
    },
    notes: async (site, id, get) =>
      ((await get(`${site.base}/note.json?post_id=${id}`)) || []).filter((n) => n.is_active).map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height, text: n.body })),
    // 这类站的收藏就是打 3 分，取消就是把打的分撤掉。
    favGap: 300,
    async favorite(site, id, on) {
      const r = await favSend(`${site.base}/post/vote.json`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `id=${id}&score=${on ? 3 : 0}` });
      if (!r.ok) throw new Error(`${site.short} 返回 ${r.status}`);
    },
    dom: {
      detect: (doc) => !!doc.querySelector('#post-list-posts, #post-list #tag-sidebar') && [...doc.scripts].some((s) => /Post\.register/.test(s.textContent)),
      native: ['#post-list-posts', '#paginator'], gridBefore: '#post-list-posts, #post-list .content > p:last-of-type', emptyBefore: '#post-list .content > *', side: '#post-list .sidebar', panelBefore: '#post-list .sidebar > *', hide: ['#post-list .sidebar > div:has(form #tags)'], tagList: ['#tag-sidebar'],
      css: '@media(min-width:760px){#post-list{display:flex!important;flex-wrap:wrap!important}#post-list>*{flex:0 0 100%}#post-list>.sidebar{flex:0 0 270px!important;width:270px!important;float:none!important;margin-right:20px!important}#post-list>.content{flex:1 1 0!important;min-width:0!important;width:auto!important;float:none!important;margin-left:0!important}}', // 侧栏和图墙一样高，面板才能一直跟着
    },
  };

  // ---------- Gelbooru 系 ----------
  const unescapeHtml = (s) => s.replace(/&(amp|lt|gt|quot|#0?39|#x27);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[e] || "'");
  const attr = (html, n) => { const m = html.match(new RegExp(`\\s${n}=(?:"([^"]*)"|'([^']*)')`, 'i')); return m ? unescapeHtml(m[1] ?? m[2]) : ''; };
  // 用正则而不是 DOMParser：单元测试里没有 DOM，更新关注时也要用到它。
  BM.parseGelbooruList = (html, site) => {
    const out = [];
    for (const m of html.matchAll(/<a\b[^>]*\bid=["']p(\d+)["'][^>]*>([\s\S]*?)<\/a>/g)) {
      const img = m[2].match(/<img\b[\s\S]*?>/)?.[0];
      if (!img) continue;
      const title = attr(img, 'title') || attr(img, 'alt');
      const meta = {};
      const tags = BM.tokenize(title.replace(/\b(score|rating):(\S+)/g, (_, k, v) => { meta[k] = v; return ''; }));
      const thumb = attr(img, 'src') || attr(img, 'data-src');
      out.push({ id: +m[1], thumb, tags, score: meta.score, rating: BM.ratingLetter(meta.rating), md5: thumb.match(/([0-9a-f]{32})/)?.[1] || '' });
    }
    return out;
  };
  BM.parseTagTypes = (html) => {
    const by = {};
    for (const m of html.matchAll(/<li[^>]*class="[^"]*tag-type-([a-z]+)[^"]*"[^>]*>([\s\S]*?)<\/li>/g)) {
      const t = { metadata: 'meta', meta: 'meta', tag: 'general' }[m[1]] || (BM.TYPES.includes(m[1]) ? m[1] : 'general');
      const hrefs = [...m[2].matchAll(/href="([^"]*[?&;]tags=([^"&]+)[^"]*)"/g)];
      if (hrefs.length) {
        let name = hrefs[0][2];
        try { name = decodeURIComponent(name.replace(/\+/g, ' ')); } catch {}
        (by[t] ||= []).push(unescapeHtml(name).trim());
      }
    }
    return by;
  };
  const abs = (site, u) => { try { return u ? new URL(unescapeHtml(u), site.base + '/').href.replace(/([^:])\/\/+/g, '$1/') : ''; } catch { return ''; } };
  // 详情页：补原图地址、尺寸、标签分类、画师。
  function readGelbooruPost(site, html) {
    const pick = (re) => html.match(re)?.[1];
    const orig = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>\s*(?:<[^>]+>\s*)*Original image/gi)][0]?.[1];
    const size = html.match(/Size:\s*(\d+)\s*x\s*(\d+)/i);
    const video = pick(/<source\b[^>]*src="([^"]+\.(?:mp4|webm)[^"]*)"/i);
    const imgTag = html.match(/<img\b[^>]*\bid="image"[^>]*>/i)?.[0] || '';
    const byType = BM.parseTagTypes(html);
    learn(byType);
    const src = html.match(/Source:\s*<a[^>]*href="([^"]+)"/i)?.[1];
    return {
      byType, file: abs(site, orig || video || pick(/<meta\b[^>]*property="og:image"[^>]*content="([^"]+)"/i)), sample: abs(site, attr(imgTag, 'src')),
      w: size ? +size[1] : 0, h: size ? +size[2] : 0, source: src ? unescapeHtml(src) : '', created: Date.parse((pick(/Posted:\s*([\d-]+ [\d:]+)/i) || '').replace(' ', 'T') + 'Z') || 0,
      rating: BM.ratingLetter(pick(/Rating:\s*([A-Za-z]+)/i)), score: pick(/Score:\s*<span[^>]*>(-?\d+)/i), tags: Object.values(byType).flat(),
    };
  }
  const gelExcl = { ai: ['ai-generated', 'ai-assisted'], comic: ['comic'], mono: ['monochrome'], wm: ['watermark'], male: ['male_focus'], '3d': ['3d'] };
  const gelD = {
    readRating: read4, orders: { score: 'sort:score:desc', updated: 'sort:updated:desc', random: 'sort:random', mpixels: 'sort:width:desc' },
    range: { score: cmpPair('score'), width: cmpPair('width'), height: cmpPair('height') },
    age: null, ratio: false, hires: ['width:>=1200'],
    media: (ms) => { const has = (x) => ms.includes(x); return has('still') ? [!has('gif') && !has('video') ? '-animated' : '', !has('video') ? '-video' : ''].filter(Boolean) : has('gif') && has('video') ? ['animated'] : has('video') ? ['video'] : ['animated', '-video']; },
    excl: gelExcl,
  };
  const rate4 = (n) => (rs) => (rs.length === 1 ? [`rating:${n[rs[0]]}`] : ['g', 's', 'q', 'e'].filter((k) => !rs.includes(k)).map((k) => `-rating:${n[k]}`));
  const gelbooru = {
    id: 'gelbooru', name: 'Gelbooru 0.2.5', ratings: R4, tagLimit: () => Infinity,
    // 实测：{rating:general ~ rating:sensitive} 搜不出东西，多选要写成排除其余分级。
    d: { ...gelD, rating: rate4({ g: 'general', s: 'sensitive', q: 'questionable', e: 'explicit' }), hires: ['highres'] },
    perPage(site) { return this.useApi(site) ? Math.min(BM.settings.limit || 40, 100) : 42; },
    listUrl(site, tags, page) { return `${site.base}/index.php?${qs({ page: 'post', s: 'list', tags: tags || 'all', pid: page > 1 ? (page - 1) * this.perPage(site) : '' })}`; },
    readList: (u) => {
      const q = u.searchParams;
      if (!/^\/(index\.php)?$/.test(u.pathname) || q.get('page') !== 'post' || q.get('s') !== 'list') return null;
      const t = q.get('tags') || '';
      return { tags: t === 'all' ? '' : t, offset: +q.get('pid') || 0, per: 42 };
    },
    readPost: (u) => (u.searchParams.get('page') === 'post' && u.searchParams.get('s') === 'view' ? u.searchParams.get('id') : null),
    api: (site, o) => {
      const c = BM.settings.creds[site.host];
      return `${site.api || site.base}/index.php?${qs({ page: 'dapi', s: 'post', q: 'index', json: 1, ...o, ...(c?.key ? { api_key: c.key, user_id: c.user } : {}) })}`;
    },
    // 没有密钥就读网页（每页 42 张）；有密钥走接口，能拿到尺寸和日期。
    useApi: (site) => !!BM.settings.creds[site.host]?.key,
    async fetchPage(site, { tags, page, limit }, get) {
      if (this.useApi(site)) {
        const r = await get(this.api(site, { tags, limit, pid: page - 1 }));
        const list = Array.isArray(r) ? r : r?.post || [];
        return { posts: list.map((p) => this.norm(site, p)), more: list.length >= limit };
      }
      const html = await get(this.listUrl(site, tags, page), 'text');
      learn(BM.parseTagTypes(html));
      const list = BM.parseGelbooruList(html, site);
      return { posts: list.map((p) => this.normHtml(site, p)), more: list.length > 0 && new RegExp(`pid=${page * 42}\\b`).test(html) };
    },
    lv3: false,
    rate(r) { const l = BM.ratingLetter(r); return this.lv3 && l === 's' ? 'g' : l; },
    normHtml(site, p) {
      const url = `${site.base}/index.php?page=post&s=view&id=${p.id}`, thumb = abs(site, p.thumb);
      return BM.makePost({
        site: site.host, id: p.id, md5: p.md5, tags: p.tags, byType: groupByCache(p.tags), rating: this.rate(p.rating), levels3: this.lv3, score: p.score, fav: null,
        thumbs: [{ url: thumb, w: 250 }], guess: thumb.replace('/thumbnails/', '/samples/').replace('thumbnail_', 'sample_'), url, partial: true,
      });
    },
    norm(site, p) {
      const file = abs(site, p.file_url), prev = abs(site, p.preview_url), samp = p.sample && +p.sample !== 0 ? abs(site, p.sample_url) : '';
      const video = VIDEO.includes(BM.extOf(file));
      return BM.makePost({
        site: site.host, id: +p.id, md5: p.md5 || p.hash, tags: unescapeHtml(p.tags || ''), byType: groupByCache(BM.tokenize(unescapeHtml(p.tags || ''))), rating: this.rate(p.rating), levels3: this.lv3, score: p.score, fav: null,
        w: +p.width, h: +p.height, created: p.created ? p.created * 1000 : Date.parse(p.created_at) || 0, source: p.source, uploader: p.owner, parent: +p.parent_id || null, hasChildren: String(p.has_children) === 'true',
        thumbs: [{ url: prev, w: +p.preview_width || 250 }, samp && !video && { url: samp, w: +p.sample_width || 850 }], sample: video ? '' : samp, file, notes: String(p.has_notes) === 'true',
        url: `${site.base}/index.php?page=post&s=view&id=${p.id}`,
      });
    },
    async resolve(site, post, get) {
      if (post.typed) return;
      const r = readGelbooruPost(site, await get(post.url, 'text'));
      if (r.byType && Object.keys(r.byType).length) post.byType = r.byType;
      if (!post.file && r.file) {
        Object.assign(post, { file: r.file, sample: VIDEO.includes(BM.extOf(r.file)) ? '' : r.sample || r.file, ext: BM.extOf(r.file) });
        post.kind = kindOf(post.ext, post.tagSet);
      }
      if (!post.w && r.w) Object.assign(post, { w: r.w, h: r.h, ratio: r.w / r.h });
      post.source ||= r.source;
      post.created ||= r.created;
      post.typed = true; post.partial = false;
    },
    async getPost(site, id, get) {
      const url = `${site.base}/index.php?page=post&s=view&id=${id}`;
      const r = readGelbooruPost(site, await get(url, 'text'));
      const md5 = r.file.match(/([0-9a-f]{32})/)?.[1] || '';
      const p = BM.makePost({ ...r, site: site.host, id: +id, md5, rating: this.rate(r.rating), levels3: this.lv3, fav: null, thumbs: [{ url: r.sample || r.file, w: 850 }], url });
      p.typed = true;
      return p;
    },
    async suggest(site, q, get) {
      const r = await get(`${site.base}/index.php?${qs({ page: 'autocomplete2', term: q, type: 'tag_query', limit: 12 })}`);
      return (r || []).map((x) => ({ name: x.value, count: +x.post_count, type: BM.TYPES.includes(x.category) ? x.category : x.category === 'metadata' ? 'meta' : 'general' }));
    },
    favGap: 300,
    async favorite(site, id, on) {
      const r = await favSend(on ? `${site.base}/public/addfav.php?id=${id}` : `${site.base}/index.php?page=favorites&s=delete&id=${id}`);
      if (!r.ok) throw new Error(`${site.short} 返回 ${r.status}`);
      if (!on) return; // 办完转到收藏页，没有回执
      const t = (await r.text()).trim(); // 1 本来就在，2 没登录，3 加上了
      if (t === '2') throw needLogin();
      if (!/^\d+$/.test(t)) throw new Error(`${site.short} 未返回结果`);
    },
    dom: {
      detect: (doc) => !!doc.querySelector('.thumbnail-container, section.aside') && !!doc.querySelector('#tags-search'),
      native: ['.thumbnail-container', '.pagination', '#paginator'], gridBefore: '.thumbnail-container', side: 'section.aside', panelBefore: 'section.aside > *', hide: [], tagList: ['#tag-list', 'section.aside .tag-list'],
      css: '@media(min-width:850px){#container{grid-template-columns:300px minmax(0,1fr)!important}#container>main{min-width:0}section.aside{width:auto!important;padding-right:14px}}',
    },
  };
  // 0.2 老版本：safebooru.org、rule34.xxx、tbib、xbooru、hypnohub
  const gelbooru02 = {
    ...gelbooru, id: 'gelbooru02', name: 'Gelbooru 0.2',
    d: { ...gelD, rating: rate3({ s: 'safe', q: 'questionable', e: 'explicit' }), readRating: read3, age: null },
    useApi: (site) => !site.apiKey || !!BM.settings.creds[site.host]?.key,
    async suggest(site, q, get) {
      const r = await get(`${site.ac || `${site.base}/autocomplete.php`}?q=${enc(q)}`);
      return (r || []).map((x) => ({ name: x.value, count: +(String(x.label).match(/\((\d+)\)$/)?.[1] || 0), type: BM.TYPES.includes(x.type) ? x.type : types.get(x.value) || 'general' }));
    },
    lv3: true,
    ratings: R3,
    dom: {
      detect: (doc) => !!doc.querySelector('#post-list, .image-list, #tag-sidebar') && !!doc.querySelector('span.thumb, .thumb'),
      native: ['.image-list', '#paginator', '.pagination'], gridBefore: '.image-list', emptyBefore: '#post-list .content > div', side: '#post-list .sidebar', panelBefore: '#post-list .sidebar > *, .sidebar > *', hide: ['.tag-search'], tagList: ['#tag-sidebar'],
      css: '@media(min-width:760px){#post-list{display:flex!important;gap:0!important}#post-list>.sidebar{flex:0 0 270px!important;width:270px!important;max-width:270px!important}#post-list>.content{flex:1 1 0!important;min-width:0!important;width:auto!important;max-width:none!important;margin:0 0 0 18px!important;float:none!important}}',
    },
  };
  // safebooru.org 用四级分级名
  const safeorg = { ...gelbooru02, id: 'safebooru', ratings: R4, lv3: false, d: { ...gelbooru02.d, rating: rate4({ g: 'general', s: 'sensitive', q: 'questionable', e: 'explicit' }), readRating: read4 } };

  BM.engines = { danbooru, e621, moebooru, gelbooru, gelbooru02, safebooru: safeorg };
  for (const e of Object.values(BM.engines)) {
    e.compile = (state, opt) => compile(state, e.d, opt);
    e.parse = (str) => parse(str, e.d);
    // 面板据此决定哪些按钮可用。true = 站点或本地能做到。
    e.supports = (site) => {
      const api = !e.useApi || e.useApi(site);
      return { orders: e.d.orders, fav: !!e.d.range.fav, age: !!e.d.age || api, dims: true };
    };
  }

  // ---------- 站点表 ----------
  const S = (host, engine, short, extra) => ({ host, engine, short, base: `https://${host}`, ...extra });
  BM.SITES = [
    S('danbooru.donmai.us', 'danbooru', 'Danbooru'),
    S('safebooru.donmai.us', 'danbooru', 'Safebooru (Danbooru)', { sfw: true }),
    S('aibooru.online', 'danbooru', 'AIBooru'),
    S('gelbooru.com', 'gelbooru', 'Gelbooru', { keyOpt: true }),
    S('safebooru.org', 'safebooru', 'Safebooru', { sfw: true }),
    S('yande.re', 'moebooru', 'yande.re'),
    S('konachan.com', 'moebooru', 'Konachan'),
    S('konachan.net', 'moebooru', 'Konachan.net', { sfw: true }),
    S('rule34.xxx', 'gelbooru02', 'Rule34', { apiKey: true, keyOpt: true, api: 'https://api.rule34.xxx', ac: 'https://api.rule34.xxx/autocomplete.php' }),
    S('tbib.org', 'gelbooru02', 'TBIB'),
    S('xbooru.com', 'gelbooru02', 'Xbooru'),
    S('hypnohub.net', 'gelbooru02', 'Hypnohub'),
    S('e621.net', 'e621', 'e621'),
    S('e926.net', 'e621', 'e926', { sfw: true }),
  ];
  BM.customSites = [];
  BM.allSites = () => [...BM.SITES, ...BM.customSites.map((c) => S(c.host, c.engine, c.host, { custom: true }))];
  BM.siteOf = (host) => BM.allSites().find((s) => s.host === host || s.host === String(host).replace(/^www\./, ''));
  BM.engineOf = (site) => BM.engines[site.engine];
  BM.detectEngine = (doc) => {
    for (const id of ['moebooru', 'gelbooru', 'e621', 'danbooru', 'gelbooru02']) if (BM.engines[id].dom.detect(doc)) return id;
    return null;
  };

  // ---------- 地址 ----------
  // 面板里有网址标签表达不了的条件时，存进 #bm=；q 用来确认标签没被站点自己的搜索改过。
  BM.buildListUrl = (site, state, plan, page = 1) => {
    const e = BM.engineOf(site);
    const back = e.parse(plan.tags);
    const url = e.listUrl(site, plan.tags, page);
    return BM.sameState(back, state) ? url : `${url}#bm=${enc(JSON.stringify({ q: plan.tags, s: BM.compact(state) }))}`;
  };
  BM.readListUrl = (site, href) => {
    const e = BM.engineOf(site), u = new URL(href), l = e.readList(u);
    if (!l) return null;
    let state = null;
    const m = u.hash.match(/^#bm=(.+)$/);
    if (m) try { const o = JSON.parse(decodeURIComponent(m[1])); if (o.q === l.tags) state = BM.expand(o.s); } catch {}
    return { state: state || e.parse(l.tags), page: Math.floor(l.offset / e.perPage(site)) + 1, native: { page: Math.floor(l.offset / l.per) + 1, per: l.per }, tags: l.tags, fromHash: !!state };
  };
})();

// ===== dict.js =====
// 内置中文词典 + 联网补词 + 站点界面翻译。
(() => {
  const BM = NS.BM;
  const RAW = `
1girl 单女|2girls 双女|3girls 三女|4girls 四女|5girls 五女|6+girls 多女|multiple_girls 多个女孩|1boy 单男|2boys 双男|3boys 三男|multiple_boys 多个男孩|1other 性别不明|solo 单人|solo_focus 焦点单人|couple 情侣|group 群像|everyone 全员|no_humans 无人物|male_focus 男性主角|crowd 人群|siblings 兄弟姐妹|sisters 姐妹|twins 双胞胎|family 家庭|yuri 百合|yaoi 耽美
long_hair 长发|short_hair 短发|medium_hair 中长发|very_long_hair 超长发|absurdly_long_hair 极长发|bob_cut 波波头|hime_cut 姬发式|ponytail 马尾|high_ponytail 高马尾|low_ponytail 低马尾|side_ponytail 侧马尾|twintails 双马尾|low_twintails 低双马尾|short_twintails 短双马尾|braid 辫子|single_braid 单辫|twin_braids 双辫|side_braid 侧辫|french_braid 法式辫|hair_bun 丸子头|double_bun 双丸子头|single_hair_bun 单丸子头|ahoge 呆毛|bangs 刘海|blunt_bangs 齐刘海|swept_bangs 斜刘海|parted_bangs 分开的刘海|hair_between_eyes 眼间发|hair_over_one_eye 遮单眼发|sidelocks 鬓发|wavy_hair 波浪发|curly_hair 卷发|straight_hair 直发|messy_hair 乱发|drill_hair 钻头卷|twin_drills 双钻头|multicolored_hair 多色发|two-tone_hair 双色发|gradient_hair 渐变发色|streaked_hair 挑染|colored_inner_hair 内侧染色|floating_hair 飘发|wet_hair 湿发|hair_intakes 进气口发型|hair_flaps 发耳|hair_down 散发|half_updo 半扎发|hair_rings 发环
black_hair 黑发|brown_hair 棕发|blonde_hair 金发|blue_hair 蓝发|light_blue_hair 浅蓝发|dark_blue_hair 深蓝发|pink_hair 粉发|purple_hair 紫发|green_hair 绿发|red_hair 红发|orange_hair 橙发|white_hair 白发|grey_hair 灰发|silver_hair 银发|aqua_hair 水色发|light_brown_hair 浅棕发|platinum_blonde_hair 铂金发
blue_eyes 蓝眼|red_eyes 红眼|green_eyes 绿眼|brown_eyes 棕眼|purple_eyes 紫眼|yellow_eyes 黄眼|orange_eyes 橙眼|pink_eyes 粉眼|aqua_eyes 水色眼|black_eyes 黑眼|grey_eyes 灰眼|white_eyes 白眼|heterochromia 异色瞳|multicolored_eyes 多色瞳|closed_eyes 闭眼|one_eye_closed 单眼闭|half-closed_eyes 半闭眼|wide-eyed 瞪大眼|symbol-shaped_pupils 图形瞳孔|heart-shaped_pupils 心形瞳孔|star-shaped_pupils 星形瞳孔|slit_pupils 竖瞳|glowing_eyes 发光眼|empty_eyes 空洞眼神|eyelashes 睫毛|tsurime 吊眼角|tareme 垂眼角|sanpaku 三白眼|eyeshadow 眼影|makeup 妆容|lipstick 口红|nail_polish 指甲油|mole 痣|mole_under_eye 泪痣|mole_under_mouth 嘴下痣|freckles 雀斑|scar 伤疤|facial_mark 脸部印记|tattoo 纹身|eyepatch 眼罩|glasses 眼镜|sunglasses 墨镜|round_eyewear 圆框眼镜|goggles 护目镜|monocle 单片眼镜
smile 微笑|open_mouth 张嘴|closed_mouth 闭嘴|grin 咧嘴笑|laughing 大笑|smirk 坏笑|smug 得意|blush 脸红|light_blush 微脸红|embarrassed 害羞|shy 腼腆|angry 生气|annoyed 不耐烦|pout 撅嘴|frown 皱眉|sad 悲伤|crying 哭泣|tears 眼泪|surprised 惊讶|scared 害怕|expressionless 面无表情|serious 严肃|sleepy 困倦|bored 无聊|nervous 紧张|confused 困惑|happy 开心|tongue 舌头|tongue_out 吐舌|teeth 牙齿|fang 小虎牙|fangs 尖牙|sharp_teeth 尖齿|parted_lips 微张嘴|:d :D 笑|:o :o 嘴|;d 眨眼笑|^_^ 眯眼笑|>_< >_< 脸|sweat 汗|sweatdrop 汗滴|chibi 迷你人|chibi_inset 小人插图|yandere 病娇|tsundere 傲娇|kuudere 冷娇
animal_ears 兽耳|cat_ears 猫耳|cat_girl 猫娘|cat_tail 猫尾|fox_ears 狐耳|fox_girl 狐娘|fox_tail 狐尾|dog_ears 狗耳|dog_girl 犬娘|dog_tail 狗尾|wolf_ears 狼耳|wolf_girl 狼娘|rabbit_ears 兔耳|rabbit_girl 兔娘|rabbit_tail 兔尾|horse_ears 马耳|horse_girl 马娘|horse_tail 马尾巴|cow_ears 牛耳|cow_horns 牛角|mouse_ears 鼠耳|tail 尾巴|multiple_tails 多尾|wings 翅膀|angel_wings 天使翼|demon_wings 恶魔翼|feathered_wings 羽翼|horns 角|demon_horns 恶魔角|dragon_horns 龙角|dragon_girl 龙娘|demon_girl 恶魔娘|angel 天使|demon 恶魔|elf 精灵|pointy_ears 尖耳|vampire 吸血鬼|mermaid 人鱼|halo 光环|robot 机器人|android 仿生人|mecha 机甲|mecha_musume 机娘|monster_girl 魔物娘|ghost 幽灵|oni 鬼|kemonomimi_mode 兽耳化|personification 拟人化|genderswap 性转
hat 帽子|witch_hat 女巫帽|baseball_cap 棒球帽|beret 贝雷帽|straw_hat 草帽|beanie 针织帽|sun_hat 遮阳帽|top_hat 礼帽|santa_hat 圣诞帽|peaked_cap 大檐帽|nurse_cap 护士帽|maid_headdress 女仆头饰|hairband 发箍|headband 头带|hair_ribbon 发带|hair_bow 发蝴蝶结|hair_ornament 发饰|hairclip 发夹|hair_flower 发花|hair_bobbles 发绳珠|scrunchie 大肠发圈|crown 王冠|tiara 头冠|veil 头纱|hood 兜帽|hood_up 戴兜帽|hoodie 连帽衫|headphones 头戴耳机|headset 耳麦|earrings 耳环|single_earring 单耳环|piercing 穿环|ear_piercing 耳洞|necklace 项链|pendant 吊坠|choker 颈圈饰带|collar 项圈|jewelry 首饰|ring 戒指|bracelet 手镯|wristwatch 手表|bell 铃铛|neck_bell 颈铃|mask 面具|mouth_mask 口罩|scarf 围巾|cape 披风|cloak 斗篷|gloves 手套|black_gloves 黑手套|white_gloves 白手套|fingerless_gloves 露指手套|elbow_gloves 长手套|bag 包|backpack 背包|handbag 手提包|shoulder_bag 单肩包|school_bag 书包|umbrella 雨伞|oil-paper_umbrella 油纸伞|parasol 阳伞|folding_fan 折扇|hand_fan 手扇
dress 连衣裙|white_dress 白裙|black_dress 黑裙|red_dress 红裙|blue_dress 蓝裙|sundress 夏日连衣裙|wedding_dress 婚纱|evening_gown 晚礼服|strapless 抹胸|off_shoulder 露肩|bare_shoulders 裸肩|sleeveless 无袖|short_sleeves 短袖|long_sleeves 长袖|wide_sleeves 宽袖|puffy_sleeves 泡泡袖|detached_sleeves 分离袖|sleeves_past_wrists 萌袖|sleeves_rolled_up 卷袖|shirt 衬衫|white_shirt 白衬衫|black_shirt 黑衬衫|t-shirt T恤|collared_shirt 有领衬衫|blouse 女式衬衫|crop_top 短上衣|tank_top 背心|camisole 吊带衫|sweater 毛衣|turtleneck 高领|cardigan 开衫|vest 马甲|jacket 夹克|black_jacket 黑夹克|open_jacket 敞开夹克|coat 大衣|trench_coat 风衣|lab_coat 白大褂|blazer 西装外套|suit 西装|tuxedo 燕尾服|necktie 领带|bowtie 领结|bow 蝴蝶结|ribbon 丝带|neck_ribbon 颈带|skirt 裙子|pleated_skirt 百褶裙|miniskirt 迷你裙|long_skirt 长裙|black_skirt 黑半裙|shorts 短裤|short_shorts 超短裤|pants 长裤|jeans 牛仔裤|denim 牛仔布|denim_shorts 牛仔短裤|overalls 背带裤|belt 腰带|apron 围裙|frills 荷边|lace 蕾丝|plaid 格纹|striped 条纹|polka_dot 波点|floral_print 花纹|see-through 透视|midriff 露腰|navel 肚脐|collarbone 锁骨|bodysuit 紧身衣|leotard 连体衣|swimsuit 泳装|bikini 比基尼|one-piece_swimsuit 连体泳装|school_swimsuit 学校泳装|school_uniform 校服|serafuku 水手服|sailor_collar 水手领|gym_uniform 体操服|military_uniform 军装|uniform 制服|maid 女仆|nurse 护士|police 警察|miko 巫女|nun 修女|witch 女巫|idol 偶像|knight 骑士|ninja 忍者|samurai 武士|pirate 海盗|princess 公主|waitress 女服务员|office_lady OL|chef 厨师|pajamas 睡衣|kimono 和服|yukata 浴衣|hakama 袴|haori 羽织|obi 腰封|japanese_clothes 和装|chinese_clothes 中式服装|china_dress 旗袍|hanfu 汉服|korean_clothes 韩服|traditional_clothes 传统服饰|armor 盔甲|breastplate 胸甲|gauntlets 臂铠|lolita_fashion 洛丽塔装|gothic_lolita 哥特洛丽塔装|gothic 哥特|punk 朋克|casual 便服|contemporary 现代装束|alternate_costume 换装|alternate_hairstyle 换发型|cosplay 角色扮演|costume_switch 互换服装
thighhighs 过膝袜|black_thighhighs 黑过膝袜|white_thighhighs 白过膝袜|kneehighs 及膝袜|socks 袜子|white_socks 白袜|pantyhose 连裤袜|black_pantyhose 黑丝|zettai_ryouiki 绝对领域|garter_straps 吊袜带|legwear_garter 腿环|barefoot 赤脚|shoes 鞋|sneakers 运动鞋|loafers 乐福鞋|boots 靴子|knee_boots 及膝靴|thigh_boots 过膝靴|high_heels 高跟鞋|sandals 凉鞋|slippers 拖鞋|mary_janes 玛丽珍鞋|geta 木屐|roller_skates 轮滑鞋|ice_skates 冰鞋
standing 站立|sitting 坐|lying 躺|on_back 仰躺|on_side 侧躺|on_stomach 趴|kneeling 跪|squatting 蹲|seiza 正坐|wariza 鸭子坐|crossed_legs 翘腿|crossed_arms 抱臂|arms_up 举双手|arm_up 举单手|arms_behind_back 背手|arms_behind_head 手枕脑后|hand_on_own_hip 叉腰|hands_up 抬手|hand_up 抬单手|outstretched_arms 张开双臂|outstretched_arm 伸手|reaching 伸手够|reaching_towards_viewer 向观者伸手|waving 挥手|pointing 指|pointing_at_viewer 指向观者|v 剪刀手|double_v 双剪刀手|peace_sign 比耶|thumbs_up 竖大拇指|heart_hands 比心|own_hands_together 双手合拢|praying 祈祷|salute 敬礼|holding 手持|holding_hands 牵手|hug 拥抱|kiss 亲吻|walking 走路|running 跑步|jumping 跳跃|flying 飞行|floating 漂浮|falling 坠落|dancing 跳舞|singing 唱歌|sleeping 睡觉|reading 阅读|writing 书写|eating 吃东西|drinking 喝东西|cooking 做饭|playing_instrument 演奏|smoking 抽烟|fighting 战斗|fighting_stance 战斗姿态|leaning_forward 前倾|leaning_back 后仰|leaning_to_the_side 侧倾|head_tilt 歪头|looking_at_viewer 看着观者|looking_back 回头|looking_away 看向别处|looking_up 仰视|looking_down 俯视|looking_to_the_side 看向侧面|looking_at_another 看向对方|facing_viewer 面向观者|facing_away 背对|dynamic_pose 动感姿势|contrapposto 对立式平衡|selfie 自拍|stretching 伸展|bathing 洗澡|swimming 游泳|riding 骑乘交通工具|princess_carry 公主抱
full_body 全身|upper_body 上半身|cowboy_shot 七分身|portrait 肖像|close-up 特写|profile 侧脸|from_above 俯拍|from_below 仰拍|from_behind 背后视角|from_side 侧面视角|dutch_angle 倾斜镜头|pov 第一人称|fisheye 鱼眼|wide_shot 远景|very_wide_shot 大远景|perspective 透视|foreshortening 透视缩短|depth_of_field 景深|blurry 模糊|blurry_background 背景虚化|blurry_foreground 前景虚化|bokeh 光斑|motion_blur 动态模糊|chromatic_aberration 色差|lens_flare 镜头光晕|backlighting 逆光|silhouette 剪影|reflection 倒影|shadow 影子|multiple_views 多视角|reference_sheet 设定图|character_name 角色名|cover 封面|cover_page 封面页|magazine_cover 杂志封面|border 边框|white_border 白边框|letterboxed 黑边|split_screen 分屏|collage 拼贴
simple_background 简单背景|white_background 白背景|grey_background 灰背景|black_background 黑背景|blue_background 蓝背景|pink_background 粉背景|yellow_background 黄背景|red_background 红背景|gradient_background 渐变背景|transparent_background 透明背景|two-tone_background 双色背景|abstract_background 抽象背景|patterned_background 图案背景|scenery 风景|landscape 横幅风景|cityscape 城市风光|city 城市|street 街道|building 建筑|house 房屋|skyscraper 摩天楼|ruins 废墟|castle 城堡|church 教堂|shrine 神社|torii 鸟居|temple 寺庙|bridge 桥|stairs 楼梯|road 道路|railroad_tracks 铁轨|train 火车|train_station 车站|train_interior 车厢内|car 汽车|motorcycle 摩托车|bicycle 自行车|ship 船|boat 小船|aircraft 飞行器|airplane 飞机|spacecraft 飞船|indoors 室内|outdoors 室外|bedroom 卧室|classroom 教室|kitchen 厨房|bathroom 浴室|library 图书馆|cafe 咖啡馆|school 学校|office 办公室|stage 舞台|rooftop 屋顶|balcony 阳台|garden 花园|park 公园|forest 森林|nature 自然|mountain 山|hill 丘陵|field 原野|flower_field 花田|grass 草地|tree 树|bamboo 竹子|cherry_blossoms 樱花|autumn_leaves 红叶|leaf 叶子|plant 植物|potted_plant 盆栽|beach 沙滩|ocean 海|sea 海洋|lake 湖|river 河|waterfall 瀑布|water 水|underwater 水下|waves 海浪|pool 泳池|onsen 温泉|desert 沙漠|cave 洞穴|island 岛|horizon 地平线|sky 天空|blue_sky 蓝天|cloudy_sky 多云天空|cloud 云|night 夜晚|night_sky 夜空|starry_sky 星空|star_(sky) 星星|moon 月亮|full_moon 满月|crescent_moon 弯月|sun 太阳|sunset 日落|sunrise 日出|sunlight 阳光|day 白天|evening 傍晚|twilight 暮色|dusk 黄昏|rain 雨|snow 雪|snowing 下雪|wind 风|fog 雾|lightning 闪电|rainbow 彩虹|aurora 极光|milky_way 银河|planet 行星|space 太空|fireworks 烟花|spring_(season) 春|summer 夏|autumn 秋|winter 冬|window 窗户|door 门|bed 床|pillow 枕头|chair 椅子|couch 沙发|table 桌子|desk 书桌|curtains 窗帘|lamp 灯|lantern 灯笼|candle 蜡烛|bookshelf 书架|mirror 镜子
flower 花|rose 玫瑰|red_rose 红玫瑰|sunflower 向日葵|lily_(flower) 百合花|hydrangea 绣球花|lotus 莲花|spider_lily 彼岸花|tulip 郁金香|petals 花瓣|falling_petals 飘落花瓣|bouquet 花束|butterfly 蝴蝶|bird 鸟|cat 猫|black_cat 黑猫|dog 狗|rabbit 兔子|fox 狐狸|wolf 狼|bear 熊|horse 马|fish 鱼|goldfish 金鱼|whale 鲸|shark 鲨鱼|dolphin 海豚|jellyfish 水母|snake 蛇|dragon 龙|eastern_dragon 东方龙|owl 猫头鹰|penguin 企鹅|panda 熊猫|sheep 羊|mouse_(animal) 老鼠|insect 昆虫|animal 动物|stuffed_animal 毛绒玩具|teddy_bear 泰迪熊|feathers 羽毛
sword 剑|katana 日本刀|greatsword 大剑|dual_wielding 双持|shield 盾|spear 长枪|polearm 长柄武器|scythe 镰刀|axe 斧|bow_(weapon) 弓|arrow_(projectile) 箭|gun 枪|rifle 步枪|assault_rifle 突击步枪|sniper_rifle 狙击枪|handgun 手枪|shotgun 霰弹枪|weapon 武器|knife 刀|dagger 匕首|staff 法杖|wand 魔杖|magic 魔法|magic_circle 魔法阵|fire 火|ice 冰|electricity 电|glowing 发光|energy 能量|blood 血|chain 锁链|book 书|open_book 打开的书|phone 手机|smartphone 智能手机|camera 相机|computer 电脑|laptop 笔记本电脑|controller 手柄|game_controller 游戏手柄|microphone 麦克风|guitar 吉他|electric_guitar 电吉他|bass_guitar 贝斯|piano 钢琴|violin 小提琴|drum 鼓|flute 笛子|instrument 乐器|musical_note 音符|music 音乐|cup 杯子|mug 马克杯|teacup 茶杯|tea 茶|coffee 咖啡|bottle 瓶子|food 食物|cake 蛋糕|ice_cream 冰淇淋|chocolate 巧克力|candy 糖果|lollipop 棒棒糖|cookie 饼干|bread 面包|onigiri 饭团|sushi 寿司|noodles 面条|ramen 拉面|dango 团子|taiyaki 鲷鱼烧|fruit 水果|strawberry 草莓|apple 苹果|orange_(fruit) 橙子|watermelon 西瓜|cherry 樱桃|peach 桃子|heart 爱心|star_(symbol) 星形|balloon 气球|gift 礼物|box 盒子|bubble 泡泡|snowflakes 雪花|confetti 彩纸屑|speech_bubble 对话框|spoken_heart 爱心对话框|flag 旗帜|clock 时钟|key 钥匙|money 钱|playing_card 扑克牌|mask_on_head 头上戴面具
christmas 圣诞节|halloween 万圣节|new_year 新年|chinese_new_year 春节|valentine 情人节|birthday 生日|festival 祭典|summer_festival 夏日祭|wedding 婚礼|year_of_the_rabbit 兔年|year_of_the_dragon 龙年|year_of_the_snake 蛇年|year_of_the_horse 马年|fantasy 奇幻|science_fiction 科幻|cyberpunk 赛博朋克|steampunk 蒸汽朋克|horror_(theme) 恐怖|surreal 超现实|post-apocalypse 末世|surreal 超现实
highres 高分辨率|absurdres 超高分辨率|incredibly_absurdres 极高分辨率|lowres 低分辨率|commentary 有作者说明|commentary_request 求翻译说明|english_commentary 英文说明|chinese_commentary 中文说明|translated 已翻译|translation_request 求翻译|partially_translated 部分翻译|english_text 英文文字|chinese_text 中文文字|japanese_text 日文文字|text_focus 文字为主|artist_name 画师名|signature 签名|watermark 水印|web_address 网址|twitter_username 推特账号|logo 标志|dated 有日期|official_art 官方图|game_cg 游戏CG|key_visual 主视觉图|promotional_art 宣传图|concept_art 概念图|scan 扫描图|wallpaper 壁纸|artist_request 求画师|character_request 求角色|copyright_request 求作品|source_request 求来源|bad_id 失效来源|bad_pixiv_id Pixiv 已删|md5_mismatch 与来源不同|revision 修订版|third-party_edit 他人修改|photoshop_(medium) PS 绘制|traditional_media 传统媒介|watercolor_(medium) 水彩|sketch 草稿|lineart 线稿|monochrome 单色|greyscale 灰度|spot_color 局部上色|limited_palette 有限配色|pixel_art 像素画|3d 3D|animated 动图|animated_gif GIF|video 视频|sound 有声|ugoira 动态图集|looping_animation 循环动画|comic 漫画|4koma 四格漫画|2koma 两格漫画|silent_comic 无字漫画|parody 恶搞|meme 梗图|crossover 联动|fine_art_parody 名画恶搞|style_parody 画风模仿|retro_artstyle 复古画风|realistic 写实|photorealistic 照片级写实|flat_color 平涂|ai-generated AI 生成|ai-assisted AI 辅助|ai_generated AI 生成|ai_assisted AI 辅助|tagme 待补标签|original 原创|variant_set 差分组|image_sample 压缩图
breasts 胸部|small_breasts 小胸|medium_breasts 中等胸部|large_breasts 大胸|huge_breasts 巨胸|cleavage 乳沟|thighs 大腿|ass 臀部|legs 腿|long_legs 长腿|feet 脚|armpits 腋下|back 背部|stomach 腹部|abs 腹肌|muscular 肌肉|tall 高个|curvy 丰满曲线|slim_legs 细腿|dark_skin 深色皮肤|dark-skinned_female 深肤色女性|dark-skinned_male 深肤色男性|pale_skin 白皙皮肤|colored_skin 异色皮肤|tan 晒黑|tanlines 晒痕|mature_female 成熟女性|underwear 内衣|lingerie 女式内衣|bra 胸罩|panties 内裤|nude 裸体|wet 湿身|zoom_layer 放大图层
vocaloid VOCALOID|hatsune_miku 初音未来|kagamine_rin 镜音铃|kagamine_len 镜音连|megurine_luka 巡音流歌|luo_tianyi 洛天依|touhou 东方Project|hakurei_reimu 博丽灵梦|kirisame_marisa 雾雨魔理沙|izayoi_sakuya 十六夜咲夜|remilia_scarlet 蕾米莉亚|flandre_scarlet 芙兰朵露|fate_(series) Fate系列|fate/grand_order FGO|fate/stay_night Fate/stay night|artoria_pendragon_(fate) 阿尔托莉雅|genshin_impact 原神|honkai:_star_rail 崩坏：星穹铁道|honkai_impact_3rd 崩坏3|honkai_(series) 崩坏系列|zenless_zone_zero 绝区零|wuthering_waves 鸣潮|arknights 明日方舟|arknights:_endfield 明日方舟：终末地|azur_lane 碧蓝航线|blue_archive 碧蓝档案|girls'_frontline 少女前线|girls'_frontline_2:_exilium 少女前线2：追放|kantai_collection 舰队Collection|umamusume 赛马娘|idolmaster 偶像大师|love_live! LoveLive!|bang_dream! BanG Dream!|project_sekai 世界计划|princess_connect! 公主连结|granblue_fantasy 碧蓝幻想|pokemon 宝可梦|pokemon_(creature) 宝可梦生物|pikachu 皮卡丘|hololive hololive|hololive_english hololive 英语区|nijisanji 彩虹社|indie_virtual_youtuber 个人势VTuber|virtual_youtuber 虚拟主播|league_of_legends 英雄联盟|overwatch 守望先锋|final_fantasy 最终幻想|final_fantasy_vii 最终幻想7|final_fantasy_xiv 最终幻想14|nier_(series) 尼尔系列|nier:_automata 尼尔：自动人形|persona 女神异闻录|persona_5 女神异闻录5|the_legend_of_zelda 塞尔达传说|splatoon_(series) 斯普拉遁|fire_emblem 火焰之纹章|xenoblade_chronicles_(series) 异度神剑|elden_ring 艾尔登法环|minecraft 我的世界|undertale 传说之下|goddess_of_victory:_nikke 胜利女神：妮姬|reverse:1999 重返未来：1999|path_to_nowhere 无期迷途|punishing:_gray_raven 战双帕弥什|neural_cloud 云图计划|bocchi_the_rock! 孤独摇滚！|gotoh_hitori 后藤一里|spy_x_family 间谍过家家|chainsaw_man 电锯人|jujutsu_kaisen 咒术回战|kimetsu_no_yaiba 鬼灭之刃|one_piece 海贼王|naruto_(series) 火影忍者|bleach 死神|dragon_ball 龙珠|shingeki_no_kyojin 进击的巨人|boku_no_hero_academia 我的英雄学院|sword_art_online 刀剑神域|re:zero_kara_hajimeru_isekai_seikatsu Re:从零开始的异世界生活|kono_subarashii_sekai_ni_shukufuku_wo! 为美好的世界献上祝福！|neon_genesis_evangelion 新世纪福音战士|mahou_shoujo_madoka_magica 魔法少女小圆|k-on! 轻音少女|lucky_star 幸运星|suzumiya_haruhi_no_yuuutsu 凉宫春日的忧郁|bakemonogatari 化物语|monogatari_(series) 物语系列|code_geass CODE GEASS|gundam 高达|macross 超时空要塞|sousou_no_frieren 葬送的芙莉莲|frieren 芙莉莲|oshi_no_ko 我推的孩子|girls_band_cry GIRLS BAND CRY|dungeon_meshi 迷宫饭|kusuriya_no_hitorigoto 药屋少女的呢喃|kaguya-sama_wa_kokurasetai_~tensai-tachi_no_renai_zunousen~ 辉夜大小姐想让我告白|precure 光之美少女|sailor_moon 美少女战士|cardcaptor_sakura 魔卡少女樱|doraemon 哆啦A梦|studio_ghibli 吉卜力|marvel 漫威|dc_comics DC漫画|star_wars 星球大战|my_little_pony 小马宝莉|disney 迪士尼
mammal 哺乳动物|canid 犬科|canine 犬|felid 猫科|feline 猫科动物|anthro 兽人|feral 兽形|furry 兽人风|hybrid 混种|male 雄性|female 雌性|duo 双人|clothing 服装|clothed 着装|fur 毛皮|white_body 白色身体|digital_media_(artwork) 数字绘画|hi_res 高分辨率|absurd_res 超高分辨率|biped 双足|smiling 微笑|looking_at_viewer 看着观者|dress 连衣裙|seifuku 校服|megane 眼镜|animal_ear 兽耳|nekomimi 猫耳|bunny_ears 兔耳|inumimi 犬耳|kitsune 狐|summer_dress 夏裙|heels 高跟鞋|cheongsam 旗袍|asian_clothes 亚洲服饰|landscape 风景|cropped 裁切|scan 扫描图|vector 矢量图|christmas 圣诞节|group 群像|wings 翅膀|tattoo 纹身|headphones 头戴耳机`;
  const dict = (BM.dict = new Map());
  for (const pair of RAW.trim().split(/[|\n]/)) {
    const i = pair.indexOf(' ');
    if (i > 0 && !dict.has(pair.slice(0, i))) dict.set(pair.slice(0, i), pair.slice(i + 1));
  }

  // ---------- 联网补词：Danbooru wiki 的别名里通常有中文名 ----------
  const cache = new Map(), asked = new Set();
  let queue = new Set(), listeners = new Set();
  BM.onTr = (fn) => (listeners.add(fn), () => listeners.delete(fn));
  BM.tr = (tag) => (BM.settings.tagZh ? dict.get(tag) || cache.get(tag) || '' : '');

  // 日文专用汉字，用来把"黒髪"排在"黑发"后面
  const JP = /[黒髪闘剣竜発売読団図戦亜桜姫猫様沢渋斎浜関広辺気払込峠畑働榊辻凪雫]/;
  BM.pickZh = (names) => {
    const han = (names || []).filter((n) => /[\u4e00-\u9fff]/.test(n) && !/[\u3040-\u30ff\uac00-\ud7af]/.test(n) && n.length <= 16);
    const simp = /[们国华传说战鸣龙发马鸟鱼无时间东车门书乐云边关个丽亚凯兰罗维尔诺莲]/;
    return han.map((n, i) => [n, (simp.test(n) ? 0 : 10) + (JP.test(n) ? 20 : 0) + i * 0.1]).sort((a, b) => a[1] - b[1])[0]?.[0].replace(/_/g, ' ') || '';
  };

  // 查 Danbooru 百科的别名，返回 {标签: 中文名或空}
  BM.fetchWikiZh = async (base, tags, get) => {
    const q = new URLSearchParams({ 'search[title_comma]': tags.join(','), only: 'title,other_names', limit: '100' });
    const got = Object.fromEntries(tags.map((t) => [t, '']));
    for (const w of (await get(`${base}/wiki_pages.json?${q}`)) || []) got[w.title] = BM.pickZh(w.other_names);
    return got;
  };
  const flush = BM.debounce(async () => {
    const list = [...queue].slice(0, 100);
    queue = new Set([...queue].slice(100));
    if (!list.length) return;
    try {
      const got = await BM.act.translate(list);
      let n = 0;
      for (const [k, v] of Object.entries(got || {})) if (v) { cache.set(k, v); n++; }
      if (n) for (const fn of listeners) fn();
      if (queue.size) flush();
    } catch { queue.clear(); }
  }, 300);
  BM.wantTr = (tags) => {
    if (!BM.settings.tagZh || !BM.settings.onlineZh) return;
    for (const t of tags) if (!dict.has(t) && !cache.has(t) && !asked.has(t) && !/^\d+$|:/.test(t.replace(/^\w+:_/, ''))) { asked.add(t); queue.add(t); }
    if (queue.size) flush();
  };
  // 中文 → 标签
  BM.searchZh = (q) => {
    const out = [];
    for (const m of [dict, cache]) for (const [tag, zh] of m) if (zh.includes(q)) out.push({ name: tag, zh, exact: zh === q, len: zh.length });
    return out.sort((a, b) => b.exact - a.exact || a.len - b.len).slice(0, 10);
  };

  // ---------- 站点界面翻译 ----------
  const UI = `My Account=我的账号|Posts=图片|Comments=评论|Notes=注释|Artists=画师|Tags=标签|Pools=图集|Wiki=百科|Forum=论坛|More »=更多 »|More=更多|Listing=列表|List=列表|Upload=上传|Hot=热门|Popular=热门|Favorites=收藏|Fav groups=收藏组|Saved searches=已存搜索|Changes=变更|Help=帮助|Login=登录|Log in=登录|Logout=退出|Sign up=注册|Register=注册|Search=搜索|Options=选项|Related=相关|History=历史|Artist=画师|Artists=画师|Copyright=作品|Copyrights=作品|Character=角色|Characters=角色|General=一般|Meta=元信息|Metadata=元信息|Species=物种|Information=信息|Statistics=统计信息|Random=随机|Home=首页|Random post=随机一张|Random Post=随机一张|My Favorites=我的收藏|Account=账号|Settings=设置|Profile=个人资料|Next=下一页|Previous=上一页|Next Page=下一页|Resize=调整大小|View smaller=看小图|View original=看原图|Find similar=找相似|Download=下载|Add note=加注释|Add to favorites=加入收藏|Favorite=收藏|Unfavorite=取消收藏|Edit=编辑|Edit tags=编辑标签|Parent post=父图|Flag=举报|Status=状态|Rating=分级|Source=来源|Size=尺寸|Score=评分|Date=日期|Uploader=上传者|Original image=原图|Original Image=原图|Leave a Comment=写评论|Leave a comment=写评论|Reply=回复|Recommended=推荐|Description=说明|Commentary=作者说明|Artist's commentary=作者说明|Translated=译文|Original=原文|Blacklisted=黑名单|Disable All=全部停用|Terms of Service=服务条款|Terms=条款|Privacy=隐私|Upgrade=升级|Contact=联系|About=关于|Theme=主题|Dark=深色|Light=浅色|Create=新建|Submit=提交|Save=保存|Cancel=取消|Sort=排序|Browse=浏览|Discord=Discord|Slideshow=幻灯片|Deleted posts=已删图片|Dmails=站内信|Users=用户|Vote=投票|Up=赞|Down=踩|Child posts=子图|Original Size=原始尺寸|Fit to window=适应窗口|View wiki=查看百科|Subscriptions=订阅|My Posts=我的上传|Aliases=别名|Implications=蕴含关系|Next post=下一张|Previous post=上一张|Safe=安全|Questionable=存疑|Explicit=限制级|Sensitive=轻微|Image=图片|Video=视频|Go=前往|All=全部|Today=今天|Day=日|Week=周|Month=月|Translate=翻译`;
  const uiMap = new Map(UI.split('|').map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; }));
  // 链接文字就是标签名时不翻（标签另有自己的中文标注）；导航里带 tags=all 的链接照翻。
  const isTagLink = (a, raw) => a && (new URL(a.href, location.href).searchParams.get('tags') || '').trim().replace(/_/g, ' ').toLowerCase() === raw.replace(/_/g, ' ').toLowerCase();
  // 只替换导航、侧栏、标题这类固定位置里完全相等的短文本，不动正文和用户内容。
  BM.translateUi = (root) => {
    const areas = root.querySelectorAll('nav, header, #nav, #navbar, #header, #main-menu, #subnav-menu, #subnavbar, #top, #tag-sidebar, aside, .aside, .sidebar, #sidebar, #post-sections, h1, h2, h3, h5, .link-list, .flat-list, #pc-nav, .submenu, .navSubmenu, .topnav');
    for (const area of areas) {
      const w = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
      const hits = [];
      while (w.nextNode()) {
        const n = w.currentNode, raw = n.nodeValue.trim();
        if (raw.length < 2 || raw.length > 24 || isTagLink(n.parentElement.closest('a[href*="tags="]'), raw) || n.parentElement.closest('.search-tag, textarea, input, script, style, .dtext, .prose, [data-bm]')) continue;
        const colon = raw.endsWith(':');
        const zh = uiMap.get(colon ? raw.slice(0, -1) : raw);
        if (zh) hits.push([n, n.nodeValue.replace(raw, zh + (colon ? '：' : ''))]);
      }
      for (const [n, v] of hits) n.nodeValue = v;
    }
  };
})();

// ===== source.js =====
// 数据源：同一套 plan / page 接口，App 不关心图来自一个站、多个站还是收藏。
(() => {
  const BM = NS.BM;

  BM.SiteSource = class {
    constructor(site, get) {
      this.site = site; this.engine = BM.engineOf(site); this.get = get; this.countCache = {};
      this.sites = [site];
    }
    supports() { return this.engine.supports(this.site); }
    async plan(state) {
      const e = this.engine, limit = e.tagLimit(this.site);
      let counts = null;
      const plain = state.tags.filter((t) => !/^[-~]/.test(t));
      if (e.counts && state.tags.length > limit - (state.order ? 1 : 0) && !BM.isComplex(state.tags)) {
        const need = plain.filter((t) => !(t in this.countCache));
        if (need.length) try { Object.assign(this.countCache, await e.counts(this.site, need, this.get)); } catch {}
        counts = this.countCache;
      }
      const p = e.compile(state, { limit, counts });
      const newest = !p.order;
      return { ...p, key: `${this.site.host}|${p.tags}`, limit, random: p.order === 'random', cutoff: newest ? BM.ageCutoff(state) : 0, state };
    }
    async page(plan, n, signal) {
      const limit = this.nativeLimit || this.engine.perPage(this.site);
      const r = await this.engine.fetchPage(this.site, { tags: plan.tags, page: n, limit, random: plan.random }, (u, k) => this.get(u, k, { signal }));
      // 站点自己不支持按时间搜时：按最新排序翻到时间线以外就停，不白翻。
      if (plan.cutoff && r.posts.length && r.posts.every((p) => p.created && p.created < plan.cutoff)) r.more = false;
      return { ...r, errors: [] };
    }
    url(state, plan, page) { return BM.buildListUrl(this.site, state, plan, page); }
    resolve(post) { return this.engine.resolve?.(this.site, post, this.get); }
    suggest(q) { return this.engine.suggest(this.site, q, this.get); }
    notes(post) { return this.engine.notes?.(this.site, post.id, this.get); }
  };

  // 聚合：各站同时翻页，轮流出牌，按 md5 去掉跨站重复。
  BM.MultiSource = class {
    constructor(sites, get) { this.subs = sites.map((s) => new BM.SiteSource(s, get)); this.sites = sites; this.grace = 1500; }
    supports() {
      const all = this.subs.map((s) => s.supports());
      return { orders: Object.assign({}, ...all.map((x) => x.orders)), fav: all.some((x) => x.fav), age: all.some((x) => x.age), dims: true };
    }
    async plan(state) {
      const plans = await Promise.all(this.subs.map((s) => s.plan(state)));
      return { plans, key: plans.map((p) => p.key).join('\n'), tags: state.tags.join(' '), local: [], over: false, done: new Set(), md5: new Map(), state, hasLate() { return [...(this.jobs?.values() || [])].some((j) => j.out); } };
    }
    // 先到先出：有站出图后只再等一小会儿，没到的记着，到了由 plan.onLate 通知来取，不让一个慢站拖住所有站。
    async page(plan, n, signal) {
      if (n === 1 || !plan.jobs) { plan.done.clear(); plan.md5.clear(); plan.jobs = new Map(); plan.at = this.subs.map(() => n); }
      const { jobs, done, at } = plan;
      const late = plan.hasLate();
      if (!late) {
        this.subs.forEach((s, i) => {
          if (done.has(i) || jobs.has(i)) return;
          const job = {}, local = plan.plans[i].local;
          job.p = s.page(plan.plans[i], at[i], signal).then((r) => {
            job.out = { more: r.more, posts: local.length ? r.posts.filter((p) => local.every((t) => BM.matchToken(t, p) !== false)) : r.posts };
          }, (error) => { job.out = { error }; }).then(() => { if (job.left) plan.onLate?.(); });
          jobs.set(i, job);
        });
        const all = [...jobs.values()];
        const some = new Promise((ok) => all.forEach((j) => j.p.then(() => j.out.posts?.length && ok())));
        await Promise.race([Promise.all(all.map((j) => j.p)), some.then(() => BM.sleep(this.grace))]);
        signal?.throwIfAborted();
      }
      const errors = [], lost = [], lists = this.subs.map(() => []); // lost：哪些站出错了，图墙上方要一直写着
      for (const [i, j] of [...jobs]) {
        if (!j.out) { j.left = true; continue; }
        jobs.delete(i);
        if (j.out.error) { const { site } = this.subs[i], why = j.out.error.message; done.add(i); lost.push({ site, why }); errors.push(`${site.short}：${why}`); continue; }
        lists[i] = j.out.posts;
        at[i]++;
        if (!j.out.more) done.add(i);
      }
      const posts = [], max = Math.max(...lists.map((l) => l.length));
      for (let k = 0; k < max; k++) for (const l of lists) {
        const p = l[k];
        if (!p) continue;
        const twin = p.md5 && plan.md5.get(p.md5);
        if (twin) { (twin.twins ||= []).push(p); continue; }
        if (p.md5) plan.md5.set(p.md5, p);
        posts.push(p);
      }
      return { posts, more: done.size < this.subs.length, errors, lost, late, waiting: [...jobs.keys()].map((i) => this.subs[i].site.short) };
    }
    of(post) { return this.subs.find((s) => s.site.host === post.site) || new BM.SiteSource(BM.siteOf(post.site), BM.http); }
    resolve(post) { return this.of(post).resolve(post); }
    notes(post) { return this.of(post).notes(post); }
    suggest(q) { return (this.subs.find((s) => s.engine.id === 'danbooru') || this.subs[0])?.suggest(q) || []; }
  };

  // 收藏：全部条件都在本地算。
  BM.LocalSource = class {
    constructor(load, get) { this.load = load; this.get = get; this.sites = []; }
    supports() { return { orders: { score: 1, fav: 1, random: 1, mpixels: 1, filesize: 1 }, fav: true, age: true, dims: true }; }
    async plan(state) { return { key: `local|${state.order}`, tags: '', local: state.tags, over: false, state }; }
    async page(plan, n) {
      const SIZE = 80;
      if (n === 1) {
        const by = { score: (p) => p.score ?? -1, fav: (p) => p.fav ?? -1, mpixels: (p) => p.w * p.h, filesize: (p) => p.size || 0, random: () => Math.random(), oldest: (p) => -(p.savedAt || 0) }[plan.state.order] || ((p) => p.savedAt || 0);
        plan.all = (await this.load(plan.state)).map((p) => [by(p), p]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
      }
      return { posts: plan.all.slice((n - 1) * SIZE, n * SIZE), more: plan.all.length > n * SIZE, errors: [] };
    }
    of(post) { return new BM.SiteSource(BM.siteOf(post.site), this.get); }
    resolve(post) { return BM.siteOf(post.site) && this.of(post).resolve(post); }
    notes(post) { return BM.siteOf(post.site) && this.of(post).notes(post); }
    async suggest() { return []; }
  };

  // ---------- 导出用文本 ----------
  // 复制成 AI 提示词：下划线换空格、括号转义、去掉元信息。
  BM.toPrompt = (post) => {
    const drop = new Set(['tagme', 'highres', 'absurdres', 'commentary', 'commentary_request', 'translated', 'translation_request', 'watermark', 'signature', 'artist_name', 'web_address', 'twitter_username', 'dated']);
    const rank = { character: 1, copyright: 2, artist: 3, species: 1, general: 4 };
    return post.tags.map((t) => [t, BM.typeOf(t, post)]).filter(([t, ty]) => ty !== 'meta' && !drop.has(t))
      .sort((a, b) => (/^\d\+?(girl|boy|other)s?$|^solo$/.test(a[0]) ? 0 : rank[a[1]]) - (/^\d\+?(girl|boy|other)s?$|^solo$/.test(b[0]) ? 0 : rank[b[1]]))
      .map(([t]) => (t.length <= 3 ? t : t.replace(/_/g, ' ')).replace(/([()])/g, '\\$1')).join(', ');
  };
  const clean = (s, max = 80) => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, max);
  // 文件名模板。空字段连同多余的分隔符一起收掉。
  BM.fileName = (post, tpl) => {
    const g = (t) => clean((post.byType?.[t] || []).slice(0, 3).join(' '), 60);
    const v = {
      site: clean(post.site), id: post.id, md5: post.md5 || '', artist: g('artist') || '未知画师', character: g('character'), copyright: g('copyright'), rating: post.rating || '', score: post.score ?? '',
      ext: post.ext || BM.extOf(post.file) || 'jpg', date: BM.fmtDate(post.created), w: post.w || '', h: post.h || '', tags: clean(post.tags.slice(0, 12).join(' '), 100),
    };
    let s = (tpl || BM.DEFAULTS.nameTpl).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
    if (!/\{ext\}/.test(tpl || '{ext}')) s += '.' + v.ext;
    const parts = s.split('/').map((x) => clean(x.replace(/_{2,}/g, '_').replace(/_+(\.[a-z0-9]+)$/i, '$1').replace(/^_+/, ''), 150)).filter(Boolean);
    return ['booru', ...parts].join('/');
  };
})();

// ===== same.js =====
// 去重：同一组父子图、重传、换尺寸、小改动的图叠成一张。先看原站的标注，再看画面，画面取不到才比标签。
(() => {
  const BM = NS.BM;
  // 画面缩成 8×8 再比相似度。实测 619 张图：重复的基本都在 0.95 以上，不同画师之间没有一对超过。
  // 原站标成父子图的，差分都在 0.87 以上，不同的画最高 0.70，所以放宽到 0.8。
  const N = 8, EACH = 4, SAME = 0.95, KIN = 0.8;
  const near = (a, b, x) => !a || !b || Math.abs(a / b - 1) < x; // 长宽比相近；不知道的不拦

  // ---------- 画面 ----------
  // 像素（RGBA，边长 N×EACH）→ 每格平均色，去掉整体亮度和对比度，之后两张相乘就是相似度。
  BM.lookFrom = (px) => {
    const v = new Float32Array(N * N * 3), W = N * EACH;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) v[(((y / EACH) | 0) * N + ((x / EACH) | 0)) * 3 + c] += px[(y * W + x) * 4 + c];
    let sum = 0, len = 0;
    for (const x of v) sum += x;
    for (let i = 0; i < v.length; i++) { v[i] -= sum / v.length; len += v[i] * v[i]; }
    len = Math.sqrt(len);
    if (len < 16 * EACH * EACH) return null; // 几乎纯色，比不出来
    for (let i = 0; i < v.length; i++) v[i] /= len;
    return v;
  };
  BM.alike = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

  const looks = new Map(), bad = new Map(); // 缩略图地址 → 画面；站 → 连着失败几次
  const read = async (url) => {
    const host = new URL(url).host;
    if (bad.get(host) >= 3) return null; // 这个站不给图，别一直要
    try {
      const W = N * EACH, bmp = await createImageBitmap(await BM.blob(url, { ms: 8000 })), cv = new OffscreenCanvas(W, W), g = cv.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, W); // 透明底当白底
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, 0, 0, W, W);
      bmp.close();
      bad.delete(host);
      return BM.lookFrom(g.getImageData(0, 0, W, W).data);
    } catch { bad.set(host, (bad.get(host) || 0) + 1); return null; }
  };
  const lookOf = (url) => { if (!looks.has(url)) looks.set(url, read(url)); return looks.get(url); };

  // ---------- 标签 ----------
  const NOISE = /request|commentary|highres|absurdres|translat|signature|watermark|username|web_address|artist_name|dated|^bad_|md5|revision|duplicate|sample|logo/;
  const tagsOf = (p) => (p._core ||= new Set(p.tags.filter((t) => !NOISE.test(t))));
  const overlap = (p, q) => { const a = tagsOf(p), b = tagsOf(q); let n = 0; for (const t of a) if (b.has(t)) n++; return n / (a.size + b.size - n || 1); };
  let pass = 0; // 标签的类型会陆续查到，所以每比一轮重认一次画师，同一轮里只认一次
  const artist = (p) => { if (p._pass !== pass) { p._pass = pass; p._by = p.tags.filter((t) => BM.typeOf(t, p) === 'artist'); } return p._by; };
  const sameArtist = (p, q) => artist(p).some((t) => q.tagSet.has(t));

  const kin = (p, q) => p.site === q.site && (`${p.parent}` === `${q.id}` || `${q.parent}` === `${p.id}` || (!!p.parent && `${p.parent}` === `${q.parent}`));

  // 给新来的图取画面。只取有可能重复的：原站标成一组的；或者长宽比相近，并且同画师或标签像。返回 图 → 画面。
  BM.getLooks = async (posts, fresh) => {
    const want = new Set();
    pass++;
    for (const p of fresh) for (const q of posts) if (p !== q && !(want.has(p) && want.has(q)) && (kin(p, q) || (near(p.ratio, q.ratio, 0.05) && (sameArtist(p, q) || overlap(p, q) >= 0.3)))) want.add(p).add(q);
    const todo = [...want].filter((p) => p.look === undefined && p.thumbs.length), got = new Map();
    await Promise.all(BM.times(8, async () => { for (let p; (p = todo.shift());) got.set(p, await lookOf(p.thumbs.reduce((a, b) => ((b.w || 0) < (a.w || 0) ? b : a)).url)); }));
    return got;
  };
  // 两张算不算同一张。原站标成一组的放宽些，但也要看画面：有的站把同系列、完全不同的画也标成父子图。
  const same = (p, q) => {
    if (p.md5 && p.md5 === q.md5) return true;
    const k = kin(p, q);
    if (!k && !near(p.ratio, q.ratio, 0.05)) return false;
    if (p.look && q.look) return BM.alike(p.look, q.look) > (k ? KIN : SAME);
    return near(p.ratio, q.ratio, 0.02) && (k || (p.ratio > 0 && q.ratio > 0 && sameArtist(p, q) && overlap(p, q) >= 0.85));
  };

  // 两两比一遍，记在 links（图 → 和它一样的图）里。比过的不再比，翻得再多也不卡。changed 是刚拿到画面、要重比的图。
  BM.linkSame = (posts, links, changed = []) => {
    pass++;
    for (const p of changed) { for (const q of links.get(p) || []) links.set(q, links.get(q).filter((x) => x !== p)); links.delete(p); }
    const done = posts.filter((p) => links.has(p));
    for (const p of posts) {
      if (links.has(p)) continue;
      const mine = done.filter((q) => same(p, q));
      links.set(p, mine);
      for (const q of mine) links.get(q).push(p);
      done.push(p);
    }
    return links;
  };
  // 返回展示列表；叠起来的挂在代表图的 stack 上，展开的一组排在一起。
  // 代表图总是最先出现的那张，后面再来图也不会改动前面的，翻页时图墙不跳。
  BM.stackPosts = (posts, open, links) => {
    const at = new Map(), groups = [];
    for (const p of posts) {
      p.stack = null;
      const g = links.get(p)?.map((q) => at.get(q)).find(Boolean) || [];
      if (!g.length) groups.push(g);
      else (g[0].stack ||= []).push(p);
      g.push(p);
      at.set(p, g);
    }
    const out = groups.flatMap((g) => (open.has(g[0].key) ? g : [g[0]]));
    return { out, folded: posts.length - out.length };
  };
})();

// ===== styles.js =====
// 所有界面都在 Shadow DOM 里，和站点样式互不影响。颜色从站点取：--bg --fg --acc 由 theme() 写入。
(() => {
  const BM = NS.BM;
  BM.ICON = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48cmVjdCB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCIgcng9IjI4IiBmaWxsPSIjMWYyMTMwIi8+PHJlY3QgeD0iMjIiIHk9IjIyIiB3aWR0aD0iMzgiIGhlaWdodD0iNTAiIHJ4PSI3IiBmaWxsPSIjM2I5Y2U4Ii8+PHJlY3QgeD0iMjIiIHk9IjgwIiB3aWR0aD0iMzgiIGhlaWdodD0iMjYiIHJ4PSI3IiBmaWxsPSIjYzc5N2ZmIi8+PHJlY3QgeD0iNjgiIHk9IjIyIiB3aWR0aD0iMzgiIGhlaWdodD0iMjYiIHJ4PSI3IiBmaWxsPSIjNGZkMjY4Ii8+PHJlY3QgeD0iNjgiIHk9IjU2IiB3aWR0aD0iMzgiIGhlaWdodD0iNTAiIHJ4PSI3IiBmaWxsPSIjZmY4YThiIi8+PC9zdmc+Cg==';
  BM.CSS = `
:host{all:initial;display:block;font:13px/1.45 "Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;color:var(--fg);
 --ctl:color-mix(in srgb,var(--fg) 10%,var(--bg));--ctl2:color-mix(in srgb,var(--fg) 18%,var(--bg));--line:color-mix(in srgb,var(--fg) 17%,var(--bg));--dim:color-mix(in srgb,var(--fg) 66%,var(--bg));
 --t-artist:#d9534f;--t-copyright:#a85fd0;--t-character:#2fa84a;--t-species:#d9702b;--t-general:var(--acc);--t-meta:#b98a1d}
:host([data-dark]){--t-artist:#ff8a8b;--t-copyright:#c797ff;--t-character:#4fd268;--t-species:#ffa06b;--t-meta:#ead084}
:host([hidden]),[hidden]{display:none!important}
*,*::before,*::after{box-sizing:border-box}
/* 滚动条：细，没有底槽和箭头，颜色跟随所在区域。Firefox 只能用后一种写法 */
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-thumb{border:3px solid transparent;border-radius:5px;background:color-mix(in srgb,var(--fg) 26%,transparent) padding-box}
::-webkit-scrollbar-thumb:hover{border-width:2px;background-color:color-mix(in srgb,var(--fg) 48%,transparent)}
@supports not selector(::-webkit-scrollbar){*{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fg) 30%,transparent) transparent}}
button,input,select,textarea{font:inherit;color:inherit;margin:0}
button{cursor:pointer;background:var(--ctl);border:0;border-radius:5px;padding:0 9px;height:26px;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
button:hover{background:var(--ctl2)}
button[aria-pressed=true]{background:var(--acc);color:var(--on)}
button:disabled{opacity:.38;cursor:not-allowed}
button.plain{background:none;padding:0 5px}
button.plain:hover{background:var(--ctl)}
button.plain[aria-pressed=true]{background:none;color:var(--acc)}
input,select,textarea{background:color-mix(in srgb,var(--fg) 4%,var(--bg));border:1px solid var(--line);border-radius:5px;height:26px;padding:0 7px;min-width:0;width:100%}
select option{background:var(--bg);color:var(--fg)}
textarea{height:auto;padding:6px 7px;resize:vertical;font:12px/1.5 Consolas,"Cascadia Mono",monospace}
input::placeholder,textarea::placeholder{color:var(--dim);opacity:1}
input:hover,select:hover{border-color:var(--dim)}
input:disabled{opacity:.45}
:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
input:focus-visible,textarea:focus-visible,select:focus-visible{outline-offset:-1px}
input[type=checkbox]{width:15px;height:15px;accent-color:var(--acc);margin:0;flex:none}
a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}
svg{flex:none}
.dim{color:var(--dim)}
.t-artist{color:var(--t-artist)}.t-copyright{color:var(--t-copyright)}.t-character{color:var(--t-character)}.t-species{color:var(--t-species)}.t-general{color:var(--t-general)}.t-meta{color:var(--t-meta)}

/* ---- 筛选面板：照站点自己的侧栏来。不加框，粗体小标题，选项是链接色的文字；只有真正生效的条件才有底色 ---- */
.panel{--h:23px;--edge:color-mix(in srgb,var(--fg) 38%,var(--bg));--no:color-mix(in srgb,#e0322d 26%,var(--bg));font:var(--fs,13px)/1.45 var(--font,"Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif);margin:0 0 16px;text-align:left;container-type:inline-size}
.panel h3,.panel .tags>summary{display:flex;align-items:center;font-size:1.2em;line-height:1.5;font-weight:700;color:var(--fg);margin:14px 0 3px}
.panel h3:first-child{margin-top:0}
.panel h3 .r{margin:0 -5px 0 auto;display:flex;gap:2px;font-size:.834em;font-weight:400}
.panel button{background:none;color:var(--acc);height:var(--h);padding:0 5px;border-radius:var(--r,3px)}
.panel button:hover{background:var(--ctl)}
.panel button[aria-pressed=true]{background:var(--acc);color:var(--on)}
.panel button.def[aria-pressed=true]{background:none;color:var(--fg);font-weight:700}
.panel button.dim{color:var(--dim)}
.panel button.t-artist{color:var(--t-artist)}.panel button.t-copyright{color:var(--t-copyright)}.panel button.t-character{color:var(--t-character)}.panel button.t-species{color:var(--t-species)}.panel button.t-meta{color:var(--t-meta)}
.panel button[class^=t-][aria-pressed=true]{color:var(--on)}
.panel :is(input,select,textarea){background:var(--bg);border-color:var(--edge);border-radius:var(--r,3px);height:var(--h)}
.panel textarea{height:auto}
.panel input[type=checkbox]{height:14px;width:14px}
.panel input.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}
.search{position:relative;margin-bottom:7px}
.sbox{display:flex;flex-wrap:wrap;gap:3px;align-items:center;background:var(--bg);border:1px solid var(--edge);border-radius:var(--r,3px);padding:3px 32px 3px 3px;min-height:32px;cursor:text}
.sbox:focus-within{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc)}
.panel .sbox input{flex:1 1 70px;width:70px;background:none;border:0;padding:0 3px;height:24px;outline:none}
.panel .search .go{position:absolute;right:0;top:0;height:32px;width:30px;padding:0;background:none;color:var(--acc)}
.chip{display:inline-flex;align-items:center;max-width:100%;height:24px;border-radius:var(--r,3px);background:color-mix(in srgb,var(--fg) 9%,var(--bg));padding:0 0 0 6px;overflow:hidden}
.chip b{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
.chip.neg{background:var(--no)}.chip.neg b{text-decoration:line-through}
.chip.or{background:color-mix(in srgb,#2a9d6f 26%,var(--bg))}
.chip.local{outline:1px dashed var(--acc);outline-offset:-1px}
.panel .chip button{height:24px;width:20px;padding:0;border-radius:0;color:var(--dim)}.panel .chip button:hover{color:var(--fg);background:var(--ctl2)}
.drop{position:absolute;z-index:30;left:0;right:0;top:calc(100% + 2px);min-width:270px;background:var(--bg);border:1px solid var(--edge);border-radius:var(--r,3px);box-shadow:0 6px 18px #0005;overflow:auto;max-height:340px}
.drop[hidden]{display:none}
.opt{display:flex;gap:7px;align-items:baseline;padding:3px 7px;cursor:pointer}
.opt[aria-selected=true],.opt:hover{background:var(--ctl2)}
.opt .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.opt .z{color:var(--dim);white-space:nowrap}.opt .c{margin-left:auto;color:var(--dim);font-size:.92em}
.row,.fold>summary{display:grid;grid-template-columns:2em minmax(0,1fr);gap:0 13px;align-items:start;margin:3px 0}
.lb{font-weight:700;line-height:var(--h);white-space:nowrap}
.set{display:flex;flex-wrap:wrap;gap:1px 2px;margin-left:-5px}
.set>.in{display:contents}
.panel .set input{width:150px;margin-left:5px}
.panel .rate button{color:var(--fg);gap:5px;padding:0 7px 0 5px}
.rate i{width:9px;height:9px;border-radius:50%;background:var(--rc);border:2px solid var(--rc)}
.panel .rate button[aria-pressed=true]{background:none;color:var(--fg)}.panel .rate button[aria-pressed=true]:hover{background:var(--ctl)}
.panel .rate button[aria-pressed=false]{color:var(--dim);text-decoration:line-through}.rate button[aria-pressed=false] i{background:none}
.panel .no button[aria-pressed=true]{background:var(--no);color:var(--fg);text-decoration:line-through}
.sh{border:1.5px solid currentColor;border-radius:1px}.sh.land{width:14px;height:9px}.sh.port{width:9px;height:13px}.sh.square{width:11px;height:11px}
.duo{display:flex;gap:7px;align-items:center}.duo>:is(input,select){flex:1 1 0}.duo:has(>[hidden])>input{max-width:calc(50% - 11px)}
.age{display:flex;gap:6px;align-items:center}.panel .age input{width:36px;flex:none;text-align:center;padding:0 2px}.age .set{margin:0}
.step{align-items:center}.step output{min-width:2.4em;text-align:center;font-weight:700;cursor:default}
.panel .step button{width:23px;padding:0}
.note{font-size:.92em;line-height:1.5;color:var(--dim);margin:5px 0}
.set .note{margin:0 0 0 5px;line-height:var(--h)}
.note.warn{color:var(--fg);background:color-mix(in srgb,#e0a030 22%,var(--bg));border-radius:var(--r,3px);padding:5px 8px}
details{border-top:1px solid var(--line);margin-top:9px;padding-top:7px}
summary{cursor:pointer;color:var(--dim);list-style:none;display:flex;align-items:center;gap:5px;line-height:24px;border-radius:4px}
summary::-webkit-details-marker{display:none}
summary::before{content:"";border:4px solid transparent;border-left-color:currentColor;margin:0 -1px 0 2px}
details[open]>summary::before{transform:rotate(90deg);transform-origin:25% 50%}
summary:hover{color:var(--fg)}
.panel details{border:0;margin:0;padding:0}
.panel summary::before{content:none}
.panel summary::after{content:"";width:6px;height:6px;border:solid var(--dim);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:0 5px 3px auto;flex:none}
.panel details[open]>summary::after{transform:rotate(225deg);margin-bottom:-3px}
.fold>summary{grid-template-columns:2em minmax(0,1fr) auto;align-items:center;line-height:var(--h);color:var(--fg);margin:0}.panel .fold{margin:3px 0}
.fold .val{color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fold>summary:hover .val{color:var(--fg)}
.fold[open]{border-left:2px solid var(--line)!important;padding-left:9px!important;margin:5px 0 9px!important}
.ck{display:flex;gap:7px;align-items:center;line-height:var(--h);cursor:pointer}
.hubs{display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;justify-items:start;gap:1px 0;margin:9px 0 0;padding:6px 0;border:solid var(--line);border-width:1px 0}
.panel .hubs button{padding:0 3px;margin:0 -3px}
.pre{position:relative}.panel .pre .x{position:absolute;z-index:2;right:-5px;top:-6px;width:16px;height:16px;line-height:1;font-size:12px;padding:0;border-radius:50%;background:var(--fg);color:var(--bg);opacity:0;pointer-events:none}.panel .pre:hover .x,.panel .pre .x:focus-visible{opacity:1;pointer-events:auto;transition:opacity .1s .35s}
.tags h4{font-size:12px;font-weight:600;margin:9px 0 2px;color:var(--dim)}
.panel .grp>summary{font-weight:700;color:var(--fg);line-height:20px;margin:6px 0 0}
.tg{display:flex;align-items:center;gap:1px;line-height:23px}
.tg .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;padding-left:3px}
.tg .n:hover{text-decoration:underline}.tg .n i{font-style:normal;color:var(--dim);margin-left:5px;font-size:.92em}
.tg .c{color:var(--dim);font-size:.92em;padding-left:5px}
.tg button{width:20px;height:21px;padding:0;background:none;color:var(--dim)}.tg button:hover{background:var(--ctl2);color:var(--fg)}
.tg .fol{opacity:.45}.tg:hover .fol,.tg .fol:focus-visible,.tg .fol[aria-pressed=true]{opacity:1}.tg .fol[aria-pressed=true]{background:none;color:var(--acc)}
.tg .pin{opacity:0}.tg:hover .pin,.tg .pin:focus-visible{opacity:1}
.panel .tg{line-height:20px}.panel .tg button{width:15px;height:20px;padding:0;color:var(--acc)}.panel .tg :is(.pin,.fol){width:20px;color:var(--dim)}.panel .tg .fol[aria-pressed=true]{background:none;color:var(--acc)}.panel .tg .c{min-width:26px;text-align:right}
/* 往下翻时面板留在屏幕左侧，和抽屉里一样自己滚动。四周往外多占一点，按钮边缘才不会被裁掉，也给滚动条留出位置 */
@media(min-width:821px){:host([data-stick]){position:sticky!important;top:0!important;z-index:3!important;margin:-8px -12px 8px -7px!important}
:host([data-stick]) .panel{max-height:100vh;overflow:hidden auto;scrollbar-gutter:stable;margin:0;padding:8px 5px 8px 7px;background:var(--bg)}:host([data-stick]) .drop{min-width:0}}
@media(max-width:820px){:host([data-brief]) .panel{margin-bottom:0}:host([data-brief]) .panel>:not(.search){display:none!important}}
@container (max-width:215px){.row{grid-template-columns:1fr}.hubs{grid-template-columns:repeat(2,auto)}}

/* ---- 图墙 ---- */
/* 宽度带小数时，背景会比图窄 1 像素，两侧用阴影多盖 2 像素 */
.bar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;padding:6px 0;margin-bottom:6px;background:var(--bg);box-shadow:-2px 0 var(--bg),2px 0 var(--bg)}
.bar .stat{margin-right:auto;color:var(--dim);display:flex;gap:10px;flex-wrap:wrap;align-items:center}.bar .stat b{color:var(--fg);font-weight:600}
.bar>button{background:none;color:var(--acc);padding:0 7px;border-radius:var(--r,5px)}.bar>button:hover{background:var(--ctl)}.bar>button[aria-pressed=true]{background:var(--acc);color:var(--on)}
.bar>button[aria-busy=true]{opacity:1;color:var(--dim);background:none;cursor:default}.bar>button[aria-busy=true] svg{animation:sp 1s linear infinite}
@media(max-width:480px){.bar{gap:4px}.bar>button{padding:0 3px}.bar .tx{display:none}.bar>button:has(.tx){padding:0 6px}} /* 手机上有些按钮只留图标，工具栏才放得进一行 */
.bar .stat button{height:auto;padding:0;background:none;color:inherit;text-decoration:underline dotted;text-underline-offset:3px}
.bar .stat .lost{color:color-mix(in srgb,#e0322d 72%,var(--fg))}
.wall{display:flex;gap:var(--gap,8px);align-items:flex-start;min-height:60px}
.col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:var(--gap,8px)}
.card{position:relative;display:block;border-radius:5px;overflow:hidden;background:var(--ctl);content-visibility:auto;contain-intrinsic-size:0 auto 240px;outline-offset:-3px}
.card>a{display:block}
.card img,.card video{display:block;width:100%;height:auto;object-fit:cover}
.wall.sq .card,.wall.sq .card>a{aspect-ratio:1}.wall.sq .card img,.wall.sq .card video{height:100%}
.card.seen:not(:hover)>a{opacity:.42}
.card.blur:not(:hover)>a{filter:blur(18px)}
.card.sel{outline:3px solid var(--acc)}
.card .top{position:absolute;left:5px;top:5px;display:flex;gap:3px;pointer-events:none}
.badge{background:#000a;color:#fff;border-radius:3px;font-size:11px;line-height:17px;padding:0 5px;font-weight:600}
.card img{color:transparent}
.card .top{max-width:calc(100% - 26px)}.badge{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge.stack{pointer-events:auto;cursor:pointer;height:17px;gap:2px}.badge.stack:hover{background:var(--acc);color:var(--on)}
.dot{position:absolute;right:7px;top:7px;width:9px;height:9px;border-radius:50%;background:var(--rc);box-shadow:0 0 0 1.5px #0007;pointer-events:none}
.wall.one .dot{display:none}
.wall.stale{opacity:.35;pointer-events:none;transition:opacity .15s .1s}
.card .ov{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:1px;padding:22px 5px 4px;background:linear-gradient(transparent,#000b);color:#fff;font-size:12px;opacity:0;pointer-events:none}
.card:hover .ov,.card:focus-within .ov{opacity:1}
.card .ov span{margin-right:auto;padding-left:3px;text-shadow:0 1px 2px #000;white-space:nowrap;overflow:hidden}
.card .ov .src{display:contents}.card .ov a{display:inline-flex;align-items:center;justify-content:center;border-radius:5px}
.card .ov :is(button,a){pointer-events:auto;flex:none;background:none;color:#fff;width:27px;height:25px;padding:0}.card .ov :is(button,a):hover{background:#fff4}
.card .ov button[aria-pressed=true]{color:#ffd24a}
.card.on-star::before{content:"";position:absolute;z-index:1;right:0;bottom:0;border:9px solid transparent;border-right-color:#ffd24a;border-bottom-color:#ffd24a;pointer-events:none}
.card:hover::before{display:none}
.card .pk{position:absolute;right:5px;top:5px;width:24px;height:24px;padding:0;background:#0009;color:#fff;display:none}
.wall.picking .card .pk{display:flex}.wall.picking .dot{display:none}.card.sel .pk{background:var(--acc);color:var(--on)}
.missing{display:flex;align-items:center;justify-content:center;text-align:center;min-height:110px;color:var(--dim);padding:10px;font-size:12px}
.tail{padding:22px 0 60px;text-align:center;color:var(--dim);display:flex;flex-direction:column;gap:8px;align-items:center}
.tail .err{color:var(--fg);max-width:56ch}
.empty{padding:46px 0 10px;text-align:center;color:var(--fg);line-height:1.8;width:100%}
.spin{width:20px;height:20px;border-radius:50%;border:2.5px solid var(--line);border-top-color:var(--acc);animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(1turn)}}
.pill{position:fixed;z-index:2147483400;left:16px;bottom:16px;display:flex;gap:9px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:8px 12px;box-shadow:0 6px 26px #0006;max-width:min(92vw,520px)}
.pill .spin{width:15px;height:15px;border-width:2px}

/* ---- 浮层 ---- */
.drawer{position:fixed;z-index:2147483000;left:0;top:0;bottom:0;width:320px;max-width:92vw;background:var(--bg);box-shadow:4px 0 30px #0008;overflow:auto;padding:10px}
.scrim{position:fixed;inset:0;z-index:2147482999;background:#0006}
.toasts{position:fixed;z-index:2147483600;left:50%;bottom:78px;transform:translateX(-50%);width:max-content;display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none}
.toast{background:#1d1f27;color:#fff;border-radius:6px;padding:8px 14px;box-shadow:0 4px 18px #0007;max-width:min(92vw,900px)}.toast.bad{background:#8e2f2f}.toast button{pointer-events:auto;height:28px;margin:-5px -9px -5px 8px;background:none;color:#8cc8ff;font-weight:600}.toast button:hover{background:#ffffff24}
.pickbar{position:fixed;z-index:2147482900;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:5px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:7px 9px 7px 14px;box-shadow:0 6px 26px #0007;max-width:96vw;flex-wrap:wrap}
.pickbar b{margin-right:8px}
.dock{position:fixed;z-index:2147482900;right:16px;bottom:16px;display:flex;gap:4px;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:6px;box-shadow:0 6px 26px #0006}
.menu{position:fixed;z-index:2147483500;min-width:170px;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:7px;padding:4px;box-shadow:0 8px 28px #0008;display:flex;flex-direction:column;max-width:min(420px,calc(100vw - 12px));max-height:calc(100vh - 12px);overflow:auto;user-select:none}
.menu>*{flex:none}.menu hr{border:0;border-top:1px solid var(--line);margin:4px 0;width:100%}
.menu span{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis}.menu svg{flex:none;opacity:.75}.menu kbd{font:inherit;color:var(--dim);padding-left:14px}
.menu .ask{margin:5px 9px 7px;max-width:240px;color:var(--dim);line-height:1.6}
.ghost{position:fixed;left:0;top:0;z-index:2147483600;pointer-events:none;display:flex;gap:8px;align-items:center;max-width:240px;padding:4px 10px 4px 5px;background:var(--acc);color:var(--on);border-radius:6px;box-shadow:0 4px 16px #0007;white-space:nowrap}.ghost.no{background:var(--ctl2);color:var(--fg)}.ghost img{width:40px;height:40px;object-fit:cover;border-radius:3px;margin:0 0 0 0}
.dragging,.dragging *{cursor:grabbing!important;user-select:none}
.menu button,.menu a{height:28px;justify-content:flex-start;background:none;border-radius:4px;padding:0 9px;color:inherit;display:flex;align-items:center;gap:7px}.menu button:hover,.menu a:hover,.menu .on{background:var(--ctl2);text-decoration:none}

/* ---- 看图器：固定深色，图片才是主角 ---- */
.vw a:not([class]){color:color-mix(in srgb,var(--acc) 55%,#fff)}
.vw{--bg:#16171c;--fg:#e8e9ee;position:fixed;inset:0;z-index:2147483200;background:#0d0e12f5;color:var(--fg);display:grid;grid-template-columns:minmax(0,1fr) auto;
 --ctl:#ffffff17;--ctl2:#ffffff2b;--line:#ffffff24;--dim:#a4a7b3;--t-artist:#ff8a8b;--t-copyright:#c797ff;--t-character:#4fd268;--t-species:#ffa06b;--t-general:#e8e9ee;--t-meta:#ead084}
.vw .stage{position:relative;overflow:hidden;touch-action:none;user-select:none}
.vw .pic{position:absolute;left:0;top:0;transform-origin:0 0;cursor:grab;max-width:none;display:block}
.vw .pic.drag{cursor:grabbing}
.vw .nav{position:absolute;top:0;bottom:var(--ctl,0);width:13%;min-width:52px;background:none;border-radius:0;height:auto;color:#fff;opacity:0}
.vw .nav:hover,.vw .nav:focus-visible{opacity:.85;background:linear-gradient(90deg,#0007,transparent)}.vw .nav.next{right:0}.vw .nav.next:hover{background:linear-gradient(-90deg,#0007,transparent)}.vw .nav.prev{left:0}
.vw .hud{position:absolute;left:12px;top:10px;display:flex;gap:8px;align-items:center;font-size:12px;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none}
.vw .tools{position:absolute;right:10px;top:8px;display:flex;gap:3px;background:#0008;border-radius:7px;padding:3px}
.vw .tools button{width:30px;height:28px;padding:0;background:none}.vw .tools button:hover{background:#fff3}
.vw .pile{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);display:flex;gap:6px;max-width:calc(100% - 16px);overflow:auto hidden;padding:4px;border-radius:9px;background:#0009;touch-action:pan-x}
.vw .pile button{position:relative;flex:none;width:64px;height:64px;padding:0;border:2px solid transparent;overflow:hidden;background:#fff2;opacity:.65}.vw .pile button:hover{opacity:1}.vw .pile button[aria-pressed=true]{border-color:var(--acc);opacity:1}
.vw .pile img{width:100%;height:100%;object-fit:cover}.vw .pile .blur{filter:blur(8px)}.vw .pile span{position:absolute;left:0;right:0;bottom:0;background:#000a;color:#fff;font-size:10px;line-height:14px}
.vw .side{width:300px;background:var(--bg);overflow:auto;padding:12px 12px 30px;border-left:1px solid var(--line)}
@media(min-width:761px){.vw.flip{grid-template-columns:auto minmax(0,1fr)}.vw.flip>*{grid-row:1}.vw.flip .stage{grid-column:2}.vw.flip .side{grid-column:1;border-left:0;border-right:1px solid var(--line)}}
.vw .side h3{margin:0 0 8px;font-size:14px;font-weight:600;display:flex;gap:8px;align-items:center}.vw .side h3 button{flex:none;width:30px;height:26px;margin:-3px 0 -3px auto;padding:0;background:none;color:var(--dim)}.vw .side h3 button:hover{background:var(--ctl2);color:var(--fg)}
.vw .kv{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:12px;margin:8px 0 10px}.vw .kv dt{color:var(--dim)}.vw .kv dd{margin:0;overflow-wrap:anywhere}
.vw .acts{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:8px 0}
.vw .nt{position:absolute;border:1px solid #fff9;background:#fff3;cursor:help}
.vw .nt:hover{background:#fff5;z-index:2}
.vw .nt span{display:none;position:absolute;left:0;top:calc(100% + 3px);background:#fffff0;color:#111;padding:5px 9px;border-radius:4px;width:max-content;max-width:300px;font-size:14px;white-space:pre-wrap;line-height:1.45}.vw .nt:hover span{display:block}
.found{font-size:12px;line-height:1.7}
@media(max-width:760px){.vw{grid-template-columns:1fr}.vw .side{position:absolute;right:0;top:46px;bottom:0;max-width:84vw;border-top:1px solid var(--line);border-top-left-radius:9px}.vw.flip .side{right:auto;left:0;border-left:0;border-right:1px solid var(--line);border-radius:0 9px 0 0}}
@media(max-width:760px){.pill{left:8px;bottom:74px}.pickbar{width:max-content;padding:7px 9px}.pickbar b{margin-right:2px}}
/* 触屏没有悬停：操作按钮常显，按钮加大 */
@media(hover:none){.card .ov{opacity:1}.card .ov :is(button,a){width:34px;height:32px;flex:0 1 34px}.card .ov span{flex:0 9999 auto}.panel{--h:32px}.tg .pin{opacity:1}.panel .tg{line-height:30px}.panel .tg button{width:28px;height:30px}.bar button,.pickbar button{min-height:32px}.vw .nav{display:none}}
@media(prefers-reduced-motion:reduce){.spin{animation-duration:3s}}
`;
  BM.RC = { g: '#46b36b', s: '#d8b02c', q: '#e07f2f', e: '#d9443f' };

  // 有的浏览器不让脚本用构造样式表，退回普通 <style>。
  const sheets = new Map();
  BM.addCss = (root, css) => {
    try {
      let s = sheets.get(css);
      if (!s) { s = new CSSStyleSheet(); s.replaceSync(css); sheets.set(css, s); }
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, s];
      if (root.adoptedStyleSheets.length) return;
    } catch {}
    (root.head || root.documentElement || root).append(BM.h('style', {}, css));
  };
  BM.shadow = (host) => {
    const root = host.attachShadow({ mode: 'open' });
    BM.addCss(root, BM.CSS);
    host.dataset.bm = '';
    // 在面板里打字时，别触发站点自己的快捷键。
    for (const t of ['keydown', 'keyup', 'keypress']) host.addEventListener(t, (e) => e.stopPropagation());
    BM.paint(host);
    return root;
  };

  // ---------- 取站点配色 ----------
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const hosts = new Set(), TYPED = ['t-artist', 't-copyright', 't-character', 't-species', 't-general', 't-meta'];
  let theme = { bg: '#1e1e2c', fg: '#d6d8e4', acc: '#3b9ce8', on: '#fff', dark: true };
  BM.paint = (host) => {
    hosts.add(host);
    for (const k of ['bg', 'fg', 'acc', 'on', 'font', 'fs', 'r', ...TYPED]) theme[k] ? host.style.setProperty(`--${k}`, theme[k]) : host.style.removeProperty(`--${k}`);
    host.toggleAttribute('data-dark', theme.dark);
  };
  BM.setTheme = (t) => { theme = { ...theme, ...t }; for (const h of hosts) h.isConnected || h.parentNode ? BM.paint(h) : hosts.delete(h); };
  // 字体、字号、圆角和各类标签的颜色，照着站点的侧栏来。颜色的量法：往它的标签列表里放一个假标签，读完就拿走。
  const readSide = (doc) => {
    const out = {}, list = doc.querySelector('#tag-sidebar, #tag-list, .tag-list, #tag-box'), box = doc.querySelector('input[name=tags], #tags, #tags-search');
    const cs = getComputedStyle(list?.querySelector('li') || list || doc.body), px = parseFloat(cs.fontSize);
    // 站点写的通用字体（sans-serif）后面再接中文字体就轮不到了，先去掉。
    const font = cs.fontFamily.split(',').map((x) => x.trim()).filter((x) => x && !/^(ui-)?(sans-serif|serif|system-ui|monospace)$/.test(x)).join(', ');
    out.font = `${font ? font + ', ' : ''}"Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif`;
    out.fs = `${Math.min(14, Math.max(12, px || 13))}px`;
    if (box) out.r = `${Math.min(6, parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0)}px`;
    for (const k of TYPED) out[k] = '';
    if (!list) return out;
    const ul = list.matches('ul') ? list : list.querySelector('ul') || list;
    const look = (cls) => { const li = BM.h('li', { class: cls }, BM.h('a', { href: '#', class: cls }, 'x')); ul.append(li); const c = getComputedStyle(li.firstChild).color; BM.drop(li); return c; };
    const base = (out['t-general'] = look('tag-type-general tag-type-0'));
    // 有的站（Safebooru.org）所有标签一个色，那就保留自己的配色，好歹分得清。
    for (const [k, cls] of [['artist', 'tag-type-artist tag-type-1'], ['copyright', 'tag-type-copyright tag-type-3'], ['character', 'tag-type-character tag-type-4'], ['species', 'tag-type-species'], ['meta', 'tag-type-metadata']]) { const c = look(cls); if (c !== base) out[`t-${k}`] = c; }
    return out;
  };
  BM.readTheme = (doc) => {
    let bg = null;
    for (const el of [doc.body, doc.documentElement]) {
      const c = rgb(getComputedStyle(el).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) { bg = c.slice(0, 3); break; }
    }
    bg ||= [255, 255, 255];
    const dark = lum(bg) < 0.45;
    let fg = rgb(getComputedStyle(doc.body).color).slice(0, 3);
    if (Math.abs(lum(fg) - lum(bg)) < 0.4) fg = dark ? [225, 227, 235] : [34, 36, 42];
    const link = [...doc.querySelectorAll('nav a, #navbar a, #main-menu a, .sidebar a, aside a, a')].find((a) => a.offsetParent && !a.closest('[data-bm]'));
    let acc = link ? rgb(getComputedStyle(link).color).slice(0, 3) : [59, 156, 232];
    if (Math.abs(lum(acc) - lum(bg)) < 0.18 || Math.max(...acc) - Math.min(...acc) < 30) acc = dark ? [77, 163, 236] : [20, 104, 190];
    const s = (c) => `rgb(${c.join(',')})`;
    return { bg: s(bg), fg: s(fg), acc: s(acc), on: lum(acc) > 0.55 ? '#14151a' : '#fff', dark, ...readSide(doc) };
  };
})();

// ===== local.js =====
// 本地数据：收藏、看过的记录、中文名缓存。关注在 subs.js。
(() => {
  const BM = NS.BM, DAN = BM.SITES[0], { store } = BM;
  const pageOf = async (site, state) => { const src = new BM.SiteSource(site, BM.http), plan = await src.plan(state); return { src, plan, r: await src.page(plan, 1) }; };

  // 看过的记录：每张图只占一个字符，所以不设上限。图的编号每 32768 个分一块，在块里的位置换成一个字符，存进这一块的字符串。
  // 看一张只改一小块，打开页面也只读用得到的几块。字符取 U+3400 往后这一段，存取和导出都不会走样。
  const SPAN = 32768, FROM = 0x3400;
  const cell = (site, id) => [`seen:${site}:${Math.floor(id / SPAN)}`, String.fromCharCode(FROM + (id % SPAN))];
  const addSeen = (key, chars) => store.update(key, '', (s) => { let out = s; for (const c of chars) if (!out.includes(c)) out += c; return out; });
  // 这些图里哪些看过，返回图的 key。
  BM.seenAmong = (posts) => {
    const at = posts.map((p) => cell(p.site, p.id)), got = BM.kv.get([...new Set(at.map((x) => x[0]))]);
    return posts.filter((p, i) => got[at[i][0]]?.includes(at[i][1])).map((p) => p.key);
  };
  // 并入备份里的记录。
  BM.mergeSeen = (data) => {
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string') { addSeen(k, v); continue; }
      const by = {}; // 0.3.1 以前：一个站一份编号列表
      for (const id of v) { const [key, c] = cell(k.slice(5), +id); by[key] = (by[key] || '') + c; }
      for (const key in by) addSeen(key, by[key]);
    }
  };
  // 旧格式转成新格式，每次打开顺带看一眼。
  BM.fixSeen = () => {
    const old = GM_listValues().filter((k) => k.startsWith('seen:') && Array.isArray(GM_getValue(k)));
    if (!old.length) return;
    BM.mergeSeen(BM.kv.get(old));
    BM.kv.remove(old);
  };

  // ---------- 观看历史 ----------
  // 一张图一条，只存认得出它的几样：缩略图、画师、角色、作品。大图点开时再去原站取，所以很省地方。
  const MAX = 5000;
  const pack = (p, t) => {
    const thumbs = [...p.thumbs].sort((a, b) => (a.w || 0) - (b.w || 0)), th = thumbs.filter((x) => (x.w || 0) <= 400).pop() || thumbs[0] || { url: '', w: 0 };
    const base = BM.siteOf(p.site)?.base || '', by = (k, n) => (p.byType?.[k] || []).filter((x) => !/^tagme/.test(x)).slice(0, n);
    return [t, th.url, th.w || 0, p.rating || '', p.ext || '', p.w || 0, p.h || 0, base && p.url?.startsWith(base) ? p.url.slice(base.length) : p.url || '', by('artist', 2), by('character', 4), by('copyright', 3)];
  };
  BM.viewPost = (key, [t, thumb, tw, rating, ext, w, h, url, artist, character, copyright]) => {
    const cut = key.lastIndexOf(':'), site = key.slice(2, cut), id = key.slice(cut + 1);
    const names = [...new Set([...artist, ...character, ...copyright])];
    return BM.makePost({
      site, id: +id || id, rating, ext, w, h, url: /^\//.test(url) ? (BM.siteOf(site)?.base || `https://${site}`) + url : url, byType: { artist, character, copyright }, tags: names, names,
      thumbs: [{ url: thumb, w: tw }], guess: /\/thumbnails\/.*thumbnail_/.test(thumb) ? thumb.replace('/thumbnails/', '/samples/').replace('thumbnail_', 'sample_') : '', partial: true, savedAt: t, seenAt: t,
    });
  };
  // 超出上限时该丢掉的：最早看的那些。
  BM.staleViews = (all) => Object.keys(all).sort((a, b) => all[b][0] - all[a][0]).slice(MAX);

  // 清空也要同步出去，所以记下时间。
  BM.clearSeen = () => { BM.kv.remove(GM_listValues().filter((k) => /^(seen|v):/.test(k))); BM.store.set('clearSeen', Date.now()); };
  BM.clearHistory = () => { BM.kv.remove('history'); BM.store.set('clearHistory', Date.now()); };

  const starred = () => BM.kv.get(GM_listValues().filter((k) => k.startsWith('c:')));
  BM.allStars = () => Object.values(starred()).map((p) => BM.makePost({ ...p }));
  BM.starKeys = (test) => Object.entries(starred()).filter(([, p]) => test(p)).map(([k]) => k.slice(2));

  BM.act = {
    seen: (site, id) => addSeen(...cell(site, id)),
    // 记进观看历史。看过的再看一次，时间更新成现在。
    view(p) {
      const key = `v:${p.site}:${p.id}`, old = GM_getValue(key), x = pack(p, Date.now());
      if (old?.[1] && (!x[1] || x[2] > 400)) { x[1] = old[1]; x[2] = old[2]; } // 单图页给的是大图，已经有小的就用小的
      BM.kv.set({ [key]: x });
      if (old) return;
      const keys = GM_listValues().filter((k) => k.startsWith('v:'));
      if (keys.length > MAX + 100) BM.kv.remove(BM.staleViews(BM.kv.get(keys)));
    },
    // 取消收藏时返回删掉的记录，撤销时原样放回去（unstarred），分组和收藏时间都不变。
    star(add, posts) {
      if (add) return void BM.kv.set(Object.fromEntries(posts.map((p) => { const k = `c:${p.site}:${p.id}`; return [k, { ...p, up: GM_getValue(k)?.up || p.up, savedAt: Date.now() }]; }))); // 已经收藏过的，留在原来的分组里
      const keys = posts.map((p) => `c:${p.site}:${p.id}`), old = BM.kv.get(keys);
      BM.kv.remove(keys);
      return old;
    },
    unstarred: (old) => BM.kv.set(old),
    // 收藏的图放进分组 up，空的就是移出分组。记下时间，几台电脑同步时后挪的算数；这台时钟慢了也要比上一次晚。
    moveStars(keys, up) {
      const got = BM.kv.get(keys.map((k) => `c:${k}`)), now = Date.now();
      for (const k in got) { const p = got[k]; got[k] = { ...p, up, movedAt: Math.max(now, (p.movedAt || 0) + 1, (p.savedAt || 0) + 1) }; if (!up) delete got[k].up; }
      BM.kv.set(got);
    },
    zhSuggest: (q) => BM.engines.danbooru.suggest(DAN, q, BM.http),
    async md5(host, md5) {
      const { r } = await pageOf(BM.siteOf(host), { ...BM.emptyState(), tags: [`md5:${md5}`] });
      return r.posts.slice(0, 2).map((p) => ({ url: p.url, tags: p.tags.length }));
    },

    // 查标签中文名：先看缓存，再问 Danbooru 百科。在 donmai.us 的页面上直接问本站，带着登录状态。
    async translate(tags) {
      const cache = await store.get('trCache', {}), miss = tags.filter((t) => !(t in cache));
      if (miss.length && Date.now() > (await store.get('trPause', 0))) {
        try {
          const got = await BM.fetchWikiZh(/\.donmai\.us$/.test(location.host) ? location.origin : DAN.base, miss, BM.http);
          Object.assign(cache, got);
          store.update('trCache', {}, (old) => { const n = { ...old, ...got }, k = Object.keys(n); return k.length > 8000 ? Object.fromEntries(k.slice(-6000).map((x) => [x, n[x]])) : n; });
        } catch { store.set('trPause', Date.now() + 30 * 60e3); } // 连不上就歇半小时，不反复撞
      }
      return Object.fromEntries(tags.filter((t) => t in cache).map((t) => [t, cache[t]]));
    },
  };
})();

// ===== fav.js =====
// 站内收藏：跟着收藏一起加、一起取消。只有正开着图所在的那个站时才办得到：要用那个站页面上的登录状态和令牌。
(() => {
  const BM = NS.BM;
  const want = new Map(); // 每张图最后一次是哪一批要的。排着队又改了主意，前一批里的就不用发了
  let line = Promise.resolve(), left = 0, last = 0;

  BM.favSite = () => {
    const s = BM.settings.siteFav && BM.siteOf(location.host);
    return s && BM.engineOf(s).favorite ? { ...s, base: location.origin } : null;
  };
  const one = async (site, p, on) => {
    const e = BM.engineOf(site);
    for (let i = 0; ; i++) {
      await BM.sleep(Math.max(0, last + e.favGap - Date.now()));
      last = Date.now();
      try { return await e.favorite(site, p.id, on); } catch (err) {
        if (!err.busy || i > 3) throw err;
        await BM.sleep(BM.favWait);
      }
    }
  };
  BM.favWait = 8000; // 站点嫌太快时等多久再试。Danbooru 新账号每分钟只让收藏 8 张
  // 一张一张排队发。没有能办的返回 null；办完返回 {login, fail, why}：login 是没登录，剩下的就不试了。
  BM.sendFav = (posts, on) => {
    const site = BM.favSite(), list = site ? posts.filter((p) => p.site === site.host) : [];
    if (!list.length) return Promise.resolve(null);
    const mine = {}, out = { site, login: false, fail: 0, why: '' };
    for (const p of list) want.set(p.key, mine);
    left += list.length;
    const job = line.then(async () => {
      for (const p of list) {
        if (want.get(p.key) === mine) {
          if (!out.login) try { await one(site, p, on); } catch (e) { if (e.login) out.login = true; else { out.fail++; out.why ||= e.message; } }
          if (want.get(p.key) === mine) want.delete(p.key);
        }
        left--;
      }
      return out;
    });
    line = job;
    return job;
  };
  // 只剩一张时已经发出去了，关掉网页也会送到；还排着的会丢，拦一下。
  globalThis.addEventListener?.('beforeunload', (e) => { if (left > 1) e.preventDefault(); });
})();

// ===== subs.js =====
// 关注：画师、作品、角色或一组搜索条件，它们的作品在关注页合成一面图墙。
// 名单存在 subs；每个关注最近的几张图存在 f:<id>，打开关注页时先用它们铺第一屏。
(() => {
  const BM = NS.BM, { store } = BM;
  const KEEP = 20; // 每个关注存多少张：油猴每开一页都会载入全部存储，不能多放
  const FOLLOWABLE = ['artist', 'copyright', 'character'];

  // ---------- 名单 ----------
  // 标签行要同步知道"关注了没有"，所以在内存里留一份，读写都走这里。
  let list = null;
  const fns = new Set(), emit = () => { for (const f of fns) f(list); };
  BM.subList = () => (list ||= (typeof GM_getValue === 'function' && GM_getValue('subs')) || []);
  BM.onSubs = (fn) => { fns.add(fn); fn(BM.subList()); };
  store.on('subs', (v) => { list = v || []; emit(); });
  // 只留用得着的几项；以前记的新图之类顺手清掉。
  const slim = ({ id, host, name, type, state, up, pos, at = 0, err = '' }) => ({ id, host, name, type, state, ...(up ? { up } : {}), ...(pos != null ? { pos } : {}), at, err });
  const write = (fn) => { list = store.update('subs', [], (l) => fn(l).map(slim)); emit(); return list; };

  // 换成同步来的名单：还在的保留更新时间，不在了的连存下的图一起清掉。
  BM.putSubs = (next) => {
    const gone = BM.subList().filter((s) => !next.some((x) => x.id === s.id));
    write((l) => next.map((s) => { const { at, err } = l.find((x) => x.id === s.id) || {}; return { ...s, at, err }; }));
    BM.kv.remove(gone.map((s) => `f:${s.id}`));
  };

  // 把一组条件说成人话
  BM.describe = (s) => {
    const bits = s.tags.map((t) => { const n = t.replace(/^[-~]/, ''); return (t[0] === '-' ? '排除 ' : '') + (BM.tr(n) || n.replace(/_/g, ' ')); });
    if (s.ratings.length) bits.push('分级 ' + s.ratings.join('').toUpperCase());
    if (s.order) bits.push({ score: '按评分', fav: '按收藏', rank: '热度', random: '随机', comment: '按评论', updated: '按更新', mpixels: '按像素', filesize: '按大小', oldest: '最早收藏' }[s.order]);
    if (s.score) bits.push('评分 ' + s.score); if (s.fav) bits.push('收藏 ' + s.fav);
    if (s.ageN) bits.push(`近 ${s.ageN}${{ d: '天', w: '周', m: '月', y: '年' }[s.ageU]}`);
    if (s.orient) bits.push({ land: '横图', port: '竖图', square: '方图' }[s.orient]);
    if (s.hires) bits.push('大图');
    if (s.media.length) bits.push('仅' + s.media.map((k) => ({ still: '静图', gif: '动图', video: '视频' }[k])).join('、'));
    if (s.minW) bits.push(`宽 ≥ ${s.minW}`); if (s.minH) bits.push(`高 ≥ ${s.minH}`);
    if (s.excl.length) bits.push('排除 ' + s.excl.map((k) => BM.EXCL[k]?.name).join('、'));
    return bits.join('，') || '全部图片';
  };

  // 关注页按时间排，搜索里的排序和时间范围用不上，去掉。
  BM.subState = (state) => { const { order, ageN, ageU, ...rest } = BM.compact(state); return rest; };
  BM.canFollow = (type) => FOLLOWABLE.includes(type);
  BM.subType = (s) => s.type || (s.state.tags?.length === 1 && BM.canFollow(BM.typeOf(s.state.tags[0])) ? BM.typeOf(s.state.tags[0]) : 'search');
  // 名单和图上显示的名字；关注单个标签时，附带的筛选另外写。
  const tagOf = (s) => (BM.subType(s) !== 'search' && s.state.tags.length === 1 ? s.state.tags[0] : '');
  BM.subName = (s) => { const t = tagOf(s); return t ? BM.tr(t) || t.replace(/_/g, ' ') : s.name; };
  BM.subExtra = (s) => (tagOf(s) && Object.keys(s.state).length > 1 ? BM.describe(BM.expand({ ...s.state, tags: [] })) : '');
  BM.subOf = (host, tag) => BM.subList().find((s) => s.host === host && s.state.tags?.length === 1 && s.state.tags[0] === tag);

  // ---------- 关注页的图源 ----------
  // 上传时间。Gelbooru 的列表不给日期，但编号是按时间递增的，照这张表推算（只用来排序，不显示）。
  const GEL = [[0, '2007-06-01'], [1e6, '2010-12-11'], [2e6, '2013-09-14'], [3e6, '2016-01-04'], [4e6, '2017-12-04'], [5e6, '2019-11-15'], [6e6, '2021-04-02'], [7e6, '2022-03-04'], [8e6, '2022-12-06'], [9e6, '2023-09-13'], [10e6, '2024-05-04'], [11e6, '2024-11-15'], [12e6, '2025-05-26'], [13e6, '2025-11-22'], [14e6, '2026-05-04'], [15e6, '2026-09-30'], [15540842, '2026-12-23']].map(([id, d]) => [id, Date.parse(d)]);
  BM.whenOf = (p) => {
    if (p.created) return p.created;
    if (p.site !== 'gelbooru.com' || !+p.id) return p.savedAt || 0;
    let k = GEL.findIndex(([id]) => id > +p.id);
    if (k < 1) k = GEL.length - 1; // 比表里最新的还新：按最后一段的速度往后推
    const [a, x] = GEL[k - 1], [b, y] = GEL[k];
    return Math.min(Date.now(), x + ((+p.id - a) / (b - a)) * (y - x));
  };
  const keyOf = (p) => p.md5 || `${p.site}:${p.id}`;

  // 平时显示所有关注的全部作品，按时间排，新的在前。每个关注是一条流，先出存下的，出完了再去原站一页一页接着翻，所以打开时不用等。
  // 只看一个时直接翻原站，筛选也交给原站。live() 返回正在看的那些关注。
  const SIZE = 40;
  BM.FeedSource = class extends BM.LocalSource {
    constructor(live, get) { super(async () => [], get); this.live = live; }
    kept(s) { const k = `f:${s.id}`; return (BM.kv.get([k])[k] || []).map((p) => Object.assign(BM.makePost({ ...p }), { from: BM.subName(s) })); }
    site(s) { return new BM.SiteSource(BM.siteOf(s.host), this.get); }
    supports() {
      const l = this.live();
      return l.length === 1 ? this.site(l[0]).supports() : l.length ? { ...super.supports(), orders: {} } : super.supports(); // 几条流合在一起，只能按时间排
    }
    async plan(state) {
      const l = this.live();
      if (l.length === 1) return this.planOne(l[0], state);
      const p = await super.plan(state);
      return l.length ? { ...p, key: 'all', subs: l } : p;
    }
    page(plan, n, signal) { return plan.src ? this.pageOne(plan, n, signal) : plan.subs ? this.pageAll(plan, n, signal) : super.page(plan, n); }

    async planOne(s, state) {
      const src = this.site(s), own = BM.expand(s.state), more = BM.compact(state), both = (k) => [...new Set([...own[k], ...(more[k] || [])])];
      const plan = await src.plan(BM.expand({ ...s.state, ...more, tags: both('tags'), excl: both('excl') }));
      return { ...plan, key: `${s.id}|${plan.key}`, src, sub: s, test: BM.makeFilter({ ...own, tags: [] }, { localTags: [], blacklist: [] }) };
    }
    async pageOne(plan, n, signal) {
      const { sub } = plan, from = BM.subName(sub);
      try {
        const r = await plan.src.page(plan, n, signal);
        return { ...r, posts: r.posts.filter((p) => !plan.test(p)).map((p) => Object.assign(p, { from })) };
      } catch (e) {
        const kept = n === 1 && e.name !== 'AbortError' ? this.kept(sub) : [];
        if (!kept.length) throw e;
        return { posts: kept, more: false, errors: [`${e.message}。当前显示已缓存的 ${kept.length} 张`] };
      }
    }

    async pageAll(plan, n, signal) {
      if (!plan.flows || n <= plan.at) {
        plan.at = 0; plan.seen = new Map();
        plan.flows = plan.subs.map((sub) => { const f = { sub, src: this.site(sub), n: 0, done: false, last: Date.now(), ids: new Set(), buf: [] }; this.put(f, this.kept(sub)); return f; });
      }
      let r;
      do { r = await this.next(plan, signal); plan.at++; } while (plan.at < n && r.more); // 直接跳到第 n 页时，前面的也得排一遍
      return r;
    }
    // 把一批图排进这条流
    put(f, posts) {
      const from = BM.subName(f.sub);
      for (const p of posts) {
        if (f.ids.has(p.id)) continue;
        f.ids.add(p.id);
        f.last = BM.whenOf(p) || f.last - 6e4; // 没有日期就紧跟在前一张后面
        f.buf.push([f.last, Object.assign(p, { from })]);
      }
      f.buf.sort((a, b) => b[0] - a[0]);
    }
    async fill(f, plan, signal, errors) {
      try {
        f.plan ||= await f.src.plan(BM.expand(f.sub.state));
        const r = await f.src.page(f.plan, f.n + 1, signal), test = BM.makeFilter(BM.expand(f.sub.state), { localTags: f.plan.local, blacklist: [] });
        f.n++;
        f.done = !r.more;
        this.put(f, r.posts.filter((p) => !test(p)));
      } catch (e) {
        if (signal?.aborted || e.name === 'AbortError') throw e;
        f.done = true;
        errors.add(`${BM.siteOf(f.sub.host).short}：${e.message}`); // 同一个站的几个关注一起出错，只说一次
      }
    }
    async next(plan, signal) {
      const posts = [], errors = new Set(), { flows, seen } = plan;
      while (posts.length < SIZE) {
        // 有一条流空了，就不知道下一张该轮到谁，得先补上。手里已经有一些图时先交出去，下次再补。
        const dry = flows.filter((f) => !f.buf.length && !f.done);
        if (dry.length) { if (posts.length >= 8) break; await Promise.all(dry.map((f) => this.fill(f, plan, signal, errors))); continue; }
        const f = flows.reduce((a, b) => (b.buf.length && (!a || b.buf[0][0] > a.buf[0][0]) ? b : a), null);
        if (!f) break;
        const p = f.buf.shift()[1], twin = seen.get(keyOf(p));
        if (!twin) { seen.set(keyOf(p), p); posts.push(p); continue; }
        if (twin.site !== p.site) (twin.twins ||= []).push(p);
      }
      return { posts, more: flows.some((f) => f.buf.length || !f.done), errors: [...errors] };
    }
  };

  // ---------- 动作 ----------
  Object.assign(BM.act, {
    follow({ host, name, state, type }) {
      const clean = BM.subState(state), id = `${host}|${JSON.stringify(clean)}`;
      if (BM.subList().some((s) => s.id === id)) throw new Error('已关注，无需重复添加');
      const s = { id, host, name, type, state: clean };
      write((l) => [...l, s]);
      return BM.act.refreshSub(s); // 先存下最近的几张，打开关注页时马上能看到
    },
    // 返回删掉的那一条，撤销时交给 refollow 原样放回去，分组、排序和存下的图都不变。
    unfollow(id) {
      const at = BM.subList().findIndex((s) => s.id === id), sub = BM.subList()[at], kept = BM.kv.get(`f:${id}`);
      write((l) => l.filter((s) => s.id !== id));
      BM.kv.remove(`f:${id}`);
      return { at, sub, kept };
    },
    refollow({ at, sub, kept }) {
      if (!sub || BM.subList().some((s) => s.id === sub.id)) return; // 已经又关注上了
      BM.kv.set(kept);
      write((l) => [...l.slice(0, at), sub, ...l.slice(at)]);
    },
    // 放进分组 up（空的就是移出分组），排在 sibs 的第 n 位；不写 n 就不排，按名字的顺序走。
    moveSub(id, up, sibs, n) {
      const set = n == null ? {} : BM.posAt(sibs, id, n);
      write((l) => l.map((s) => (s.id === id ? { ...s, up, pos: set[id] } : s.id in set ? { ...s, pos: set[s.id] } : s)));
    },
    liftSubs(from, up) { write((l) => l.map((s) => (s.up === from ? { ...s, up, pos: undefined } : s))); },
    async openSub(id) {
      const s = BM.subList().find((x) => x.id === id), src = new BM.SiteSource(BM.siteOf(s.host), BM.http), state = BM.expand(s.state);
      BM.openTab(src.url(state, await src.plan(state), 1));
    },
    // 重新存一遍最近的几张。返回和原来的一不一样。
    async refreshSub(s) {
      const site = BM.siteOf(s.host), key = `f:${s.id}`, at = Date.now();
      if (!site) return false;
      let err = '', changed = false;
      try {
        const state = BM.expand(s.state), src = new BM.SiteSource(site, BM.http), plan = await src.plan(state), r = await src.page(plan, 1);
        if (!BM.subList().some((x) => x.id === s.id)) return false; // 取的时候已经取消关注了
        const test = BM.makeFilter(state, { localTags: plan.local, blacklist: BM.parseBlacklist(BM.settings.blacklist) });
        const posts = r.posts.filter((p) => !test(p)).slice(0, KEEP), old = BM.kv.get([key])[key] || [], ids = (l) => l.map((p) => p.id).join();
        // 之前有图、这次一张都没有，多半是站点抽风，留着旧的。
        if (posts.length || !old.length) { changed = ids(posts) !== ids(old); BM.kv.set({ [key]: posts.map((p, i) => ({ ...BM.packPost(p), partial: p.partial, guess: p.guess, savedAt: BM.whenOf(p) || at - i * 6e4 })) }); }
      } catch (e) { err = e.message; }
      write((l) => l.map((x) => (x.id === s.id ? { ...x, at, err } : x)));
      return changed;
    },
    // 同一个站一个一个来，不同的站同时进行。返回有没有哪个变了。
    async refreshSubs(subs, onStep) {
      const by = new Map();
      let n = 0, changed = false;
      for (const s of subs) by.has(s.host) ? by.get(s.host).push(s) : by.set(s.host, [s]);
      await Promise.all([...by.values()].map(async (l) => { for (const s of l) {
        if (BM.subList().some((x) => x.id === s.id) && (await BM.act.refreshSub(s))) changed = true;
        onStep?.(++n, subs.length);
      } }));
      return changed;
    },
  });
})();

// ===== groups.js =====
// 分组：关注和收藏各有一套，可以一层套一层。
// 一个分组存 {id, name, up, pos}：up 是外面那层的编号，pos 决定同一层里谁在前。关注和收藏的图各自记着自己的 up。
(() => {
  const BM = NS.BM, { store } = BM, KEY = { subs: 'subGroups', stars: 'starGroups' };
  const cache = {}, fns = new Set(), emit = () => { for (const f of fns) f(); };
  BM.groupList = (kind) => (cache[kind] ||= (typeof GM_getValue === 'function' && GM_getValue(KEY[kind])) || []);
  BM.onGroups = (fn) => fns.add(fn);
  for (const kind in KEY) store.on(KEY[kind], (v) => { cache[kind] = v || []; emit(); });
  const tidy = ({ id, name, up, pos }) => ({ id, name, ...(up ? { up } : {}), ...(pos != null ? { pos } : {}) });
  const write = (kind, fn) => { cache[kind] = store.update(KEY[kind], [], (l) => fn(l).map(tidy)); emit(); };

  // 没排过的放在排过的后面；分不出先后时返回 0 或 NaN，后面接着按名字比。
  BM.byPos = (a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity);
  // 把 id 插到 sibs（已经排好、不含它自己）的第 n 位，返回要改的 {编号: pos}。一般只改它一个，两台电脑各排各的也不容易撞。
  BM.posAt = (sibs, id, n) => {
    const a = sibs[n - 1], b = sibs[n];
    if (!a || a.pos != null) {
      const p = b?.pos == null ? (a ? a.pos + 1 : 1) : a ? (a.pos + b.pos) / 2 : b.pos - 1;
      if (!a || b?.pos == null || Math.min(p - a.pos, b.pos - p) > 1e-6) return { [id]: p };
    }
    // 前面有没排过的，或者中间已经挤不下了：从头编一遍号
    const l = [...sibs.slice(0, n), { id }, ...sibs.slice(n).filter((x) => x.pos != null)];
    return Object.fromEntries(l.map((x, i) => [x.id, i + 1]));
  };

  // 看成一棵树。外层已经没了的（别的电脑删了），或者两台电脑各挪各的、绕成了圈的，都当作在最外面。
  BM.groupTree = (list) => {
    const by = new Map(list.map((g) => [g.id, g])), kids = new Map();
    const up = (id) => {
      const g = by.get(id), seen = [id];
      if (!by.has(g?.up)) return '';
      for (let x = g.up; by.has(x); x = by.get(x).up) {
        if (x === id) return seen.every((y) => id <= y) ? '' : g.up; // 圈里编号最小的那个放到外面，圈就断了
        if (seen.includes(x)) break;
        seen.push(x);
      }
      return g.up;
    };
    for (const g of list) { const k = up(g.id); kids.has(k) ? kids.get(k).push(g) : kids.set(k, [g]); }
    for (const l of kids.values()) l.sort((a, b) => BM.byPos(a, b) || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    const T = {
      size: list.length, up,
      has: (id) => by.has(id),
      name: (id) => by.get(id)?.name || '',
      kids: (id) => kids.get(id) || [],
      under: (id) => new Set([id, ...T.kids(id).flatMap((g) => [...T.under(g.id)])]), // 自己和里面所有层
      flat: (id = '', d = 0) => T.kids(id).flatMap((g) => [[g, d], ...T.flat(g.id, d + 1)]),
    };
    return T;
  };

  const tree = (kind) => BM.groupTree(BM.groupList(kind)), move = (set, id, up) => (g) => (g.id === id ? { ...g, up, pos: set[id] } : g.id in set ? { ...g, pos: set[g.id] } : g);
  Object.assign(BM.act, {
    groupAdd(kind, name, up = '') {
      const id = Math.random().toString(36).slice(2, 10), sibs = tree(kind).kids(up), set = BM.posAt(sibs, id, sibs.length);
      write(kind, (l) => [...l, { id, name }].map(move(set, id, up)));
      return id;
    },
    groupName(kind, id, name) { write(kind, (l) => l.map((g) => (g.id === id ? { ...g, name } : g))); },
    // 挪到 up 里面的第 n 位，不写 n 就放最后。不能放进自己里面。
    groupMove(kind, id, up, n = Infinity) {
      const T = tree(kind), sibs = T.kids(up).filter((g) => g.id !== id);
      if (T.under(id).has(up)) return false;
      write(kind, (l) => l.map(move(BM.posAt(sibs, id, Math.min(n, sibs.length)), id, up)));
      return true;
    },
    // 删掉分组，里面的东西挪到上一层。
    groupDrop(kind, id) {
      const T = tree(kind), up = T.up(id), inner = T.kids(id);
      if (kind === 'subs') BM.act.liftSubs(id, up); else BM.act.moveStars(BM.starKeys((p) => p.up === id), up);
      let last = Math.max(0, ...T.kids(up).map((g) => g.pos ?? 0));
      const pos = new Map(inner.map((g) => [g.id, ++last]));
      write(kind, (l) => l.filter((g) => g.id !== id).map((g) => (pos.has(g.id) ? { ...g, up, pos: pos.get(g.id) } : g)));
      return up;
    },
  });
})();

// ===== sync.js =====
// 自动同步：把数据存到自己的 GitHub 私有仓库，几台电脑之间合并。
// 云端每一类数据一个文件，哪份变了只传哪份。本机记着「上次同步完是什么样」（syncBase），拿它和本机、云端比，
// 就分得清一条记录是这边删的、那边删的，还是谁新加的。
(() => {
  const BM = NS.BM, { h } = BM, MIN = 6e4, DIR = 'booru-mate', V = 3;
  const get = (k, def) => { const v = GM_getValue(k); return v === undefined ? def : v; };
  const put = (k, v) => GM_setValue(k, v); // 同步自己写的不算「有改动」，所以不走 BM.store
  const sig = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
  const keysOf = (head) => GM_listValues().filter((k) => k.startsWith(head));
  const oops = (msg, more) => Object.assign(new Error(msg), more); // stop: 要用户处理，别再自动重试；clash: 云端刚被别的电脑改过

  // ---------- 合并 ----------
  // 两份名单合成一份。was 是上次同步完的样子：那时有、现在一边没了，就是那边删的；那时没有、现在有，就是新加的。
  // 同一条两边都改了：给了 twin 就两条都留，本机这条用 twin 换个名字；没给就听本机的。
  // 一边删了、另一边改了：一般留着改过的；firm 是删了就删了，免得取消了的关注因为另一台排过序又冒出来。
  const join = (was, mine, theirs, key, twin, firm) => {
    const map = (l) => new Map((l || []).map((x) => [key(x), x])), W = map(was), M = map(mine), T = map(theirs), out = [], both = [];
    for (const [k, t] of T) {
      const m = M.get(k), w = W.get(k);
      if (m === undefined) { if (w === undefined || (!firm && sig(w) !== sig(t))) out.push(t); continue; }
      const mineNew = w === undefined || sig(m) !== sig(w), theirsNew = w === undefined || sig(t) !== sig(w);
      if (twin && mineNew && theirsNew && sig(m) !== sig(t)) { out.push(t); both.push(m); } else out.push(w !== undefined && mineNew ? m : t);
    }
    for (const [k, m] of M) if (!T.has(k) && (!W.has(k) || (!firm && sig(W.get(k)) !== sig(m)))) out.push(m);
    for (const m of both) out.push(twin(m, out));
    return out;
  };
  // 「壁纸」已经有了就叫「壁纸（2）」
  const rename = (p, all) => {
    const has = new Set(all.map((x) => x.name)), base = p.name.replace(/（\d+）$/, '');
    let n = 2;
    while (has.has(`${base}（${n}）`)) n++;
    return { ...p, name: `${base}（${n}）` };
  };
  // 这几项设置里装着一串东西，拆开一条一条合，两边加的都留下。
  const lines = (v) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean), self = (x) => x;
  const SPLIT = {
    blacklist: [lines, (l) => l.join('\n')],
    pinned: [(v) => v || [], self],
    disabled: [(v) => Object.keys(v || {}), (l) => Object.fromEntries(l.map((k) => [k, true]))],
  };
  const joinSetting = (k, was, mine, theirs) => {
    const [cut, glue] = SPLIT[k], l = join(cut(was), cut(mine), cut(theirs), self), as = sig(l);
    return as === sig(cut(theirs)) ? theirs : as === sig(cut(mine)) ? mine : glue(l); // 内容没变就原样留着，空行之类的写法不动
  };
  // 面板里改黑名单时用：打字的时候同步取回了新的，保存时别把它们盖掉。
  BM.mergeBlacklist = (was, mine, theirs) => joinSetting('blacklist', was, mine, theirs);
  // 两串字符并在一起。云端的放前面，它已经包含本机的就原样返回，两台电脑不会来回改顺序。
  const union = (a = '', b = '') => {
    if (a === b || a.startsWith(b)) return a;
    if (b.startsWith(a)) return b;
    const have = new Set(a);
    return a + [...b].filter((c) => !have.has(c)).join('');
  };

  const LISTS = { subs: (x) => x.id, presets: (x) => x.name, hubSites: (x) => x, customSites: (x) => x.host, subGroups: (x) => x.id, starGroups: (x) => x.id }, PLAIN = Object.keys(LISTS).filter((k) => k !== 'subs');
  const LOCAL = ['creds', 'sticky', 'stickyState', 'cols', 'colsAt']; // 密钥不上传；「保持筛选」是这台电脑眼下的状态；列数看屏幕大小，各设备分别设置
  const drop = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !LOCAL.includes(k)));
  // 一条一个键的数据：收藏、观看历史。head 是键的开头，when 取时间，load 和 line 是云端一行的读和写，stale 挑出该丢掉的。
  const keyed = ({ file, head, when, load, line, stale }) => ({
    file, when, keys: new RegExp(`^${head}`),
    norm: (d) => Object.fromEntries((Array.isArray(d) ? d : []).map(load)),
    read: () => BM.kv.get(keysOf(head)),
    empty: (d) => !Object.keys(d).length,
    // 记下编号和时间的总和就够比了：又看了一次、挪了分组，都会更新时间。只记最晚的不行，时钟慢的电脑改了会看不出来
    keep: (d) => [...Object.keys(d), `@${Object.values(d).reduce((t, x) => (t + when(x)) % 1e15, 0)}`],
    same(was, d) { const now = this.keep(d), W = new Set(was); return now.length === W.size && now.every((k) => W.has(k)); },
    merge(was, mine, theirs) {
      const W = new Set(was || []), m = {};
      let up = false;
      for (const k in theirs) {
        const a = mine[k], b = theirs[k];
        if (!a && W.has(k)) { up = true; continue; } // 本机删掉了
        m[k] = a && when(a) > when(b) ? ((up = true), a) : b;
      }
      for (const k in mine) if (!(k in theirs) && !W.has(k)) { m[k] = mine[k]; up = true; }
      for (const k of stale?.(m) || []) { delete m[k]; if (k in theirs) up = true; }
      return { m, up };
    },
    write(m, mine) {
      for (const k in m) if (!mine[k] || when(mine[k]) !== when(m[k]) || mine[k].up !== m[k].up) put(k, m[k]); // 时间一样、分组不一样的，听云端的
      for (const k in mine) if (!(k in m)) GM_deleteValue(k);
    },
    text: (d) => `[\n${Object.entries(d).sort(([, a], [, b]) => when(a) - when(b)).map(([k, x]) => JSON.stringify(line(k, x))).join(',\n')}\n]`, // 一张一行，云端存历史版本时省地方
  });

  const PARTS = {
    main: {
      file: 'settings.json', keys: /^(settings|setAt|subs|presets|hubSites|customSites|subGroups|starGroups)$/,
      v: (d) => (d.subGroups.length || d.starGroups.length ? 3 : 1), // 0.3.4 和更早的脚本不认识分组，会把它弄丢，所以用上分组以后要它先更新
      norm: (d) => ({ settings: drop(d.settings), setAt: drop(d.setAt), ...Object.fromEntries(Object.keys(LISTS).map((k) => [k, d[k] || []])) }),
      read() { return this.norm({ ...BM.kv.get(['settings', 'setAt', ...PLAIN]), subs: BM.subList().map(({ at, err, ...s }) => s) }); },
      empty: (d) => !Object.keys(d.settings).length && !Object.keys(LISTS).some((k) => d[k].length),
      keep: (d) => d,
      same: (was, d) => sig(was) === sig(d),
      merge(was, mine, theirs) {
        // 设置一项一项比，后改的算数；都没记时间的（旧版本留下的）听云端的。没改过的项按默认值算。
        const at = (d, k) => (k in d.settings ? d.setAt[k] || 1 : 0), m = { settings: { ...theirs.settings }, setAt: { ...theirs.setAt } };
        for (const k in mine.settings) if (!(k in SPLIT) && at(mine, k) > at(theirs, k)) { m.settings[k] = mine.settings[k]; if (mine.setAt[k]) m.setAt[k] = mine.setAt[k]; }
        for (const k in SPLIT) {
          if (!(k in mine.settings) && !(k in theirs.settings)) continue;
          const of = (d) => (d && k in d.settings ? d.settings[k] : BM.DEFAULTS[k]), t = Math.max(mine.setAt[k] || 0, theirs.setAt[k] || 0);
          m.settings[k] = joinSetting(k, of(was), of(mine), of(theirs));
          if (t) m.setAt[k] = t;
        }
        for (const k in LISTS) m[k] = join(was?.[k], mine[k], theirs[k], LISTS[k], k === 'presets' && rename, /^sub|Groups$/.test(k));
        return { m, up: sig(m) !== sig(theirs) };
      },
      write(m, mine) {
        const cur = get('settings', {}), next = { ...cur, ...m.settings };
        put('setAt', { ...get('setAt', {}), ...m.setAt });
        if (sig(next) !== sig(cur)) { put('settings', next); BM.store.fire('settings', next); Object.assign(BM.settings, next); }
        if (sig(m.subs) !== sig(mine.subs)) BM.putSubs(m.subs);
        for (const k of PLAIN) if (sig(m[k]) !== sig(mine[k]) && (m[k].length || k !== 'hubSites')) {
          put(k, m[k]);
          if (k === 'customSites') BM.customSites = m[k];
          BM.store.fire(k, m[k]);
        }
      },
      text: (d) => JSON.stringify(d, null, 1),
    },
    stars: keyed({ file: 'stars.json', head: 'c:', when: (p) => Math.max(p.savedAt || 0, p.movedAt || 0), load: (p) => [`c:${p.site}:${p.id}`, p], line: (k, p) => p }),
    // 看过的记录和搜索历史各是各的，可以分别关掉。clearAt 是最后一次清空的时间，谁后清空听谁的。
    history: {
      file: 'history.json', v: 2, slow: true, keys: /^(history|clearHistory)$/,
      // 早先看过的记录也在这个文件里（那时格式是 1），取到了就挪到它自己的文件去。
      norm: (d) => ({ clearAt: d.clearAt || 0, history: d.history || [], ...(d.seen ? { old: { clearAt: d.clearAt || 0, seen: d.seen } } : {}) }),
      read() { return this.norm({ clearAt: get('clearHistory', get('clearAt', 0)), history: get('history', []) }); },
      empty: (d) => !d.clearAt && !d.history.length,
      keep: ({ clearAt, history }) => ({ clearAt, history }),
      same(was, d) { return sig(was) === sig(this.keep(d)); },
      merge(was, mine, theirs) {
        if (mine.clearAt !== theirs.clearAt) return mine.clearAt > theirs.clearAt ? { m: mine, up: true } : { m: this.keep(theirs), up: !!theirs.old };
        const key = (x) => JSON.stringify(x.tags || []), had = new Set((was?.history || []).map(key)), got = new Set();
        const history = [...mine.history.filter((x) => !had.has(key(x))), ...theirs.history].filter((x) => !got.has(key(x)) && got.add(key(x))).slice(0, 30);
        return { m: { clearAt: theirs.clearAt, history }, up: !!theirs.old || sig(history) !== sig(theirs.history) };
      },
      write(m, mine, theirs, cfg) {
        if (m.clearAt !== mine.clearAt) put('clearHistory', m.clearAt);
        if (sig(m.history) !== sig(mine.history)) put('history', m.history);
        if (!theirs.old || !cfg.seen) return;
        const p = PARTS.seen, now = p.read();
        p.write(p.merge(null, now, theirs.old).m, now);
        BM.touch(['seen:']);
      },
      text: (d) => JSON.stringify(d, null, 1),
    },
    seen: {
      file: 'seen.json', v: 2, slow: true, keys: /^(seen:|clearSeen$)/,
      norm: (d) => ({ clearAt: d.clearAt || 0, seen: d.seen || {} }),
      read() { return this.norm({ clearAt: get('clearSeen', get('clearAt', 0)), seen: Object.fromEntries(Object.entries(BM.kv.get(keysOf('seen:'))).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(5), v])) }); },
      empty: (d) => !d.clearAt && !Object.keys(d.seen).length,
      keep: (d) => ({ clearAt: d.clearAt, len: Object.fromEntries(Object.entries(d.seen).map(([k, v]) => [k, v.length])) }), // 只增不减，比长度就知道变没变
      same(was, d) { return sig(was) === sig(this.keep(d)); },
      merge(was, mine, theirs) {
        if (mine.clearAt !== theirs.clearAt) return mine.clearAt > theirs.clearAt ? { m: mine, up: true } : { m: theirs, up: false };
        const seen = { ...theirs.seen };
        for (const k in mine.seen) seen[k] = union(theirs.seen[k], mine.seen[k]);
        return { m: { clearAt: theirs.clearAt, seen }, up: Object.keys(seen).some((k) => seen[k] !== theirs.seen[k]) };
      },
      write(m, mine) {
        if (m.clearAt !== mine.clearAt) { // 别的电脑清空了：观看历史里那之前看的也一起清掉。只在这时清一次，以后导入的旧备份不受影响
          put('clearSeen', m.clearAt);
          for (const [k, x] of Object.entries(BM.kv.get(keysOf('v:')))) if (x[0] <= m.clearAt) GM_deleteValue(k);
        }
        for (const k in mine.seen) if (!(k in m.seen)) GM_deleteValue(`seen:${k}`);
        for (const k in m.seen) if (m.seen[k] !== mine.seen[k]) put(`seen:${k}`, m.seen[k]);
      },
      text: (d) => JSON.stringify(d, null, 1),
    },
    // 观看历史跟着「看过的记录」那个开关走
    views: { ...keyed({ file: 'views.json', head: 'v:', when: (x) => x[0], load: ([k, ...x]) => [`v:${k}`, x], line: (k, x) => [k.slice(2), ...x], stale: (m) => BM.staleViews(m) }), v: 2, slow: true, by: 'seen' },
  };
  // ---------- 导入备份 ----------
  // 和本机的合在一起：备份里多的加进来，本机多的留着。同一条两边都有时，收藏和观看历史留时间晚的，关注和分组留本机的；
  // 本机没放进分组、备份里放了的，照备份放进去。
  // 单项设置听备份的。返回各新加了几条。
  BM.mergeBackup = (d) => {
    const n = {}, set = {}, arr = (k) => (Array.isArray(d[k]) ? d[k] : []);
    const more = (k, id, ok) => { // 名单：只加本机没有的
      const mine = get(k, []), had = new Set(mine.map(id)), add = arr(k).filter((x) => x && id(x) && ok(x) && !had.has(id(x)) && had.add(id(x)));
      const put = new Map(k === 'subs' ? arr(k).filter((x) => x?.up).map((x) => [id(x), x]) : []), list = mine.map((x) => (!x.up && put.has(id(x)) ? { ...x, up: put.get(id(x)).up, pos: put.get(id(x)).pos } : x));
      if (add.length || sig(list) !== sig(mine)) set[k] = [...list, ...add];
      n[k] = add.length;
    };
    more('subs', LISTS.subs, (x) => x.host && x.state);
    more('subGroups', LISTS.subGroups, (x) => x.name);
    more('starGroups', LISTS.starGroups, (x) => x.name);
    more('customSites', LISTS.customSites, (x) => x.engine);
    if (arr('hubSites').length) set.hubSites = d.hubSites;
    // 预设同名但内容不同：两个都留，备份里的改名
    const plain = (x) => x.name.replace(/（\d+）$/, ''), mine = get('presets', []), all = [...mine];
    for (const p of arr('presets')) if (p?.name && p.state && !all.some((x) => plain(x) === plain(p) && sig(x.state) === sig(p.state))) all.push(all.some((x) => x.name === p.name) ? rename(p, all) : p);
    n.presets = all.length - mine.length;
    if (n.presets) set.presets = all;
    if (arr('history').length) { // 搜索历史没记时间，本机的排在前面
      const got = new Set();
      set.history = [...get('history', []), ...d.history].filter((x) => x && !got.has(sig(x.tags)) && got.add(sig(x.tags))).slice(0, 30);
    }
    for (const [name, head, ok] of [['stars', 'c:', (p) => p?.site && p.id && Array.isArray(p.tags)], ['views', 'v:', (x) => Array.isArray(x) && x.length > 10]]) {
      const { when } = PARTS[name];
      n[name] = 0;
      for (const k in d) {
        if (!k.startsWith(head) || !ok(d[k])) continue;
        const old = GM_getValue(k);
        if (!old || when(d[k]) > when(old)) set[k] = d[k];
        else if (d[k].up && !old.up) set[k] = { ...old, up: d[k].up, movedAt: Math.max(Date.now(), when(old) + 1) };
        n[name] += !old;
      }
    }
    const { subs, ...rest } = set;
    BM.kv.set(rest);
    if (subs) BM.putSubs(subs);
    if (set.customSites) BM.customSites = set.customSites;
    for (const k of PLAIN) if (set[k]) BM.store.fire(k, set[k]);
    BM.kv.remove(BM.staleViews(BM.kv.get(keysOf('v:'))));
    BM.mergeSeen(Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith('seen:'))));
    // 设置里的黑名单、常用标签、停用站点也是合并。本机还是默认的那几条不算本机加的。
    const next = {}, cur = { ...BM.DEFAULTS, ...get('settings', {}) };
    for (const [k, v] of Object.entries(d.settings || {})) {
      if (!(k in BM.DEFAULTS) || k === 'creds') continue;
      if (!SPLIT[k]) { next[k] = v; continue; }
      const [cut, glue] = SPLIT[k], theirs = cut(v), skip = new Set([...theirs, ...cut(BM.DEFAULTS[k])]), own = cut(cur[k]).filter((x) => !skip.has(x));
      next[k] = own.length ? glue([...theirs, ...own]) : v;
    }
    if (cur.colsAt && 'cols' in next && !('colsAt' in next)) next.colsAt = 0; // 旧备份没记宽度，别和本机的凑成一对
    if (Object.keys(next).length) BM.saveSettings(next);
    return n;
  };

  const wrapUp = (p, d) => `{"app":"booru-mate","v":${typeof p.v === 'function' ? p.v(d) : p.v || 1},"data":${p.text(d)}}\n`;
  const unwrap = (p, text) => {
    let d;
    try { d = JSON.parse(text); } catch {}
    if (d?.app !== 'booru-mate' || !d.data) throw oops(`云端文件 ${DIR}/${p.file} 无法解析，未作修改。删除该文件后重新同步，将以本机数据重建`, { stop: true });
    if (d.v > V) throw oops('云端数据由更高版本的脚本保存，请先更新本机脚本', { stop: true });
    return p.norm(d.data);
  };

  // ---------- 云端 ----------
  // list() 看有哪些文件和各自的版本，read() 取，write() 存（版本对不上说明别的电脑刚存过）。
  const b64 = (s) => { const u = new TextEncoder().encode(s); let out = ''; for (let i = 0; i < u.length; i += 0x8000) out += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(out); };
  const github = ({ repo, token }) => {
    const call = async (path, { headers, ...opt } = {}) => {
      const r = await BM.send(`https://api.github.com/repos/${repo}${path}`, { ...opt, headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token}`, ...headers } });
      if (r.status === 401) throw oops('GitHub 令牌无效或已过期，请重新生成', { stop: true });
      if (r.status === 429 || (r.status === 403 && /rate limit/i.test(r.body))) throw oops('GitHub 限制了请求频率，请稍后重试');
      if (r.status === 403) throw oops('令牌缺少该仓库的读写权限：Contents 须设为「Read and write」', { stop: true });
      if (r.status >= 500) throw oops(`GitHub 服务异常（${r.status}），请稍后重试`);
      return r;
    };
    const check = async () => {
      const r = await call('');
      if (!r.ok) throw oops(`找不到仓库 ${repo}，或令牌未获准访问该仓库`, { stop: true });
      if (!JSON.parse(r.body).private) throw oops('该仓库是公开仓库，数据将对所有人可见。请使用私有仓库', { stop: true });
    };
    return {
      check,
      async list() {
        const r = await call(`/contents/${DIR}`);
        if (r.status === 404) { await check(); return {}; } // 还没存过
        if (!r.ok) throw oops(`GitHub 返回 ${r.status}`);
        return Object.fromEntries([].concat(JSON.parse(r.body)).map((f) => [f.name, f.sha]));
      },
      async read(file, rev) {
        const r = await call(`/git/blobs/${rev}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
        if (!r.ok) throw oops(`从 GitHub 读取 ${file} 失败（${r.status}）`);
        return r.body;
      },
      async write(file, text, rev) {
        const r = await call(`/contents/${DIR}/${file}`, { method: 'PUT', data: JSON.stringify({ message: `同步 ${file}`, content: b64(text), ...(rev ? { sha: rev } : {}) }) });
        if (r.status === 409 || r.status === 422) throw oops('云端数据刚被其他设备更新，请稍后重试', { clash: true });
        if (r.status === 404) throw oops('令牌缺少该仓库的写入权限：Contents 须设为「Read and write」', { stop: true });
        if (!r.ok) throw oops(`写入 GitHub 失败（${r.status}）`);
        return JSON.parse(r.body).content.sha;
      },
    };
  };

  // ---------- 什么时候传 ----------
  const VER = typeof GM_info === 'object' ? GM_info.script?.version || '' : '';
  // 早先看过的记录和搜索历史合用一个开关 log
  const cfgOf = () => { const c = get('sync', null), both = c?.log !== false; return c && { repo: c.repo, token: c.token, seen: c.seen ?? both, history: c.history ?? both }; };
  const state = () => ({ at: 0, ok: 0, err: '', fails: 0, sent: {}, pushed: {}, ...get('syncState', {}) });
  const patch = (o) => put('syncState', { ...state(), ...o });
  BM.syncs = (name) => !!cfgOf()?.[name]; // 看过的记录、搜索历史有没有在同步
  const target = (c) => `github ${c.repo.toLowerCase()}`;
  const baseOf = (name, cfg) => { const b = get(`syncBase:${name}`, null); return b?.to === target(cfg) ? b : null; };
  const parts = (cfg) => Object.entries(PARTS).filter(([name, p]) => cfg[p.by || name] !== false);
  // 看过的记录和搜索历史变得最勤，收藏多了文件也大，这几种最多 10 分钟传一次。
  const wait = (name, st) => Date.now() - (st.pushed[name]?.at || 0) < (PARTS[name].slow || st.pushed[name]?.size > 5e5 ? 10 * MIN : 0);

  BM.touch = (keys) => { // 存东西的时候顺手记一笔：哪一份有改动
    if (!cfgOf()) return;
    for (const name in PARTS) if (keys.some((k) => PARTS[name].keys.test(k))) put(`syncMod:${name}`, Date.now() + Math.random());
  };
  const due = (leaving) => {
    const cfg = cfgOf(), st = state(), ago = Math.abs(Date.now() - st.at);
    if (!cfg) return false;
    if (st.stop) return st.by !== VER; // 停下来等用户处理；脚本更新过就再试一次
    if (st.err) return ago > Math.min(60, 5 * 2 ** (st.fails - 1)) * MIN; // 出错了就越等越久
    if (!leaving && ago > 10 * MIN) return true;
    return parts(cfg).some(([name, p]) => {
      const mod = get(`syncMod:${name}`, 0), base = baseOf(name, cfg);
      if (!mod || mod === st.sent[name] || (!leaving && Date.now() - mod < 45e3) || wait(name, st)) return false;
      if (!base || !p.same(base.data, p.read())) return true;
      patch({ sent: { ...state().sent, [name]: mod } }); // 改了又改回去，或者只是更新了缓存
      return false;
    });
  };

  // 几个标签页同时开着，只让一个来传。
  const ME = Math.random().toString(36).slice(2);
  const lock = async () => {
    const l = get('syncLock', null), now = Date.now();
    if (l && l.who !== ME && l.until > now && l.until < now + 4 * MIN) return false;
    put('syncLock', { who: ME, until: now + 3 * MIN });
    if (l?.who === ME || globalThis.document?.hidden) return true; // 续一下就行；页面正要关掉时也别等
    await BM.sleep(60); // 等一下，看有没有别的标签页同时来抢
    return get('syncLock', null)?.who === ME;
  };

  async function syncPart(name, p, cloud, revs, cfg, force) {
    for (let n = 0; ; n++) {
      const rev = revs[p.file], base = baseOf(name, cfg), hold = !force && wait(name, state());
      if (rev && rev === base?.prev && Date.now() - (state().pushed[name]?.at || 0) < 5 * MIN) return; // 刚传完，云端还没反应过来，给的是旧版本：别当成有人删了东西
      const save = (r, d, prev) => put(`syncBase:${name}`, { to: target(cfg), rev: r, prev, data: p.keep(d) }), done = (mod) => patch({ sent: { ...state().sent, [name]: mod } });
      let m, mod;
      if (rev && base?.rev === rev) { // 云端没动过
        m = p.read(); mod = get(`syncMod:${name}`, 0);
        if (p.same(base.data, m)) return done(mod);
      } else if (rev) {
        const theirs = unwrap(p, await cloud.read(p.file, rev)); // 从这句往下到存好为止都不等待，本机的改动插不进来
        const was = base?.next && p.same(base.next, theirs) ? base.next : base?.data; // 上次其实传上去了，只是页面关得快，没等到回音
        const mine = p.read(), r = p.merge(was, mine, theirs);
        p.write(r.m, mine, theirs, cfg); save(rev, theirs);
        m = r.m; mod = get(`syncMod:${name}`, 0);
        if (!r.up) return done(mod);
      } else { // 云端还没有这一份
        m = p.read(); mod = get(`syncMod:${name}`, 0);
        if (p.empty(m)) return done(mod);
      }
      if (hold) return;
      try {
        const text = wrapUp(p, m);
        put(`syncBase:${name}`, { ...(baseOf(name, cfg) || { to: target(cfg) }), next: p.keep(m) });
        const now = await cloud.write(p.file, text, rev);
        save(now, m, rev); done(mod);
        return patch({ pushed: { ...state().pushed, [name]: { at: Date.now(), size: text.length } } });
      } catch (e) {
        if (!e.clash || n >= 2) throw e;
        revs = await cloud.list(); // 别的电脑抢先存了：拿它的再合一次
      }
    }
  }
  let busy = null;
  // 返回 false 表示别的标签页正在同步。出错会记下来，也会抛出来。
  BM.syncNow = (force) => (busy ||= (async () => {
    const cfg = cfgOf();
    if (!cfg || !(await lock())) return false;
    try {
      const cloud = github(cfg), revs = await cloud.list();
      for (const [name, p] of parts(cfg)) { await lock(); await syncPart(name, p, cloud, revs, cfg, force); }
      patch({ at: Date.now(), ok: Date.now(), err: '', stop: false, fails: 0, told: false });
      return true;
    } catch (e) {
      patch({ at: Date.now(), err: e.message, stop: !!e.stop, by: VER, fails: state().fails + 1 });
      throw e;
    } finally { if (get('syncLock', null)?.who === ME) GM_deleteValue('syncLock'); }
  })().finally(() => (busy = null)));

  BM.startSync = () => {
    const go = (leaving) => due(leaving) && BM.syncNow().catch(() => {});
    const tick = () => {
      if (document.hidden) return;
      const st = state();
      // 要用户处理的，或者一整天都没成功的，说一声；同一件事只说一次。
      if (cfgOf() && st.err && !st.told && (st.stop || Date.now() - st.ok > 1440 * MIN) && BM.say) { patch({ told: true }); BM.say(`自动同步已停止：${st.err}（设置 → 自动同步）`, true); }
      go();
    };
    setTimeout(tick, 3000);
    setInterval(tick, 20000);
    document.addEventListener('visibilitychange', () => (document.hidden ? go(true) : tick())); // 切走或关掉时，把还没传的先传了
  };

  // ---------- 设置页里的一栏 ----------
  BM.syncBox = (F) => {
    const cur = cfgOf() || {}, link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
    const input = (key, props) => h('input', { type: 'text', value: cur[key] || '', autocomplete: 'off', spellcheck: false, ...props });
    const repo = input('repo', { placeholder: '用户名/booru-mate-data' }), token = input('token', { type: 'password', placeholder: 'github_pat_…' });
    const ck = (key) => h('input', { type: 'checkbox', checked: cur[key] !== false, onchange: () => { const c = cfgOf(); if (c) put('sync', { ...c, seen: seen.checked, history: past.checked }); } }), seen = ck('seen'), past = ck('history');
    const go = h('button', { class: 'main', type: 'button' }), off = h('button', { type: 'button' }, '断开'), msg = h('span', { role: 'status' });
    const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'bad' : 'dim'; };
    const status = () => { const st = state(), d = new Date(st.ok); if (cfgOf()) say(st.err || (st.ok ? `上次同步 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${d.toTimeString().slice(0, 5)}` : ''), !!st.err); };
    const draw = () => { off.hidden = !cfgOf(); go.textContent = cfgOf() ? '立即同步' : '连接并同步'; };
    // 从输入框读出一份配置；少填了就抛错。
    const read = () => {
      const name = repo.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
      if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw new Error('仓库格式应为「用户名/仓库名」');
      if (!token.value.trim()) throw new Error('请填写令牌');
      return { repo: name, token: token.value.trim(), seen: seen.checked, history: past.checked };
    };
    const run = async () => {
      go.disabled = true;
      say('正在同步…');
      try {
        const cfg = read(), old = cfgOf();
        if (sig(cfg) !== sig(old)) {
          await github(cfg).check(); // 连得上才存
          put('sync', cfg);
          put('syncState', old && target(old) === target(cfg) ? { ...state(), err: '', stop: false, fails: 0, told: false } : {});
        }
        if (await BM.syncNow(true)) status(); else say('其他标签页正在同步，请稍后重试');
      } catch (e) { say(e.message, true); }
      go.disabled = false;
      draw();
    };
    go.onclick = run;
    off.onclick = () => {
      for (const k of keysOf('sync')) GM_deleteValue(k);
      token.value = '';
      draw();
      say('已断开，本机和 GitHub 上的数据均已保留');
    };
    draw();
    status();
    return [h('h2', {}, '自动同步'), h('p', {}, '通过你的 GitHub 私有仓库同步关注、收藏、预设和设置。在其他设备填写相同的仓库和令牌即可合并数据。API 密钥、令牌和列数不会同步。'),
      F('仓库', repo, ['须为私有仓库。', link('https://github.com/new?name=booru-mate-data&visibility=private', '新建仓库')]),
      F('令牌', token, [link('https://github.com/settings/personal-access-tokens/new?name=booru-mate&description=booru-mate+sync&expires_in=366&contents=write', '生成令牌'), '：Repository access 选择「Only select repositories」并勾选该仓库，其余保持默认。有效期一年']),
      F('可选内容', h('div', { class: 'checks' }, h('label', { class: 'sw' }, seen, '看过记录和观看历史'), h('label', { class: 'sw' }, past, '搜索历史')), '仅对本机生效。关闭后停止上传，已上传的数据须在仓库中手动删除：看过记录和观看历史为 seen.json、views.json，搜索历史为 history.json'),
      h('div', { class: 'acts' }, go, off, msg)];
  };
})();

// ===== CHANGELOG.md =====
NS.BM.changes = [
  {"ver":"0.3.43","date":"2026-12-25","items":["新增：更新日志。脚本更新后提示一次，也可在\"设置 → 版本\"中查看。"]},
  {"ver":"0.3.42","date":"2026-12-25","items":["新增：看图器可切换叠在一起的图片。底部显示各张的缩略图和尺寸，点击或按 ↑ ↓ 切换。"]},
  {"ver":"0.3.41","date":"2026-12-25","items":["调整：向下滚动时，筛选面板固定在页面左侧，原站布局除外。"]},
  {"ver":"0.3.40","date":"2026-12-25","items":["调整：本地收藏和站内收藏合并为一个\"收藏\"。收藏时同时加入图片所在站点的收藏，取消时一并移除；站内收藏需登录，且仅在该站点的页面中生效。","新增：\"站内收藏\"开关，位于\"设置 → 看图\"。关闭后仅收藏到本地。","移除：单独的站内收藏按钮和快捷键 F。"]},
  {"ver":"0.3.39","date":"2026-12-25","items":["调整：图片未标明画师时，右键菜单恢复\"仅搜索该画师\"和\"关注该画师\"，点击后联网获取。"]},
  {"ver":"0.3.38","date":"2026-12-25","items":["调整：图片未标明画师时，右键菜单不显示\"仅搜索该画师\"和\"关注该画师\"。"]},
  {"ver":"0.3.37","date":"2026-12-25","items":["新增：右键菜单，用于图片、选中的多张图片、看图器和标签。按住 Shift 点击右键可打开浏览器菜单，可在设置中关闭。","调整：弹出菜单可按 Esc 关闭。","修复：弹出菜单被滚动条遮住。"]},
  {"ver":"0.3.36","date":"2026-12-24","items":["调整：脚本在各语言下的名称和描述恢复为 0.3.34 的内容。功能无变化，数据保留。"]},
  {"ver":"0.3.35","date":"2026-12-24","items":["调整：脚本名称在简体中文下显示为\"Booru 伴侣\"，在英语、俄语和繁体中文下显示为\"Booru Mate\"。功能无变化，数据保留。","新增：脚本的俄语描述。"]},
  {"ver":"0.3.34","date":"2026-12-24","items":["新增：更新提示中可打开更新内容。","调整：带按钮的提示在切换到其他标签页期间保留，返回后重新计时。","修复：窄屏上提示文字过早换行。"]},
  {"ver":"0.3.33","date":"2026-12-24","items":["新增：检查更新。每天检查一次，有新版本时提示，可直接更新。","新增：设置页的\"版本\"一栏，可手动检查更新、查看更新内容、关闭自动检查。"]},
  {"ver":"0.3.32","date":"2026-12-24","items":["修复：列数随自动同步影响其他设备。列数改为各设备分别设置，不再同步。如手机上的列数已被改变，请在\"筛选 → 显示\"中重新调整一次。"]},
  {"ver":"0.3.31","date":"2026-12-24","items":["新增：观看历史页的\"记录观看历史\"开关。","修复：\"看过\"设为\"不标记\"时不记录观看历史。更新前已选\"不标记\"的，请在观看历史页勾选\"记录观看历史\"。"]},
  {"ver":"0.3.30","date":"2026-12-24","items":["调整：窗口缩窄后，左侧面板收入\"筛选\"按钮，拉宽后恢复。","修复：固定列数不随窗口宽度变化。","修复：改变窗口宽度后浏览位置偏移，窄窗口下图墙超出页面。"]},
  {"ver":"0.3.29","date":"2026-12-24","items":["首次在 Greasy Fork 发布，采用 GPL-3.0 许可证。","新增：脚本的英文和繁体中文描述。"]},
  {"ver":"0.3.28","date":"2026-12-24","items":["新增：图墙工具栏的\"隐藏看过\"开关，可在隐藏与淡化之间切换。"]},
  {"ver":"0.3.27","date":"2026-12-24","items":["修复：多站搜索、关注、收藏、设置等页面的浏览器标签页未显示 Booru Mate 图标。"]},
  {"ver":"0.3.26","date":"2026-12-24","items":["调整：看图器的左右互换按钮移入信息栏标题右端。"]},
  {"ver":"0.3.25","date":"2026-12-24","items":["新增：看图器信息栏可移到左侧或右侧，位置自动记住。"]},
  {"ver":"0.3.24","date":"2026-12-24","items":["调整：关注页的\"刷新\"移入图墙工具栏，更新时显示进度；不再显示更新时间。"]},
  {"ver":"0.3.23","date":"2026-12-24","items":["新增：\"图中标签\"的各个分类可分别收起，收起状态自动记住。"]},
  {"ver":"0.3.22","date":"2026-12-24","items":["调整：滚动条改为细样式，颜色跟随界面深浅。"]},
  {"ver":"0.3.21","date":"2026-12-24","items":["修复：滚动时图墙工具栏两侧露出图片。"]},
  {"ver":"0.3.20","date":"2026-12-24","items":["修复：看图器的翻页按钮遮挡视频播放器的控制条。"]},
  {"ver":"0.3.19","date":"2026-12-24","items":["新增：取消关注后可撤销，分组和排序不变。","调整：刷新或切换页面后，关注页保持正在查看的分组或关注。"]},
  {"ver":"0.3.18","date":"2026-12-24","items":["修复：在单图页撤销取消收藏后，星形按钮未更新。"]},
  {"ver":"0.3.17","date":"2026-12-24","items":["调整：刷新或切换页面后，收藏页保持正在查看的分组。","调整：收藏页不再显示\"已收藏\"角标；没有收藏时说明收藏方法。"]},
  {"ver":"0.3.16","date":"2026-12-24","items":["修复：在手机上按返回键会离开网页。现在返回键关闭看图器，图墙和滚动位置不变。"]},
  {"ver":"0.3.15","date":"2026-12-24","items":["新增：多站搜索的标签记入搜索历史，与各站点共用。","新增：图墙上方显示未返回结果的站点，点击可查看原因、打开该站验证或重新搜索。","修复：所选站点全部失败时，误显示\"没有符合条件的图片\"。"]},
  {"ver":"0.3.14","date":"2026-12-24","items":["新增：收藏页可按\"最近收藏\"或\"最早收藏\"排序，\"时间\"改为按收藏时间筛选。","新增：收藏页的搜索框提示收藏中已有的标签，支持中文。","调整：取消收藏后仅移除该图片，不再重新加载并跳回顶部。","调整：在手机上，多站搜索、收藏等页面的筛选条件收入\"筛选\"按钮。"]},
  {"ver":"0.3.13","date":"2026-12-24","items":["修复：手机上看图器的信息栏无法收起。","修复：触屏点击空白处关闭看图器后，立即打开另一张图片。"]},
  {"ver":"0.3.12","date":"2026-12-24","items":["新增：取消收藏和删除预设后可撤销。","调整：导入备份改为与现有数据合并，不再替换关注、预设和分组。","调整：清除看过记录、观看历史和搜索历史前需再次确认。","修复：多选中同时有已收藏和未收藏的图片时，误将已收藏的取消。"]},
  {"ver":"0.3.11","date":"2026-12-24","items":["调整：隐藏 Danbooru 图墙上方对图墙无效的\"图片、尺寸\"一行，保留画师资料和百科入口。"]},
  {"ver":"0.3.10","date":"2026-12-24","items":["调整：名称由\"Booru 伴侣\"改为\"Booru Mate\"，数据保留。"]},
  {"ver":"0.3.9","date":"2026-12-24","items":["修复：收藏移动分组后可能不同步，或被旧的位置覆盖。"]},
  {"ver":"0.3.8","date":"2026-12-24","items":["调整：精简并规范界面文字，报错统一说明原因和处理方法。","调整：\"我的口味\"改名为\"收藏统计\"。"]},
  {"ver":"0.3.7","date":"2026-12-24","items":["新增：观看历史页的筛选面板，可按分级、类型、画幅和尺寸筛选，并可删除筛选结果。","修复：黑名单中的\"-标签\"误屏蔽观看历史中的图片。"]},
  {"ver":"0.3.6","date":"2026-12-24","items":["调整：收藏页和观看历史页不再淡化或隐藏看过的图片。"]},
  {"ver":"0.3.5","date":"2026-12-24","items":["新增：关注和收藏可建立分组，支持多级嵌套和拖动排序。"]},
  {"ver":"0.3.4","date":"2026-12-24","items":["新增：观看历史。按日期浏览，可搜索画师、角色和作品，可删除单张、某一天或全部记录，最多保留 5000 张。"]},
  {"ver":"0.3.3","date":"2026-12-24","items":["调整：\"看过\"设为\"隐藏\"时，新看的图片先淡化，刷新后隐藏。"]},
  {"ver":"0.3.2","date":"2026-12-24","items":["新增：自动同步。通过 GitHub 私有仓库在多台设备间同步关注、收藏、预设、设置、看过记录和搜索历史。","调整：看过记录不再限制数量。","调整：看过记录和搜索历史可分别清除。"]},
  {"ver":"0.3.1","date":"2026-12-24","items":["新增：去重可识别重传、尺寸不同和差异较小的图片，默认开启，开关移到图墙右上角。","调整：打开列表页时直接显示图墙，不再闪现原站布局。","修复：手机上关注页超出屏幕宽度。"]},
  {"ver":"0.3.0","date":"2026-12-24","items":["调整：\"追更\"改为\"关注\"。点击标签旁的人像图标即可关注画师、作品或角色，原有名单保留。","新增：关注页按时间顺序显示全部关注的作品，点击左侧名称可单独查看。","移除：新图提醒和定时检查。","修复：Gelbooru 的图片在多站搜索等页面中无法显示，下载的文件损坏。"]},
  {"ver":"0.2.1","date":"2026-12-24","items":["新增：鼠标移到图片上时，可打开图片来源。","修复：pixiv 来源链接无法打开，改为指向作品页。"]},
  {"ver":"0.2.0","date":"2026-12-24","items":["调整：筛选面板改为站点侧栏样式，字体和颜色跟随当前站点。","调整：站点不支持的条件不再显示。","调整：预设并入\"常用\"，布局等选项收入\"显示\"，黑名单收入\"屏蔽\"。"]},
  {"ver":"0.1.0","date":"2026-12-24","items":["首个版本。包含筛选面板、图墙、看图器、中文标签、多站搜索、追更、本地收藏和批量下载。"]},
];

// ===== update.js =====
// 版本：每天看一次 Greasy Fork 上的版本号，有新版就提醒一次，安装由油猴完成；更新以后再提示一次，可以看更新日志。
// 日志写在 CHANGELOG.md，由 build.js 放进 BM.changes：[{ver, date, items}]，新的在前。
(() => {
  const BM = NS.BM, { h } = BM;
  const AT = 'https://update.greasyfork.org/scripts/612712/script', LOG = 'https://github.com/OnonokiYotsuki/booru-mate/blob/main/CHANGELOG.md', HOUR = 36e5;
  BM.version = () => (typeof GM_info === 'object' && GM_info.script?.version) || '';
  // a 是不是比 b 新：按点分开，一段一段比数字。
  BM.newer = (a, b) => {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  const got = () => ({ at: 0, ver: '', told: '', ran: '', ...BM.kv.get('update').update }), put = (o) => BM.kv.set({ update: { ...got(), ...o } });
  // 已知的新版本号；没有就是空的。
  BM.newVersion = () => { const { ver } = got(), mine = BM.version(); return ver && mine && BM.newer(ver, mine) ? ver : ''; };
  BM.checkUpdate = async () => {
    put({ at: Date.now() - 23 * HOUR }); // 先记下，别的标签页就不会一起查；没查成的，一小时后再试
    const r = await BM.send(`${AT}.meta.js`, { ms: 20000 }), ver = r.ok && r.body.match(/^\/\/ @version\s+(\d+(?:\.\d+)*)\s*$/m)?.[1];
    if (!ver) throw new Error(r.ok ? '无法读取 Greasy Fork 上的版本号' : `Greasy Fork 返回 ${r.status}`);
    put({ at: Date.now(), ver });
    return BM.newVersion();
  };
  BM.getUpdate = () => BM.openTab(`${AT}.user.js`);

  BM.startUpdate = () => setTimeout(async () => {
    if (document.hidden) return;
    const mine = BM.version(), { ran, at } = got();
    if (mine && ran !== mine && BM.say) {
      put({ ran: mine });
      // 第一次安装不提示。0.3.42 及以前没记 ran，查过更新的就是老用户
      if (ran ? BM.newer(mine, ran) : at) return BM.say(`Booru Mate 已更新到 ${mine}`, false, 'update', { label: '更新内容', run: () => BM.openTab(BM.hubUrl('log')) });
    }
    if (!BM.settings.checkUpdate) return;
    if (Math.abs(Date.now() - got().at) > 24 * HOUR) await BM.checkUpdate().catch(() => {});
    const ver = BM.newVersion();
    if (!ver || got().told === ver || !BM.say) return;
    put({ told: ver }); // 一个版本只提醒一次，之后在设置页和油猴菜单里都能更新
    BM.say(`Booru Mate 有新版本 ${ver}`, false, 'update', [{ label: '更新内容', stay: true, run: () => BM.openTab(LOG) }, { label: '更新', run: BM.getUpdate }]);
  }, 4000);

  // ---------- 设置页里的一栏 ----------
  BM.updateBox = () => {
    const go = h('button', { type: 'button' }), msg = h('span', { role: 'status' }), log = h('span', {});
    const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'bad' : 'dim'; };
    const draw = (done) => {
      const ver = BM.newVersion();
      go.textContent = ver ? `更新到 ${ver}` : '检查更新';
      go.className = ver ? 'main' : '';
      log.replaceChildren(ver ? h('a', { href: LOG, target: '_blank', rel: 'noopener' }, '更新内容') : h('a', { href: BM.hubUrl('log') }, '更新日志')); // 新版本的内容还不在这个脚本里，要到网上看
      say(`当前版本 ${BM.version()}${done && !ver ? '，已是最新版本' : ''}`);
    };
    go.onclick = async () => {
      if (BM.newVersion()) { BM.getUpdate(); return say('安装完成后，刷新页面即可生效'); }
      go.disabled = true;
      say('正在检查…');
      try { await BM.checkUpdate(); draw(true); } catch (e) { say(e.message, true); }
      go.disabled = false;
    };
    draw();
    return [h('h2', {}, '版本'), h('div', { class: 'acts' }, go, msg, log),
      h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: BM.settings.checkUpdate, onchange: (e) => BM.saveSettings({ checkUpdate: e.target.checked }) }), '每天自动检查更新')];
  };

  // ---------- 更新日志页 ----------
  BM.logBox = () => [h('h2', {}, '更新日志'),
    ...BM.changes.map(({ ver, date, items }) => h('section', { class: 'ver' }, h('h3', {}, ver, h('span', { class: 'dim small' }, date + (ver === BM.version() ? '，当前版本' : ''))), h('ul', {}, items.map((t) => h('li', {}, t))))),
    h('p', { class: 'small' }, h('a', { href: LOG, target: '_blank', rel: 'noopener' }, '在 GitHub 上查看全部'))];
})();

// ===== download.js =====
// 下载：最多同时 3 个，失败的可以重试；也能打包成一个 zip，文件夹结构放在包里。
(() => {
  const BM = NS.BM;
  const q = [], fail = [];
  let active = 0, total = 0, done = 0, note = () => {};

  // 油猴设置里把下载模式改成"浏览器 API"后，GM_download 才能存进子文件夹；默认模式下只能把斜杠换掉。
  BM.dlFolders = () => typeof GM_download === 'function' && typeof GM_info === 'object' && GM_info.downloadMode === 'browser';
  BM.flatName = (name) => name.replace(/^booru\//, '').replace(/\//g, ' - ');
  // 一个一个存：连着点太快，浏览器会漏掉后面的。
  let line = Promise.resolve();
  BM.saveBlob = (blob, name) => (line = line.then(async () => {
    const url = URL.createObjectURL(blob), a = BM.h('a', { href: url, download: name, style: { display: 'none' } });
    document.documentElement.append(a);
    a.click();
    BM.drop(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    await BM.sleep(350);
  }));
  const viaBrowser = (url, name) => new Promise((ok, no) => GM_download({ url, name, saveAs: false, conflictAction: 'uniquify', onload: ok, onerror: (e) => no(new Error(e?.details || e?.error || '下载失败')), ontimeout: () => no(new Error('下载超时')) }));
  const txtName = (n) => n.replace(/\.[a-z0-9]+$/i, '.txt');

  async function run(it) {
    if (it.job) {
      it.job.files.push({ name: it.filename.replace(/^booru\//, ''), blob: await BM.blob(it.url) });
      if (it.tags) it.job.files.push({ name: txtName(it.filename).replace(/^booru\//, ''), blob: new Blob([it.tags]) });
    } else if (BM.dlFolders()) {
      if (BM.refOf(it.url)) { const b = await BM.blob(it.url); await viaBrowser(b, it.filename).catch(() => BM.saveBlob(b, BM.flatName(it.filename))); } // 浏览器自己去下会被转走
      else await viaBrowser(it.url, it.filename);
      // 油猴默认只放行图片和视频的扩展名，.txt 存不进子文件夹时就直接存。
      if (it.tags) await viaBrowser('data:text/plain;charset=utf-8,' + encodeURIComponent(it.tags), txtName(it.filename)).catch(() => BM.saveBlob(new Blob([it.tags], { type: 'text/plain' }), BM.flatName(txtName(it.filename))));
    } else {
      await BM.saveBlob(await BM.blob(it.url), BM.flatName(it.filename));
      if (it.tags) await BM.saveBlob(new Blob([it.tags], { type: 'text/plain' }), BM.flatName(txtName(it.filename)));
    }
  }
  const pump = () => {
    while (active < 3 && q.length) {
      const it = q.shift(), { job } = it;
      active++;
      run(it).then(() => done++, (e) => { fail.push({ ...it, job: null, why: e.message || String(e) }); }).then(async () => {
        if (job && !job.off && !--job.left && job.files.length) {
          note({ zipping: true });
          try { await BM.saveBlob(await BM.zip(job.files), job.name); } catch (e) { note({ error: e.message }); }
        }
        active--;
        pump();
      });
    }
    note();
    if (!active && !q.length) { const n = done; done = total = 0; if (n) note({ finished: n }); }
  };
  addEventListener('beforeunload', (e) => { if (active || q.length) e.preventDefault(); });

  BM.dl = {
    get state() { return { waiting: q.length + active, total, done, fail: fail.length, why: fail[0]?.why }; },
    onChange: (fn) => (note = fn),
    add(items, zip) {
      if (zip) { const job = { left: items.length, files: [], name: `booru_${BM.fmtDate(Date.now())}_${items.length}张.zip` }; items = items.map((x) => ({ ...x, job })); }
      total += items.length;
      q.push(...items);
      pump();
    },
    retry() { const l = fail.splice(0); total += l.length; q.push(...l); pump(); },
    drop() { fail.length = 0; note(); },
    cancel() { for (const x of q) if (x.job) x.job.off = true; total -= q.length; q.length = 0; note(); },
  };

  // ---------- 不压缩的 zip（图片本来就压不动） ----------
  const TABLE = new Uint32Array(BM.times(256, (n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }));
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  BM.zip = async (files) => {
    const enc = new TextEncoder(), parts = [], dir = [], used = new Set(), d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let at = 0;
    for (const f of files) {
      let name = f.name;
      for (let i = 2; used.has(name.toLowerCase()); i++) name = f.name.replace(/(\.[a-z0-9]+)?$/i, ` (${i})$1`);
      used.add(name.toLowerCase());
      const n = enc.encode(name), crc = crc32(new Uint8Array(await f.blob.arrayBuffer())), size = f.blob.size;
      const head = (central) => {
        const v = new DataView(new ArrayBuffer(central ? 46 : 30));
        let o = 0;
        const w = (b, x) => { b === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true); o += b; };
        w(4, central ? 0x02014b50 : 0x04034b50);
        if (central) w(2, 20);
        w(2, 20); w(2, 0x0800); w(2, 0); w(2, time); w(2, date); w(4, crc); w(4, size); w(4, size); w(2, n.length); w(2, 0);
        if (central) { w(2, 0); w(2, 0); w(2, 0); w(4, 0); w(4, at); }
        return v.buffer;
      };
      parts.push(head(false), n, f.blob);
      dir.push(head(true), n);
      at += 30 + n.length + size;
      if (at > 0xfffffffe) throw new Error('压缩包超过 4 GB，请分批下载');
    }
    const dirSize = dir.reduce((a, x) => a + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, dirSize], [16, 4, at]].forEach(([o, b, x]) => (b === 4 ? end.setUint32(o, x, true) : end.setUint16(o, x, true)));
    return new Blob([...parts, ...dir, end.buffer], { type: 'application/zip' });
  };
})();

// ===== context.js =====
// 右键菜单：图片、选中的一批图、标签各有哪些项。菜单怎么画、放在哪，在 app.js 的 menu 里。
(() => {
  const BM = NS.BM;

  // ---------- 什么时候接管 ----------
  // 关了开关、按着 Shift、手指长按、键盘上的菜单键，都交给浏览器。Mac 上按住 Ctrl 点也算右键。
  let touch = false; // 有的浏览器不说右键是手指还是鼠标，就看前一次按下的是什么
  if (typeof addEventListener === 'function') addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, true);
  BM.ownsMenu = (e) => !!BM.settings.ctxMenu && !e.shiftKey && !(e.pointerType ? e.pointerType === 'touch' : touch) && (e.button === 2 || !!e.ctrlKey);

  // ---------- 黑名单 ----------
  // 有的标签名写进黑名单会变成别的意思：「-_-」是排除，带 * 的是通配，# 后面是注释，score:5 是条件。这些不给加。
  BM.canBlock = (t) => {
    const r = BM.parseBlacklist(t);
    return !/^[-~]|[*\s]/.test(t) && r.length === 1 && BM.matchAll(r[0], { ...BM.PROBE, tags: [t], tagSet: new Set([t, t.toLowerCase()]) });
  };
  const only = (line, t) => { const r = BM.parseBlacklist(line)[0]; return r?.length === 1 && r[0] === t.toLowerCase(); };
  BM.isBlocked = (text, t) => text.split('\n').some((l) => only(l, t));
  // 加一行，或者去掉只写了这个标签的那行；和别的条件写在一起的不动。
  BM.setBlock = (text, t, on) => {
    if (on) return BM.isBlocked(text, t) ? text : [text.trimEnd(), t].filter(Boolean).join('\n');
    return text.split('\n').filter((l) => !only(l, t)).join('\n');
  };

  // ---------- 图片 ----------
  BM.artistsOf = (p) => (p.byType?.artist?.length ? p.byType.artist : p.tags.filter((t) => BM.typeOf(t, p) === 'artist')).filter((a) => !/^(banned_artist|conditional_dnp|sound_warning)$/.test(a));
  // Gelbooru 这类列表不写标签分类，要到单图页去取才知道画师是谁。
  const vague = (p) => { const s = BM.siteOf(p.site); return !!s && (!!p.partial || (!p.typed && !!BM.engineOf(s).resolve)); };
  const whole = async (app, p) => { if (p.partial || !(p.file || p.sample)) await app.source.resolve(p); };
  const safe = (app, fn) => async () => { try { await fn(); } catch (e) { app.toast(e.message, true); } };
  const nice = (t) => t.replace(/_/g, ' ');

  // 剪贴板里的图只认 PNG。
  const toPng = async (b) => {
    if (b.type === 'image/png') return b;
    let bmp;
    try { bmp = await createImageBitmap(b); } catch { throw new Error('图片无法解码'); }
    const cv = new OffscreenCanvas(bmp.width, bmp.height);
    cv.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close();
    return cv.convertToBlob({ type: 'image/png' });
  };
  // write 要在点击的当下就调用，图可以晚点给；等图取完再调用，浏览器就不认这次点击了。
  BM.copyImage = async (app, p) => {
    let why;
    const png = (async () => {
      await whole(app, p);
      let err = new Error('无法获取图片，可能需要登录');
      for (const url of new Set([p.file, p.sample].filter(Boolean))) try { return await toPng(await BM.blob(url)); } catch (e) { err = e; }
      throw err;
    })().catch((e) => { why = e; throw e; });
    png.catch(() => {});
    app.toast('正在复制图片…', false, 'copy');
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      app.toast('已复制图片', false, 'copy');
    } catch { app.toast(why ? `复制失败：${why.message}` : '无法写入剪贴板。复制完成前请勿切换页面', true, 'copy'); }
  };
  BM.copyMenu = (app, p) => [
    { label: '图片地址', run: safe(app, async () => { await whole(app, p); const u = p.file || p.sample; if (!u) throw new Error('无法获取图片地址，可能需要登录'); app.copy(u); }) },
    { label: '页面地址', run: () => app.copy(p.url) },
    { label: '原样标签（空格分隔）', run: safe(app, async () => { await whole(app, p); app.copy(p.tags.join(' ')); }) },
    { label: 'AI 提示词（逗号分隔）', run: safe(app, async () => { await whole(app, p); app.copy(BM.toPrompt(p)); }) },
  ];

  // 搜画师、关注画师。画师不止一位时，在下一级里挑；还不知道是谁的，点了再去取。
  const artistItems = (app, p, at, jump) => {
    const who = BM.artistsOf(p), host = app.subHost(who[0], p);
    const search = (a) => ({ label: nice(a), run: () => jump(a) }), follow = (a) => ({ label: `${BM.subOf(host, a) ? '取消关注：' : ''}${nice(a)}`, run: () => app.followTag(at, a, 'artist', p) });
    if (who.length > 1) return [{ icon: 'search', label: '仅搜索画师', sub: who.map(search) }, { icon: 'follow', label: '关注画师', sub: who.map(follow) }];
    if (who.length) {
      const on = BM.subOf(host, who[0]);
      return [{ ...search(who[0]), icon: 'search', label: `仅搜索画师：${nice(who[0])}` }, { ...follow(who[0]), icon: on ? 'followed' : 'follow', label: `${on ? '取消关注' : '关注'}画师：${nice(who[0])}` }];
    }
    if (!vague(p)) return [];
    const ask = (fn) => safe(app, async () => { await app.source.resolve(p); const a = BM.artistsOf(p)[0]; if (!a) throw new Error('该图片未标注画师'); fn(a); });
    return [{ icon: 'search', label: '仅搜索该画师', run: ask(jump) }, { icon: 'follow', label: '关注该画师', run: ask((a) => (BM.subOf(host, a) ? app.toast(`已关注「${nice(a)}」`) : app.followTag(at, a, 'artist', p))) }];
  };

  // 看图器里多出来的几项：只列眼下点了有变化的。
  const viewItems = (v, p, at) => {
    const size = (mode) => () => { v.mode = mode; v.fit(); }, r = v.stage.getBoundingClientRect();
    return [
      (v.touched || v.mode !== 'fit') && { icon: 'fit', label: '适应窗口', key: v.mode === 'width' ? 'W' : '', run: size('fit') },
      v.mode !== 'width' && { icon: 'wide', label: '适应宽度', key: 'W', run: size('width') },
      Math.abs(v.s - 1) > 0.001 && { icon: 'real', label: '原始大小', run: () => v.zoom(1 / v.s, at.x - r.left, at.y - r.top) },
      p.kind === 'still' && { icon: 'note', label: v.notesOn ? '隐藏译注' : '显示译注', key: 'N', run: () => v.toggleNotes() },
      { icon: 'info', label: v.side.hidden ? '显示信息栏' : '隐藏信息栏', key: 'I', run: () => v.toggleSide() },
      !v.fixed && { icon: v.sliding ? 'pause' : 'play', label: v.sliding ? '停止放映' : '自动放映', key: '空格', run: () => v.toggleSlide() },
    ];
  };
  // at 是鼠标的位置；view 是看图器，在图墙上点的就没有。
  BM.postMenu = (app, p, at, view) => {
    const src = BM.sourceUrl(p.source), star = app.starred.has(p.key), key = (k) => (view ? k : ''), alike = BM.reverseLinks(p), picked = app.picked.has(p.key);
    return [
      { icon: 'open', label: '打开原站页面', key: key('O'), href: p.url },
      src ? { icon: 'link', label: `打开来源：${BM.hostName(src)}`, href: src } : p.partial && { icon: 'link', label: '打开来源', run: () => app.openSource(p) },
      '-',
      { icon: 'down', label: '下载原图', key: key('D'), run: () => app.download([p]) },
      { icon: 'star', label: star ? '取消收藏' : '收藏', key: key('S'), run: () => app.star([p]) },
      app.moveTo && { icon: 'folder', label: '移到分组…', run: () => app.moveTo([p], at) },
      '-',
      p.kind === 'still' && { icon: 'copy', label: '复制图片', run: () => BM.copyImage(app, p) },
      { icon: 'copy', label: '复制信息', sub: BM.copyMenu(app, p) },
      alike.length > 0 && { icon: 'globe', label: '以图搜图', sub: alike },
      '-',
      ...artistItems(app, p, at, (t) => (view ? view.jumpTag(t) : app.jumpTag(t))),
      '-',
      ...(view ? viewItems(view, p, at) : [
        { icon: 'play', label: '从此处开始放映', run: () => { app.open(p); app.viewer.startSlide(); } },
        app.canFade([p]) && { icon: 'hide', label: '标为看过', run: () => app.fade([p]) },
        { icon: 'check', label: picked ? '取消选中' : '选中', run: () => { app.pick(p); app.grid.lastPick = p; } },
        app.plain && { icon: 'close', label: '从观看历史中删除', run: () => app.onForget(p) },
      ]),
    ];
  };
  // 右键点的是选中的图：对选中的全部生效。
  BM.picksMenu = (app, posts, at) => {
    const zip = { icon: 'down', label: '打包下载 zip', run: () => app.download(posts, true) }, one = { icon: 'down', label: '逐张下载', run: () => app.download(posts) };
    return [
      { head: `已选 ${posts.length} 张` },
      ...(BM.dlFolders() ? [one, zip] : [zip, one]),
      { icon: 'star', label: app.allStarred(posts) ? '取消收藏' : '收藏', run: () => app.star(posts) },
      app.moveTo && { icon: 'folder', label: '移到分组…', run: () => app.moveTo(posts, at) },
      { icon: 'copy', label: '复制页面地址', run: () => app.copy(posts.map((p) => p.url).join('\n')) },
      app.canFade(posts) && { icon: 'hide', label: '标为看过', run: () => app.fade(posts) },
      '-',
      { icon: 'close', label: '取消全部选中', run: () => app.setPicking(false) },
    ];
  };

  // ---------- 标签 ----------
  // api 和 BM.tagRow 的 app 一样：面板里是 App 本身，看图器里是 app.tagApi 改过的那份，点了要先关看图器。
  BM.tagMenu = (api, t, type, post, at) => {
    const app = api.app || api, S = BM.settings, zh = BM.tr(t), has = api.state.tags, pinned = S.pinned.includes(t), blocked = BM.isBlocked(S.blacklist, t);
    const host = BM.canFollow(type) && app.subHost(t, post), on = host && !!BM.subOf(host, t);
    return [
      { head: [nice(t), zh && zh !== t && ` ${zh}`] },
      { icon: 'search', label: '仅搜索此标签', run: () => api.setState({ tags: [t] }, { from: 'tag' }) },
      !has.includes(t) && { icon: 'plus', label: '加入搜索', run: () => api.addTag(t) },
      !has.includes('-' + t) && { icon: 'minus', label: '排除', run: () => api.addTag('-' + t) },
      { icon: 'open', label: '在新标签页搜索', run: () => (app.site ? app.openTag(t) : BM.openTab(BM.hubUrl('search', { ...BM.emptyState(), tags: [t] }))) }, // 聚合页没有单一站点，用多站搜索
      '-',
      host && { icon: on ? 'followed' : 'follow', label: on ? '取消关注' : '关注', run: () => app.followTag(at, t, type, post) },
      { icon: 'pin', label: pinned ? '从常用中移除' : '加入常用', run: () => app.savePref({ pinned: pinned ? BM.settings.pinned.filter((x) => x !== t) : [...BM.settings.pinned, t] }) },
      (blocked || BM.canBlock(t)) && { icon: 'hide', label: blocked ? '移出黑名单' : '加入黑名单', run: () => app.block(t, !blocked) },
      '-',
      { icon: 'copy', label: '复制标签', run: () => app.copy(t) },
      zh && zh !== t && { icon: 'copy', label: '复制中文名', run: () => app.copy(zh) },
    ];
  };
})();

// ===== panel.js =====
// 左侧筛选面板：搜索框（中文补全）、筛选按钮、预设、当前结果的标签。
(() => {
  const BM = NS.BM, { h, icon } = BM, SHUT = 'tagsShut'; // 「图中标签」里哪些分类是收起来的，all 是整段；只管这台电脑
  const ORDERS = [['', '最新'], ['oldest', '最早收藏'], ['score', '评分'], ['fav', '收藏'], ['rank', '热度'], ['random', '随机'], ['comment', '评论'], ['updated', '更新'], ['mpixels', '像素'], ['filesize', '大小']];
  const toggle = (arr, x) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);

  BM.Panel = class {
    constructor(app) {
      this.app = app;
      this.host = h('div');
      this.root = BM.shadow(this.host);
      this.syncs = [];
      this.root.append((this.el = h('div', { class: 'panel' })));
      this.build();
    }
    // can() 返回"为什么用不了"：用不了的选项直接不显示，除非它正开着（从网址或别的站带过来的），那要留着让人关掉。
    btn(label, get, set, { can, ...props } = {}) {
      const b = h('button', { type: 'button', ...props, onclick: (e) => set(e) }, label);
      this.syncs.push(() => {
        const on = !!get(), why = can?.();
        b.setAttribute('aria-pressed', String(on));
        b.hidden = !!why && !on;
        b.title = why || props.title || '';
      });
      return b;
    }
    row(label, ...kids) { return h('div', { class: 'row' }, h('span', { class: 'lb' }, label), h('div', {}, ...kids)); }
    set(...kids) { return h('div', { class: 'set' }, ...kids); }
    // 折叠的一行：收起时也写着现在的值，不用点开看。
    fold(label, value, ...kids) {
      const v = h('span', { class: 'val' });
      this.syncs.push(() => (v.textContent = value()));
      return h('details', { class: 'fold' }, h('summary', {}, h('span', { class: 'lb' }, label), v), ...kids);
    }

    build() {
      const { app, el } = this, st = () => app.state, set = (p) => app.setState(p);
      this.syncs = [];
      el.replaceChildren();
      const site = app.site; // 聚合页没有单一站点
      const eng = site && BM.engineOf(site);
      const name = site ? site.short : '所选站点';
      const sup = () => app.source.supports();
      // bare：观看历史只存了名字、分级、格式和尺寸，要靠别的数据的那几行不显示。
      const full = (row) => { this.syncs.push(() => (row.hidden = !!sup().bare)); return row; };

      // ---------- 搜索 ----------
      this.search = new SearchBox(app);
      this.syncs.push(() => this.search.sync());
      this.note = h('div', {});
      this.syncs.push(() => this.syncNote());
      this.pinned = h('div', { class: 'in' });
      this.presets = h('div', { class: 'in' });
      this.syncs.push(() => this.renderPinned());
      this.saveBtn = h('button', { type: 'button', title: '保存当前标签和筛选条件', onclick: () => this.askPreset() }, '存为预设');
      el.append(h('h3', {}, '搜索', h('span', { class: 'r' }, this.saveBtn)), this.search.el, this.note, full(this.row('常用', this.set(this.pinned, this.presets))));
      this.renderPresets();

      // ---------- 筛选 ----------
      const clear = h('button', { type: 'button', title: '清空筛选，保留标签', onclick: () => set({ ...BM.emptyState(), tags: st().tags }) }, '清空');
      this.syncs.push(() => (clear.hidden = !Object.keys(app.filtersOnly()).length));
      el.append(h('h3', {}, '筛选', h('span', { class: 'r' }, clear,
        full(this.btn('保持筛选', () => BM.settings.sticky, () => app.savePref({ sticky: !BM.settings.sticky, stickyState: BM.settings.sticky ? null : app.toKeep() }), { title: '在所有支持的站点沿用当前筛选条件' })))));

      // 分级：和图墙右上角的彩点是同一套颜色。亮着 = 显示，划掉 = 不看。
      const levels = eng ? eng.ratings : BM.engines.danbooru.ratings;
      const has = (l) => !st().ratings.length || l.keys.some((k) => st().ratings.includes(k));
      const allKeys = levels.flatMap((l) => l.keys);
      el.append(this.row('分级', h('div', { class: 'set rate' }, levels.map((l) =>
        this.btn([h('i'), l.label], () => has(l), (e) => {
          const solo = e.shiftKey || e.ctrlKey;
          let on = solo ? l.keys : levels.filter((x) => (x === l ? !has(x) : has(x))).flatMap((x) => x.keys);
          if (!on.length || on.length === allKeys.length) on = [];
          set({ ratings: on });
        }, { title: `${l.tip}。点击切换显示，Shift 点击仅看此级`, style: { '--rc': BM.RC[l.keys[l.keys.length - 1] === 's' && levels.length === 3 ? 'g' : l.keys[0]] } })))));

      el.append(this.row('排序', this.set(ORDERS.map(([k, label]) =>
        this.btn(label, () => st().order === k, () => (k === 'random' && st().order === k ? app.search(true) : set({ order: st().order === k ? '' : k })), {
          class: k ? null : 'def',
          can: () => (k && !sup().orders[k] ? `${name} 不支持按${label}排序` : ''),
          title: { rank: '近期热门', oldest: '收藏时间从早到晚', mpixels: '像素从高到低', filesize: '文件从大到小', random: '再次点击可重新随机' }[k] || '',
        })))));

      const newest = el.lastChild.querySelector('.def');
      this.syncs.push(() => (newest.textContent = sup().saved ? '最近收藏' : '最新'));

      // 类型、画幅
      const flag = (label, key, val, tip) => this.btn(label, () => st()[key].includes(val), () => set({ [key]: toggle(st()[key], val) }), { title: tip });
      const one = (label, key, val, tip) => this.btn(label, () => st()[key] === val, () => set({ [key]: st()[key] === val ? BM.emptyState()[key] : val }), { title: tip });
      const shape = (label, val) => one([h('i', { class: `sh ${val}` }), label], 'orient', val);
      el.append(this.row('类型', this.set(flag('静图', 'media', 'still'), flag('动图', 'media', 'gif', 'GIF 和 ugoira'), flag('视频', 'media', 'video'))));
      el.append(this.row('画幅', this.set(shape('横', 'land'), shape('竖', 'port'), shape('方', 'square'), one('大图', 'hires', true, '400 万像素以上'))));

      // 时间：点单位就生效，再点一次取消；数字默认 1
      const noAge = () => (sup().age ? '' : `${name} 的网页不提供日期${site ? '，填写 API 密钥后可用' : ''}`);
      const ageN = h('input', { type: 'text', inputmode: 'numeric', title: '时间范围', 'aria-label': '时间范围', onchange: () => { const n = Math.max(0, parseInt(ageN.value) || 0); set({ ageN: n, ageU: st().ageU }); } });
      ageN.addEventListener('keydown', (e) => e.key === 'Enter' && ageN.blur());
      const byStar = h('span', { class: 'dim' }, '按收藏时间');
      this.syncs.push(() => (byStar.hidden = !sup().saved));
      const age = h('div', { class: 'age' }, '近', ageN, this.set([['d', '天'], ['w', '周'], ['m', '月'], ['y', '年']].map(([u, t]) =>
        this.btn(t, () => st().ageN > 0 && st().ageU === u, () => set(st().ageN && st().ageU === u ? { ageN: 0 } : { ageN: Math.max(1, parseInt(ageN.value) || 1), ageU: u })))), byStar);
      const ageNo = site ? h('button', { type: 'button', onclick: () => BM.openTab(BM.hubUrl('settings')) }, '需填写 API 密钥') : h('span', { class: 'dim' }, '所选站点不提供日期');
      this.syncs.push(() => {
        if (this.root.activeElement !== ageN) ageN.value = st().ageN || 1;
        const why = noAge();
        age.hidden = !!why && !st().ageN; ageNo.hidden = !age.hidden; ageNo.title = why;
      });
      el.append(full(this.row('时间', age, this.set(ageNo))));

      // 数值
      const range = (key, tip) => {
        const i = h('input', { type: 'text', placeholder: '不限', title: tip, 'aria-label': tip, onchange: () => {
          const r = BM.parseRange(i.value);
          if (i.value.trim() && !r) { app.toast('格式：10、>10、<5 或 10..50', true); i.value = st()[key]; return; }
          set({ [key]: BM.fmtRange(r) });
        } });
        i.addEventListener('keydown', (e) => e.key === 'Enter' && i.blur());
        this.syncs.push(() => { if (this.root.activeElement !== i) i.value = st()[key].replace('>=', '≥ ').replace('<=', '≤ '); i.classList.toggle('on', !!st()[key]); });
        return i;
      };
      const dim = (key, ph) => {
        const i = h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, title: `${ph}（像素）`, 'aria-label': ph, onchange: () => set({ [key]: Math.max(0, parseInt(i.value) || 0) }) });
        i.addEventListener('keydown', (e) => e.key === 'Enter' && i.blur());
        this.syncs.push(() => { if (this.root.activeElement !== i) i.value = st()[key] || ''; i.classList.toggle('on', !!st()[key]); });
        return i;
      };
      const favLb = h('span', { class: 'lb' }, '收藏'), fav = range('fav', '最低收藏数，或 <5、10..50');
      this.syncs.push(() => (favLb.hidden = fav.hidden = !sup().fav && !st().fav));
      el.append(full(this.row('评分', h('div', { class: 'duo' }, range('score', '最低评分，或 <5、10..50'), favLb, fav))));
      el.append(this.row('尺寸', h('div', { class: 'duo' }, dim('minW', '最小宽度'), h('span', { class: 'dim' }, '×'), dim('minH', '最小高度'))));

      el.append(full(this.row('排除', h('div', { class: 'set no' }, Object.entries(BM.EXCL).map(([k, v]) => flag(v.name, 'excl', k, `排除：${v.tags.slice(0, 3).join('、')}`))))));

      // ---------- 收起来的设置 ----------
      el.append(this.buildView(), this.buildBlack());

      if (site) {
        const others = BM.allSites().filter((s) => s.host !== site.host && !BM.settings.disabled[s.host]);
        const go = (view, label, title) => h('button', { type: 'button', title, onclick: () => BM.openTab(BM.hubUrl(view, view === 'search' ? app.state : null)) }, label);
        el.append(h('div', { class: 'hubs' }, go('subs', '关注'), go('stars', '收藏', '所有站点共用'), go('views', '观看历史'),
          h('button', { type: 'button', title: '在其他站点使用相同条件搜索', onclick: (e) => app.menu(e.currentTarget, others.map((s) => ({ label: s.short, run: () => app.jump(s) }))) }, '换站搜索'),
          go('search', '多站搜索', '同时搜索多个站点'), go('settings', '设置')));
      }

      this.tagBody = h('div', {});
      this.tags = this.shutter('all', 'tags', '图中标签', [this.tagBody]);
      el.append(this.tags);
      this.sync();
    }
    pref(label, key, val, props) {
      return this.btn(label, () => BM.settings[key] === val, () => this.app.savePref({ [key]: val }), props);
    }

    buildView() {
      const { app } = this;
      const sel = (key, opts, tip) => {
        const s = h('select', { title: tip, 'aria-label': tip, onchange: () => app.savePref({ [key]: typeof opts[0][0] === 'number' ? +s.value : s.value }) }, opts.map(([v, t]) => h('option', { value: String(v) }, t)));
        this.syncs.push(() => (s.value = String(BM.settings[key])));
        return s;
      };
      const ck = (label, key) => {
        const c = h('input', { type: 'checkbox', onchange: () => app.savePref({ [key]: c.checked }) });
        this.syncs.push(() => (c.checked = BM.settings[key]));
        return h('label', { class: 'ck' }, c, label);
      };
      const def = { class: 'def' }, LAYOUT = { masonry: '瀑布流', square: '方格', native: '原站' };
      const cols = h('output', { title: '随窗口宽度增减。双击恢复自动', ondblclick: () => app.savePref({ cols: 0, colsAt: 0 }) });
      const step = (d) => { app.savePref({ cols: Math.min(12, Math.max(1, app.grid.autoCols() + d)), colsAt: app.grid.width }); };
      this.syncs.push(() => { cols.textContent = BM.settings.cols ? app.grid.autoCols() : '自动'; });
      const now = () => { const S = BM.settings, l = S.layout === 'native' && !app.canNative ? 'masonry' : S.layout; return LAYOUT[l] + (l === 'native' ? '' : S.cols ? `，${app.grid.autoCols()} 列` : '，自动列数'); };
      const seen = this.row('看过', this.set(this.pref('淡化', 'seen', 'dim', def), this.pref('隐藏', 'seen', 'hide', { ...def, title: '看过后淡化，刷新后隐藏' }), this.pref('不标记', 'seen', 'off', { ...def, title: '正常显示，仍记录观看历史' })));
      this.syncs.push(() => { seen.hidden = !!app.noSeen; }); // 收藏页里不起效，就不放出来
      return this.fold('显示', now,
        this.row('布局', this.set(this.pref('瀑布流', 'layout', 'masonry', def), this.pref('方格', 'layout', 'square', def), app.canNative && this.pref('原站', 'layout', 'native', { ...def, title: '使用站点原有排版' }))),
        this.row('列数', h('div', { class: 'set step' }, h('button', { type: 'button', 'aria-label': '少一列', onclick: () => step(-1) }, '−'), cols, h('button', { type: 'button', 'aria-label': '多一列', onclick: () => step(1) }, '+'))),
        seen,
        this.row('每页', h('div', { class: 'duo' }, sel('limit', [[20, '20 张'], [40, '40 张'], [60, '60 张'], [100, '100 张']], '每次加载数量'), sel('quality', [['auto', '画质自动'], ['low', '省流量'], ['high', '高清预览']], '缩略图画质'))),
        this.row('点图', sel('openIn', [['viewer', '打开看图器'], ['page', '打开原站页面']], '点击图片时')),
        ck('自动加载下一页', 'infinite'), ck('悬停时播放视频', 'hoverPlay'), ck('显示标签中文名', 'tagZh'), app.site && ck('站点界面显示中文（刷新后生效）', 'uiZh'));
    }
    buildBlack() {
      const { app } = this;
      let from = BM.settings.blacklist; // 开始改的时候是什么样
      const bl = h('textarea', { rows: 5, spellcheck: 'false', 'aria-label': '黑名单', placeholder: 'monochrome\nguro\nfurry rating:e', onfocus: () => (from = bl.value), onchange: () => { const v = BM.mergeBlacklist(from, bl.value, BM.settings.blacklist); bl.value = from = v; app.savePref({ blacklist: v }); } });
      this.syncs.push(() => { if (this.root.activeElement !== bl) bl.value = BM.settings.blacklist; });
      const black = { class: 'def' }, few = h('div', { class: 'note' }, '观看历史未保存普通标签，相关规则在此页无效');
      this.syncs.push(() => { few.hidden = !app.source.supports().bare; });
      return this.fold('屏蔽', () => { const n = BM.parseBlacklist(BM.settings.blacklist).length; return n ? `${n} 条规则` : '未设置'; },
        bl, h('div', { class: 'note' }, '对所有站点生效。每行一条，同一行的条件须同时满足；支持 -标签、rating:e、score:<0'), few,
        this.row('命中', this.set(this.pref('隐藏', 'blackMode', 'hide', black), this.pref('打码', 'blackMode', 'blur', { ...black, title: '悬停时显示' }))));
    }

    // 常用标签和预设排在一行：预设带书签图标。
    renderPinned() {
      const { app } = this, pins = BM.settings.pinned;
      this.pinned.replaceChildren(...pins.map((t) => h('span', { class: 'pre' },
        h('button', { type: 'button', class: `t-${BM.typeOf(t)}`, 'aria-pressed': String(app.state.tags.includes(t)), title: t, onclick: () => app.setState({ tags: toggle(app.state.tags, t) }), oncontextmenu: (e) => app.menuAt(e, (at) => BM.tagMenu(app, t, BM.typeOf(t), null, at)) }, BM.tr(t) || t.replace(/_/g, ' ')),
        h('button', { class: 'x', type: 'button', 'aria-label': `从常用里移除 ${t}`, onclick: () => app.savePref({ pinned: pins.filter((x) => x !== t) }) }, '×'))),
        pins.length || this.presetCount ? '' : h('span', { class: 'note' }, '点击标签旁的图钉可添加'));
      this.saveBtn.hidden = !!app.source.supports().bare || !Object.keys(BM.compact(app.state)).length;
    }
    async renderPresets() {
      const { app } = this, list = await BM.store.get('presets', []);
      this.presetCount = list.length;
      this.presets.replaceChildren(...list.map((p) => h('span', { class: 'pre' },
        h('button', { type: 'button', title: `预设：${p.state.tags?.join(' ') || '仅筛选条件，保留当前标签'}`, onclick: () => app.setState({ ...BM.expand(p.state), tags: p.state.tags?.length ? p.state.tags : app.state.tags }) }, icon('mark', 11), p.name),
        h('button', { class: 'x', type: 'button', 'aria-label': `删除预设 ${p.name}`, onclick: () => this.dropPreset(p) }, '×'))));
      this.renderPinned();
    }
    async dropPreset(p) {
      const list = await BM.store.get('presets', []), at = list.findIndex((x) => x.name === p.name), gone = list[at];
      if (!gone) return this.renderPresets();
      await BM.store.set('presets', list.filter((x) => x !== gone));
      this.renderPresets();
      this.app.toast(`已删除预设「${gone.name}」`, false, '', { label: '撤销', run: async () => {
        const now = await BM.store.get('presets', []);
        if (!now.some((x) => x.name === gone.name)) await BM.store.set('presets', now.toSpliced(at, 0, gone));
        this.renderPresets();
      } });
    }
    askPreset() {
      const { app } = this, i = h('input', { type: 'text', placeholder: '预设名称，回车保存', 'aria-label': '预设名称' });
      const done = async () => {
        const name = i.value.trim();
        if (name) { await BM.store.set('presets', [...(await BM.store.get('presets', [])).filter((p) => p.name !== name), { name, state: BM.compact(app.state) }]); app.toast(`已保存预设「${name}」`); }
        this.renderPresets();
      };
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') this.renderPresets(); });
      i.addEventListener('blur', () => !i.value.trim() && this.renderPresets());
      this.presets.replaceChildren(i);
      i.focus();
    }

    syncNote() {
      const { app } = this, p = app.plan;
      this.note.replaceChildren();
      if (!p || !app.site) return;
      if (p.over) this.note.append(h('div', { class: 'note warn' }, `${app.site.short} 最多同时搜索 ${p.limit} 个标签，当前组合超出限制，请减少标签。`));
      else if (p.local.length) this.note.append(h('div', { class: 'note' }, `${app.site.short} 最多同时搜索 ${p.limit} 个标签${app.state.order ? '（含排序）' : ''}，虚线框内的 ${p.local.length} 个在本地筛选。`));
    }

    // 可以收起的一段。收没收起记在这台电脑上，换页、刷新后不变。
    shutter(id, cls, title, kids, onOpen) {
      const box = h('details', { class: cls, open: !(GM_getValue(SHUT) || []).includes(id) }, h('summary', {
        onclick: () => { const shut = box.open; BM.store.update(SHUT, [], (l) => [...l.filter((x) => x !== id), ...(shut ? [id] : [])]); if (!shut) onOpen?.(); } // 这时还没变，开着就是要收起
      }, title), ...kids);
      return box;
    }
    renderTags(posts) {
      const { app } = this, count = new Map(), type = new Map();
      for (const p of posts) for (const t of p.tags) { count.set(t, (count.get(t) || 0) + 1); if (!type.has(t)) type.set(t, BM.typeOf(t, p)); }
      const groups = {};
      for (const [t, n] of count) (groups[type.get(t)] ||= []).push([t, n]);
      const LIMIT = { artist: 12, copyright: 8, character: 12, species: 8, general: 36, meta: 0 };
      const shown = [], out = [];
      for (const ty of BM.TYPES) {
        const list = (groups[ty] || []).sort((a, b) => b[1] - a[1]).slice(0, LIMIT[ty]);
        if (!list.length) continue;
        const names = list.map(([t]) => t), box = this.shutter(ty, 'grp', BM.TYPE_NAMES[ty], list.map(([t, n]) => BM.tagRow(app, t, ty, n)), () => BM.wantTr(names));
        if (box.open) shown.push(...names); // 收起来的先不去查中文，展开时再查
        out.push(box);
      }
      this.tagBody.replaceChildren(...(out.length ? out : [h('div', { class: 'note' }, '暂无标签')]));
      BM.wantTr(shown);
    }
    sync() { for (const f of this.syncs) f(); }
  };

  // 一行标签：＋加入 －排除 人像关注 图钉常用，点名字则换成只搜它。右键是完整的菜单。
  BM.tagRow = (app, t, type, n, post) => {
    const zh = BM.tr(t), has = app.state.tags;
    // 画师、作品、角色旁边的关注按钮
    const host = BM.canFollow(type) && app.subHost(t, post), on = host && !!BM.subOf(host, t);
    const fol = host && h('button', { type: 'button', class: 'fol', 'aria-pressed': String(on), title: on ? '取消关注' : '关注', 'aria-label': `${on ? '取消关注' : '关注'} ${t}`, onclick: (e) => app.followTag(e.currentTarget, t, type, post) }, icon(on ? 'followed' : 'follow', 14));
    return h('div', { class: 'tg', oncontextmenu: (e) => (app.app || app).menuAt(e, (at) => BM.tagMenu(app, t, type, post, at)) },
      h('button', { type: 'button', title: '加入搜索', 'aria-label': `加入搜索 ${t}`, onclick: () => app.addTag(t) }, '+'),
      h('button', { type: 'button', title: '排除', 'aria-label': `排除 ${t}`, onclick: () => app.addTag('-' + t) }, '−'),
      h('span', { class: `n t-${type}`, title: `${t}\n点击仅搜索此标签`, style: has.includes(t) ? { fontWeight: '700' } : {}, onclick: (e) => (e.ctrlKey || e.metaKey ? app.openTag(t) : app.setState({ tags: [t] }, { from: 'tag' })) }, t.replace(/_/g, ' '), zh && zh !== t && h('i', {}, zh)), fol,
      h('button', { type: 'button', class: 'pin', title: '加入常用', 'aria-label': `加入常用 ${t}`, onclick: () => { if (!BM.settings.pinned.includes(t)) app.savePref({ pinned: [...BM.settings.pinned, t] }); } }, icon('pin', 12)),
      n ? h('span', { class: 'c' }, n) : null);
  };

  // ---------- 搜索框 ----------
  class SearchBox {
    constructor(app) {
      this.app = app; this.items = []; this.sel = -1; this.seq = 0;
      this.input = h('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': '搜索标签', placeholder: '标签，支持中文' });
      this.box = h('div', { class: 'sbox', onclick: (e) => e.target === this.box && this.input.focus() });
      this.drop = h('div', { class: 'drop', hidden: true, role: 'listbox' });
      this.go = h('button', { class: 'go', type: 'button', 'aria-label': '搜索', onclick: () => this.commit(true) }, icon('search'));
      this.el = h('div', { class: 'search' }, this.box, this.go, this.drop);
      const ask = BM.debounce(() => this.suggest(), 160);
      this.input.addEventListener('input', (e) => { if (!e.isComposing) ask(); });
      this.input.addEventListener('compositionend', ask);
      // 只在用户点击或按 ↓ 时展开搜索历史；搜索后程序把焦点放回来，不该弹出东西挡住面板。
      this.input.addEventListener('click', () => this.suggest());
      this.input.addEventListener('blur', () => setTimeout(() => (this.drop.hidden = true), 150));
      this.input.addEventListener('keydown', (e) => this.key(e));
      this.input.addEventListener('paste', () => setTimeout(() => /\s/.test(this.input.value.trim()) && this.commit(false), 0));
    }
    key(e) {
      if (e.isComposing) return;
      const open = !this.drop.hidden && this.items.length;
      if (e.key === 'ArrowDown' && open) { e.preventDefault(); this.mark(this.sel + 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); this.suggest(); }
      else if (e.key === 'ArrowUp' && open) { e.preventDefault(); this.mark(this.sel - 1); }
      else if (e.key === 'Tab' && open && this.input.value) { e.preventDefault(); this.pick(this.items[Math.max(0, this.sel)]); }
      else if (e.key === 'Enter') { e.preventDefault(); open && this.sel >= 0 ? this.pick(this.items[this.sel]) : this.commit(true); }
      else if (e.key === ' ' && this.input.value.trim() && !BM.hasCJK(this.input.value)) { e.preventDefault(); this.commit(false); }
      else if (e.key === 'Escape') { this.drop.hidden = true; this.input.blur(); }
      else if (e.key === 'Backspace' && !this.input.value && this.app.state.tags.length) {
        e.preventDefault();
        const tags = [...this.app.state.tags];
        this.input.value = tags.pop();
        this.app.setState({ tags });
      }
    }
    // 文字里若有 score:>10 这类条件，直接落到对应的按钮上。
    async commit(force) {
      this.seq++; // 作废还没回来的补全
      let text = this.input.value.trim();
      if (!text) { if (force) this.app.search(true); return; }
      const src = this.app.source;
      if (BM.hasCJK(text) && !src.names) {
        const pre = text.match(/^[-~]/)?.[0] || '', word = text.replace(/^[-~]/, '');
        const local = BM.searchZh(word), hit = local.find((x) => x.exact) || this.items.find((x) => !x.history) || local[0] || (await this.remote(word))[0];
        if (!hit) return this.app.toast(`未找到「${word}」对应的标签，请尝试英文或日文`, true);
        text = pre + hit.name;
      }
      this.input.value = '';
      this.drop.hidden = true;
      const p = this.app.parse(text), cur = this.app.state;
      let c = BM.compact(p);
      if (src.keep) { const n = Object.keys(c).length; c = src.keep(c); if (Object.keys(c).length < n) this.app.toast('观看历史不支持按此条件筛选', true); }
      delete c.tags;
      const opposite = p.tags.map((t) => (t[0] === '-' ? t.slice(1) : '-' + t));
      this.app.setState({ ...c, tags: [...new Set([...cur.tags.filter((t) => !opposite.includes(t)), ...p.tags])] }, { from: 'search' });
    }
    pick(it) {
      if (!it) return;
      if (it.history) { this.input.value = ''; this.drop.hidden = true; return this.app.setState(BM.expand(it.state)); }
      const pre = this.input.value.trim().match(/^[-~]/)?.[0] || '';
      this.input.value = '';
      this.drop.hidden = true;
      this.app.addTag(pre + it.name);
      this.input.focus();
    }
    mark(i) {
      const n = this.items.length;
      this.sel = (i + n) % n;
      [...this.drop.children].forEach((c, k) => c.setAttribute('aria-selected', String(k === this.sel)));
      this.drop.children[this.sel]?.scrollIntoView({ block: 'nearest' });
    }
    async remote(q) {
      try {
        // 站点自己的补全不认识中文，中文交给 Danbooru 的别名库。
        if (BM.hasCJK(q)) return (await BM.act.zhSuggest(q)) || [];
        return (await this.app.source.suggest(q)) || [];
      } catch { return []; }
    }
    async suggest() {
      const seq = ++this.seq, raw = this.input.value.trim(), q = raw.replace(/^[-~]/, '').toLowerCase().replace(/\s+/g, '_');
      if (this.app.source.names) return this.show(q ? this.app.source.names(q).slice(0, 12) : []); // 观看历史：只提示看过的名字
      if (!q) {
        const hist = await BM.store.get('history', []);
        if (seq === this.seq) this.show(hist.slice(0, 8).map((s) => ({ history: true, state: s, name: this.app.describe(BM.expand(s)) })));
        return;
      }
      if (/^[a-z]+:/.test(q) && BM.parseRange(q.split(':')[1])) return this.show([]);
      if (this.app.source.own) return this.show(this.app.source.own(q).slice(0, 12)); // 收藏页：只提示收藏里有的标签
      const local = BM.hasCJK(q) ? BM.searchZh(q) : [];
      if (local.length) this.show(local);
      const r = await this.remote(q);
      if (seq !== this.seq || this.input.getRootNode().activeElement !== this.input) return;
      const seen = new Set(), list = [...local.filter((x) => x.exact), ...r, ...local].filter((x) => !seen.has(x.name) && seen.add(x.name));
      this.show(list.slice(0, 12));
      BM.wantTr(list.map((x) => x.name));
    }
    show(items) {
      this.items = items; this.sel = -1;
      this.drop.replaceChildren(...items.map((it) => h('div', { class: 'opt', role: 'option', onmousedown: (e) => { e.preventDefault(); this.pick(it); } },
        it.history ? h('span', { class: 'n dim' }, it.name) : [h('span', { class: `n t-${it.type || BM.typeOf(it.name)}` }, it.name.replace(/_/g, ' ')), h('span', { class: 'z' }, BM.tr(it.name) || it.zh || it.via || ''), it.count ? h('span', { class: 'c' }, BM.fmtNum(it.count)) : null])));
      this.drop.hidden = !items.length;
    }
    sync() {
      const { app } = this, local = new Set(app.plan?.local || []), tags = app.state.tags;
      const focused = this.input.getRootNode().activeElement === this.input;
      this.box.replaceChildren(...tags.map((t, i) => {
        const p = t[0] === '-' ? 'neg' : t[0] === '~' ? 'or' : '', name = t.replace(/^[-~]/, ''), zh = BM.tr(name);
        const put = (v) => app.setState({ tags: tags.map((x, k) => (k === i ? v : x)).filter(Boolean) });
        return h('span', { class: `chip ${p}${local.has(t) && app.site ? ' local' : ''}`, title: `${t}${zh ? '\n' + zh : ''}\n点击切换包含或排除` },
          h('b', { class: p === 'neg' ? '' : `t-${BM.typeOf(name)}`, onclick: () => put(p === 'neg' ? name : '-' + name) }, name.replace(/_/g, ' ')), h('button', { type: 'button', 'aria-label': `移除 ${name}`, onclick: () => put(null) }, '×'));
      }), this.input);
      if (focused) this.input.focus();
      this.input.placeholder = tags.length ? '添加标签' : app.source.names ? '画师、角色、作品，支持中文' : '标签，支持中文';
    }
  }
})();

// ===== grid.js =====
// 图墙：瀑布流 / 方格，顶栏状态，悬停操作，多选。
(() => {
  const BM = NS.BM, { h, icon } = BM;

  BM.pickThumb = (p, px) => {
    const q = BM.settings.quality, t = [...p.thumbs].sort((a, b) => (a.w || 0) - (b.w || 0));
    if (!t.length) return p.kind === 'still' ? p.sample || p.file || '' : '';
    if (q === 'low') return t[0].url;
    const need = px * (q === 'high' ? 1.5 : 0.85);
    return (t.find((x) => (x.w || 0) >= need) || t[t.length - 1]).url;
  };

  BM.Grid = class {
    constructor(app) {
      this.app = app;
      this.host = h('div');
      this.root = BM.shadow(this.host);
      this.cols = 4; this.list = []; this.heights = []; this.colEls = []; this.cards = new Map(); this.lastPick = null;
      this.stat = h('div', { class: 'stat', role: 'status' });
      const b = (ic, label, fn, title) => h('button', { type: 'button', onclick: fn, title }, icon(ic, 15), label);
      this.fBtn = b('filter', '筛选', () => app.toggleDrawer());
      this.fBtn.hidden = true;
      this.pickBtn = b('check', '多选', () => app.setPicking(!app.picking), '批量下载或收藏。Shift 点击图片可直接选择');
      this.dupBtn = b('stack', '去重', () => app.toggleDedupe());
      const s = (t) => h('span', { class: 'tx' }, t); // 手机上只留图标
      this.seenBtn = b('hide', s('隐藏看过'), () => app.toggleSeen());
      this.seenBtn.setAttribute('aria-label', '隐藏看过');
      this.bar = h('div', { class: 'bar' }, this.fBtn, this.stat, this.seenBtn, this.dupBtn,
        b('play', s('放映'), () => app.slideshow(), '放映：全屏自动播放'),
        app.canFollow && b('follow', '关注', () => app.follow(), '关注当前搜索条件'),
        this.pickBtn);
      this.wall = h('div', { class: 'wall' });
      this.tail = h('div', { class: 'tail' });
      this.root.append(this.bar, this.wall, this.tail);

      new ResizeObserver(BM.debounce(() => this.fit(), 120)).observe(this.host);
      new IntersectionObserver((es) => { this.near = es.some((e) => e.isIntersecting); if (this.near) app.onTail(); }, { rootMargin: '2400px 0px' }).observe(this.tail);
      this.wall.addEventListener('click', (e) => this.click(e));
      this.wall.addEventListener('mouseover', (e) => this.hover(e));
      this.wall.addEventListener('contextmenu', (e) => this.context(e));
    }

    get width() { return this.host.clientWidth || 900; }
    autoCols() {
      const w = this.width;
      return BM.colsFor(w, BM.settings, w + Math.max(0, screen.availWidth - innerWidth));
    }
    fit() {
      if (!this.host.clientWidth || BM.settings.layout === 'native') return;
      const { at, width } = this, moved = this.fitW !== width;
      this.fitW = width;
      if (this.autoCols() !== this.cols || !this.colEls.length) this.render(this.list, true);
      const r = moved && at && this.cards.get(at.p.key)?.getBoundingClientRect();
      if (r?.height) { scrollBy(0, r.top + at.f * r.height - at.y); this.fitY = scrollY; }
      if (BM.settings.cols) this.app.panel.sync(); // 面板上显示的是眼下的列数
    }

    // 记住这张图停在哪（屏幕上 y 处是它的几分之几），改了窗口宽度后还停在那里。宽度变了还没重排时不记，那时图已经挤歪了。
    pin(p, y) {
      if (this.width !== this.fitW) return;
      if (this.wall.getBoundingClientRect().top >= 0) { this.at = null; return; } // 还没往下翻
      if (this.at && Math.abs(scrollY - this.fitY) < 2) return; // 是重排时自己滚的，仍认原来那张，连着改几次也不会漂走
      const r = this.cards.get(p.key).getBoundingClientRect();
      this.at = { p, y, f: (y - r.top) / r.height };
    }

    // 前面没变的图原样留着，只重排从第一处不同开始的部分，滚动位置和已加载的图都不动。
    render(list, force) {
      const old = this.list, cols = this.autoCols();
      const square = BM.settings.layout === 'square';
      let k = 0;
      if (!force && cols === this.cols && square === this.square && this.colEls.length) while (k < old.length && k < list.length && old[k] === list[k]) k++;
      this.px = (this.width / cols) * (globalThis.devicePixelRatio || 1);
      this.list = list;
      if (!k) {
        this.cols = cols; this.square = square;
        this.wall.className = `wall${square ? ' sq' : ''}${this.app.picking ? ' picking' : ''}`;
        this.colEls = BM.times(cols, () => h('div', { class: 'col' }));
        this.heights = Array(cols).fill(0);
        this.wall.replaceChildren(...this.colEls);
      } else if (k < old.length) {
        for (const p of old.slice(k)) { const c = this.cards.get(p.key); if (c) BM.drop(c); }
        this.heights = Array(cols).fill(0);
        for (const p of list.slice(0, k)) this.slot(p);
      }
      for (const p of list.slice(k)) this.place(p);
      for (const p of list.slice(0, k)) this.refresh(p);
      this.markLevels();
      if (!list.length) { this.wall.replaceChildren(); this.colEls = []; }
    }
    // 这张排在哪一列（最短的那列），顺便把列高加上。
    slot(p) {
      const i = this.square ? this.heights.reduce((m, x, k) => (x < this.heights[m] ? k : m), 0) : this.heights.indexOf(Math.min(...this.heights));
      this.heights[i] += this.square ? 1 : 1 / Math.max(0.42, p.box || p.ratio || 0.8) + 0.03;
      return i;
    }
    place(p) {
      const i = this.slot(p);
      let c = this.cards.get(p.key);
      if (!c || c._post !== p) { c = this.card(p, c?._post.quick && c.querySelector('img')); this.cards.set(p.key, c); }
      this.refresh(p);
      this.colEls[i].append(c);
    }

    act(ic, title, name, on) { return h('button', { type: 'button', title, 'aria-label': title, dataset: { act: name }, 'aria-pressed': on }, icon(ic, 16)); }
    // 知道来源就放真链接，中键、右键都能用；Gelbooru 这类列表里不带来源的放按钮，点了再去取。
    srcLink(p) {
      const url = BM.sourceUrl(p.source);
      if (url) { const title = `打开来源：${BM.hostName(url)}`; return [h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title, 'aria-label': title }, icon('link', 16))]; }
      return p.partial ? [this.act('link', '打开来源', 'src')] : [];
    }
    // was：数据到之前先排好的那张 <img>
    card(p, was) {
      const { app } = this;
      const src = BM.pickThumb(p, this.px);
      const ratio = p.box || p.ratio, long = ratio && ratio < 0.42;
      const box = !this.square && ratio ? { aspectRatio: String(Math.max(0.42, ratio)) } : {};
      let media;
      if (src && was && (was._src === src || was.naturalWidth)) { // 接着用，不闪；有更清楚的，取到了再换上
        media = was;
        media.alt = p.tags.slice(0, 8).join(' ');
        if (was._src !== src) { const hi = new Image(); hi.onload = () => { media.src = hi.src; }; hi.src = media._src = src; }
      } else if (src) {
        media = h('img', { alt: p.tags.slice(0, 8).join(' '), loading: 'lazy', decoding: 'async', style: box, draggable: 'false' });
        const big = p.guess && BM.settings.quality !== 'low' && this.px > 320 ? p.guess : '';
        media._src = src;
        const missing = () => media.replaceWith(h('div', { class: 'missing' }, '缩略图加载失败'));
        media.addEventListener('load', () => {
          // Gelbooru 网页不给尺寸，用缩略图的比例补上，横竖筛选才能用。
          if (!p.ratio && media.naturalWidth) { p.ratio = media.naturalWidth / media.naturalHeight; app.learnedRatio(); }
        });
        BM.setImg(media, big || src, big ? () => BM.setImg(media, src, missing) : missing);
      } else media = h('div', { class: 'missing' }, p.file ? '无缩略图' : '需要登录或更高会员等级');
      const a = h('a', { href: p.url, target: app.site ? null : '_blank', rel: 'noreferrer' }, media);
      // 高度一开始就定准，否则第一帧按占位的 240 像素排，会抖一下
      const c = h('div', { class: 'card', style: box, dataset: { key: p.key } }, a, h('div', { class: 'top' }), h('i', { class: 'dot', style: { '--rc': BM.RC[p.rating] || '#888' }, title: p.rating }),
        h('button', { class: 'pk', type: 'button', dataset: { act: 'pick' }, 'aria-label': '选中' }, icon('check', 15)),
        h('div', { class: 'ov' }, h('span', {}, [app.plain && p.seenAt && `${new Date(p.seenAt).toTimeString().slice(0, 5)} 观看`, p.score != null && `▲${BM.fmtNum(p.score)}`, p.fav && ` ♥${BM.fmtNum(p.fav)}`, p.w > 0 && ` ${p.w}×${p.h}`].filter(Boolean).join(' ')),
          h('i', { class: 'src' }), this.act('star', '收藏', 'star', 'false'), app.moveTo && this.act('folder', '移到分组', 'move'), this.act('down', '下载原图', 'down'), app.plain && this.act('close', '从观看历史中删除', 'forget')));
      c._post = p; c._long = long;
      return c;
    }
    refresh(p) {
      const c = this.cards.get(p.key), { app } = this;
      if (!c) return;
      c.classList.toggle('seen', app.faded(p));
      c.classList.toggle('blur', !!p.blur);
      c.classList.toggle('sel', app.picked.has(p.key));
      const star = app.starred.has(p.key);
      c.classList.toggle('on-star', star && !app.inStars); // 收藏页里全是收藏的，不用再标
      c.querySelector('[data-act=star]')?.setAttribute('aria-pressed', String(star));
      const from = `${p.source || ''}|${!!p.partial}`;
      if (c._from !== from) { c._from = from; c.querySelector('.src').replaceChildren(...this.srcLink(p)); }
      const tags = [];
      if (!app.site) tags.push(h('span', { class: 'badge' }, p.from || BM.siteOf(p.site)?.short || p.site));
      if (p.kind === 'video') tags.push(h('span', { class: 'badge' }, '▶ ' + (BM.fmtDur(p.duration) || '视频')));
      else if (p.kind === 'gif') tags.push(h('span', { class: 'badge' }, '动图'));
      if (c._long) tags.push(h('span', { class: 'badge' }, '长图'));
      if (p.stack?.length) tags.push(h('button', { class: 'badge stack', type: 'button', dataset: { act: 'stack' }, title: app.expanded.has(p.key) ? '收起' : '展开重复图片' }, `${app.expanded.has(p.key) ? '收起' : '叠'} ${p.stack.length + 1}`));
      const sig = tags.map((t) => t.textContent).join();
      if (c._sig !== sig) { c._sig = sig; c.querySelector('.top').replaceChildren(...tags); }
    }
    // 只看一个分级时，角上的分级点没有信息量，收起来。
    markLevels() { this.wall.classList.toggle('one', new Set(this.list.map((p) => p.rating)).size < 2); }
    topOf(p) { const c = this.cards.get(p.key); return c?.isConnected ? c.getBoundingClientRect().top : Infinity; }
    refreshAll() { for (const p of this.list) this.refresh(p); }

    click(e) {
      const c = e.target.closest?.('.card');
      if (!c || e.target.closest('.src a')) return;
      const p = c._post, act = e.target.closest('[data-act]')?.dataset.act, { app } = this;
      if (p.quick && !(e.ctrlKey || e.metaKey || e.button)) { // 数据还没到：等到了再照刚才点的来
        e.preventDefault();
        return void app.pending?.then(() => {
          const n = this.cards.get(p.key);
          if (n && !n._post.quick) n.querySelector(act ? `[data-act=${act}]` : 'a')?.click(); else if (!act) location.href = p.url;
        });
      }
      if (act) {
        e.preventDefault();
        if (act === 'down') app.download([p]);
        else if (act === 'star') app.star([p]);
        else if (act === 'forget') app.onForget(p);
        else if (act === 'move') app.moveTo([p], e.target.closest('[data-act]'));
        else if (act === 'src') app.openSource(p);
        else if (act === 'stack') app.expandStack(p);
        else if (act === 'pick') app.pick(p);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.button) return; // 交还给浏览器：新标签打开
      if (app.picking || e.shiftKey) {
        e.preventDefault();
        if (e.shiftKey && this.lastPick && this.list.includes(this.lastPick)) {
          const [i, j] = [this.list.indexOf(this.lastPick), this.list.indexOf(p)].sort((x, y) => x - y);
          app.pickMany(this.list.slice(i, j + 1));
        } else app.pick(p);
        this.lastPick = p;
        return;
      }
      if (BM.settings.openIn === 'viewer') { e.preventDefault(); app.open(p); } else app.markSeen(p);
    }
    context(e) {
      const c = e.target.closest?.('.card'), { app } = this;
      if (!c || e.target.closest('.src a') || !BM.ownsMenu(e)) return;
      const show = (at, p) => {
        const many = app.picked.has(p.key) ? app.visible.filter((x) => app.picked.has(x.key)) : [];
        return many.length > 1 ? BM.picksMenu(app, many, at) : BM.postMenu(app, p, at);
      };
      const p = c._post;
      if (!p.quick) return app.menuAt(e, (at) => show(at, p));
      e.preventDefault(); // 数据还没到：等到了再弹出
      const at = { x: e.clientX, y: e.clientY };
      app.pending?.then(() => app.menu(at, show(at, this.cards.get(p.key)?._post || p)));
    }
    hover(e) {
      const c = e.target.closest?.('.card');
      if (!c || c === this.hot) return;
      this.hot = c;
      const p = c._post, a = c.querySelector('a');
      if (!BM.settings.hoverPlay || (p.kind !== 'video' && p.kind !== 'gif')) return;
      const off = () => { clearTimeout(t); BM.drop(c._play); c._play = null; const i = a.querySelector('img'); if (i) i.style.display = ''; if (this.hot === c) this.hot = null; };
      const t = setTimeout(async () => {
        try { if (p.partial) await this.app.source.resolve(p); } catch { return; }
        const src = p.kind === 'video' || BM.extOf(p.sample) === 'webm' || BM.extOf(p.sample) === 'mp4' ? (BM.extOf(p.sample) === 'webm' ? p.sample : p.file) : p.file;
        if (this.hot !== c || !src || p.ext === 'zip' && !/\.(webm|mp4)/.test(src)) return;
        const vid = /\.(webm|mp4)(\?|$)/.test(src), img = a.querySelector('img');
        const el = vid ? h('video', { src, muted: true, loop: true, autoplay: true, playsInline: true }) : h('img', { src });
        el.style.aspectRatio = this.square ? '' : String(p.ratio || '');
        el.addEventListener(vid ? 'playing' : 'load', () => { if (img) img.style.display = 'none'; el.style.position = ''; el.style.visibility = ''; }, { once: true });
        el.style.position = 'absolute'; el.style.visibility = 'hidden';
        a.append((c._play = el));
        if (vid) el.play().catch(() => {});
      }, 180);
      c.addEventListener('mouseleave', off, { once: true });
    }

    status() {
      const { app } = this, s = app.stats, n = app.visible.length;
      const names = { black: '黑名单', cond: '不符合条件', seen: '看过' };
      const hid = Object.entries(s).filter(([k, v]) => v && names[k]), total = hid.reduce((a, [, v]) => a + v, 0);
      const hide = BM.settings.seen === 'hide';
      this.seenBtn.hidden = !!app.noSeen;
      this.seenBtn.setAttribute('aria-pressed', String(hide));
      this.seenBtn.title = hide ? `已隐藏看过的图片${s.seen ? `（${s.seen} 张）` : ''}，点击恢复显示` : '隐藏看过的图片';
      this.dupBtn.hidden = app.native || !!app.plain;
      this.dupBtn.setAttribute('aria-pressed', String(BM.settings.dedupe));
      this.dupBtn.title = BM.settings.dedupe ? `已合并重复或差异较小的图片${s.dup ? `（${s.dup} 张）` : ''}` : '合并重复或差异较小的图片';
      if (app.loading && !app.posts.length) return this.stat.replaceChildren('正在搜索…');
      const parts = [h('span', {}, h('b', {}, n), ' 张')];
      if (app.page) parts.push(h('button', { type: 'button', title: '跳到指定页', onclick: (e) => app.askPage(e.currentTarget) }, `第 ${app.viewPage || app.page} 页`));
      if (total || app.reveal) parts.push(h('button', { type: 'button', title: `${hid.map(([k, v]) => `${names[k]} ${v}`).join('，')}\n点击${app.reveal ? '重新隐藏' : '临时显示'}`, onclick: () => app.toggleReveal() }, app.reveal ? '正在显示已过滤的图片' : `已过滤 ${total}`));
      if (app.waiting?.length) parts.push(h('span', {}, `正在等待 ${app.waiting.join('、')}`));
      if (app.lost.length) parts.push(h('button', { type: 'button', class: 'lost', title: app.lost.map((x) => `${x.site.short}：${x.why}`).join('\n'), onclick: (e) => app.askLost(e.currentTarget) }, `${app.lost.length > 2 ? `${app.lost.length} 个站点` : app.lost.map((x) => x.site.short).join('、')} 未返回结果`));
      this.stat.replaceChildren(...parts);
      this.pickBtn.setAttribute('aria-pressed', String(app.picking));
    }
    setTail(...kids) { this.tail.replaceChildren(...kids.filter(Boolean)); }
  };
})();

// ===== viewer.js =====
// 看图器：先显示预览再换原图，滚轮缩放，键盘操作，右侧信息和标签。
(() => {
  const BM = NS.BM, { h, icon } = BM;
  const REVERSE = [['SauceNAO', 'https://saucenao.com/search.php?url='], ['IQDB', 'https://iqdb.org/?url='], ['ascii2d', 'https://ascii2d.net/search/url/'], ['Google Lens', 'https://lens.google.com/uploadbyurl?url=']];
  BM.reverseLinks = (p) => {
    const u = p.thumbs[p.thumbs.length - 1]?.url || p.sample || p.file;
    return u ? REVERSE.map(([n, b]) => ({ label: n, href: b + encodeURIComponent(u) })) : [];
  };
  const HELP = [['← →', '上一张 / 下一张'], ['↑ ↓', '切换叠图'], ['滚轮', '缩放'], ['拖动', '移动'], ['双击', '适应窗口 / 原始大小'], ['W', '适应宽度'], ['D', '下载原图'], ['S', '收藏'], ['O', '打开原站页面'], ['空格', '自动放映'], ['I', '显示或隐藏信息栏'], ['N', '显示或隐藏译注'], ['右键', '打开菜单，按住 Shift 为浏览器菜单'], ['Esc', '关闭']];

  BM.Viewer = class {
    constructor(app) { this.app = app; this.volume = 0.5; }
    get isOpen() { return !!this.el; }
    get narrow() { return innerWidth <= 760; } // 窄屏上信息栏盖在图上面

    open(post, list) {
      this.fixed = list || null; // 单图页没有列表
      if (!this.el) this.mount();
      this.show(post);
    }
    mount() {
      this.stage = h('div', { class: 'stage' });
      this.hud = h('div', { class: 'hud' });
      this.strip = h('div', { class: 'pile', role: 'group', 'aria-label': '叠图', hidden: true });
      this.piled = '';
      this.side = h('aside', { class: 'side', hidden: !BM.settings.infoPane || this.narrow });
      const tb = (ic, t, fn) => h('button', { type: 'button', title: t, 'aria-label': t, onclick: fn }, icon(ic, 17));
      this.playBtn = tb('play', '自动放映（空格）', () => this.toggleSlide());
      this.swapBtn = tb('swap', '', () => { this.app.savePref({ infoLeft: !BM.settings.infoLeft }, true); this.placeSide(); });
      this.tools = h('div', { class: 'tools' }, this.playBtn, tb('info', '信息栏（I）', () => this.toggleSide()), tb('close', '关闭（Esc）', () => this.close()));
      this.prev = h('button', { class: 'nav prev', type: 'button', 'aria-label': '上一张', onclick: () => this.go(-1) }, icon('left', 34));
      this.next = h('button', { class: 'nav next', type: 'button', 'aria-label': '下一张', onclick: () => this.go(1) }, icon('right', 34));
      this.el = h('div', { class: 'vw', role: 'dialog', 'aria-label': '看图器' }, this.stage, this.side);
      this.placeSide();
      this.app.overlay.append(this.el);
      this.lastFocus = document.activeElement;
      this.key = (e) => this.onKey(e);
      // 捕获阶段拦下按键，站点自己的快捷键（如翻页）就不会同时触发。
      addEventListener('keydown', this.key, true);
      this.overflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      this.bindStage();
      this.ro = new ResizeObserver(() => this.fit());
      this.ro.observe(this.stage);
      this.holdBack();
    }
    // 触屏上打开看图器时多记一条浏览记录，按「返回」就是关掉看图器，不会离开网页。用别的办法关掉时，把这一条退回去。
    holdBack() {
      if (this.held || !(this.narrow || matchMedia('(hover:none)').matches)) return;
      const was = history.scrollRestoration, { state } = this.app;
      history.scrollRestoration = 'manual'; // 退回去时别跳到打开前的位置，要停在刚看的那张
      history.pushState(history.state, '');
      this.gone = new Promise((ok) => {
        const end = () => { removeEventListener('popstate', back, true); history.scrollRestoration = was; this.held = null; ok(); };
        const same = () => this.app.state === state; // 看图时没有往搜索里加标签，网址也就没变
        const back = () => {
          const mine = this.leaving;
          this.leaving = false;
          end();
          if (!mine) this.close(); else if (this.el) this.holdBack(); // 后一种：刚关掉又马上打开了一张
        };
        this.held = { same, end };
        addEventListener('popstate', back, true);
      });
    }
    close() {
      if (!this.el) return;
      if (this.held && !this.leaving) {
        if (this.held.same()) { this.leaving = true; history.back(); } else this.held.end(); // 换过搜索条件，退回去就成了上一次搜索
      }
      this.stopSlide();
      removeEventListener('keydown', this.key, true);
      document.documentElement.style.overflow = this.overflow;
      this.ro.disconnect();
      BM.drop(this.el);
      this.el = null; this.media = null;
      this.lastFocus?.focus?.();
      if (this.post) this.app.viewerClosed(this.list[this.index] || this.post);
      this.post = null;
    }

    get list() { return this.fixed || this.app.visible; }
    // 和当前这张叠在一起的一组，没有叠就是空的。
    get pile() { const p = this.post, top = this.list.find((x) => x.stack?.length && (x === p || x.stack.includes(p))); return top ? [top, ...top.stack] : []; }
    // 当前这张在列表里的位置。叠在下面的不在列表里，算它上面那张的。
    get index() { const i = this.list.indexOf(this.post); return i < 0 ? this.list.indexOf(this.pile[0]) : i; }
    turn(d) { const l = this.pile, n = l.length; if (n) this.show(l[(l.indexOf(this.post) + d + n) % n]); }
    async go(d) {
      const i = this.index, to = i < 0 ? this.at + (d > 0 ? 0 : -1) : i + d, n = this.list[to]; // 刚取消收藏的图已经不在列表里，从它原来的位置接着翻
      if (n) return this.show(n);
      if (d > 0 && !this.fixed && this.app.more) {
        const before = this.list.length;
        this.app.toast('正在加载下一页…');
        await this.app.loadMore();
        if (this.el && this.list.length > before) this.show(this.list[to]);
        else if (this.el) { this.stopSlide(); this.app.toast('没有更多图片'); }
      } else { this.stopSlide(); this.app.toast(d > 0 ? '已是最后一张' : '已是第一张'); }
    }

    async show(post) {
      this.post = post;
      this.at = Math.max(0, this.index);
      const { app } = this;
      app.closeMenu(); // 开着的菜单说的是上一张
      app.markSeen(post);
      this.stage.replaceChildren(this.prev, this.next, this.hud, this.tools, this.strip);
      this.renderPile();
      this.notesOn = false;
      this.mode = post.ratio && post.ratio < 0.42 ? 'width' : 'fit';
      this.setHud('');
      // 先占位显示缩略图，同一位置换成大图，不闪。
      const quick = BM.pickThumb(post, 700);
      if (post.kind === 'video') this.setPoster(quick); else this.setImage(quick, true);
      this.renderSide();
      if (post.partial || !post.byType?.artist) {
        try { await app.source.resolve(post); app.logView(post); } catch (e) { if (this.post === post && !post.file) this.setHud(e.message); } // 取到了画师、尺寸，历史里也补上
        if (this.post !== post || !this.el) return;
        this.renderSide();
      }
      if (this.post !== post) return;
      if (post.kind === 'video') this.setVideo(post.file || post.sample);
      else if (post.ext === 'zip' && post.sample) this.setVideo(post.sample, true);
      else if (!post.file && !post.sample) this.setHud('原图不可用：需要登录或更高会员等级');
      else this.load(post);
      const i = this.index, pile = this.pile;
      for (const p of [...this.list.slice(i + 1, i + 3), ...pile.slice(pile.indexOf(post) + 1).slice(0, 1)]) if (p.kind === 'still' && (p.sample || p.file) && BM.canShow(p.sample || p.file)) new Image().src = p.sample || p.file;
      if (!this.fixed && i > this.list.length - 6) app.onTail();
    }
    load(post) {
      const chain = [...new Set([post.sample, post.file].filter(Boolean))];
      const step = (k) => {
        if (!chain[k]) return;
        const im = new Image();
        im.onload = () => { if (this.post === post && this.el) { this.setImage(im.src, false, im); this.setHud(k + 1 < chain.length ? '正在加载原图…' : ''); step(k + 1); } };
        const fail = () => { if (this.post !== post) return; if (chain[k + 1]) step(k + 1); else this.setHud('原图加载失败，按 O 在原站打开'); };
        BM.setImg(im, chain[k], fail);
      };
      this.setHud('加载中…');
      step(0);
      this.armSlide();
    }
    setHud(t) {
      const i = this.index;
      this.hud.replaceChildren(h('span', {}, i >= 0 && this.list.length > 1 ? `${i + 1} / ${this.list.length}${this.app.more && !this.fixed ? '+' : ''}` : ''), h('span', {}, t));
    }
    // 底下一排小图：叠在一起的各张，点哪张看哪张。
    renderPile() {
      const l = this.pile, keys = l.map((p) => p.key).join(), was = this.strip.hidden;
      if (keys !== this.piled) {
        this.piled = keys;
        this.strip.hidden = !l.length;
        this.strip.replaceChildren(...l.map((p) => {
          const size = p.w ? `${p.w}×${p.h}` : '', src = BM.pickThumb(p, 64 * (globalThis.devicePixelRatio || 1)), im = src && h('img', { alt: '', draggable: 'false', class: p.blur ? 'blur' : null });
          if (im) BM.setImg(im, src);
          return h('button', { type: 'button', title: [`${BM.siteOf(p.site)?.short || p.site} #${p.id}`, size, p.ext?.toUpperCase()].filter(Boolean).join('，'), onclick: () => this.post !== p && this.show(p) }, im, size && h('span', {}, size));
        }));
      }
      l.forEach((p, i) => this.strip.children[i].setAttribute('aria-pressed', String(p === this.post)));
      this.strip.children[l.indexOf(this.post)]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (was !== this.strip.hidden && !this.touched) this.fit(); // 腾出或收回底下的位置
    }
    // 尺寸以原图为准，这样换图时画面不跳。
    base() { const p = this.post, m = this.media; return p.w ? [p.w, p.h] : [m?.naturalWidth || m?.videoWidth || 1, m?.naturalHeight || m?.videoHeight || 1]; }
    setImage(src, first, ready) {
      const im = ready || h('img', {});
      if (!ready) BM.setImg(im, src);
      im.className = 'pic'; im.draggable = false; im.alt = '';
      this.media?.isConnected && BM.drop(this.media);
      this.media = im;
      this.stage.prepend(im);
      if (first) { im.onload = () => this.media === im && !this.touched && this.fit(); this.touched = false; this.fit(); } else if (this.touched) this.apply(); else this.fit();
    }
    setPoster(src) { BM.drop(this.media); this.media = null; if (src) this.setImage(src, true); }
    setVideo(src, mute) {
      if (!src) return this.setHud('视频不可用');
      if (BM.isDan(location.host) && !BM.canShow(src)) return this.setHud('Danbooru 页面不允许播放其他站点的视频，按 O 在原站打开');
      if (this.clip) this.clip = URL.revokeObjectURL(this.clip);
      const v = h('video', { src, controls: true, loop: !this.sliding, autoplay: true, playsInline: true, class: 'pic' });
      v.volume = this.volume; v.muted = !!mute;
      v.addEventListener('volumechange', () => (this.volume = v.volume));
      v.addEventListener('loadedmetadata', () => { if (!this.touched) this.fit(); });
      const fail = () => this.media === v && this.setHud('视频加载失败，按 O 在原站打开');
      v.onerror = () => {
        v.onerror = fail;
        if (!BM.isHub()) return fail();
        this.setHud('加载中…'); // 只能整个取回来再放
        BM.blob(src).then((b) => { if (this.media !== v) return; v.src = this.clip = URL.createObjectURL(b); this.setHud(''); v.play().catch(() => {}); }, fail);
      };
      v.addEventListener('ended', () => this.sliding && this.go(1));
      BM.drop(this.media);
      this.media = v; this.touched = false;
      this.stage.prepend(v);
      this.fit();
      v.play().catch(() => {});
    }

    // ---------- 缩放和拖动 ----------
    fit() {
      if (!this.media) return;
      const [w, ht] = this.base(), W = this.stage.clientWidth, H = this.stage.clientHeight - (this.strip.hidden ? 0 : 88); // 底下留给叠图
      if (this.mode === 'width') { this.s = Math.min(1.5, Math.min(W, 1100) / w); this.x = (W - w * this.s) / 2; this.y = Math.max(0, (H - ht * this.s) / 2); }
      else { this.s = Math.min(W / w, H / ht, this.post.kind === 'still' ? 1.6 : 3); this.x = (W - w * this.s) / 2; this.y = (H - ht * this.s) / 2; }
      this.touched = false;
      this.apply();
    }
    apply() {
      const m = this.media;
      if (!m) return;
      const [w, ht] = this.base(), W = this.stage.clientWidth, H = this.stage.clientHeight, nav = Math.max(52, W * 0.13);
      // 视频的控制条最高 88 像素。它伸到左右翻页按钮底下时，按钮只占控制条以上的部分。
      const under = m.tagName === 'VIDEO' && (this.x < nav || this.x + w * this.s > W - nav);
      this.stage.style.setProperty('--ctl', (under ? Math.min(H, Math.max(0, H - this.y - ht * this.s + 96)) : 0) + 'px');
      if (m.tagName === 'VIDEO') { m.style.width = w * this.s + 'px'; m.style.height = ht * this.s + 'px'; m.style.transform = `translate(${this.x}px,${this.y}px)`; }
      else { m.style.width = w + 'px'; m.style.height = ht + 'px'; m.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.s})`; }
      this.placeNotes();
    }
    zoom(k, cx, cy) {
      const s = Math.min(12, Math.max(0.04, this.s * k));
      this.x = cx - ((cx - this.x) * s) / this.s; this.y = cy - ((cy - this.y) * s) / this.s;
      this.s = s; this.touched = true;
      this.apply();
    }
    bindStage() {
      const st = this.stage;
      st.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = st.getBoundingClientRect();
        if (this.mode === 'width' && !e.ctrlKey) {
          const H = st.clientHeight, ht = this.base()[1] * this.s;
          this.y = Math.min(0, Math.max(Math.min(0, H - ht), this.y - e.deltaY)); this.touched = true;
          this.apply();
        } else this.zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });
      let d = null, pinch = null, tap = null;
      const fingers = new Map();
      const spread = () => { const [a, b] = [...fingers.values()]; const r = st.getBoundingClientRect(); return { len: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top }; };
      st.addEventListener('pointerdown', (e) => {
        tap = null;
        if (e.button || e.target.closest('button, .nt') || e.target.tagName === 'VIDEO') return;
        if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        st.setPointerCapture(e.pointerId);
        if (fingers.size === 2) { d = null; pinch = spread(); return; }
        if (fingers.size > 2) return;
        d = { x: e.clientX, y: e.clientY, ox: this.x, oy: this.y, moved: false, onPic: e.target === this.media, swipe: e.pointerType === 'touch' && !this.touched && this.mode === 'fit' };
      });
      st.addEventListener('pointermove', (e) => {
        if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && fingers.size === 2) { const n = spread(); this.x += n.cx - pinch.cx; this.y += n.cy - pinch.cy; this.zoom(n.len / pinch.len, n.cx, n.cy); pinch = n; return; }
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true; this.touched = true;
        this.media?.classList.add('drag');
        this.x = d.ox + dx; this.y = d.swipe ? d.oy : d.oy + dy;
        this.apply();
      });
      const up = (e) => {
        fingers.delete(e.pointerId);
        if (fingers.size < 2) pinch = null;
        if (!d) return;
        const was = d; d = null;
        this.media?.classList.remove('drag');
        if (was.swipe && was.moved) { const dx = e.clientX - was.x; this.touched = false; this.fit(); if (e.type === 'pointerup' && Math.abs(dx) > 55) this.go(dx < 0 ? 1 : -1); return; }
        if (e.type === 'pointerup' && !was.moved) tap = was;
      };
      // 等到 click 再关：触屏上抬手后才补发点击，关早了会点到底下的图，又打开一张。
      st.addEventListener('click', () => {
        const was = tap;
        tap = null;
        if (!was) return;
        if (this.narrow && !this.side.hidden) this.toggleSide(); // 点信息栏旁边露出的地方，先收起信息栏
        else if (!was.onPic) this.close(); // 点空白处关闭
      });
      st.addEventListener('contextmenu', (e) => this.app.menuAt(e, (at) => BM.postMenu(this.app, this.post, at, this)));
      st.addEventListener('pointerup', up);
      st.addEventListener('pointercancel', up);
      st.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        const r = st.getBoundingClientRect();
        if (this.touched || this.mode === 'width') { this.mode = 'fit'; this.fit(); } else this.zoom(1 / this.s, e.clientX - r.left, e.clientY - r.top);
      });
    }

    onKey(e) {
      if (e.composedPath()[0]?.matches?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, p = this.post, { app } = this;
      const act = {
        ArrowLeft: () => this.go(-1), ArrowRight: () => this.go(1), Escape: () => (app.closeMenu() ? 0 : this.close()), ' ': () => this.toggleSlide(),
        d: () => app.download([p]), s: () => app.star([p]).then(() => this.el && this.renderSide()), o: () => open(p.url, '_blank', 'noopener'), i: () => this.toggleSide(), n: () => this.toggleNotes(),
        w: () => { this.mode = this.mode === 'width' ? 'fit' : 'width'; this.fit(); }, Home: () => this.list[0] && this.show(this.list[0]),
        ...(this.pile.length && { ArrowUp: () => this.turn(-1), ArrowDown: () => this.turn(1) }),
        '+': () => this.zoom(1.25, this.stage.clientWidth / 2, this.stage.clientHeight / 2), '=': () => this.zoom(1.25, this.stage.clientWidth / 2, this.stage.clientHeight / 2), '-': () => this.zoom(0.8, this.stage.clientWidth / 2, this.stage.clientHeight / 2),
      }[k];
      e.stopImmediatePropagation();
      if (act) { e.preventDefault(); act(); }
    }
    // 信息栏在左边还是右边。换边的按钮在信息栏标题右端。
    placeSide() {
      const left = !!BM.settings.infoLeft, t = `信息栏移到${left ? '右' : '左'}侧`;
      this.el.classList.toggle('flip', left);
      this.swapBtn.title = t; this.swapBtn.setAttribute('aria-label', t);
    }
    toggleSide() { this.side.hidden = !this.side.hidden; if (!this.narrow) this.app.savePref({ infoPane: !this.side.hidden }, true); }

    // ---------- 放映 ----------
    toggleSlide() { this.sliding ? this.stopSlide() : this.startSlide(); }
    startSlide() { this.sliding = true; this.playBtn.replaceChildren(icon('pause', 17)); this.app.toast(`自动放映，每 ${BM.settings.slideSec} 秒一张`); if (this.media?.tagName === 'VIDEO') this.media.loop = false; else this.armSlide(); }
    stopSlide() { this.sliding = false; clearTimeout(this.timer); this.playBtn?.replaceChildren(icon('play', 17)); if (this.media?.tagName === 'VIDEO') this.media.loop = true; }
    armSlide() { clearTimeout(this.timer); if (this.sliding) this.timer = setTimeout(() => (this.app._menu ? this.armSlide() : this.go(1)), BM.settings.slideSec * 1000); } // 正在选菜单时先不换

    // ---------- 图上译注 ----------
    async toggleNotes() {
      this.stage.querySelectorAll('.nt').forEach((n) => BM.drop(n));
      if (this.notesOn) return void (this.notesOn = false);
      const post = this.post;
      try {
        const list = (await this.app.source.notes(post)) || [];
        if (this.post !== post) return;
        if (!list.length) return this.app.toast('没有译注');
        this.notesOn = true;
        for (const n of list) {
          const el = h('div', { class: 'nt' }, h('span', {}, n.text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
          el._n = n;
          this.stage.append(el);
        }
        this.placeNotes();
      } catch (e) { this.app.toast(e.message, true); }
    }
    placeNotes() {
      for (const el of this.stage.querySelectorAll('.nt')) {
        const n = el._n;
        Object.assign(el.style, { left: this.x + n.x * this.s + 'px', top: this.y + n.y * this.s + 'px', width: n.w * this.s + 'px', height: n.h * this.s + 'px' });
      }
    }

    // ---------- 右栏 ----------
    renderSide() {
      const p = this.post, { app } = this, site = BM.siteOf(p.site);
      const kv = (k, v) => v ? [h('dt', {}, k), h('dd', {}, v)] : [];
      const btn = (ic, label, fn, props = {}) => h('button', { type: 'button', onclick: fn, ...props }, icon(ic, 15), label);
      const rating = { g: p.levels3 ? '安全' : '全年龄', s: '轻微', q: '存疑', e: '限制级' }[p.rating];
      const src = BM.sourceUrl(p.source), srcLink = src && h('a', { href: src, target: '_blank', rel: 'noopener noreferrer', title: src }, BM.hostName(src));
      const artist = BM.artistsOf(p), api = { ...app.tagApi, setState: ({ tags }) => this.jumpTag(tags[0]) };
      const groups = {};
      for (const t of p.tags) (groups[BM.typeOf(t, p)] ||= []).push(t);
      BM.wantTr(p.tags.filter((t) => BM.typeOf(t, p) !== 'artist'));
      const found = h('div', { class: 'found' });
      const starBtn = btn('star', app.starred.has(p.key) ? '已收藏' : '收藏', async () => { await app.star([p]); this.renderSide(); }, { 'aria-pressed': String(app.starred.has(p.key)), title: 'S' });
      const keep = this.side.scrollTop;
      this.side.replaceChildren(
        h('h3', {}, h('span', { style: { width: '9px', height: '9px', borderRadius: '50%', background: BM.RC[p.rating] || '#888' } }), `${site?.short || p.site} #${p.id}`, this.swapBtn),
        h('div', { class: 'acts' },
          btn('down', '下载原图', () => app.download([p]), { title: 'D' }), starBtn,
          btn('open', '原站页面', () => open(p.url, '_blank', 'noopener'), { title: 'O' }),
          btn('search', '以图搜图', (e) => app.menu(e.currentTarget, BM.reverseLinks(p))),
          btn('globe', '查找同图', () => this.findElsewhere(p, found), { title: '按 MD5 在其他站点查找' }),
          btn('copy', '复制标签', (e) => app.menu(e.currentTarget, BM.copyMenu(app, p)))),
        found,
        h('dl', { class: 'kv' },
          kv('画师', artist.length ? artist.map((a, i) => [i ? '、' : '', h('a', { href: '#', class: 't-artist', onclick: (e) => { e.preventDefault(); this.jumpTag(a); }, oncontextmenu: (e) => app.menuAt(e, (at) => BM.tagMenu(api, a, 'artist', p, at)) }, a.replace(/_/g, ' '))]).flat() : ''),
          kv('分级', rating), kv('评分', p.score != null ? `${p.score}${p.fav != null ? `，${p.fav} 人收藏` : ''}` : ''), kv('尺寸', p.w ? `${p.w} × ${p.h}` : ''), kv('文件', [p.ext?.toUpperCase(), BM.fmtSize(p.size), BM.fmtDur(p.duration)].filter(Boolean).join('，')),
          kv('上传', [BM.fmtDate(p.created), p.uploader].filter(Boolean).join('，')), kv('来源', srcLink || p.source),
          kv('同组', p.parent || p.hasChildren ? h('a', { href: '#', onclick: (e) => { e.preventDefault(); this.jumpTag(`parent:${p.parent || p.id}`); } }, '查看') : ''),
          kv('同图', p.twins ? p.twins.map((t) => h('a', { href: t.url, target: '_blank', rel: 'noopener', style: { marginRight: '8px' } }, BM.siteOf(t.site)?.short)) : '')),
        h('div', { class: 'tags' }, BM.TYPES.filter((t) => groups[t]).flatMap((ty) => [h('h4', {}, BM.TYPE_NAMES[ty]), ...groups[ty].map((t) => BM.tagRow(api, t, ty, 0, p))])),
        h('details', {}, h('summary', {}, '快捷键'), h('dl', { class: 'kv' }, HELP.map(([k, v]) => kv(k, v)))));
      this.side.scrollTop = keep;
    }
    async jumpTag(t) { this.close(); if (this.leaving) await this.gone; this.app.jumpTag(t); } // 等那条浏览记录退掉再换网址
    async findElsewhere(p, box) {
      if (!p.md5) { try { await this.app.source.resolve(p); } catch {} }
      if (!p.md5) return box.replaceChildren('缺少 MD5，无法查找。可改用以图搜图。');
      box.replaceChildren('正在查找…');
      const sites = BM.allSites().filter((s) => s.host !== p.site && !s.apiKey && !BM.settings.disabled[s.host]);
      const hits = [];
      let bad = 0, left = sites.length;
      const show = () => {
        if (this.post !== p) return;
        box.replaceChildren(...(hits.length ? ['同图：', ...hits.map(([s, x]) => h('a', { href: x.url, target: '_blank', rel: 'noopener', style: { marginRight: '10px' } }, `${s.short}（${x.tags} 个标签）`))] : left ? [] : [`在 ${sites.length - bad} 个站点中未找到相同文件`]), left ? ` 剩余 ${left} 个站点…` : '', !left && bad ? `（${bad} 个站点查询失败）` : '');
      };
      show();
      await Promise.all(sites.map(async (s) => {
        try { for (const x of (await Promise.race([BM.act.md5(s.host, p.md5), BM.sleep(10000).then(() => { throw 0; })])) || []) hits.push([s, x]); } catch { bad++; }
        left--;
        show();
      }));
    }
  };
})();

// ===== app.js =====
// 总控：状态 → 查询 → 抓取 → 本地筛选 → 图墙。站内页面和聚合页共用。
(() => {
  const BM = NS.BM, { h, icon } = BM;
  const AUTO_PAGES = 8; // 本地筛得太狠时，最多自动连翻几页就停下来问
  // 按下的这一次作废，连同松手后补发的点击。
  const mute = (e) => {
    const stop = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    stop(e);
    addEventListener('click', stop, { capture: true, once: true });
    addEventListener('pointerdown', () => removeEventListener('click', stop, true), { capture: true, once: true }); // 按下后拖走了，就没有点击
  };

  BM.App = class {
    constructor(o) {
      Object.assign(this, { site: null, canNative: false, canFollow: false, onUrl: () => {}, onNative: null, nativePosts: 0 }, o);
      this.state = o.state || BM.emptyState();
      this.reset();
      this.picked = new Set(); this.starred = new Set(); this.seen = new Set(); this.seenBefore = new Set(); this.expanded = new Set();
      this.ovHost = h('div');
      this.overlay = BM.shadow(this.ovHost);
      this.toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
      BM.say = (...a) => this.toast(...a);
      this.overlay.append(this.toasts);
      this.viewer = new BM.Viewer(this);
      this.grid = new BM.Grid(this);
      this.panel = new BM.Panel(this);
      this.learnedRatio = BM.debounce(() => (this.state.orient ? this.refilter() : 0), 300);
      this.searchSoon = BM.debounce(() => this.search(), 260);
      const retr = BM.debounce(() => { this.panel.sync(); this.panel.renderTags(this.visible); if (this.viewer.isOpen) this.viewer.renderSide(); }, 150);
      BM.onTr(retr);
      BM.onSubs(retr);
      BM.store.on('settings', (v) => { // 别的标签页改了设置
        const old = { ...BM.settings };
        Object.assign(BM.settings, v);
        if (['blacklist', 'blackMode', 'layout', 'cols', 'colsAt', 'seen', 'dedupe'].some((k) => old[k] !== BM.settings[k])) this.applyPref();
        this.panel.sync();
      });
      BM.store.on('presets', () => this.panel.renderPresets());
      BM.dl.onChange((ev) => this.dlPill(ev));
      // 给看图器里的标签行用，排除"只搜它"以外的行为差异
      this.tagApi = { app: this, state: this.state, addTag: (t) => { this.addTag(t); this.toast(t[0] === '-' ? `已排除 ${t.slice(1)}` : `已加入搜索 ${t}`); }, openTag: (t) => this.openTag(t), savePref: (p) => this.savePref(p), subHost: (t, p) => this.subHost(t, p), followTag: (...a) => this.followTag(...a) };
    }
    get native() { return this.canNative && BM.settings.layout === 'native'; }
    reset() { this.posts = []; this.links = new Map(); this.keys = new Set(); this.visible = []; this.page = 0; this.more = true; this.loading = false; this.stats = {}; this.waiting = []; this.lost = []; this.error = null; this.reveal = false; this.viewPage = 0; this.dry = 0; }

    // ---------- 状态 ----------
    setState(patch, { from } = {}) {
      const next = { ...this.state, ...patch };
      if (BM.sameState(next, this.state)) { this.panel.sync(); return; }
      const tagsChanged = JSON.stringify(next.tags) !== JSON.stringify(this.state.tags);
      this.state = next;
      this.tagApi.state = next;
      if (BM.settings.sticky && !tagsChanged && !this.plain) this.savePref({ stickyState: this.toKeep() }, true);
      this.panel.sync();
      if (from === 'url') return;
      tagsChanged ? this.search() : this.searchSoon();
    }
    filtersOnly() { const c = BM.compact(this.state); delete c.tags; return c; }
    toKeep() { const c = this.filtersOnly(); if (c.order === 'oldest') delete c.order; return c; } // 「保持筛选」会带到各个站，只有收藏页认得的排序不带
    parse(text) { return (this.site ? BM.engineOf(this.site) : BM.engines.danbooru).parse(text); }
    addTag(t) {
      const name = t.replace(/^[-~]/, ''), rest = this.state.tags.filter((x) => x.replace(/^[-~]/, '') !== name);
      this.setState({ tags: this.state.tags.includes(t) ? this.state.tags : [...rest, t] });
    }
    jumpTag(t) { this.setState({ tags: [t] }); scrollTo({ top: 0 }); }
    async openTag(t) {
      if (!this.site) return this.jumpTag(t);
      const s = { ...this.state, tags: [t] };
      BM.openTab(this.source.url(s, await this.source.plan(s), 1));
    }
    async jump(site) {
      const src = new BM.SiteSource(site, BM.http);
      BM.openTab(BM.buildListUrl(site, this.state, await src.plan(this.state)));
    }
    describe(s) { return BM.describe(s); }

    // ---------- 设置 ----------
    async savePref(p, quiet) {
      if ('seen' in p) p = { logViews: BM.settings.logViews, ...p }; // 一起存下，和旧版本选的「不标记」区分开
      await BM.saveSettings(p);
      if (p.seen === 'hide') { this.seenBefore = new Set(this.seen); this.reveal = false; } // 手动选了「隐藏」：已经变淡的也一起隐藏，之后新看的仍先变淡
      if (quiet) return;
      if ('limit' in p) { this.search(true); }
      else this.applyPref();
      this.panel.sync();
      if ('pinned' in p) this.panel.renderPinned();
    }
    applyPref() {
      const native = BM.settings.layout === 'native' && this.canNative;
      const draw = () => { if (!native) { this.grid.cards.clear(); this.grid.render([], true); } this.refilter(); };
      if (native === this.wasNative) return this.keepPlace(draw);
      this.wasNative = native;
      this.trim();
      this.onLayout?.(native);
      draw();
    }

    // ---------- 查询 ----------
    // silent：首次载入和前进后退时用，不改网址也不滚动。
    async search(force, startPage = 1, { silent } = {}) {
      const ask = (this.ask = (this.ask || 0) + 1);
      let plan;
      try { plan = await this.source.plan(this.state); } catch (e) { return this.fail(e); }
      if (ask !== this.ask) return;
      const same = !force && this.plan && plan.key === this.plan.key && !plan.random && this.page > 0;
      const native = this.canNative && BM.settings.layout === 'native';
      this.plan = same ? Object.assign(this.plan, { local: plan.local, cutoff: plan.cutoff, state: plan.state }) : plan;
      if (!silent) this.onUrl(this.state, this.plan, startPage);
      this.panel.sync();
      if (native && !same && !silent) return this.onNativeSearch(this.state, plan);
      this.remember();
      if (same) return this.refilter(); // 只动了本地条件：不发请求，立刻出结果。正在翻的页也不作废
      const seq = (this.seq = (this.seq || 0) + 1);
      this.plan.onLate = () => seq === this.seq && !this.loading && this.loadMore();
      this.abort?.abort();
      this.abort = new AbortController();
      this.reset();
      this.page = startPage - 1;
      this.expanded.clear();
      this.picked.clear();
      this.setPicking(false);
      this.grid.wall.classList.add('stale');
      if (!silent) { const top = this.grid.host.getBoundingClientRect().top; if (top < 0) scrollBy({ top: top - 8 }); }
      if (this.quick) await this.showQuick();
      await this.loadMore();
      this.booted = true;
    }
    // 数据还没到：先用列表页上现成的图排好，到了原地换成完整的。
    async showQuick() {
      const posts = this.quick;
      this.quick = null;
      if (!posts.length) return;
      this.loading = true;
      this.posts = posts;
      await this.loadMarks(posts);
      await this.compare(posts, 300); // 重复的先叠好再亮出来，图也正好取到了
      this.refilter();
      this.panel.renderTags(this.visible);
      this.loading = false;
      if (this.visible.length) this.onFirst?.();
    }
    async loadMore() {
      if (this.loading || !this.more) return this.pending;
      return (this.pending = this.fetchPages());
    }
    async fetchPages() {
      const seq = this.seq, signal = this.abort?.signal, quick = this.posts[0]?.quick && this.posts, before = quick ? 0 : this.visible.length;
      this.loading = true; this.error = null; this.paused = false;
      this.renderTail();
      this.grid.status();
      const deny = BM.settings.layout === 'native' && this.canNative;
      try {
        for (let i = 0; i < AUTO_PAGES; i++) {
          const r = await this.source.page(this.plan, this.page + 1, signal);
          if (seq !== this.seq) return;
          if (!r.late) this.page++; // 迟到的站补交的图，不算新的一页
          this.waiting = r.waiting || [];
          this.lost.push(...(r.lost || []));
          const fresh = r.posts.filter((p) => !this.keys.has(p.key) && this.keys.add(p.key));
          for (const p of fresh) p._page = this.page;
          if (quick && this.posts === quick) { // 比例沿用先排的那份，差一两个像素也会让图换列
            for (const q of quick) { const p = fresh.find((x) => x.key === q.key); if (p) p.box = q.ratio; }
            this.posts = [];
            this.links = new Map();
          }
          this.posts.push(...fresh);
          // 随机排序每次重新抽，有的站（yande.re）一次可能一张都不给，连空 4 次才算到底。
          this.dry = fresh.length ? 0 : this.dry + 1;
          this.more = this.plan.random ? !r.done && this.dry < 4 : r.more;
          for (const e of r.errors) this.toast(e, true);
          await this.loadMarks(fresh);
          // 先排好的图还摆着，多等一会儿也看不出来；其他时候先出图，比完再叠。
          await this.compare(fresh, this.grid.list[0]?.quick ? 1500 : this.onFirst ? 400 : 0);
          if (seq !== this.seq) return;
          this.loading = true;
          this.grid.wall.classList.remove('stale');
          this.refilter();
          if (this.visible.length) this.onFirst?.();
          if (!this.more || deny || r.late || this.visible.length - before >= 8) break;
          if (i === AUTO_PAGES - 1) this.paused = true;
        }
      } catch (e) {
        if (e.name === 'AbortError' || seq !== this.seq) return;
        this.error = e;
      } finally {
        if (seq === this.seq) {
          this.loading = false;
          this.grid.wall.classList.remove('stale');
          this.renderTail();
          this.grid.status();
          this.panel.renderTags(this.visible);
          this.grid.render(this.visible);
          if (this.plan.hasLate?.()) setTimeout(this.plan.onLate);
          else if (this.grid.near && BM.settings.infinite && !this.error && !this.paused && this.more && !deny) setTimeout(() => seq === this.seq && this.grid.near && this.loadMore(), 150);
        }
      }
    }
    onTail() { if (this.page && BM.settings.infinite && !this.loading && this.more && !this.error && !this.paused && !(this.canNative && BM.settings.layout === 'native')) this.loadMore(); }
    fail(e) { this.error = e; this.loading = false; this.renderTail(); }

    refilter() {
      if (!this.plan) return;
      const S = BM.settings, native = this.canNative && S.layout === 'native';
      const black = BM.parseBlacklist(S.blacklist), blur = S.blackMode === 'blur';
      const seen = S.seen === 'hide' && !this.noSeen ? this.seenBefore : null;
      const test = BM.makeFilter(this.state, { localTags: this.plan.local, when: this.source.when });
      const stats = { black: 0, cond: 0, seen: 0, dup: 0 };
      let out = [];
      for (const p of this.posts) {
        p.blur = false;
        const b = black.length && black.some((r) => BM.matchAll(r, p));
        const why = b && !blur ? 'black' : seen?.has(p.key) ? 'seen' : test(p);
        if (b) p.blur = true;
        if (why) { stats[why]++; if (!this.reveal) continue; p.blur ||= why === 'black'; }
        out.push(p);
      }
      if (S.dedupe && !native && !this.plain) { const r = BM.stackPosts(out, this.expanded, BM.linkSame(this.posts, this.links)); out = r.out; stats.dup = r.folded; } // 原站布局里没地方放「叠」，不动它
      else for (const p of out) p.stack = null;
      this.visible = out; this.stats = stats;
      if (native) this.onNative?.(this.posts, new Set(out.map((p) => p.id)), this);
      else this.grid.render(out);
      this.grid.status();
      if (this.viewer.isOpen) this.viewer.renderPile();
      if (!this.loading) { this.renderTail(); this.panel.renderTags(out); }
    }
    toggleReveal() { this.reveal = !this.reveal; this.refilter(); }
    expandStack(p) { if (!this.expanded.delete(p.key)) this.expanded.add(p.key); this.refilter(); }
    // 工具栏上的「隐藏看过」：在隐藏和原来的样子（淡化或不标记）之间来回切。
    async toggleSeen() {
      const now = BM.settings.seen, on = now !== 'hide';
      if (on) this.seenWas = now;
      await this.savePref({ seen: on ? 'hide' : this.seenWas || 'dim' }, true);
      this.keepPlace(() => this.refilter());
      this.panel.sync();
    }
    // 图墙增减以后，屏幕上还在的第一张留在原来的高度；一张都不在了，就接到后面离得最近的那张。
    keepPlace(run) {
      const { grid } = this, old = this.visible, edge = grid.bar.offsetHeight + 6;
      if (this.native || grid.wall.getBoundingClientRect().top >= 0) return run(); // 还没往下翻
      const seen = old.map((p) => [p, grid.topOf(p)]).filter(([p, y]) => y < innerHeight && y + grid.cards.get(p.key).offsetHeight > edge);
      run();
      const now = new Set(this.visible), stay = seen.find(([p]) => now.has(p));
      if (stay) return scrollBy(0, grid.topOf(stay[0]) - stay[1]);
      const i = old.indexOf(seen[0]?.[0]), next = old.slice(Math.max(0, i)).find((p) => now.has(p)) || this.visible[this.visible.length - 1];
      if (next) scrollBy(0, grid.topOf(next) - edge);
    }
    async toggleDedupe() {
      const on = !BM.settings.dedupe;
      this.savePref({ dedupe: on }, true);
      this.expanded.clear();
      this.refilter();
      if (on) await this.compare(this.posts, 0, true);
    }
    // 取画面来认重复的图。最多等 ms 毫秒就先显示，比完再叠。已经滚进屏幕里的图不再动（all 除外），免得正看着突然挪位。
    async compare(fresh, ms, all) {
      if (!BM.settings.dedupe || this.native || this.plain) return;
      const seq = this.seq;
      let late = false;
      const done = BM.getLooks(this.posts, fresh).then((got) => {
        if (seq !== this.seq) return;
        const still = late && !all && scrollY > 300, mine = new Set(fresh);
        for (const [p, l] of got) p.look = still && mine.has(p) && this.grid.topOf(p) < innerHeight ? null : l;
        BM.linkSame(this.posts, this.links, got.keys());
        if (late && got.size) this.refilter();
      });
      await Promise.race([done, BM.sleep(ms)]);
      late = true;
    }

    renderTail() {
      const g = this.grid, btn = (label, fn) => h('button', { type: 'button', onclick: fn }, label);
      if (this.error) {
        const e = this.error, acts = [btn('重试', () => { this.error = null; this.loadMore(); })];
        if (e.timeout && !this.state.ageN) acts.unshift(btn('仅搜最近一年', () => this.setState({ ageN: 1, ageU: 'y' })), btn('仅搜最近一个月', () => this.setState({ ageN: 1, ageU: 'm' })));
        return g.setTail(h('div', { class: 'err' }, e.message || '网络请求失败'), h('div', { class: 'set' }, acts));
      }
      if (this.loading && this.posts[0]?.quick) return g.setTail();
      if (this.loading) return g.setTail(h('div', { class: 'spin', 'aria-label': '加载中' }), this.page > 0 && h('div', {}, `正在加载第 ${this.page + 1} 页`));
      if (this.paused) return g.setTail(h('div', {}, `已检查 ${this.posts.length} 张，符合条件的较少`), btn('继续加载', () => this.loadMore()));
      const hidden = Object.values(this.stats).reduce((a, b) => a + b, 0);
      if (!this.visible.length) {
        return g.setTail(h('div', { class: 'empty' }, hidden ? `${hidden} 张结果均已被过滤` : this.tip?.() || (this.lost.length && this.lost.length === this.source.sites.length ? '所选站点均未返回结果' : '没有符合条件的图片')), hidden ? btn('显示已过滤的图片', () => this.toggleReveal()) : null,
          this.state.tags.length > 1 && btn(`移除标签「${this.state.tags.at(-1)}」`, () => this.setState({ tags: this.state.tags.slice(0, -1) })), BM.compact(this.filtersOnly()) && Object.keys(this.filtersOnly()).length ? btn('清空筛选', () => this.setState({ ...BM.emptyState(), tags: this.state.tags })) : null);
      }
      g.setTail(this.more ? (BM.settings.infinite ? null : btn('加载下一页', () => this.loadMore())) : h('div', {}, '已全部加载'));
    }

    remember() {
      if (!this.state.tags.length || !(this.site || this.source instanceof BM.MultiSource)) return; // 收藏、关注、观看历史里的搜索不记
      BM.store.get('history', []).then((l) => BM.store.set('history', [BM.compact(this.state), ...l.filter((x) => JSON.stringify(x.tags) !== JSON.stringify(this.state.tags))].slice(0, 30)));
    }

    // ---------- 看过 / 收藏 标记 ----------
    async loadMarks(posts) {
      const got = BM.kv.get(posts.map((p) => `c:${p.key}`));
      // seenBefore 只算打开这一页之前看过的：选了「隐藏」时，刚看完的图先变淡，刷新网页后才隐藏。
      for (const k of BM.seenAmong(posts)) if (!this.seen.has(k)) { this.seen.add(k); this.seenBefore.add(k); }
      for (const p of posts) if (got[`c:${p.key}`]) this.starred.add(p.key);
    }
    isSeen(p) { return this.seen.has(p.key); }
    // noSeen：收藏和观看历史里的图本来就多半看过，「看过」的淡化、隐藏在这两页都不起效。
    faded(p) { return BM.settings.seen !== 'off' && !this.noSeen && this.isSeen(p); }
    // plain 是观看历史页：不去重；在里面翻看也不算新看的，不然时间就乱了。
    logView(p) { if (BM.settings.logViews && !this.plain) BM.act.view(p); }
    markSeen(p) {
      this.logView(p);
      if ((BM.settings.seen === 'off' && !BM.settings.logViews) || this.plain || this.isSeen(p)) return; // 不标记也记下，改回淡化时还认得
      this.fade([p]);
    }
    canFade(posts) { return BM.settings.seen !== 'off' && !this.noSeen && posts.some((p) => !this.isSeen(p)); }
    // 标成看过，不记进观看历史。
    fade(posts) {
      for (const p of posts) if (!this.isSeen(p)) { this.seen.add(p.key); BM.act.seen(p.site, p.id); this.grid.refresh(p); } // 当场变淡
      if (this.native) this.onNative?.(this.posts, new Set(this.visible.map((x) => x.id)), this);
    }
    allStarred(posts) { return posts.length > 0 && posts.every((p) => this.starred.has(p.key)); }
    // 有没收藏的就收藏它们，已经收藏的不动；全都收藏过了才是取消。
    async star(posts) {
      if (this.allStarred(posts)) return this.unstar(posts);
      const fresh = posts.filter((p) => !this.starred.has(p.key));
      try {
        for (const p of fresh) if (p.partial) await this.source.resolve(p);
        BM.act.star(true, fresh.map(BM.packPost));
      } catch (e) { return this.toast(e.message, true); }
      this.markStar(fresh, true);
      this.toast(fresh.length > 1 ? `已收藏 ${fresh.length} 张` : '已收藏', false, 'star');
      this.syncFav(fresh, true);
    }
    unstar(posts) {
      const old = BM.act.star(false, posts);
      this.markStar(posts, false);
      this.syncFav(posts, false);
      const back = this.onUnstar?.(posts);
      this.toast(`已取消收藏${posts.length > 1 ? ` ${posts.length} 张` : ''}`, false, '', { label: '撤销', run: () => {
        BM.act.unstarred(old);
        this.markStar(posts, true);
        this.syncFav(posts, true);
        back?.();
        this.toast(posts.length > 1 ? `已恢复 ${posts.length} 张收藏` : '已恢复收藏');
      } });
    }
    markStar(posts, on) {
      for (const p of posts) { on ? this.starred.add(p.key) : this.starred.delete(p.key); this.grid.refresh(p); }
      this.pickBar(); // 「收藏」和「取消收藏」要跟着换
      if (this.viewer.isOpen) this.viewer.renderSide();
      this.onStar?.();
    }
    // 站内收藏在后台跟着加、跟着取消，没办成才提示。没登录的只说一次，免得每收藏一张都弹。
    async syncFav(posts, on) {
      const r = await BM.sendFav(posts, on);
      if (r?.fail) return this.toast(`${r.fail > 1 ? `${r.fail} 张` : ''}${on ? '未能加入' : '未能移出'}站内收藏：${r.why}`, true);
      if (!r?.login || !on || this.toldLogin || !posts.some((p) => this.starred.has(p.key))) return;
      this.toldLogin = true;
      this.toast(`未登录 ${r.site.short}，仅收藏到本地`, false, 'star');
    }

    async openSource(p) {
      try { if (p.partial) await this.source.resolve(p); } catch (e) { return this.toast(e.message, true); }
      this.grid.refresh(p);
      const url = BM.sourceUrl(p.source);
      url ? BM.openTab(url) : this.toast(p.source ? `来源不是网址：${p.source}` : '未填写来源');
    }

    // ---------- 下载 ----------
    async download(posts, zip) {
      const items = [];
      let bad = 0, n = 0;
      for (const p of posts) {
        n++;
        if (p.partial || !p.file || (!p.byType?.artist && /\{artist\}/.test(BM.settings.nameTpl))) {
          if (posts.length > 1) this.toast(`正在获取原图地址 ${n} / ${posts.length}`, false, 'dl');
          try { await this.source.resolve(p); } catch {}
        }
        const url = p.file || p.sample;
        if (!url) { bad++; continue; }
        items.push({ url, filename: BM.fileName(p, BM.settings.nameTpl), tags: BM.settings.sidecar ? p.tags.join(', ') : null });
      }
      if (items.length > 1 && !zip && !BM.dlFolders() && !(await BM.store.get('dlHint', 0))) { BM.store.set('dlHint', 1); this.toast('浏览器询问是否允许下载多个文件时，请选择「允许」', true); }
      if (items.length) BM.dl.add(items, zip);
      if (!items.length || bad) this.toast(items.length ? `${bad} 张无法获取原图，已跳过` : '无法获取原图地址，可能需要登录', true, 'dl');
      else BM.drop(this.toasts.querySelector('[data-slot=dl]'));
    }
    // 左下角的进度条：下完自己消失，有失败的留着等重试。
    dlPill(ev) {
      if (ev?.error) return this.toast(ev.error, true);
      if (ev?.finished) this.toast(`下载完成，共 ${ev.finished} 张`);
      const s = BM.dl.state, b = (t, fn) => h('button', { type: 'button', onclick: fn }, t);
      BM.drop(this.pill); this.pill = null;
      if (!s.waiting && !s.fail) return;
      this.pill = h('div', { class: 'pill', role: 'status' },
        s.waiting ? [h('div', { class: 'spin' }), ev?.zipping ? '正在打包…' : `正在下载 ${s.done} / ${s.total}`, s.waiting > 3 && b('停止', () => BM.dl.cancel())] : [`${s.fail} 张下载失败：${s.why}`, b('重试', () => BM.dl.retry()), b('关闭', () => BM.dl.drop())]);
      this.overlay.append(this.pill);
    }

    // ---------- 多选 ----------
    setPicking(on) {
      this.picking = on;
      if (!on) this.picked.clear();
      this.grid.wall.classList.toggle('picking', on);
      this.grid.refreshAll(); this.grid.status(); this.pickBar();
    }
    pick(p) { this.picked.has(p.key) ? this.picked.delete(p.key) : this.picked.add(p.key); this.afterPick(); this.grid.refresh(p); }
    pickMany(list) { for (const p of list) this.picked.add(p.key); this.afterPick(); this.grid.refreshAll(); }
    afterPick() { if (!this.picking) { this.picking = true; this.grid.wall.classList.add('picking'); this.grid.status(); } this.pickBar(); }
    pickBar() {
      BM.drop(this.bar); this.bar = null;
      if (!this.picking) return;
      const get = () => this.visible.filter((p) => this.picked.has(p.key)), n = get().length;
      const b = (ic, label, fn) => h('button', { type: 'button', disabled: !n && fn !== all, onclick: fn }, ic && icon(ic, 15), label);
      const all = () => (n === this.visible.length ? (this.picked.clear(), this.grid.refreshAll(), this.pickBar()) : this.pickMany(this.visible));
      const zip = b('down', '打包 zip', () => this.download(get(), true)), one = b(BM.dlFolders() ? 'down' : null, '逐张下载', () => this.download(get()));
      this.bar = h('div', { class: 'pickbar' }, h('b', {}, n ? `已选 ${n} 张` : '点击图片选择，按住 Shift 连选'), b(null, n && n === this.visible.length ? '全不选' : '全选', all),
        ...(BM.dlFolders() ? [one, zip] : [zip, one]), b('star', this.allStarred(get()) ? '取消收藏' : '收藏', () => this.star(get())), this.moveTo && b('folder', '移到分组', (e) => this.moveTo(get(), e.currentTarget)), b('copy', '复制链接', () => this.copy(get().map((p) => p.url).join('\n'))),
        h('button', { type: 'button', 'aria-label': '退出多选', onclick: () => this.setPicking(false) }, icon('close', 15)));
      this.overlay.append(this.bar);
    }

    // ---------- 杂项 ----------
    open(p) { this.viewer.open(p); }
    slideshow() { if (!this.visible.length) return this.toast('没有可放映的图片', true); this.viewer.open((!this.noSeen && this.visible.find((p) => !this.isSeen(p))) || this.visible[0]); this.viewer.startSlide(); }
    viewerClosed(p) {
      const c = this.grid.cards.get(p.key);
      this.grid.refreshAll();
      if (c?.isConnected) { const r = c.getBoundingClientRect(); if (r.bottom < 60 || r.top > innerHeight - 60) c.scrollIntoView({ block: 'center' }); }
    }
    // ---------- 关注 ----------
    // 关注图墙上方的整个搜索
    follow() {
      const state = BM.subState(this.state);
      if (!Object.keys(state).length) return this.toast('请先搜索画师、作品或标签', true);
      const t = state.tags?.length === 1 ? state.tags[0] : '', type = t && BM.canFollow(BM.typeOf(t)) ? BM.typeOf(t) : 'search';
      this.subscribe({ host: this.site.host, name: this.describe(BM.expand(state)), type, state });
    }
    subscribe(o) {
      try { BM.act.follow(o); } catch (e) { return this.toast(e.message, true); }
      this.toast(`已关注「${o.name}」`);
    }
    // after：名单变了以后还要做什么，取消和撤销时都会调用
    unfollow(sub, name, after) {
      const old = BM.act.unfollow(sub.id);
      after?.();
      this.toast(`已取消关注「${name}」`, false, '', { label: '撤销', run: () => { BM.act.refollow(old); after?.(); this.toast(`已恢复关注「${name}」`); } });
    }
    // 聚合页没有单一站点，就用图所在的站。
    subHost(t, post) { return post?.site || this.site?.host || this.visible.find((p) => p.tagSet.has(t))?.site; }
    // 标签旁的关注按钮：没订就订，订了就取消。正开着筛选时，问一下要不要一起带上。
    followTag(anchor, t, type, post) {
      const host = this.subHost(t, post), old = BM.subOf(host, t), name = BM.tr(t) || t.replace(/_/g, ' ');
      if (!host) return;
      if (old) return this.unfollow(old, name);
      const f = BM.subState(this.filtersOnly()), go = (extra) => this.subscribe({ host, name: Object.keys(extra).length ? this.describe(BM.expand({ ...extra, tags: [t] })) : name, type, state: { ...extra, tags: [t] } });
      if (!Object.keys(f).length) return go({});
      this.menu(anchor, [{ label: `关注「${name}」的全部作品`, run: () => go({}) }, { label: `仅关注符合筛选条件的：${this.describe(BM.expand(f))}`, run: () => go(f) }]);
    }
    // 加进黑名单，或者移出来。
    block(t, on) {
      const set = (v) => this.savePref({ blacklist: BM.setBlock(BM.settings.blacklist, t, v) }), name = BM.tr(t) || t.replace(/_/g, ' ');
      set(on);
      this.toast(on ? `已将「${name}」加入黑名单` : `已将「${name}」移出黑名单`, false, 'block', { label: '撤销', run: () => set(!on) });
    }
    askPage(anchor) {
      const i = h('input', { type: 'text', inputmode: 'numeric', placeholder: '页码，回车跳转' });
      i.addEventListener('keydown', (e) => { const n = parseInt(i.value); if (e.key === 'Enter' && n > 0) { this.closeMenu(); this.search(true, n); } if (e.key === 'Escape') this.closeMenu(); });
      this.menu(anchor, [], i);
      i.focus();
    }
    // 多站搜索时有的站没给结果：说明原因，可以打开那个站去验证或登录。
    askLost(anchor) {
      this.menu(anchor, [...this.lost.map(({ site }) => ({ label: `打开 ${site.short}`, href: site.base })), { label: '重新搜索', run: () => this.search(true) }],
        this.lost.map(({ site, why }) => h('p', { class: 'ask' }, `${site.short}：${why}`)));
    }
    copy(t) {
      navigator.clipboard.writeText(t).catch(() => { if (typeof GM_setClipboard !== 'function') throw 0; GM_setClipboard(t); }).then(() => this.toast('已复制'), () => this.toast('无法写入剪贴板', true));
    }
    // act：提示里带的按钮 {label, run}，比如「撤销」，这种提示多留一会儿。
    // acts 是一个或几个按钮；带 stay 的点了以后提示还留着。
    toast(t, bad, slot, acts) {
      const old = slot && this.toasts.querySelector(`[data-slot=${slot}]`);
      const el = h('div', { class: `toast${bad ? ' bad' : ''}`, dataset: slot ? { slot } : {} }, t, [].concat(acts || []).map((act) => h('button', { type: 'button', onclick: () => { if (!act.stay) BM.drop(el); act.run(); } }, act.label)));
      old ? old.replaceWith(el) : this.toasts.append(el);
      this.overlay.append(this.toasts);
      while (this.toasts.children.length > 3) BM.drop(this.toasts.firstChild);
      const ms = acts ? 8000 : bad ? 5000 : 2400;
      // 有按钮的，切到别的标签页时先不收，回来再计时
      const end = () => (acts && document.hidden ? document.addEventListener('visibilitychange', () => setTimeout(end, ms), { once: true }) : BM.drop(el));
      setTimeout(end, ms);
    }
    // 右键菜单：在鼠标的位置弹出。get 返回菜单项。
    menuAt(e, get) {
      if (!BM.ownsMenu(e)) return;
      e.preventDefault(); e.stopPropagation();
      const at = { x: e.clientX, y: e.clientY };
      this.menu(at, get(at));
    }
    // anchor 是按钮，或者鼠标的位置 {x, y}。
    // items：{label, run} 或 {label, href}，还可以有 icon、key（快捷键）、sub（下一级的 items）；{head} 是一行说明，'-' 是分隔线，空的跳过。
    menu(anchor, items, extra) {
      this.closeMenu();
      const point = !anchor.getBoundingClientRect, r = point ? { left: anchor.x, top: anchor.y, bottom: anchor.y } : anchor.getBoundingClientRect(), gap = point ? 0 : 4, W = document.documentElement.clientWidth || innerWidth; // 不算滚动条
      const off = new AbortController(), on = (type, fn) => addEventListener(type, fn, { capture: true, signal: off.signal });
      let fly = null, timer;
      const open = (it, row) => { // 展开 it 的下一级；it 没有下一级就只是收起
        clearTimeout(timer);
        if (fly?.it === it) return;
        if (fly) { BM.drop(fly.el); fly.row.classList.remove('on'); fly = null; }
        if (!it.sub) return;
        const el = h('div', { class: 'menu', onmouseenter: () => clearTimeout(timer) }, draw(it.sub)), a = m.getBoundingClientRect(), b = row.getBoundingClientRect();
        fly = { it, row, el };
        row.classList.add('on');
        m.append(el); // 放在 m 里面，点它就不算点外面
        el.style.left = Math.max(6, a.right + el.offsetWidth > W - 6 ? a.left - el.offsetWidth + 3 : a.right - 3) + 'px';
        el.style.top = Math.max(6, Math.min(b.top - 5, innerHeight - el.offsetHeight - 6)) + 'px';
      };
      const draw = (list, top) => {
        const l = list.filter(Boolean).filter((it, i, a) => it !== '-' || (i && a[i + 1] && a[i + 1] !== '-')); // 首尾和连着的分隔线不要
        return l.map((it) => {
          if (it === '-') return h('hr');
          if (it.head) return h('p', { class: 'ask' }, it.head);
          const kids = [it.icon && icon(it.icon, 15), h('span', {}, it.label), it.key && h('kbd', {}, it.key), it.sub && icon('right', 13)];
          const hover = top && { onmouseenter: (e) => { const row = e.currentTarget; clearTimeout(timer); timer = setTimeout(() => open(it, row), 120); } };
          if (it.href) return h('a', { href: it.href, target: '_blank', rel: 'noopener noreferrer', onclick: () => this.closeMenu(), ...hover }, kids);
          return h('button', { type: 'button', 'aria-haspopup': it.sub ? 'menu' : null, onclick: (e) => { if (it.sub) return open(it, e.currentTarget); this.closeMenu(); it.run(); }, ...hover }, kids);
        });
      };
      const m = h('div', { class: 'menu' }, extra, draw(items, true));
      this.overlay.append(m);
      const H = m.offsetHeight, down = r.bottom + gap, up = r.top - gap - H;
      m.style.left = Math.max(6, Math.min(r.left, W - m.offsetWidth - 8)) + 'px';
      m.style.top = Math.max(6, down + H <= innerHeight ? down : up >= 6 || !point ? up : innerHeight - H - 6) + 'px';
      this._menu = m;
      this._off = () => { clearTimeout(timer); off.abort(); };
      const inside = (e) => e.composedPath().includes(m);
      on('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.closeMenu(); } });
      setTimeout(() => this._menu === m && on('pointerdown', (e) => {
        if (inside(e)) return;
        this.closeMenu();
        if (point && !e.button) mute(e); // 右键菜单铺在图上，点旁边只是收起菜单，不能顺带打开底下的图
      }));
      if (!point) return;
      on('wheel', (e) => { if (!inside(e)) this.closeMenu(); });
      m.addEventListener('contextmenu', (e) => { if (!e.target.closest('a')) e.preventDefault(); }); // 链接上留着浏览器的菜单
    }
    closeMenu() { if (!this._menu) return false; BM.drop(this._menu); this._menu = null; this._off(); return true; }

    // 侧栏放不下面板时，把整个面板挪进左侧抽屉；关掉再放回原位。
    toggleDrawer(focus) {
      if (this.drawer) { this.home.replaceWith(this.panel.host); BM.drop(this.drawer); BM.drop(this.scrim); this.drawer = null; this.trim(); setTimeout(() => this.markPanel?.(), 100); return; }
      this.home = h('div', { style: { height: this.panel.host.offsetHeight + 'px' } });
      if (this.panel.host.isConnected) this.panel.host.replaceWith(this.home);
      this.scrim = h('div', { class: 'scrim', onclick: () => this.toggleDrawer() });
      this.drawer = h('div', { class: 'drawer' }, this.panel.host);
      this.overlay.append(this.scrim, this.drawer);
      this.trim();
      this.drawer.addEventListener('keydown', (e) => e.key === 'Escape' && this.toggleDrawer());
      if (focus) this.panel.search.input.focus();
    }
    // brief（聚合页）：窄屏上面板只留搜索框，其余的点「筛选」在抽屉里看，免得把图挤到好几屏以下。
    // stick（图站页面）：面板跟着屏幕走。原站布局下面还有站点自己的标签栏，跟着走会盖住它。
    trim() {
      const { host } = this.panel;
      host.toggleAttribute('data-brief', !!this.brief && !this.drawer);
      host.toggleAttribute('data-stick', !this.brief && !this.native && !this.drawer);
    }
    watchPanel() {
      const small = matchMedia('(max-width:820px)');
      let seen = false;
      const mark = this.markPanel = () => { if (!this.drawer) this.grid.fBtn.hidden = seen && !(this.brief && small.matches); };
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; mark(); }).observe(this.panel.host);
      small.addEventListener('change', mark);
      this.trim();
      // 滚动时记下看到第几页，写回网址，刷新后回到附近。
      addEventListener('scroll', BM.debounce(() => {
        if (!this.visible.length || this.viewer.isOpen) return;
        // 多试几个点：一个点可能正好落在图和图的缝隙里。
        const r = this.grid.host.getBoundingClientRect();
        let p;
        for (const [fx, y] of [[0.5, 160], [0.45, 190], [0.3, 240], [0.7, 300]]) if ((p = this.grid.root.elementFromPoint(r.left + r.width * fx, Math.min(innerHeight - 5, y))?.closest?.('.card')?._post)) { this.grid.pin(p, Math.min(innerHeight - 5, y)); break; }
        if (p?._page && p._page !== this.viewPage) { this.viewPage = p._page; this.grid.status(); this.onUrl(this.state, this.plan, p._page, true); }
      }, 250), { passive: true });
    }
  };
})();

// ===== hub-css.js =====
// 聚合页的样式，叠加在 styles.js 的通用样式上。
(() => {
  NS.BM.HUB_CSS = `
.page{font:14px/1.55 "Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;background:var(--bg);color:var(--fg);min-height:100vh;text-align:left}
button,input,select,textarea{font:inherit;color:inherit}
button{background:var(--ctl);border:0;border-radius:6px;height:30px;padding:0 12px;cursor:pointer}button:hover{background:var(--ctl2)}
button.main{background:var(--acc);color:var(--on)}
button[aria-pressed=true],button[aria-selected=true]{background:var(--acc);color:var(--on)}
button:disabled{opacity:.4;cursor:default}
input[type=text],input[type=password],input[type=number],select,textarea{background:var(--ctl);border:1px solid var(--line);border-radius:6px;padding:0 9px;height:32px;width:100%}
select option{background:var(--bg)}
textarea{height:auto;padding:8px 9px;font:12.5px/1.5 Consolas,"Cascadia Mono",monospace;resize:vertical}
input[type=checkbox]{width:16px;height:16px;accent-color:var(--acc);margin:0;flex:none}
:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
a{color:var(--acc)}
.dim{color:var(--dim)}.bad{color:#d9443f}.acts span{align-self:center}.small{font-size:12px}
.subs{max-height:calc(100vh - 8px);overflow:auto;margin:0 -7px;padding:0 7px 8px}.subs:is(.stars,.days){max-height:55vh;margin-bottom:10px;border-bottom:1px solid var(--line)}.subs.days{max-height:40vh}
.subs h3{font-size:14px;margin:14px 0 3px}.subs h3:first-child{margin-top:0}
.sub{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:0 2px;margin:0 -7px;padding-left:calc(var(--d,0)*20px);user-select:none}
.tw{flex:none;width:18px;height:28px;padding:0;background:none;color:var(--dim)}.tw:hover{background:none;color:var(--fg)}.tw svg{transition:transform .12s}.tw[aria-expanded=true] svg{transform:rotate(90deg)}.tw:disabled{visibility:hidden}
.sub .nm.add{flex:none;gap:5px;padding:0 7px 0 3px;color:var(--dim)}.sub .nm.add:hover{color:var(--fg)}.sub .none{padding:3px 7px}
.subs .gn{flex:1;width:0;height:28px;margin:0 7px 0 0;padding:0 6px}
.sub.into :is(.nm,.none),.subs h3.into{outline:2px solid var(--acc);outline-offset:-2px;border-radius:6px}
.sub.before::after,.sub.after::after{content:"";position:absolute;z-index:1;left:calc(var(--d,0)*20px + 4px);right:4px;height:2px;border-radius:1px;background:var(--acc);pointer-events:none}.sub.before::after{top:-1px}.sub.after::after{bottom:-1px}
.sub .nm{flex:1;min-width:0;justify-content:flex-start;gap:7px;height:28px;padding:0 7px;background:none}.sub .nm span{flex:0 1 auto;overflow:hidden;text-overflow:ellipsis}.sub .nm small{flex:0 9 auto;overflow:hidden;text-overflow:ellipsis;font-size:12px;color:var(--dim)}.sub .nm[aria-pressed=true] small{color:inherit}
.sub:hover .nm{background:var(--ctl)}.sub .nm[aria-pressed=true]{background:var(--acc);color:var(--on)}.sub .nm[aria-pressed=true] span{color:inherit}
.sub .ic{width:26px;height:28px;padding:0;background:none;color:var(--dim);opacity:0}.sub:hover .ic,.sub .ic:focus-visible{opacity:1}.sub .ic:hover{color:var(--fg);background:var(--ctl2)}
.sub .why{flex-basis:100%;font-size:12px;color:#d9443f;padding:0 7px 4px}
.feedbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:4px}.feedbar .dim{margin:0 auto 0 6px}.feedbar .ck{margin-left:6px}

.sw{display:flex;align-items:center;gap:8px;cursor:pointer}

header{display:flex;gap:18px;align-items:center;padding:10px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
header h1{font-size:16px;margin:0;font-weight:600}
nav{display:flex;gap:4px;flex-wrap:wrap}nav button{background:none}nav button:hover{background:var(--ctl)}nav button[aria-selected=true]{background:var(--acc)}
.cols{display:grid;grid-template-columns:300px minmax(0,1fr);gap:20px;padding:14px 20px}
/* 左栏整个留在屏幕上：站点按钮和名单在上面，筛选面板占剩下的高度，自己滚动 */
@media(min-width:821px){.left{position:sticky;top:0;align-self:start;display:flex;flex-direction:column;max-height:100vh;margin-top:-8px;padding-top:8px}.left>*{flex:none}
.left>.pbox{flex:0 1 auto;min-height:0;overflow:hidden auto;scrollbar-gutter:stable;margin:0 -12px 0 -7px;padding:0 5px 0 7px}}
.srcs{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px}.srcs button{height:28px;padding:0 10px}
.pagebody{max-width:820px;margin:0 auto;padding:22px 20px 80px}
.pagebody h2{font-size:17px;margin:30px 0 8px;font-weight:600}.pagebody h2:first-child{margin-top:0}
.pagebody p{margin:4px 0 10px;max-width:68ch}
.ver h3{font-size:15px;margin:22px 0 4px;font-weight:600}.ver h3 span{margin-left:10px;font-weight:400}.ver ul{margin:0;padding-left:20px;max-width:68ch}.ver li{margin:3px 0}
.f{display:grid;grid-template-columns:170px minmax(0,1fr);gap:6px 16px;align-items:center;margin:9px 0}
.f .h{grid-column:2;font-size:12.5px;color:var(--dim)}
.f code,.pagebody code{background:var(--ctl);border-radius:4px;padding:1px 5px;font:12.5px Consolas,monospace;overflow-wrap:anywhere}
.checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px 14px}
.bars{display:grid;grid-template-columns:minmax(0,190px) minmax(0,1fr) auto;gap:4px 10px;align-items:center}
.bars button{display:block;background:none;padding:0;height:24px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bars button:hover{text-decoration:underline;background:none}
.bars i{display:block;height:10px;border-radius:0 3px 3px 0;background:var(--acc)}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
@media(hover:none){.sub .ic{opacity:1;width:34px}}
@media(max-width:820px){.subs,.subs:is(.stars,.days){max-height:240px}.cols{grid-template-columns:minmax(0,1fr)}.f{grid-template-columns:1fr}.f .h{grid-column:1}}
`;
})();

// ===== tree.js =====
// 左边的分组树，和按住拖动。关注页、收藏页共用。
(() => {
  const BM = NS.BM, { h, icon } = BM, SHUT = 'groupsShut'; // 哪些分组是收起来的，只管这台电脑

  // ---------- 按住拖动 ----------
  // 鼠标挪开几像素就算拖；手指要先按住一会儿，免得和滚动打架。
  // pick(e)：从这里能拖走什么，返回 {label, img…}；aim(x, y, what)：指着哪里，顺便画出提示；drop(what, spot)：放下。
  BM.onDrag = (el, { pick, aim, drop, layer, scroller, busy }) => {
    let live = null;
    el.addEventListener('dragstart', (e) => live && e.preventDefault()); // 链接自带的拖动让开
    el.addEventListener('touchmove', (e) => live?.ghost && e.cancelable && e.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary || live || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const what = pick(e);
      if (!what) return;
      const me = (live = {}), x0 = e.clientX, y0 = e.clientY;
      let x = x0, y = y0;
      what.touch = e.pointerType === 'touch';
      const put = () => { me.ghost.style.transform = `translate(${Math.min(x + 14, innerWidth - 60)}px,${y + 12}px)`; };
      const tick = () => {
        if (live !== me) return;
        const box = scroller(), r = box.getBoundingClientRect();
        if (x > r.left && x < r.right) { if (y > r.top - 20 && y < r.top + 26) box.scrollTop -= 7; else if (y > r.bottom - 26 && y < r.bottom + 20) box.scrollTop += 7; } // 拖到边上，名单自己滚
        me.ghost.classList.toggle('no', !aim(x, y, what));
        requestAnimationFrame(tick);
      };
      const begin = () => {
        me.ghost = h('div', { class: 'ghost' }, what.img && h('img', { src: what.img, alt: '' }), what.label);
        layer().append(me.ghost);
        try { el.setPointerCapture(e.pointerId); } catch {}
        busy(true); put(); tick();
      };
      const wait = what.touch && setTimeout(begin, 350);
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        x = ev.clientX; y = ev.clientY;
        if (!me.ghost) {
          const far = Math.hypot(x - x0, y - y0);
          if (what.touch) { if (far > 10) end(false); return; }
          if (far < 6) return;
          begin();
        }
        put();
      };
      const up = (ev) => ev.pointerId === e.pointerId && end(ev.type === 'pointerup');
      const key = (ev) => { if (ev.key === 'Escape' && me.ghost) { ev.stopPropagation(); end(false); } };
      const hold = (ev) => me.ghost && ev.preventDefault();
      const all = { pointermove: move, pointerup: up, pointercancel: up, keydown: key, contextmenu: hold };
      const end = (ok) => {
        clearTimeout(wait);
        live = null;
        for (const t in all) removeEventListener(t, all[t], true);
        if (!me.ghost) return;
        const spot = ok && aim(x, y, what);
        aim(-1, -1, what);
        BM.drop(me.ghost);
        const mute = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); }; // 松手会带出一次点击，不算
        addEventListener('click', mute, true);
        setTimeout(() => removeEventListener('click', mute, true), 60);
        busy(false);
        if (spot) drop(what, spot);
      };
      for (const t in all) addEventListener(t, all[t], true);
    });
  };

  // 这个标签页里正在看哪个分组，刷新后接着看。不给 v 就是读。
  BM.lastPick = (kind, v) => {
    const k = `booru-mate:${kind}`;
    try { return v === undefined ? JSON.parse(sessionStorage.getItem(k)) : sessionStorage.setItem(k, JSON.stringify(v)); } catch { return null; }
  };

  // ---------- 分组树 ----------
  // kind：subs 或 stars。items(up)、row(x, d)：分组里要列出来的东西和怎么画（收藏太多，不列）。count(ids)：这些分组里一共有多少。
  // head、foot：树上面、下面的几行。on(id)、pick(id)：是不是正在看这个分组、点了它。
  // grab(id)、where(data, t, what)、drop(what, spot)：拖自己那种东西时用。gone(id, up)：分组删掉了。
  BM.makeTree = (o) => {
    const { kind, app, unit } = o, side = h('div', { class: `subs ${kind}` }), T = () => BM.groupTree(BM.groupList(kind));
    let naming = null, drag = false, late = false, over = null, shut = new Set(GM_getValue(SHUT) || []);
    const fold = (id, on) => { shut = new Set(GM_getValue(SHUT) || []); on ? shut.add(id) : shut.delete(id); BM.store.set(SHUT, [...shut]); };

    const line = (d, data, ...kids) => h('div', { class: 'sub', dataset: data, style: { '--d': String(d) } }, ...kids);
    const name = (kids, on, fn, title) => h('button', { type: 'button', class: 'nm', 'aria-pressed': String(on), onclick: fn, title }, kids);
    const ic = (i, title, fn, label) => h('button', { type: 'button', class: 'ic', title, 'aria-label': label || title, onclick: (e) => fn(e.currentTarget) }, icon(i, 14));

    // 画的时候别打断正在起的名字、正在拖的东西，完事了再补画。
    const draw = () => { if (naming || drag) late = true; else paint(); };
    const paint = () => {
      const t = T(), at = side.scrollTop, fresh = (up, d) => naming && !naming.id && naming.up === up && line(d, {}, h('i', { class: 'tw' }), naming.el);
      late = false;
      const group = (g, d) => {
        const inner = t.kids(g.id), list = o.items?.(g.id) || [], open = !shut.has(g.id), any = inner.length || list.length;
        return [line(d, { g: g.id },
          h('button', { type: 'button', class: 'tw', 'aria-expanded': String(open), 'aria-label': `${open ? '收起' : '展开'} ${g.name}`, disabled: !any, onclick: () => { fold(g.id, open); draw(); } }, icon('right', 13)),
          ...(naming?.id === g.id ? [naming.el] : [
            name([h('span', {}, g.name), h('small', {}, o.count(t.under(g.id)))], o.on(g.id), () => o.pick(g.id), '点击查看分组，拖动排序'),
            ic('plus', '新建子分组', () => add(g.id), `在 ${g.name} 中新建子分组`), ic('more', '更多操作', (el) => more(g, el), `${g.name} 的更多操作`)])),
          ...(open ? [...inner.flatMap((x) => group(x, d + 1)), fresh(g.id, d + 1), ...list.map((x) => o.row(x, d + 1)), !any && !naming && o.note && line(d + 1, { g: g.id }, h('small', { class: 'dim none' }, o.note))] : [])];
      };
      side.replaceChildren(...[...o.head(t), ...t.kids('').flatMap((g) => group(g, 0)), fresh('', 0),
        !(naming && !naming.id && !naming.up) && line(0, { z: 'new' }, h('button', { type: 'button', class: 'nm add', onclick: () => add('') }, icon('plus', 13), '新建分组')), ...(o.foot?.(t) || [])].filter(Boolean));
      side.scrollTop = at;
    };

    // 就地起名字：回车或点别处保存，Esc 取消。
    const ask = (n) => {
      const el = h('input', { type: 'text', class: 'gn', value: n.name, maxlength: '40', placeholder: '分组名称，回车保存', 'aria-label': '分组名称' });
      const done = (ok) => {
        if (naming !== n) return;
        naming = null;
        const v = el.value.trim();
        if (ok && v && v !== n.name) n.run(v);
        paint();
      };
      el.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return; // 输入法选字的回车不算
        if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false);
      });
      el.addEventListener('blur', () => setTimeout(() => document.hasFocus() && done(true), 150)); // 等一下，让刚点的那一下先生效
      naming = Object.assign(n, { el });
      if (!n.id && n.up) fold(n.up, false);
      paint();
      el.focus(); el.select();
      el.scrollIntoView({ block: 'nearest' });
    };
    const add = (up, then) => ask({ up, run: (v) => { const id = BM.act.groupAdd(kind, v, up); then?.(id); } });
    const more = (g, el) => {
      const t = T(), up = t.up(g.id), n = o.count(t.under(g.id)), sure = t.kids(g.id).length || n;
      const wipe = () => { BM.act.groupDrop(kind, g.id); o.gone(g.id, up); app().toast(`已删除分组「${g.name}」${sure ? `，内容已移到${up ? `「${t.name(up)}」` : '分组外'}` : ''}`); };
      app().menu(el, [
        { label: '重命名', run: () => ask({ id: g.id, name: g.name, run: (v) => BM.act.groupName(kind, g.id, v) }) },
        { label: '新建子分组', run: () => add(g.id) },
        { label: '移到…', run: () => goto(el, { up, not: t.under(g.id), out: '顶层', run: (to) => { BM.act.groupMove(kind, g.id, to); o.moved(); } }) },
        { label: '删除分组', run: () => (sure ? app().menu(el, [{ label: `确定删除「${g.name}」`, run: wipe }], h('p', { class: 'ask' }, `分组内的 ${n} ${unit}将移到${up ? `「${t.name(up)}」` : '分组外'}。`)) : wipe()) },
      ]);
    };
    // 不用拖也能移：弹出分组名单来选。
    const goto = (el, { up, not = new Set(), out = '移出分组', run }) => app().menu(el, [
      ...(up ? [{ label: out, run: () => run('') }] : []),
      ...T().flat().filter(([g]) => !not.has(g.id)).map(([g, d]) => ({ label: `${'　'.repeat(d)}${g.name}${g.id === up ? ' ✓' : ''}`, run: () => g.id !== up && run(g.id) })),
      { label: '＋ 新建分组', run: () => add('', run) },
    ]);

    // ---------- 拖到哪里 ----------
    const spotOf = (row, y, what) => {
      const { g, z } = row.dataset, r = row.getBoundingClientRect(), t = (y - r.top) / r.height, into = (up) => ({ up, mark: 'into' });
      if (what.g) { // 拖的是分组：放在别的分组的前后，或者放进去
        const tree = T();
        if (z === 'new') return { up: '', mark: 'before' };
        if (!g || tree.under(what.g).has(g)) return null;
        const up = tree.up(g), n = tree.kids(up).filter((x) => x.id !== what.g).findIndex((x) => x.id === g);
        if (t < 0.3) return { up, n, mark: 'before' };
        if (t > 0.7 && (shut.has(g) || !(tree.kids(g).length || o.items?.(g).length))) return { up, n: n + 1, mark: 'after' };
        return into(g);
      }
      return z === 'new' ? { fresh: true, mark: 'into' } : g ? into(g) : o.where(row.dataset, t, what);
    };
    const aim = (x, y, what) => {
      for (const el of side.querySelectorAll('.into,.before,.after')) el.classList.remove('into', 'before', 'after');
      const hit = x < 0 ? null : side.getRootNode().elementFromPoint(x, y), row = hit && side.contains(hit) ? hit.closest('[data-g],[data-i],[data-z]') : null, spot = row && spotOf(row, y, what);
      const g = spot?.mark === 'into' && !what.touch && shut.has(spot.up) ? spot.up : null; // 在收起来的分组上停一会儿，自动展开
      if (over?.g !== g) over = { g, at: Date.now() };
      else if (g && Date.now() - over.at > 700) { fold(g, false); paint(); return aim(x, y, what); }
      if (spot) row.classList.add(spot.mark);
      return spot;
    };
    const drop = (what, spot) => {
      if (spot.fresh) return add('', (id) => { o.drop(what, { up: id }); o.moved(); });
      if (what.g) BM.act.groupMove(kind, what.g, spot.up, spot.n); else o.drop(what, spot);
      o.moved();
    };
    // 别处的东西（收藏页的图）也能拖进来：el 是从哪里拖，pick 说拖的是什么。
    const from = (el, pick) => BM.onDrag(el, { pick, aim, drop, layer: () => app().overlay, scroller: () => side, busy: (on) => { drag = on; el.classList.toggle('dragging', on); if (!on && late) draw(); } });
    from(side, (e) => {
      const row = e.target.closest('.sub'), { g, i } = row?.dataset || {};
      if (naming || !e.target.closest('.nm')) return null;
      return g ? { g, label: T().name(g) } : i ? o.grab(i) : null;
    });
    return { side, draw, from, goto, line, name, ic, tree: T };
  };
})();

// ===== feed.js =====
// 关注页：左边是关注名单（可以分组），右边是所有关注的作品合成的一面图墙。图墙本身由聚合页的 App 负责，这里只管名单和刷新。
(() => {
  const BM = NS.BM, { h, icon } = BM;
  const GROUPS = [['artist', '画师'], ['copyright', '作品'], ['character', '角色'], ['search', '搜索']];

  // reload：重新铺图墙；app：聚合页的 App，弹提示和菜单用。
  BM.makeFeed = ({ reload: again, app }) => {
    const btn = h('button', { type: 'button', title: '检查所关注的内容是否有新作品', onclick: () => refresh(live(), true) }, icon('reload', 15), h('span', { class: 'tx' })), nameOf = BM.subName, siteOf = (s) => BM.siteOf(s.host)?.short || s.host, toast = (...a) => app().toast(...a);
    let sel = BM.lastPick('subs') || {}, busy = '', here = false, shown = ''; // sel.s：只看这个关注；sel.g：看这个分组；都没有就是全部
    // 名字后面的小字：有重名时写上是哪个站，再写附带的筛选。
    const noteOf = (s) => [BM.subList().some((x) => x.id !== s.id && nameOf(x) === nameOf(s)) && siteOf(s), BM.subExtra(s)].filter(Boolean).join('，');
    // 正在看的那些。分组连里面套的一起算。
    const live = () => {
      const l = BM.subList(), t = tree.tree(), one = l.filter((s) => s.id === sel.s);
      if (one.length) return one;
      const u = t.has(sel.g) && t.under(sel.g);
      return u ? l.filter((s) => u.has(s.up)) : l;
    };
    const single = () => live().length === 1, whole = () => !tree.tree().has(sel.g) && !BM.subList().some((s) => s.id === sel.s), keyOf = () => live().map((s) => s.id).sort().join('\n');
    const reload = () => { shown = keyOf(); again(); };
    const show = (to) => { BM.lastPick('subs', (sel = to)); draw(); scrollTo({ top: 0 }); reload(); };
    // 分组 up 里直接放着的关注，拖过的按拖的顺序，没拖过的按名字。没分组的按类型分开排。
    const upOf = (s, t) => (t.has(s.up) ? s.up : '');
    const items = (up, type) => { const t = tree.tree(); return BM.subList().filter((s) => upOf(s, t) === up && (up || BM.subType(s) === type)).sort((a, b) => BM.byPos(a, b) || nameOf(a).localeCompare(nameOf(b))); };
    const find = (id) => BM.subList().find((s) => s.id === id);

    const row = (s, d) => tree.line(d, { i: s.id },
      tree.name([h('span', { class: `t-${BM.subType(s)}` }, nameOf(s)), noteOf(s) && h('small', {}, noteOf(s))], sel.s === s.id || (whole() && single()), () => show({ s: s.id }), `${s.state.tags?.join(' ') || s.name}\n${siteOf(s)}\n点击查看，拖动排序`),
      tree.ic('folder', '移到分组', (el) => tree.goto(el, { up: upOf(s, tree.tree()), run: (up) => { put(s.id, up); moved(); } }), `将 ${s.name} 移到分组`),
      tree.ic('open', `在 ${siteOf(s)} 打开`, () => BM.act.openSub(s.id), `在原站打开 ${s.name}`),
      tree.ic('close', '取消关注', () => app().unfollow(s, nameOf(s), reload), `取消关注 ${s.name}`),
      s.err && h('div', { class: 'why' }, `更新失败：${s.err}`));
    const put = (id, up) => { const sibs = items(up).filter((s) => s.id !== id); BM.act.moveSub(id, up, sibs, up ? sibs.length : undefined); };
    const moved = () => { draw(); if (keyOf() !== shown) reload(); }; // 正看的分组里多了或少了谁，图墙跟着换
    const tree = BM.makeTree({
      kind: 'subs', unit: '个关注', app, row, items, moved,
      on: (id) => sel.g === id && !find(sel.s), pick: (g) => show({ g }),
      count: (u) => BM.subList().filter((s) => u.has(s.up)).length,
      note: '空分组',
      head: () => [BM.subList().length + tree.tree().size > 1 && tree.line(0, { z: 'all' }, tree.name('全部关注', whole(), () => show({})))],
      foot: () => GROUPS.flatMap(([k, label]) => { const l = items('', k); return l.length ? [h('h3', { dataset: { z: 'loose' } }, label), ...l.map((s) => row(s, 0))] : []; }),
      grab: (id) => ({ i: id, label: nameOf(find(id)) }),
      where({ i }, t, what) {
        const me = find(what.i), on = i && find(i), T = tree.tree(), up = on ? upOf(on, T) : '';
        if (i === what.i) return null;
        // 没分组的按类型分开排，拖到别的类型上只能算移出分组
        if (!on || (!up && BM.subType(on) !== BM.subType(me))) return upOf(me, T) ? { up: '', mark: 'into' } : null;
        const sibs = items(up, BM.subType(me)).filter((s) => s.id !== what.i), n = sibs.findIndex((s) => s.id === i), below = t > 0.5;
        return { up, sibs, n: n + below, mark: below ? 'after' : 'before' };
      },
      drop: (what, { up, sibs, n }) => (sibs ? BM.act.moveSub(what.i, up, sibs, n) : put(what.i, up)),
      gone: (id, up) => { if (sel.g === id) BM.lastPick('subs', (sel = up ? { g: up } : {})); moved(); },
    });

    function draw() {
      const subs = BM.subList();
      btn.hidden = !here || !subs.length;
      btn.disabled = !!busy || !live().length;
      btn.setAttribute('aria-busy', String(!!busy));
      btn.setAttribute('aria-label', busy || '刷新');
      btn.lastChild.textContent = busy || '刷新'; // 图标不重建，免得转动时一顿一顿
      if (!subs.length && !tree.tree().size) {
        return tree.side.replaceChildren(h('p', { class: 'dim' }, '暂无关注。在图站左侧的「图中标签」中，点击画师、作品或角色旁的人像图标即可关注。'));
      }
      tree.draw();
    }

    async function refresh(subs, manual) {
      if (busy || !subs.length) return;
      let changed = false;
      busy = `正在更新 0 / ${subs.length}`; draw();
      try { changed = await BM.act.refreshSubs(subs, (i, n) => { busy = `正在更新 ${i} / ${n}`; draw(); }); } finally { busy = ''; draw(); }
      if (manual) return changed || single() ? reload() : toast('已是最新');
      // 只看一个时本来就是现取的；已经往下翻了就不打断，免得图突然全换掉。
      if (changed && !single() && scrollY < 300) reload();
    }

    return {
      side: tree.side, btn, draw, source: new BM.FeedSource(live, BM.http),
      show(on) { here = on; tree.side.hidden = !on; if (!on) btn.hidden = true; }, // 切到别的页时收起来
      tip: () => (!live().length && tree.tree().has(sel.g) ? '分组为空，可将左侧的关注拖入' : ''),
      // 打开关注页：先铺已经存下的，再去更新超过 5 分钟没更新、上次没取到、或者还没存过图的。
      start() {
        shown = keyOf(); draw();
        const subs = BM.subList(), got = BM.kv.get(subs.map((s) => `f:${s.id}`));
        refresh(subs.filter((s) => s.err || !got[`f:${s.id}`] || Date.now() - (s.at || 0) >= 5 * 60e3));
      },
    };
  };
})();

// ===== stars.js =====
// 收藏页左边的分组：点分组看里面的图；图可以拖进去，也可以点图上的文件夹按钮，或者多选以后一起移。
(() => {
  const BM = NS.BM, { h } = BM;
  // 收藏页的排序和「时间」都按收藏的时间算，不按上传时间。
  BM.StarSource = class extends BM.LocalSource {
    supports() { const s = super.supports(); return { ...s, orders: { ...s.orders, oldest: 1 }, saved: true }; }
    when(p) { return p.savedAt; }
    // 搜索框的提示：只列这些收藏里有的标签，英文、中文、中文别名都能找。
    own(q) {
      const zh = new Set(BM.hasCJK(q) ? BM.searchZh(q).map((x) => x.name) : []), w = q.replace(/_/g, ' '), count = new Map();
      for (const p of this.shown()) for (const t of p.tags) { const x = count.get(t); if (x) x.count++; else count.set(t, { name: t, count: 1, post: p }); }
      return [...count.values()].filter(({ name }) => name.replace(/_/g, ' ').includes(w) || zh.has(name) || BM.tr(name).toLowerCase().includes(w))
        .map(({ name, count, post }) => ({ name, count, type: BM.typeOf(name, post) })).sort((a, b) => (b.name === q) - (a.name === q) || b.count - a.count);
    }
  };
  BM.makeStars = ({ reload, app }) => {
    let all = [], sel = ''; // sel：空的是全部，- 是未分组，其余是分组编号
    const upOf = (p, t) => (t.has(p.up) ? p.up : '');
    const inSel = () => {
      const t = tree.tree(), u = t.has(sel) && t.under(sel);
      return u ? (p) => u.has(p.up) : sel === '-' && t.size ? (p) => !upOf(p, t) : () => true;
    };
    const pick = (id) => { BM.lastPick('stars', (sel = id)); tree.draw(); scrollTo({ top: 0 }); reload(); };
    const row = (z, text, n, on, id, title) => tree.line(0, { z }, tree.name([h('span', {}, text), h('small', {}, n)], on, () => pick(id), title));
    const tree = BM.makeTree({
      kind: 'stars', unit: '张图片', app, pick,
      on: (id) => sel === id,
      count: (u) => all.filter((p) => u.has(p.up)).length,
      head: (t) => [row('all', '全部收藏', all.length, !t.has(sel) && !(sel === '-' && t.size), ''),
        t.size > 0 && row('loose', '未分组', all.filter((p) => !upOf(p, t)).length, sel === '-', '-', '将图片拖到此处可移出分组')],
      where: ({ z }) => (z === 'loose' ? { up: '', mark: 'into' } : null),
      drop: (what, { up }) => move(what.keys, up),
      moved: () => {},
      gone: (id, up) => { if (sel === id) BM.lastPick('stars', (sel = up)); tree.draw(); reload(); },
    });

    // 叠起来的重复图跟着一起走，不然上面那张移走了，下面的又冒出来。
    const keysOf = (posts) => [...new Set(posts.flatMap((p) => [p, ...(app().expanded.has(p.key) ? [] : p.stack || [])]).map((p) => p.key))];
    function move(keys, up) {
      const a = app(), K = new Set(keys), n = a.posts.length, t = tree.tree();
      BM.act.moveStars(keys, up);
      for (const p of [...all, ...a.posts]) if (K.has(p.key)) p.up = up || undefined;
      a.posts = a.posts.filter(inSel()); // 不在正看的分组里了就拿掉，别的图不动，滚动位置也不变
      a.picked.clear();
      if (a.posts.length !== n) { a.refilter(); a.onTail(); } else a.grid.refreshAll();
      a.pickBar();
      tree.draw();
      a.toast(`${keys.length > 1 ? `${keys.length} 张` : ''}${up ? `已移到「${t.name(up)}」` : '已移出分组'}`, false, 'move');
    }
    // 取消收藏：从图墙上拿掉这几张，别的不动，滚动位置也不变。返回的函数用来撤销，按原来的顺序放回去。
    function drop(posts) {
      const a = app(), K = new Set(posts.map((p) => p.key));
      all = all.filter((p) => !K.has(p.key));
      a.posts = a.posts.filter((p) => !K.has(p.key));
      for (const k of K) a.picked.delete(k);
      a.refilter(); a.onTail(); a.pickBar(); tree.draw();
      return () => {
        const list = a.plan.all || [];
        all = BM.allStars(); tree.draw();
        if (!posts.every((p) => list.includes(p))) return reload(); // 中间换过分组或条件
        const now = new Set(a.posts);
        a.posts = list.filter((p) => now.has(p) || K.has(p.key));
        a.refilter(); a.pickBar();
      };
    }
    const source = new BM.StarSource(async () => { all = BM.allStars(); tree.draw(); return all.filter(inSel()); }, BM.http);
    source.shown = () => all.filter(inSel());
    return {
      side: tree.side, draw: tree.draw, source, drop,
      start() { sel = BM.lastPick('stars') || ''; tree.draw(); },
      tip: () => (!all.length ? '暂无收藏。点击图片上的星形图标，即可收藏。' : sel && !all.some(inSel()) ? (sel === '-' ? '没有未分组的图片' : '分组为空。可将图片拖到左侧分组，或点击图片上的文件夹按钮') : ''),
      // 从别的标签页回来，那边可能收藏了新的图，或者同步取回了别的电脑挪的。
      check() {
        const sig = (l) => l.map((p) => `${p.key}${p.up || ''}`).sort().join();
        const now = BM.allStars();
        if (sig(now) === sig(all)) return;
        all = now; tree.draw();
        if (scrollY < 300) reload();
      },
      menu(posts, el) { const ups = new Set(posts.map((p) => upOf(p, tree.tree()))); tree.goto(el, { up: ups.size > 1 ? '*' : [...ups][0], run: (up) => move(keysOf(posts), up) }); },
      // 图墙建好以后接上：按住图拖到左边。选了好几张时，拖其中一张就是全部一起拖。
      attach(on) {
        tree.from(app().grid.wall, (e) => {
          const c = e.target.closest('.card'), a = app();
          if (!on() || !c || e.pointerType === 'touch' || e.target.closest('[data-act],.src')) return null;
          const p = c._post, keys = keysOf(a.picked.has(p.key) ? a.visible.filter((x) => a.picked.has(x.key)) : [p]);
          return { keys, label: `${keys.length} 张图片`, img: c.querySelector('img')?.src };
        });
      },
    };
  };
})();

// ===== views.js =====
// 观看历史页：左边按日期挑，下面是搜索面板，右边是看过的图，最近看的在前。图墙和面板由聚合页的 App 负责。
(() => {
  const BM = NS.BM, { h } = BM, HEAD = 'v:', DAYS = 14;
  const load = () => Object.entries(BM.kv.get(GM_listValues().filter((k) => k.startsWith(HEAD)))).map(([k, x]) => BM.viewPost(k, x)).sort((a, b) => b.savedAt - a.savedAt);

  // 历史里只存了缩略图、名字、分级、格式和尺寸，点开时才去原站取完整的。能筛的也就是这几样。
  const KEEP = ['tags', 'ratings', 'order', 'media', 'orient', 'hires', 'minW', 'minH'];
  BM.ViewSource = class extends BM.LocalSource {
    constructor(load, get, names) { super(load, get); this.names = names; }
    supports() { return { orders: { random: 1, mpixels: 1 }, fav: false, age: false, dims: true, bare: true }; }
    keep(c) { return Object.fromEntries(Object.entries(c).filter(([k, v]) => KEEP.includes(k) && (k !== 'order' || this.supports().orders[v]))); }
    // 条件在取数时就全部算好：图墙、左边每天的张数、「删除」说的才是同一批图。
    async plan(state) { return { key: `views|${JSON.stringify(BM.compact(state))}`, tags: '', local: [], over: false, state }; }
    async resolve(post) {
      if (!post.partial) return;
      const site = BM.siteOf(post.site);
      if (!site) throw new Error(`不支持 ${post.site}，请在原站查看`);
      const { thumbs, ...full } = await BM.engineOf(site).getPost(site, post.id, this.get);
      Object.assign(post, full, { partial: false });
    }
  };

  // 日期写成 2026-12-24；挑某一天或某个月时，拿开头去比就行。
  const label = (d) => {
    const [y, m, day] = d.split('-').map(Number), here = new Date().getFullYear() === y ? '' : `${y} 年 `;
    if (d === BM.fmtDate(Date.now())) return '今天';
    if (d === BM.fmtDate(Date.now() - 864e5)) return '昨天';
    return `${here}${m} 月${day ? ` ${day} 日` : ''}`;
  };
  // 最近 14 个有记录的日子一天一行，再早的一个月一行。
  BM.viewGroups = (posts) => {
    const days = new Map(), months = new Map();
    for (const p of posts) { const d = BM.fmtDate(p.savedAt); days.set(d, (days.get(d) || 0) + 1); months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) || 0) + 1); }
    const near = [...days].slice(0, DAYS), far = new Set([...days.keys()].slice(DAYS).map((d) => d.slice(0, 7)));
    return [...near, ...[...months].filter(([m]) => far.has(m))];
  };
  const flat = (t) => t.toLowerCase().replace(/[_\s]+/g, ' ');
  // 看过的图里有哪些画师、角色、作品，各几张。
  BM.viewNames = (posts) => {
    const out = new Map();
    for (const p of posts) for (const n of p.names) { const x = out.get(n); if (x) x.count++; else out.set(n, { name: n, type: BM.typeOf(n, p), count: 1 }); }
    return out;
  };
  // 英文名、中文名里含有这几个字的，张数多的在前。
  BM.viewFind = (names, q) => { const w = flat(q); return [...names.values()].filter((x) => flat(x.name).includes(w) || BM.tr(x.name).toLowerCase().includes(w)).sort((a, b) => b.count - a.count); };
  // 把一组条件变成一个判断。写的正好是某个名字就只认它，不然名字里含有就算；编号要一模一样。
  BM.viewTest = (posts, state) => {
    const names = BM.viewNames(posts), rest = BM.makeFilter(state);
    const one = (t) => {
      const w = t.replace(/^[-~]/, ''), hit = new Set(names.has(w) ? [w] : BM.viewFind(names, w).map((x) => x.name)), odd = /[:*]/.test(w);
      return (p) => String(p.id) === w || p.names.some((n) => hit.has(n)) || (odd && BM.matchToken(w, p) === true);
    };
    const pick = (re) => state.tags.filter((t) => re.test(t)).map(one), all = pick(/^[^-~]/), no = pick(/^-/), any = pick(/^~/);
    return (p) => !rest(p) && all.every((f) => f(p)) && !no.some((f) => f(p)) && (!any.length || any.some((f) => f(p)));
  };
  // 有的图没记下尺寸或分级。筛的时候照常显示，删的时候不能算进去。
  BM.viewSure = (p, s) => !((s.ratings.length && !p.rating) || (s.media.length && !p.ext) || (s.orient && !p.ratio) || ((s.hires || s.minW || s.minH) && !p.w));

  BM.makeViews = ({ reload, app }) => {
    let all = [], sel = '', cond = BM.emptyState(), test = () => true;
    const list = h('div', {}), bar = h('div', { class: 'feedbar' }), side = h('div', { class: 'subs days' }, list);
    const hits = () => all.filter(test), shown = () => hits().filter((p) => BM.fmtDate(p.savedAt).startsWith(sel));
    // 图或条件变了就重算一遍。挑着的那天一张都不剩时，回到全部。
    const aim = () => { test = BM.viewTest(all, cond); if (sel && !shown().length) sel = ''; draw(); };

    const pick = (d) => { sel = d; draw(); scrollTo({ top: 0 }); reload(); };
    const row = (d, text, n) => h('div', { class: 'sub' }, h('button', { type: 'button', class: 'nm', 'aria-pressed': String(sel === d), onclick: () => pick(d) }, h('span', {}, text), h('small', {}, n)));
    const wipe = (gone) => {
      BM.kv.remove(gone.map((p) => HEAD + p.key));
      all = all.filter((p) => !gone.includes(p));
      sel = ''; aim(); reload();
      app().toast(`已删除 ${gone.length} 条观看历史`);
    };
    function draw() {
      const l = hits(), n = shown().length;
      const log = h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: BM.settings.logViews, onchange: (e) => app().savePref({ logViews: e.target.checked }, true) }), '记录观看历史');
      if (!all.length) {
        list.replaceChildren(h('p', { class: 'dim' }, '暂无观看历史'));
        return bar.replaceChildren(log);
      }
      list.replaceChildren(row('', '全部', l.length), ...BM.viewGroups(l).map(([d, c]) => row(d, label(d), c)));
      // 删除要点两下，免得手滑。第一下定好删哪些，第二下就删这些。
      const some = Object.keys(BM.compact({ ...cond, order: '' })).length, what = some ? '删除筛选结果' : sel ? `删除${label(sel)}的记录` : '清空历史';
      let gone;
      const del = BM.twice(what, () => {
        gone = shown().filter((p) => BM.viewSure(p, cond));
        return gone.length ? `确定删除 ${gone.length} 条？` : void app().toast('这些图片缺少尺寸或分级信息，无法按条件删除', true);
      }, () => wipe(gone), { disabled: !n });
      bar.replaceChildren(log, h('span', { class: 'dim small' }, '最多保留 5000 张'), del);
    }
    return {
      side, bar, source: new BM.ViewSource(async (state) => { cond = state; aim(); return shown(); }, BM.http, (q) => BM.viewFind(BM.viewNames(all), q)),
      start() { all = load(); sel = ''; cond = app().state; aim(); },
      tip: () => (cond.tags.length && !all.some(BM.viewTest(all, { ...BM.emptyState(), tags: cond.tags })) ? '未找到匹配的记录。仅支持搜索画师、角色和作品' : ''),
      // 从别的标签页看完图回来：有新的就补上；已经往下翻了就只更新左边的数字。
      check() {
        const now = load();
        if (now.length === all.length && now[0]?.savedAt === all[0]?.savedAt) return;
        all = now; aim();
        if (scrollY < 300) reload();
      },
      forget(p) {
        BM.kv.remove(HEAD + p.key);
        all = all.filter((x) => x.key !== p.key);
        const a = app();
        a.posts = a.posts.filter((x) => x.key !== p.key);
        a.refilter();
        const was = sel;
        aim();
        if (sel !== was) reload();
      },
    };
  };
})();

// ===== hub.js =====
// 聚合页：多站一起搜、收藏、关注、观看历史、收藏统计、设置、更新日志。
// 油猴没有自己的页面，所以借一个图站的帮助页，把原内容藏起来，自己铺满。
(() => {
  const BM = NS.BM, { h } = BM;
  const HASH = '#bmhub=';
  BM.isHub = () => location.hash.startsWith(HASH);
  // 借哪个站的页面：
  // Danbooru 的图片服务器要过人机验证，只有在它自己的页面上，浏览器才会带上验证记录。所以名单里有它的图，就借它的页面。
  // 其他情况借当前这个站的；e621、AIBooru 的页面不让显示别的站的图，改借 Safebooru.org。
  const PAGES = { moebooru: '/static/more', danbooru: '/static/keyboard_shortcuts' };
  const HEAD = { stars: 'c:', views: 'v:' };
  const danOf = (view) => (view === 'subs' ? BM.subList().map((s) => s.host) : HEAD[view] ? GM_listValues().filter((k) => k.startsWith(HEAD[view])).map((k) => k.split(':')[1]) : []).filter(BM.isDan);
  BM.hubUrl = (view, state) => {
    const here = BM.siteOf(location.host), dan = danOf(view);
    let site = here && !here.custom && (BM.isDan(here.host) || /^(moebooru|gelbooru|gelbooru02|safebooru)$/.test(here.engine)) ? here : BM.siteOf('safebooru.org');
    if (dan.length && !dan.includes(site.host)) site = BM.siteOf(dan.includes('danbooru.donmai.us') ? 'danbooru.donmai.us' : dan[0]);
    const q = state && BM.compact(state);
    return site.base + (PAGES[site.engine] || '/index.php?page=help&topic=cheatsheet') + HASH + view + (q && Object.keys(q).length ? '=' + encodeURIComponent(JSON.stringify(q)) : '');
  };
  // 借来的页面是不是真的打开了。人机验证页、维护页不能盖住，否则验证永远过不去。
  BM.hubReady = () => !/^just a moment/i.test(document.title) && (!BM.isDan(location.host) || !!document.querySelector('meta[name="csrf-token"]'));

  BM.runHub = async () => {
  const css = () => { const dark = matchMedia('(prefers-color-scheme: dark)').matches; BM.setTheme(dark ? { bg: '#1e1f2b', fg: '#d9dbe6', acc: '#3b9ce8', on: '#fff', dark } : { bg: '#fbfbfd', fg: '#262832', acc: '#0b6bc2', on: '#fff', dark }); };
  css();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', css);
  if (!BM.isDan(location.host)) document.head.append(h('meta', { name: 'referrer', content: 'no-referrer' })); // 有的站看到别站来源就不给图

  const host = h('div'), root = BM.shadow(host), main = h('main'), nav = h('nav', { role: 'tablist' });
  BM.addCss(root, BM.HUB_CSS);
  // 图站自己的样式会盖过影子根外壳，所以背景画在里面这一层上。
  root.append(h('div', { class: 'page' }, h('header', {}, h('h1', {}, 'Booru Mate'), nav), main));
  host.style.setProperty('margin', '0', 'important');
  host.style.setProperty('padding', '0', 'important');
  document.documentElement.append(host);

  const VIEWS = { search: '多站搜索', subs: '关注', stars: '收藏', views: '观看历史', taste: '收藏统计', settings: '设置', log: '更新日志' };
  const tabs = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, h('button', { type: 'button', role: 'tab', onclick: () => { const to = new URL(BM.hubUrl(k)); if (to.origin === location.origin) location.hash = to.hash; else location.href = to.href; } }, v)]));
  nav.append(...Object.values(tabs).filter((b) => b !== tabs.log)); // 更新日志从设置页进，不占页签

  // ---------- 图墙：搜索和收藏共用一个 App ----------
  let app, mode;
  const wrap = h('div', { class: 'cols' }), left = h('div', { class: 'left' }), right = h('div', {}), srcs = h('div', { class: 'srcs' }), pbox = h('div', { class: 'pbox' });
  const feed = BM.makeFeed({ reload: () => mode === 'subs' && app.search(true), app: () => app });
  const stars = BM.makeStars({ reload: () => mode === 'stars' && app.search(true), app: () => app });
  const views = BM.makeViews({ reload: () => mode === 'views' && app.search(true), app: () => app });
  wrap.append(left, right);
  const usable = BM.allSites().filter((s) => !BM.settings.disabled[s.host] && (!s.apiKey || BM.settings.creds[s.host]?.key));
  const canUse = (x) => usable.some((s) => s.host === x);
  let saved = await BM.store.get('hubSites', ['safebooru.donmai.us', 'yande.re', 'safebooru.org', 'gelbooru.com']), picked = saved.filter(canUse);
  const multi = () => new BM.MultiSource(usable.filter((s) => picked.includes(s.host)), BM.http);
  const drawSrcs = () => srcs.replaceChildren(...usable.map((s) => h('button', { type: 'button', 'aria-pressed': String(picked.includes(s.host)), title: s.host, onclick: async () => {
    const next = picked.includes(s.host) ? picked.filter((x) => x !== s.host) : [...picked, s.host];
    if (!next.length) return app.toast('至少选择一个站点', true);
    picked = next;
    BM.store.set('hubSites', (saved = [...picked, ...saved.filter((x) => !canUse(x))])); // 这台电脑用不了的站也留着，别的电脑可能在用
    drawSrcs();
    app.source = multi();
    app.panel.sync();
    app.search(true);
  } }, s.short)));
  drawSrcs();
  BM.store.on('hubSites', (v) => { saved = v || []; picked = saved.filter(canUse); drawSrcs(); });
  const saveHash = (st) => history.replaceState(null, '', `${HASH}${mode}${Object.keys(BM.compact(st)).length ? '=' + encodeURIComponent(JSON.stringify(BM.compact(st))) : ''}`);

  function wall(m, state) {
    main.replaceChildren(wrap);
    if (!app) {
      app = new BM.App({ source: multi(), state: state || BM.emptyState(), onUrl: (st) => saveHash(st), onUnstar: (posts) => (mode === 'stars' ? stars.drop(posts) : null), brief: true });
      document.documentElement.append(app.ovHost);
      pbox.append(app.panel.host);
      app.onForget = views.forget;
      app.tip = () => (mode === 'subs' ? feed.tip() : mode === 'stars' ? stars.tip() : mode === 'views' ? views.tip() : '');
      stars.attach(() => mode === 'stars');
      left.append(srcs, feed.side, stars.side, views.side, pbox);
      right.append(views.bar, app.grid.host);
      app.grid.seenBtn.before(feed.btn);
      app.watchPanel();
    }
    srcs.hidden = m !== 'search';
    // 关注页左边放名单，筛选面板收进图墙上方的「筛选」按钮里。
    feed.show(m === 'subs');
    views.side.hidden = views.bar.hidden = m !== 'views';
    stars.side.hidden = m !== 'stars';
    pbox.hidden = m === 'subs';
    app.moveTo = m === 'stars' ? stars.menu : null;
    app.inStars = m === 'stars';
    app.plain = m === 'views';
    app.noSeen = m === 'views' || m === 'stars';
    if (mode === m && !state) return;
    mode = m;
    app.source = m === 'search' ? multi() : m === 'subs' ? feed.source : m === 'views' ? views.source : stars.source;
    app.state = state || BM.emptyState();
    if (app.source.keep) app.state = BM.expand(app.source.keep(BM.compact(app.state)));
    app.tagApi.state = app.state;
    app.panel.sync();
    app.plan = null;
    if (m === 'views') views.start();
    if (m === 'stars') stars.start();
    app.search(true, 1, { silent: true });
    if (m === 'subs') feed.start();
  }

  // ---------- 收藏统计 ----------
  async function taste(box) {
    const posts = BM.allStars();
    if (posts.length < 5) return box.append(h('h2', {}, '收藏统计'), h('p', {}, `至少需要 5 张收藏，当前 ${posts.length} 张。`));
    const cnt = { artist: new Map(), character: new Map(), copyright: new Map(), general: new Map() };
    for (const p of posts) for (const t of p.tags) { const ty = BM.typeOf(t, p); if (cnt[ty]) cnt[ty].set(t, (cnt[ty].get(t) || 0) + 1); }
    const top = (m, n) => [...m].filter(([t]) => !/^(original|highres)$/.test(t)).sort((a, b) => b[1] - a[1]).slice(0, n);
    // 一般标签按"比全站平均多多少"排，否则永远是 1girl 和 solo。
    let general = top(cnt.general, 90), lifted = false;
    try {
      const all = await BM.engines.danbooru.counts(BM.SITES[0], general.map((x) => x[0]), BM.http), TOTAL = 9.5e6;
      general = general.filter(([t, n]) => n >= Math.max(2, posts.length * 0.03) && all[t]).map(([t, n]) => [t, n, n / posts.length / (all[t] / TOTAL)]).sort((a, b) => b[2] * Math.sqrt(b[1]) - a[2] * Math.sqrt(a[1]));
      lifted = true;
    } catch {}
    general = general.slice(0, 15);
    const go = (tags) => (location.hash = `${HASH}search=${encodeURIComponent(JSON.stringify({ tags }))}`);
    const chart = (title, list) => {
      if (!list.length) return [];
      const max = Math.max(...list.map((x) => x[1]));
      return [h('h2', {}, title), h('div', { class: 'bars' }, list.flatMap(([t, n]) => [h('button', { type: 'button', title: `搜 ${t}`, onclick: () => go([t]) }, BM.tr(t) || t.replace(/_/g, ' ')), h('i', { style: { width: `${(n / max) * 100}%` } }), h('span', { class: 'dim small' }, `${n} 张`)]))];
    };
    const A = top(cnt.artist, 12), C = top(cnt.character, 12), W = top(cnt.copyright, 8);
    const pick = (l) => { let r = Math.random() * l.reduce((a, x) => a + x[1], 0); for (const x of l) if ((r -= x[1]) <= 0) return x[0]; return l[0]?.[0]; };
    const lucky = () => { const r = Math.random(); if (r < 0.4 && A.length) return go([pick(A)]); if (r < 0.7 && C.length) return go([pick(C)]); const a = pick(general), b = pick(general.filter((x) => x[0] !== a)); go([a, b].filter(Boolean)); };
    box.append(h('h2', {}, '收藏统计'), h('p', {}, `基于 ${posts.length} 张收藏。点击名称可搜索。`), h('div', { class: 'acts' }, h('button', { class: 'main', type: 'button', onclick: lucky }, '按收藏偏好随机搜索')),
      ...chart('收藏最多的画师', A), ...chart('收藏最多的角色', C), ...chart('收藏最多的作品', W), ...chart(lifted ? '占比高于全站的标签' : '收藏最多的标签', general));
  }

  // ---------- 设置 ----------
  async function settings(box) {
    const S = BM.settings, save = (p) => BM.saveSettings(p);
    const text = (key, props = {}) => h('input', { type: 'text', value: String(S[key]), onchange: (e) => save({ [key]: e.target.value }), ...props });
    const num = (key, min, max) => h('input', { type: 'number', min: String(min), max: String(max), value: String(S[key]), style: { width: '110px' }, onchange: async (e) => { const v = Math.min(max, Math.max(min, +e.target.value || min)); e.target.value = v; await save({ [key]: v }); } });
    const ck = (key, label) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: S[key], onchange: (e) => save({ [key]: e.target.checked }) }), label);
    const folders = BM.dlFolders(), shown = (n) => (folders ? n : BM.flatName(n));
    const demo = BM.makePost({ site: 'yande.re', id: 12345, md5: '9593c6f5c5362c50797fd1367ef03026', tags: 'hatsune_miku vocaloid sheep_artist twintails', byType: { artist: ['sheep_artist'], character: ['hatsune_miku'], copyright: ['vocaloid'], general: ['twintails'] }, rating: 'g', score: 88, w: 2000, h: 3000, ext: 'png', created: Date.now() });
    const show = h('code', {});
    const tpl = text('nameTpl', { oninput: (e) => (show.textContent = shown(BM.fileName(demo, e.target.value))) });
    show.textContent = shown(BM.fileName(demo, S.nameTpl));
    const F = (label, ctl, hint) => h('div', { class: 'f' }, h('span', {}, label), ctl, hint && h('div', { class: 'h' }, hint));

    box.append(...BM.updateBox(), h('h2', {}, '下载'),
      F('文件名', tpl, ['保存为 ', show]),
      F('', h('div', { class: 'small dim' }, '可用变量：{site} {id} {md5} {artist} {character} {copyright} {rating} {score} {date} {w} {h} {tags} {ext}。用 / 分隔文件夹')),
      F('', h('div', { class: 'small dim' }, folders ? '当前油猴下载模式支持子文件夹。' : '当前油猴下载模式不支持子文件夹，/ 将替换为 -。如需子文件夹，请使用「打包 zip」，或在油猴设置（配置模式：高级）中将下载模式改为「浏览器 API」。')),
      F('', ck('sidecar', '同时保存同名 .txt 标签文件')),
      h('p', { class: 'small dim' }, '逐张下载需允许浏览器下载多个文件。如每张都弹出保存窗口，请在浏览器下载设置中关闭「下载前询问每个文件的保存位置」。'),
      h('h2', {}, '看图'), F('放映间隔（秒）', num('slideSec', 1, 120)),
      F('站内收藏', ck('siteFav', '收藏和取消收藏时，同步更改图片所在站点的收藏'), '需在该站点的页面中操作并已登录。关闭后仅收藏到本地'),
      F('右键菜单', ck('ctxMenu', '在图片、看图器和标签上使用脚本的右键菜单'), '按住 Shift 点击右键，可打开浏览器菜单'),
      F('联网查询标签中文名', ck('onlineZh', '内置词典未收录的标签名将发送到 Danbooru 查询')));

    box.append(h('h2', {}, 'API 密钥'), h('p', {}, '选填，仅保存在本机。填写后，Gelbooru 可按时间和尺寸筛选，Rule34 可获取完整信息并加入多站搜索。'));
    for (const s of BM.allSites().filter((x) => x.keyOpt)) {
      const c = S.creds[s.host] || {}, user = h('input', { type: 'text', value: c.user || '', placeholder: 'user_id' }), key = h('input', { type: 'password', value: c.key || '', placeholder: 'api_key', autocomplete: 'off' });
      const put = () => save({ creds: { ...BM.settings.creds, [s.host]: { user: user.value.trim(), key: key.value.trim() } } });
      user.onchange = key.onchange = put;
      box.append(F(s.short, h('div', { style: { display: 'grid', gridTemplateColumns: '120px 1fr', gap: '6px' } }, user, key), ['见', h('a', { href: `${s.base}/index.php?page=account&s=options`, target: '_blank', rel: 'noopener' }, '账号选项页'), '底部']));
    }

    box.append(h('h2', {}, '启用的站点'), h('div', { class: 'checks' }, BM.allSites().map((s) => h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: !S.disabled[s.host], onchange: (e) => { const d = { ...BM.settings.disabled }; e.target.checked ? delete d[s.host] : (d[s.host] = true); save({ disabled: d }); } }), s.short))),
      h('p', { class: 'small dim' }, '添加其他同类站点：在油猴中打开本脚本的「设置」，在「用户匹配」中加入 https://网址/*，然后打开该站的图片列表。'));

    const file = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => {
      try {
        const d = JSON.parse(await file.files[0].text());
        if (d?.app !== 'booru-mate') throw new Error('不是 Booru Mate 导出的文件');
        const n = BM.mergeBackup(d.data || {}), add = [['stars', '张收藏'], ['subs', '个关注'], ['presets', '个预设'], ['views', '条观看历史']].filter(([k]) => n[k]).map(([k, t]) => `${n[k]} ${t}`);
        if (n.subGroups + n.starGroups) add.push(`${n.subGroups + n.starGroups} 个分组`);
        if (n.customSites) add.push(`${n.customSites} 个自定义站点`);
        msg.textContent = `导入完成，${add.length ? `新增 ${add.join('、')}` : '没有新增内容'}。刷新页面后生效`;
      } catch (e) { msg.textContent = `导入失败：${e.message}`; }
      file.value = ''; // 同一个文件可以再选一次
    } });
    box.append(...BM.syncBox(F));
    const msg = h('span', { class: 'dim', role: 'status' });
    // 开着同步时，清空也会传到其他设备
    const wipe = (label, kind, run, done) => BM.twice(label, () => (BM.syncs(kind) ? '确定清除？其他设备将同步清除' : '确定清除？'), () => { run(); msg.textContent = done; });
    box.append(h('h2', {}, '备份'), h('p', {}, '导入的内容将与本机数据合并，不会删除本机的收藏、关注、分组和预设。显示、下载等单项设置以备份为准。'), h('div', { class: 'acts' },
      h('button', { type: 'button', onclick: async () => {
        const all = BM.kv.get(null);
        for (const k in all) if (/^(trCache|trPause|subsAt|update|setAt|groupsShut|clear\w+|sync.*|f:.+)$/.test(k)) delete all[k]; // 能重新查到的、同步用的令牌都不进备份
        if (all.settings) all.settings = { ...all.settings, creds: {} }; // 密钥不进备份文件
        BM.saveBlob(new Blob([JSON.stringify({ app: 'booru-mate', at: new Date().toISOString(), data: all })], { type: 'application/json' }), `booru-mate-${BM.fmtDate(Date.now())}.json`);
        msg.textContent = '已导出（不含 API 密钥）';
      } }, '导出收藏和设置'), h('button', { type: 'button', onclick: () => file.click() }, '导入'), file,
      wipe('清除看过记录和观看历史', 'seen', BM.clearSeen, '已清除看过记录和观看历史'),
      wipe('清除搜索历史', 'history', BM.clearHistory, '已清除搜索历史'), msg));
  }

  // ---------- 切换 ----------
  async function route() {
    const [v, q] = location.hash.slice(HASH.length).split(/=(.*)/s), view = VIEWS[v] ? v : 'search';
    const to = BM.hubUrl(view, null);
    if (danOf(view).length && new URL(to).origin !== location.origin) return location.replace(to); // 直接打开了旧网址，换到能看图的那一页
    for (const k in tabs) tabs[k].setAttribute('aria-selected', String(k === (view === 'log' ? 'settings' : view)));
    document.title = `${VIEWS[view]} - Booru Mate`;
    let st = null;
    if (q) try { st = BM.expand(JSON.parse(decodeURIComponent(q))); } catch {}
    if (view === 'search' || view === 'stars' || view === 'subs' || view === 'views') return wall(view, st);
    mode = null;
    const box = h('div', { class: 'pagebody' });
    main.replaceChildren(box);
    if (view === 'taste') await taste(box);
    else if (view === 'log') box.append(...BM.logBox());
    else await settings(box);
  }
  BM.onSubs(() => mode === 'subs' && feed.draw());
  BM.onGroups(() => (mode === 'subs' ? feed.draw() : mode === 'stars' && stars.draw()));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (mode === 'views') views.check(); if (mode === 'stars') stars.check(); } });
  addEventListener('hashchange', () => (BM.isHub() ? route() : location.reload()));
  route();
  };
})();

// ===== main.js =====
// 入口：判断页面类型，把面板和图墙挂到站点自己的位置上。
(async () => {
  const BM = NS.BM, root = document.documentElement;
  if (window.top !== window.self || !root || root.dataset.booruMate) return;
  const hub = BM.isHub();
  // 聚合页借用图站的页面：尽早把原内容藏掉，不闪。
  if (hub) BM.addCss(document, 'html:not([data-bm-off]){margin:0!important;padding:0!important;height:auto!important;overflow:auto!important;background:none!important}html:not([data-bm-off]) body{display:none!important}');
  // 借来的页面用不上：等 body 出现，把脚本、样式和整个 body 挪进一个不显示的空文档，它们就不再加载、也不会运行（慢的时候要十几秒）。
  // 不能一上来就 stop()：浏览器等不到「加载完成」，标签页图标就不会换。
  if (hub) {
    if (!document.body) await new Promise((r) => { const m = new MutationObserver(() => { if (document.body) { m.disconnect(); r(); } }); m.observe(root, { childList: true }); });
    if (!BM.hubReady()) return void (root.dataset.bmOff = ''); // 过完验证，页面会自己带着原来的网址重新打开
    const away = document.implementation.createHTMLDocument('');
    for (const el of [...document.head.querySelectorAll('script, link'), document.body]) away.adoptNode(el);
    root.append(document.createElement('body'));
    document.head.append(BM.h('link', { rel: 'icon', href: BM.ICON }));
    setTimeout(() => document.readyState !== 'complete' && stop(), 3000); // 网页本身传得太慢，就不等了
  }
  await BM.loadSettings();
  BM.fixSeen();
  const narrow = Math.min(innerWidth, screen.width) <= 760;

  // ---------- 抢在页面前面 ----------
  // 列表页刚开始加载就做两件事：把原站的列表藏住，免得先闪一下原来的布局；同时去要第一页的数据，不等页面加载完。
  const early = new Map(); // 提前要的数据，第一次用到时直接拿
  const unveil = () => root.removeAttribute('data-bm-wait');
  const sticky = (list) => { // 「保持筛选」打开时，网址里没写条件就带上记住的那些
    const own = Object.keys(BM.compact(list.state)).some((k) => k !== 'tags');
    return BM.settings.sticky && BM.settings.stickyState && !list.fromHash && !own ? { ...BM.expand(BM.settings.stickyState), tags: list.state.tags } : list.state;
  };
  const headStart = () => {
    const site = BM.siteOf(location.host), e = site && BM.engineOf(site), list = site && BM.readListUrl(site, location.href);
    if (!list || BM.settings.disabled[site.host] || BM.settings.layout === 'native') return;
    site.base = location.origin;
    BM.addCss(document, `${e.dom.css}\nhtml[data-bm-wait] :is(${[...e.dom.native, ...e.dom.hide, ...e.dom.tagList, ...(e.dom.head ? [e.dom.head.row, e.dom.head.body] : []), ...(narrow && e.dom.side ? [e.dom.side] : [])].join()}){visibility:hidden!important}`);
    root.dataset.bmWait = '';
    const st = sticky(list);
    if (st.order === 'random' || (e.counts && st.tags.length + !!st.order > 2) || st.tags.some(BM.hasCJK) || (e.useApi && !e.useApi(site))) return;
    const src = new BM.SiteSource(site, (url, kind = 'json') => { const p = BM.http(url, kind); early.set(`${kind} ${url}`, p); return p; });
    src.plan(st).then((plan) => src.page(plan, list.page)).catch(() => {});
  };
  // 页面解析完就动手，不等网站自己的脚本跑完。样式还没到时读不出网站的配色，要等；浏览器这时也不会画。
  const parsed = async () => {
    if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('readystatechange', r, { once: true }));
    const wait = [...document.querySelectorAll('link[rel~=stylesheet]')].filter((l) => !l.sheet && !l.disabled && matchMedia(l.media || 'all').matches);
    await Promise.race([Promise.all(wait.map((l) => new Promise((r) => { l.addEventListener('load', r); l.addEventListener('error', r); }))), BM.sleep(3000)]);
  };
  if (!hub) {
    headStart();
    if (BM.siteOf(location.host)) await parsed();
    else if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    if (!document.body) return;
  }

  let site = BM.siteOf(location.host), isNew = false;
  if (!site && !hub) {
    // 用户在油猴里给别的站加了匹配：认得出程序就记下来，认不出就不插手。
    const engine = BM.detectEngine(document);
    if (!engine) return;
    BM.store.update('customSites', [], (l) => (BM.customSites = [...l.filter((c) => c.host !== location.host), { host: location.host, engine }]));
    site = BM.siteOf(location.host); isNew = true;
  }

  // ---------- 油猴菜单 ----------
  const menu = (label, fn, id) => { if (typeof GM_registerMenuCommand === 'function') return GM_registerMenuCommand(label, fn, { id, autoClose: true }); };
  for (const [v, t] of [['search', '多站搜索'], ['subs', '关注'], ['stars', '收藏'], ['views', '观看历史'], ['settings', '设置']]) menu(t, () => BM.openTab(BM.hubUrl(v)), v);
  const off = site && BM.settings.disabled[site.host];
  if (BM.newVersion()) menu(`更新到 ${BM.newVersion()}`, BM.getUpdate, 'update');
  if (site) menu(`${off ? '启用' : '停用'} ${site.short}`, async () => { const d = { ...BM.settings.disabled }; off ? delete d[site.host] : (d[site.host] = true); await BM.saveSettings({ disabled: d }); location.reload(); }, 'toggle');

  // 老图站没适配手机，浏览器会把整页缩到看不清。补上这一句，按手机宽度排版。
  const fitPhone = async () => {
    if (document.querySelector('meta[name=viewport]')) return;
    document.head.append(BM.h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }));
    for (let i = 0; i < 10 && innerWidth > 760; i++) await BM.sleep(30);
  };
  if (narrow && hub) await fitPhone();
  if (hub) { root.dataset.booruMate = '1'; BM.startSync(); BM.startUpdate(); return BM.runHub(); }
  addEventListener('hashchange', () => BM.isHub() && location.reload());
  if (off) return;
  BM.startSync();
  BM.startUpdate();
  site.base = location.origin;
  const e = BM.engineOf(site), $ = (s) => { for (const x of s ? s.split(/,\s*/) : []) { const el = document.querySelector(x); if (el) return el; } return null; };

  const list = BM.readListUrl(site, location.href), postId = e.readPost(new URL(location.href));
  if (!list && !postId) { if (BM.settings.uiZh) BM.translateUi(document); return; }
  // 人机验证页、维护页上没有这些元素，不插手。
  const thumb0 = document.querySelector('span.thumb, .thumb, article[data-id]');
  // 没有搜索结果的页面不会有图墙容器，退到提示文字的位置，面板照样要有。
  const anchor = list && ($(e.dom.gridBefore) || thumb0?.parentElement || $(e.dom.emptyBefore));
  if (list && !anchor) return unveil();
  root.dataset.booruMate = '1';
  if (narrow && list && BM.settings.layout !== 'native') await fitPhone();
  const get = (url, kind = 'json', opt) => { const k = `${kind} ${url}`, p = early.get(k); early.delete(k); return p ? p.catch(() => BM.http(url, kind, opt)) : BM.http(url, kind, opt); }, source = new BM.SiteSource(site, get);
  BM.setTheme(BM.readTheme(document));
  const retheme = BM.debounce(() => BM.setTheme(BM.readTheme(document)), 200);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retheme);
  new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
  new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-current-user-theme', 'data-theme'] });

  // 站点标签栏：记下分类，补上中文。
  const lists = () => e.dom.tagList.flatMap((s) => [...document.querySelectorAll(s)]);
  for (const l of lists()) { const by = BM.parseTagTypes(l.outerHTML); for (const t in by) for (const n of by[t]) BM.tagTypes.set(n, t); }
  const annotate = () => {
    if (!BM.settings.tagZh) return;
    const want = [];
    for (const a of lists().flatMap((l) => [...l.querySelectorAll('a[href*="tags="]')])) {
      if (a.dataset.bmZh || !/[a-z0-9]/i.test(a.textContent)) continue;
      const t = new URL(a.href).searchParams.get('tags')?.trim();
      if (!t || /\s|^[-~]/.test(t)) continue;
      const zh = BM.tr(t);
      if (!zh) { want.push(t); continue; }
      a.dataset.bmZh = '1';
      a.after(BM.h('span', { style: { opacity: '.62', marginLeft: '5px', fontSize: '.92em' } }, zh));
    }
    BM.wantTr(want);
  };

  if (postId) return postPage();
  await listPage();

  // ---------- 列表页 ----------
  async function listPage() {
    let state = sticky(list);
    // 网址里直接写了中文标签（比如从地址栏搜过来的）：先换成英文标签。
    const zhTags = state.tags.filter((t) => BM.hasCJK(t));
    if (zhTags.length) state = { ...state, tags: await Promise.all(state.tags.map(async (t) => {
      const neg = /^[-~]/.exec(t)?.[0] || '', w = t.slice(neg.length);
      if (!BM.hasCJK(w)) return t;
      const own = BM.searchZh(w), hit = own[0]?.exact ? own[0] : (await BM.act.zhSuggest(w).catch(() => []))?.[0] || own[0];
      return hit ? neg + hit.name : t;
    })) };

    const side = document.querySelector(e.dom.side || 'no-side'), small = matchMedia('(max-width:760px)');
    const natives = [...new Set([...(narrow && side ? [side] : []), ...e.dom.native.flatMap((s) => [...document.querySelectorAll(s)]), anchor])];
    BM.addCss(document, `${e.dom.css}\n[data-bm-off]{display:none!important}\nhtml[data-bm-slim] :is(#post-list,#container){display:block!important}html[data-bm-slim] #post-list .content{margin:0!important;width:auto!important;float:none!important;padding:0 6px!important}`);
    const off = (els, on) => { for (const x of els) x.toggleAttribute('data-bm-off', on); };
    // 窗口缩窄后侧栏放不下，藏起来，面板从「筛选」打开；拉宽后恢复。打开时就窄的，侧栏一直藏着。
    const slim = () => {
      if (!side) return;
      const on = narrow || (small.matches && !app.native);
      root.toggleAttribute('data-bm-slim', on);
      if (!narrow) off([side], on);
    };
    // 图墙上方原站自己的一行（Danbooru 的「图片、尺寸、⋯」）管不到图墙，藏掉。搜单个标签时里面有画师资料或百科，只留这个；换了标签就过期了，整行藏掉。
    const trimHead = (native, tags = list.state.tags) => {
      const hd = e.dom.head, row = hd && $(hd.row);
      if (!row) return;
      const stale = !row.querySelector(hd.keep) || JSON.stringify(tags) !== JSON.stringify(list.state.tags);
      off([row, $(hd.body)].filter(Boolean), !native && stale);
      off(row.querySelectorAll(hd.drop), !native);
    };

    let moved = false;
    const app = new BM.App({
      site, source, state, canNative: true, canFollow: true,
      onUrl(st, plan, page, replace) {
        const url = source.url(st, plan, page);
        trimHead(app.native, st.tags);
        if (url === location.href) return;
        moved = true;
        history[replace ? 'replaceState' : 'pushState'](history.state, '', url);
      },
      onLayout(native) {
        if (native && moved) return location.reload();
        source.nativeLimit = native ? list.native.per : 0;
        off([...natives, ...lists()], !native);
        trimHead(native, app.state.tags);
        app.grid.host.hidden = false;
        app.grid.wall.hidden = app.grid.tail.hidden = native;
        slim();
        if (!native && app.booted) app.search(true);
      },
      onNativeSearch: (st, plan) => location.assign(source.url(st, plan, 1)),
      onNative(posts, ok) {
        for (const p of posts) {
          const el = document.querySelector(`#post_${p.id}, #p${p.id}, #s${p.id}, article[data-id="${p.id}"]`);
          const box = el?.closest('article, li, .thumb') || el;
          if (box) { box.toggleAttribute('data-bm-off', !ok.has(p.id)); box.style.opacity = app.faded(p) ? '.45' : ''; }
        }
      },
    });
    document.documentElement.append(app.ovHost);

    // 手机这样的窄屏上侧栏会叠在图的上面，面板改放进抽屉。
    const slot = !narrow && $(e.dom.panelBefore);
    if (slot && slot.offsetParent !== null) {
      slot.before(app.panel.host);
      app.trim();
      off(e.dom.hide.map($).filter(Boolean), true);
    } else app.grid.fBtn.hidden = false;
    slim();
    small.addEventListener('change', slim);

    // 第一屏：原站的列表已经藏住了。它的图就是要搜的内容时，先拿来排好，数据到了原地补全；拿不到就等数据，超过 1.5 秒才出加载提示。
    const native = BM.settings.layout === 'native', box = app.grid.host;
    const same = !native && state === list.state && state.order !== 'random' && (list.page - 1) * e.perPage(site) === (list.native.page - 1) * list.native.per;
    if (same) {
      if (e.useApi && !e.useApi(site)) early.set(`text ${e.listUrl(site, list.tags, list.page)}`, Promise.resolve(root.outerHTML)); // 数据就在这个网页里，不用再取一遍
      else app.quick = e.onPage?.(site);
    }
    const tuck = (on) => Object.assign(box.style, { height: on ? '0' : '', overflow: on ? 'hidden' : '', visibility: on ? 'hidden' : '' }); // 要留着宽度，图墙按它算列数。配色也写在 style 里，不能整个清掉
    if (!native) { tuck(true); setTimeout(() => app.onFirst && tuck(false), 1500); }
    anchor.before(box);
    trimHead(native, state.tags);
    app.onFirst = () => {
      app.onFirst = null;
      tuck(false);
      if (!native && !(app.error && !app.posts.length)) off([...natives, ...lists()], true);
      unveil();
    };
    app.wasNative = native;
    if (native) { source.nativeLimit = list.native.per; app.grid.wall.hidden = app.grid.tail.hidden = true; }
    if (isNew) app.toast(`已识别 ${site.host}（${e.name}），脚本已启用`);
    await app.search(false, native ? list.native.page : list.page, { silent: !zhTags.length });
    app.onFirst?.();
    early.clear();
    app.grid.fit();
    app.watchPanel();

    addEventListener('popstate', () => {
      if (BM.isHub() || app.viewer.held?.same()) return; // 后一种：这次返回只是关看图器
      const l = BM.readListUrl(site, location.href);
      if (!l || native) return location.reload();
      app.setState({ ...BM.emptyState(), ...l.state }, { from: 'url' });
      app.search(true, l.page, { silent: true });
    });
    addEventListener('keydown', (ev) => {
      if (ev.target.closest?.('input, textarea, select, [contenteditable]') || ev.target.dataset?.bm !== undefined || ev.ctrlKey || ev.metaKey || ev.altKey || app.viewer.isOpen) return;
      if (ev.key === '/' || ev.key === 'q') {
        ev.preventDefault(); ev.stopImmediatePropagation();
        const h = app.panel.host, r = h.getBoundingClientRect();
        if (!h.isConnected || !h.offsetParent || r.bottom < 80) app.toggleDrawer(true); else app.panel.search.input.focus();
      }
    }, true);
    if (BM.settings.uiZh) { BM.translateUi(document); setTimeout(() => BM.translateUi(document), 1200); }
    if (native) { annotate(); BM.onTr(annotate); }
  }

  // ---------- 单图页 ----------
  async function postPage() {
    if (BM.settings.uiZh) BM.translateUi(document);
    annotate();
    BM.onTr(annotate);
    const app = new BM.App({ site, source, state: BM.emptyState() });
    app.more = false;
    app.jumpTag = async (t) => { const s = { ...BM.emptyState(), tags: [t] }; location.assign(source.url(s, await source.plan(s), 1)); };
    document.documentElement.append(app.ovHost);
    let post;
    try { post = await e.getPost(site, postId, get); } catch { return; }
    await app.loadMarks([post]);
    app.markSeen(post);
    const { h, icon } = BM;
    const btn = (ic, title, fn) => h('button', { type: 'button', title, 'aria-label': title, onclick: fn, style: { width: '32px', height: '30px', padding: '0' } }, icon(ic, 17));
    const star = btn('star', '收藏', () => app.star([post]));
    app.onStar = () => star.setAttribute('aria-pressed', String(app.starred.has(post.key))); // 撤销、在看图器里收藏，也走这里
    app.onStar();
    app.overlay.append(h('div', { class: 'dock' },
      h('button', { type: 'button', title: '缩放、译注、查找同图', onclick: () => app.viewer.open(post, [post]) }, icon('grid', 15), '看图器'),
      btn('down', '下载原图', () => app.download([post])), star,
      btn('search', '以图搜图', (ev) => app.menu(ev.currentTarget, BM.reverseLinks(post))),
      btn('copy', '复制标签', (ev) => app.menu(ev.currentTarget, [{ label: '原样标签', run: () => app.copy(post.tags.join(' ')) }, { label: 'AI 提示词', run: () => app.copy(BM.toPrompt(post)) }]))));
  }
})().catch((err) => { document.documentElement?.removeAttribute('data-bm-wait'); console.error('[Booru Mate]', err); });
})();
