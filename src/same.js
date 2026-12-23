// 去重：同一组父子图、重传、换尺寸、小改动的图叠成一张。先看原站的标注，再看画面，画面取不到才比标签。
(() => {
  const BM = globalThis.BM;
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
