// Máy chủ đồng bộ Sổ thu chi — Cloudflare Worker + D1 (gói Free). Không dùng gói npm nào, chỉ API của Workers.
// Máy chủ chỉ giữ bản MÃ HÓA của sổ (mã hóa trên máy bằng khóa sinh từ mật khẩu). Không lưu mật khẩu, không lưu token thật.
// Hợp đồng API: plan/v9/sync/API.md. Đặc tả: plan/v9/sync/SPEC.md.

const NGAY = 864e5, GIO = 36e5;
const HAN_TOKEN = 180 * NGAY;          // token hết hạn sau 180 ngày không dùng
const GIA_HAN_SAU = NGAY;              // gia hạn tối đa mỗi ngày một lần (đỡ tốn lượt ghi D1)
// Giới hạn lần thử mỗi giờ (đếm TRƯỚC khi kiểm mật khẩu, nguyên tử): theo (email, IP), theo email tổng, theo IP; tạo tài khoản theo IP
const THU_EMAIL_IP = 10, THU_EMAIL = 100, THU_IP = 30, DK_IP = 10;
const PHAN = 1800000;                  // mỗi hàng bản mã hóa ≤ 1,8 MB (D1: một ô ≤ 2 MB)
const MAX_BLOB = 20000000;             // bản mã hóa tối đa 20 MB (byte, gửi thẳng nhị phân)
const MAX_JSON = 16384;                // thân JSON của các đường nhỏ
const NGUON_MAC_DINH = 'https://rad0rit.github.io';
// Giá vàng (mục "giá vàng" bên dưới): cào mỗi ngày một lần bằng Cron Trigger, GET /gia công khai, chỉ đọc
const GIA_TUOI = 3600;                 // Cache-Control max-age của /gia (giây): giá chỉ đổi mỗi ngày một lần
const GIA_IP = 120, GIA_CUA = 10 * 60e3; // tối đa 120 lần /gia mỗi 10 phút cho một IP (đếm trong bộ nhớ, không ghi D1)
const GIA_CHO = 15000, GIA_MAX = 2e6;  // chờ mỗi tiệm tối đa 15 giây, đọc tối đa 2 MB

// ----- tiện ích -----
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => { const a = new Uint8Array(s.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16); return a; };
const sha = async data => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const ngauNhien = n => hex(crypto.getRandomValues(new Uint8Array(n)));
// So sánh thời gian hằng: cả hai là hex SHA-256 64 ký tự, không dừng sớm ở ký tự khác đầu tiên
function bang(a, b) {
  a = String(a); b = String(b); if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const hashAuth = async (auth, muoi) => { const a = unhex(auth), m = unhex(muoi), b = new Uint8Array(a.length + m.length); b.set(a); b.set(m, a.length); return sha(b); };
const okEmail = e => typeof e === 'string' && e.length >= 3 && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const okAuth = a => typeof a === 'string' && /^[0-9a-f]{64}$/.test(a);
const okVer = v => Number.isSafeInteger(v) && v >= 0;
const verOf = s => s !== null && /^\d{1,15}$/.test(s) ? +s : NaN; // header If-Ver
const chuanEmail = e => typeof e === 'string' ? e.trim().toLowerCase() : e;

// ----- CORS: chỉ trang của app (và localhost để thử) -----
function nguonHopLe(origin, env) {
  if (!origin) return false;
  const ds = String(env.NGUON || NGUON_MAC_DINH).split(',').map(s => s.trim()).filter(Boolean);
  if (ds.includes(origin)) return true;
  if (String(env.CHO_LOCALHOST ?? '0') === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin)) return true;
  return false;
}
function dauCors(origin, env) {
  const h = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (nguonHopLe(origin, env)) Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, If-Ver, X-Auth-Moi', 'Access-Control-Expose-Headers': 'X-Ver', 'Access-Control-Max-Age': '86400' });
  return h;
}
const json = (data, status, cors, extra) => new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors, ...(extra || {}) } });
const loi = (status, ma, thongBao, cors, them) => json({ loi: ma, thongBao, ...(them || {}) }, status, cors);

// ----- giới hạn lần thử (bảng dem, cửa sổ theo giờ) -----
// Tăng mọi bộ đếm RỒI mới đọc, trong MỘT batch (D1 chạy batch như một giao dịch, các batch nối tiếp nhau):
// 40 yêu cầu gửi cùng lúc thì yêu cầu thứ 11 trở đi đã thấy số > 10 trước khi mật khẩu được kiểm.
async function dem(db, khoas, now) {
  const cua = Math.floor(now / GIO), st = [db.prepare('DELETE FROM dem WHERE cua < ?').bind(cua - 1)];
  for (const k of khoas) st.push(db.prepare('INSERT INTO dem (khoa, cua, n) VALUES (?, ?, 1) ON CONFLICT(khoa) DO UPDATE SET n = CASE WHEN dem.cua = excluded.cua THEN dem.n + 1 ELSE 1 END, cua = excluded.cua').bind(k, cua));
  for (const k of khoas) st.push(db.prepare('SELECT n FROM dem WHERE khoa = ?').bind(k));
  const r = await db.batch(st); return r.slice(1 + khoas.length).map(x => (x.results && x.results[0] ? x.results[0].n : 0));
}

// ----- phiên -----
async function taoPhien(db, tk, now) {
  const token = ngauNhien(32);
  await db.prepare('INSERT INTO phien (hash, tk, het, tao) VALUES (?, ?, ?, ?)').bind(await sha(token), tk, now + HAN_TOKEN, now).run();
  return token;
}
// Bearer → { tk, ph } hoặc null. Hết hạn thì xóa phiên. Còn hạn thì gia hạn (tối đa mỗi ngày một lần)
async function xacThuc(req, db, now) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || ''); if (!m) return null;
  const ph = await sha(m[1]), r = await db.prepare('SELECT tk, het FROM phien WHERE hash = ?').bind(ph).first();
  if (!r) return null;
  if (r.het <= now) { await db.prepare('DELETE FROM phien WHERE hash = ?').bind(ph).run(); return null; }
  if (now + HAN_TOKEN - r.het >= GIA_HAN_SAU) await db.prepare('UPDATE phien SET het = ? WHERE hash = ?').bind(now + HAN_TOKEN, ph).run();
  return { tk: r.tk, ph };
}

// ----- sổ: ghi so-và-đổi (compare-and-swap) trong MỘT batch (D1 chạy batch như một giao dịch) -----
// Trả { ok: true, ver } hoặc { ok: false, ver: ver hiện tại }. them: các câu lệnh chạy kèm (chỉ có hiệu lực khi lần ghi thắng)
// blob: Uint8Array → các đoạn ≤ 1,8 MB, mỗi đoạn một ArrayBuffer riêng (D1 lưu thành BLOB)
function chia(blob) { const a = []; for (let i = 0; i < blob.byteLength; i += PHAN) a.push(blob.slice(i, i + PHAN).buffer); if (!a.length) a.push(new ArrayBuffer(0)); return a; }
// D1 trả cột BLOB là ArrayBuffer (bản mới) hoặc mảng số (bản cũ): nhận cả hai
const byteOf = v => v instanceof ArrayBuffer ? new Uint8Array(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : Array.isArray(v) ? Uint8Array.from(v) : new Uint8Array(0);
async function ghiSo(db, tk, ifVer, blob, now, them) {
  const phan = chia(blob), moi = ifVer + 1, ghi = ngauNhien(16);
  const thang = 'EXISTS (SELECT 1 FROM so WHERE tk = ? AND ver = ? AND ghi = ?)'; // chỉ đúng khi chính lần ghi này vừa thắng
  const st = [
    ifVer === 0
      ? db.prepare('INSERT INTO so (tk, ver, cap_nhat, so_phan, ghi) SELECT ?, 1, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM so WHERE tk = ?)').bind(tk, now, phan.length, ghi, tk)
      : db.prepare('UPDATE so SET ver = ?, cap_nhat = ?, so_phan = ?, ghi = ? WHERE tk = ? AND ver = ?').bind(moi, now, phan.length, ghi, tk, ifVer),
    db.prepare(`DELETE FROM so_phan WHERE tk = ? AND ${thang}`).bind(tk, tk, moi, ghi),
    ...phan.map((p, i) => db.prepare(`INSERT INTO so_phan (tk, i, du_lieu) SELECT ?, ?, ? WHERE ${thang}`).bind(tk, i, p, tk, moi, ghi)),
    ...(them || []).map(f => f(thang, [tk, moi, ghi])),
  ];
  const r = await db.batch(st);
  if (r[0] && r[0].meta && r[0].meta.changes === 1) return { ok: true, ver: moi };
  const c = await db.prepare('SELECT ver FROM so WHERE tk = ?').bind(tk).first();
  return { ok: false, ver: c ? c.ver : 0 };
}
async function docSo(db, tk) {
  const [a, b] = await db.batch([db.prepare('SELECT ver, so_phan, cap_nhat FROM so WHERE tk = ?').bind(tk), db.prepare('SELECT i, du_lieu FROM so_phan WHERE tk = ? ORDER BY i').bind(tk)]);
  const s = a.results && a.results[0]; if (!s) return { ver: 0 };
  const L = (b.results || []).map(x => byteOf(x.du_lieu)); if (L.length !== s.so_phan) return { ver: s.ver, hong: true };
  const n = L.reduce((t, x) => t + x.byteLength, 0), out = new Uint8Array(n); let o = 0; for (const x of L) { out.set(x, o); o += x.byteLength; }
  return { ver: s.ver, blob: out, capNhat: s.cap_nhat };
}

// Thân JSON của các đường nhỏ (đăng ký, đăng nhập): tối đa 16 KB
async function docThan(req, cors) {
  const n = +req.headers.get('Content-Length') || 0; if (n > MAX_JSON) return { sai: loi(413, 'qua_lon', 'Dữ liệu gửi lên quá lớn.', cors) };
  let t; try { t = await req.text(); } catch (e) { return { sai: loi(400, 'than_hong', 'Không đọc được dữ liệu gửi lên.', cors) }; }
  if (t.length > MAX_JSON) return { sai: loi(413, 'qua_lon', 'Dữ liệu gửi lên quá lớn.', cors) };
  try { const o = JSON.parse(t); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; return { o }; } catch (e) { return { sai: loi(400, 'than_hong', 'Dữ liệu gửi lên không đúng dạng JSON.', cors) }; }
}
// Thân nhị phân của sổ (PUT /so, POST /doi-mat-khau): bản mã hóa gửi thẳng, không base64, không JSON
async function docBlob(req, cors) {
  const n = +req.headers.get('Content-Length') || 0; const lon = () => ({ sai: loi(413, 'qua_lon', 'Dữ liệu quá lớn để đồng bộ (tối đa 20 MB sau khi nén và mã hóa).', cors) });
  if (n > MAX_BLOB) return lon();
  if (!/^application\/octet-stream\b/i.test(req.headers.get('Content-Type') || '')) return { sai: loi(415, 'sai_kieu', 'Dữ liệu sổ phải gửi dạng application/octet-stream.', cors) };
  let b; try { b = new Uint8Array(await req.arrayBuffer()); } catch (e) { return { sai: loi(400, 'than_hong', 'Không đọc được dữ liệu gửi lên.', cors) }; }
  if (b.byteLength > MAX_BLOB) return lon();
  if (!b.byteLength) return { sai: loi(400, 'blob_sai', 'Thiếu dữ liệu sổ đã mã hóa.', cors) };
  return { b };
}

// ----- xử lý -----
// ----- giá vàng: đọc từng tiệm (hàm thuần) -----
// Cào giá vàng cho Sổ thu chi: hàm thuần (đọc phản hồi của từng tiệm → { mua, ban } đồng/chỉ), không gọi mạng, không đụng D1.
// Bài thử Node (plan/v9/vang/dev3) lấy các hàm này qua thuộc tính ẩn _gia của export default. Giá công khai, không có dữ liệu người dùng.
// mua = tiệm mua lại (người dùng bán ra), ban = tiệm bán ra. Đơn vị trả về: đồng nguyên cho 1 chỉ (1 lượng = 10 chỉ).

const CHI_MIN = 1000000, CHI_MAX = 100000000; // 1 chỉ vàng 24K hợp lý trong khoảng 1–100 triệu: ngoài khoảng là đọc sai đơn vị
const NHAY = 0.2;                              // giá đổi quá 20% so với lần trước thì không nhận (giữ giá cũ, ghi lỗi)
const NHAY_BO_QUA = 3 * 86400000;                 // giá cũ hơn 3 ngày thì bỏ kiểm 20% (tránh kẹt khi lỡ nhận một giá sai)

// Chữ → số: "131,500" / "13.040" / "131500000.0000" / 13550 → số (không làm tròn)
function so(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const s = v.replace(/\s|&nbsp;/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return +s.replace(/[.,]/g, '');  // phân cách hàng nghìn
  if (/^\d+(\.\d+)?$/.test(s)) return +s;                                 // số thường, có thể có phần lẻ
  return NaN;
}
// Đổi về đồng/chỉ theo đơn vị nguồn ghi: 'dong-luong' | 'nghin-luong' | 'dong-chi' | 'nghin-chi'
function veChi(v, donVi) {
  const n = so(v); if (!Number.isFinite(n) || n <= 0) return 0;
  const k = { 'dong-luong': 0.1, 'nghin-luong': 100, 'dong-chi': 1, 'nghin-chi': 1000 }[donVi];
  return k ? Math.round(n * k) : 0;
}

const nfc = s => String(s == null ? '' : s).normalize('NFC');
const bo = s => nfc(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();

// ----- SJC: https://sjc.com.vn/GoldPrice/Services/PriceService.ashx (JSON) -----
// { success, latestDate: "08:34 26/12/2026", data: [{ TypeName, BranchName, Buy: "131,500", BuyValue: 131500000, Sell, SellValue }] }
// BuyValue/SellValue: đồng/lượng. Buy/Sell (chữ): nghìn đồng/lượng. Lấy chi nhánh Hồ Chí Minh.
function docSJC(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error('SJC: không phải JSON'); }
  const L = j && Array.isArray(j.data) ? j.data : null; if (!L) throw new Error('SJC: thiếu data');
  const hcm = L.filter(r => r && bo(r.BranchName) === 'ho chi minh'), pool = hcm.length ? hcm : L;
  const lay = (tim, ten) => {
    const r = pool.find(r => tim(bo(r.TypeName)));
    if (!r) return { loi: 'SJC: không thấy dòng ' + ten };
    const mua = Number.isFinite(+r.BuyValue) && +r.BuyValue > 0 ? veChi(+r.BuyValue, 'dong-luong') : veChi(r.Buy, 'nghin-luong');
    const ban = Number.isFinite(+r.SellValue) && +r.SellValue > 0 ? veChi(+r.SellValue, 'dong-luong') : veChi(r.Sell, 'nghin-luong');
    return { mua, ban };
  };
  return {
    'SJC-MIENG': lay(t => /^vang sjc 1l\b/.test(t), 'Vàng SJC 1L, 10L, 1KG'),
    'SJC-NHAN': lay(t => /^vang nhan sjc 99[,.]99% 1 chi/.test(t), 'Vàng nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ'),
  };
}

// ----- PNJ: https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00 (JSON, TP.HCM) -----
// { data: [{ masp: "N24K", tensp: "Nhẫn Trơn PNJ 999.9", giamua: 12600, giaban: 13050 }], updateDate: "26/12/2026 09:07:15" }
// giamua/giaban: nghìn đồng/chỉ.
function docPNJ(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error('PNJ: không phải JSON'); }
  const L = j && Array.isArray(j.data) ? j.data : null; if (!L) throw new Error('PNJ: thiếu data');
  const lay = (ma, ten) => { const r = L.find(r => r && String(r.masp).trim().toUpperCase() === ma); return r ? { mua: veChi(r.giamua, 'nghin-chi'), ban: veChi(r.giaban, 'nghin-chi') } : { loi: 'PNJ: không thấy ' + ten }; };
  return { 'PNJ-NHAN': lay('N24K', 'Nhẫn Trơn PNJ 999.9'), 'SJC-MIENG': lay('SJC', 'Vàng miếng SJC 999.9') };
}

// ----- DOJI: bảng giá XML (dạng cũ đã biết: <Row Name="..." Key="..." Sell="13,400" Buy="13,000" />, nghìn đồng/chỉ) -----
// Địa chỉ chưa kiểm được từ máy này (xem worker/README.md). Lấy nhẫn tròn 9999 Hưng Thịnh Vượng.
function docDOJI(text) {
  const s = nfc(text); if (!/<Row\b/i.test(s)) throw new Error('DOJI: không thấy bảng giá');
  const at = (tag, k) => { const m = new RegExp('\\b' + k + '\\s*=\\s*"([^"]*)"', 'i').exec(tag); return m ? m[1] : ''; };
  const rows = [...s.matchAll(/<Row\b[^>]*>/gi)].map(m => ({ ten: at(m[0], 'Name'), mua: at(m[0], 'Buy'), ban: at(m[0], 'Sell') }));
  const r = rows.find(r => /nhan tron 9999|hung thinh vuong/.test(bo(r.ten)));
  return { 'DOJI-NHAN': r ? { mua: veChi(r.mua, 'nghin-chi'), ban: veChi(r.ban, 'nghin-chi') } : { loi: 'DOJI: không thấy nhẫn tròn 9999' } };
}

// ----- Bảo Tín Mạnh Hải: https://baotinmanhhai.vn/gia-vang-hom-nay (HTML) -----
// Bảng "ĐVT: chỉ, nghìn VNĐ": Sản phẩm | Hàm lượng | Mua vào | Bán ra. Lấy dòng "Kim Gia Bảo 24K" (nhẫn tròn ép vỉ), không lấy "Kim Gia Bảo Gift 24K".
// Chỉ xử lý một khúc ngắn quanh chữ cần tìm, để tốn ít CPU (gói Free: 10 ms/lần chạy).
const giaiMa = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
const chu = s => nfc(giaiMa(s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' | '))).replace(/\s+/g, ' ');
function docBTMH(html) {
  const s = String(html || ''); let i = -1, out = null;
  while ((i = s.indexOf('Kim Gia B', i + 1)) >= 0 && !out) {
    const t = chu(s.slice(i, i + 1500)), m = /^Kim Gia Bảo\s*\|?\s*24K\b(.*)$/i.exec(t.trim()); if (!m) continue;
    // sau tên: hàm lượng 99.99 (không khớp mẫu số có hàng nghìn), rồi mua vào, bán ra dạng 13.040 / 13.440
    const n = [...m[1].slice(0, 400).matchAll(/(?:^|[\s|])(\d{1,3}(?:[.,]\d{3})+)(?=[\s|]|$)/g)].map(x => x[1]);
    if (n.length >= 2) out = { mua: veChi(n[0], 'nghin-chi'), ban: veChi(n[1], 'nghin-chi') };
  }
  return { 'BTMH-24K': out || { loi: 'BTMH: không thấy dòng Kim Gia Bảo 24K' } };
}

// ----- kiểm giá -----
// moi: { mua, ban } đồng/chỉ; cu: dòng D1 trước đó { mua, ban, at } hoặc null. Trả '' nếu nhận, hoặc lý do không nhận.
function kiem(moi, cu, now) {
  if (!moi || moi.loi) return (moi && moi.loi) || 'không có giá';
  const { mua, ban } = moi;
  if (!Number.isSafeInteger(mua) || !Number.isSafeInteger(ban) || mua <= 0 || ban <= 0) return 'giá bằng 0 hoặc thiếu';
  if (mua < CHI_MIN || mua > CHI_MAX || ban < CHI_MIN || ban > CHI_MAX) return 'giá ngoài khoảng 1–100 triệu/chỉ (đọc sai đơn vị?)';
  if (mua > ban) return 'giá mua lại cao hơn giá bán ra';
  if (cu && cu.mua > 0 && cu.ban > 0 && !(now - (cu.at || 0) > NHAY_BO_QUA)) {
    const d = (a, b) => Math.abs(a - b) / b;
    if (d(mua, cu.mua) > NHAY || d(ban, cu.ban) > NHAY) return 'giá đổi hơn 20% so với lần trước';
  }
  return '';
}

// Các nguồn, theo thứ tự thử. Mỗi mã lấy từ nguồn đầu tiên cho giá hợp lệ; tiệm chính lỗi thì SJC-MIENG lấy theo bảng PNJ (ghi rõ nguồn).
const NGUON = [
  { ten: 'SJC', bien: 'GIA_SJC', url: 'https://sjc.com.vn/GoldPrice/Services/PriceService.ashx', doc: docSJC, accept: 'application/json' },
  { ten: 'PNJ', bien: 'GIA_PNJ', url: 'https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00', doc: docPNJ, accept: 'application/json' },
  { ten: 'DOJI', bien: 'GIA_DOJI', url: 'http://update.giavang.doji.vn/banggia/doji_92411/92411', doc: docDOJI, accept: 'application/xml,text/xml' },
  { ten: 'BTMH', bien: 'GIA_BTMH', url: 'https://baotinmanhhai.vn/gia-vang-hom-nay', doc: docBTMH, accept: 'text/html' },
];
const MA = ['SJC-MIENG', 'SJC-NHAN', 'DOJI-NHAN', 'PNJ-NHAN', 'BTMH-24K'];
// Nguồn chính của từng mã (nguồn phụ chỉ dùng khi nguồn chính hỏng)
const CHINH = { 'SJC-MIENG': 'SJC', 'SJC-NHAN': 'SJC', 'DOJI-NHAN': 'DOJI', 'PNJ-NHAN': 'PNJ', 'BTMH-24K': 'BTMH' };

// Gộp kết quả các nguồn: ketQua = [{ ten, gia: { MA: {mua,ban}|{loi} } } | { ten, loi }], cu = { MA: dòng D1 }.
// Trả { MA: { ok: {mua,ban,nguon} } | { loi } } — mã không có giá mới hợp lệ thì chỉ có loi (Worker giữ giá cũ).
function gop(ketQua, cu, now) {
  const out = {};
  for (const ma of MA) {
    const thu = ketQua.slice().sort((a, b) => (b.ten === CHINH[ma]) - (a.ten === CHINH[ma])), loi = [];
    for (const k of thu) {
      if (k.loi) { if (k.ten === CHINH[ma]) loi.push(k.loi); continue; }
      const g = k.gia && k.gia[ma]; if (!g) continue;
      const why = kiem(g, cu && cu[ma], now);
      if (!why) { out[ma] = { ok: { mua: g.mua, ban: g.ban, nguon: k.ten === CHINH[ma] ? k.ten : k.ten + ' (thay ' + CHINH[ma] + ')' } }; break; }
      loi.push(why.startsWith(k.ten) ? why : k.ten + ': ' + why);
    }
    if (!out[ma]) out[ma] = { loi: (loi.join('; ') || 'không có nguồn').slice(0, 300) };
    else if (loi.length) out[ma].canh = loi.join('; ').slice(0, 300); // nguồn chính lỗi, đã dùng nguồn phụ
  }
  return out;
}

// Dòng D1 → JSON công khai của GET /gia. Chỉ giá, giờ và tên nguồn; không có gì của người dùng.
function banCongKhai(rows) {
  const gia = {}; let at = 0;
  for (const r of rows || []) {
    if (!r || !MA.includes(r.ma) || !(r.mua > 0) || !(r.ban > 0)) continue;
    gia[r.ma] = { mua: r.mua, ban: r.ban, at: new Date(r.at).toISOString(), nguon: r.nguon || '', ...(r.loi ? { loi: String(r.loi).slice(0, 300) } : {}) };
    at = Math.max(at, r.at || 0);
  }
  return { at: at ? new Date(at).toISOString() : null, gia };
}

// ----- giá vàng: cron và GET /gia -----
// Giới hạn theo IP cho /gia: đếm trong bộ nhớ của Worker (mỗi máy chủ Cloudflare một bộ đếm, mất khi Worker khởi động lại).
// Cố ý không ghi D1: người lạ gọi /gia liên tục không làm tốn lượt ghi D1 mà phần đồng bộ cần.
const giaDem = new Map();
function giaQua(ip, now) {
  if (giaDem.size > 5000) for (const [k, v] of giaDem) if (now - v.t > GIA_CUA) giaDem.delete(k);
  const o = giaDem.get(ip); if (!o || now - o.t > GIA_CUA) { giaDem.set(ip, { t: now, n: 1 }); return false; }
  return ++o.n > GIA_IP;
}
async function giaGet(req, env, cors, ctx, now) {
  const ip = req.headers.get('CF-Connecting-IP') || 'khong-ro';
  if (giaQua(ip, now)) return loi(429, 'qua_nhieu', 'Lấy giá quá nhiều lần. Thử lại sau ít phút.', cors, { thuLaiSau: 600 });
  const dau = { ...cors, 'Cache-Control': `public, max-age=${GIA_TUOI}` };
  // Bộ nhớ đệm của Cloudflare (Cache API, miễn phí): mỗi máy chủ đọc D1 tối đa một lần mỗi giờ
  const cache = typeof caches !== 'undefined' ? caches.default : null, khoa = new Request(new URL('/gia', req.url).toString());
  if (cache) { const c = await cache.match(khoa); if (c) return new Response(c.body, { status: 200, headers: { ...dau, 'Content-Type': 'application/json; charset=utf-8' } }); }
  if (!env.DB) return json({ at: null, gia: {} }, 200, dau);
  let rows = []; try { rows = (await env.DB.prepare('SELECT ma, mua, ban, at, nguon, loi FROM gia').all()).results || []; } catch (e) { rows = []; } // chưa chạy schema mới: trả rỗng
  const than = JSON.stringify(banCongKhai(rows));
  if (cache && ctx) ctx.waitUntil(cache.put(khoa, new Response(than, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${GIA_TUOI}` } })));
  return new Response(than, { status: 200, headers: { ...dau, 'Content-Type': 'application/json; charset=utf-8' } });
}
// Đọc một tiệm: lỗi mạng, chặn, sai dạng đều thành { ten, loi } — không ảnh hưởng tiệm khác
async function giaMotNguon(n, env) {
  const url = String(env[n.bien] ?? n.url).trim(); if (!url || url === '0') return { ten: n.ten, loi: n.ten + ': tắt (biến ' + n.bien + ')' };
  try {
    const r = await fetch(url, { headers: { Accept: n.accept, 'User-Agent': 'Mozilla/5.0 (compatible; gia-vang-ca-nhan/1.0)' }, signal: AbortSignal.timeout(GIA_CHO), redirect: 'follow', cf: { cacheTtl: 0 } });
    if (!r.ok) return { ten: n.ten, loi: n.ten + ': HTTP ' + r.status };
    if (+r.headers.get('Content-Length') > GIA_MAX) return { ten: n.ten, loi: n.ten + ': phản hồi quá lớn' };
    const t = await r.text(); if (t.length > GIA_MAX) return { ten: n.ten, loi: n.ten + ': phản hồi quá lớn' };
    return { ten: n.ten, gia: n.doc(t) };
  } catch (e) { const m = e && e.name === 'TimeoutError' ? 'quá 15 giây không trả lời' : String(e && e.message || e); return { ten: n.ten, loi: (m.startsWith(n.ten + ':') ? m : n.ten + ': ' + m).slice(0, 200) }; }
}
// Cron: đọc mọi tiệm song song, kiểm giá, ghi D1 (tối đa 5 dòng). Mã lỗi giữ nguyên giá cũ, chỉ ghi lý do vào cột loi.
async function caoGia(env, now) {
  const db = env.DB; if (!db) return;
  const cu = {}; for (const r of (await db.prepare('SELECT ma, mua, ban, at FROM gia').all()).results || []) cu[r.ma] = r;
  const kq = await Promise.all(NGUON.map(n => giaMotNguon(n, env))), g = gop(kq, cu, now);
  const st = MA.map(ma => g[ma].ok
    ? db.prepare('INSERT INTO gia (ma, mua, ban, at, nguon, loi) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(ma) DO UPDATE SET mua = excluded.mua, ban = excluded.ban, at = excluded.at, nguon = excluded.nguon, loi = excluded.loi').bind(ma, g[ma].ok.mua, g[ma].ok.ban, now, g[ma].ok.nguon, g[ma].canh || null)
    : db.prepare('INSERT INTO gia (ma, loi) VALUES (?, ?) ON CONFLICT(ma) DO UPDATE SET loi = excluded.loi').bind(ma, g[ma].loi));
  await db.batch(st);
  return g;
}

async function xuLy(req, env, ctx) {
  const url = new URL(req.url), origin = req.headers.get('Origin'), cors = dauCors(origin, env), db = env.DB, now = Date.now();
  if (origin && !nguonHopLe(origin, env)) return loi(403, 'nguon_la', 'Trang này không được phép dùng máy chủ đồng bộ.', { 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const p = url.pathname.replace(/\/+$/, '') || '/', M = req.method;
  if (M === 'GET' && (p === '/' || p === '/suc-khoe')) return json({ ok: true, ten: 'so-thu-chi-dong-bo', phienBan: 1 }, 200, cors);
  if (M === 'GET' && p === '/gia') return giaGet(req, env, cors, ctx, now);
  if (!db) return loi(500, 'chua_cau_hinh', 'Máy chủ chưa gắn cơ sở dữ liệu D1 (binding DB).', cors);
  const ip = req.headers.get('CF-Connecting-IP') || 'khong-ro';

  if (M === 'POST' && (p === '/dang-ky' || p === '/dang-nhap')) {
    const { o, sai } = await docThan(req, cors); if (sai) return sai;
    const email = chuanEmail(o.email), auth = o.auth;
    if (!okEmail(email)) return loi(400, 'email_sai', 'Email không hợp lệ.', cors);
    if (!okAuth(auth)) return loi(400, 'auth_sai', 'Thiếu khóa đăng nhập (auth) hoặc sai dạng.', cors);
    if (p === '/dang-ky') {
      const [nD] = await dem(db, ['dk:' + ip], now); // đếm cả lần tạo thành công để chặn tạo hàng loạt
      if (nD > DK_IP) return loi(429, 'qua_nhieu', 'Tạo tài khoản quá nhiều lần từ mạng này. Thử lại sau một giờ.', cors, { thuLaiSau: 3600 });
      const muoi = ngauNhien(16), h = await hashAuth(auth, muoi);
      const r = await db.prepare('INSERT INTO tai_khoan (email, muoi, hash, tao) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING').bind(email, muoi, h, now).run();
      if (!r.meta || r.meta.changes !== 1) return loi(409, 'da_co', 'Email này đã có tài khoản. Hãy đăng nhập.', cors);
      const tk = r.meta.last_row_id || (await db.prepare('SELECT id FROM tai_khoan WHERE email = ?').bind(email).first()).id;
      return json({ token: await taoPhien(db, tk, now) }, 200, cors);
    }
    // Khóa theo (email, IP) để người lạ ở mạng khác khó khóa chủ tài khoản; thêm trần tổng theo email và theo IP
    const kEI = 'ei:' + email + '|' + ip, [nEI, nE, nI] = await dem(db, [kEI, 'e:' + email, 'ip:' + ip], now);
    if (nEI > THU_EMAIL_IP || nE > THU_EMAIL || nI > THU_IP) return loi(429, 'tam_khoa', 'Đăng nhập quá nhiều lần. Thử lại sau một giờ.', cors, { thuLaiSau: 3600 });
    const t = await db.prepare('SELECT id, muoi, hash FROM tai_khoan WHERE email = ?').bind(email).first();
    const h = await hashAuth(auth, t ? t.muoi : '00'.repeat(16)); // vẫn tính khi không có tài khoản để thời gian như nhau
    if (!t || !bang(h, t.hash)) return loi(401, 'sai_dang_nhap', 'Email hoặc mật khẩu không đúng.', cors);
    await db.prepare('DELETE FROM dem WHERE khoa = ?').bind(kEI).run(); // đúng mật khẩu: máy này lại có đủ 10 lần
    return json({ token: await taoPhien(db, t.id, now) }, 200, cors);
  }

  // Các đường còn lại cần đăng nhập
  const routes = { 'GET /so': 1, 'PUT /so': 1, 'POST /doi-mat-khau': 1, 'POST /dang-xuat': 1, 'POST /xoa-tai-khoan': 1 };
  if (!routes[M + ' ' + p]) return loi(404, 'khong_co', 'Không có đường dẫn này.', cors);
  const ai = await xacThuc(req, db, now);
  if (!ai) return loi(401, 'chua_dang_nhap', 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Hãy đăng nhập lại.', cors);

  if (M === 'GET' && p === '/so') {
    const s = await docSo(db, ai.tk);
    if (s.hong) return loi(503, 'dang_ghi', 'Dữ liệu trên mạng đang được ghi dở. Thử lại sau giây lát.', cors, { ver: s.ver });
    if (!s.ver) return new Response(null, { status: 204, headers: { ...cors, 'X-Ver': '0' } });
    return new Response(s.blob, { status: 200, headers: { ...cors, 'Content-Type': 'application/octet-stream', 'X-Ver': String(s.ver), 'X-Cap-Nhat': String(s.capNhat) } });
  }
  if (M === 'POST' && p === '/dang-xuat') { await db.prepare('DELETE FROM phien WHERE hash = ?').bind(ai.ph).run(); return json({ ok: true }, 200, cors); }
  if (M === 'POST' && p === '/xoa-tai-khoan') {
    await db.batch(['DELETE FROM so_phan WHERE tk = ?', 'DELETE FROM so WHERE tk = ?', 'DELETE FROM phien WHERE tk = ?', 'DELETE FROM tai_khoan WHERE id = ?'].map(q => db.prepare(q).bind(ai.tk)));
    return json({ ok: true }, 200, cors);
  }
  const ifVer = verOf(req.headers.get('If-Ver'));
  if (!okVer(ifVer)) return loi(400, 'ifver_sai', 'Thiếu header If-Ver (số phiên bản đang có trên máy).', cors);
  const authMoi = req.headers.get('X-Auth-Moi');
  if (p === '/doi-mat-khau' && !okAuth(authMoi)) return loi(400, 'auth_sai', 'Thiếu khóa đăng nhập mới (header X-Auth-Moi) hoặc sai dạng.', cors);
  const { b, sai } = await docBlob(req, cors); if (sai) return sai;
  const vh = v => ({ ...cors, 'X-Ver': String(v) });
  if (M === 'PUT' && p === '/so') {
    const r = await ghiSo(db, ai.tk, ifVer, b, now);
    return r.ok ? json({ ver: r.ver }, 200, vh(r.ver)) : loi(409, 'xung_dot', 'Trên mạng có bản mới hơn. Hãy tải về, gộp rồi gửi lại.', vh(r.ver), { ver: r.ver });
  }
  // POST /doi-mat-khau: khóa mới + bản sổ mã hóa lại bằng khóa mới, cùng một giao dịch; thu hồi mọi phiên khác
  const muoi = ngauNhien(16), h = await hashAuth(authMoi, muoi);
  const r = await ghiSo(db, ai.tk, ifVer, b, now, [
    (thang, v) => db.prepare(`UPDATE tai_khoan SET muoi = ?, hash = ? WHERE id = ? AND ${thang}`).bind(muoi, h, ai.tk, ...v),
    (thang, v) => db.prepare(`DELETE FROM phien WHERE tk = ? AND hash <> ? AND ${thang}`).bind(ai.tk, ai.ph, ...v),
  ]);
  return r.ok ? json({ ver: r.ver }, 200, vh(r.ver)) : loi(409, 'xung_dot', 'Trên mạng có bản mới hơn. Hãy tải về, gộp, mã hóa lại rồi đổi mật khẩu.', vh(r.ver), { ver: r.ver });
}

const worker = {
  async fetch(req, env, ctx) {
    try { return await xuLy(req, env, ctx); }
    catch (e) { return loi(500, 'loi_may_chu', 'Máy chủ gặp lỗi, dữ liệu của bạn không bị đổi. Thử lại sau.', dauCors(req.headers.get('Origin'), env)); }
  },
  // Cron Trigger (wrangler.toml [triggers] crons, mỗi ngày một lần): cào giá vàng
  async scheduled(event, env, ctx) { ctx.waitUntil(caoGia(env, Date.now()).catch(() => { })); },
};
// Cho bài thử: các hàm đọc giá (không đếm là handler vì không liệt kê được và không phải hàm của Workers)
Object.defineProperty(worker, '_gia', { value: { so, veChi, docSJC, docPNJ, docDOJI, docBTMH, kiem, gop, banCongKhai, NGUON, MA, CHINH }, enumerable: false });
export default worker;
