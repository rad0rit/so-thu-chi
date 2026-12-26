// Đồng bộ nhiều máy (đặc tả plan/v9/sync/SPEC.md). Mã hóa đầu-cuối: máy chủ chỉ thấy bản mã hóa, "mật khẩu cũng là chìa khóa".
// Không đăng nhập thì không làm gì: sổ chạy y hệt cũ. Lõi không đụng giao diện; giao diện nghe DongBo.on('trangthai', fn).
// Trên trình duyệt: window.DongBo (tự tạo, dùng localStorage, window.SO của app.js, fetch, IndexedDB 'sothuchi-dongbo').
// Trong Node (bài thử): require(...).tao({ ls, SO, fetch, khoa, url, hen }) để tạo nhiều "máy".
(function (root) {
  const PRE = 'sothuchi.', KEYS0 = ['tx', 'src', 'rule', 'del', 'grp', 'gx', 'gnk', 'ts'], EXTRA = ['pair', 'lap', 'nhap'];
  // Danh sách khóa lấy từ app (SO.KEYS) khi có, để thêm khóa mới chỉ sửa một chỗ; KEYS0 là dự phòng khi chạy riêng
  const keysOf = S => (S && Array.isArray(S.KEYS) && S.KEYS.length ? S.KEYS : KEYS0), KEYS = KEYS0;
  const BAN = 1, SO_BAN = 6; // BAN: định dạng gói; SO_BAN: phiên bản dữ liệu sổ (bản sao v6: thêm ts). Gói từ app mới hơn → không đẩy đè.
  const ITER = 600000, PHIEN = 'dongbo.phien'; // phiên KHÔNG mang tiền tố sothuchi. để không lọt vào bản chụp / tệp tải về
  const te = new TextEncoder(), td = new TextDecoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const pipe = async (u8, T, f) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new T(f))).arrayBuffer());
  const err = (code, msg, extra) => Object.assign(new Error(msg || code), { code }, extra || {});
  const normEmail = e => String(e || '').trim().toLowerCase();

  // ----- khóa -----
  // master = PBKDF2-SHA256(mật khẩu, SHA-256("sothuchi-v1:"+email), 600k) → HKDF: auth (gửi máy chủ, hex) · enc (AES-GCM 256, không xuất được)
  async function khoa(email, matKhau, iter) {
    const C = crypto.subtle, salt = await C.digest('SHA-256', te.encode('sothuchi-v1:' + normEmail(email)));
    const base = await C.importKey('raw', te.encode(String(matKhau).normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    const master = await C.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter || ITER }, base, 256);
    const hk = await C.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']), z = new Uint8Array(0);
    const auth = hex(await C.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: z, info: te.encode('auth') }, hk, 256));
    const enc = await C.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: z, info: te.encode('enc') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { auth, enc };
  }

  // ----- gói: JSON dữ liệu sổ (thứ tự cố định) → gzip → AES-GCM. Không có giaodien, tknh, ảnh, bản chụp, phiên -----
  const sortE = a => a.slice().sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0);
  // CLEAN (của app): chuẩn hóa từng mục như khi nạp bản sao, để hai máy so cùng một dạng; mục CLEAN từ chối thì không gửi (máy khác cũng sẽ bỏ)
  function goi(ls, CLEAN, keys) {
    const d = { v: SO_BAN, ban: BAN };
    for (const k of keys || KEYS) {
      let a = []; try { a = JSON.parse(ls.getItem(PRE + k) || '[]'); } catch (e) { }
      a = Array.isArray(a) ? a.filter(e => Array.isArray(e) && typeof e[0] === 'string') : [];
      if (CLEAN && CLEAN[k]) a = a.map(e => { let x = null; try { x = e[1] && typeof e[1] === 'object' ? CLEAN[k](e[1]) : null; } catch (er) { } return x ? [e[0], x] : null; }).filter(Boolean);
      d[k] = sortE(a);
    }
    for (const k of EXTRA) { const s = ls.getItem(PRE + k); if (s !== null) { try { d[k] = JSON.parse(s); } catch (e) { } } }
    if (Array.isArray(d.lap)) d.lap = [...new Set(d.lap)].sort();
    if (Array.isArray(d.pair)) d.pair = [...new Map(d.pair.map(p => [JSON.stringify(p), p])).values()].sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
    if (d.nhap && typeof d.nhap === 'object') d.nhap = Object.fromEntries(Object.entries(d.nhap).sort());
    // Rỗng ([] / {}) thì bỏ hẳn: máy có khóa 'sothuchi.lap' = '[]' (vd. sau khi nạp bản sao) và máy không có khóa đó phải ra cùng một gói,
    // nếu không hai máy thấy "khác nhau" mãi và lần đồng bộ nào cũng PUT lại (tốn lượt ghi D1)
    for (const k of EXTRA) { const v = d[k]; if (v !== undefined && (v === null || typeof v !== 'object' || (Array.isArray(v) ? !v.length : !Object.keys(v).length))) delete d[k]; }
    return d;
  }
  // Gói mã hóa dạng byte: [1 = định dạng][IV 12 byte][AES-GCM(gzip(JSON))]. Gửi thẳng byte (PUT /so nhị phân) hoặc base64 (đường JSON).
  async function maHoa(enc, d) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), z = await pipe(te.encode(JSON.stringify(d)), CompressionStream, 'gzip');
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('sothuchi-v1') }, enc, z));
    const o = new Uint8Array(13 + c.length); o[0] = BAN; o.set(iv, 1); o.set(c, 13); return o;
  }
  async function giaiMa(enc, blob) {
    let u; try { u = blob instanceof Uint8Array ? blob : blob instanceof ArrayBuffer ? new Uint8Array(blob) : unb64(String(blob).replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { throw err('hong', 'Dữ liệu trên mạng không đọc được'); }
    if (u.length < 30 || u[0] !== BAN) throw err('hong', 'Dữ liệu trên mạng không đọc được (có thể do bản app mới hơn ghi)');
    u = u.subarray(1);
    let z; try { z = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: te.encode('sothuchi-v1') }, enc, u.subarray(12))); } catch (e) { throw err('khoa', 'Sai mật khẩu hoặc dữ liệu đã bị đổi'); }
    try { return JSON.parse(td.decode(await pipe(z, DecompressionStream, 'gzip'))); } catch (e) { throw err('hong', 'Dữ liệu trên mạng không đọc được'); }
  }

  // Nguồn tiền "trùng tên và loại" mà mã khác nhau: merge() của app giữ mã của máy đang chạy, nên hai máy sẽ giữ hai mã khác nhau mãi.
  // Trước khi merge, chốt mã nhỏ hơn (theo thứ tự chuỗi) làm mã chung: đổi mã ở máy này, sửa luôn tx.src/to/cand. Hai bên hội tụ về một mã.
  function chotMa(m, d, strip) {
    const kin = s => String(s.kind) + '/' + strip(String(s.name || '').trim());
    for (const e of Array.isArray(d.src) ? d.src : []) {
      if (!Array.isArray(e) || !e[1] || m.src.has(e[0])) continue;
      const twin = [...m.src].find(([id, s]) => kin(s) === kin(e[1]));
      if (!twin || !(e[0] < twin[0])) continue;
      const [old, val] = twin, nu = e[0];
      m.src.delete(old); m.src.set(nu, val);
      for (const [id, x] of m.tx) if (x.src === old || x.to === old || (Array.isArray(x.cand) && x.cand.includes(old))) m.tx.set(id, { ...x, src: x.src === old ? nu : x.src, to: x.to === old ? nu : x.to, cand: (x.cand || []).map(c => c === old ? nu : c) });
    }
  }
  // Cùng mã, cùng giờ sửa (upd) mà nội dung khác (hai máy sửa đúng cùng mili giây): merge() giữ bản máy đang chạy → hai máy lệch mãi.
  // Chọn bản thắng tất định: chuỗi JSON đã chuẩn hóa (CLEAN) lớn hơn thắng. Đặt vào m trước merge(); merge() thấy bằng giờ thì giữ nó.
  const stampOf = x => typeof x.upd === 'number' ? x.upd : (typeof x.at === 'number' ? x.at : 0);
  function hoaDong(m, d, CLEAN, keys) {
    for (const k of keys || KEYS) {
      if (k === 'del' || !m[k] || !Array.isArray(d[k])) continue;
      const cl = x => { try { return CLEAN && CLEAN[k] ? CLEAN[k](x) : x; } catch (e) { return null; } };
      for (const e of d[k]) {
        if (!Array.isArray(e) || !e[1] || typeof e[1] !== 'object') continue; const c = m[k].get(e[0]); if (!c || stampOf(c) !== stampOf(e[1])) continue;
        const a = cl(c), b = cl(e[1]); if (!b) continue; const sa = JSON.stringify(a), sb = JSON.stringify(b);
        if (sb > sa) m[k].set(e[0], b);
      }
    }
  }
  function gopThem(ls, d) { // pair, lap: hợp; nhap: theo khóa lấy số lớn hơn
    const get = k => { try { return JSON.parse(ls.getItem(PRE + k)); } catch (e) { return null; } };
    if (Array.isArray(d.lap)) { const a = [...new Set([...(get('lap') || []), ...d.lap].filter(x => typeof x === 'string'))].sort(); if (a.length) ls.setItem(PRE + 'lap', JSON.stringify(a.slice(-200))); }
    if (Array.isArray(d.pair)) { const M = new Map([...(get('pair') || []), ...d.pair].filter(Array.isArray).map(p => [JSON.stringify(p), p])); const a = [...M.values()].sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : 1); if (a.length) ls.setItem(PRE + 'pair', JSON.stringify(a.slice(-300))); }
    if (d.nhap && typeof d.nhap === 'object' && !Array.isArray(d.nhap)) { const o = { ...(get('nhap') || {}) }; for (const [k, v] of Object.entries(d.nhap)) if (typeof v === 'number' && !(o[k] >= v)) o[k] = v; ls.setItem(PRE + 'nhap', JSON.stringify(Object.fromEntries(Object.entries(o).sort()))); }
  }
  const dem = d => (Array.isArray(d && d.tx) ? d.tx.length : 0);

  // ----- kho khóa: CryptoKey không xuất được, giữ trong IndexedDB riêng (trình duyệt) -----
  function khoIDB() {
    const open = () => new Promise((ok, no) => { const r = indexedDB.open('sothuchi-dongbo', 1); r.onupgradeneeded = () => r.result.createObjectStore('khoa'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const run = (mode, f) => open().then(db => new Promise((ok, no) => { const t = db.transaction('khoa', mode), q = f(t.objectStore('khoa')); t.oncomplete = () => { db.close(); ok(q && q.result); }; t.onerror = () => { db.close(); no(t.error); }; }));
    return { lay: () => run('readonly', s => s.get('enc')), dat: k => run('readwrite', s => s.put(k, 'enc')), xoa: () => run('readwrite', s => s.delete('enc')) };
  }

  function tao(o) {
    const ls = o.ls, SO = () => o.SO || root.SO, F = o.fetch || ((...a) => fetch(...a)), K = o.khoa || khoIDB(), now = o.now || Date.now, hen = o.hen !== false;
    const strip = s => (root && root.VN && root.VN.strip ? root.VN.strip(s) : (o.strip ? o.strip(s) : s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()));
    const nghe = {}, on = (t, f) => { (nghe[t] = nghe[t] || []).push(f); return () => { nghe[t] = nghe[t].filter(g => g !== f); }; }, phat = (t, v) => (nghe[t] || []).forEach(f => { try { f(v); } catch (e) { } });
    let ph = null; try { ph = JSON.parse(ls.getItem(PHIEN) || 'null'); } catch (e) { }
    let enc = null, chay = null, lai = false, gom = null, tt = { trangThai: ph && ph.token ? 'cho' : 'tat', luc: ph && ph.luc || 0, loi: '' };
    const luuPh = () => { if (ph) ls.setItem(PHIEN, JSON.stringify(ph)); else ls.removeItem(PHIEN); };
    const dat = (s, x) => { tt = { ...tt, trangThai: s, ...x }; phat('trangthai', { ...tt, email: ph && ph.email || '' }); };
    const url = () => String(o.url || ls.getItem('dongbo.url') || (root && root.DONGBO_URL) || (ph && ph.url) || '').replace(/\/+$/, '');
    // Gọi máy chủ (plan/v9/sync/API.md). raw: { bytes, ver } → PUT /so nhị phân (application/octet-stream, header If-Ver).
    // Trả lời nhị phân (GET /so): { ver: X-Ver, bytes }; trả lời JSON: object. Lỗi: { loi, thongBao } → err(mã HTTP, thongBao).
    async function api(path, body, method, raw) {
      const u = url(); if (!u) throw err('url', 'Chưa có địa chỉ máy chủ đồng bộ');
      const h = { ...(ph && ph.token ? { Authorization: 'Bearer ' + ph.token } : {}) };
      if (raw) { h['Content-Type'] = 'application/octet-stream'; h['If-Ver'] = String(raw.ver); if (raw.moi) h['X-Auth-Moi'] = raw.moi; } else if (body) h['Content-Type'] = 'application/json';
      const t0 = now(); let r; try { r = await F(u + path, { method: method || (body || raw ? 'POST' : 'GET'), headers: h, body: raw ? raw.bytes : body ? JSON.stringify(body) : undefined }); }
      catch (e) { throw err('mang', 'Không kết nối được máy chủ'); }
      hocGio(r, t0, now());
      const ct = (r.headers && r.headers.get && r.headers.get('Content-Type')) || '', xv = r.headers && r.headers.get && r.headers.get('X-Ver');
      if (r.status === 204) return { ver: +xv || 0 };
      if (r.ok && /octet-stream/.test(ct)) return { ver: +xv || 0, bytes: new Uint8Array(await r.arrayBuffer()) };
      let j = {}; try { j = await r.json(); } catch (e) { }
      if (xv !== null && xv !== undefined && j.ver === undefined) j.ver = +xv;
      const tb = j.thongBao || '';
      if (r.status === 409) throw err('409', tb || 'Xung đột phiên bản', { ver: j.ver, loi: j.loi });
      if (r.status === 401) throw err('401', tb || 'Phiên đăng nhập đã hết hoặc sai mật khẩu', { loi: j.loi });
      if (r.status === 429) throw err('429', tb || 'Thử sai quá nhiều lần, hãy đợi rồi thử lại', { loi: j.loi });
      if (!r.ok) throw err(r.status === 400 ? '400' : 'may-chu', tb || 'Máy chủ báo lỗi ' + r.status, { loi: j.loi, status: r.status });
      return j;
    }
    // PUT /so: nhị phân trước; máy chủ cũ chỉ nhận JSON (trả 400/415) thì gửi JSON {ifVer, blob base64} và nhớ cách đó
    async function guiSo(ver, bytes) {
      if (!ph.json) { try { return await api('/so', null, 'PUT', { ver, bytes }); } catch (e) { if (!(e.code === '400' || e.status === 415)) throw e; ph.json = 1; } }
      return api('/so', { ifVer: ver, blob: b64(bytes) }, 'PUT');
    }
    const blobOf = r => r.bytes && r.bytes.length ? r.bytes : r.blob || null;
    // Đồng hồ: máy có giờ sai (nhanh 2 tiếng…) sẽ đặt upd sai và "thắng" cả lần sửa thật đến sau. Lấy header Date của máy chủ
    // (độ chính xác 1 giây) trừ giờ máy lúc giữa yêu cầu, giữ 7 mẫu gần nhất, lấy trung vị. DongBo.gio() = giờ đã bù (chỉ khi đã đăng nhập).
    let lech = 0, mau = []; try { const o2 = JSON.parse(ls.getItem('dongbo.lech') || 'null'); if (o2 && Array.isArray(o2.mau)) { mau = o2.mau.filter(Number.isFinite).slice(-7); lech = +o2.lech || 0; } } catch (e) { }
    function hocGio(r, t0, t1) {
      const d = r && r.headers && r.headers.get && r.headers.get('Date'), sv = d ? Date.parse(d) : NaN; if (!Number.isFinite(sv) || t1 - t0 > 10000) return;
      mau = [...mau, sv + 500 - (t0 + t1) / 2].slice(-7); const S = mau.slice().sort((a, b) => a - b), mid = S.length >> 1;
      lech = Math.round(S.length % 2 ? S[mid] : (S[mid - 1] + S[mid]) / 2); if (Math.abs(lech) < 1500) lech = 0; // lệch dưới 1,5 giây coi như đúng (Date chỉ tới giây)
      try { ls.setItem('dongbo.lech', JSON.stringify({ lech, mau })); } catch (e) { }
    }
    const gio = () => now() + (ph && ph.token ? lech : 0);
    const encKey = async () => enc || (enc = await K.lay()) || null;

    // Áp dữ liệu trên mạng vào máy: merge() của app trong MỘT commit (hoàn tác được, không ghi đè), rồi gộp pair/lap/nhap
    let apDung = false;
    function hopNhat(d) {
      if (!d || typeof d !== 'object') return;
      if (+d.v > SO_BAN) throw err('cu', 'Sổ trên mạng do bản app mới hơn ghi. Hãy tải lại trang để cập nhật app.');
      const S = SO(); apDung = true;
      try { S.commit(m => { chotMa(m, d, strip); hoaDong(m, d, S.CLEAN, keysOf(S)); S.merge(m, d); }); gopThem(ls, d); } finally { apDung = false; }
    }
    // Một vòng: kéo → hợp nhất → (nếu khác) đẩy với ifVer; 409 thì làm lại, tối đa 3 lần
    async function vong() {
      const k = await encKey(); if (!ph || !ph.token || !k) throw err('401', 'Chưa đăng nhập');
      for (let i = 0; i < 4; i++) {
        const r = await api('/so'), ver = +r.ver || 0, bl = blobOf(r); let tren = null;
        if (ver && bl) { tren = await giaiMa(k, bl); hopNhat(tren); }
        const d = goi(ls, SO().CLEAN, keysOf(SO())), giong = tren && JSON.stringify({ ...tren, v: 0, ban: 0 }) === JSON.stringify({ ...d, v: 0, ban: 0 });
        if (giong) { ph.ver = ver; break; }
        try { const w = await guiSo(ver, await maHoa(k, d)); ph.ver = +w.ver; break; }
        catch (e) { if (e.code !== '409' || i === 3) throw e.code === '409' ? err('409', 'Nhiều máy cùng ghi, sẽ thử lại') : e; }
      }
      ph.luc = now(); ph.cho = 0; luuPh();
    }
    async function dongBoNgay() {
      if (!ph || !ph.token) return false;
      if (chay) { lai = true; return chay; }
      dat('dang');
      chay = (async () => {
        try { do { lai = false; await vong(); } while (lai); dat('xong', { luc: ph.luc, loi: '' }); return true; }
        catch (e) {
          if (e.code === 'mang' || e.code === '409') { if (ph) { ph.cho = 1; luuPh(); } dat('cho', { loi: e.message }); }
          else if (e.code === '401') dat('loi', { loi: e.message, dangNhapLai: true });
          else dat('loi', { loi: e.message });
          return false;
        } finally { chay = null; }
      })();
      return chay;
    }
    // Sau mỗi commit của app: gom 5 giây rồi đồng bộ (app.js gọi DongBo.daGhi())
    function daGhi() { if (apDung || !ph || !ph.token) return; if (ph && !ph.cho) { ph.cho = 1; luuPh(); } if (!hen) return; clearTimeout(gom); gom = setTimeout(dongBoNgay, 5000); }

    async function vao(path, email, matKhau, u) {
      email = normEmail(email); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err('email', 'Email chưa đúng');
      if (String(matKhau || '').length < 8) throw err('mk', 'Mật khẩu cần ít nhất 8 ký tự');
      if (u) ph = { ...(ph || {}), url: String(u) };
      const { auth, enc: k } = await khoa(email, matKhau, o.iter);
      const keepUrl = (ph && ph.url) || ''; ph = { url: keepUrl, email };
      let r; try { r = await api(path, { email, auth }); } catch (e) { ph = null; luuPh(); throw e.code === '409' ? err('da-co', 'Email này đã có tài khoản, hãy đăng nhập') : e.code === '401' ? err('sai', e.message || 'Sai email hoặc mật khẩu') : e; }
      ph = { url: keepUrl, email, token: r.token, ver: 0, luc: 0, cho: 1 }; luuPh(); enc = k; await K.dat(k);
      // lần đầu trên máy đã có dữ liệu: báo số khoản hai bên, rồi gộp (không ghi đè)
      let mang = 0; try { const s = await api('/so'), bl = blobOf(s); if (s.ver && bl) mang = dem(await giaiMa(k, bl)); } catch (e) { if (e.code === 'khoa') { await dangXuat({ giuDuLieu: true, khongGoi: true }); throw err('sai', 'Mật khẩu không mở được dữ liệu trên mạng'); } }
      const may = dem(goi(ls, SO().CLEAN, keysOf(SO()))); phat('gop', { may, mang });
      await dongBoNgay(); return { may, mang };
    }
    const dangKy = (email, mk, u) => vao('/dang-ky', email, mk, u);
    const dangNhap = (email, mk, u) => vao('/dang-nhap', email, mk, u);
    async function dangXuat(opt) {
      opt = opt || {};
      if (ph && ph.token && !opt.khongGoi) { try { await api('/dang-xuat', {}); } catch (e) { } }
      ph = null; luuPh(); enc = null; lech = 0; mau = []; ls.removeItem('dongbo.lech'); try { await K.xoa(); } catch (e) { }
      if (!opt.giuDuLieu) { const S = SO(); apDung = true; try { S.commit(m => { for (const k of keysOf(S)) if (m[k]) m[k].clear(); }); for (const k of EXTRA) ls.removeItem(PRE + k); } finally { apDung = false; } }
      dat('tat', { luc: 0, loi: '' });
    }
    // Đổi mật khẩu: thử mở dữ liệu trên mạng bằng mật khẩu cũ (sai thì dừng), hợp nhất, mã hóa lại bằng khóa mới, gửi kèm authMoi + ifVer
    async function doiMatKhau(cu, moi) {
      if (!ph || !ph.token) throw err('401', 'Chưa đăng nhập'); if (String(moi || '').length < 8) throw err('mk', 'Mật khẩu mới cần ít nhất 8 ký tự');
      const a = await khoa(ph.email, cu, o.iter), b = await khoa(ph.email, moi, o.iter);
      for (let i = 0; i < 4; i++) {
        const r = await api('/so'), ver = +r.ver || 0, bl = blobOf(r);
        if (ver && bl) { let d; try { d = await giaiMa(a.enc, bl); } catch (e) { throw e.code === 'khoa' ? err('sai', 'Mật khẩu cũ không đúng') : e; } hopNhat(d); }
        else { const k = await encKey(); if (!k) throw err('401', 'Chưa đăng nhập'); }
        const bytes = await maHoa(b.enc, goi(ls, SO().CLEAN, keysOf(SO())));
        try {
          let w; if (!ph.json) { try { w = await api('/doi-mat-khau', null, 'POST', { ver, bytes, moi: b.auth }); } catch (e) { if (!(e.code === '400' && e.loi !== 'auth_sai' || e.status === 415)) throw e; ph.json = 1; } }
          if (!w) w = await api('/doi-mat-khau', { authMoi: b.auth, blob: b64(bytes), ifVer: ver });
          ph.ver = +w.ver || ver + 1; if (w.token) ph.token = w.token; break;
        }
        catch (e) { if (e.code !== '409' || i === 3) throw e; }
      }
      enc = b.enc; await K.dat(b.enc); ph.luc = now(); ph.cho = 0; luuPh(); dat('xong', { luc: ph.luc, loi: '' }); return true;
    }
    async function xoaTaiKhoan() { if (!ph || !ph.token) throw err('401', 'Chưa đăng nhập'); await api('/xoa-tai-khoan', {}); await dangXuat({ giuDuLieu: true, khongGoi: true }); return true; }

    // Hẹn giờ trên trình duyệt: mở app, quay lại màn hình, có mạng lại, mỗi 60 giây khi đang hiện
    function bat() {
      if (!hen || typeof document === 'undefined') return;
      document.addEventListener('visibilitychange', () => { if (!document.hidden) dongBoNgay(); });
      addEventListener('online', () => dongBoNgay());
      setInterval(() => { if (!document.hidden && navigator.onLine !== false) dongBoNgay(); }, 60000);
      if (ph && ph.token) setTimeout(dongBoNgay, 800);
    }
    const trangThai = () => ({ ...tt, email: ph && ph.email || '', daDangNhap: !!(ph && ph.token), url: url() });
    const datUrl = u => { ls.setItem('dongbo.url', String(u || '').trim()); if (ph) { ph.url = String(u || '').trim(); luuPh(); } };
    return { gio, lechGio: () => (ph && ph.token ? lech : 0), on, dangKy, dangNhap, dangXuat, doiMatKhau, xoaTaiKhoan, dongBoNgay, daGhi, bat, trangThai, datUrl, _goi: () => goi(ls, SO().CLEAN, keysOf(SO())) };
  }

  const lib = { tao, khoa, goi, maHoa, giaiMa, chotMa, ITER, KEYS, EXTRA };
  if (typeof module !== 'undefined' && module.exports) module.exports = lib;
  if (root && root.localStorage && typeof document !== 'undefined') { const D = tao({ ls: root.localStorage }); root.DongBo = { ...D, lib }; D.bat(); }
})(typeof window !== 'undefined' ? window : null);
