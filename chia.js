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
  // Người trả của một khoản chi/thu: gx.tra = {id: đồng} (nhiều người trả, Σ = amount) nếu có, không thì by trả cả. Chi/thu từ quỹ: luôn by (người giữ).
  const payOf = (x, A) => x.tu !== 'quy' && x.tra && typeof x.tra === 'object' && !Array.isArray(x.tra) && Object.keys(x.tra).length ? Object.entries(x.tra).map(([id, v]) => [id, int(v)]) : [[x.by, A]];
  function balances(grp, gx) {
    const du = {}; for (const t of (grp && grp.tv) || []) du[t.id] = 0;
    const add = (id, v) => { if (id === undefined || id === null || id === '') return; du[id] = (du[id] || 0) + v; };
    for (const raw of gx || []) {
      const x = obj(raw); if (!x || x.del || (grp && grp.id && x.g && x.g !== grp.id)) continue;
      const A = int(x.amount);
      if (x.loai === 'tra' || x.loai === 'gop') { add(x.by, A); add(x.den, -A); continue; } // gop: góp quỹ cho người giữ (by === den thì triệt tiêu)
      const sg = x.loai === 'thu' ? -1 : 1; // thu: người nhận tiền (hoặc người giữ khi thu vào quỹ) giữ hộ phần của người được hưởng
      for (const [id, v] of payOf(x, A)) add(id, sg * v); for (const [id, v] of Object.entries(x.chia || {})) add(id, -sg * int(v));
    }
    return du;
  }

  // quy(grp, gx) → { co, con: Q, giu, gop: G, tui: T, huong: H, vi: V, ung } — BA Phụ lục B.3
  // Q = Σgop + Σthu(tu quy) − Σchi(tu quy) − Σtra(tu quy); bàn giao (tra giao) không đổi Q. V = G + T − H + N + R.
  // N (nhan) = phần được hưởng từ khoản thu; thu không qua quỹ: người nhận tiền (by hoặc gx.tra) có R −A.
  // R: tra thường người chuyển +, người nhận −; hoàn quỹ (tra tu quy) chỉ người nhận −; bàn giao không tính.
  // Nhóm không quỹ: con = 0, vi = balances. Bất biến: ΣV = Q; du[giu] = V[giu] − Q, người khác du = V (khi mọi khoản quỹ ghi đúng người giữ lúc đó).
  function quy(grp, gx) {
    const z = () => { const o = {}; for (const t of (grp && grp.tv) || []) o[t.id] = 0; return o; };
    const G = z(), T = z(), H = z(), N = z(), R = z(), V = z(), add = (o, id, v) => { if (id === undefined || id === null || id === '') return; o[id] = (o[id] || 0) + v; };
    const co = !!(grp && grp.quy), giu = (grp && grp.giu) || meOf(grp);
    if (!co) { const du = balances(grp, gx); return { co, con: 0, giu, gop: G, tui: T, huong: H, nhan: N, vi: du, ung: 0 }; }
    let Q = 0;
    for (const raw of gx || []) {
      const x = obj(raw); if (!x || x.del || (grp && grp.id && x.g && x.g !== grp.id)) continue;
      const A = int(x.amount), fund = x.tu === 'quy';
      if (x.loai === 'gop') { add(G, x.by, A); Q += A; continue; }
      if (x.loai === 'tra') { if (x.giao) continue; if (fund) { Q -= A; add(R, x.den, -A); } else { add(R, x.by, A); add(R, x.den, -A); } continue; }
      if (x.loai === 'thu') { if (fund) Q += A; else for (const [id, v] of payOf(x, A)) add(R, id, -v); for (const [id, v] of Object.entries(x.chia || {})) add(N, id, int(v)); continue; }
      if (fund) Q -= A; else for (const [id, v] of payOf(x, A)) add(T, id, v);
      for (const [id, v] of Object.entries(x.chia || {})) add(H, id, int(v));
    }
    for (const id of new Set([...Object.keys(G), ...Object.keys(T), ...Object.keys(H), ...Object.keys(N), ...Object.keys(R)])) V[id] = (G[id] || 0) + (T[id] || 0) - (H[id] || 0) + (N[id] || 0) + (R[id] || 0);
    return { co, con: Q, giu, gop: G, tui: T, huong: H, nhan: N, vi: V, ung: Math.max(0, -Q) };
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

  // settle(du, order, {hub}) → [{from, to, amount}] — tới đồng (chủ app chốt: không làm tròn 1.000)
  // ≤ 12 người khác 0: tối thiểu số giao dịch (DP bitmask chia nhóm con tổng 0); > 12: tham lam. Tất định theo order.
  // hub: mã người giữ quỹ → ai âm chuyển cho hub, hub chuyển cho ai dương. 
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
    return out;
  }

  // Phần của tôi trong một khoản sổ cá nhân: chi có phan → phan; chi "nợ nhóm" (no) đã ghi amount = phần của tôi; khoản cũ → amount
  const mine = x => !x ? 0 : (x.type === 'chi' || x.type === 'thu') && isNum(x.phan) ? x.phan : x.amount; // thu nhóm (đợt 3): Thu chỉ tính phần của tôi


  // settleMot(du, id, {uu, order}) → [{from, to, amount}]: tất toán riêng một người (rời nhóm, không đi chuyến sau).
  // Đối tác ưu tiên uu (thường người giữ quỹ), rồi người có số dư ngược dấu lớn nhất, hòa theo order. Sau các giao dịch du[id] = 0.
  // Nếu không đủ người ngược dấu (Σdu ≠ 0) thì phần thiếu dồn cho uu (hoặc người đầu order khác id).
  function settleMot(du, id, opts) {
    opts = opts || {}; const v0 = int((du || {})[id]); if (!v0) return [];
    const ord = [...(opts.order || []).map(String), ...Object.keys(du).filter(k => !(opts.order || []).map(String).includes(k))].filter(k => k !== id);
    const rank = k => k === opts.uu ? -1 : ord.indexOf(k), sg = v0 > 0 ? 1 : -1, out = []; let left = Math.abs(v0);
    const P = ord.map(k => ({ k, v: -sg * int(du[k]) })).filter(p => p.v > 0).sort((a, b) => (a.k === opts.uu ? -1 : b.k === opts.uu ? 1 : b.v - a.v || rank(a.k) - rank(b.k)));
    for (const p of P) { if (!left) break; const a = Math.min(left, p.v); out.push(sg > 0 ? { from: p.k, to: id, amount: a } : { from: id, to: p.k, amount: a }); left -= a; }
    if (left) { const k = opts.uu && opts.uu !== id ? opts.uu : ord[0]; if (k) { const o = out.find(t => (sg > 0 ? t.from : t.to) === k); if (o) o.amount += left; else out.push(sg > 0 ? { from: k, to: id, amount: left } : { from: id, to: k, amount: left }); } }
    return out;
  }

  // nhapHe(grp, ids, nhap) → nhap cho cách chia 'phan': ô trống lấy hệ số mặc định của thành viên (tv[].he, mặc định 1). "trẻ em nửa phần" → he 0,5.
  function nhapHe(grp, ids, nhap) {
    const tv = new Map(((grp && grp.tv) || []).map(t => [t.id, t])), o = {};
    for (const id of ids || []) { const v = nhap && nhap[id]; if (!blank(v)) o[id] = v; else { const h = tv.get(id) && tv.get(id).he; o[id] = isNum(+h) && +h >= 0 && h !== null && h !== '' ? +h : 1; } }
    return o;
  }

  // calc("350+420+180") → số đồng nguyên ≥ 0, hoặc NaN. Không eval: + − × ÷ ( ), số kiểu 1.200.000 / 1,5 / 300k / 2tr / 1 triệu 2 nghìn đơn giản.
  function calc(str) {
    let s = String(str == null ? '' : str).toLowerCase().normalize('NFC').replace(/đồng|đ|vnd|dong/g, '').replace(/×|x|\*/g, '*').replace(/÷|:/g, '/').replace(/−|–/g, '-').replace(/\s+/g, ' ').trim();
    if (!s || s.length > 200) return NaN;
    const U = { k: 1e3, 'nghìn': 1e3, 'ngàn': 1e3, nghin: 1e3, ngan: 1e3, tr: 1e6, 'triệu': 1e6, trieu: 1e6, m: 1e6, 'củ': 1e6, cu: 1e6, ty: 1e9, 'tỷ': 1e9, 'tỉ': 1e9 };
    const tk = [], re = /\s*(?:(\d[\d.,]*)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|m|củ|cu|tỷ|tỉ|ty)?(?![\p{L}])|([-+*/()]))/uy;
    for (let i = 0; i < s.length;) {
      re.lastIndex = i; const m = re.exec(s); if (!m || m.index !== i || !m[0].length) { if (s.slice(i).trim() === '') break; return NaN; }
      if (m[1] !== undefined) {
        let t = m[1], n; if (/^\d{1,3}(\.\d{3})+$/.test(t)) n = +t.replace(/\./g, ''); else if (/^\d{1,3}(,\d{3})+$/.test(t) && !m[2]) n = +t.replace(/,/g, ''); else if (/^\d+([.,]\d+)?$/.test(t)) n = +t.replace(',', '.'); else return NaN;
        tk.push(n * (m[2] ? U[m[2]] : 1));
      } else tk.push(m[3]);
      i = re.lastIndex;
    }
    let p = 0; const peek = () => tk[p], eat = () => tk[p++];
    const expr = () => { let v = term(); while (peek() === '+' || peek() === '-') { const o = eat(), w = term(); v = o === '+' ? v + w : v - w; } return v; };
    const term = () => { let v = fac(); while (peek() === '*' || peek() === '/') { const o = eat(), w = fac(); v = o === '*' ? v * w : v / w; } return v; };
    const fac = () => { const t = eat(); if (t === '(') { const v = expr(); if (eat() !== ')') return NaN; return v; } if (t === '-') return -fac(); if (t === '+') return fac(); return typeof t === 'number' ? t : NaN; };
    const v = expr(); if (p !== tk.length || !isFinite(v) || v < 0 || v > 1e15) return NaN;
    return Math.round(v);
  }

  // kiemQuy(grp, gx, dem, {date, ids}) → null (khớp) | khoản gx mới "Chênh lệch kiểm quỹ": đếm thiếu → chi từ quỹ, đếm dư → thu vào quỹ,
  // chia đều thành viên chưa rời (hoặc ids), by = người giữ, kiem: 1. Chủ app chốt C.6 #28: chia đều cả nhóm, có ghi chú.
  function kiemQuy(grp, gx, dem, o) {
    o = o || {}; const D = typeof dem === 'number' ? dem : NaN; if (!grp || !grp.quy || !Number.isSafeInteger(D) || D < 0) return null;
    const Q = quy(grp, gx).con, d = D - Q; if (!d) return null;
    const ids = (o.ids && o.ids.length ? o.ids : ((grp.tv || []).filter(t => !t.roi).map(t => t.id))), A = Math.abs(d), giu = grp.giu || meOf(grp);
    const r = split(A, ids, 'deu', {}, giu);
    return { ...(grp.id ? { g: grp.id } : {}), loai: d < 0 ? 'chi' : 'thu', tu: 'quy', kiem: 1, by: giu, amount: A, cach: 'deu', nhap: {}, chia: r.chia, desc: 'Chênh lệch kiểm quỹ', cat: d < 0 ? 'Khác' : '', said: `Đếm được ${D}đ, sổ ghi ${Q}đ`, ...(o.date ? { date: o.date } : {}) };
  }

  const meOf = grp => { const t = ((grp && grp.tv) || []).find(t => t.toi); return t ? t.id : ''; };
  const chiOf = (grp, gx) => (gx || []).map(obj).filter(x => x && !x.del && (x.loai || 'chi') === 'chi' && !(grp && grp.id && x.g && x.g !== grp.id));
  // Tổng chi nhóm (không tính khoản trả lại)
  const tong = (grp, gx) => chiOf(grp, gx).reduce((s, x) => s + int(x.amount), 0);
  // Tổng phần của một người (mặc định Tôi) trên các khoản chi nhóm
  const cuaToi = (grp, gx, id) => { const me = id || meOf(grp); return me ? chiOf(grp, gx).reduce((s, x) => s + int((x.chia || {})[me]), 0) : 0; };


  // ----- gói link chỉ đọc "v1.": JSON gọn → deflate-raw → base64url. Không có nguồn tiền, thẻ, câu nói, khoản sổ cá nhân -----
  // pack(grp, gx) → Promise<chuỗi "v1.…"> · unpack(chuỗi) → Promise<{ grp, gx, at }>; mã thành viên trong gói là "t0", "t1"… theo thứ tự tv.
  const LOAI = { chi: 0, tra: 1, gop: 2, thu: 3 }, LOAI_ = ['chi', 'tra', 'gop', 'thu'];
  const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const u64b = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const pipe = async (u8, S) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());
  const bad = msg => Object.assign(new Error(msg || 'Link không đầy đủ'), { code: 'link' });
  const badPass = () => Object.assign(new Error('Sai mật khẩu'), { code: 'pass' });
  const ITER = 150000; // PBKDF2-SHA256, đủ chậm để dò mật khẩu tốn công, vẫn < 0,5 giây trên iPhone cũ
  const keyOf = async (pass, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pass).normalize('NFC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

  // ----- gói link chỉ đọc. Không có nguồn tiền, thẻ, câu nói, khoản sổ cá nhân -----
  // pack(grp, gx) → "v1.<deflate>" (mã thành viên trong gói t0, t1…).
  // pack(grp, gx, {v: 2, pass?}) → "v2.n.<deflate>" hoặc "v2.p.<salt|iv|AES-GCM(deflate)>": thêm mã thật nhóm/thành viên/khoản, upd, at để nhận nhóm vào sổ khác (merge).
  // unpack(chuỗi, pass?) → { grp, gx, at, v }. Hỏng → {code:'link'}; v2.p thiếu/sai mật khẩu → {code:'pass'}.
  async function pack(grp, gx, opts) {
    opts = opts || {}; const v2 = opts.v === 2 || !!opts.pass;
    const tv = (grp && grp.tv) || [], ix = new Map(tv.map((t, i) => [t.id, i])), I = id => ix.has(id) ? ix.get(id) : -1, pairs = o => Object.entries(o || {}).map(([id, v]) => [I(id), int(v)]).filter(p => p[0] >= 0 && p[1]);
    const x = [];
    for (const raw of gx || []) {
      const g = obj(raw), gid = Array.isArray(raw) ? raw[0] : g && g.id; if (!g || g.del || (grp && grp.id && g.g && g.g !== grp.id)) continue;
      const l = LOAI[g.loai || 'chi']; if (l === undefined) continue; const dong = l === 0 || l === 3;
      const r = [String(g.date || ''), String(g.desc || '').slice(0, 200), int(g.amount), I(g.by), l, dong ? pairs(g.chia) : [], dong ? -1 : I(g.den), (g.tu === 'quy' ? 1 : 0) | (g.giao ? 2 : 0) | (g.kiem ? 4 : 0), String(g.cat || '').slice(0, 60), dong && g.tu !== 'quy' && g.tra && typeof g.tra === 'object' ? pairs(g.tra) : 0];
      if (v2) r.push(String(gid || '').slice(0, 100), +g.upd || 0, +g.at || 0);
      x.push(r);
    }
    const d = { v: v2 ? 2 : 1, t: String((grp && grp.ten) || '').slice(0, 60), ic: (grp && grp.ic) || '', tv: tv.map(t => [String(t.ten || '').slice(0, 40), (t.toi ? 1 : 0) | (t.roi ? 2 : 0), ...(isNum(t.he) && t.he !== 1 ? [t.he] : [])]), giu: I(grp && grp.giu), q: grp && grp.quy ? 1 : 0, at: Date.now(), x };
    if (v2) Object.assign(d, { ids: tv.map(t => String(t.id)), gid: String((grp && grp.id) || ''), ma: (grp && grp.ma) || '', gup: +(grp && grp.upd) || 0 });
    const z = await pipe(new TextEncoder().encode(JSON.stringify(d)), CompressionStream);
    if (!v2) return 'v1.' + b64u(z);
    if (!opts.pass) return 'v2.n.' + b64u(z);
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(opts.pass, salt), z));
    return 'v2.p.' + b64u(cat(salt, iv, c));
  }
  async function unpack(str, pass) {
    const s = String(str || '').trim().replace(/^.*#/, ''); let d, z;
    const m = /^(v1)\.([A-Za-z0-9_-]+)$|^(v2)\.([np])\.([A-Za-z0-9_-]+)$/.exec(s); if (!m) throw bad();
    try { z = u64b(m[1] ? m[2] : m[5]); } catch (e) { throw bad(); }
    if (m[4] === 'p') {
      if (z.length < 29) throw bad(); if (!pass) throw Object.assign(new Error('Link này cần mật khẩu'), { code: 'pass', need: true });
      try { z = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: z.subarray(16, 28) }, await keyOf(pass, z.subarray(0, 16)), z.subarray(28))); } catch (e) { throw badPass(); }
    }
    try { d = JSON.parse(new TextDecoder().decode(await pipe(z, DecompressionStream))); } catch (e) { throw bad(); }
    const V = m[1] ? 1 : 2;
    if (!d || d.v !== V || !Array.isArray(d.tv) || !Array.isArray(d.x) || !d.tv.length || d.tv.length > 50 || V === 2 && (!Array.isArray(d.ids) || d.ids.length !== d.tv.length)) throw bad();
    const tid = i => V === 2 ? String(d.ids[i]) : 't' + i, id = i => Number.isInteger(i) && i >= 0 && i < d.tv.length ? tid(i) : '', gid = V === 2 && d.gid ? String(d.gid) : 'g';
    const pairs = a => { const o = {}; for (const [i, v] of Array.isArray(a) ? a : []) if (id(i)) o[id(i)] = int(v); return o; };
    const grp = { id: gid, ten: String(d.t || ''), ...(d.ic ? { ic: String(d.ic).slice(0, 8) } : {}), tv: d.tv.map((t, i) => ({ id: tid(i), ten: String(t[0] || ''), ...(t[1] & 1 ? { toi: 1 } : {}), ...(t[1] & 2 ? { roi: 1 } : {}), ...(isNum(t[2]) ? { he: t[2] } : {}) })), giu: id(d.giu), ...(d.q ? { quy: 1 } : {}), ...(V === 2 && d.ma ? { ma: String(d.ma) } : {}), ...(V === 2 && d.gup ? { upd: +d.gup } : {}) };
    const gx = d.x.map(r => {
      if (!Array.isArray(r)) throw bad(); const loai = LOAI_[r[4]], A = int(r[2]); if (!loai || !(A >= 0)) throw bad();
      const o = { g: gid, loai, date: String(r[0]), desc: String(r[1]), cat: String(r[8] || ''), amount: A, by: id(r[3]) };
      if (loai === 'chi' || loai === 'thu') { o.chia = pairs(r[5]); if (Array.isArray(r[9]) && r[9].length) o.tra = pairs(r[9]); } else { o.den = id(r[6]); o.chia = { [o.den]: A }; }
      if (r[7] & 1) o.tu = 'quy'; if (r[7] & 2) o.giao = 1; if (r[7] & 4) o.kiem = 1;
      if (V === 2) { if (r[10]) o.id = String(r[10]); if (r[11]) o.upd = +r[11]; if (r[12]) o.at = +r[12]; }
      return o;
    });
    return { grp, gx, at: +d.at || 0, v: V };
  }

  const Chia = { split, balances, quy, settle, settleMot, nhapHe, calc, kiemQuy, mine, tong, cuaToi, meOf, pack, unpack };
  if (typeof module !== 'undefined' && module.exports) module.exports = Chia;
  if (root) root.Chia = Chia;
})(typeof window !== 'undefined' ? window : null);
