// 站内收藏：跟着收藏一起加、一起取消。只有正开着图所在的那个站时才办得到：要用那个站页面上的登录状态和令牌。
(() => {
  const BM = globalThis.BM;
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
