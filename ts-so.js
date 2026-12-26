// Nối sổ tích sản (sothuchi.ts) với sổ thu chi (sothuchi.tx). Nạp sau parse.js, trước app.js.
// - window.isThu(x): một khoản có tính vào "Thu" không. Thu = khoản thu, trừ "Hoàn tiền" (đã trừ vào Đã chi) và "Bán tích sản"
//   (bán vàng là đổi tài sản ra tiền, không phải thu nhập). Giống hệt bản dự phòng trong bao.js.
// - Danh mục thu mới "Bán tích sản" (chỉ chọn tay hoặc do màn Vàng tạo; parse.js không tự đoán ra danh mục này).
// - Mua vàng: khoản chi danh mục "Tích sản, đầu tư" (không vào Đã chi), nguồn tiền/thẻ, trả góp gop nếu có.
//   Bán vàng: khoản thu "Bán tích sản". Liên kết hai chiều: tx.ts = mã món (phiếu nhiều món: các mã cách nhau dấu phẩy);
//   món: tx = mã khoản chi lúc mua, txBan = mã khoản thu lúc bán.
// Hàm tạo khoản chạy BÊN TRONG SO.commit(m => …) của app.js để được hết hoặc không gì cả, hoàn tác được.
(function (root) {
  const INV = 'Tích sản, đầu tư', BACK = 'Hoàn tiền', SELL = 'Bán tích sản';
  const isThu = x => !!x && x.type === 'thu' && x.cat !== BACK && x.cat !== SELL;
  const isBan = x => !!x && x.type === 'thu' && x.cat === SELL;
  const isMua = x => !!x && x.type === 'chi' && x.cat === INV;
  root.isThu = isThu;

  // Danh mục: thêm "Bán tích sản" vào danh sách thu (trước "Thu khác"), không sửa parse.js
  const VN = root.VN;
  if (VN && typeof VN.catNames === 'function' && !VN.catNames._ts) {
    const goc = VN.catNames, moi = t => { const a = goc(t); if (t !== 'thu' || a.includes(SELL)) return a; const i = a.indexOf(VN.OTHER && VN.OTHER.thu); a.splice(i < 0 ? a.length : i, 0, SELL); return a; };
    moi._ts = 1; VN.catNames = moi;
  }

  const S = () => { const s = root.SO; if (!s || typeof s.put !== 'function') throw new Error('Sổ chưa sẵn sàng.'); return s; };
  const okNgay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  const tien = v => Number.isSafeInteger(v) && v > 0 ? v : 0;
  const ids = s => String(s || '').split(',').map(v => v.trim()).filter(Boolean);
  const chiSo = slm => { const n = (slm || 0) / 10000; return (Math.round(n * 10000) / 10000).toString().replace('.', ','); };
  const tenMon = x => (x.ten || x.loai || 'vàng').trim();

  // Bản nháp khoản chi khi mua một món. o: { src, gop (số kỳ trả góp), date, desc, amount }
  function chiMua(id, x, o) {
    o = o || {}; const amount = tien(o.amount) || tien(x && x.tong);
    if (!id || !x) throw new Error('Thiếu món vàng.');
    if (!amount) throw new Error('Món này chưa có tổng tiền mua.');
    const date = okNgay(o.date) ? o.date : x.ngayMua; if (!okNgay(date)) throw new Error('Món này chưa có ngày mua.');
    const gop = Number.isInteger(o.gop) && o.gop > 1 && o.gop <= 60 ? o.gop : 0;
    return { type: 'chi', amount, desc: (o.desc || 'Mua ' + chiSo(x.slm) + ' chỉ ' + tenMon(x)).slice(0, 200), cat: INV, src: o.src || '', to: '', cand: [], date, said: '', ts: id, ...(gop ? { gop } : {}) };
  }
  // Bản nháp khoản thu khi bán một hoặc nhiều món (phiếu bán). L: [[id, món], …]. o: { src, date, amount, desc }
  function thuBan(L, o) {
    o = o || {}; L = (L || []).filter(e => e && e[0] && e[1]); if (!L.length) throw new Error('Chưa chọn món để bán.');
    const amount = tien(o.amount) || L.reduce((n, [, x]) => n + (tien(x.tienBan) || 0), 0); if (!amount) throw new Error('Chưa có số tiền bán.');
    const date = okNgay(o.date) ? o.date : L[0][1].ngayBan; if (!okNgay(date)) throw new Error('Chưa có ngày bán.');
    const slm = L.reduce((n, [, x]) => n + (x.slm || 0), 0), desc = o.desc || (L.length === 1 ? 'Bán ' + chiSo(slm) + ' chỉ ' + tenMon(L[0][1]) : `Bán ${L.length} món vàng, ${chiSo(slm)} chỉ`);
    return { type: 'thu', amount, desc: desc.slice(0, 200), cat: SELL, src: o.src || '', to: '', cand: [], date, said: '', ts: L.map(e => e[0]).join(',') };
  }

  // Trong commit: tạo khoản chi cho món tsId và nối hai chiều. Trả mã khoản mới.
  function taoMua(m, tsId, o) {
    const so = S(), x = m.ts.get(tsId); if (!x) throw new Error('Không thấy món vàng.');
    if (x.tx && m.tx.has(x.tx)) throw new Error('Món này đã có khoản chi trong sổ.');
    const txId = so.uid(); so.put(m, 'tx', txId, so.body({ ...chiMua(tsId, x, o), at: Date.now() }));
    so.put(m, 'ts', tsId, { ...x, tx: txId }); return txId;
  }
  // Trong commit: tạo khoản thu "Bán tích sản" cho các món (đã ghi bán) và nối hai chiều.
  function taoBan(m, tsIds, o) {
    const so = S(), L = (tsIds || []).map(id => [id, m.ts.get(id)]);
    if (L.some(e => !e[1])) throw new Error('Không thấy món vàng.');
    if (L.some(e => e[1].txBan && m.tx.has(e[1].txBan))) throw new Error('Có món đã có khoản bán trong sổ.');
    const txId = so.uid(); so.put(m, 'tx', txId, so.body({ ...thuBan(L, o), at: Date.now() }));
    for (const [id, x] of L) so.put(m, 'ts', id, { ...x, txBan: txId });
    return txId;
  }
  // Trong commit: nối một khoản đã có trong sổ (vd. khoản mua vàng tháng 12 đã ghi từ thẻ) với món. kieu: 'mua' | 'ban'
  function noi(m, tsId, txId, kieu) {
    const so = S(), x = m.ts.get(tsId), t = m.tx.get(txId); if (!x || !t) throw new Error('Không thấy món hoặc khoản.');
    const f = kieu === 'ban' ? 'txBan' : 'tx', cu = ids(t.ts);
    so.put(m, 'tx', txId, so.body({ ...t, ts: [...new Set([...cu, tsId])].join(',') }));
    so.put(m, 'ts', tsId, { ...x, [f]: txId });
  }
  // Trong commit: bỏ liên kết (không xóa khoản nào). Gọi khi xóa món (txId bỏ trống: mọi khoản nối với món) hoặc xóa khoản.
  function boNoi(m, tsId, txId) {
    const so = S(), x = tsId && m.ts.get(tsId);
    const T = txId ? [txId] : x ? [x.tx, x.txBan].filter(Boolean) : [];
    for (const k of T) { const t = m.tx.get(k); if (!t || !t.ts) continue; const r = ids(t.ts).filter(v => !tsId || v !== tsId), { ts, ...rest } = t; so.put(m, 'tx', k, so.body(r.length && tsId ? { ...rest, ts: r.join(',') } : rest)); }
    if (x) { const y = { ...x }; if (!txId || y.tx === txId) delete y.tx; if (!txId || y.txBan === txId) delete y.txBan; delete y.upd; if (y.tx !== x.tx || y.txBan !== x.txBan) so.put(m, 'ts', tsId, y); }
    else if (txId) for (const [id, y] of m.ts) if (y.tx === txId || y.txBan === txId) { const z = { ...y }; if (z.tx === txId) delete z.tx; if (z.txBan === txId) delete z.txBan; delete z.upd; so.put(m, 'ts', id, z); }
  }

  // Nhắc khi sửa một bên: so món với khoản nối với nó. Trả danh sách câu (rỗng = khớp). mem: SO.mem() hoặc m trong commit
  function lech(mem, tsId) {
    const x = mem.ts.get(tsId), out = []; if (!x) return out;
    const t = x.tx && mem.tx.get(x.tx);
    if (x.tx && !t) out.push('Khoản chi lúc mua đã bị xóa khỏi sổ.');
    if (t) { if (t.amount !== x.tong) out.push(`Khoản chi trong sổ ${t.amount.toLocaleString('vi-VN')}đ, món ghi ${(x.tong || 0).toLocaleString('vi-VN')}đ.`); if (x.ngayMua && t.date !== x.ngayMua) out.push(`Ngày mua khác ngày của khoản chi (${t.date}).`); }
    const b = x.txBan && mem.tx.get(x.txBan);
    if (x.txBan && !b) out.push('Khoản thu lúc bán đã bị xóa khỏi sổ.');
    if (b) {
      const L = ids(b.ts).map(i => mem.ts.get(i)).filter(Boolean), sum = L.reduce((n, y) => n + (y.tienBan || 0), 0);
      if (L.length && L.every(y => Number.isSafeInteger(y.tienBan)) && sum !== b.amount) out.push(`Khoản thu trong sổ ${b.amount.toLocaleString('vi-VN')}đ, tiền bán các món cộng lại ${sum.toLocaleString('vi-VN')}đ.`);
      if (x.ngayBan && b.date !== x.ngayBan) out.push(`Ngày bán khác ngày của khoản thu (${b.date}).`);
    }
    return out;
  }
  // Khoản tx có nối với món nào không (để màn sửa khoản nhắc "khoản này nối với món vàng …")
  const monCua = (mem, tx) => ids(tx && tx.ts).filter(i => mem.ts && mem.ts.has(i));

  root.TsSo = { INV, BACK, SELL, isThu, isBan, isMua, chiMua, thuBan, taoMua, taoBan, noi, boNoi, lech, monCua, ids };
  if (typeof module === 'object' && module.exports) module.exports = root.TsSo;
})(typeof window === 'undefined' ? globalThis : window);
