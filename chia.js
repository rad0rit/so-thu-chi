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
    // đầu vào sai không bị nuốt im lặng: số tiền/phần âm → err 'am', không phải số → err 'so'; có err thì không cho lưu (lech luôn ≠ 0)
    const fail = err => ({ chia, lech: A || -1, err });
    if (typeof amount !== 'number' && (blank(amount) || !isFinite(+amount)) || !isFinite(+amount)) return fail('so');
    if (+amount < 0) return fail('am');
    if (cach === 'phan' || cach === 'tien') for (const i of L) { const v = nhap[i]; if (blank(v)) continue; if (typeof v === 'boolean' || !isFinite(+v)) return fail('so'); if (+v < 0) return fail('am'); }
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
      if (x.loai === 'tra' || x.loai === 'gop') { add(x.by, A); add(x.den, -A); continue; } // gop: góp quỹ cho người giữ (by === den thì triệt tiêu)
      const sg = x.loai === 'thu' ? -1 : 1; // thu (đợt 3): người nhận tiền giữ hộ phần của người khác
      add(x.by, sg * A); for (const [id, v] of Object.entries(x.chia || {})) add(id, -sg * int(v));
    }
    return du;
  }

  // quy(grp, gx) → { co, con: Q, giu, gop: G, tui: T, huong: H, vi: V, ung } — BA Phụ lục B.3
  // Q = Σgop − Σchi(tu quy) − Σtra(tu quy); bàn giao (tra giao) không đổi Q. V = G + T − H + R.
  // R: tra thường người chuyển +, người nhận −; hoàn quỹ (tra tu quy) chỉ người nhận −; bàn giao không tính.
  // Nhóm không quỹ: con = 0, vi = balances. Bất biến: ΣV = Q; du[giu] = V[giu] − Q, người khác du = V (khi mọi khoản quỹ ghi đúng người giữ lúc đó).
  function quy(grp, gx) {
    const z = () => { const o = {}; for (const t of (grp && grp.tv) || []) o[t.id] = 0; return o; };
    const G = z(), T = z(), H = z(), R = z(), V = z(), add = (o, id, v) => { if (id === undefined || id === null || id === '') return; o[id] = (o[id] || 0) + v; };
    const co = !!(grp && grp.quy), giu = (grp && grp.giu) || meOf(grp);
    if (!co) { const du = balances(grp, gx); return { co, con: 0, giu, gop: G, tui: T, huong: H, vi: du, ung: 0 }; }
    let Q = 0;
    for (const raw of gx || []) {
      const x = obj(raw); if (!x || x.del || (grp && grp.id && x.g && x.g !== grp.id)) continue;
      const A = int(x.amount), fund = x.tu === 'quy';
      if (x.loai === 'gop') { add(G, x.by, A); Q += A; continue; }
      if (x.loai === 'tra') { if (x.giao) continue; if (fund) { Q -= A; add(R, x.den, -A); } else { add(R, x.by, A); add(R, x.den, -A); } continue; }
      if (x.loai === 'thu') continue;
      if (fund) Q -= A; else add(T, x.by, A);
      for (const [id, v] of Object.entries(x.chia || {})) add(H, id, int(v));
    }
    for (const id of new Set([...Object.keys(G), ...Object.keys(T), ...Object.keys(H), ...Object.keys(R)])) V[id] = (G[id] || 0) + (T[id] || 0) - (H[id] || 0) + (R[id] || 0);
    return { co, con: Q, giu, gop: G, tui: T, huong: H, vi: V, ung: Math.max(0, -Q) };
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


  // ----- gói link chỉ đọc "v1.": JSON gọn → deflate-raw → base64url. Không có nguồn tiền, thẻ, câu nói, khoản sổ cá nhân -----
  // pack(grp, gx) → Promise<chuỗi "v1.…"> · unpack(chuỗi) → Promise<{ grp, gx, at }>; mã thành viên trong gói là "t0", "t1"… theo thứ tự tv.
  const LOAI = { chi: 0, tra: 1, gop: 2 }, LOAI_ = ['chi', 'tra', 'gop'];
  const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const u64b = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const pipe = async (u8, S) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());
  const bad = msg => Object.assign(new Error(msg || 'Link không đầy đủ'), { code: 'link' });
  async function pack(grp, gx, opts) {
    if (opts && opts.pass) throw bad('Link có mật khẩu chưa làm (đợt 3).');
    const tv = (grp && grp.tv) || [], ix = new Map(tv.map((t, i) => [t.id, i])), I = id => ix.has(id) ? ix.get(id) : -1;
    const x = [];
    for (const raw of gx || []) {
      const g = obj(raw); if (!g || g.del || (grp && grp.id && g.g && g.g !== grp.id)) continue;
      const l = LOAI[g.loai || 'chi']; if (l === undefined) continue;
      const ch = l ? [] : Object.entries(g.chia || {}).map(([id, v]) => [I(id), int(v)]).filter(p => p[0] >= 0 && p[1]);
      x.push([String(g.date || ''), String(g.desc || '').slice(0, 200), int(g.amount), I(g.by), l, ch, l ? I(g.den) : -1, (g.tu === 'quy' ? 1 : 0) | (g.giao ? 2 : 0), String(g.cat || '').slice(0, 60)]);
    }
    const d = { v: 1, t: String((grp && grp.ten) || '').slice(0, 60), ic: (grp && grp.ic) || '', tv: tv.map(t => [String(t.ten || '').slice(0, 40), (t.toi ? 1 : 0) | (t.roi ? 2 : 0)]), giu: I(grp && grp.giu), q: grp && grp.quy ? 1 : 0, at: Date.now(), x };
    return 'v1.' + b64u(await pipe(new TextEncoder().encode(JSON.stringify(d)), CompressionStream));
  }
  async function unpack(str) {
    const s = String(str || '').trim().replace(/^.*#/, '');
    if (!/^v1\.[A-Za-z0-9_-]+$/.test(s)) throw bad();
    let d; try { d = JSON.parse(new TextDecoder().decode(await pipe(u64b(s.slice(3)), DecompressionStream))); } catch (e) { throw bad(); }
    if (!d || d.v !== 1 || !Array.isArray(d.tv) || !Array.isArray(d.x) || !d.tv.length || d.tv.length > 50) throw bad();
    const id = i => Number.isInteger(i) && i >= 0 && i < d.tv.length ? 't' + i : '';
    const grp = { id: 'g', ten: String(d.t || ''), ...(d.ic ? { ic: String(d.ic).slice(0, 8) } : {}), tv: d.tv.map((t, i) => ({ id: 't' + i, ten: String(t[0] || ''), ...(t[1] & 1 ? { toi: 1 } : {}), ...(t[1] & 2 ? { roi: 1 } : {}) })), giu: id(d.giu), ...(d.q ? { quy: 1 } : {}) };
    const gx = d.x.map(r => {
      if (!Array.isArray(r)) throw bad(); const loai = LOAI_[r[4]], A = int(r[2]); if (!loai || !(A >= 0)) throw bad();
      const o = { g: 'g', loai, date: String(r[0]), desc: String(r[1]), cat: String(r[8] || ''), amount: A, by: id(r[3]) };
      if (loai === 'chi') { o.chia = {}; for (const [i, v] of Array.isArray(r[5]) ? r[5] : []) if (id(i)) o.chia[id(i)] = int(v); } else { o.den = id(r[6]); o.chia = { [o.den]: A }; }
      if (r[7] & 1) o.tu = 'quy'; if (r[7] & 2) o.giao = 1; return o;
    });
    return { grp, gx, at: +d.at || 0 };
  }

  const Chia = { split, balances, quy, settle, mine, tong, cuaToi, meOf, pack, unpack };
  if (typeof module !== 'undefined' && module.exports) module.exports = Chia;
  if (root) root.Chia = Chia;
})(typeof window !== 'undefined' ? window : null);
