// Mã QR vẽ ngay trên máy, không gọi dịch vụ ngoài (chủ app: mọi thứ miễn phí, không dịch vụ ngoài).
// - QR.make(text, {ecl}) → { size, get(x, y) }: mã hóa byte (UTF-8), phiên bản 1–40 tự chọn, mức sửa lỗi L/M/Q/H, tự chọn mặt nạ (ISO/IEC 18004).
// - QR.svg(text, {ecl, px, margin, dark, light, label}) → chuỗi <svg>. QR.draw(canvas, text, opts).
// - QR.vietqr({ bin | bank, acc, amount, note, name }) → chuỗi EMVCo/NAPAS (VietQR) có CRC16-CCITT. QR.crc16(s). QR.bin(tênNgânHàng).
(function (root) {
  // ----- bảng theo chuẩn: số mã sửa lỗi mỗi khối và số khối, theo mức [L, M, Q, H] và phiên bản 1..40 -----
  const ECC = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];
  const BLK = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];
  const ECLS = { L: 0, M: 1, Q: 2, H: 3 }, FMT = [1, 0, 3, 2]; // bit định dạng của L, M, Q, H
  const rawMods = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const dataCw = (v, e) => Math.floor(rawMods(v) / 8) - ECC[e][v] * BLK[e][v];

  // ----- Reed–Solomon trên GF(256), đa thức 0x11D -----
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; };
  function rsDiv(deg) { const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1; for (let i = 0; i < deg; i++) { for (let j = 0; j < r.length; j++) { r[j] = mul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
  function rsRem(data, div) { const r = div.map(() => 0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; }

  const utf8 = s => typeof TextEncoder !== 'undefined' ? Array.from(new TextEncoder().encode(s)) : Array.from(unescape(encodeURIComponent(s)), c => c.charCodeAt(0));

  function make(text, opts) {
    opts = opts || {}; const e = ECLS[(opts.ecl || 'M').toUpperCase()]; if (e === undefined) throw new Error('Mức sửa lỗi phải là L, M, Q hoặc H');
    const bytes = utf8(String(text ?? '')); let v = 1;
    for (; v <= 40; v++) { const cap = dataCw(v, e) * 8, need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (need <= cap) break; }
    if (v > 40) { const err = new Error('Nội dung quá dài cho mã QR'); err.code = 'dai'; throw err; }
    // chuỗi bit: chế độ byte 0100, độ dài, dữ liệu, kết thúc, đệm
    const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
    const cap = dataCw(v, e) * 8; put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0));
    // chia khối, thêm mã sửa lỗi, đan xen
    const nb = BLK[e][v], ec = ECC[e][v], raw = Math.floor(rawMods(v) / 8), ns = nb - raw % nb, sl = Math.floor(raw / nb), div = rsDiv(ec), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + sl - ec + (i < ns ? 0 : 1)); k += d.length; const r = rsRem(d, div); if (i < ns) d.push(0); blocks.push(d.concat(r)); }
    const all = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== sl - ec || j >= ns) all.push(b[i]); });
    // ma trận
    const N = v * 4 + 17, M = Array.from({ length: N }, () => new Array(N).fill(false)), F = Array.from({ length: N }, () => new Array(N).fill(false));
    const set = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
    for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < N && y >= 0 && y < N) set(x, y, d !== 2 && d !== 4); } };
    finder(3, 3); finder(N - 4, 3); finder(3, N - 4);
    const al = v === 1 ? [] : (() => { const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6]; for (let p = N - 7; r.length < n; p -= step) r.splice(1, 0, p); return r; })();
    al.forEach((a, i) => al.forEach((b, j) => { if (!(i === 0 && j === 0 || i === 0 && j === al.length - 1 || i === al.length - 1 && j === 0)) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const drawFmt = mask => {
      const d = FMT[e] << 3 | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = (d << 10 | r) ^ 0x5412, bit = i => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(N - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, bit(i)); set(8, N - 8, true);
    };
    drawFmt(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const bt = ((b >>> i) & 1) !== 0, a = N - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bt); set(c, a, bt); } }
    // đặt dữ liệu theo đường zigzag
    let i = 0; for (let right = N - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < N; vert++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? N - 1 - vert : vert; if (!F[y][x] && i < all.length * 8) { M[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++; } } }
    const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
    const apply = k => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!F[y][x] && MASK[k](x, y) === 0) M[y][x] = !M[y][x]; };
    const penalty = () => {
      let p = 0; const run = line => { let s = 0, c = line[0], n = 1; const h = [0, 0, 0, 0, 0, 0, 0]; const push = len => { h.pop(); h.unshift(len); };
        // luật 1 và 3 (theo cách tính của Nayuki)
        const fp = () => { const n1 = h[1], core = n1 > 0 && h[2] === n1 && h[3] === n1 * 3 && h[4] === n1 && h[5] === n1; return (core && h[0] >= n1 * 4 && h[6] >= n1 ? 1 : 0) + (core && h[6] >= n1 * 4 && h[0] >= n1 ? 1 : 0); };
        let color = false, rl = 0; h.fill(0); const sz = line.length;
        for (const m of line) { if (m === color) { rl++; if (rl === 5) s += 3; else if (rl > 5) s++; } else { if (!color) rl += sz; push(rl); if (!color) s += fp() * 40; color = m; rl = 1; } }
        if (color) { push(rl); rl = 0; } rl += sz; push(rl); s += fp() * 40; return s; };
      for (let y = 0; y < N; y++) p += run(M[y]); for (let x = 0; x < N; x++) p += run(M.map(r => r[x]));
      for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
      let dark = 0; for (const r of M) for (const c of r) if (c) dark++; const tot = N * N; p += (Math.ceil(Math.abs(dark * 20 - tot * 10) / tot) - 1) * 10; return p;
    };
    let best = opts.mask ?? -1;
    if (best < 0) { let min = Infinity; for (let k = 0; k < 8; k++) { apply(k); drawFmt(k); const s = penalty(); if (s < min) { min = s; best = k; } apply(k); } }
    apply(best); drawFmt(best);
    return { size: N, version: v, mask: best, get: (x, y) => x >= 0 && y >= 0 && x < N && y < N && M[y][x] };
  }

  function svg(text, o) {
    o = o || {}; const q = make(text, o), m = o.margin ?? 4, n = q.size + m * 2, px = o.px || 6; let d = '';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) d += `M${x + m},${y + m}h1v1h-1z`;
    const lab = String(o.label || 'Mã QR').replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${n * px}" height="${n * px}" shape-rendering="crispEdges" role="img" aria-label="${lab}"><rect width="${n}" height="${n}" fill="${o.light || '#fff'}"/><path d="${d}" fill="${o.dark || '#000'}"/></svg>`;
  }
  function draw(canvas, text, o) {
    o = o || {}; const q = make(text, o), m = o.margin ?? 4, n = q.size + m * 2, px = o.px || 6; canvas.width = canvas.height = n * px;
    const c = canvas.getContext('2d'); c.fillStyle = o.light || '#fff'; c.fillRect(0, 0, n * px, n * px); c.fillStyle = o.dark || '#000';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) c.fillRect((x + m) * px, (y + m) * px, px, px);
    return q;
  }

  // ----- VietQR (EMVCo Merchant Presented Mode, NAPAS 247 chuyển nhanh tới tài khoản) -----
  // CRC-16/CCITT-FALSE: đa thức 0x1021, khởi tạo 0xFFFF, tính trên toàn chuỗi kể cả "6304"
  function crc16(s) { let c = 0xFFFF; for (const b of utf8(s)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; c &= 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
  const tlv = (id, v) => { v = String(v); const n = utf8(v).length; if (n > 99) throw new Error('Trường VietQR quá dài'); return id + String(n).padStart(2, '0') + v; };
  // Mã BIN ngân hàng: CHỈ các mã có trong danh sách của Ngân hàng Nhà nước (sbv.gov.vn, 31/12/2023; Tester B đối chiếu).
  // Ngân hàng khác: người dùng nhập thẳng BIN 6 số, và luôn kiểm tên người nhận trong app ngân hàng trước khi chuyển (QR.NOTE).
  const BANKS = {
    vietcombank: '970436', vcb: '970436', vietinbank: '970415', ctg: '970415', bidv: '970418', agribank: '970405', techcombank: '970407', tcb: '970407',
    mbbank: '970422', mb: '970422', acb: '970416', vpbank: '970432', tpbank: '970423', sacombank: '970403', stb: '970403', msb: '970426', vib: '970441',
    hdbank: '970437', shb: '970443', ocb: '970448', seabank: '970440', eximbank: '970431', lpbank: '970449', lienvietpostbank: '970449', namabank: '970428',
    bacabank: '970409', abbank: '970425', vietabank: '970427', pvcombank: '970412', kienlongbank: '970452', scb: '970429', baovietbank: '970438',
    vietcapitalbank: '970454', bvbank: '970454', ncb: '970419', pgbank: '970430', saigonbank: '970400', vietbank: '970433', gpbank: '970408', oceanbank: '970414',
    shinhanbank: '970424', woori: '970457', uob: '970458', cimb: '970459', publicbank: '970439', indovinabank: '970434', ivb: '970434',
    donga: '970406', dongabank: '970406', standardchartered: '970410', hongleong: '970442', hongleongbank: '970442', vrb: '970421', coopbank: '970446',
  };
  const NOTE = 'Kiểm tên người nhận trong app ngân hàng trước khi chuyển.';
  const bin = name => { const k = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, ''); return /^\d{6}$/.test(k) ? k : BANKS[k] || BANKS[k.replace(/bank$/, '')] || ''; };
  // Nội dung chuyển khoản: bỏ dấu, chỉ chữ số và chữ, tối đa 50 ký tự (nhiều ngân hàng cắt hoặc từ chối ký tự lạ)
  const ascii = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9 .,\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
  function vietqr(o) {
    o = o || {}; const b = o.bin && /^\d{6}$/.test(o.bin) ? o.bin : bin(o.bank), acc = String(o.acc || '').replace(/\s/g, '');
    if (!b) throw Object.assign(new Error('Chưa biết mã ngân hàng. Nhập mã BIN 6 số của ngân hàng (có trong app ngân hàng). ' + NOTE), { code: 'nganhang' });
    if (!/^[0-9A-Za-z]{4,19}$/.test(acc)) throw Object.assign(new Error('Số tài khoản không đúng'), { code: 'taikhoan' });
    const amount = o.amount === undefined || o.amount === null || o.amount === '' ? 0 : o.amount;
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > 9999999999999) throw Object.assign(new Error('Số tiền phải là số đồng nguyên'), { code: 'sotien' });
    const note = ascii(o.note);
    let s = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('38', tlv('00', 'A000000727') + tlv('01', tlv('00', b) + tlv('01', acc)) + tlv('02', 'QRIBFTTA')) + tlv('53', '704') + (amount ? tlv('54', String(amount)) : '') + tlv('58', 'VN') + (note ? tlv('62', tlv('08', note)) : '');
    s += '6304'; return s + crc16(s);
  }
  // Đọc ngược chuỗi EMVCo (để kiểm): { '00': '01', '38': { '00': …, '01': { '00': bin, '01': acc } }, … }
  function parse(s, nest) { const o = {}; let i = 0; while (i < s.length) { const id = s.slice(i, i + 2), n = +s.slice(i + 2, i + 4), v = s.slice(i + 4, i + 4 + n); if (!/^\d\d$/.test(id) || !(n >= 0) || v.length !== n) throw new Error('Chuỗi EMVCo hỏng'); o[id] = nest && (id === '38' || id === '62') ? parse(v, id === '38') : nest === true && id === '01' && /^00/.test(v) ? parse(v) : v; i += 4 + n; } return o; }
  const okCrc = s => s.length > 8 && s.slice(-8, -4) === '6304' && crc16(s.slice(0, -4)) === s.slice(-4).toUpperCase();

  const QR = { make, svg, draw, vietqr, crc16, bin, parse, okCrc, ascii, BANKS, NOTE };
  root.QR = QR;
  if (typeof module !== 'undefined' && module.exports) module.exports = QR;
})(typeof window === 'undefined' ? globalThis : window);
