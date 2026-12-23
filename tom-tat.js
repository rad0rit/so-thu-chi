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

  // Tóm tắt cho một người. o: { ngay, hub, gid, qr (để dành cho VietQR, chưa dùng) }
  function nguoi(grp, gx, id, o) {
    o = o || {}; const s = so(grp, gx, o.gid), n = name(grp, id), L = [`${grp.ten || 'Nhóm'} — ${n} — ${ngay(o)}`];
    if (s.quy) L.push(`${n} đã góp ${vnd(s.G[id] || 0)}${s.T[id] ? `, trả túi ${vnd(s.T[id])}` : ''}, hưởng ${vnd(s.H[id] || 0)}${rr(s, id)}, ${vi(s.V[id])}.`);
    else L.push(`${n} đã trả ${vnd(s.T[id] || 0)}, phần ${vnd(s.H[id] || 0)}${rr(s, id)}, ${vi(s.du[id])}.`);
    if (s.quy && grp.giu === id) L.push(s.Q < 0 ? `${n} đang giữ quỹ, quỹ âm ${vnd(-s.Q)}đ (${n} đang ứng).` : `${n} đang giữ ${vnd(s.Q)}đ tiền quỹ của nhóm.`);
    const st = settle(grp, s, o.hub ? { hub: o.hub } : {}).filter(x => x.from === id || x.to === id);
    for (const x of st) L.push(x.from === id ? `→ ${n} chuyển ${name(grp, x.to)} ${vnd(x.amount)}đ` : `← ${name(grp, x.from)} chuyển ${n} ${vnd(x.amount)}đ`);
    if (!st.length) L.push('Không cần chuyển gì.');
    return L.join('\n');
  }

  const TomTat = { nhom, nguoi, so };
  root.TomTat = TomTat;
  if (typeof module !== 'undefined' && module.exports) module.exports = TomTat;
})(typeof window === 'undefined' ? globalThis : window);
