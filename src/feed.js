// 关注页：左边是关注名单，右边是所有关注的作品合成的一面图墙。图墙本身由聚合页的 App 负责，这里只管名单和顶栏。
(() => {
  const BM = globalThis.BM, { h, icon } = BM;
  const GROUPS = [['artist', '画师'], ['copyright', '作品'], ['character', '角色'], ['search', '搜索']];
  const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? '刚更新过' : m < 60 ? `${m} 分钟前更新` : m < 2880 ? `${Math.round(m / 60)} 小时前更新` : `${Math.round(m / 1440)} 天前更新`; };

  // reload：重新铺图墙；toast：弹提示。
  BM.makeFeed = ({ reload, toast }) => {
    const side = h('div', { class: 'subs' }), bar = h('div', { class: 'feedbar' });
    let sel = null, busy = '';
    const nameOf = BM.subName, siteOf = (s) => BM.siteOf(s.host)?.short || s.host;
    // 名字后面的小字：有重名时写上是哪个站，再写附带的筛选。
    const noteOf = (s) => [BM.subList().some((x) => x.id !== s.id && nameOf(x) === nameOf(s)) && siteOf(s), BM.subExtra(s)].filter(Boolean).join('，');
    // 正在看的那一个；总共只关注了一个时，不用点就是它。
    const picked = () => { const l = BM.subList(); return l.find((s) => s.id === sel) || (l.length === 1 ? l[0] : null); };
    const show = (id) => { sel = id; draw(); scrollTo({ top: 0 }); reload(); };

    const name = (kids, on, fn, title) => h('button', { type: 'button', class: 'nm', 'aria-pressed': String(on), onclick: fn, title }, kids);
    const row = (s) => h('div', { class: 'sub' },
      name([h('span', { class: `t-${BM.subType(s)}` }, nameOf(s)), noteOf(s) && h('small', {}, noteOf(s))], picked()?.id === s.id, () => show(s.id), `${s.state.tags?.join(' ') || s.name}\n${siteOf(s)}\n点击只看它`),
      h('button', { type: 'button', class: 'ic', title: `去 ${siteOf(s)} 看`, 'aria-label': `在原站看 ${s.name}`, onclick: () => BM.act.openSub(s.id) }, icon('open', 14)),
      h('button', { type: 'button', class: 'ic', title: '取消关注', 'aria-label': `取消关注 ${s.name}`, onclick: () => { if (sel === s.id) sel = null; BM.act.unfollow(s.id); toast(`已取消关注「${nameOf(s)}」`); reload(); } }, icon('close', 14)),
      s.err && h('div', { class: 'why' }, `没取到：${s.err}`));

    function draw() {
      const subs = BM.subList();
      if (!subs.length) {
        side.replaceChildren(h('p', { class: 'dim' }, '还没有关注。打开任意图站，在左侧「图中标签」里点画师或作品名旁边的人像图标就行。看图器的信息栏里也有。'));
        return bar.replaceChildren();
      }
      side.replaceChildren(...[
        subs.length > 1 && h('div', { class: 'sub' }, name('全部关注', !picked(), () => show(null), '所有关注的作品合在一起，新的在前')),
        ...GROUPS.flatMap(([k, label]) => {
          const l = subs.filter((s) => BM.subType(s) === k).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
          return l.length ? [h('h3', {}, label), ...l.map(row)] : [];
        })].filter(Boolean));
      const one = picked(), last = one ? one.at : Math.max(...subs.map((s) => s.at || 0));
      bar.replaceChildren(h('span', { class: 'dim small' }, busy || (last ? ago(last) : '')),
        h('button', { type: 'button', disabled: !!busy, onclick: () => refresh(one ? [one] : BM.subList(), true) }, '刷新'));
    }

    async function refresh(subs, manual) {
      if (busy || !subs.length) return;
      let changed = false;
      busy = `正在更新 0 / ${subs.length}`; draw();
      try { changed = await BM.act.refreshSubs(subs, (i, n) => { busy = `正在更新 ${i} / ${n}`; draw(); }); } finally { busy = ''; draw(); }
      if (manual) return changed || picked() ? reload() : toast('已经是最新的了');
      // 只看一个时本来就是现取的；已经往下翻了就不打断，免得图突然全换掉。
      if (changed && !picked() && scrollY < 300) reload();
    }

    return {
      side, bar, draw, source: new BM.FeedSource(() => (picked() ? [picked()] : BM.subList()), BM.http),
      // 打开关注页：先铺已经存下的，再去更新超过 5 分钟没更新、上次没取到、或者还没存过图的。
      start() {
        sel = null; draw();
        const subs = BM.subList(), got = BM.kv.get(subs.map((s) => `f:${s.id}`));
        refresh(subs.filter((s) => s.err || !got[`f:${s.id}`] || Date.now() - (s.at || 0) >= 5 * 60e3));
      },
    };
  };
})();
