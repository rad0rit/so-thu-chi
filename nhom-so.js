// Khoản nhóm → khoản sổ cá nhân. Chỉ là hàm thuần trên kho m (Map tx, gx, grp, del) của app.js:
// gọi BÊN TRONG commit(m => …) để khoản nhóm và khoản cá nhân liên kết được ghi một lần, hoàn tác trả cả hai.
// Quy tắc (BA mục 2, 6, 7.2; chủ app chốt Q2a):
//  - Tôi trả: chi amount = số quẹt thật (dư nợ thẻ, sao kê, ưu đãi vẫn đúng), phan = phần của tôi → "Đã chi" chỉ cộng phan.
//  - Người khác trả hộ, tôi có phần: chi amount = phần của tôi, không nguồn, no: 1 (không vào "Chưa rõ nguồn").
//  - Trả lại có Tôi: chuyển tiền (không vào Thu, không vào Đã chi). Tôi trả → src là nguồn của tôi; Tôi nhận → to là nguồn của tôi.
//  - Tôi không liên quan: không có khoản cá nhân.
// Quỹ chung (BA Phụ lục B, PM đợt 2 mục 2): quỹ là tiền người giữ (grp.giu) đang cầm hộ nhóm, không phải tiền của Tôi.
//  - gop (góp quỹ, by → den = người giữ lúc góp): Tôi góp khi Tôi giữ → không có khoản; Tôi góp cho người khác giữ → chuyển ra;
//    người khác góp khi Tôi giữ → chuyển vào (mặc định Tiền mặt). Không vào "Đã chi", không vào "Thu".
//  - chi tu:'quy' (by = người giữ): Tôi giữ → chi đúng số thật, nguồn thật (mặc định Tiền mặt), phan = phần Tôi; người khác giữ → no.
//  - tra tu:'quy' (hoàn quỹ) và tra giao:1 (bàn giao quỹ): chuyển như trả lại.
//  - Quỹ âm không chặn: người giữ ứng phần thiếu, chỉ cảnh báo (WARN.quyAm).
(function (root) {
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const NOW = () => { const D = (typeof window !== "undefined") && window.DongBo; return D && typeof D.gio === "function" ? D.gio() : Date.now(); };
  const int = v => Number.isSafeInteger(v) ? v : 0, CASH = 'tien-mat';
  const vnd = n => Math.round(n).toLocaleString('vi-VN').replace('-', '−');
  const nameOf = (grp, id) => ((grp && grp.tv || []).find(t => t.id === id) || {}).ten || '';
  // Quỹ còn Q của nhóm g = Σgóp − Σchi từ quỹ − Σhoàn quỹ (bàn giao không đổi Q). skip: bỏ một khoản (khi sửa/xóa chính nó)
  const dQ = x => !x ? 0 : x.loai === 'gop' || x.loai === 'thu' && x.tu === 'quy' ? int(x.amount) : x.tu === 'quy' && !x.giao && (x.loai === 'chi' || x.loai === 'tra') ? -int(x.amount) : 0;
  // Ai bỏ tiền ra (chi) / ai cầm tiền về (thu): gx.tra = {id: đồng} khi nhiều người (đợt 3), không thì by cả khoản. Từ quỹ: luôn by (người giữ)
  const multi = x => x && x.tu !== 'quy' && x.tra && typeof x.tra === 'object' && !Array.isArray(x.tra) && Object.keys(x.tra).length > 0;
  const payOf = x => multi(x) ? Object.entries(x.tra).map(([k, v]) => [k, int(v)]) : [[x.by, int(x.amount)]];
  const payMe = (x, me) => payOf(x).reduce((n, [k, v]) => n + (k === me ? v : 0), 0);
  // Số dư như Chia.balances (chi: người trả +, người hưởng −; thu đảo dấu; tra/gop: by +, den −)
  function duOf(xs, grp) {
    const du = {}; for (const t of (grp && grp.tv) || []) du[t.id] = 0; const add = (k, v) => { if (k) du[k] = (du[k] || 0) + v; };
    for (const x of xs) { const A = int(x.amount); if (x.loai === 'tra' || x.loai === 'gop') { add(x.by, A); add(x.den, -A); continue; }
      const sg = x.loai === 'thu' ? -1 : 1; for (const [k, v] of payOf(x)) add(k, sg * v); for (const [k, v] of Object.entries(x.chia || {})) add(k, -sg * int(v)); }
    return du;
  }
  // Khoản quỹ thuộc đời người giữ trước (trước lần bàn giao gần nhất, hoặc người giữ lúc đó không còn giữ): đổi số tiền / xóa
  // sẽ làm Q đổi trong khi tiền nằm ở người giữ cũ → du người giữ hiện tại sai. Chỉ cho sửa chữ, phần chia.
  function locked(m, x) {
    if (!x || !dQ(x)) return false; const grp = m.grp.get(x.g); if (!grp) return false;
    const holder = x.loai === 'gop' ? x.den : x.by; if (holder !== grp.giu) return true;
    let last = 0; for (const y of m.gx.values()) if (y && y.g === x.g && y.giao) last = Math.max(last, +y.at || 0);
    return (+x.at || 0) < last;
  }
  const LOCK = 'Khoản quỹ này có trước lần đổi người giữ quỹ. Đổi số tiền hay xóa thì số đã bàn giao không còn khớp; hãy xác nhận trước.';
  // BA Phụ lục C #32: mặc định chặn; giao diện hỏi (warnOf → 'giao') rồi gọi lại với opts.quaGiao = 1 để vẫn ghi
  const giaoHit = (m, old, d, xoa) => !!old && locked(m, old) && (xoa || dQ(d) !== dQ(old) || d.g !== old.g);
  function quyCon(m, g, skip) { let q = 0; for (const [id, x] of m.gx) if (x && x.g === g && id !== skip) q += dQ(x); return q; }
  const meOf = grp => ((grp && Array.isArray(grp.tv) ? grp.tv : []).find(t => t && t.toi) || {}).id || '';
  // Ghi giống put()/rm() của app.js: upd luôn tăng, xóa để lại dấu del để bản sao không làm sống lại
  function put(m, k, id, d, now) { const x = k + '/' + id; m[k].set(id, { ...d, upd: Math.max(now, (m.del.get(x) || 0) + 1, (+(m[k].get(id) || {}).upd || 0) + 1) }); m.del.delete(x); }
  function rm(m, k, id, now) { if (m[k].delete(id)) m.del.set(k + '/' + id, now); }
  // ----- nhật ký thay đổi (T32): khóa gnk, ghi trong cùng commit nên hoàn tác xóa luôn dòng nhật ký; tối đa 500 dòng/nhóm -----
  const MAXNK = 500;
  const sumOf = x => !x ? null : { loai: x.loai || 'chi', desc: x.desc || '', amount: x.amount, date: x.date, by: x.by, ...(x.den ? { den: x.den } : {}), ...(x.tu ? { tu: x.tu } : {}), ...(x.giao ? { giao: 1 } : {}), ...(x.loai === 'chi' || x.loai === 'thu' || !x.loai ? { chia: x.chia || {} } : {}), ...(multi(x) ? { tra: x.tra } : {}), cat: x.cat || '' };
  function logRaw(m, P, e) {
    if (!m.gnk) return; P('gnk', uid(), e);
    const L = [...m.gnk].filter(([, v]) => v && v.g === e.g); if (L.length <= MAXNK) return;
    L.sort((p, q) => (+p[1].at || 0) - (+q[1].at || 0)); for (const [k] of L.slice(0, L.length - MAXNK)) m.gnk.delete(k); // dòng cũ nhất bỏ hẳn, không cần dấu xóa
  }
  // Dòng theo gnkBody của Dev 1: { g, x, loai: 'them'|'sua'|'xoa', at, t (chữ ≤ 300), truoc?, sau? }
  function log(m, P, g, loai, id, a, b, now) {
    const A = sumOf(a), B = sumOf(b); if (loai === 'sua' && JSON.stringify(A) === JSON.stringify(B)) return;
    const e = { g, at: now, loai, x: id, ...(A ? { truoc: A } : {}), ...(B ? { sau: B } : {}) }, grp = m.grp && m.grp.get(g);
    e.t = grp ? (nhatKy(grp, [e])[0] || {}).text.slice(0, 300) : ''; logRaw(m, P, e);
  }
  // Bỏ các trường nhóm khỏi khoản cá nhân (khoản vẫn là chi tiêu thật, chỉ hết liên kết)
  const bare = t => { const o = { ...t }; delete o.nhom; delete o.phan; delete o.no; delete o.upd; return o; };

  // Vai của tôi trong một khoản nhóm: 'tra' (tôi trả chi, kể cả một phần khi nhiều người trả), 'no' (người khác trả, tôi có phần),
  // 'thu' (tôi cầm tiền thu về), 'duoc' (người khác cầm tiền thu, tôi có phần), 'ra' / 'vao' (trả lại, góp quỹ, hoàn quỹ, bàn giao, thu vào quỹ tôi giữ), '' (không liên quan)
  function role(gx, grp) {
    const me = meOf(grp); if (!me || !gx) return '';
    if (gx.loai === 'gop') return gx.by === me ? (gx.den === me ? '' : 'ra') : gx.den === me ? 'vao' : ''; // phải đứng trước nhánh chi
    if (gx.loai === 'tra') return gx.by === gx.den ? '' : gx.by === me ? 'ra' : gx.den === me ? 'vao' : ''; // hoàn quỹ cho chính người giữ (kết thúc quỹ): tiền không đi đâu, không có khoản sổ
    if (gx.loai === 'thu') { if (gx.tu === 'quy') return gx.by === me ? 'vao' : ''; return payMe(gx, me) > 0 ? 'thu' : int((gx.chia || {})[me]) > 0 ? 'duoc' : ''; } // thu vào quỹ: không vào "Thu" (C.6)
    if (payMe(gx, me) > 0) return 'tra';
    return int((gx.chia || {})[me]) > 0 ? 'no' : '';
  }
  // Phần của tôi lớn hơn số tôi bỏ ra / cầm về (nhiều người trả): phần thiếu thành khoản riêng "nợ nhóm" (chi) hoặc "được chia" (thu), gx.tx2
  function txFor2(gx, grp, oldTx, gxId) {
    const r = role(gx, grp); if (r !== 'tra' && r !== 'thu') return null;
    const me = meOf(grp), thieu = int((gx.chia || {})[me]) - payMe(gx, me); if (thieu <= 0) return null;
    const o = oldTx || {}, O = (root.VN && root.VN.OTHER) || {};
    return { type: r === 'tra' ? 'chi' : 'thu', amount: thieu, desc: (gx.desc || o.desc || '') + (r === 'tra' ? ' (phần người khác trả)' : ' (phần người khác cầm)'), cat: gx.cat || (r === 'tra' ? O.chi : O.thu) || '',
      date: gx.date, ym: String(gx.date || '').slice(0, 7), said: '', cand: [], at: o.at || gx.at || NOW(), nhom: gxId || gx.id || o.nhom || '', src: '', to: '', no: 1 };
  }

  // Khoản cá nhân cho khoản nhóm gx (chưa có upd, chưa có id). null = tôi không liên quan.
  // oldTx: khoản cá nhân đang liên kết (giữ at, nguồn khi cùng vai, các dấu xem/nghi/imp/cho). srcId: nguồn tiền vừa chọn (undefined = giữ cũ).
  function txFor(gx, grp, oldTx, srcId, gxId) {
    const r = role(gx, grp); if (!r) return null;
    const me = meOf(grp), o = oldTx || {}, amount = int(gx.amount), id = gxId || gx.id || o.nhom || '';
    const oldR = !oldTx ? '' : o.type === 'chuyen' ? (o.to && !o.src ? 'vao' : 'ra') : o.type === 'thu' ? (o.no ? 'duoc' : 'thu') : o.no ? 'no' : 'tra';
    // tiền quỹ thường là tiền mặt: chi từ quỹ / nhận góp / giao, hoàn quỹ khi Tôi giữ mà chưa chọn nguồn thì mặc định Tiền mặt
    const cash = gx.tu === 'quy' || gx.giao || gx.loai === 'gop' && r === 'vao' ? CASH : '';
    const keep = srcId !== undefined ? String(srcId || '') || cash : oldR === r ? (r === 'vao' ? o.to : o.src) || cash : cash;
    const t = {
      desc: gx.desc || o.desc || '', cat: gx.cat || o.cat || '', date: gx.date, ym: String(gx.date || '').slice(0, 7), said: gx.said || o.said || '',
      cand: [], at: o.at || gx.at || NOW(), nhom: id,
      ...(o.xem ? { xem: 1 } : {}), ...(o.nghi ? { nghi: o.nghi } : {}), ...(o.imp ? { imp: 1 } : {}), ...(o.imp && o.tep ? { tep: o.tep } : {}),
    };
    const mine = Math.max(0, int((gx.chia || {})[me])), paid = payMe(gx, me), O = (root.VN && root.VN.OTHER) || {};
    // tôi trả: amount = số tôi thật bỏ ra (quẹt thẻ), phan = min(phần, số đó); thiếu thì txFor2
    if (r === 'tra') return { type: 'chi', amount: paid, ...t, src: keep, to: '', phan: Math.min(paid, mine), ...(o.cho && o.type === 'chi' ? { cho: 1 } : {}) };
    if (r === 'no') return { type: 'chi', amount: mine, ...t, src: '', to: '', no: 1 };
    // thu nhóm (Q2b): tôi cầm tiền về → thu amount = số tôi nhận thật (khớp sao kê), phan = phần của tôi; "Thu" chỉ cộng phan
    if (r === 'thu') return { type: 'thu', amount: paid, ...t, cat: t.cat || O.thu || '', src: keep, to: '', phan: Math.min(paid, mine) };
    if (r === 'duoc') return { type: 'thu', amount: mine, ...t, cat: t.cat || O.thu || '', src: '', to: '', no: 1 };
    // trả lại: số tiền đúng số chuyển; khoản cá nhân kiểu chuyển, một đầu là nguồn của tôi, đầu kia trống
    const nghi = t.nghi && oldR === r && o.amount === amount ? { nghi: t.nghi } : {}; delete t.nghi;
    return { type: 'chuyen', amount, ...t, ...nghi, cat: (root.VN && root.VN.OTHER && root.VN.OTHER.chuyen) || t.cat, src: r === 'ra' ? keep : '', to: r === 'vao' ? keep : '' };
  }

  // Kiểm khoản nhóm trước khi ghi. Lỗi ném { code: 'nhom', msg } để app báo. o: { id: mã khoản khi sửa, giao: gọi từ giao() }
  function check(m, gx, o) {
    o = o || {}; const old = o.id ? m.gx.get(o.id) : null;
    const bad = msg => { throw { code: 'nhom', msg }; };
    if (!gx || !m.grp.has(gx.g)) bad('Không thấy nhóm của khoản này.');
    if (!Number.isSafeInteger(gx.amount) || gx.amount <= 0) bad('Số tiền chưa đúng.');
    if (!/^\d{4}-\d\d-\d\d$/.test(gx.date || '')) bad('Chọn ngày của khoản này.');
    const ids = new Set((m.grp.get(gx.g).tv || []).map(t => t.id));
    if (!ids.has(gx.by)) bad('Chọn người trả.');
    const grp = m.grp.get(gx.g), quy = !!grp.quy, giu = grp.giu;
    if (gx.tu !== undefined && gx.tu !== 'quy') bad('Nguồn trả không đúng.');
    if ((gx.tu === 'quy' || gx.loai === 'gop') && !quy) bad('Nhóm này chưa bật quỹ chung.');
    if (gx.giao && (gx.loai !== 'tra' || gx.tu === 'quy')) bad('Khoản bàn giao không đúng.');
    if (gx.giao && !o.giao && !(old && old.giao && old.by === gx.by && old.den === gx.den && old.amount === gx.amount)) bad('Đổi người giữ quỹ bằng nút “Đổi người giữ”.');
    if (giaoHit(m, old, gx) && !o.quaGiao) bad(LOCK);
    // người trả từ quỹ phải là người giữ hiện tại; khoản cũ (trước khi bàn giao) giữ nguyên người trả thì vẫn sửa được
    const holder = () => gx.by === giu || (old && old.by === gx.by && old.tu === 'quy');
    if (gx.loai === 'gop') { if (!ids.has(gx.den)) bad('Chọn người giữ quỹ.'); if (gx.den !== giu && !(old && old.loai === 'gop' && old.den === gx.den)) bad('Góp quỹ phải góp cho người đang giữ quỹ.'); return; }
    if (gx.loai === 'tra') {
      if (!ids.has(gx.den) || gx.den === gx.by && gx.tu !== 'quy') bad('Chọn người nhận.'); // by = den chỉ khi hoàn quỹ cho chính người giữ
      if (gx.tu === 'quy') { if (!holder()) bad('Hoàn quỹ phải do người đang giữ quỹ trả.'); const q = quyCon(m, gx.g, o.id); if (gx.amount > q) bad('Quỹ chỉ còn ' + vnd(Math.max(0, q)) + 'đ.'); }
      return;
    }
    if (gx.loai !== 'chi' && gx.loai !== 'thu') bad('Loại khoản không đúng.');
    if (gx.tu === 'quy' && !holder()) bad(gx.loai === 'thu' ? 'Thu vào quỹ thì người nhận là người đang giữ quỹ.' : 'Chi từ quỹ thì người trả là người đang giữ quỹ.');
    if (gx.tra !== undefined && gx.tra !== null) { // nhiều người trả / cùng cầm tiền thu
      if (typeof gx.tra !== 'object' || Array.isArray(gx.tra)) bad('Người trả không đúng.');
      if (gx.tu === 'quy' && Object.keys(gx.tra).length) bad('Khoản từ quỹ chỉ có người giữ trả.');
      let t = 0; for (const [k, v] of Object.entries(gx.tra)) { if (!ids.has(k) || !Number.isSafeInteger(v) || v < 0) bad('Số tiền từng người trả không đúng.'); t += v; }
      if (Object.keys(gx.tra).length && t !== gx.amount) bad('Tiền từng người trả còn lệch ' + vnd(Math.abs(gx.amount - t)) + 'đ.');
    }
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
    quyAm: 'Quỹ chỉ còn {Q}đ — {giu} sẽ ứng {ung}đ.', // điền bằng warnInfo().text; không chặn lưu
    giao: 'Khoản này ghi trước lần bàn giao quỹ; số đã bàn giao có thể không còn khớp.', // phải xác nhận: save/drop với opts.quaGiao
  };
  // Khoản cá nhân đang liên kết với khoản nhóm id (còn trong sổ và còn trỏ về id)
  // Dòng sao kê hợp với vai của tôi: chi ↔ tôi trả; chuyển vào ↔ tôi nhận; chuyển ra ↔ tôi trả lại
  const fits = (row, r) => row.type === 'chi' ? r === 'tra' : row.type === 'thu' ? r === 'thu' : row.type === 'chuyen' ? (r === 'vao' && !!row.to) || (r === 'ra' && !!row.src) : false;
  const linked = (m, id, old) => old && old.tx && m.tx.has(old.tx) && (m.tx.get(old.tx).nhom || id) === id ? old.tx : '';
  function plan(m, d, id, opts) {
    const old = m.gx.get(id), grp = m.grp.get(d.g), r = role(d, grp), cur = linked(m, id, old);
    const want = opts.txId && m.tx.has(opts.txId) ? opts.txId : '', link = want || cur, row = link ? m.tx.get(link) : null;
    const exp = r === 'tra' || r === 'thu' ? payMe(d, meOf(grp)) : d.amount;
    const imp = !!(row && row.imp), warn = imp && !fits(row, r) ? 'tach' : imp && row.amount !== exp ? 'lech' : '';
    // người dùng đã xóa khoản sổ liên kết (boTx, hoặc khoản đó không còn): không tự tạo lại, trừ khi chọn rõ (txId / taoLai)
    const tach = !want && !opts.taoLai && !!old && (!!old.boTx || (!!old.tx && !m.tx.has(old.tx)));
    return { old, grp, r, cur, want, link, row, imp, warn, tach };
  }
  // Quỹ sau khi ghi khoản d (thay chỗ khoản id nếu đang sửa; xoa: sau khi xóa khoản id)
  function quyAfter(m, d, id, xoa) {
    const grp = d && m.grp.get(d.g); if (!grp || !grp.quy) return null;
    const q0 = quyCon(m, d.g, id), q1 = xoa ? q0 : q0 + dQ(d), touch = xoa ? dQ(m.gx.get(id)) !== 0 : dQ(d) !== 0;
    return { con: q0, sau: q1, quyAm: touch && q1 < 0 ? -q1 : 0, giu: nameOf(grp, grp.giu) };
  }
  const fill = (k, v) => k === 'quyAm' ? WARN.quyAm.replace('{Q}', vnd(Math.max(0, v.con))).replace('{giu}', v.giu || 'Người giữ').replace('{ung}', vnd(v.quyAm)) : WARN[k] || '';
  const norm = gx => ({ ...gx, loai: ['tra', 'gop'].includes(gx.loai) ? gx.loai : 'chi' });
  // Xem trước, không ghi gì. warnOf: '' | 'tach' | 'lech' | 'quyAm' (mã đầu tiên). warnInfo: { code, codes, quyAm, con, sau, text }.
  // opts.xoa: xem trước khi xóa khoản opts.id (xóa một lần góp làm quỹ âm).
  function warnInfo(m, gx, opts) {
    opts = opts || {}; const id = opts.id || (gx && gx.id), d = opts.xoa ? m.gx.get(id) : norm(gx); if (!d) return { code: '', codes: [], quyAm: 0, text: '' };
    const codes = [], w = opts.xoa ? '' : plan(m, d, id, opts).warn; if (w) codes.push(w);
    if (giaoHit(m, id && m.gx.get(id), d, opts.xoa)) codes.push('giao');
    const q = quyAfter(m, d, id, opts.xoa) || { con: 0, sau: 0, quyAm: 0 }; if (q.quyAm) codes.push('quyAm');
    return { code: codes[0] || '', codes, quyAm: q.quyAm, con: q.con, sau: q.sau, text: codes.map(k => fill(k, q)).join(' ') };
  }
  function warnOf(m, gx, opts) { return warnInfo(m, gx, opts).code; }

  // Ghi (thêm hoặc sửa) khoản nhóm và khoản cá nhân liên kết. Trả về { id, tx, warn }.
  // opts: { id: mã khoản nhóm khi sửa, src: nguồn tiền của tôi (undefined = giữ), txId: gắn vào khoản cá nhân có sẵn (ví dụ dòng sao kê),
  //         taoLai: tạo lại khoản sổ đã bị xóa, put/rm: hàm của app.js (mặc định bản giống hệt ở trên), now }
  // Nguyên tắc: khoản có imp (đọc từ sao kê/ảnh thẻ) không bao giờ bị đổi số tiền, nguồn, ngày hay bị xóa ở đây; chỉ gắn/bỏ liên kết.
  // Giống nhau trừ upd (không phân biệt thứ tự khóa): lưu lại không đổi gì thì không ghi, để hoàn tác lần sửa trước vẫn được
  const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.keys(v).filter(k => k !== 'upd').sort().reduce((o, k) => (o[k] = canon(v[k]), o), {}) : v;
  const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  function save(m, gx, opts) {
    opts = opts || {}; const now = opts.now || NOW();
    const P0 = (k, i, v) => opts.put ? opts.put(m, k, i, v) : put(m, k, i, v, now), P = (k, i, v) => { const c = m[k].get(i); if (c && same(c, v)) return; P0(k, i, v); }, R = (k, i) => opts.rm ? opts.rm(m, k, i) : rm(m, k, i, now);
    const d = { ...gx }; delete d.id; delete d.upd; delete d.tx; delete d.tx2; delete d.boTx; d.loai = d.loai || 'chi';
    if (!d.tu) delete d.tu; if (d.giao) d.giao = 1; else delete d.giao;
    if (multi(d) && (d.loai === 'chi' || d.loai === 'thu')) { // như gxBody: bỏ ô 0; một người thì về by; by phải là một người trong tra
      const e = Object.entries(d.tra).filter(([, v]) => v !== 0); d.tra = Object.fromEntries(e);
      if (e.length === 1 && e[0][1] === d.amount) { d.by = e[0][0]; delete d.tra; } else if (e.length && !(d.by in d.tra)) d.by = e.slice().sort((p, q) => q[1] - p[1])[0][0];
    }
    if (!multi(d) || d.loai === 'tra' || d.loai === 'gop' || d.tu === 'quy' && !Object.keys(d.tra).length) delete d.tra;
    const id = opts.id || gx.id || uid();
    check(m, d, { id, giao: opts._giao, quaGiao: opts.quaGiao });
    const gw = giaoHit(m, m.gx.get(id), d);
    d.ym = d.date.slice(0, 7);
    const O = (root.VN && root.VN.OTHER) || {}; d.said = d.said || ''; d.cat = d.cat || (d.loai === 'chi' ? O.chi : d.loai === 'thu' ? O.thu : O.chuyen) || ''; d.desc = d.desc || (d.loai === 'gop' ? 'Góp quỹ' : d.cat); // mặc định như gxBody
    if (d.loai === 'tra' || d.loai === 'gop') { d.chia = { [d.den]: d.amount }; d.cach = 'tien'; d.nhap = {}; } // như gxBody của app.js: số dư một công thức
    const q = quyAfter(m, d, id);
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
    const out = tx => ({ id, tx, warn: p.warn || (gw ? 'giao' : '') || (q && q.quyAm ? 'quyAm' : ''), quyAm: q ? q.quyAm : 0 });
    if (p.tach && !link) { d.boTx = 1; P('gx', id, d); return out(undefined); }
    const first = !!want && link === want && (!row.nhom || !old);
    const t = txFor(d, grp, row, opts.src !== undefined ? opts.src : first && (row.type === 'chi' || row.type === 'thu') ? row.src : undefined, id);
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
    side(m, d, id, old, P, R);
    P('gx', id, d); log(m, P, d.g, old ? 'sua' : 'them', id, old, d, now);
    return out(d.tx);
  }
  // Khoản phụ gx.tx2 (phần của tôi mà người khác trả/cầm khi nhiều người trả). Luôn là khoản tự sinh, không bao giờ là dòng sao kê
  function side(m, d, id, old, P, R) {
    const o2 = old && old.tx2 && m.tx.has(old.tx2) && m.tx.get(old.tx2).nhom === id ? old.tx2 : '', t2 = txFor2(d, m.grp.get(d.g), o2 ? m.tx.get(o2) : null, id);
    if (t2) { const k = o2 || uid(); P('tx', k, t2); d.tx2 = k; } else { if (o2) R('tx', o2); delete d.tx2; }
  }

  // Xóa khoản nhóm. withTx: xóa luôn khoản cá nhân (mặc định của BA: có); không thì khoản cá nhân giữ lại, bỏ liên kết.
  // Dòng sao kê (imp) không bao giờ bị xóa: chỉ bỏ liên kết.
  function drop(m, gxId, opts) {
    opts = opts || {}; const now = opts.now || NOW(), old = m.gx.get(gxId); if (!old) return false;
    const P = (k, i, v) => opts.put ? opts.put(m, k, i, v) : put(m, k, i, v, now), R = (k, i) => opts.rm ? opts.rm(m, k, i) : rm(m, k, i, now);
    // bàn giao đã đổi người giữ: xóa riêng khoản đó làm quỹ nằm sai người. Muốn đổi lại thì bàn giao ngược
    if (old.giao && !opts.force) throw { code: 'nhom', msg: 'Khoản bàn giao không xóa riêng được. Muốn đổi lại, hãy đổi người giữ quỹ lần nữa.' };
    if (locked(m, old) && !opts.force && !opts.quaGiao) throw { code: 'nhom', msg: LOCK };
    for (const k of [old.tx, old.tx2]) { const t = k && m.tx.get(k); if (t && (t.nhom || gxId) === gxId) opts.withTx && !t.imp ? R('tx', k) : P('tx', k, bare(t)); }
    R('gx', gxId); log(m, P, old.g, 'xoa', gxId, old, null, now);
    return true;
  }

  // Xóa khoản cá nhân: nếu thuộc nhóm thì khoản nhóm giữ nguyên, bỏ liên kết và đánh dấu boTx để sửa khoản nhóm sau này không tạo lại.
  function dropTx(m, txId, opts) {
    opts = opts || {}; const now = opts.now || NOW(), t = m.tx.get(txId); if (!t) return false;
    const P = (k, i, v) => opts.put ? opts.put(m, k, i, v) : put(m, k, i, v, now), R = (k, i) => opts.rm ? opts.rm(m, k, i) : rm(m, k, i, now);
    const g = t.nhom && m.gx && m.gx.get(t.nhom);
    if (g && g.tx === txId) { const o = { ...g, boTx: 1 }; delete o.tx; P('gx', t.nhom, o); }
    if (g && g.tx2 === txId) { const o = { ...g }; delete o.tx2; P('gx', t.nhom, o); }
    R('tx', txId);
    return true;
  }

  // ----- quỹ chung -----
  // Góp quỹ nhiều người trong MỘT commit (hoàn tác một lần). list: [{ by, amount }], amount 0/trống bị bỏ qua. den = người đang giữ.
  // o: { date, src (nguồn của Tôi: nhận vào khi Tôi giữ, chuyển ra khi Tôi góp cho người khác), said, desc, put, rm, now } → [gxId]
  function gop(m, grpId, list, o) {
    o = o || {}; const grp = m.grp.get(grpId); if (!grp) throw { code: 'nhom', msg: 'Không thấy nhóm.' };
    if (!grp.quy) throw { code: 'nhom', msg: 'Nhóm này chưa bật quỹ chung.' };
    const rows = (Array.isArray(list) ? list : []).filter(x => x && x.amount);
    if (!rows.length) throw { code: 'nhom', msg: 'Nhập số tiền góp của ít nhất một người.' };
    const live = new Set((grp.tv || []).map(t => t.id)); if (rows.some(x => !live.has(x.by))) throw { code: 'nhom', msg: 'Người góp không có trong nhóm.' };
    if (new Set(rows.map(x => x.by)).size !== rows.length) throw { code: 'nhom', msg: 'Mỗi người chỉ một ô góp.' };
    const base = { put: o.put, rm: o.rm, now: o.now, ...(o.src !== undefined ? { src: o.src } : {}) };
    return rows.map(x => save(m, { g: grpId, loai: 'gop', by: x.by, den: grp.giu, amount: x.amount, date: o.date, said: o.said || '', desc: o.desc || '' }, base).id);
  }

  // Đổi người giữ quỹ. Q < 0: chặn. Q = 0: chỉ đổi grp.giu. Q > 0: khoản bàn giao (tra giao:1, amount Q) + đổi grp.giu, cùng commit.
  // o: { date, src (nguồn của Tôi nếu Tôi giao/nhận; mặc định Tiền mặt), put, rm, now } → gxId | ''
  function giao(m, grpId, toId, o) {
    o = o || {}; const now = o.now || NOW(), P = (k, i, v) => o.put ? o.put(m, k, i, v) : put(m, k, i, v, now);
    const grp = m.grp.get(grpId); if (!grp) throw { code: 'nhom', msg: 'Không thấy nhóm.' };
    if (!grp.quy) throw { code: 'nhom', msg: 'Nhóm này chưa bật quỹ chung.' };
    const to = (grp.tv || []).find(t => t.id === toId);
    if (!to || to.roi) throw { code: 'nhom', msg: 'Chọn người giữ quỹ mới trong nhóm.' };
    if (toId === grp.giu) throw { code: 'nhom', msg: nameOf(grp, toId) + ' đang giữ quỹ rồi.' };
    const q = quyCon(m, grpId), old = nameOf(grp, grp.giu) || 'Người giữ';
    if (q < 0) throw { code: 'nhom', msg: `Quỹ đang âm ${vnd(-q)}đ (${old} đang ứng). Hãy góp thêm cho quỹ về ≥ 0 rồi đổi người giữ.` };
    let id = '';
    if (q > 0) id = save(m, { g: grpId, loai: 'tra', giao: 1, by: grp.giu, den: toId, amount: q, date: o.date, desc: 'Bàn giao quỹ cho ' + to.ten, cat: '' }, { put: o.put, rm: o.rm, now: o.now, _giao: 1, ...(o.src !== undefined ? { src: o.src } : {}) }).id;
    P('grp', grpId, { ...m.grp.get(grpId), giu: toId });
    logRaw(m, P, { g: grpId, at: now, loai: 'sua', x: id || '', truoc: { giu: grp.giu }, sau: { giu: toId }, t: `Đổi người giữ quỹ: ${nameOf(grp, grp.giu)} → ${nameOf(grp, toId)}` });
    return id;
  }

  // Tách một khoản chi từ quỹ thành hai: quỹ trả tuQuy, người nguoi trả phần còn lại từ túi. Phần chia của mỗi người tách theo tỷ lệ
  // (dư lớn nhất, hai phần cộng lại đúng bằng phần cũ). gx có id (hoặc o.id) thì khoản cũ thành phần quỹ, giữ liên kết sổ.
  // o: { tuQuy, nguoi, src (nguồn của Tôi cho phần túi nếu nguoi là Tôi), put, rm, now } → [gxIdQuy, gxIdTui]
  function tach(m, gx, o) {
    o = o || {}; const grp = gx && m.grp.get(gx.g), A = int(gx && gx.amount), a = o.tuQuy;
    if (!grp || !grp.quy) throw { code: 'nhom', msg: 'Nhóm này chưa bật quỹ chung.' };
    if ((gx.loai || 'chi') !== 'chi') throw { code: 'nhom', msg: 'Chỉ tách được khoản chi.' };
    if (!Number.isSafeInteger(a) || a <= 0 || a >= A) throw { code: 'nhom', msg: 'Phần quỹ trả phải lớn hơn 0 và nhỏ hơn ' + vnd(A) + 'đ.' };
    if (!(grp.tv || []).some(t => t.id === o.nguoi)) throw { code: 'nhom', msg: 'Chọn người trả phần còn lại.' };
    const E = Object.entries(gx.chia || {}), S = E.reduce((n, [, v]) => n + int(v), 0); if (S !== A) throw { code: 'nhom', msg: 'Phần chia không đúng.' };
    // phần quỹ của từng người = floor(v·a/A), dư phát cho người có phần lẻ lớn nhất (hòa: người giữ, rồi thứ tự)
    const B = BigInt, rows = E.map(([k, v], i) => { const n = B(v) * B(a); return { k, i, f: Number(n / B(A)), r: n % B(A) }; });
    let left = a - rows.reduce((n, x) => n + x.f, 0);
    for (const x of [...rows].sort((p, q) => (q.r > p.r ? 1 : q.r < p.r ? -1 : 0) || (q.k === grp.giu) - (p.k === grp.giu) || p.i - q.i)) { if (left <= 0) break; if (x.r > 0n) { x.f++; left--; } }
    const c1 = Object.fromEntries(rows.map(x => [x.k, x.f])), c2 = Object.fromEntries(E.map(([k, v]) => [k, int(v) - c1[k]]));
    const base = { put: o.put, rm: o.rm, now: o.now }, { id: id0, tx: _t, upd: _u, boTx: _b, ...rest } = gx;
    const id1 = save(m, { ...rest, amount: a, tu: 'quy', by: grp.giu, cach: 'tien', nhap: {}, chia: c1 }, { ...base, id: o.id || id0 || undefined }).id;
    const id2 = save(m, { ...rest, amount: A - a, tu: undefined, by: o.nguoi, cach: 'tien', nhap: {}, chia: c2 }, { ...base, ...(o.src !== undefined ? { src: o.src } : {}) }).id;
    return [id1, id2];
  }

  // Chia đều tới đồng: đồng lẻ ưu tiên người first rồi theo thứ tự (như Chia.split 'deu')
  function deu(A, ids, first) {
    if (root.Chia && root.Chia.split) return root.Chia.split(A, ids, 'deu', {}, first).chia;
    const n = ids.length, b = Math.floor(A / n); let r = A - b * n; const o = Object.fromEntries(ids.map(i => [i, b]));
    for (const i of [first, ...ids.filter(i => i !== first)]) if (r > 0 && i in o) { o[i]++; r--; } return o;
  }
  // Kiểm quỹ (C.6: chênh lệch chia đều thành viên chưa rời, có ghi chú). dem: số đếm được thật. Thiếu → chi từ quỹ; dư → thu vào quỹ.
  // o: { date, ghiChu, src, put, rm, now } → gxId | '' (khớp thì không ghi gì)
  function kiemQuy(m, grpId, dem, o) {
    o = o || {}; const grp = m.grp.get(grpId); if (!grp || !grp.quy) throw { code: 'nhom', msg: 'Nhóm này chưa bật quỹ chung.' };
    if (!Number.isSafeInteger(dem) || dem < 0) throw { code: 'nhom', msg: 'Nhập số tiền đếm được.' };
    const Q = quyCon(m, grpId), lech = dem - Q; if (!lech) return '';
    const ids = (grp.tv || []).filter(t => !t.roi).map(t => t.id), A = Math.abs(lech);
    return save(m, { g: grpId, loai: lech < 0 ? 'chi' : 'thu', tu: 'quy', kiem: 1, by: grp.giu, amount: A, date: o.date, desc: 'Chênh lệch kiểm quỹ', cat: '',
      said: `Kiểm quỹ: sổ ${vnd(Q)}đ, đếm được ${vnd(dem)}đ${o.ghiChu ? '. ' + o.ghiChu : ''}`, cach: 'deu', nhap: {}, chia: deu(A, ids, grp.giu) }, { put: o.put, rm: o.rm, now: o.now, ...(o.src !== undefined ? { src: o.src } : {}) }).id;
  }
  // Số dư một nhóm (như Chia.balances)
  const duNhom = (m, grpId) => { const g = m.grp.get(grpId), xs = [...m.gx.values()].filter(x => x && x.g === grpId); return root.Chia && root.Chia.balances ? root.Chia.balances({ ...g, id: grpId }, xs) : duOf(xs, g); };
  // Tất toán riêng một người (C.2 #12, #36) để người đó rời nhóm được. Có quỹ: được nhận → hoàn quỹ tối đa Q, thiếu thì người giữ trả túi;
  // còn phải trả → góp thêm cho người giữ. Không quỹ: chỉ người đó trả/nhận với những người còn lệch (nhiều nhất trước). → [gxId]
  // o: { date, src, put, rm, now }
  function tatToan(m, grpId, id, o) {
    o = o || {}; const grp = m.grp.get(grpId); if (!grp) throw { code: 'nhom', msg: 'Không thấy nhóm.' };
    if (!(grp.tv || []).some(t => t.id === id)) throw { code: 'nhom', msg: 'Người này không có trong nhóm.' };
    if (grp.quy && id === grp.giu) throw { code: 'nhom', msg: 'Người đang giữ quỹ: đổi người giữ trước rồi mới tất toán.' };
    const du = duNhom(m, grpId), d = du[id] || 0, base = { put: o.put, rm: o.rm, now: o.now, ...(o.src !== undefined ? { src: o.src } : {}) }, out = [];
    const tra = (by, den, amount, extra) => out.push(save(m, { g: grpId, loai: 'tra', by, den, amount, date: o.date, desc: `Tất toán ${nameOf(grp, id)}`, ...extra }, base).id);
    if (!d) return out;
    if (grp.quy) {
      if (d > 0) { const a = Math.min(d, Math.max(0, quyCon(m, grpId))); if (a) tra(grp.giu, id, a, { tu: 'quy' }); if (d - a) tra(grp.giu, id, d - a); }
      else out.push(save(m, { g: grpId, loai: 'gop', by: id, den: grp.giu, amount: -d, date: o.date, desc: `Tất toán ${nameOf(grp, id)}` }, base).id);
      return out;
    }
    const order = (grp.tv || []).map(t => t.id), oth = order.filter(k => k !== id && (d > 0 ? du[k] < 0 : du[k] > 0)).sort((p, q) => Math.abs(du[q]) - Math.abs(du[p]) || order.indexOf(p) - order.indexOf(q));
    let left = Math.abs(d);
    for (const k of oth) { if (!left) break; const x = Math.min(left, Math.abs(du[k])); d > 0 ? tra(k, id, x) : tra(id, k, x); left -= x; }
    return out;
  }

  // Kết thúc quỹ: mọi người đã hết nợ (du = 0) mà quỹ còn Q > 0 → Q đó là phần của chính người giữ (người khác đã trả thẳng cho họ).
  // Ghi "hoàn quỹ cho người giữ" (tra tu:'quy', by = den = người giữ) để Q về 0, không tạo khoản sổ (tiền không đi đâu). → gxId | ''
  function ketThuc(m, grpId, o) {
    o = o || {}; const grp = m.grp.get(grpId); if (!grp || !grp.quy) return '';
    const du = duNhom(m, grpId), Q = quyCon(m, grpId); if (Q <= 0 || Object.values(du).some(v => v)) return '';
    return save(m, { g: grpId, loai: 'tra', tu: 'quy', by: grp.giu, den: grp.giu, amount: Q, date: o.date, desc: `Kết thúc quỹ: ${nameOf(grp, grp.giu)} giữ phần còn lại` }, { put: o.put, rm: o.rm, now: o.now }).id;
  }

  // Kiểm khi sửa nhóm (Dev 1 gọi trước khi ghi grp mới). Lỗi ném { code: 'nhom', msg }.
  function checkGrp(m, grpId, g) {
    const bad = msg => { throw { code: 'nhom', msg }; }, old = m.grp.get(grpId), own = [...m.gx.values()].filter(x => x && x.g === grpId);
    const giu = (g.tv || []).find(t => t.id === g.giu);
    if (g.quy) { if (!giu) bad('Chọn người giữ quỹ.'); if (giu.roi) bad('Đổi người giữ quỹ trước khi rời nhóm.'); }
    if (old && old.quy && !g.quy && own.some(x => x.loai === 'gop' || x.tu === 'quy' || x.giao)) bad('Nhóm đang có khoản quỹ, không tắt quỹ được.');
    if (old && old.quy && g.quy && old.giu !== g.giu && quyCon(m, grpId) !== 0) bad('Đổi người giữ quỹ bằng nút “Đổi người giữ”.');
  }

  // Tổng quan sổ cá nhân: số dư của Tôi trên các nhóm chưa lưu trữ. m: { grp: Map, gx: Map }.
  // cho = Σ V > 0 (đang cho ứng), no = Σ −V khi V < 0 (đang nợ). V = "Còn lại": nhóm Tôi giữ quỹ thì V = du + Q (không tính tiền quỹ đang cầm),
  // giu = Σ Q > 0 của nhóm có quỹ mà Tôi đang giữ (tiền giữ hộ, không phải tiền của Tôi).
  function tongToi(m) {
    let cho = 0, no = 0, giu = 0; const nhom = [];
    if (!m || !m.grp || !m.gx) return { cho, no, giu, nhom };
    for (const [gid, g] of m.grp) {
      if (!g || g.luu) continue; const me = meOf(g); if (!me) continue;
      const xs = [...m.gx.values()].filter(x => x && x.g === gid); let du = duOf(xs, g)[me] || 0, q = 0; for (const x of xs) q += dQ(x);
      const held = g.quy && g.giu === me && q > 0 ? q : 0;
      if (g.quy && g.giu === me) du += q; // nhóm Tôi giữ quỹ: tính theo "Còn lại" V = du + Q, tiền quỹ đang cầm hiện riêng ở giu
      if (du > 0) cho += du; else no -= du; giu += held;
      nhom.push({ id: gid, ten: g.ten || '', du, quy: g.quy ? q : 0, giu: held });
    }
    return { cho, no, giu, nhom };
  }

  // Nhật ký → dòng chữ. grp: nhóm, list: [[id, dòng]] hoặc Map gnk (lọc theo g). Mới nhất trước.
  function nhatKy(grp, list, g) {
    const nm = id => nameOf(grp, id) || '?', L = (list instanceof Map ? [...list] : list || []).map(e => Array.isArray(e) ? e[1] : e).filter(e => e && (!g || e.g === g));
    const what = x => x.loai === 'gop' ? `góp quỹ của ${nm(x.by)}` : x.loai === 'tra' ? (x.giao ? `bàn giao quỹ ${nm(x.by)} → ${nm(x.den)}` : x.tu === 'quy' ? `hoàn quỹ cho ${nm(x.den)}` : `${nm(x.by)} trả ${nm(x.den)}`) : `“${x.desc}”`;
    const who = x => x.tu === 'quy' ? (x.loai === 'thu' ? 'vào quỹ' : 'từ quỹ') : x.tra ? Object.keys(x.tra).map(nm).join(' + ') + (x.loai === 'thu' ? ' nhận' : ' trả') : nm(x.by) + (x.loai === 'thu' ? ' nhận' : ' trả');
    const chia = c => Object.entries(c || {}).filter(([, v]) => v > 0).map(([k, v]) => `${nm(k)} ${vnd(v)}`).join(', ');
    const dd = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${+m[3]}/${+m[2]}` : d; };
    return L.map((e, i) => [e, i]).sort((p, q) => (+q[0].at || 0) - (+p[0].at || 0) || q[1] - p[1]).map(([e]) => {
      const a = e.truoc, b = e.sau; let t;
      if (a && b && 'giu' in a) t = `Đổi người giữ quỹ: ${nm(a.giu)} → ${nm(b.giu)}`;
      else if (!a && !b) t = e.t || '';
      else if (e.loai === 'them') t = `Thêm ${what(b)} ${vnd(b.amount)}đ${b.loai === 'chi' || b.loai === 'thu' ? ` · ${who(b)}` : ''}`;
      else if (e.loai === 'xoa') t = `Xóa ${what(a)} ${vnd(a.amount)}đ`;
      else { const c = [];
        if (a.loai !== b.loai) c.push(`loại ${a.loai} → ${b.loai}`);
        if (a.amount !== b.amount) c.push(`số tiền ${vnd(a.amount)} → ${vnd(b.amount)}`);
        if (a.desc !== b.desc) c.push(`mô tả “${a.desc}” → “${b.desc}”`);
        if (a.date !== b.date) c.push(`ngày ${dd(a.date)} → ${dd(b.date)}`);
        if ((a.loai === 'chi' || a.loai === 'thu') && who(a) !== who(b)) c.push(`${who(a)} → ${who(b)}`);
        if (a.den !== b.den && b.den) c.push(`người nhận ${nm(a.den)} → ${nm(b.den)}`);
        if (JSON.stringify(a.chia) !== JSON.stringify(b.chia) && b.chia) c.push(`chia: ${chia(a.chia)} → ${chia(b.chia)}`);
        if (a.cat !== b.cat) c.push(`danh mục ${a.cat} → ${b.cat}`);
        t = `Sửa ${what(b)}: ${c.join('; ') || 'không đổi số'}`; }
      return { at: +e.at || 0, loai: e.loai, x: e.x || '', text: t };
    });
  }
  // render(el, grpId, data?): data = { grp: Map, gnk: Map } (mặc định window.SO.read()). Chỉ đọc
  function render(el, grpId, data) {
    const D = data || (root.SO && root.SO.read ? root.SO.read() : null), grp = D && D.grp && D.grp.get(grpId); if (!el) return;
    const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
    const L = grp && D.gnk ? nhatKy(grp, D.gnk, grpId) : [];
    const when = t => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    el.innerHTML = L.length ? `<div class="group">${L.map(x => `<div class="cell"><span>${E(x.text)}<small>${E(when(x.at))}</small></span></div>`).join('')}</div>` : '<p class="empty">Chưa có thay đổi nào được ghi.</p>';
  }

  // Cho màn Giao dịch: mô tả ngắn quan hệ của khoản cá nhân với nhóm
  function info(x, grpMap, gxMap) {
    const g = x && x.nhom && gxMap && gxMap.get(x.nhom), grp = g && grpMap && grpMap.get(g.g);
    if (!g || !grp) return null;
    const name = id => ((grp.tv || []).find(t => t.id === id) || {}).ten || '';
    return { nhom: grp.ten || '', by: name(g.by), den: name(g.den), loai: g.loai, tu: g.tu || '', giao: !!g.giao, role: role(g, grp) };
  }

  const api = { txFor, save, drop, dropTx, warnOf, warnInfo, WARN, role, info, meOf, check, quyCon, gop, giao, tach, checkGrp, tongToi, kiemQuy, tatToan, ketThuc, nhatKy, render, duOf, payOf, txFor2 };
  root.NhomSo = api;
  // Cho tab "Thêm" của nhom.js: NhatKy.render(el, grp, gx); NhomSo.soQuy(el, grp, gx) chuyển sang SoQuy.render của tom-tat.js
  root.NhatKy = { render: (el, grp) => render(el, grp && grp.id) };
  api.soQuy = (el, grp, gx) => root.SoQuy && root.SoQuy.render(el, grp, gx);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
