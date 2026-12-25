// 版本：每天看一次 Greasy Fork 上的版本号，有新版就提醒一次，安装由油猴完成；更新以后再提示一次，可以看更新日志。
// 日志写在 CHANGELOG.md，由 build.js 放进 BM.changes：[{ver, date, items}]，新的在前。
(() => {
  const BM = globalThis.BM, { h } = BM;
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
