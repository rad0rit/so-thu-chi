// Tóm tắt nhóm bằng chữ để gửi Zalo/Messenger: cả nhóm (TomTat.nhom) và từng người (TomTat.nguoi).
// Hàm thuần: chỉ đọc nhóm và khoản nhóm. KHÔNG có tên thẻ, nguồn tiền, câu nói gốc hay khoản sổ cá nhân.
// Số: số dư theo Chia.balances, quỹ theo Chia.quy (BA Phụ lục B.3); "ai trả ai" theo Chia.settle.
(function (root) {
  const C = () => root.Chia || (typeof require === 'function' ? require('./chia.js') : null);
  const int = v => Number.isSafeInteger(v) ? v : 0;
  const vnd = n => Math.round(n).toLocaleString('vi-VN').replace('-', '−');
  const list = gx => (gx instanceof Map ? [...gx] : Array.isArray(gx) ? gx : []).map(e => Array.isArray(e) ? e[1] : e).filter(x => x && typeof x === 'object' && !x.del);

  // G, T, H, R, V, Q và du của từng người (B.3). Dùng Chia.quy/balances nếu có, không thì tự tính đúng công thức đó.
  function so(grp, gx, gid) {
    const ids = (grp.tv || []).map(t => t.id), z = () => Object.fromEntries(ids.map(i => [i, 0]));
    const xs = list(gx).filter(x => !gid || !x.g || x.g === gid);
    const G = z(), T = z(), H = z(), R = z(), du = z(); let Q = 0, chi = 0, quyChi = 0, n = 0;
    for (const x of xs) {
      const A = int(x.amount), loai = x.loai || 'chi';
      if (!(x.by in du)) du[x.by] = 0;
      du[x.by] += A;
      if (loai === 'chi') { n++; chi += A; if (x.tu === 'quy') { Q -= A; quyChi += A; } else T[x.by] = (T[x.by] || 0) + A; for (const [k, v] of Object.entries(x.chia || {})) { H[k] = (H[k] || 0) + int(v); du[k] = (du[k] || 0) - int(v); } }
      else { du[x.den] = (du[x.den] || 0) - A;
        if (loai === 'gop') { G[x.by] = (G[x.by] || 0) + A; Q += A; }
        else if (!x.giao) { if (x.tu === 'quy') { Q -= A; R[x.den] = (R[x.den] || 0) - A; } else { R[x.by] = (R[x.by] || 0) + A; R[x.den] = (R[x.den] || 0) - A; } } }
    }
    const V = Object.fromEntries(ids.map(i => [i, (G[i] || 0) + (T[i] || 0) - (H[i] || 0) + (R[i] || 0)]));
    const c = C(), g = { ...grp, ...(gid ? { id: gid } : {}) };
    if (c && c.quy && grp.quy) { const q = c.quy(g, xs); Q = q.con; Object.assign(V, q.vi || {}); }
    if (c && c.balances && (!grp.quy || c.quy)) Object.assign(du, c.balances(g, xs));
    return { ids, G, T, H, R, V, Q, du, chi, quyChi, gop: Object.values(G).reduce((a, b) => a + b, 0), n, quy: !!grp.quy };
  }
  const name = (grp, id) => ((grp.tv || []).find(t => t.id === id) || {}).ten || '?';
  const settle = (grp, s, o) => { const c = C(); return c && c.settle ? c.settle(s.du, s.ids, o || {}) : []; };
  const ngay = o => { const d = o && o.ngay ? new Date(o.ngay) : new Date(); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); };
  const rr = (s, id) => (s.R[id] || 0) > 0 ? `, đã chuyển ${vnd(s.R[id])}` : (s.R[id] || 0) < 0 ? `, đã nhận ${vnd(-s.R[id])}` : '';
  const vi = v => v > 0 ? 'được nhận ' + vnd(v) : v < 0 ? 'còn phải trả ' + vnd(-v) : 'đã xong';

  // Tóm tắt cả nhóm. o: { ngay, hub (id: mọi người trả cho người này), gid (mã nhóm, khi gx lẫn nhiều nhóm) }
  function nhom(grp, gx, o) {
    o = o || {}; const s = so(grp, gx, o.gid), L = [];
    L.push(`${grp.ten || 'Nhóm'} — ${ngay(o)}`);
    L.push(`Tổng chi ${vnd(s.chi)}đ · ${s.n} khoản`);
    if (s.quy) L.push(s.Q < 0 ? `Quỹ âm ${vnd(-s.Q)}đ — ${name(grp, grp.giu)} đang ứng (đã góp ${vnd(s.gop)}, chi từ quỹ ${vnd(s.quyChi)})` : `Quỹ còn ${vnd(s.Q)}đ, ${name(grp, grp.giu)} giữ (đã góp ${vnd(s.gop)}, chi từ quỹ ${vnd(s.quyChi)})`);
    L.push('', 'Từng người:');
    for (const id of s.ids) {
      const t = (grp.tv || []).find(x => x.id === id); if (t.roi && !s.V[id] && !s.du[id] && !s.H[id]) continue;
      if (s.quy) L.push(`• ${t.ten}: góp ${vnd(s.G[id] || 0)}${s.T[id] ? `, trả túi ${vnd(s.T[id])}` : ''}, hưởng ${vnd(s.H[id] || 0)}${rr(s, id)} → ${vi(s.V[id])}`);
      else L.push(`• ${t.ten}: đã trả ${vnd((s.T[id] || 0))}, phần ${vnd(s.H[id] || 0)}${rr(s, id)} → ${vi(s.du[id])}`);
    }
    const st = settle(grp, s, o.hub ? { hub: o.hub } : {});
    L.push('', s.quy ? 'Kết thúc quỹ, ai trả ai:' : 'Ai trả ai:');
    if (!st.length) L.push('Mọi người đã xong, không ai nợ ai.');
    for (const x of st) L.push(`• ${name(grp, x.from)} → ${name(grp, x.to)} ${vnd(x.amount)}đ`);
    if (s.quy && s.Q > 0 && st.length) L.push(`(${name(grp, grp.giu)} đang giữ ${vnd(s.Q)}đ tiền quỹ nên trả từ đó trước.)`);
    return L.join('\n');
  }

  // "Tài khoản nhận tiền" của máy này (nhom.js của Dev 1: NHOM.tk() → { nh: ngân hàng, so: số TK, ten }) → { bank, acc, ten }
  const tkMay = () => { try { const o = root.NHOM && root.NHOM.tk && root.NHOM.tk(); return o && o.so ? { bank: o.nh, acc: o.so, ten: o.ten } : null; } catch (e) { return null; } };
  // VietQR cho các gợi ý trả về người giữ sổ (thành viên toi), dùng "Tài khoản nhận tiền" tk = { bank | bin, acc, ten } (chỉ trên máy).
  // → [{ from, to, amount, note, payload }]. Ảnh QR do QR.svg(payload) vẽ trên máy. Không có tk hoặc thiếu qr.js → [].
  function qr(grp, gx, tk, o) {
    o = o || {}; const Q = root.QR || (typeof require === 'function' ? (() => { try { return require('./qr.js'); } catch (e) { return null; } })() : null);
    tk = tk || tkMay(); if (!Q || !tk || !tk.acc) return [];
    const s = so(grp, gx, o.gid), me = ((grp.tv || []).find(t => t.toi) || {}).id, out = [];
    for (const x of settle(grp, s, o.hub ? { hub: o.hub } : {})) if (x.to === me) { const note = `${grp.ten || 'Nhom'} - ${name(grp, x.from)}`; try { out.push({ ...x, note: Q.ascii(note), payload: Q.vietqr({ bank: tk.bank, bin: tk.bin, acc: tk.acc, amount: x.amount, note }) }); } catch (e) { } }
    return out;
  }
  // Tóm tắt cho một người. o: { ngay, hub, gid, tk: tài khoản nhận tiền của người giữ sổ (in dòng chuyển khoản khi người này phải trả người giữ sổ) }
  function nguoi(grp, gx, id, o) {
    o = o || {}; const s = so(grp, gx, o.gid), n = name(grp, id), L = [`${grp.ten || 'Nhóm'} — ${n} — ${ngay(o)}`];
    if (s.quy) L.push(`${n} đã góp ${vnd(s.G[id] || 0)}${s.T[id] ? `, trả túi ${vnd(s.T[id])}` : ''}, hưởng ${vnd(s.H[id] || 0)}${rr(s, id)}, ${vi(s.V[id])}.`);
    else L.push(`${n} đã trả ${vnd(s.T[id] || 0)}, phần ${vnd(s.H[id] || 0)}${rr(s, id)}, ${vi(s.du[id])}.`);
    if (s.quy && grp.giu === id) L.push(s.Q < 0 ? `${n} đang giữ quỹ, quỹ âm ${vnd(-s.Q)}đ (${n} đang ứng).` : `${n} đang giữ ${vnd(s.Q)}đ tiền quỹ của nhóm.`);
    const st = settle(grp, s, o.hub ? { hub: o.hub } : {}).filter(x => x.from === id || x.to === id);
    for (const x of st) L.push(x.from === id ? `→ ${n} chuyển ${name(grp, x.to)} ${vnd(x.amount)}đ` : `← ${name(grp, x.from)} chuyển ${n} ${vnd(x.amount)}đ`);
    if (!st.length) L.push('Không cần chuyển gì.');
    const tk = o.tk === undefined ? tkMay() : o.tk;
    if (tk && tk.acc) for (const x of qr(grp, gx, tk, o).filter(x => x.from === id)) L.push(`Chuyển khoản ${vnd(x.amount)}đ: ${tk.bank || tk.bin || ''} ${tk.acc}${tk.ten ? ' (' + tk.ten + ')' : ''}, nội dung “${x.note}”`);
    return L.join('\n');
  }

  // ----- sổ quỹ (C.4 #34, #38): dòng thời gian góp / thu vào quỹ / chi từ quỹ / hoàn quỹ / bàn giao, "Quỹ còn sau khoản"; lọc theo tháng -----
  // soQuy(grp, gx, { ym: 'YYYY-MM' | '', gid }) → { thang: [ym…], dau, vao, ra, cuoi, rows: [{ date, desc, loai, ai, vao, ra, con }] }
  function soQuy(grp, gx, o) {
    o = o || {}; const xs = list(gx).filter(x => !o.gid || !x.g || x.g === o.gid);
    const dq = x => x.loai === 'gop' || x.loai === 'thu' && x.tu === 'quy' ? int(x.amount) : x.tu === 'quy' && !x.giao && (x.loai === 'chi' || x.loai === 'tra') ? -int(x.amount) : 0;
    const L = xs.filter(x => dq(x) || x.giao).sort((p, q) => String(p.date).localeCompare(String(q.date)) || (+p.at || 0) - (+q.at || 0));
    const thang = [...new Set(L.map(x => String(x.date).slice(0, 7)))].sort().reverse();
    let con = 0, dau = 0, vao = 0, ra = 0; const rows = [];
    for (const x of L) {
      const ym = String(x.date).slice(0, 7), d = dq(x);
      if (o.ym && ym < o.ym) { con += d; dau = con; continue; } if (o.ym && ym > o.ym) break;
      con += d; if (d > 0) vao += d; else ra -= d;
      const ai = x.loai === 'gop' ? `${name(grp, x.by)} góp` : x.giao ? `Bàn giao ${name(grp, x.by)} → ${name(grp, x.den)}` : x.loai === 'tra' ? `Hoàn quỹ cho ${name(grp, x.den)}` : x.loai === 'thu' ? 'Thu vào quỹ' : `Chi, ${name(grp, x.by)} giữ`;
      rows.push({ date: x.date, desc: x.loai === 'gop' || x.giao || x.loai === 'tra' ? ai : x.desc || x.cat || '', loai: x.giao ? 'giao' : x.loai, ai, vao: d > 0 ? d : 0, ra: d < 0 ? -d : 0, con });
    }
    return { thang, dau: o.ym ? dau : 0, vao, ra, cuoi: con, rows };
  }
  // render(el, grp, gx, { ym, gid }): bảng sổ quỹ + chọn tháng. Đổi tháng thì tự vẽ lại.
  function renderSoQuy(el, grp, gx, o) {
    o = o || {}; if (!el) return; const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
    const S = soQuy(grp, gx, o), all = soQuy(grp, gx, { gid: o.gid }), dd = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${+m[3]}/${+m[2]}` : d; };
    const opt = all.thang.map(m => `<option value="${m}"${m === o.ym ? ' selected' : ''}>Tháng ${+m.slice(5)}/${m.slice(0, 4)}</option>`).join('');
    el.innerHTML = `<label class="cell"><span>Sổ quỹ</span><select aria-label="Lọc theo tháng" data-sqthang><option value="">Mọi tháng</option>${opt}</select></label>`
      + (o.ym ? `<p class="note">Đầu tháng ${vnd(S.dau)}đ · vào ${vnd(S.vao)} · ra ${vnd(S.ra)} · cuối tháng ${vnd(S.cuoi)}đ</p>` : '')
      + (S.rows.length ? `<div class="group">${S.rows.map(r => `<div class="cell"><span>${E(r.desc)}<small>${E(dd(r.date))} · ${E(r.ai)} · quỹ còn ${vnd(r.con)}đ</small></span><b class="n">${r.vao ? '+' + vnd(r.vao) : r.ra ? '−' + vnd(r.ra) : '0'}</b></div>`).join('')}</div>` : '<p class="empty">Chưa có khoản quỹ nào.</p>');
    const sel = el.querySelector('[data-sqthang]'); if (sel) sel.onchange = () => renderSoQuy(el, grp, gx, { ...o, ym: sel.value });
    return S;
  }

  // Mã VietQR cho từng gợi ý trả về bạn (tab "Thêm" của nhom.js): QRNhom.render(el, grp, gx). Mã vẽ trên máy (qr.js), không gọi dịch vụ ngoài.
  function renderQR(el, grp, gx) {
    if (!el) return; const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), tk = tkMay(), Q = root.QR;
    if (!Q) { el.innerHTML = ''; return; }
    if (!tk) { el.innerHTML = '<p class="empty">Thêm “Tài khoản nhận tiền” trong Cài đặt để hiện mã VietQR cho bạn bè quét.</p>'; return; }
    const L = qr(grp, gx, tk, { gid: grp && grp.id });
    if (!L.length) { el.innerHTML = Q.bin(tk.bank) ? '<p class="empty">Không ai cần chuyển tiền cho bạn.</p>' : `<p class="empty">Chưa biết mã ngân hàng “${E(tk.bank)}”. Sửa tên ngân hàng trong Cài đặt (ví dụ Vietcombank, MB, Techcombank) hoặc nhập mã BIN 6 số. ${E(Q.NOTE || '')}</p>`; return; }
    el.innerHTML = L.map(x => `<div class="group" style="padding:16px;margin-bottom:12px;text-align:center"><p style="margin:0 0 8px"><b>${E(name(grp, x.from))}</b> chuyển bạn <b class="n">${vnd(x.amount)}đ</b></p><div style="max-width:240px;margin:0 auto">${Q.svg(x.payload, { px: 4, label: 'VietQR ' + name(grp, x.from) + ' chuyển ' + vnd(x.amount) + ' đồng' }).replace(/width="\d+" height="\d+"/, 'width="100%"')}</div><p class="foot" style="margin:8px 0 0">${E(tk.bank)} · ${E(String(tk.acc).replace(/\d(?=\d{4})/g, '•'))} · nội dung “${E(x.note)}”</p></div>`).join('') + `<p class="foot">${E(Q.NOTE || '')}</p>`;
  }

  const TomTat = { nhom, nguoi, so, qr, soQuy, renderSoQuy, renderQR };
  root.TomTat = TomTat;
  root.SoQuy = { render: (el, grp, gx) => renderSoQuy(el, grp, gx, { gid: grp && grp.id }) };
  root.QRNhom = { render: renderQR };
  if (typeof module !== 'undefined' && module.exports) module.exports = TomTat;
})(typeof window === 'undefined' ? globalThis : window);
