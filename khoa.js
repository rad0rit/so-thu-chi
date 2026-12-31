// Khoá Sổ vàng bằng Face ID / Touch ID (passkey của máy, WebAuthn). Không có máy chủ: đây là khoá màn hình trên máy này,
// dữ liệu vàng vẫn nằm trong bộ nhớ trình duyệt như phần còn lại của sổ. Bật khoá chỉ lưu trên máy này, không vào bản sao, không đồng bộ.
// Mở xong giữ 5 phút, rời app (chuyển app, khoá máy) là khoá lại ngay.
(function () {
  const KEY = 'sothuchi.vang.khoa', GIU = 5 * 60e3;
  let den = 0, timer = 0;
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const doc = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o.id === 'string' && o.id ? o : null; } catch (e) { return null; } };
  const bao = () => { try { dispatchEvent(new Event('sothuchi-khoa')); } catch (e) { } };
  const coThe = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  async function coMay() { if (!coThe()) return false; try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } }
  function giu() { den = Date.now() + GIU; clearTimeout(timer); timer = setTimeout(() => { den = 0; bao(); }, GIU + 50); }
  function khoaLai() { if (den) { den = 0; clearTimeout(timer); bao(); } }
  // Kiểm tra lại phần máy trả về: đúng thử thách, đúng loại, đúng trang, và cờ "đã xác minh người dùng" (Face ID / Touch ID / mật mã máy)
  function dung(res, ch, loai) {
    const c = JSON.parse(new TextDecoder().decode(res.clientDataJSON));
    if (c.type !== loai || c.challenge !== b64(ch) || c.origin !== location.origin) return false;
    const ad = res.authenticatorData ? new Uint8Array(res.authenticatorData) : res.getAuthenticatorData ? new Uint8Array(res.getAuthenticatorData()) : null;
    return !ad || ad.length > 32 && (ad[32] & 0x05) === 0x05;
  }
  const loi = e => e && e.name === 'NotAllowedError' ? 'Đã huỷ hoặc hết giờ.' : e && e.name === 'InvalidStateError' ? 'Máy này đã có khoá cho Sổ vàng.' : 'Máy này chưa dùng được Face ID / Touch ID cho trang web.';
  // Tạo passkey trên máy (luôn hỏi Face ID / Touch ID hoặc mật mã máy). Dùng để bật khoá, và để đăng ký lại khi passkey cũ đã bị xoá.
  async function bat() {
    if (!await coMay()) throw new Error('Máy này chưa có Face ID / Touch ID cho trang web (cần iOS 16 trở lên và đã bật Face ID / mật mã).');
    const ch = rnd(32);
    let cr;
    try {
      cr = await navigator.credentials.create({ publicKey: {
        rp: { name: 'Sổ thu chi' }, user: { id: rnd(16), name: 'so-vang', displayName: 'Sổ vàng' }, challenge: ch,
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
    } catch (e) { throw new Error(loi(e)); }
    if (!cr || !dung(cr.response, ch, 'webauthn.create')) throw new Error('Không xác minh được, thử lại nhé.');
    localStorage.setItem(KEY, JSON.stringify({ id: b64(cr.rawId), at: new Date().toISOString().slice(0, 10) }));
    giu(); bao(); return true;
  }
  let dang = null;
  // Mở khoá: hỏi Face ID / Touch ID. Gọi ngay trong lúc người dùng chạm (Safari cần thao tác chạm)
  function mo() {
    const o = doc(); if (!o) return Promise.resolve(true);
    if (Date.now() < den) { giu(); return Promise.resolve(true); }
    if (dang) return dang;
    const ch = rnd(32);
    dang = navigator.credentials.get({ publicKey: { challenge: ch, allowCredentials: [{ type: 'public-key', id: unb64(o.id), transports: ['internal', 'hybrid'] }], userVerification: 'required', timeout: 60000 } })
      .then(a => { if (!a || b64(a.rawId) !== o.id || !dung(a.response, ch, 'webauthn.get')) throw new Error('Không xác minh được, thử lại nhé.'); giu(); bao(); return true; },
        e => { throw new Error(loi(e)); })
      .finally(() => { dang = null; });
    return dang;
  }
  async function tat() { await mo(); localStorage.removeItem(KEY); bao(); return true; }
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') khoaLai(); });
  addEventListener('pagehide', khoaLai);
  window.Khoa = {
    coThe, coMay, bat, mo, tat, khoaLai,
    dangBat: () => !!doc(),
    // true: phải mở khoá mới xem được
    dangKhoa: () => !!doc() && Date.now() >= den,
  };
})();
