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
async function xuLy(req, env) {
  const url = new URL(req.url), origin = req.headers.get('Origin'), cors = dauCors(origin, env), db = env.DB, now = Date.now();
  if (origin && !nguonHopLe(origin, env)) return loi(403, 'nguon_la', 'Trang này không được phép dùng máy chủ đồng bộ.', { 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const p = url.pathname.replace(/\/+$/, '') || '/', M = req.method;
  if (M === 'GET' && (p === '/' || p === '/suc-khoe')) return json({ ok: true, ten: 'so-thu-chi-dong-bo', phienBan: 1 }, 200, cors);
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

export default {
  async fetch(req, env) {
    try { return await xuLy(req, env); }
    catch (e) { return loi(500, 'loi_may_chu', 'Máy chủ gặp lỗi, dữ liệu của bạn không bị đổi. Thử lại sau.', dauCors(req.headers.get('Origin'), env)); }
  },
};
