// Ảnh hóa đơn của khoản nhóm (T33): thu nhỏ trên máy (≤ 200 KB, JPEG), lưu trong IndexedDB RIÊNG "sothuchi-anh".
// Không nằm trong localStorage nên KHÔNG vào bản sao JSON, bản chụp mỗi ngày hay link chỉ xem. Khoản nhóm chỉ giữ mã ảnh (gx.anh).
// AnhNhom.luu(file) → Promise<mã> · lay(mã) → Promise<Blob|null> · xoa(mã) · co(mã) → Promise<bool> · render(el, grp, gx) (cả nhóm) · xem(el, mã, {xoa}) · thuNho(file)
(function (root) {
  const DB = 'sothuchi-anh', ST = 'anh', MAX = 200 * 1024, CANH = 1600;
  const err = (code, message) => Object.assign(new Error(message), { code });
  const full = e => !!e && (e.name === 'QuotaExceededError' || /quota|space|full/i.test(e.name + ' ' + (e.message || '')));
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((ok, no) => {
      if (!root.indexedDB) return no(err('khong', 'Trình duyệt này không lưu được ảnh.'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(err('khong', 'Không mở được chỗ lưu ảnh.')); };
    });
    return dbp;
  }
  const tx = (mode, f) => db().then(d => new Promise((ok, no) => {
    let out; const t = d.transaction(ST, mode), s = t.objectStore(ST);
    try { out = f(s); } catch (e) { return no(full(e) ? err('day', 'Máy hết chỗ lưu ảnh. Khoản vẫn được lưu, chỉ chưa có ảnh.') : e); }
    t.oncomplete = () => ok(out && 'result' in out ? out.result : out);
    t.onerror = t.onabort = () => { const e = t.error; no(full(e) ? err('day', 'Máy hết chỗ lưu ảnh. Khoản vẫn được lưu, chỉ chưa có ảnh.') : err('loi', 'Chưa lưu được ảnh.')); };
  }));

  // Thu nhỏ: cạnh dài ≤ 1600 px, JPEG chất lượng giảm dần, rồi giảm cỡ cho tới khi ≤ 200 KB
  async function thuNho(file) {
    if (!file || !/^image\//.test(file.type || '')) throw err('loai', 'Hãy chọn một tệp ảnh.');
    let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { try { bmp = await createImageBitmap(file); } catch (e2) { throw err('loai', 'Không đọc được ảnh này.'); } }
    let w = bmp.width, h = bmp.height, k = Math.min(1, CANH / Math.max(w, h));
    const enc = (W, H, q) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(bmp, 0, 0, W, H); return new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); };
    for (let lan = 0; lan < 8; lan++) {
      const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
      for (const q of [0.8, 0.65, 0.5]) { const b = await enc(W, H, q); if (b && b.size <= MAX) { bmp.close && bmp.close(); return b; } }
      k *= 0.75;
    }
    bmp.close && bmp.close(); throw err('lon', 'Ảnh quá lớn, chưa thu nhỏ được.');
  }
  const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  async function luu(file) { const b = await thuNho(file), id = uid(); await tx('readwrite', s => s.put({ id, blob: b, at: Date.now(), size: b.size })); return id; }
  const lay = id => id ? tx('readonly', s => s.get(String(id))).then(r => r ? r.blob : null) : Promise.resolve(null);
  const co = id => lay(id).then(b => !!b).catch(() => false);
  const xoa = id => id ? tx('readwrite', s => s.delete(String(id))) : Promise.resolve();
  const dung = () => tx('readonly', s => s.getAll()).then(a => ({ n: a.length, byte: a.reduce((n, x) => n + (x.size || 0), 0) }));

  // Xem ảnh: hình nhỏ, chạm mở cỡ thật (tab mới). o.xoa: hàm gọi khi bấm "Bỏ ảnh"
  const urls = new WeakMap();
  // render(el, grp, gx): mọi ảnh hóa đơn của nhóm (tab "Thêm" của nhom.js). render(el, mã, {xoa}): một ảnh (= xem)
  async function render(el, a, b) {
    if (a && typeof a === 'object') return gallery(el, a, b); return xem(el, a, b);
  }
  async function gallery(el, grp, gx) {
    if (!el) return; const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
    const L = (gx instanceof Map ? [...gx] : gx || []).map(e => Array.isArray(e) ? { ...e[1], id: e[0] } : e).filter(x => x && x.anh && (!grp.id || !x.g || x.g === grp.id));
    if (!L.length) { el.innerHTML = '<p class="empty">Chưa có ảnh hóa đơn nào. Thêm ảnh trong hộp thoại khoản nhóm.</p>'; return; }
    el.innerHTML = `<div class="group">${L.map((x, i) => `<div class="cell" style="display:block"><span>${E(x.desc || 'Khoản')}<small>${E(x.date || '')}</small></span><div data-anh="${i}" style="margin-top:8px"></div></div>`).join('')}</div>`;
    await Promise.all(L.map((x, i) => xem(el.querySelector(`[data-anh="${i}"]`), x.anh)));
  }
  async function xem(el, id, o) {
    o = o || {}; if (!el) return; const old = urls.get(el); if (old) { URL.revokeObjectURL(old); urls.delete(el); }
    if (!id) { el.innerHTML = ''; return; }
    let b = null; try { b = await lay(id); } catch (e) { }
    if (!b) { el.innerHTML = '<p class="empty">Ảnh không còn trên máy này (ảnh không đi theo bản sao hay link).</p>'; return; }
    const u = URL.createObjectURL(b); urls.set(el, u);
    el.innerHTML = `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Ảnh hóa đơn" style="max-width:100%;max-height:240px;border-radius:12px;display:block"></a>${o.xoa ? '<button type="button" class="btn quiet" data-boanh>Bỏ ảnh</button>' : ''}`;
    const bt = el.querySelector('[data-boanh]'); if (bt) bt.onclick = () => o.xoa(id);
  }

  const AnhNhom = { luu, lay, co, xoa, dung, render, xem, thuNho, MAX };
  root.AnhNhom = AnhNhom;
})(typeof window === 'undefined' ? globalThis : window);
