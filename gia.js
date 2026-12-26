// Giá vàng cho màn Vàng (window.Gia). Giá tự động đọc từ GET /gia của Worker đồng bộ (cùng địa chỉ, dong-bo-cau-hinh.js);
// chưa có Worker thì chỉ dùng giá tay, không báo lỗi. Bản giá tự động cuối cùng lưu ở localStorage 'sothuchi.gia':
// không nằm trong KEYS, không đồng bộ, không vào bản sao (giá công khai, lấy lại được). Không gửi gì của người dùng lên mạng.
// Worker cào giá mỗi ngày 1 lần (9:30 sáng giờ VN), nên app chỉ hỏi /gia tối đa 3 giờ một lần (qua ngày mới thì 15 phút).
// Giá tay là dữ liệu của người dùng nên nằm trong sothuchi.ts (đồng bộ, sao lưu): mỗi mã một mục id 'gia-<MA>':
//   { kieu: 'gia', nhom: 'vang', maGia, mua, ban (đồng/chỉ), ngayGia 'YYYY-MM-DD', nguon, tuDong?: 1, slm: 1, tong: 0 }
//   slm: 1 chỉ để qua được kiểm tra của tsBody (slm > 0); mục kieu 'gia' KHÔNG phải món vàng: hàm tính phải bỏ qua (Gia.laGia / Gia.boGia).
//   Giá tay thắng giá tự động cho tới khi người dùng bấm "Dùng giá tự động" (tuDong: 1). Sửa giá tay lần nữa thì tay() tạo mục mới không có tuDong.
// Bảng trả về (Gia.layBang) cùng dạng ts-tinh.js dùng: { MA: { mua, ban, at 'YYYY-MM-DD', nguon, tay, luc?, cu, tu? } }.
(function (root) {
  const K = 'sothuchi.gia', NGAY = 864e5, GIO = 36e5;
  const NHIP = 3 * GIO, NHIP_NGAY = 15 * 60e3, CHO = 10000, CU = 2; // giá cũ hơn 2 ngày thì nhắc
  // Mã giá của sổ. tu: Worker có cào mã này. HT-24K (Huy Thanh) không có nguồn công khai: luôn nhập tay.
  const MA = [
    { ma: 'SJC-MIENG', ten: 'SJC miếng', tu: 1 }, { ma: 'SJC-NHAN', ten: 'SJC nhẫn 99,99', tu: 1 }, { ma: 'DOJI-NHAN', ten: 'DOJI nhẫn tròn 9999', tu: 1 },
    { ma: 'PNJ-NHAN', ten: 'PNJ nhẫn trơn 999.9', tu: 1 }, { ma: 'BTMH-24K', ten: 'Bảo Tín Mạnh Hải Kim Gia Bảo 24K', tu: 1 }, { ma: 'HT-24K', ten: 'Huy Thanh 24K', tu: 0 },
  ];
  const okMa = s => typeof s === 'string' && /^[A-Z0-9][A-Z0-9-]{1,23}$/.test(s);
  const okTien = v => Number.isSafeInteger(v) && v > 0 && v < 1e10;
  const okNgay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s));
  const vnNgay = ms => new Date(ms + 7 * GIO).toISOString().slice(0, 10); // ngày theo giờ Việt Nam
  const pad = n => String(n).padStart(2, '0');
  const dmy = d => `${+d.slice(8, 10)}/${+d.slice(5, 7)}/${d.slice(0, 4)}`;
  const gioVN = ms => { const d = new Date(ms + 7 * GIO); return `${d.getUTCHours()}:${pad(d.getUTCMinutes())} ${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`; };

  // ----- địa chỉ Worker -----
  function coSo() {
    const C = root.DONG_BO_CAU_HINH; let u = '';
    try { u = C && typeof C.diaChi === 'function' ? C.diaChi() : String(root.DONGBO_URL || ''); } catch (e) { u = ''; }
    return /^https:\/\/[^\s?#]+$/.test(u) ? u.replace(/\/+$/, '') : '';
  }

  // ----- bản giá tự động trên máy -----
  function doc() {
    let o = null; try { o = JSON.parse(root.localStorage.getItem(K) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
    return { gia: sach(o).gia, at: typeof o.at === 'string' ? o.at : null, lay: +o.lay || 0, thu: +o.thu || 0, loi: typeof o.loi === 'string' ? o.loi.slice(0, 300) : '' };
  }
  const ghi = o => { try { root.localStorage.setItem(K, JSON.stringify(o)); } catch (e) { } }; // hết chỗ: thôi, lần sau hỏi lại
  // Phản hồi /gia (hoặc bản đã lưu) → chỉ giữ đúng dạng; mã lạ, số lạ thì bỏ
  function sach(j) {
    const gia = {}, G = j && j.gia && typeof j.gia === 'object' && !Array.isArray(j.gia) ? j.gia : {};
    for (const [ma, g] of Object.entries(G).slice(0, 50)) {
      if (!okMa(ma) || !g || !okTien(g.mua) || !okTien(g.ban) || g.mua > g.ban) continue;
      const at = Date.parse(g.at); if (!(at > 0)) continue;
      gia[ma] = { mua: g.mua, ban: g.ban, at: new Date(at).toISOString(), nguon: typeof g.nguon === 'string' ? g.nguon.slice(0, 60) : '', ...(typeof g.loi === 'string' && g.loi ? { loi: g.loi.slice(0, 300) } : {}) };
    }
    return { gia, at: j && typeof j.at === 'string' ? j.at : null };
  }

  // Có nên hỏi Worker lúc now không (không tính khi người dùng bấm làm mới)
  function nenLay(s, now) { if (!s.thu || now < s.thu) return true; const d = now - s.thu; return d >= NHIP || vnNgay(s.thu) !== vnNgay(now) && d >= NHIP_NGAY; }

  let dang = null;
  // lay({ ep }) → Promise<trạng thái>. Gọi khi mở màn Vàng. Không bao giờ ném lỗi; mất mạng thì trả bản đã lưu.
  // ep: true = người dùng bấm làm mới (vẫn không hỏi quá 1 lần/phút).
  function lay(o) {
    const now = Date.now(), s = doc(), base = coSo();
    if (!base) return Promise.resolve(trangThai(s, ''));
    if (dang) return dang;
    if (!(o && o.ep ? now - s.thu >= 60e3 || now < s.thu : nenLay(s, now))) return Promise.resolve(trangThai(s, base));
    const f = root.fetch; if (typeof f !== 'function') return Promise.resolve(trangThai(s, base));
    const ac = typeof AbortController === 'function' ? new AbortController() : null, t = ac ? setTimeout(() => ac.abort(), CHO) : 0;
    dang = (async () => {
      let loi = '';
      try {
        const r = await f(base + '/gia', { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', ...(ac ? { signal: ac.signal } : {}) });
        if (!r.ok) loi = r.status === 429 ? 'Máy chủ bận, thử lại sau.' : 'Máy chủ trả lỗi ' + r.status + '.';
        else { const j = sach(await r.json()), n = { gia: j.gia, at: j.at, lay: Date.now(), thu: Date.now(), loi: '' }; ghi(n); return trangThai(n, base); }
      } catch (e) { loi = 'Không kết nối được máy chủ giá.'; }
      const n = { ...s, thu: Date.now(), loi }; ghi(n); return trangThai(n, base);
    })().finally(() => { clearTimeout(t); dang = null; });
    return dang;
  }
  const trangThai = (s, base) => ({ coMay: !!base, gia: s.gia, lay: s.lay, thu: s.thu, loi: s.loi, moTa: !base ? 'Chưa nối máy chủ giá, dùng giá nhập tay.' : s.lay ? 'Lấy giá lúc ' + gioVN(s.lay) + (s.loi ? '. Lần thử sau đó: ' + s.loi : '') : s.loi || 'Chưa lấy được giá tự động.' });

  // ----- giá tay trong sothuchi.ts -----
  const obj = x => Array.isArray(x) ? x[1] : x;
  const laGia = x => !!(x = obj(x)) && x.kieu === 'gia'; // mục giá tay, không phải món vàng
  const danhSach = ts => (ts instanceof Map ? [...ts] : Array.isArray(ts) ? ts : []).map(e => Array.isArray(e) ? (e[1] && typeof e[1] === 'object' ? { ...e[1], id: e[1].id || e[0] } : null) : e).filter(x => x && typeof x === 'object' && !x.del);
  const boGia = ts => danhSach(ts).filter(x => !laGia(x)); // chỉ các món
  // tay(maGia, { mua, ban, ngay, nguon }) → [id, mục] để màn hình lưu bằng SO.put(m, 'ts', id, mục). Sai thì ném Error có câu tiếng Việt.
  function tay(ma, o) {
    o = o || {}; if (!okMa(ma)) throw new Error('Mã giá chưa đúng.');
    const mua = o.mua, ban = o.ban === undefined || o.ban === null || o.ban === '' ? null : o.ban;
    if (!okTien(mua)) throw new Error('Nhập giá tiệm mua lại (đồng/chỉ), số nguyên lớn hơn 0.');
    if (ban !== null && (!okTien(ban) || ban < mua)) throw new Error('Giá bán ra phải là số nguyên, không nhỏ hơn giá mua lại.');
    const ngay = okNgay(o.ngay) ? o.ngay : vnNgay(Date.now());
    return ['gia-' + ma, { kieu: 'gia', nhom: 'vang', maGia: ma, mua, ...(ban !== null ? { ban } : {}), ngayGia: ngay, nguon: typeof o.nguon === 'string' && o.nguon.trim() ? o.nguon.trim().slice(0, 120) : 'Nhập tay', slm: 1, tong: 0 }];
  }
  // "Dùng giá tự động": giữ lại giá tay (để xem lại) nhưng không dùng nữa
  const dungTuDong = x => { const y = { ...obj(x), tuDong: 1 }; delete y.upd; delete y.id; return y; };
  // Bảng giá đọc từ sheet BangGia (TsNhap.bangGia) → các mục giá tay
  const tuBangNhap = b => Object.entries(b || {}).flatMap(([ma, g]) => { try { return [tay(ma, { mua: g.mua, ban: g.ban, ngay: g.at, nguon: g.nguon || 'Từ tệp Excel' })]; } catch (e) { return []; } });

  // layBang(ts, homNay?) → bảng giá đã gộp. ts: Map / mảng [id, mục] / mảng mục của sothuchi.ts. homNay: 'YYYY-MM-DD' (mặc định hôm nay giờ VN)
  function layBang(ts, homNay) {
    const today = okNgay(homNay) ? homNay : vnNgay(Date.now()), cu = d => !!d && (Date.parse(today) - Date.parse(d)) / NGAY > CU;
    const auto = doc().gia, tayM = {};
    for (const x of danhSach(ts)) if (laGia(x) && okMa(x.maGia) && okTien(x.mua)) { const o = tayM[x.maGia]; if (!o || (x.upd || 0) > (o.upd || 0)) tayM[x.maGia] = x; }
    const out = {};
    for (const ma of new Set([...MA.map(m => m.ma), ...Object.keys(tayM), ...Object.keys(auto)])) {
      const a = auto[ma], t = tayM[ma], tu = a ? { mua: a.mua, ban: a.ban, at: vnNgay(Date.parse(a.at)), luc: Date.parse(a.at), nguon: a.nguon, ...(a.loi ? { loi: a.loi } : {}) } : null;
      let g = null;
      if (t && !t.tuDong) g = { mua: t.mua, ban: okTien(t.ban) ? t.ban : null, at: okNgay(t.ngayGia) ? t.ngayGia : '', nguon: t.nguon || 'Nhập tay', tay: true, ...(tu ? { tu } : {}) };
      else if (tu) g = { ...tu, tay: false };
      if (g) out[ma] = { ...g, cu: !g.at || cu(g.at) };
    }
    return out;
  }
  // Một dòng chữ cho từng mã: "Tự động, SJC · 9:30 26/12/2026" / "Nhập tay · 26/12/2026 · cũ hơn 2 ngày"
  function moTa(g) {
    if (!g) return 'Chưa có giá, hãy nhập tay.';
    const khi = g.tay ? (g.at ? dmy(g.at) : 'không rõ ngày') : g.luc ? gioVN(g.luc) : dmy(g.at);
    return [g.tay ? g.nguon || 'Nhập tay' : 'Tự động, ' + (g.nguon || 'không rõ nguồn'), khi, g.cu ? 'cũ hơn 2 ngày' : ''].filter(Boolean).join(' · ');
  }
  const ten = ma => (MA.find(m => m.ma === ma) || {}).ten || ma;

  const api = { K, MA, ten, coSo, lay, doc, layBang, moTa, tay, dungTuDong, tuBangNhap, laGia, boGia, cu: g => !!(g && g.cu), _: { sach, nenLay, vnNgay } };
  root.Gia = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
