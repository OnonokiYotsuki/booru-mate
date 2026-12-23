// 下载：最多同时 3 个，失败的可以重试；也能打包成一个 zip，文件夹结构放在包里。
(() => {
  const BM = globalThis.BM;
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
