// Cài đặt → Đồng bộ nhiều máy, và chấm trạng thái ở đầu Tổng quan.
// Lõi mã hóa + vòng đồng bộ nằm ở dong-bo.js (window.DongBo: trangThai, on('trangthai'|'gop'), dangKy, dangNhap, dongBoNgay, doiMatKhau, dangXuat, xoaTaiKhoan, datUrl).
// Chưa đăng nhập thì tệp này chỉ vẽ phần Cài đặt, không gửi gì đi đâu.
(() => {
  const $ = id => document.getElementById(id), S = window.SO, C = window.DONG_BO_CAU_HINH;
  const box = $('dbD'); if (!box || !S) return;
  const E = S.E, DB = () => window.DongBo && typeof DongBo.trangThai === 'function' ? DongBo : null;
  const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
  let tab = 'vao', panel = '', busy = '', msg = '', bad = false, last = null;

  // trạng thái của dong-bo.js → dạng dùng ở đây: { dangNhap, email, tt: 'ok'|'dang'|'cho'|'loi', luc, loi, lai }
  const st = () => { const d = DB(); let x = {}; try { x = d && d.trangThai() || {}; } catch (e) { } const t = x.trangThai; return { dangNhap: !!x.daDangNhap, email: x.email || '', tt: t === 'xong' ? 'ok' : t === 'tat' ? 'ok' : t || 'ok', luc: x.luc || 0, loi: x.loi || '', lai: !!x.dangNhapLai }; };
  const p2 = n => String(n).padStart(2, '0');
  const luc = t => { const d = new Date(t), n = new Date(); return (d.toDateString() === n.toDateString() ? '' : `${d.getDate()}/${d.getMonth() + 1} `) + `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const TT = s => !s.dangNhap ? '' : s.tt === 'dang' ? 'Đang đồng bộ…' : s.tt === 'cho' ? 'Chờ mạng, sẽ tự đồng bộ khi có mạng' : s.tt === 'loi' ? 'Lỗi: ' + String(s.loi || 'chưa đồng bộ được').replace(/[.。]\s*$/, '') + (s.lai ? '. Bấm Đăng xuất (giữ sổ) rồi đăng nhập lại.' : '') : s.luc ? 'Đã đồng bộ lúc ' + luc(s.luc) : 'Đã đăng nhập';
  const loi = e => e && e.message ? e.message : e && e.code ? S.why(e) : 'Chưa làm được, bạn thử lại nhé.';
  const say = (t, x) => { msg = t; bad = !!x; };
  const fld = (id, lab, type, ac, extra = '') => `<label class="fld"><span>${lab}</span><input id="${id}" type="${type}" autocomplete="${ac}" autocapitalize="none" autocorrect="off" spellcheck="false"${extra}></label>`;
  const btns = (...b) => `<div class="dbb">${b.join('')}</div>`;
  const B = (act, t, cls = '') => `<button type="button" class="btn ${cls}" data-db="${act}"${busy ? ' disabled' : ''}>${t}</button>`;

  function dot(s) {
    const d = $('dbDot'); if (!d) return;
    d.hidden = !s.dangNhap; if (!s.dangNhap) return;
    d.dataset.tt = s.tt || 'ok'; d.setAttribute('aria-label', TT(s)); d.title = TT(s);
  }
  function foot(s) {
    const f = $('dbF'), p = $('dbPriv');
    if (f) f.textContent = s.dangNhap ? 'Sổ được mã hóa bằng mật khẩu của bạn ngay trên máy trước khi gửi; máy chủ chỉ giữ bản đã mã hóa. Không gửi giao diện, tài khoản nhận tiền, ảnh hóa đơn.'
      : 'Dùng một sổ trên nhiều máy (iPhone, iPad, Android). Miễn phí. Không có email xác minh: email chỉ là tên tài khoản, nhớ gõ đúng.';
    if (p) p.textContent = s.dangNhap ? 'Sổ được mã hóa trên máy rồi mới gửi lên máy chủ đồng bộ của bạn.' : 'Dữ liệu chỉ nằm trên máy này, không gửi đi đâu.';
  }

  function draw() {
    const s = st(), d = DB(), url = C ? C.diaChi() : ''; last = s; dot(s); foot(s);
    let h = '';
    if (!d) h = `<p class="dbq">Đồng bộ chưa sẵn sàng trên máy này. Tải lại trang rồi thử lại.</p>`;
    else if (!s.dangNhap && !url) h = `<p class="dbq">Chưa có địa chỉ máy chủ đồng bộ. Sau khi triển khai máy chủ trên Cloudflare, điền địa chỉ ở mục bên dưới.</p>`;
    else if (!s.dangNhap) {
      const moi = tab === 'moi';
      h = `<div class="seg dbseg" role="tablist" aria-label="Tài khoản"><button type="button" role="tab" class="${moi ? '' : 'on'}" aria-selected="${!moi}" data-db="tab-vao">Đăng nhập</button><button type="button" role="tab" class="${moi ? 'on' : ''}" aria-selected="${moi}" data-db="tab-moi">Đăng ký</button></div>
        <form id="dbForm" novalidate>${fld('dbEmail', 'Email', 'email', 'username', ' inputmode="email" maxlength="200"')}${fld('dbMk', 'Mật khẩu (ít nhất 8 ký tự)', 'password', moi ? 'new-password' : 'current-password', ' maxlength="200"')}${moi ? fld('dbMk2', 'Nhập lại mật khẩu', 'password', 'new-password', ' maxlength="200"') : ''}
        <p class="dbwarn" role="note">Quên mật khẩu thì không khôi phục được dữ liệu trên mạng. Dữ liệu trên máy và bản sao lưu vẫn còn.</p>
        <button type="submit" class="btn wide"${busy ? ' disabled' : ''}>${busy || (moi ? 'Tạo tài khoản' : 'Đăng nhập')}</button></form>`;
    } else {
      h = `<div class="cell dbme"><i class="tile" data-ic="users"></i><span><b>${E(s.email || '')}</b><small id="dbTt" role="status">${E(TT(s))}</small></span></div>
        <button type="button" class="cell" data-db="ngay"${busy ? ' disabled' : ''}><i class="tile" data-ic="restore"></i><span>Đồng bộ ngay</span></button>
        <button type="button" class="cell" data-db="p-doimk" aria-expanded="${panel === 'doimk'}"><i class="tile" data-ic="lock"></i><span>Đổi mật khẩu</span></button>
        ${panel === 'doimk' ? `<form class="dbp" id="dbDoi" novalidate>${fld('dbCu', 'Mật khẩu đang dùng', 'password', 'current-password')}${fld('dbMoi', 'Mật khẩu mới (ít nhất 8 ký tự)', 'password', 'new-password')}${fld('dbMoi2', 'Nhập lại mật khẩu mới', 'password', 'new-password')}<p class="dbq">Các máy khác sẽ phải đăng nhập lại bằng mật khẩu mới.</p>${btns(`<button type="submit" class="btn"${busy ? ' disabled' : ''}>${busy || 'Đổi mật khẩu'}</button>`, B('dong', 'Thôi', 'soft'))}</form>` : ''}
        <button type="button" class="cell" data-db="p-ra" aria-expanded="${panel === 'ra'}"><i class="tile" data-ic="left"></i><span>Đăng xuất</span></button>
        ${panel === 'ra' ? `<div class="dbp"><p class="dbq">Đăng xuất khỏi máy này. Sổ trên máy này nên:</p>${btns(B('ra-giu', 'Giữ lại trên máy'), B('ra-xoa', 'Xóa khỏi máy này', 'dbred'), B('dong', 'Thôi', 'soft'))}<p class="dbq">Chỉ xóa sau khi đã gửi hết thay đổi lên mạng. Bản chụp tự động trong Cài đặt vẫn giữ.</p></div>` : ''}
        <button type="button" class="cell dbx" data-db="p-xoa" aria-expanded="${panel === 'xoa'}"><i class="tile" data-ic="trash"></i><span>Xóa tài khoản trên mạng</span></button>
        ${panel === 'xoa' ? `<div class="dbp"><p class="dbq">Xóa vĩnh viễn sổ của bạn trên máy chủ đồng bộ. Sổ trên các máy vẫn còn nhưng thôi đồng bộ. Không hoàn tác được.</p>${btns(B('xoa-co', 'Xóa vĩnh viễn', 'dbred'), B('dong', 'Thôi', 'soft'))}</div>` : ''}`;
    }
    if (busy) h += `<p class="dbq dbbusy" role="status">${E(busy)}</p>`;
    else if (msg) h += `<p class="dbmsg${bad ? ' bad' : ''}" role="${bad ? 'alert' : 'status'}">${E(msg)}</p>`;
    // địa chỉ máy chủ: luôn ở cuối, thu gọn khi đã có
    const khoa = !!s.dangNhap;
    h += `<details class="dbdc"${!url || panel === 'dc' ? ' open' : ''}><summary>Địa chỉ máy chủ đồng bộ</summary>
      <label class="fld"><span>${url ? 'Đang dùng: ' + E(url) : 'Chưa có'}</span><input id="dbUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://so-thu-chi.ten-ban.workers.dev" value="${E(C && C.rieng() ? url : '')}"${khoa ? ' disabled' : ''}></label>
      ${khoa ? '<p class="dbq">Đăng xuất trước khi đổi địa chỉ.</p>' : btns(B('dc-luu', 'Lưu địa chỉ'), C && C.rieng() ? B('dc-goc', 'Về mặc định', 'soft') : '')}</details>`;
    box.innerHTML = h;
    window.SO && S.ic && box.querySelectorAll('[data-ic]').forEach(i => { if (!i.firstChild) i.innerHTML = S.ic(i.dataset.ic); });
  }
  // Trạng thái đổi thường xuyên (mỗi 60 giây): chỉ sửa dòng trạng thái, không vẽ lại ô đang gõ
  function soft() {
    const s = st(); dot(s);
    if (!last || !!last.dangNhap !== !!s.dangNhap || last.email !== s.email || !$('dbTt')) return draw();
    last = s; $('dbTt').textContent = TT(s);
  }

  async function run(label, job, ok) {
    if (busy) return; busy = label; say(''); draw();
    try { const r = await job(); busy = ''; if (ok) say(typeof ok === 'function' ? ok(r) : ok); } catch (e) { busy = ''; say(loi(e), true); }
    draw();
  }
  const val = id => ($(id) || {}).value || '';
  // Hỏi thử máy chủ vừa điền (GET /suc-khoe, không gửi gì của sổ): biết ngay địa chỉ sai hay bị trình duyệt chặn
  async function thu(u) {
    let ok = false; try { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000), r = await fetch(u + '/suc-khoe', { signal: c.signal, cache: 'no-store', credentials: 'omit' }); clearTimeout(t); const j = await r.json(); ok = r.ok && j && j.ten === 'so-thu-chi-dong-bo'; } catch (e) { }
    if (busy || st().dangNhap) return;
    say(ok ? 'Đã lưu địa chỉ. Máy chủ đồng bộ đang trả lời.' : 'Đã lưu địa chỉ nhưng chưa kết nối được máy chủ. Kiểm tra lại địa chỉ hoặc mạng.' + (/\.workers\.dev$/.test(new URL(u).hostname) ? '' : ' Miền không phải *.workers.dev cần được chủ app cho phép trong index.html.'), !ok); draw();
  }

  box.addEventListener('submit', e => {
    e.preventDefault(); const d = DB(); if (!d) return;
    if (e.target.id === 'dbForm') {
      const email = val('dbEmail').trim().toLowerCase(), mk = val('dbMk'), moi = tab === 'moi';
      if (!EMAIL.test(email)) return say('Email chưa đúng.', true), draw(), $('dbEmail') && ($('dbEmail').value = email);
      if (mk.length < 8) return say('Mật khẩu cần ít nhất 8 ký tự.', true), draw(), $('dbEmail').value = email;
      if (moi && mk !== val('dbMk2')) return say('Hai lần nhập mật khẩu chưa giống nhau.', true), draw(), $('dbEmail').value = email;
      run('Đang mở khóa…', () => moi ? d.dangKy(email, mk) : d.dangNhap(email, mk),
        r => (moi ? 'Đã tạo tài khoản. Sổ trên máy này được mã hóa và gửi lên.' : r && r.may && r.mang ? `Đã gộp ${r.may} khoản trên máy này với ${r.mang} khoản trên mạng, không ghi đè khoản nào.` : 'Đã đăng nhập. Sổ sẽ tự đồng bộ giữa các máy.'));
    } else if (e.target.id === 'dbDoi') {
      const cu = val('dbCu'), moi = val('dbMoi');
      if (moi.length < 8) return say('Mật khẩu mới cần ít nhất 8 ký tự.', true), draw();
      if (moi !== val('dbMoi2')) return say('Hai lần nhập mật khẩu mới chưa giống nhau.', true), draw();
      if (moi === cu) return say('Mật khẩu mới đang giống mật khẩu cũ.', true), draw();
      run('Đang đổi mật khẩu…', async () => { await d.doiMatKhau(cu, moi); panel = ''; }, 'Đã đổi mật khẩu. Máy khác cần đăng nhập lại.');
    }
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-db]'); if (!b || b.disabled) return;
    const a = b.dataset.db, d = DB();
    if (a === 'tab-vao' || a === 'tab-moi') { const em = val('dbEmail'); tab = a.slice(4); say(''); draw(); $('dbEmail') && ($('dbEmail').value = em); return; }
    if (a.startsWith('p-')) { panel = panel === a.slice(2) ? '' : a.slice(2); say(''); return draw(); }
    if (a === 'dong') { panel = ''; return draw(); }
    if (a === 'dc-luu' || a === 'dc-goc') {
      let u = ''; try { u = C.datDiaChi(a === 'dc-goc' ? '' : val('dbUrl')); say(u ? 'Đã lưu địa chỉ. Đang hỏi thử máy chủ…' : 'Đã xóa địa chỉ riêng, dùng mặc định.'); } catch (x) { say(loi(x), true); }
      panel = 'dc'; draw(); panel = '';
      if (u) thu(u);
      return;
    }
    if (!d) return;
    if (a === 'ngay') run('Đang đồng bộ…', () => d.dongBoNgay(), ok => ok ? '' : st().loi || 'Chưa đồng bộ được.');
    if (a === 'ra-giu') { run('Đang đăng xuất…', async () => { await d.dangXuat({ giuDuLieu: true }); panel = ''; }, 'Đã đăng xuất. Sổ vẫn nằm trên máy này.'); }
    // Xóa sổ trên máy chỉ khi vừa gửi hết thay đổi lên mạng thành công; không thì giữ nguyên
    if (a === 'ra-xoa') { run('Đang gửi nốt thay đổi…', async () => { if (!await d.dongBoNgay()) throw new Error('Chưa gửi được thay đổi lên mạng nên chưa xóa sổ trên máy này. Thử lại khi có mạng.'); await d.dangXuat({ giuDuLieu: false }); panel = ''; }, 'Đã đăng xuất và xóa sổ khỏi máy này.'); }
    if (a === 'xoa-co') { run('Đang xóa…', async () => { await d.xoaTaiKhoan(); panel = ''; }, 'Đã xóa tài khoản trên mạng. Sổ trên máy này vẫn còn.'); }
  });

  // 'gop': lần đầu đăng nhập trên máy đã có sổ — báo trước khi gộp (dong-bo.js gộp ngay sau đó, không ghi đè)
  const nghe = () => { const d = DB(); if (d && typeof d.on === 'function') try { d.on('trangthai', soft); d.on('gop', g => { if (g && g.may && g.mang) { say(`Sẽ gộp ${g.may} khoản trên máy này với ${g.mang} khoản trên mạng, không ghi đè khoản nào.`); busy = 'Đang gộp…'; draw(); } }); } catch (e) { } };
  draw(); nghe();
  window.DONG_BO_UI = { draw };
})();
