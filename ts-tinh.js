// Sổ tích sản (vàng, sau này chứng chỉ quỹ): hàm tính thuần, không đụng màn hình hay kho lưu.
// Chạy trên trình duyệt (window.TsTinh) và Node (module.exports). Tiền là đồng nguyên (VND).
// Số lượng: slm = số nguyên 1/10.000 chỉ (1 chỉ = 10.000, cùng đơn vị cột Trọng lượng của Excel) để không lệch số thực.
// tl = trọng lượng như Excel (1/10.000 chỉ) nếu là số; mon = số món (nữ trang), tùy chọn.
// Món (khóa sothuchi.ts, mảng): { id, goc, nhom:'vang'|'ccq', chu, hieu, loai, ten, maGia, slm, ngayMua, tl, cong, giam, giaVang, tong,
//   ngayBan, tienBan, mucDich, chuaChac, ghiChu, tt:'giu'|'ban'|'tang', mon?, dong?, upd, at, del?, cha?, phieu? }
// Bảng giá: { maGia: { mua (tiệm mua lại, đ/chỉ), ban (tiệm bán ra, đ/chỉ), at, nguon } } — lãi/lỗ luôn theo giá tiệm mua lại.
(function (root) {
  const DV = 10000; // 1 chỉ = 10.000 đơn vị slm
  const int = v => { const n = Math.round(+v); return isFinite(n) ? n : 0; };
  const obj = x => Array.isArray(x) ? x[1] : x; // nhận cả [id, món] lẫn món
  // Mục giá tay của gia.js ({kieu:'gia', id 'gia-<MA>'}) nằm chung trong ts nhưng không phải món: mọi hàm tính bỏ qua (Gia.laGia nếu có).
  const laGia = x => { const G = root.Gia; return G && typeof G.laGia === 'function' ? G.laGia(x) : !!x && x.kieu === 'gia'; };
  const live = a => (a || []).map(obj).filter(x => x && !x.del && !laGia(x));
  // Số lượng (1/10.000 chỉ): ưu tiên slm; món chỉ có sl (số chỉ) thì đổi
  const slmOf = x => !x ? 0 : Number.isInteger(x.slm) ? x.slm : x.sl != null && isFinite(+x.sl) ? Math.round(+x.sl * DV) : 0;
  const slOf = x => slmOf(x) / DV;
  const tlOf = x => typeof (x && x.tl) === 'number' && isFinite(x.tl) && x.tl > 0 ? x.tl : 0;
  const ttOf = x => x.tt === 'ban' || x.tt === 'tang' ? x.tt : 'giu';

  // chia(tong, trongSo) → mảng đồng nguyên, Σ = tong đúng tới đồng. Phương pháp dư lớn nhất (như Chia.split 'phan'):
  // phần nguyên theo tỷ lệ, đồng lẻ phát cho phần dư lớn nhất, hòa thì món đứng trước nhận. Trọng số ≤ 0 không nhận gì.
  // Tất cả trọng số 0 thì chia đều. BigInt nên tong × trọng số không tràn. tong âm: chia |tong| rồi đổi dấu.
  function chia(tong, w) {
    const T = int(tong), n = (w || []).length; if (!n) return [];
    const neg = T < 0, A = BigInt(Math.abs(T));
    let W = (w || []).map(v => { const k = Math.round(+v * 1000); return BigInt(isFinite(k) && k > 0 ? k : 0); });
    if (W.every(v => v === 0n)) W = W.map(() => 1n);
    const S = W.reduce((a, b) => a + b, 0n), out = new Array(n), rem = [];
    let given = 0n;
    for (let i = 0; i < n; i++) { const p = A * W[i], q = p / S; out[i] = q; given += q; rem.push({ i, r: p % S }); }
    let left = A - given;
    rem.sort((a, b) => a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1);
    for (const x of rem) { if (left <= 0n) break; if (W[x.i] === 0n) continue; out[x.i] += 1n; left -= 1n; }
    return out.map(v => (neg ? -1 : 1) * Number(v));
  }

  // lamTron(soThuc[]) → đồng nguyên, Σ = round(Σ soThuc); món có phần lẻ lớn nhất nhận đồng thiếu (dùng khi nhập file có số lẻ)
  function lamTron(vals) {
    const v = (vals || []).map(x => +x || 0), T = Math.round(v.reduce((a, b) => a + b, 0)), f = v.map(Math.floor);
    let left = T - f.reduce((a, b) => a + b, 0);
    const ord = v.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
    for (const o of ord) { if (left <= 0) break; f[o.i] += 1; left--; }
    return f;
  }

  const newId = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'ts' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  // ----- giá vốn, giá trị, lãi/lỗ -----
  // vonCo = tổng tiền mua (có công); vonKhong = giá vàng không công (thiếu thì tổng − công)
  const vonCo = x => int(x.tong);
  const vonKhong = x => x.giaVang != null && x.giaVang !== '' && isFinite(+x.giaVang) ? int(x.giaVang) : int(x.tong) - int(x.cong);
  const giaOf = (x, gia) => { const g = gia && x && x.maGia && gia[x.maGia]; return g && isFinite(+g.mua) && +g.mua > 0 ? g : null; };
  // giaTri(món, bảng giá) → đồng (theo giá tiệm mua lại × số chỉ), null nếu chưa có giá
  const giaTri = (x, gia) => { const g = giaOf(x, gia); return g ? Math.round(+g.mua * slmOf(x) / DV) : null; };
  const pct = (a, b) => b ? a / b : null;
  // Giá mua lại tối thiểu mỗi chỉ để bán không lỗ: ceil(von × 10.000 / slm), làm tròn LÊN tới đồng (tính bằng BigInt, không lệch số thực)
  const hoaVonDe = (von, slm) => { if (!(slm > 0)) return null; const a = BigInt(int(von)) * BigInt(DV), b = BigInt(slm), q = a / b, r = a % b; return Number(q + (r > 0n ? 1n : 0n)); };

  // laiLo(món, bảng giá) → { tt, slm, von, vonKC, thu (tiền bán hoặc giá trị hôm nay), lai, laiKC, pct, pctKC, hoaVon, hoaVonKC, cach, giaMua, at, nguon, tamTinh }
  // Đang giữ: thu = giá trị hôm nay (null nếu chưa có giá → lai null). Đã bán: thu = tiền bán. Đã tặng: thu = 0, lai = −giá vốn (báo cáo để riêng mục Tặng).
  // hoaVon: giá mua lại/chỉ để hòa vốn có công; cach = giá mua lại hôm nay − hoaVon (âm: còn thiếu bấy nhiêu đ/chỉ).
  function laiLo(x, gia) {
    const tt = ttOf(x), slm = slmOf(x), von = vonCo(x), vonKC = vonKhong(x);
    const r = { tt, slm, von, vonKC, thu: null, lai: null, laiKC: null, pct: null, pctKC: null, hoaVon: hoaVonDe(von, slm), hoaVonKC: hoaVonDe(vonKC, slm), cach: null, giaMua: null, at: '', nguon: '', tamTinh: !!x.chuaChac };
    if (tt === 'tang') r.thu = 0;
    else if (tt === 'ban') r.thu = int(x.tienBan);
    else { const g = giaOf(x, gia); if (g) { r.giaMua = int(g.mua); r.at = g.at || ''; r.nguon = g.nguon || ''; r.thu = Math.round(+g.mua * slm / DV); if (r.hoaVon != null) r.cach = r.giaMua - r.hoaVon; } }
    if (r.thu != null) { r.lai = r.thu - von; r.laiKC = r.thu - vonKC; r.pct = pct(r.lai, von); r.pctKC = pct(r.laiKC, vonKC); }
    return r;
  }

  // ----- tách lô: bán X chỉ của một món -----
  // Chia các trường tiền và trọng lượng theo số chỉ bằng dư lớn nhất: phần bán + phần giữ = món gốc, tới đồng.
  // Nếu món gốc có giaVang + cong = tong thì mỗi phần giữ đúng đẳng thức đó.
  function tachTien(x, slmA) {
    const S = slmOf(x), w = [slmA, S - slmA], two = k => x[k] == null || x[k] === '' ? [x[k], x[k]] : chia(int(x[k]), w);
    const tong = two('tong'), cong = two('cong'), giam = two('giam');
    const ok = x.giaVang != null && x.giaVang !== '' && int(x.giaVang) + int(x.cong) === int(x.tong);
    const giaVang = ok ? [tong[0] - cong[0], tong[1] - cong[1]] : two('giaVang');
    const tl = tlOf(x) ? chia(Math.round(tlOf(x)), w) : [x.tl, x.tl];
    const mon = Number.isInteger(x.mon) && x.mon > 1 ? chia(x.mon, w) : [x.mon, x.mon];
    return [0, 1].map(i => ({ tong: tong[i], cong: cong[i], giam: giam[i], giaVang: giaVang[i], tl: tl[i], ...(x.mon == null ? {} : { mon: mon[i] }) }));
  }

  // tachLo(món, slmBan, o) → { a: phần tách ra (id mới, cha = id gốc), b: phần còn lại (giữ id gốc) } hoặc { err }
  // Không đổi trạng thái; dùng ban() để ghi bán. o: { id, now }
  function tachLo(x, slmA, o) {
    o = o || {}; const S = slmOf(x), A = int(slmA);
    if (!x || x.del || laGia(x)) return { err: 'khong-co' };
    if (!(A > 0)) return { err: 'so-luong' };
    if (A >= S) return { err: 'qua-so-luong' };
    const now = o.now || Date.now(), [p, q] = tachTien(x, A);
    const a = { ...x, ...p, id: o.id || newId(), slm: A, cha: x.id, upd: now, at: now }, b = { ...x, ...q, slm: S - A, upd: now };
    delete a.sl; delete b.sl; delete a.phieu; delete b.phieu; delete a.dong; // phần tách ra không còn là dòng Excel
    for (const y of [a, b]) if (y.mon === 0) delete y.mon;
    return { a, b };
  }

  // ban(món, { slm?, ngay, tien, mucDich, tang?, phieu? }, o) → { ban: món đã bán, giu: phần còn giữ | null, err? }
  // slm thiếu hoặc ≥ số chỉ của món → bán cả món. tang: true (hoặc mucDich 'Tặng') → tt 'tang', tiền bán 0.
  function ban(x, b, o) {
    b = b || {}; o = o || {};
    if (!x || x.del || laGia(x)) return { err: 'khong-co' };
    if (ttOf(x) !== 'giu') return { err: 'da-ban' };
    const S = slmOf(x), A = b.slm == null ? S : int(b.slm), tang = !!b.tang || b.mucDich === 'Tặng';
    if (!(A > 0)) return { err: 'so-luong' };
    if (A > S) return { err: 'qua-so-luong' };
    const tien = tang ? 0 : int(b.tien); if (!tang && !(tien >= 0)) return { err: 'tien' };
    const now = o.now || Date.now();
    const mark = y => ({ ...y, tt: tang ? 'tang' : 'ban', ngayBan: b.ngay || '', tienBan: tien, mucDich: tang ? 'Tặng' : (b.mucDich || 'Bán'), ...(b.phieu ? { phieu: b.phieu } : {}), upd: now });
    if (A === S) return { ban: mark({ ...x }), giu: null };
    const t = tachLo(x, A, o); if (t.err) return t;
    return { ban: mark(t.a), giu: t.b };
  }

  // chiaPhieu(món[], tien, { theo: 'tl'|'sl', nhap?: {id: đồng}, ngay, mucDich, phieu, now }) → { mon: món đã bán[], chia: {id: đồng}, lech, err? }
  // Một phiếu bán nhiều món: chia tổng tiền theo trọng lượng (mặc định; món thiếu trọng lượng dùng slm) hoặc theo số chỉ.
  // nhap: tiền nhập tay cho từng món, món còn trống chia phần còn lại theo trọng lượng. lech ≠ 0 thì không cho lưu.
  function chiaPhieu(ds, tien, o) {
    o = o || {}; const L = (ds || []).filter(x => x && !x.del && !laGia(x)), T = int(tien), out = {};
    if (!L.length) return { mon: [], chia: out, lech: T, err: 'khong-co' };
    if (L.some(x => ttOf(x) !== 'giu')) return { mon: [], chia: out, lech: T, err: 'da-ban' };
    if (!(T >= 0)) return { mon: [], chia: out, lech: T, err: 'tien' };
    const nhap = o.nhap || {}, blank = v => v == null || v === '' || !isFinite(+v);
    const w = x => o.theo === 'sl' ? slmOf(x) : (tlOf(x) || slmOf(x));
    let s = 0; const free = [];
    for (const x of L) if (blank(nhap[x.id])) free.push(x); else { out[x.id] = Math.max(0, int(nhap[x.id])); s += out[x.id]; }
    const left = T - s;
    if (left < 0 || (!free.length && left)) return { mon: [], chia: out, lech: left, err: 'lech' };
    chia(left, free.map(w)).forEach((v, i) => { out[free[i].id] = v; });
    const now = o.now || Date.now(), phieu = o.phieu || newId();
    const mon = L.map(x => ({ ...x, tt: 'ban', ngayBan: o.ngay || '', tienBan: out[x.id], mucDich: o.mucDich || 'Bán', phieu, upd: now }));
    return { mon, chia: out, lech: 0, phieu };
  }

  // ----- báo cáo -----
  const O = () => ({ n: 0, slm: 0, von: 0, vonKC: 0, cong: 0, giaTri: 0, coGia: 0, thieuGia: 0, vonCoGia: 0, vonKCCoGia: 0, chuaChac: 0, vonChuaChac: 0 });
  // Cộng một món đang giữ vào nhóm. Lãi chỉ tính trên các món đã có giá (thieuGia đếm món chưa có giá).
  function addGiu(g, x, gia) {
    const v = giaTri(x, gia); g.n++; g.slm += slmOf(x); g.von += vonCo(x); g.vonKC += vonKhong(x); g.cong += int(x.cong);
    if (x.chuaChac) { g.chuaChac++; g.vonChuaChac += vonCo(x); }
    if (v == null) g.thieuGia++; else { g.coGia++; g.giaTri += v; g.vonCoGia += vonCo(x); g.vonKCCoGia += vonKhong(x); }
  }
  const xongGiu = g => { g.sl = g.slm / DV; g.lai = g.coGia ? g.giaTri - g.vonCoGia : null; g.laiKC = g.coGia ? g.giaTri - g.vonKCCoGia : null; g.pct = g.lai == null ? null : pct(g.lai, g.vonCoGia); g.pctKC = g.laiKC == null ? null : pct(g.laiKC, g.vonKCCoGia); g.hoaVon = hoaVonDe(g.von, g.slm); return g; };

  // dangGiu(ts, gia, theo, loc) → { [khóa]: nhóm } ; theo: 'chu' | 'maGia' | 'loai' | 'hieu' | 'nhom' | hàm(món) ; loc: hàm lọc thêm (vd chỉ của Tôi)
  function dangGiu(ts, gia, theo, loc) {
    const k = typeof theo === 'function' ? theo : x => x[theo || 'chu'] || '', out = {};
    for (const x of live(ts)) { if (ttOf(x) !== 'giu' || (loc && !loc(x))) continue; const key = k(x); addGiu(out[key] = out[key] || O(), x, gia); }
    for (const g of Object.values(out)) xongGiu(g);
    return out;
  }
  // tongGiu(ts, gia, loc) → một nhóm tổng các món đang giữ
  function tongGiu(ts, gia, loc) { const g = O(); for (const x of live(ts)) if (ttOf(x) === 'giu' && (!loc || loc(x))) addGiu(g, x, gia); return xongGiu(g); }

  // daBan(ts, theo, loc, kieu) → { [khóa]: { n, slm, sl, von, vonKC, tien, lai, laiKC, pct, pctKC } }
  // kieu: 'ban' (mặc định: chỉ món đã bán, KHÔNG gồm tặng) | 'tang' (chỉ món đã tặng: tien 0, lai = −giá vốn) | 'excel' (gộp cả hai như sheet BaoCao)
  // theo: 'nam' (năm bán; '' khi không có ngày — màn hình ghi "Không có ngày bán") | 'mucDich' | 'chu' | 'maGia' | hàm(món)
  function daBan(ts, theo, loc, kieu) {
    const k = typeof theo === 'function' ? theo : theo === 'nam' || !theo ? x => (x.ngayBan || '').slice(0, 4) : x => x[theo] || '', out = {};
    const lay = tt => kieu === 'tang' ? tt === 'tang' : kieu === 'excel' ? tt !== 'giu' : tt === 'ban';
    for (const x of live(ts)) {
      const tt = ttOf(x); if (!lay(tt) || (loc && !loc(x))) continue;
      const key = k(x), g = out[key] = out[key] || { n: 0, slm: 0, von: 0, vonKC: 0, tien: 0 };
      g.n++; g.slm += slmOf(x); g.von += vonCo(x); g.vonKC += vonKhong(x); if (tt === 'ban') g.tien += int(x.tienBan);
    }
    for (const g of Object.values(out)) { g.sl = g.slm / DV; g.lai = g.tien - g.von; g.laiKC = g.tien - g.vonKC; g.pct = pct(g.lai, g.von); g.pctKC = pct(g.laiKC, g.vonKC); }
    return out;
  }
  const daTang = (ts, theo, loc) => daBan(ts, theo, loc, 'tang');

  // chuaChac(ts, loc) → { n, tong, von, vonTong, pct (tỷ lệ giá vốn ước tính) } trên mọi món chưa xóa
  function chuaChac(ts, loc) {
    const L = live(ts).filter(x => !loc || loc(x)), C = L.filter(x => x.chuaChac), von = C.reduce((s, x) => s + vonCo(x), 0), all = L.reduce((s, x) => s + vonCo(x), 0);
    return { n: C.length, tong: L.length, von, vonTong: all, pct: pct(von, all) };
  }

  // dinhGia(ts, gia, loc) → { mon: [{ id, ...laiLo }], tong: nhóm tổng, thieu: [maGia chưa có giá], cu: [maGia có giá cũ hơn 2 ngày so với homNay] }
  function dinhGia(ts, gia, loc, homNay) {
    const L = live(ts).filter(x => ttOf(x) === 'giu' && (!loc || loc(x))), thieu = new Set(), cu = new Set();
    const today = homNay || new Date().toISOString().slice(0, 10), old = at => { const d = String(at || '').slice(0, 10); return d && (Date.parse(today) - Date.parse(d)) / 864e5 > 2; };
    const mon = L.map(x => { const g = giaOf(x, gia); if (!g) thieu.add(x.maGia || ''); else if (old(g.at)) cu.add(x.maGia); return { id: x.id, ...laiLo(x, gia) }; });
    return { mon, tong: tongGiu(L, gia), thieu: [...thieu], cu: [...cu] };
  }

  // baoCao(ts, gia, o) → { giu, daBan (không gồm tặng), daTang, kieuExcel (gộp tặng như sheet BaoCao), chuaChac }. o.loc: lọc món (vd x => x.nhom === 'vang')
  function baoCao(ts, gia, o) {
    o = o || {}; const loc = o.loc;
    return {
      giu: { tong: tongGiu(ts, gia, loc), theoChu: dangGiu(ts, gia, 'chu', loc), theoMaGia: dangGiu(ts, gia, 'maGia', loc), theoLoai: dangGiu(ts, gia, 'loai', loc) },
      daBan: { theoNam: daBan(ts, 'nam', loc), theoMucDich: daBan(ts, 'mucDich', loc), tong: daBan(ts, () => '', loc)[''] || null },
      daTang: { theoNam: daTang(ts, 'nam', loc), tong: daTang(ts, () => '', loc)[''] || null },
      kieuExcel: { theoNam: daBan(ts, 'nam', loc, 'excel'), theoMucDich: daBan(ts, 'mucDich', loc, 'excel'), tong: daBan(ts, () => '', loc, 'excel')[''] || null },
      chuaChac: chuaChac(ts, loc)
    };
  }

  const api = { chia, lamTron, slmOf, slOf, tlOf, ttOf, vonCo, vonKhong, giaTri, laiLo, hoaVonDe, tachLo, ban, chiaPhieu, dangGiu, tongGiu, daBan, daTang, chuaChac, dinhGia, baoCao, live, laGia, newId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TsTinh = api;
})(typeof window !== 'undefined' ? window : globalThis);
