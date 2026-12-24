// 右键菜单：图片、选中的一批图、标签各有哪些项。菜单怎么画、放在哪，在 app.js 的 menu 里。
(() => {
  const BM = globalThis.BM;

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
      { icon: 'star', label: star ? '取消收藏' : '本地收藏', key: key('S'), run: () => app.star([p]) },
      app.canFav(p) && { icon: 'heart', label: '站内收藏', key: key('F'), run: () => app.siteFav(p) },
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
      { icon: 'star', label: app.allStarred(posts) ? '取消收藏' : '本地收藏', run: () => app.star(posts) },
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
