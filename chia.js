// Chia tiền nhóm: chia một khoản, số dư, ai trả ai, "phần của tôi". Hàm thuần, không đụng màn hình hay kho lưu.
// Chạy trên trình duyệt (window.Chia) và Node (module.exports). Mọi số là đồng nguyên.
(function (root) {
  const isNum = v => typeof v === 'number' && isFinite(v);
  const blank = v => v === undefined || v === null || v === '' || (typeof v === 'number' && !isFinite(v));
  const int = v => Math.round(+v) || 0;
  const obj = x => Array.isArray(x) ? x[1] : x; // nhận cả [id, khoản] lẫn khoản

  // Thứ tự phát đồng lẻ: người trả trước (nếu có tham gia), rồi theo thứ tự ids
  const payerFirst = (ids, payer) => ids.includes(payer) ? [payer, ...ids.filter(i => i !== payer)] : ids.slice();

  function equal(A, ids, payer, out) {
    const n = ids.length; if (!n) return A;
    const b = Math.floor(A / n); let r = A - b * n;
    for (const i of ids) out[i] = (out[i] || 0) + b;
    for (const i of payerFirst(ids, payer)) { if (!r) break; out[i] += 1; r--; }
    return 0;
  }

  // split(amount, ids, cach, nhap, payer) → { chia: {id: đồng}, lech }
  // lech = amount − Σchia; chỉ khác 0 khi không chia được (không ai, tổng phần 0, số tiền nhập lệch). lech ≠ 0 thì không cho lưu.
  function split(amount, ids, cach, nhap, payer) {
    const A = int(amount), L = [...new Set((ids || []).map(String))], chia = {}; nhap = nhap || {}; payer = payer == null ? '' : String(payer);
    for (const i of L) chia[i] = 0;
    if (!L.length) return { chia, lech: A };
    if (cach === 'phan') {
      // trọng số ≥ 0, cho phép lẻ tới 3 chữ số (1,5 phần); tính bằng BigInt để A·w không tràn
      const w = L.map(i => { const v = +nhap[i]; return BigInt(isFinite(v) && v > 0 ? Math.round(v * 1000) : 0); }), W = w.reduce((a, b) => a + b, 0n);
      if (W === 0n) return { chia, lech: A };
      const BA = BigInt(A); let given = 0n;
      const rows = L.map((id, k) => { const p = BA * w[k], s = p / W; given += s; chia[id] = Number(s); return { id, k, rem: p % W }; });
      let r = Number(BA - given);
      rows.sort((a, b) => a.rem === b.rem ? (a.id === payer ? -1 : b.id === payer ? 1 : a.k - b.k) : a.rem > b.rem ? -1 : 1);
      for (const x of rows) { if (!r) break; if (w[x.k] === 0n) continue; chia[x.id] += 1; r--; }
      return { chia, lech: 0 };
    }
    if (cach === 'tien') {
      let s = 0; const free = [];
      for (const i of L) { if (blank(nhap[i])) free.push(i); else { const v = Math.max(0, int(nhap[i])); chia[i] = v; s += v; } }
      const left = A - s;
      if (left < 0 || !free.length) return { chia, lech: left };
      equal(left, free, payer, chia);
      return { chia, lech: 0 };
    }
    equal(A, L, payer, chia);
    return { chia, lech: 0 };
  }

  // balances(grp, gx) → {id: du}. Dương = được nhận lại, âm = còn nợ. Σdu = 0.
  // gx: mảng khoản nhóm (hoặc [id, khoản]); nếu grp.id có thì chỉ lấy khoản có g === grp.id.
  function balances(grp, gx) {
    const du = {}; for (const t of (grp && grp.tv) || []) du[t.id] = 0;
    const add = (id, v) => { if (id === undefined || id === null || id === '') return; du[id] = (du[id] || 0) + v; };
    for (const raw of gx || []) {
      const x = obj(raw); if (!x || x.del || (grp && grp.id && x.g && x.g !== grp.id)) continue;
      const A = int(x.amount);
      if (x.loai === 'tra') { add(x.by, A); add(x.den, -A); continue; }
      const sg = x.loai === 'thu' ? -1 : 1; // thu (đợt 3): người nhận tiền giữ hộ phần của người khác
      add(x.by, sg * A); for (const [id, v] of Object.entries(x.chia || {})) add(id, -sg * int(v));
    }
    return du;
  }

  // Tham lam: nợ nhiều nhất trả cho được nhận nhiều nhất; hòa theo thứ tự
  function greedy(P, rank, out) {
    const L = P.map(p => ({ ...p }));
    for (;;) {
      let d = null, c = null;
      for (const p of L) { if (p.v < 0 && (!d || p.v < d.v || p.v === d.v && rank(p.id) < rank(d.id))) d = p; if (p.v > 0 && (!c || p.v > c.v || p.v === c.v && rank(p.id) < rank(c.id))) c = p; }
      if (!d || !c) return out;
      const a = Math.min(-d.v, c.v); out.push({ from: d.id, to: c.id, amount: a }); d.v += a; c.v -= a;
    }
  }

  // settle(du, order, {hub, round}) → [{from, to, amount}]
  // ≤ 12 người khác 0: tối thiểu số giao dịch (DP bitmask chia nhóm con tổng 0); > 12: tham lam. Tất định theo order.
  // hub: mã người giữ quỹ → ai âm chuyển cho hub, hub chuyển cho ai dương. round: làm tròn từng gợi ý (vd 1000), bỏ gợi ý thành 0.
  function settle(du, order, opts) {
    opts = opts || {}; const ids = Object.keys(du || {}), ord = [...(order || []).map(String).filter(i => i in du), ...ids.filter(i => !(order || []).map(String).includes(i))];
    const pos = new Map(ord.map((id, k) => [id, k])), rank = id => pos.has(id) ? pos.get(id) : 1e9;
    const P = ord.map(id => ({ id, v: int(du[id]) })).filter(p => p.v !== 0); let out = [];
    if (opts.hub !== undefined && opts.hub !== null && opts.hub !== '') {
      const h = String(opts.hub);
      for (const p of P) if (p.id !== h && p.v < 0) out.push({ from: p.id, to: h, amount: -p.v });
      for (const p of P) if (p.id !== h && p.v > 0) out.push({ from: h, to: p.id, amount: p.v });
    } else if (P.length <= 12) {
      const n = P.length, N = 1 << n, sum = new Float64Array(N), dp = new Int8Array(N);
      for (let m = 1; m < N; m++) { const b = 31 - Math.clz32(m & -m); sum[m] = sum[m & (m - 1)] + P[b].v; }
      for (let m = 1; m < N; m++) { let best = 0; for (let b = 0; b < n; b++) if (m >> b & 1) { const v = dp[m ^ (1 << b)]; if (v > best) best = v; } dp[m] = best + (sum[m] === 0 ? 1 : 0); }
      // dựng lại: bỏ dần từng người theo chuỗi tối ưu; mỗi lần mặt nạ còn lại có tổng 0 là một nhóm con
      const groups = []; let m = N - 1, cur = [];
      while (m) {
        const z = sum[m] === 0 ? 1 : 0; let pick = -1;
        for (let b = 0; b < n; b++) if (m >> b & 1 && dp[m ^ (1 << b)] + z === dp[m]) { pick = b; break; }
        if (z && cur.length) { groups.push(cur); cur = []; }
        cur.push(P[pick]); m ^= 1 << pick;
      }
      if (cur.length) groups.push(cur);
      groups.sort((a, b) => Math.min(...a.map(p => rank(p.id))) - Math.min(...b.map(p => rank(p.id))));
      for (const g of groups) greedy(g.sort((a, b) => rank(a.id) - rank(b.id)), rank, out);
    } else greedy(P, rank, out);
    const R = +opts.round;
    if (R > 1) out = out.map(t => ({ ...t, amount: Math.round(t.amount / R) * R })).filter(t => t.amount > 0);
    return out;
  }

  // Phần của tôi trong một khoản sổ cá nhân: chi có phan → phan; chi "nợ nhóm" (no) đã ghi amount = phần của tôi; khoản cũ → amount
  const mine = x => !x ? 0 : x.type === 'chi' && isNum(x.phan) ? x.phan : x.amount;

  const meOf = grp => { const t = ((grp && grp.tv) || []).find(t => t.toi); return t ? t.id : ''; };
  const chiOf = (grp, gx) => (gx || []).map(obj).filter(x => x && !x.del && (x.loai || 'chi') === 'chi' && !(grp && grp.id && x.g && x.g !== grp.id));
  // Tổng chi nhóm (không tính khoản trả lại)
  const tong = (grp, gx) => chiOf(grp, gx).reduce((s, x) => s + int(x.amount), 0);
  // Tổng phần của một người (mặc định Tôi) trên các khoản chi nhóm
  const cuaToi = (grp, gx, id) => { const me = id || meOf(grp); return me ? chiOf(grp, gx).reduce((s, x) => s + int((x.chia || {})[me]), 0) : 0; };

  const Chia = { split, balances, settle, mine, tong, cuaToi, meOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = Chia;
  if (root) root.Chia = Chia;
})(typeof window !== 'undefined' ? window : null);
