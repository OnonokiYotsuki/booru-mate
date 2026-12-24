// 与站点无关的搜索状态，以及在本地判断一张图是否符合条件。
// 各站语法的翻译在 engines.js，这里只管"条件是什么"。
(() => {
  const BM = globalThis.BM;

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
