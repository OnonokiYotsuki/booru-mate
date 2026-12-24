// 公共底座：命名空间、DOM 助手、设置存储、限速请求。各文件共用 globalThis.BM，build.js 把它们合成一个脚本。
(() => {
  const BM = (globalThis.BM = globalThis.BM || {});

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
    heart: 'M12 20.5 4.6 13a4.9 4.9 0 0 1 7-6.9l.4.5.4-.5a4.9 4.9 0 0 1 7 6.9L12 20.5Z',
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
