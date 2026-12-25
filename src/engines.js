// 各家 booru 引擎的适配层：语法翻译、列表抓取、单图补全、补全词、页面上的挂载点。
// 语法以 2026-12 实测为准，几处反直觉的地方写在对应注释里。
(() => {
  const BM = globalThis.BM;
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
