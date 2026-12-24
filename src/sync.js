// 自动同步：把数据存到自己的 GitHub 私有仓库，几台电脑之间合并。
// 云端每一类数据一个文件，哪份变了只传哪份。本机记着「上次同步完是什么样」（syncBase），拿它和本机、云端比，
// 就分得清一条记录是这边删的、那边删的，还是谁新加的。
(() => {
  const BM = globalThis.BM, { h } = BM, MIN = 6e4, DIR = 'booru-mate', V = 3;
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
    return [h('h2', {}, '自动同步'), h('p', {}, '通过你的 GitHub 私有仓库同步关注、本地收藏、预设和设置。在其他设备填写相同的仓库和令牌即可合并数据。API 密钥、令牌和列数不会同步。'),
      F('仓库', repo, ['须为私有仓库。', link('https://github.com/new?name=booru-mate-data&visibility=private', '新建仓库')]),
      F('令牌', token, [link('https://github.com/settings/personal-access-tokens/new?name=booru-mate&description=booru-mate+sync&expires_in=366&contents=write', '生成令牌'), '：Repository access 选择「Only select repositories」并勾选该仓库，其余保持默认。有效期一年']),
      F('可选内容', h('div', { class: 'checks' }, h('label', { class: 'sw' }, seen, '看过记录和观看历史'), h('label', { class: 'sw' }, past, '搜索历史')), '仅对本机生效。关闭后停止上传，已上传的数据须在仓库中手动删除：看过记录和观看历史为 seen.json、views.json，搜索历史为 history.json'),
      h('div', { class: 'acts' }, go, off, msg)];
  };
})();
