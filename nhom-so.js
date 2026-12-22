// Khoản nhóm → khoản sổ cá nhân. Chỉ là hàm thuần trên kho m (Map tx, gx, grp, del) của app.js:
// gọi BÊN TRONG commit(m => …) để khoản nhóm và khoản cá nhân liên kết được ghi một lần, hoàn tác trả cả hai.
// Quy tắc (BA mục 2, 6, 7.2; chủ app chốt Q2a):
//  - Tôi trả: chi amount = số quẹt thật (dư nợ thẻ, sao kê, ưu đãi vẫn đúng), phan = phần của tôi → "Đã chi" chỉ cộng phan.
//  - Người khác trả hộ, tôi có phần: chi amount = phần của tôi, không nguồn, no: 1 (không vào "Chưa rõ nguồn").
//  - Trả lại có Tôi: chuyển tiền (không vào Thu, không vào Đã chi). Tôi trả → src là nguồn của tôi; Tôi nhận → to là nguồn của tôi.
//  - Tôi không liên quan: không có khoản cá nhân.
(function (root) {
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const int = v => Number.isSafeInteger(v) ? v : 0;
  const meOf = grp => ((grp && Array.isArray(grp.tv) ? grp.tv : []).find(t => t && t.toi) || {}).id || '';
  // Ghi giống put()/rm() của app.js: upd luôn tăng, xóa để lại dấu del để bản sao không làm sống lại
  function put(m, k, id, d, now) { const x = k + '/' + id; m[k].set(id, { ...d, upd: Math.max(now, (m.del.get(x) || 0) + 1, (+(m[k].get(id) || {}).upd || 0) + 1) }); m.del.delete(x); }
  function rm(m, k, id, now) { if (m[k].delete(id)) m.del.set(k + '/' + id, now); }
  // Bỏ các trường nhóm khỏi khoản cá nhân (khoản vẫn là chi tiêu thật, chỉ hết liên kết)
  const bare = t => { const o = { ...t }; delete o.nhom; delete o.phan; delete o.no; delete o.upd; return o; };

  // Vai của tôi trong một khoản nhóm: 'tra' (tôi trả chi), 'no' (người khác trả, tôi có phần), 'ra' / 'vao' (trả lại), '' (không liên quan)
  function role(gx, grp) {
    const me = meOf(grp); if (!me || !gx) return '';
    if (gx.loai === 'tra') return gx.by === me ? 'ra' : gx.den === me ? 'vao' : '';
    if (gx.by === me) return 'tra';
    return int((gx.chia || {})[me]) > 0 ? 'no' : '';
  }

  // Khoản cá nhân cho khoản nhóm gx (chưa có upd, chưa có id). null = tôi không liên quan.
  // oldTx: khoản cá nhân đang liên kết (giữ at, nguồn khi cùng vai, các dấu xem/nghi/imp/cho). srcId: nguồn tiền vừa chọn (undefined = giữ cũ).
  function txFor(gx, grp, oldTx, srcId, gxId) {
    const r = role(gx, grp); if (!r) return null;
    const me = meOf(grp), o = oldTx || {}, amount = int(gx.amount), id = gxId || gx.id || o.nhom || '';
    const oldR = !oldTx ? '' : o.type === 'chuyen' ? (o.to && !o.src ? 'vao' : 'ra') : o.no ? 'no' : 'tra';
    const keep = srcId !== undefined ? String(srcId || '') : oldR === r ? (r === 'vao' ? o.to : o.src) || '' : '';
    const t = {
      desc: gx.desc || o.desc || '', cat: gx.cat || o.cat || '', date: gx.date, ym: String(gx.date || '').slice(0, 7), said: gx.said || o.said || '',
      cand: [], at: o.at || gx.at || Date.now(), nhom: id,
      ...(o.xem ? { xem: 1 } : {}), ...(o.nghi ? { nghi: o.nghi } : {}), ...(o.imp ? { imp: 1 } : {}), ...(o.imp && o.tep ? { tep: o.tep } : {}),
    };
    if (r === 'tra') return { type: 'chi', amount, ...t, src: keep, to: '', phan: Math.min(amount, Math.max(0, int((gx.chia || {})[me]))), ...(o.cho && o.type === 'chi' ? { cho: 1 } : {}) };
    if (r === 'no') return { type: 'chi', amount: int(gx.chia[me]), ...t, src: '', to: '', no: 1 };
    // trả lại: số tiền đúng số chuyển; khoản cá nhân kiểu chuyển, một đầu là nguồn của tôi, đầu kia trống
    const nghi = t.nghi && oldR === r && o.amount === amount ? { nghi: t.nghi } : {}; delete t.nghi;
    return { type: 'chuyen', amount, ...t, ...nghi, cat: (root.VN && root.VN.OTHER && root.VN.OTHER.chuyen) || t.cat, src: r === 'ra' ? keep : '', to: r === 'vao' ? keep : '' };
  }

  // Kiểm khoản nhóm trước khi ghi. Lỗi ném { code: 'nhom', msg } để app báo.
  function check(m, gx) {
    const bad = msg => { throw { code: 'nhom', msg }; };
    if (!gx || !m.grp.has(gx.g)) bad('Không thấy nhóm của khoản này.');
    if (!Number.isSafeInteger(gx.amount) || gx.amount <= 0) bad('Số tiền chưa đúng.');
    if (!/^\d{4}-\d\d-\d\d$/.test(gx.date || '')) bad('Chọn ngày của khoản này.');
    const ids = new Set((m.grp.get(gx.g).tv || []).map(t => t.id));
    if (!ids.has(gx.by)) bad('Chọn người trả.');
    if (gx.loai === 'tra') { if (!ids.has(gx.den) || gx.den === gx.by) bad('Chọn người nhận.'); return; }
    if (gx.loai !== 'chi') bad('Loại khoản không đúng.');
    const c = Object.entries(gx.chia || {}); let s = 0;
    for (const [k, v] of c) { if (!ids.has(k) || !Number.isSafeInteger(v) || v < 0) bad('Phần chia không đúng.'); s += v; }
    for (const v of Object.values(gx.nhap || {})) if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) bad('Số nhập không được âm.'); // chia.js chưa chặn số âm (báo Dev 2)
    if (!c.length || s !== gx.amount) bad('Còn lệch ' + Math.abs(gx.amount - s).toLocaleString('vi-VN') + 'đ.');
  }

  // Cảnh báo cho giao diện (hỏi trước khi lưu, và trả về sau khi lưu):
  //  tach: khoản đang gắn dòng sao kê (bạn quẹt thật) mà nay không phải bạn trả → dòng sao kê giữ nguyên, tách khỏi nhóm
  //  lech: số tiền khoản nhóm khác số tiền dòng sao kê đang gắn → dòng sao kê giữ số quẹt thật, phần của bạn tối đa bằng số đó
  const WARN = {
    tach: 'Dòng sao kê này là bạn quẹt, đổi người trả sẽ tách khoản này khỏi nhóm.',
    lech: 'Số tiền khác dòng sao kê đang gắn. Dòng sao kê giữ nguyên số đã quẹt.',
  };
  // Khoản cá nhân đang liên kết với khoản nhóm id (còn trong sổ và còn trỏ về id)
  // Dòng sao kê hợp với vai của tôi: chi ↔ tôi trả; chuyển vào ↔ tôi nhận; chuyển ra ↔ tôi trả lại
  const fits = (row, r) => row.type === 'chi' ? r === 'tra' : row.type === 'chuyen' ? (r === 'vao' && !!row.to) || (r === 'ra' && !!row.src) : false;
  const linked = (m, id, old) => old && old.tx && m.tx.has(old.tx) && (m.tx.get(old.tx).nhom || id) === id ? old.tx : '';
  function plan(m, d, id, opts) {
    const old = m.gx.get(id), grp = m.grp.get(d.g), r = role(d, grp), cur = linked(m, id, old);
    const want = opts.txId && m.tx.has(opts.txId) ? opts.txId : '', link = want || cur, row = link ? m.tx.get(link) : null;
    const imp = !!(row && row.imp), warn = imp && !fits(row, r) ? 'tach' : imp && row.amount !== d.amount ? 'lech' : '';
    // người dùng đã xóa khoản sổ liên kết (boTx, hoặc khoản đó không còn): không tự tạo lại, trừ khi chọn rõ (txId / taoLai)
    const tach = !want && !opts.taoLai && !!old && (!!old.boTx || (!!old.tx && !m.tx.has(old.tx)));
    return { old, grp, r, cur, want, link, row, imp, warn, tach };
  }
  // Xem trước, không ghi gì: '' | 'tach' | 'lech'
  function warnOf(m, gx, opts) { opts = opts || {}; const id = opts.id || gx.id; return plan(m, { ...gx, loai: gx.loai === 'tra' ? 'tra' : 'chi' }, id, opts).warn; }

  // Ghi (thêm hoặc sửa) khoản nhóm và khoản cá nhân liên kết. Trả về { id, tx, warn }.
  // opts: { id: mã khoản nhóm khi sửa, src: nguồn tiền của tôi (undefined = giữ), txId: gắn vào khoản cá nhân có sẵn (ví dụ dòng sao kê),
  //         taoLai: tạo lại khoản sổ đã bị xóa, put/rm: hàm của app.js (mặc định bản giống hệt ở trên), now }
  // Nguyên tắc: khoản có imp (đọc từ sao kê/ảnh thẻ) không bao giờ bị đổi số tiền, nguồn, ngày hay bị xóa ở đây; chỉ gắn/bỏ liên kết.
  function save(m, gx, opts) {
    opts = opts || {}; const now = opts.now || Date.now();
    const P = (k, i, v) => opts.put ? opts.put(m, k, i, v) : put(m, k, i, v, now), R = (k, i) => opts.rm ? opts.rm(m, k, i) : rm(m, k, i, now);
    const d = { ...gx }; delete d.id; delete d.upd; delete d.tx; delete d.boTx; if (d.loai !== 'tra') d.loai = d.loai || 'chi';
    check(m, d);
    const id = opts.id || gx.id || uid();
    d.ym = d.date.slice(0, 7);
    const O = (root.VN && root.VN.OTHER) || {}; d.said = d.said || ''; d.cat = d.cat || (d.loai === 'tra' ? O.chuyen : O.chi) || ''; d.desc = d.desc || d.cat; // mặc định như gxBody
    if (d.loai === 'tra') { d.chia = { [d.den]: d.amount }; d.cach = 'tien'; d.nhap = {}; } // như gxBody của app.js: số dư một công thức
    const p = plan(m, d, id, opts), { old, grp, r, cur, want } = p;
    d.at = (old && old.at) || d.at || now;
    if (want) {
      const w = m.tx.get(want);
      if (w.nhom && w.nhom !== id && m.gx.has(w.nhom)) throw { code: 'nhom', msg: 'Khoản này đã thuộc một khoản nhóm khác.' };
      if (!r) throw { code: 'nhom', msg: 'Khoản trong sổ chỉ gắn được khi bạn có trả hoặc có phần.' };
      if (w.imp && !fits(w, r)) throw { code: 'nhom', msg: 'Dòng sao kê này là bạn quẹt hoặc nhận: chọn đúng người trả.' };
    }
    // gắn sang dòng khác: khoản tự sinh cũ bị xóa (không thì sổ có hai khoản cùng một lần quẹt); dòng sao kê cũ chỉ bỏ liên kết
    if (want && cur && cur !== want) { const c = m.tx.get(cur); c.imp ? P('tx', cur, bare(c)) : R('tx', cur); }
    let link = p.link, row = p.row;
    // dòng sao kê mà nay không phải tôi trả: giữ nguyên dòng, bỏ liên kết; phần của tôi (nếu có) thành khoản mới riêng
    if (row && row.imp && !fits(row, r)) { P('tx', link, bare(row)); link = ''; row = null; }
    if (p.tach && !link) { d.boTx = 1; P('gx', id, d); return { id, tx: undefined, warn: p.warn }; }
    const first = !!want && link === want && (!row.nhom || !old);
    const t = txFor(d, grp, row, opts.src !== undefined ? opts.src : first && row.type === 'chi' ? row.src : undefined, id);
    if (t && row && !first && old) { // giữ mô tả/danh mục người dùng đã sửa ở khoản sổ
      if (row.desc !== old.desc) t.desc = row.desc;
      if (row.cat !== old.cat) t.cat = row.cat;
    }
    if (t && row && row.imp) { // dòng sao kê: số quẹt thật, nguồn, ngày không đổi
      t.amount = row.amount; t.src = row.src || ''; t.to = row.to || ''; t.date = row.date; t.ym = row.ym || String(row.date).slice(0, 7);
      if (t.phan !== undefined) t.phan = Math.min(t.phan, t.amount);
    }
    if (t) { const tid = link || uid(); P('tx', tid, t); d.tx = tid; }
    else if (link) { row.imp ? P('tx', link, bare(row)) : R('tx', link); }
    P('gx', id, d);
    return { id, tx: d.tx, warn: p.warn };
  }

  // Xóa khoản nhóm. withTx: xóa luôn khoản cá nhân (mặc định của BA: có); không thì khoản cá nhân giữ lại, bỏ liên kết.
  // Dòng sao kê (imp) không bao giờ bị xóa: chỉ bỏ liên kết.
  function drop(m, gxId, opts) {
    opts = opts || {}; const now = opts.now || Date.now(), old = m.gx.get(gxId); if (!old) return false;
    const P = (k, i, v) => opts.put ? opts.put(m, k, i, v) : put(m, k, i, v, now), R = (k, i) => opts.rm ? opts.rm(m, k, i) : rm(m, k, i, now);
    const t = old.tx && m.tx.get(old.tx);
    if (t && (t.nhom || gxId) === gxId) opts.withTx && !t.imp ? R('tx', old.tx) : P('tx', old.tx, bare(t));
    R('gx', gxId);
    return true;
  }

  // Xóa khoản cá nhân: nếu thuộc nhóm thì khoản nhóm giữ nguyên, bỏ liên kết và đánh dấu boTx để sửa khoản nhóm sau này không tạo lại.
  function dropTx(m, txId, opts) {
    opts = opts || {}; const now = opts.now || Date.now(), t = m.tx.get(txId); if (!t) return false;
    const P = (k, i, v) => opts.put ? opts.put(m, k, i, v) : put(m, k, i, v, now), R = (k, i) => opts.rm ? opts.rm(m, k, i) : rm(m, k, i, now);
    const g = t.nhom && m.gx && m.gx.get(t.nhom);
    if (g && g.tx === txId) { const o = { ...g, boTx: 1 }; delete o.tx; P('gx', t.nhom, o); }
    R('tx', txId);
    return true;
  }

  // Cho màn Giao dịch: mô tả ngắn quan hệ của khoản cá nhân với nhóm
  function info(x, grpMap, gxMap) {
    const g = x && x.nhom && gxMap && gxMap.get(x.nhom), grp = g && grpMap && grpMap.get(g.g);
    if (!g || !grp) return null;
    const name = id => ((grp.tv || []).find(t => t.id === id) || {}).ten || '';
    return { nhom: grp.ten || '', by: name(g.by), den: name(g.den), loai: g.loai, role: role(g, grp) };
  }

  const api = { txFor, save, drop, dropTx, warnOf, WARN, role, info, meOf, check };
  root.NhomSo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
