// Nhập Sổ vàng từ Excel (sheet GiaoDich, cột A–R) vào sothuchi.ts. Hàm thuần: nhận hàng thô (mảng các mảng, như Statement.sheetRows),
// trả bản xem trước { moi, trung, loi, canh, tong } cho màn xác nhận. Không đụng kho lưu; gop() trả mảng mới để màn hình tự lưu.
// Chạy trên trình duyệt (window.TsNhap, cần ts-tinh.js nạp trước) và Node (module.exports).
(function (root) {
  const T = root.TsTinh || (typeof require === 'function' ? require('./ts-tinh.js') : null);
  const pad = n => String(n).padStart(2, '0');

  // Cột A–R của GiaoDich. Có dòng tiêu đề thì dò theo tên cột (đổi thứ tự cột vẫn đúng), không có thì theo vị trí.
  const COLS = [
    ['goc', /^ma$/], ['chu', /^chu so huu/], ['hieu', /^thuong hieu/], ['loai', /^loai$/], ['ten', /^ten hang/], ['maGia', /^ma gia/],
    ['sl', /^so luong/], ['ngayMua', /^ngay mua/], ['tl', /^trong luong/], ['cong', /^tien cong/], ['giam', /^giam cong/], ['giaVang', /^gia vang/],
    ['tong', /^tong tien/], ['ngayBan', /^ngay ban/], ['tienBan', /^tien ban/], ['mucDich', /^muc dich/], ['chuaChac', /^chua chac/], ['ghiChu', /^ghi chu/]
  ];
  const MON_COL = /^so mon/, MON_POS = 25; // cột Z "Số món" (nữ trang), tùy chọn
  const DV = 10000; // slm: 1/10.000 chỉ
  const TT_COL = /^trang thai/; // cột S (công thức) chỉ để đối chiếu
  // Chủ sở hữu trong file → trong sổ. "Bạn" trong Excel là chính người dùng.
  const CHU = { 'bạn': 'Tôi', 'ban': 'Tôi', 'tôi': 'Tôi', 'toi': 'Tôi', 'mẹ': 'Mẹ', 'me': 'Mẹ' };
  const MUC = { 'ban': 'Bán', 'mua dat': 'Mua đất', 'tang': 'Tặng', 'doi': 'Đổi' };

  const strip = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
  const text = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
  const empty = v => v == null || (typeof v === 'string' && !v.trim());

  // Số: số thật, hoặc chuỗi "1.234.567", "13,5", "1,234,567", "12.5"
  function so(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (empty(v)) return null;
    let s = String(v).replace(/[đ₫\s]|vnd/gi, '');
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN;
  }
  // Ngày → 'YYYY-MM-DD' | '' | null (sai). Nhận chuỗi ISO, dd/mm/yyyy, Date, số ngày Excel.
  function ngay(v) {
    if (empty(v)) return '';
    const ok = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return y > 1900 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null; };
    if (v instanceof Date) return isNaN(v) ? null : ok(v.getFullYear(), v.getMonth() + 1, v.getDate());
    if (typeof v === 'number') { if (!(v > 0 && v < 2958466)) return null; const d = new Date(Math.round((v - 25569) * 864e5)); return ok(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
    const s = String(v).trim(); let m;
    if (m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)) return ok(+m[1], +m[2], +m[3]);
    if (m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/.exec(s)) return ok(+m[3], +m[2], +m[1]);
    return null;
  }
  // Mã ổn định theo nội dung dòng (FNV-1a 32 bit) + số thứ tự khi có dòng giống hệt
  function bam(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
  // Dấu nhận trùng (BA mục 4.5, thêm mã giá và tên): mã gốc, chủ, mã giá, tên, ngày mua, số chỉ, tổng tiền. Chỉ dùng khi không khớp id.
  const dau = x => [x.goc, x.chu, x.maGia, x.ten, x.ngayMua, T.slmOf(x), Math.round(+x.tong || 0)].join('|');

  function cot(head) {
    const H = (head || []).map(strip), map = {};
    for (const [k, re] of COLS) { const i = H.findIndex(h => re.test(h)); if (i >= 0) map[k] = i; }
    const tt = H.findIndex(h => TT_COL.test(h)); if (tt >= 0) map.ttFile = tt;
    const mon = H.findIndex(h => MON_COL.test(h)); if (mon >= 0) map.mon = mon;
    return Object.keys(map).length >= 10 ? map : null;
  }

  // doc(rows, o) → { ds: [{ r (số dòng Excel), x (món thô, tiền còn số thực), loi: [], canh: [] }], map }
  function doc(rows, o) {
    o = o || {}; const R = (rows || []).filter(r => Array.isArray(r));
    let start = 0, map = null;
    for (let i = 0; i < Math.min(R.length, 5); i++) { const m = cot(R[i]); if (m) { map = m; start = i + 1; break; } }
    if (!map) { map = {}; COLS.forEach(([k], i) => { map[k] = i; }); map.mon = MON_POS; }
    const ds = [];
    for (let i = start; i < R.length; i++) {
      const r = R[i], g = k => map[k] == null ? null : r[map[k]];
      if (COLS.every(([k]) => empty(g(k)))) continue; // dòng trống
      const loi = [], canh = [], row = (o.dongDau || 1) + i;
      const num = (k, ten, bat) => { const v = so(g(k)); if (Number.isNaN(v)) { loi.push(`${ten} không phải số`); return null; } if (v == null && bat) loi.push(`Thiếu ${ten.toLowerCase()}`); return v; };
      const day = (k, ten) => { const v = ngay(g(k)); if (v === null) { loi.push(`${ten} sai`); return ''; } return v; };
      const chuRaw = text(g('chu')), chu = CHU[chuRaw.toLowerCase()] || CHU[strip(chuRaw)] || chuRaw;
      const sl = num('sl', 'Số lượng', true), mdRaw = text(g('mucDich')), md = MUC[strip(mdRaw)] || mdRaw;
      const x = {
        goc: text(g('goc')), chu, hieu: text(g('hieu')), loai: text(g('loai')), ten: text(g('ten')), maGia: text(g('maGia')),
        slm: sl == null ? 0 : Math.round(sl * DV), ngayMua: day('ngayMua', 'Ngày mua'),
        tl: (() => { const v = g('tl'); if (empty(v)) return ''; const n = so(v); return Number.isNaN(n) || n == null ? text(v) : n; })(),
        cong: num('cong', 'Tiền công') || 0, giam: num('giam', 'Giảm công') || 0, giaVang: num('giaVang', 'Giá vàng'), tong: num('tong', 'Tổng tiền mua', true),
        ngayBan: day('ngayBan', 'Ngày bán'), tienBan: num('tienBan', 'Tiền bán'), mucDich: md,
        chuaChac: /^(co|x|yes|true|1|chua chac)$/.test(strip(g('chuaChac'))), ghiChu: text(g('ghiChu'))
      };
      if (!chu) loi.push('Thiếu chủ sở hữu');
      if (sl != null && !(x.slm > 0)) loi.push('Số lượng phải lớn hơn 0');
      if (sl != null && Math.abs(sl * DV - x.slm) > 1e-6) canh.push('Số lượng lẻ quá 4 chữ số, đã làm tròn');
      if (typeof x.tl === 'number' && x.slm > 0 && x.tl !== x.slm) canh.push('Trọng lượng khác số chỉ × 10.000');
      const monRaw = map.mon == null ? null : so(r[map.mon]);
      if (monRaw != null && !Number.isNaN(monRaw)) { if (Number.isInteger(monRaw) && monRaw > 0) x.mon = monRaw; else canh.push(`Số món ${monRaw} không phải số nguyên dương, bỏ qua`); }
      if (x.tong != null && x.tong < 0) loi.push('Tổng tiền mua âm');
      if (x.tienBan != null && x.tienBan < 0) loi.push('Tiền bán âm');
      // Trạng thái rõ ràng: Tặng → tang; có ngày bán hoặc tiền bán → ban; còn lại giu
      x.tt = strip(md) === 'tang' ? 'tang' : x.ngayBan || x.tienBan != null ? 'ban' : 'giu';
      if (x.tt === 'tang') x.tienBan = 0;
      if (x.tt === 'ban' && !x.mucDich) x.mucDich = 'Bán';
      if (x.tt === 'giu' && x.mucDich) canh.push(`Có mục đích "${x.mucDich}" nhưng chưa có ngày bán, tiền bán`);
      if (x.tt === 'ban' && x.tienBan == null) canh.push('Đã bán nhưng thiếu tiền bán');
      if (x.tt === 'ban' && !x.ngayBan) canh.push('Đã bán nhưng thiếu ngày bán');
      if (x.tt === 'tang' && !x.ngayBan) canh.push('Đã tặng, không có ngày');
      if (x.ngayBan && x.ngayMua && x.ngayBan < x.ngayMua) canh.push('Ngày bán trước ngày mua' + (x.chuaChac ? ' (đã ghi Chưa chắc)' : ''));
      if (x.cong < 0) canh.push('Tiền công âm (giảm công lớn hơn công), vẫn nhập');
      if (x.giaVang != null && x.tong != null && Math.abs(x.giaVang + x.cong - x.tong) >= 0.5) canh.push('Giá vàng + tiền công khác tổng tiền mua');
      const ttFile = map.ttFile == null ? '' : strip(r[map.ttFile]);
      if (ttFile && (ttFile === 'dang giu') !== (x.tt === 'giu')) canh.push('Trạng thái khác cột Trạng thái của file');
      ds.push({ r: row, x, loi, canh });
    }
    return { ds, map };
  }

  // Làm tròn tới đồng theo nhóm tổng gốc (PM: lô trước khi tách, một phiếu bán), Σ nhóm giữ đúng round(Σ số thực).
  // Tiền mua: nhóm theo (mã gốc, ngày mua, mã giá). Tiền bán: nhóm theo phiếu (ghi chú "Chia tổng N") hoặc (ngày bán, thương hiệu).
  const phieuOf = x => { const m = /chia t[oổ]ng\s*([\d.,]+)/i.exec(x.ghiChu || ''); return m ? { key: `${x.ngayBan}|${m[1]}`, tong: so(m[1].replace(/[.,]$/, '')) } : null; };
  function tron(ds) {
    const by = (f, keys) => { const g = new Map(); for (const d of ds) { const k = f(d.x); if (k == null) continue; (g.get(k) || g.set(k, []).get(k)).push(d); } for (const L of g.values()) for (const k of keys) { const v = L.map(d => d.x[k]); if (v.every(n => n == null || Number.isInteger(n))) continue; const r = T.lamTron(v.map(n => n || 0)); L.forEach((d, i) => { if (d.x[k] != null) d.x[k] = r[i]; }); } };
    by(x => `${x.goc}|${x.ngayMua}|${x.maGia}`, ['tong', 'cong', 'giam', 'giaVang']);
    by(x => x.tt !== 'ban' ? null : (phieuOf(x) || {}).key || `${x.ngayBan}|${x.hieu}`, ['tienBan']);
    for (const d of ds) for (const k of ['tong', 'cong', 'giam', 'giaVang', 'tienBan']) if (d.x[k] != null && !Number.isInteger(d.x[k])) d.x[k] = Math.round(d.x[k]);
  }

  // xem(rows, ts, o) → { moi, trung, daXoa, loi, canh, tong } — bản xem trước.
  // ts: sổ hiện có (mảng món hoặc [id, món], gồm cả mục del); o: { now, nhom ('vang'), dongDau (số dòng Excel của rows[0], mặc định 1), xoa (id đã xóa) }
  // moi: món sẽ thêm; trung: [{ r, x, id (món có sẵn) }]; daXoa: [{ r, x, id }] món đã xóa trước đây (không tự thêm lại; khoiPhuc() nếu người dùng chọn); loi: [{ r, loi[], tho }] (không nhập); canh: [{ r, canh[] }] (vẫn nhập)
  function xem(rows, ts, o) {
    o = o || {}; const now = o.now || Date.now(), { ds } = doc(rows, o), ok = ds.filter(d => !d.loi.length);
    tron(ok);
    // Mã ổn định: nhom + mã gốc + băm nội dung cả dòng; dòng giống hệt nhau (cùng nội dung) thêm -2, -3 theo thứ tự trong file.
    // Không dùng số dòng trong id để chèn/xếp lại dòng trong Excel không đổi id; số dòng lưu ở trường dong.
    const seen = new Map();
    for (const d of ok) {
      const x = d.x, base = `${o.nhom || 'vang'}-${x.goc || 'x'}-${bam([x.chu, x.hieu, x.loai, x.ten, x.maGia, x.slm, x.ngayMua, x.tl, x.cong, x.giam, x.giaVang, x.tong, x.ngayBan, x.tienBan, x.mucDich, x.mon].join('|'))}`;
      const k = (seen.get(base) || 0) + 1; seen.set(base, k);
      x.id = k > 1 ? `${base}-${k}` : base;
    }
    // Phiếu bán gộp: các dòng ghi "Chia tổng N" cùng ngày bán nhận cùng mã phiếu; Σ tiền bán phải bằng N
    const phieu = new Map();
    for (const d of ok) { const p = d.x.tt === 'ban' && phieuOf(d.x); if (!p) continue; const g = phieu.get(p.key) || { key: p.key, ngay: d.x.ngayBan, tong: p.tong, n: 0, sum: 0, ds: [] }; g.n++; g.sum += d.x.tienBan || 0; g.ds.push(d); phieu.set(p.key, g); }
    for (const g of phieu.values()) { const id = `phieu-${bam(g.key)}`; g.id = id; g.khop = g.sum === g.tong; for (const d of g.ds) { d.x.phieu = id; if (!g.khop) d.canh.push(`Phiếu bán ${g.ngay}: tổng các dòng ${g.sum} khác ${g.tong}`); } }
    // Trùng với sổ hiện có, ghép MỘT-MỘT (mỗi món trong sổ chỉ ghép được một dòng):
    // (1) cùng id (kể cả món đã tách lô: phần còn giữ giữ id gốc); (2) dòng còn lại: cùng dấu với một món chưa ghép.
    // File có 2 dòng giống hệt mà sổ có 1 → 1 món mới. Không gộp hai món trông giống nhau.
    // Món đã xóa (dấu xóa thắng, chủ app chốt): dòng khớp món đã xóa KHÔNG vào moi mà vào daXoa; chỉ khôi phục khi người dùng chọn (khoiPhuc).
    // Nguồn dấu xóa: mục có del trong ts (món hoặc [id, món]), và o.xoa (mảng/Set id dấu xóa không còn nội dung).
    const ent = (ts || []).map(e => Array.isArray(e) ? { id: e[0], x: e[1] || {} } : { id: e && e.id, x: e || {} }).filter(e => e.id != null && !T.laGia(e.x) && e.x.kieu !== 'gia'); // bỏ mục giá tay (gia.js)
    const cur = ent.filter(e => !e.x.del && !e.x.cha).map(e => ({ ...e.x, id: e.id }));
    const gone = ent.filter(e => e.x.del).map(e => ({ ...e.x, id: e.id }));
    for (const id of o.xoa || []) if (!gone.some(g => g.id === id) && !cur.some(c => c.id === id)) gone.push({ id });
    const used = new Set(), match = new Map(), xoa = new Map();
    const byId = (L, M) => { const m = new Map(L.map(x => [x.id, x])); for (const d of ok) if (!match.has(d) && !xoa.has(d) && m.has(d.x.id) && !used.has(d.x.id)) { M.set(d, d.x.id); used.add(d.x.id); } };
    const byDau = (L, M) => { const pool = new Map(); for (const x of L) if (!used.has(x.id) && x.slm != null) { const k = dau(x); (pool.get(k) || pool.set(k, []).get(k)).push(x.id); } for (const d of ok) if (!match.has(d) && !xoa.has(d)) { const q = pool.get(dau(d.x)); if (q && q.length) { const id = q.shift(); M.set(d, id); used.add(id); } } };
    byId(cur, match); byId(gone, xoa); byDau(cur, match); byDau(gone, xoa);
    const moi = [], trung = [], daXoa = [];
    for (const d of ok) {
      const x = d.x;
      const item = { id: x.id, goc: x.goc, nhom: o.nhom || 'vang', chu: x.chu, hieu: x.hieu, loai: x.loai, ten: x.ten, maGia: x.maGia, slm: x.slm, ngayMua: x.ngayMua, tl: x.tl,
        cong: x.cong || 0, giam: x.giam || 0, giaVang: x.giaVang == null ? (x.tong || 0) - (x.cong || 0) : x.giaVang, tong: x.tong || 0,
        ngayBan: x.ngayBan || '', tienBan: x.tienBan || 0, mucDich: x.tt === 'giu' ? '' : x.mucDich, chuaChac: !!x.chuaChac, ghiChu: x.ghiChu, tt: x.tt, ...(x.mon ? { mon: x.mon } : {}), ...(x.phieu ? { phieu: x.phieu } : {}), dong: d.r, nguon: 'excel', upd: now, at: now };
      if (match.has(d)) trung.push({ r: d.r, x: item, id: match.get(d) }); else if (xoa.has(d)) daXoa.push({ r: d.r, x: { ...item, id: xoa.get(d) }, id: xoa.get(d) }); else moi.push(item);
    }
    const loi = ds.filter(d => d.loi.length).map(d => ({ r: d.r, loi: d.loi, ten: d.x.ten, goc: d.x.goc }));
    const canh = ds.filter(d => d.canh.length && !d.loi.length).map(d => ({ r: d.r, canh: d.canh, ten: d.x.ten, goc: d.x.goc }));
    // Bảng đối chiếu cho màn xác nhận (tính trên các dòng đọc được của file, không phụ thuộc trùng hay mới)
    const all = [...moi, ...trung.map(t => t.x), ...daXoa.map(t => t.x)], R = T.baoCao(all, null);
    const giuChu = {}; for (const [c, g] of Object.entries(R.giu.theoChu)) giuChu[c] = { n: g.n, slm: g.slm, sl: g.sl, von: g.von, vonKC: g.vonKC };
    const pick = o2 => { const r = {}; for (const [k, g] of Object.entries(o2)) r[k] = { n: g.n, slm: g.slm, sl: g.sl, von: g.von, vonKC: g.vonKC, tien: g.tien, lai: g.lai, laiKC: g.laiKC }; return r; };
    const tong = {
      dong: ds.length, doc: ok.length, moi: moi.length, trung: trung.length, loi: loi.length, canh: canh.length,
      chuaChac: all.filter(x => x.chuaChac).length,
      giu: { n: R.giu.tong.n, slm: R.giu.tong.slm, sl: R.giu.tong.sl, von: R.giu.tong.von, theoChu: giuChu },
      daTang: { n: R.daTang.tong ? R.daTang.tong.n : 0, slm: R.daTang.tong ? R.daTang.tong.slm : 0, sl: R.daTang.tong ? R.daTang.tong.sl : 0, von: R.daTang.tong ? R.daTang.tong.von : 0, theoNam: pick(R.daTang.theoNam) },
      daBan: { n: R.daBan.tong ? R.daBan.tong.n : 0, slm: R.daBan.tong ? R.daBan.tong.slm : 0, sl: R.daBan.tong ? R.daBan.tong.sl : 0, von: R.daBan.tong ? R.daBan.tong.von : 0, tien: R.daBan.tong ? R.daBan.tong.tien : 0, theoNam: pick(R.daBan.theoNam), theoMucDich: pick(R.daBan.theoMucDich) },
      phieu: [...phieu.values()].map(g => ({ id: g.id, ngay: g.ngay, n: g.n, tong: g.tong, cong: g.sum, khop: g.khop })),
      daXoa: daXoa.length, daXoaText: daXoa.length ? `Đã xóa trước đây — ${daXoa.length} món` : '',
      thongBao: !ds.length ? 'Không đọc được dòng nào' : !moi.length && !loi.length ? 'Không có gì mới' : `${moi.length} món mới` + (trung.length ? `, ${trung.length} món đã có` : '') + (loi.length ? `, ${loi.length} dòng lỗi` : '')
    };
    return { moi, trung, daXoa, loi, canh, tong };
  }

  // gop(ts, moi) → mảng mới = ts + moi (bỏ món mới trùng mã). Không sửa ts. Ghi nhớ mã đợt nhập để hoàn tác cả đợt.
  // Món mới trùng id với một mục đã xóa (chỉ xảy ra khi khôi phục) thay mục xóa đó tại chỗ.
  function gop(ts, moi, dot) {
    const cur = (ts || []).slice(), idOf = e => Array.isArray(e) ? e[0] : e && e.id, ob = e => Array.isArray(e) ? e[1] || {} : e || {};
    const ids = new Set(cur.filter(e => !ob(e).del).map(idOf)), at = new Map(cur.map((e, i) => [idOf(e), i])), add = [];
    for (const x0 of moi || []) {
      if (ids.has(x0.id)) continue; const x = dot ? { ...x0, dot } : x0; ids.add(x.id);
      if (at.has(x.id)) { const i = at.get(x.id); cur[i] = Array.isArray(cur[i]) ? [x.id, x] : x; } else add.push(x);
    }
    return cur.concat(add);
  }

  // khoiPhuc(daXoa, now) → món để gop(): bỏ del, upd/at mới (bằng now, mặc định Date.now()) để thắng dấu xóa khi đồng bộ.
  // Chỉ gọi khi người dùng chọn "Khôi phục" trên màn xác nhận.
  function khoiPhuc(ds, now) {
    const t = now || Date.now();
    return (ds || []).map(d => { const x = { ...(d && d.x ? d.x : d), upd: t, at: t, khoiPhuc: t }; delete x.del; return x; });
  }

  // bangGia(rows) → { maGia: { mua, ban, at, nguon } } từ sheet BangGia (A mã giá, D mua vào, E bán ra, F ngày giá, G nguồn)
  function bangGia(rows) {
    const out = {}, R = (rows || []).filter(r => Array.isArray(r));
    for (const r of R) {
      const k = text(r[0]); if (!k || /^ma gia$/.test(strip(k))) continue;
      const mua = so(r[3]), ban = so(r[4]);
      if (!(mua > 0) && !(ban > 0)) continue;
      out[k] = { mua: mua > 0 ? Math.round(mua) : null, ban: ban > 0 ? Math.round(ban) : null, at: ngay(r[5]) || '', nguon: text(r[6]), tay: true };
    }
    return out;
  }

  const api = { xem, gop, khoiPhuc, bangGia, doc, so, ngay, dau, CHU, MUC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TsNhap = api;
})(typeof window !== 'undefined' ? window : globalThis);
