// Sổ vàng (tích sản): thẻ "Tích sản" ở Tổng quan và màn #vang. Đặc tả plan/v9/VANG-BA.md, VANG-PM.md, VANG-CHOT.md.
// Dữ liệu: khóa sothuchi.ts của app.js ([id, món]), mọi lần ghi đi qua SO.commit nên có hoàn tác, đồng bộ, sao lưu.
// Tính toán: ts-tinh.js (window.TsTinh). Nhập Excel: ts-nhap.js (TsNhap) + Statement.sheetRows. Giá: gia.js (window.Gia).
// Khoản chi / thu "Bán tích sản" trong sổ: ts-so.js (window.TsSo). Thiếu tệp nào thì màn vẫn mở, phần đó dùng dự phòng nhỏ ở đây.
(function () {
  const S = window.SO; if (!S) return;
  const $ = i => document.getElementById(i), E = S.E, vnd = S.vnd, ic = S.ic, PRE = 'sothuchi.';
  const T = () => window.TsTinh, TOI = 'Tôi', AN = PRE + 'vang.an', MD = ['Bán', 'Mua đất', 'Đổi'];
  const MA = [['SJC-MIENG', 'SJC miếng'], ['SJC-NHAN', 'SJC nhẫn'], ['DOJI-NHAN', 'DOJI nhẫn'], ['PNJ-NHAN', 'PNJ nhẫn'], ['BTMH-24K', 'Bảo Tín Mạnh Hải 24K'], ['HT-24K', 'Huy Thanh 24K']];
  // Đơn vị số lượng lấy từ ts-tinh.js (slmOf({sl: 1}) = số phần của một chỉ), để đổi đơn vị chỉ cần sửa một nơi
  const DV = () => { const t = T(); if (!t) return 10000; const d = t.DV || t.MOT_CHI || t.slmOf({ sl: 1 }); return d > 0 ? d : 10000; };
  const slm = x => T() ? T().slmOf(x) : +x.slm || 0;
  const chi = n => (n / DV()).toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  const nuTrang = x => /n[ữu]\s*trang/i.test((x.loai || '') + ' ' + (x.maGia || '').replace(/-/g, ' '));
  const soMon = x => Number.isInteger(x.mon) && (x.mon > 1 || x.mon >= 1 && nuTrang(x)) ? ` · ${x.mon} món` : '';
  const dmy = d => d && /^\d{4}-\d\d-\d\d/.test(d) ? +d.slice(8, 10) + '/' + +d.slice(5, 7) + '/' + d.slice(0, 4) : '';
  const hm = t => { if (typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t)) return dmy(t); const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' }); };
  let an = false; try { an = localStorage.getItem(AN) === '1'; } catch (e) { }
  const tien = n => an ? '•••••' : vnd(n) + 'đ';
  // Lãi/lỗ: có dấu và có chữ (không chỉ dựa vào màu)
  const lai = (n, ngan) => n == null ? '<span class="vgm">chưa có giá</span>' : an ? '<span class="vgm">•••••</span>' : `<span class="${n < 0 ? 'vgd' : 'vgu'}">${n < 0 ? '−' : '+'}${vnd(Math.abs(n))}đ${ngan ? '' : n < 0 ? ' lỗ' : ' lãi'}</span>`;
  const laGia = x => window.Gia && Gia.laGia ? Gia.laGia(x) : !!x && x.kieu === 'gia'; // mục giá tay (gia.js) nằm chung sothuchi.ts, không phải món
  const items = () => [...S.mem().ts].map(([id, d]) => ({ ...d, id })).filter(x => !laGia(x));
  const toiOf = x => (x.chu || TOI) === TOI;
  // Khoá Face ID / Touch ID (khoa.js). Thiếu khoa.js thì không khoá
  const K = () => window.Khoa, khoa = () => !!(K() && K().dangKhoa());

  // ----- giá: gia.js (Gia.layBang gộp giá tự động trên máy với giá tay trong sothuchi.ts). Thiếu gia.js: chỉ giá tay trong ts. -----
  const G = {
    bang() { try { if (window.Gia && Gia.layBang) return Gia.layBang(S.mem().ts); } catch (e) { } const o = {}; for (const [, x] of S.mem().ts) if (laGia(x) && x.mua && !x.tuDong) o[x.maGia] = { mua: x.mua, ban: x.ban || null, at: x.ngayGia || '', nguon: x.nguon || 'Nhập tay', tay: true }; return o; },
    meta() { try { return window.Gia && Gia.doc ? { ...Gia.doc(), coMay: !!(Gia.coSo && Gia.coSo()) } : {}; } catch (e) { return {}; } },
    co: () => !!(window.Gia && Gia.lay && Gia.coSo && Gia.coSo()),
    lay: ep => window.Gia && Gia.lay ? Gia.lay(ep ? { ep: true } : undefined) : Promise.resolve(null),
    moTa: g => window.Gia && Gia.moTa ? Gia.moTa(g) : g ? (g.tay ? 'Nhập tay' : 'Tự động') + (g.at ? ' · ' + dmy(g.at) : '') : 'Chưa có giá, hãy nhập tay.',
    ten: k => window.Gia && Gia.ten ? Gia.ten(k) : (MA.find(m => m[0] === k) || [])[1] || k,
    ma: () => window.Gia && Array.isArray(Gia.MA) ? Gia.MA.map(m => m.ma) : MA.map(m => m[0]),
    // giá tay là một mục trong sothuchi.ts: [id, mục]
    tay(ma, v) { if (window.Gia && Gia.tay) return Gia.tay(ma, v); if (!(v.mua > 0)) throw new Error('Nhập giá tiệm mua lại.'); return ['gia-' + ma, { kieu: 'gia', nhom: 'vang', maGia: ma, mua: v.mua, ...(v.ban ? { ban: v.ban } : {}), ngayGia: S.today(), nguon: v.nguon || 'Nhập tay', slm: 1, tong: 0 }]; },
    tuDong(x) { if (window.Gia && Gia.dungTuDong) return Gia.dungTuDong(x); const y = { ...x, tuDong: 1 }; delete y.upd; delete y.id; return y; },
    tuBang: b => window.Gia && Gia.tuBangNhap ? Gia.tuBangNhap(b) : Object.entries(b || {}).filter(([, g]) => g.mua).map(([k, g]) => G.tay(k, { mua: g.mua, ban: g.ban, nguon: g.nguon })),
  };

  // ----- khoản trong sổ: ts-so.js nếu có; không thì ghi khoản chi Tích sản / thu "Bán tích sản" đơn giản -----
  const INV = 'Tích sản, đầu tư', SELL = 'Bán tích sản';
  // Trong commit; món phải đã nằm trong m.ts (TsSo đọc rồi ghi lại kèm mã khoản)
  const SO2 = {
    chi(m, id, o) { if (window.TsSo && TsSo.taoMua) return TsSo.taoMua(m, id, o); const x = m.ts.get(id), t = S.uid(); S.put(m, 'tx', t, S.body({ type: 'chi', amount: x.tong, desc: 'Mua vàng ' + (x.ten || x.loai || ''), cat: INV, src: o.src || '', date: x.ngayMua || S.today(), said: '', ts: id, ...(o.gop > 1 ? { gop: o.gop } : {}) })); S.put(m, 'ts', id, { ...x, tx: t }); return t; },
    thu(m, ids, o) { if (window.TsSo && TsSo.taoBan) return TsSo.taoBan(m, ids, o); const t = S.uid(); S.put(m, 'tx', t, S.body({ type: 'thu', amount: o.amount, desc: 'Bán vàng', cat: SELL, src: o.src || '', date: o.date || S.today(), said: '', ts: ids.join(',') })); for (const id of ids) S.put(m, 'ts', id, { ...m.ts.get(id), txBan: t }); return t; },
    bo(m, id) { if (window.TsSo && TsSo.boNoi) TsSo.boNoi(m, id); },
    lech: id => { try { return window.TsSo && TsSo.lech ? TsSo.lech(S.mem(), id) : []; } catch (e) { return []; } },
  };

  // ----- thẻ "Tích sản" ở Tổng quan: một chạm mở màn vàng; nút mắt ẩn số (nhớ trên máy) -----
  function the() {
    const t = T(), L = items(), mine = L.filter(toiOf);
    let sub = 'Ghi vàng đã mua, nhập từ Excel', big = 'Sổ vàng';
    if (khoa()) sub = 'Đã khoá, chạm để mở bằng Face ID / Touch ID';
    else if (t && L.length) {
      const d = t.dinhGia(mine, G.bang(), x => (x.nhom || 'vang') === 'vang'), g = d.tong;
      big = an ? '••• chỉ vàng' : `${chi(g.slm)} chỉ vàng`;
      sub = g.n ? (g.lai == null ? 'Chưa có giá để tạm tính' : `Tạm tính ${an ? 'lãi •••••' : (g.lai < 0 ? 'lỗ ' : 'lãi ') + vnd(Math.abs(g.lai)) + 'đ'}${g.thieuGia ? `, ${g.thieuGia} món chưa có giá` : ''}`) : 'Không còn món nào đang giữ';
      if (!mine.length) sub = 'Chỉ có vàng của người khác';
    }
    return `<div class="group which vgcard"><button type="button" class="cell" data-govang aria-label="Tích sản: ${E(big)}. ${E(sub)}"><i class="tile vgt" aria-hidden="true">${svgVang}</i><span><b class="vgk">Tích sản</b> <span class="n">${E(big)}</span><small>${E(sub)}</small></span>${ic('right')}</button>${L.length ? `<button type="button" class="vgeye" data-vang-an aria-pressed="${an}" aria-label="${an ? 'Hiện số tiền' : 'Ẩn số tiền'}">${eye(an)}</button>` : ''}</div>`;
  }
  const svgVang = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 18.5h17l-2.3-5.5H5.8ZM7.2 13l1.8-4.5h6l1.8 4.5M9.8 8.5 12 4.5l2.2 4"/></svg>';
  const eye = off => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12ZM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z${off ? 'M4 4l16 16' : ''}"/></svg>`;
  function doiAn() { an = !an; try { an ? localStorage.setItem(AN, '1') : localStorage.removeItem(AN); } catch (e) { } S.draw(); }

  // ----- màn #vang -----
  const st = { tab: 'ds', chu: TOI, loai: '', tt: 'giu', cc: false, chon: null };
  let layLuc = 0;
  // cham: gọi từ một lần chạm, mở khoá luôn (Safari chỉ cho hỏi Face ID khi người dùng vừa chạm)
  function moKhoa() { const k = K(); if (!k) return; const e = $('vKErr'); if (e) e.textContent = ''; k.mo().then(() => S.draw(), er => { const x = $('vKErr'); if (x) x.textContent = er.message; }); }
  function mo(cham) { if (cham && khoa()) moKhoa(); if (S.view() !== 'vang') S.go('vang', true); if (G.co() && Date.now() - layLuc > 6e4) { layLuc = Date.now(); G.lay().then(() => S.view() === 'vang' && S.draw(), () => { }); } if (location.hash !== '#vang') try { history.replaceState(null, '', '#vang'); } catch (e) { } }
  function ve() { st.chon = null; try { if (location.hash === '#vang') history.replaceState(null, '', location.pathname + location.search); } catch (e) { } S.go('home'); }
  const locChu = x => st.chu === '*' || (x.chu || TOI) === st.chu;
  function draw() {
    const t = T(), body = $('vang'), hero = $('vHero'); if (!body) return;
    const kh = khoa(); $('vEye').hidden = kh; $('vAdd').hidden = kh;
    if (kh) {
      if (dlg().open) dlg().close();
      hero.innerHTML = `<div class="vlock"><i class="tile" aria-hidden="true">${ic('lock')}</i><h1 class="vlh">Sổ vàng đang khoá</h1><p class="cmp">Mở bằng Face ID hoặc Touch ID để xem.</p><button type="button" class="btn wide" data-vmo>Mở khoá</button><p class="err" id="vKErr" role="alert"></p></div>`;
      body.innerHTML = '<p class="foot vlockf">Không mở được (đã xoá passkey “Sổ vàng” trong Mật khẩu)? <button type="button" class="link" data-vdk>Đăng ký lại Face ID</button></p>';
      return;
    }
    $('vEye').innerHTML = eye(an); $('vEye').setAttribute('aria-pressed', an); $('vEye').setAttribute('aria-label', an ? 'Hiện số tiền' : 'Ẩn số tiền');
    if (!t) { hero.innerHTML = ''; body.innerHTML = '<p class="empty">Chưa tải được phần tính vàng. Tải lại trang giúp nhé.</p>'; return; }
    const L = items(), gia = G.bang(), chus = [...new Set([TOI, ...L.map(x => x.chu || TOI)])];
    if (st.chu !== '*' && !chus.includes(st.chu)) st.chu = TOI;
    const d = t.dinhGia(L.filter(locChu), gia), g = d.tong, who = st.chu === '*' ? 'mọi người' : st.chu === TOI ? 'bạn' : st.chu;
    const newest = Object.entries(gia).filter(([k]) => L.some(x => x.maGia === k && t.ttOf(x) === 'giu')).map(([, v]) => v).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    const meta = G.meta(), giaT = newest ? `Giá tiệm mua lại ${newest.tay ? 'nhập tay' : 'tự động'} ${newest.luc ? hm(newest.luc) : dmy(newest.at)}${newest.cu ? ', cũ hơn 2 ngày' : ''}` : 'Chưa có giá: mở Bảng giá để nhập';
    hero.innerHTML = `<h1 class="vh">Sổ vàng</h1><p class="lab">Đang giữ (của ${E(who)})</p><p class="num n">${an ? '•••' : chi(g.slm)}<small>chỉ</small></p><p class="cmp">${E(giaT)}${d.cu.length && !/cũ hơn/.test(giaT) ? ' · <b>có giá cũ hơn 2 ngày</b>' : ''}${meta.loi ? ' · ' + E(meta.loi) : ''}</p>
      <div class="duo hd3 trio"><div><span>Giá trị hôm nay</span><b class="n">${g.coGia ? tien(g.giaTri) : '—'}</b></div><div><span>Lãi tạm tính</span><b class="n">${g.lai == null ? '—' : an ? '•••••' : (g.lai < 0 ? '−' : '+') + vnd(Math.abs(g.lai))}</b></div><div><span>Không tính công</span><b class="n">${g.laiKC == null ? '—' : an ? '•••••' : (g.laiKC < 0 ? '−' : '+') + vnd(Math.abs(g.laiKC))}</b></div></div>`;
    // Lọc "Đã bán" / "Đã tặng" ở Danh sách: phần đầu đổi theo, tính trên đúng các món đang lọc (chủ, loại, chưa chắc)
    if (st.tab === 'ds' && (st.tt === 'ban' || st.tt === 'tang')) {
      const f = L.filter(x => locChu(x) && (!st.loai || (x.maGia || x.loai) === st.loai) && t.ttOf(x) === st.tt && (!st.cc || x.chuaChac)), rs = f.map(x => t.laiLo(x, gia));
      const sum = k => rs.reduce((n, r) => n + (r[k] || 0), 0), sl = f.reduce((n, x) => n + slm(x), 0), dau = n => an ? '•••••' : (n < 0 ? '−' : '+') + vnd(Math.abs(n));
      const ban = st.tt === 'ban', thieu = ban ? rs.filter(r => !r.thu).length : 0;
      hero.innerHTML = `<h1 class="vh">Sổ vàng</h1><p class="lab">${ban ? 'Đã bán' : 'Đã tặng'} (của ${E(who)})</p><p class="num n">${an ? '•••' : chi(sl)}<small>chỉ</small></p><p class="cmp">${f.length} món${thieu ? ` · ${thieu} món chưa ghi tiền bán` : ''}</p>`
        + (ban ? `<div class="duo hd3 trio"><div><span>Tiền bán được</span><b class="n">${tien(sum('thu'))}</b></div><div><span>Lãi đã chốt</span><b class="n">${dau(sum('lai'))}</b></div><div><span>Không tính công</span><b class="n">${dau(sum('laiKC'))}</b></div></div>`
          : `<div class="duo hd3"><div><span>Giá vốn đã tặng</span><b class="n">${tien(sum('von'))}</b></div></div>`);
    }
    const TABS = [['ds', 'Danh sách'], ['gia', 'Bảng giá'], ['bc', 'Báo cáo']];
    let h = `<div class="seg gseg vgtab" role="tablist" aria-label="Xem">${TABS.map(([k, l]) => `<button type="button" role="tab" id="vt-${k}" aria-selected="${st.tab === k}" aria-controls="vPane" class="${st.tab === k ? 'on' : ''}" data-vtab="${k}">${l}</button>`).join('')}</div><div id="vPane" role="tabpanel" aria-labelledby="vt-${st.tab}">`;
    h += st.tab === 'gia' ? paneGia(L, gia, d) : st.tab === 'bc' ? paneBc(L, gia) : paneDs(L, gia, chus);
    body.innerHTML = h + '</div>';
  }
  const pick = (id, name, o, v) => `<label class="chip sel${v ? ' on' : ''}"><span>${E((o.find(p => p[0] === v) || [])[1] || name)}</span>${ic('down')}<select id="${id}" aria-label="${E(name)}">${o.map(([k, l]) => `<option value="${E(k)}"${k === v ? ' selected' : ''}>${E(l)}</option>`).join('')}</select></label>`;
  function paneDs(L, gia, chus) {
    const t = T(), loais = [...new Set(L.map(x => x.maGia || x.loai || '').filter(Boolean))].sort();
    const TT = [['giu', 'Đang giữ'], ['ban', 'Đã bán'], ['tang', 'Đã tặng'], ['', 'Tất cả']];
    const f = L.filter(x => locChu(x) && (!st.loai || (x.maGia || x.loai) === st.loai) && (!st.tt || t.ttOf(x) === st.tt) && (!st.cc || x.chuaChac));
    f.sort((a, b) => String(b.ngayBan || b.ngayMua || '').localeCompare(String(a.ngayBan || a.ngayMua || '')) || (b.at || 0) - (a.at || 0));
    let h = `<div class="vgf">${pick('vChu', 'Chủ sở hữu', [...chus.map(c => [c, c === TOI ? 'Của tôi' : 'Của ' + c]), ['*', 'Mọi người']], st.chu)}${pick('vLoai', 'Loại', [['', 'Mọi loại'], ...loais.map(k => [k, k])], st.loai)}${pick('vTt', 'Trạng thái', TT, st.tt)}<button type="button" class="chip${st.cc ? ' on' : ''}" aria-pressed="${st.cc}" data-vcc>Chưa chắc</button></div>`;
    h += st.chon ? `<div class="vgact"><p class="foot">Chọn các món cùng một phiếu bán (${st.chon.size} món)</p><div class="acts"><button type="button" class="btn soft" data-vchon-thoi>Thôi</button><button type="button" class="btn wide" data-vchon-ban${st.chon.size ? '' : ' disabled'}>Bán ${st.chon.size || ''} món</button></div></div>`
      : `<div class="vgact"><button type="button" class="btn wide" data-vthem>${ic('plus')}Thêm vàng đã mua</button><div class="vgact2"><button type="button" class="pill" data-vchon>Bán nhiều món</button><button type="button" class="pill" data-vnhap>Nhập Excel</button></div></div>`;
    if (!f.length) return h + `<p class="empty">${L.length ? 'Không có món nào khớp.' : 'Chưa có vàng nào. Thêm món đã mua, hoặc nhập từ tệp Excel.'}</p>`;
    const sl = f.reduce((n, x) => n + slm(x), 0);
    h += `<p class="foot vgsum">${f.length} món · ${an ? '•••' : chi(sl)} chỉ</p><div class="group vglist">`;
    for (const x of f) {
      const r = t.laiLo(x, gia), tt = r.tt, on = st.chon && st.chon.has(x.id), can = !st.chon || tt === 'giu';
      const sub = [chi(slm(x)) + ' chỉ' + soMon(x), st.chu === '*' ? (x.chu || TOI) : '', x.ngayMua ? 'mua ' + dmy(x.ngayMua) : 'chưa rõ ngày mua', tt === 'ban' ? `bán ${dmy(x.ngayBan) || '(chưa rõ ngày)'}${x.mucDich && x.mucDich !== 'Bán' ? ', ' + x.mucDich : ''}` : tt === 'tang' ? 'đã tặng' + (x.ngayBan ? ' ' + dmy(x.ngayBan) : '') : '', x.chuaChac ? 'chưa chắc' : ''].filter(Boolean).map(E).join(' · ');
      const right = tt === 'tang' ? `<span class="rt"><b class="n">${tien(r.von)}</b><small>giá vốn</small></span>` : `<span class="rt"><b class="n">${r.thu == null ? '—' : tien(r.thu)}</b><small class="n">${lai(r.lai)}</small></span>`;
      h += `<button type="button" class="cell vgrow${on ? ' on' : ''}" data-vid="${E(x.id)}"${st.chon ? ` aria-pressed="${!!on}"${can ? '' : ' disabled'}` : ''}>${st.chon ? `<i class="vgck" aria-hidden="true">${on ? ic('check') : ''}</i>` : `<i class="tile vgb" aria-hidden="true">${E((x.hieu || x.maGia || 'V').slice(0, 4))}</i>`}<span>${E(x.ten || x.loai || x.maGia || 'Vàng')}<small>${sub}</small></span>${right}</button>`;
    }
    return h + '</div>';
  }
  function paneGia(L, gia, d) {
    const used = [...new Set(L.filter(x => T().ttOf(x) === 'giu').map(x => x.maGia).filter(Boolean))], all = [...new Set([...used, ...G.ma(), ...Object.keys(gia)])];
    const meta = G.meta(), may = G.co();
    let h = `<div class="vgact">${may ? `<button type="button" class="btn soft wide" data-vlay>${ic('restore')}<span>Lấy giá mới</span></button>` : ''}<p class="foot">Lãi/lỗ tính theo giá tiệm mua lại (đồng mỗi chỉ). ${may ? 'Sổ tự lấy giá mỗi ngày một lần. ' + E(meta.lay ? 'Lần lấy gần nhất ' + hm(meta.lay) + '.' : '') + (meta.loi ? ' ' + E(meta.loi) : '') : 'Chưa nối máy chủ giá nên dùng giá nhập tay.'} Chạm một dòng để sửa tay; giá tay được dùng cho tới khi bạn chọn “Dùng giá tự động”.</p></div><div class="group">`;
    for (const k of all) {
      const g = gia[k], dang = used.includes(k), old = g && g.cu;
      h += `<button type="button" class="cell" data-vgia="${E(k)}"><span>${E(G.ten(k))}${dang ? '' : ' <em class="vgm">(không còn giữ)</em>'}<small class="${old || (!g && dang) ? 'vgw' : ''}">${E(G.moTa(g))}</small></span><span class="rt"><b class="n">${g && g.mua ? vnd(g.mua) : '—'}</b><small class="n">bán ra ${g && g.ban ? vnd(g.ban) : '—'}</small></span></button>`;
    }
    return h + '</div>';
  }
  function paneBc(L, gia) {
    const t = T(), loc = x => locChu(x) && (x.nhom || 'vang') === 'vang', R = t.baoCao(L, gia, { loc }), sold = R.daBan;
    const row = (k, sub, v, l) => `<div class="cell"><span>${E(k)}<small>${sub}</small></span><span class="rt"><b class="n">${v}</b><small class="n">${l}</small></span></div>`;
    const grp = (title, rows) => rows.length ? `<h2>${title}</h2><div class="group">${rows.join('')}</div>` : '';
    const giu = o => Object.entries(o).sort((a, b) => b[1].slm - a[1].slm).map(([k, g]) => row(k || 'Chưa ghi', `${chi(g.slm)} chỉ · ${g.n} món · vốn ${tien(g.von)}${g.thieuGia ? ` · ${g.thieuGia} món chưa có giá` : ''}`, g.coGia ? tien(g.giaTri) : '—', lai(g.lai)));
    const ban = o => Object.entries(o).filter(([, g]) => g.n).sort((a, b) => String(b[0]).localeCompare(String(a[0]))).map(([k, g]) => row(k || 'Không có ngày bán', `${chi(g.slm)} chỉ · ${g.n} món · vốn ${tien(g.von)}`, tien(g.tien), lai(g.lai)));
    const tang = Object.entries((R.daTang || {}).theoNam || {}).filter(([, g]) => g.n).sort((a, b) => String(b[0]).localeCompare(String(a[0]))).map(([k, g]) => row(k ? 'Năm ' + k : 'Không có ngày', `${chi(g.slm)} chỉ · ${g.n} món`, tien(g.von), 'giá vốn'));
    let h = `<p class="foot">${st.chu === '*' ? 'Mọi người' : st.chu === TOI ? 'Vàng của bạn' : 'Vàng của ' + E(st.chu)}. Đổi ở bộ lọc chủ sở hữu trong Danh sách.</p>`;
    if (st.chu === '*') h += grp('Đang giữ theo chủ sở hữu', giu(R.giu.theoChu));
    h += grp('Đang giữ theo loại', giu(R.giu.theoMaGia));
    h += grp('Đã bán theo năm', ban(sold.theoNam).map(s => s.replace(/<div class="cell"><span>(\d{4})</, '<div class="cell"><span>Năm $1<')));
    h += grp('Đã bán theo mục đích', ban(sold.theoMucDich));
    if (sold.tong && sold.tong.n) h += `<p class="foot">Tổng đã bán ${chi(sold.tong.slm)} chỉ, lãi có công ${lai(sold.tong.lai)}, không công ${lai(sold.tong.laiKC)}.</p>`;
    h += grp('Đã tặng (không tính lãi/lỗ)', tang);
    // Hòa vốn: giá tiệm mua lại mỗi chỉ cần có để bán không lỗ (có công)
    const hv = L.filter(x => loc(x) && t.ttOf(x) === 'giu').map(x => ({ x, r: t.laiLo(x, gia) })).sort((a, b) => (a.r.cach ?? -1e15) - (b.r.cach ?? -1e15));
    h += grp('Bán hôm nay đã hòa vốn chưa?', hv.map(({ x, r }) => row(x.ten || x.loai || x.maGia, `${chi(r.slm)} chỉ${soMon(x)} · hòa vốn khi giá mua lại ${an ? '•••' : vnd(r.hoaVon || 0)}đ/chỉ${r.hoaVonKC != null && r.hoaVonKC !== r.hoaVon ? ` (không công ${an ? '•••' : vnd(r.hoaVonKC)})` : ''}`, r.giaMua ? (an ? '•••' : vnd(r.giaMua)) : '—', r.cach == null ? 'chưa có giá' : r.cach >= 0 ? `<span class="vgu">đã qua ${an ? '' : vnd(r.cach) + 'đ/chỉ'}</span>` : `<span class="vgd">còn thiếu ${an ? '' : vnd(-r.cach) + 'đ/chỉ'}</span>`)));
    const cc = R.chuaChac; if (cc.n) h += `<p class="foot">${cc.n}/${cc.tong} món “Chưa chắc”: ${Math.round((cc.pct || 0) * 100)}% giá vốn là ước tính.</p>`;
    return h + `<div class="vgact" style="margin-top:20px"><button type="button" class="btn soft wide" data-vcsv>${ic('sheet')}Xuất CSV mọi món (mở bằng Excel)</button></div>`;
  }

  // ----- tấm trượt dùng chung (dV): mua, sửa, bán, tặng, giá, nhập -----
  const dlg = () => $('dV');
  function moTam(title, html, tall) { $('hV').textContent = title; $('vBody').innerHTML = html; dlg().classList.toggle('tall', !!tall); if (!dlg().open) S.show(dlg(), 'hV'); else dlg().scrollTop = 0; }
  const dong = () => dlg().open && dlg().close();
  const err = t => { const e = $('vErr'); if (e) { e.textContent = t || ''; e.hidden = !t; } };
  const val = id => ($(id) && $(id).value || '').trim();
  const opt = (o, v) => o.map(([k, l]) => `<option value="${E(k)}"${k === v ? ' selected' : ''}>${E(l)}</option>`).join('');
  const srcOpts = v => opt([['', 'Chưa rõ nguồn'], ...S.live().map(s => [s.id, s.name])], v);
  const tienIn = (id, v, ph) => `<input id="${id}" inputmode="numeric" autocomplete="off" placeholder="${ph || '0'}" value="${v ? vnd(v) : ''}" data-vtien>`;
  // am: cho phép số âm (tiền công âm khi giảm công lớn hơn công, như K1/K2 trong Excel)
  const parseTien = (id, need, am) => { let v = val(id); if (!v) return need ? 'Điền ' + need + ' giúp nhé.' : 0; const tru = am && /^[-−–]\s*\d/.test(v); if (tru) v = v.replace(/^[-−–]\s*/, ''); if (tru && /^[0\s.,]+$/.test(v)) return 0; const n0 = S.money(v), n = tru && typeof n0 === 'number' ? -n0 : n0; return typeof n === 'number' ? n : n.replace('Số tiền', need ? need[0].toUpperCase() + need.slice(1) : 'Số tiền'); };
  const parseChi = v => { v = String(v || '').trim().replace(/\s*chỉ$/i, '').replace(',', '.'); if (!/^\d+(\.\d{1,4})?$/.test(v)) return null; const n = Math.round(+v * DV()); return n > 0 ? n : null; };
  const chiIn = n => n ? String(n / DV()).replace('.', ',') : '';

  // Thêm / sửa một món
  function moMon(id) {
    const t = T(); if (!t) return;
    const x = id ? items().find(y => y.id === id) : null, L = items(), last = L.slice().sort((a, b) => (b.at || 0) - (a.at || 0))[0] || {};
    const v = x || { chu: st.chu !== '*' ? st.chu : TOI, maGia: last.maGia || 'SJC-MIENG', hieu: last.hieu || '', loai: last.loai || '', ten: '', ngayMua: S.today() };
    const chus = [...new Set([TOI, ...L.map(y => y.chu || TOI)])], mas = [...new Set([...MA.map(m => m[0]), ...L.map(y => y.maGia).filter(Boolean)])];
    const list = (k, f) => `<datalist id="vdl-${k}">${[...new Set(L.map(f).filter(Boolean))].slice(0, 40).map(s => `<option value="${E(s)}">`).join('')}</datalist>`;
    const r = x ? t.laiLo(x, G.bang()) : null, tt = x ? t.ttOf(x) : 'giu';
    let h = '';
    if (x) h += `<div class="duo2 vgd2"><div><span>${tt === 'giu' ? 'Giá trị hôm nay' : tt === 'ban' ? 'Tiền bán' : 'Giá vốn đã tặng'}</span><b class="n">${tt === 'tang' ? tien(r.von) : r.thu == null ? '—' : tien(r.thu)}</b></div><div><span>${tt === 'tang' ? 'Không tính lãi/lỗ' : 'Lãi/lỗ (có công)'}</span><b class="n">${tt === 'tang' ? '—' : lai(r.lai, 1)}</b></div></div>${tt === 'giu' && r.hoaVon ? `<p class="foot">Hòa vốn khi tiệm mua lại ${an ? '•••' : vnd(r.hoaVon)}đ/chỉ${r.giaMua ? ` (hôm nay ${an ? '•••' : vnd(r.giaMua)}đ)` : ''}. Không tính công: ${lai(r.laiKC)}.</p>` : ''}
      ${tt === 'giu' ? `<div class="acts"><button type="button" class="btn wide" data-vban="${E(x.id)}">Bán</button><button type="button" class="btn soft" data-vtang="${E(x.id)}">Tặng</button></div>` : ''}`;
    h += `<form id="vF" novalidate>
      <div class="two2"><label class="fld"><span>Chủ sở hữu</span><input id="vChuI" list="vdl-chu" maxlength="40" autocomplete="off" value="${E(v.chu || TOI)}"></label><label class="fld"><span>Mã giá</span><input id="vMa" list="vdl-ma" maxlength="40" autocomplete="off" autocapitalize="characters" value="${E(v.maGia || '')}"></label></div>
      <datalist id="vdl-chu">${chus.map(c => `<option value="${E(c)}">`).join('')}<option value="Mẹ"></datalist><datalist id="vdl-ma">${mas.map(c => `<option value="${E(c)}">`).join('')}</datalist>${list('hieu', y => y.hieu)}${list('loai', y => y.loai)}
      <div class="group vgg">
        <label class="cell row"><span>Thương hiệu</span><input id="vHieu" list="vdl-hieu" maxlength="60" autocomplete="off" placeholder="SJC, PNJ…" value="${E(v.hieu || '')}"></label>
        <label class="cell row"><span>Loại</span><input id="vLoaiI" list="vdl-loai" maxlength="120" autocomplete="off" placeholder="Nhẫn trơn 9999" value="${E(v.loai || '')}"></label>
        <label class="cell row"><span>Tên hàng</span><input id="vTen" maxlength="200" autocomplete="off" placeholder="Không bắt buộc" value="${E(v.ten || '')}"></label>
        <label class="cell row"><span>Số chỉ</span><input id="vSl" inputmode="decimal" autocomplete="off" placeholder="1 hoặc 0,5" value="${E(chiIn(x ? slm(x) : 0))}"></label>
        <label class="cell row"><span>Số món</span><input id="vMon" inputmode="numeric" autocomplete="off" placeholder="Nữ trang, không bắt buộc" value="${x && x.mon ? x.mon : ''}"></label>
        <label class="cell row"><span>Ngày mua</span><input id="vNgay" type="date" value="${E(v.ngayMua || '')}"></label>
        <label class="cell row"><span>Tổng tiền mua</span>${tienIn('vTong', v.tong)}</label>
        <label class="cell row"><span>Tiền công</span>${tienIn('vCong', v.cong, 'Sau giảm, 0 nếu không có')}</label>
        <label class="cell row"><span>Giảm công</span>${tienIn('vGiam', v.giam, 'Không bắt buộc')}</label>
        <label class="cell row"><span>Giá vàng không công</span>${tienIn('vGv', x ? v.giaVang : 0, 'Tự tính: tổng − công')}</label>
        <label class="cell row"><span>Trọng lượng (như cột Excel)</span><input id="vTl" inputmode="decimal" autocomplete="off" placeholder="Không bắt buộc" value="${E(v.tl ?? '')}"></label>
        <label class="cell row"><span>Chưa chắc (ngày, giá ước lượng)</span><input type="checkbox" id="vCc" class="sw" role="switch"${v.chuaChac ? ' checked' : ''}></label>
      </div>
      ${tt !== 'giu' ? `<div class="group vgg"><label class="cell row"><span>Ngày ${tt === 'tang' ? 'tặng' : 'bán'}</span><input id="vNb" type="date" value="${E(v.ngayBan || '')}"></label>${tt === 'ban' ? `<label class="cell row"><span>Tiền bán</span>${tienIn('vTb', v.tienBan)}</label><label class="cell row"><span>Mục đích</span><input id="vMd" maxlength="40" list="vdl-md" value="${E(v.mucDich || 'Bán')}"></label><datalist id="vdl-md">${MD.map(m => `<option value="${m}">`).join('')}</datalist>` : ''}</div>` : ''}
      <label class="fld"><span>Ghi chú</span><input id="vGhi" maxlength="1000" autocomplete="off" placeholder="Nguồn giá, nơi mua…" value="${E(v.ghiChu || '')}"></label>
      ${x ? (x.tx || x.txBan ? `<p class="foot">Món này có khoản ${x.tx ? 'chi' : ''}${x.tx && x.txBan ? ', ' : ''}${x.txBan ? 'thu' : ''} liên kết trong sổ. Sửa ở đây không tự sửa khoản đó.${SO2.lech(x.id).map(t => ' ' + E(t)).join('')}</p>` : '')
        : `<div class="group vgg"><label class="cell row"><span>Tạo khoản chi trong sổ</span><input type="checkbox" id="vTx" class="sw" role="switch"${(v.chu || TOI) === TOI ? ' checked' : ''} aria-describedby="vTxN"></label><label class="cell row" id="vSrcW"><span>Trả bằng</span><select id="vSrc">${srcOpts('')}</select></label><label class="cell row" id="vGopW"><span>Trả góp</span><select id="vGop">${opt([['', 'Không'], ...[3, 6, 9, 12, 18, 24].map(n => [String(n), n + ' kỳ'])], '')}</select></label></div><p class="hint" id="vTxN">Danh mục “Tích sản, đầu tư”: không tính vào Đã chi. Vàng của người khác thì tắt nếu tiền không qua tay bạn.</p>`}
      <p class="err" id="vErr" role="alert" hidden></p>
      <div class="acts">${x ? `<button type="button" class="btn del" data-vxoa="${E(x.id)}" aria-label="Xóa món này">${ic('trash')}</button>` : ''}<button class="btn wide">${x ? 'Lưu' : 'Ghi món này'}</button></div></form>`;
    moTam(x ? 'Món vàng' : 'Thêm vàng đã mua', h);
    const tog = () => { const on = $('vTx') && $('vTx').checked; if ($('vSrcW')) { $('vSrcW').hidden = !on; $('vGopW').hidden = !on; } }; if ($('vTx')) { $('vTx').onchange = tog; tog(); }
    $('vMa').onchange = () => { if (x) return; const p = items().filter(y => y.maGia === val('vMa')).sort((a, b) => (b.at || 0) - (a.at || 0))[0]; if (p) { if (!val('vHieu')) $('vHieu').value = p.hieu || ''; if (!val('vLoaiI')) $('vLoaiI').value = p.loai || ''; } };
    $('vF').onsubmit = e => { e.preventDefault(); luuMon(x); };
  }
  function luuMon(x) {
    err('');
    const sl = parseChi(val('vSl')); if (!sl) return err('Số chỉ chưa đúng. Ví dụ: 1, 0,5 hoặc 2,9524.');
    const tong = parseTien('vTong', 'tổng tiền mua'), cong = parseTien('vCong', '', true), giam = parseTien('vGiam'), gv0 = parseTien('vGv');
    for (const v of [tong, cong, giam, gv0]) if (typeof v === 'string') return err(v);
    if (cong > tong) return err('Tiền công lớn hơn tổng tiền mua.');
    const mon = val('vMon'); if (mon && !/^\d{1,6}$/.test(mon)) return err('Số món là số nguyên, ví dụ 2.');
    const tlV = val('vTl').replace(',', '.'), tl = tlV === '' ? undefined : /^\d+(\.\d+)?$/.test(tlV) ? +tlV : tlV;
    const chuV = val('vChuI') || TOI, d = { ...(x || {}), nhom: (x && x.nhom) || 'vang', chu: chuV.toLowerCase() === 'tôi' || chuV.toLowerCase() === 'bạn' ? TOI : chuV, hieu: val('vHieu'), loai: val('vLoaiI'), ten: val('vTen'), maGia: val('vMa').toUpperCase(), slm: sl, ngayMua: val('vNgay'), tong, cong, giam, giaVang: gv0 || tong - cong, chuaChac: $('vCc').checked, ghiChu: val('vGhi'), tl, mon: mon ? +mon : undefined, tt: x ? x.tt : 'giu' };
    if (x && x.tt !== 'giu') { d.ngayBan = val('vNb'); if ($('vTb')) { const tb = parseTien('vTb', 'tiền bán'); if (typeof tb === 'string') return err(tb); d.tienBan = tb; d.mucDich = val('vMd') || 'Bán'; } }
    if (!d.chuaChac) delete d.chuaChac; if (d.mon === undefined) delete d.mon; if (d.tl === undefined) delete d.tl;
    const id = x ? x.id : S.uid(), tao = !x && $('vTx') && $('vTx').checked;
    if (tao && !tong) return err('Điền tổng tiền mua để tạo khoản chi.');
    try {
      const y = { ...d }; delete y.id; const ch = S.commit(m => { S.put(m, 'ts', id, S.tsBody(y)); if (tao) SO2.chi(m, id, { src: val('vSrc'), gop: +val('vGop') || 0 }); });
      const l = x ? SO2.lech(id) : []; dong(); S.toast(x ? 'Đã lưu món vàng' + (l.length ? '. ' + l[0] : '') : `Đã ghi ${chi(sl)} chỉ${tao ? ', kèm khoản chi trong sổ' : ''}`, S.back(ch));
    } catch (e) { e && e.message && !e.code && !isFinite(e.code) ? err(e.message) : S.fail(e); }
  }
  function xoa(id) {
    const x = items().find(y => y.id === id); if (!x) return;
    try { const ch = S.commit(m => { SO2.bo(m, id); S.rm(m, 'ts', id); }); dong(); S.toast(`Đã xóa ${x.ten || x.loai || 'món vàng'}${x.tx || x.txBan ? '. Khoản trong sổ vẫn giữ, đã bỏ liên kết' : ''}`, S.back(ch)); } catch (e) { S.fail(e); }
  }

  // Bán một món (được bán một phần) hoặc một phiếu nhiều món; tặng
  function moBan(ids, tang) {
    const t = T(), xs = items().filter(x => ids.includes(x.id) && t.ttOf(x) === 'giu'); if (!xs.length) return;
    const one = xs.length === 1, x = xs[0], sum = xs.reduce((n, y) => n + slm(y), 0);
    let h = `<p class="note">${one ? `${E(x.ten || x.loai || x.maGia)} · ${chi(slm(x))} chỉ${soMon(x)}` : `${xs.length} món · ${chi(sum)} chỉ`}</p><form id="vB" novalidate>`;
    if (one) h += `<label class="fld"><span>Số chỉ ${tang ? 'tặng' : 'bán'} (để trống là cả món)</span><input id="vBsl" inputmode="decimal" autocomplete="off" placeholder="${E(chiIn(slm(x)))}"></label>`;
    if (!tang) h += `<label class="big"><span class="vh">Tiền bán (VNĐ)</span><input id="vBt" inputmode="numeric" autocomplete="off" placeholder="0" data-vtien><span aria-hidden="true">đ</span></label>`
      + (one ? '' : `<p class="lb">Chia tiền phiếu cho từng món</p><div class="seg" role="radiogroup" aria-label="Cách chia"><label><input type="radio" name="vth" value="tl" checked><span>Trọng lượng</span></label><label><input type="radio" name="vth" value="sl"><span>Số chỉ</span></label><label><input type="radio" name="vth" value="tay"><span>Nhập tay</span></label></div>`)
      + `<div class="group vgg" id="vBrows"></div><p class="xlech" id="vBl" role="status" aria-live="polite"></p>`;
    h += `<div class="group vgg"><label class="cell row"><span>Ngày ${tang ? 'tặng' : 'bán'}</span><input id="vBd" type="date" value="${S.today()}"></label></div>`;
    if (!tang) h += `<p class="lb">Mục đích</p><div class="chipw" id="vBmd">${MD.map((m, i) => `<button type="button" class="chip${i ? '' : ' on'}" aria-pressed="${!i}" data-md="${m}">${m}</button>`).join('')}</div>
      <div class="group vgg"><label class="cell row"><span>Ghi khoản thu vào sổ</span><input type="checkbox" id="vBtx" class="sw" role="switch" aria-describedby="vBtxN"></label><label class="cell row" id="vBsrcW" hidden><span>Nhận vào</span><select id="vBsrc">${srcOpts('')}</select></label></div><p class="hint" id="vBtxN">Danh mục “Bán tích sản”: không tính vào Thu của tháng.</p>`;
    h += `<p class="err" id="vErr" role="alert" hidden></p><button class="btn wide">${tang ? 'Ghi đã tặng' : one ? 'Ghi đã bán' : `Ghi phiếu bán ${xs.length} món`}</button></form>`;
    moTam(tang ? 'Tặng' : one ? 'Bán' : 'Phiếu bán nhiều món', h);
    const md = () => (($('vBmd') || { querySelector: () => null }).querySelector('.on') || { dataset: { md: 'Bán' } }).dataset.md;
    const cach = () => (document.querySelector('input[name=vth]:checked') || { value: 'tl' }).value;
    // Xem trước: tiền chia cho từng món và lãi/lỗ, tính lại mỗi lần gõ
    const xem = () => {
      if (tang) return null;
      const T0 = parseTien('vBt'); const tt = typeof T0 === 'number' ? T0 : 0;
      if (one) { const a = parseChi(val('vBsl')) || slm(x), r = t.ban(x, { slm: a, tien: tt, ngay: val('vBd'), mucDich: md() }, { id: '_' }); if (r.err) { $('vBrows').innerHTML = ''; $('vBl').textContent = r.err === 'qua-so-luong' ? 'Nhiều hơn số chỉ của món.' : ''; return r; } const L2 = t.laiLo(r.ban, {}); $('vBrows').innerHTML = `<div class="cell"><span>Giá vốn phần bán<small>${chi(a)} chỉ${r.giu ? ` · còn giữ ${chi(slm(r.giu))} chỉ` : ''}</small></span><span class="rt"><b class="n">${tien(L2.von)}</b><small class="n">${tt ? lai(L2.lai) : ''}</small></span></div>`; $('vBl').textContent = ''; return r; }
      const nhap = {}; if (cach() === 'tay') for (const y of xs) { const v = val('vBn-' + y.id); if (v) { const n = S.money(v); if (typeof n === 'number') nhap[y.id] = n; } }
      const r = t.chiaPhieu(xs, tt, { theo: cach() === 'sl' ? 'sl' : 'tl', nhap, ngay: val('vBd'), mucDich: md(), phieu: '_' });
      const chiaV = r.chia || {}, keep = {}; xs.forEach(y => { const el = $('vBn-' + y.id); if (el) keep[y.id] = el.value; });
      $('vBrows').innerHTML = xs.map(y => { const v = chiaV[y.id], L2 = v == null ? null : t.laiLo({ ...y, tt: 'ban', tienBan: v }, {}); return `<div class="cell"><span>${E(y.ten || y.loai || y.maGia)}<small>${chi(slm(y))} chỉ${soMon(y)} · vốn ${tien(t.vonCo(y))}</small></span>${cach() === 'tay' ? `<input class="vgin" id="vBn-${E(y.id)}" inputmode="numeric" autocomplete="off" aria-label="Tiền bán ${E(y.ten || y.loai || '')}" placeholder="${v != null ? vnd(v) : 'tự chia'}" value="${E(keep[y.id] || '')}">` : `<span class="rt"><b class="n">${v == null ? '—' : tien(v)}</b><small class="n">${L2 && tt ? lai(L2.lai) : ''}</small></span>`}</div>`; }).join('');
      $('vBl').textContent = r.err === 'lech' ? (r.lech < 0 ? `Nhập tay vượt tổng ${vnd(-r.lech)}đ` : `Còn ${vnd(r.lech)}đ chưa chia cho món nào`) : '';
      return r;
    };
    const f = $('vB');
    f.addEventListener('input', e => { if (e.target.id && e.target.id.startsWith('vBn-')) { $('vBl').textContent = ''; return; } err(''); xem(); });
    f.addEventListener('change', e => { if (e.target.name === 'vth') xem(); if (e.target.id === 'vBtx') $('vBsrcW').hidden = !e.target.checked; if (e.target.id && e.target.id.startsWith('vBn-')) xem(); });
    f.addEventListener('click', e => { const c = e.target.closest('[data-md]'); if (!c) return; f.querySelectorAll('[data-md]').forEach(b => { b.classList.toggle('on', b === c); b.setAttribute('aria-pressed', b === c); }); });
    xem();
    f.onsubmit = e => {
      e.preventDefault(); err('');
      const ngay = val('vBd');
      if (one && val('vBsl') && !parseChi(val('vBsl'))) return err('Số chỉ chưa đúng.');
      const a = one ? parseChi(val('vBsl')) || slm(x) : 0;
      let tt = 0; if (!tang) { tt = parseTien('vBt', 'tiền bán'); if (typeof tt === 'string') return err(tt); }
      const thu = !tang && $('vBtx').checked, src = thu ? val('vBsrc') : '';
      try {
        let ten = '';
        const ch = S.commit(m => {
          const out = [];
          if (one) { const r = t.ban(x, tang ? { slm: a, tang: true, ngay } : { slm: a, tien: tt, ngay, mucDich: md() }, { id: S.uid() }); if (r.err) throw { vang: r.err }; out.push(r.ban); if (r.giu) out.push(r.giu); ten = `${chi(a)} chỉ`; }
          else { const p = t.chiaPhieu(xs, tt, { theo: cach() === 'sl' ? 'sl' : 'tl', nhap: Object.fromEntries(xs.filter(y => $('vBn-' + y.id) && val('vBn-' + y.id)).map(y => [y.id, S.money(val('vBn-' + y.id))])), ngay, mucDich: md(), phieu: S.uid() }); if (p.err) throw { vang: p.err }; out.push(...p.mon); ten = `${xs.length} món`; }
          for (const y of out) { const id = y.id, b = { ...y }; delete b.id; S.put(m, 'ts', id, S.tsBody(b)); }
          const sold = out.filter(y => t.ttOf(y) !== 'giu').map(y => y.id);
          if (thu && tt > 0) SO2.thu(m, sold, { amount: tt, date: ngay || S.today(), src });
        });
        dong(); st.chon = null; S.toast(tang ? `Đã ghi tặng ${ten}` : `Đã ghi bán ${ten}${thu && tt ? ', kèm khoản thu trong sổ' : ''}`, S.back(ch));
      } catch (e2) { if (e2 && e2.message && !e2.code) return err(e2.message); if (e2 && e2.vang) return err({ lech: 'Tiền chia cho các món chưa khớp tổng phiếu.', 'qua-so-luong': 'Nhiều hơn số chỉ của món.', 'so-luong': 'Số chỉ chưa đúng.', 'da-ban': 'Có món đã bán hoặc tặng.', tien: 'Tiền bán chưa đúng.' }[e2.vang] || 'Chưa ghi được.'); S.fail(e2); }
    };
  }

  // Giá một mã: sửa tay (một mục 'gia-<MÃ>' trong sothuchi.ts, nên đồng bộ và hoàn tác như món), hoặc trả về giá tự động
  function moGia(ma) {
    const g = G.bang()[ma], cur = S.mem().ts.get('gia-' + ma), tuOk = !!(g && g.tay && g.tu); // chỉ khi đã có giá tự động cho mã này (HT-24K không bao giờ có), không thì bấm xong mất giá
    moTam(G.ten(ma), `<form id="vG" novalidate><p class="foot">${E(G.moTa(g))}${g && g.tay && g.tu ? ` · giá tự động: ${vnd(g.tu.mua)}đ` : ''}</p>
      <label class="fld"><span>Tiệm mua lại (đ/chỉ)</span>${tienIn('vGm', g && g.mua, 'Ví dụ: 13.150.000')}</label><label class="fld"><span>Tiệm bán ra (đ/chỉ, không bắt buộc)</span>${tienIn('vGb', g && g.ban, 'Ví dụ: 13.550.000')}</label>
      <p class="err" id="vErr" role="alert" hidden></p><button class="btn wide">Dùng giá nhập tay này</button>${tuOk && cur ? '<button type="button" class="btn quiet" data-vtudong>Dùng giá tự động</button>' : ''}</form>`);
    $('vG').onsubmit = e => { e.preventDefault(); const mua = parseTien('vGm', 'giá mua lại'), ban = parseTien('vGb'); if (typeof mua === 'string') return err(mua); if (typeof ban === 'string') return err(ban);
      try { const [id, x] = G.tay(ma, { mua, ban: ban || null }); const ch = S.commit(m => S.put(m, 'ts', id, S.tsBody(x))); dong(); S.toast('Đã đổi giá ' + G.ten(ma), S.back(ch)); } catch (e2) { e2 && e2.message && !e2.code ? err(e2.message) : S.fail(e2); } };
    const b = document.querySelector('[data-vtudong]'); if (b) b.onclick = () => { try { const ch = S.commit(m => { const c = m.ts.get('gia-' + ma); if (c) S.put(m, 'ts', 'gia-' + ma, S.tsBody(G.tuDong(c))); }); dong(); S.toast('Đã dùng lại giá tự động', S.back(ch)); } catch (e2) { S.fail(e2); } };
  }
  function layGia(btn) { if (btn) { btn.disabled = true; btn.querySelector('span').textContent = 'Đang lấy giá…'; } G.lay(true).then(r => S.toast(r && r.loi ? r.loi : 'Đã cập nhật giá'), () => S.toast('Chưa lấy được giá mới, đang dùng giá đã lưu.')).finally(() => S.draw()); }

  // ----- nhập Excel (sheet GiaoDich, BangGia) -----
  function moNhap() {
    moTam('Nhập từ Excel', `<p class="foot">Chọn tệp sổ vàng (.xlsx) có sheet GiaoDich. Sổ cho xem trước, chưa lưu gì cho tới khi bạn bấm Nhập. Dữ liệu cũ không tạo khoản chi, thu trong sổ.</p><button type="button" class="btn wide" id="vNf">${ic('import')}Chọn tệp</button><input type="file" id="vNfi" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden><div id="vNo" aria-live="polite"></div>`, true);
    $('vNf').onclick = () => $('vNfi').click();
    $('vNfi').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await docTep(f); };
  }
  const sheetOf = (res, name) => { // chấp nhận nhiều dạng trả về của Statement.sheetRows
    if (!res) return null; if (Array.isArray(res) && (!res.length || Array.isArray(res[0]))) return res;
    if (Array.isArray(res)) { const s = res.find(s => s && (s.name || s.ten) === name) || null; return s && (s.rows || s.hang); }
    if (res.rows) return res.rows; const k = Object.keys(res).find(k => k.toLowerCase() === name.toLowerCase()); return k ? res[k] : null;
  };
  async function docTep(f) {
    const out = $('vNo'); out.innerHTML = '<p class="foot">Đang đọc tệp…</p>';
    if (!window.TsNhap) { out.innerHTML = '<p class="err">Chưa tải được phần nhập Excel. Tải lại trang giúp nhé.</p>'; return; }
    let rows = null, gia = null;
    try {
      if (/\.csv$/i.test(f.name) && window.Statement && Statement.parseCSV) rows = Statement.parseCSV(await f.text());
      else if (window.Statement && Statement.sheetRows) { rows = sheetOf(await Statement.sheetRows(f, 'GiaoDich'), 'GiaoDich'); try { gia = sheetOf(await Statement.sheetRows(f, 'BangGia'), 'BangGia'); } catch (e) { } }
      else { out.innerHTML = '<p class="err">Bản này chưa đọc được tệp Excel. Hãy lưu sheet GiaoDich thành CSV rồi chọn lại.</p>'; return; }
    } catch (e) { out.innerHTML = `<p class="err">${e && e.code === 'sheet' ? 'Tệp không có sheet GiaoDich.' : e && e.code === 'net' ? 'Cần mạng ở lần đầu để tải bộ đọc Excel.' : 'Không đọc được tệp này.'}</p>`; return; }
    const xoaIds = [...S.mem().del.keys()].filter(k => k.startsWith('ts/') && !k.startsWith('ts/gia-')).map(k => k.slice(3)), P = TsNhap.xem(rows || [], items(), { nhom: 'vang', xoa: xoaIds }), K = P.tong, bg0 = gia && gia.length ? TsNhap.bangGia(gia) : {}, cur = G.bang();
    // Chỉ tính giá BangGia khác giá tay đang dùng: nạp lại cùng tệp thì "Không có gì mới"
    const bg = Object.fromEntries(Object.entries(bg0).filter(([k, g]) => g && g.mua && !(cur[k] && cur[k].tay && cur[k].mua === g.mua && (cur[k].ban || null) === (g.ban || null)))), nG = Object.keys(bg).length;
    const r2 = (k, v, s) => `<div class="cell"><span>${k}${s ? `<small>${s}</small>` : ''}</span><b class="n">${v}</b></div>`;
    let h = `<h2>Đối chiếu với tệp</h2><div class="group">${r2('Số dòng đọc được', `${K.doc}/${K.dong}`)}${r2('Món mới', K.moi)}${K.trung ? r2('Đã có trong sổ', K.trung, 'Không nhập lại') : ''}${K.loi ? r2('Dòng lỗi', K.loi, 'Không nhập') : ''}${r2('Chưa chắc', K.chuaChac)}</div>`;
    h += `<h2>Đang giữ</h2><div class="group">${Object.entries(K.giu.theoChu).map(([c, g]) => r2(E(c), vnd(g.von) + 'đ', `${chi(g.slm)} chỉ · ${g.n} món · giá vốn`)).join('') || r2('Không có', '')}</div>`;
    const nam = Object.entries(K.daBan.theoNam).sort((a, b) => b[0].localeCompare(a[0])), muc = Object.entries(K.daBan.theoMucDich);
    if (nam.length) h += `<h2>Đã bán theo năm</h2><div class="group">${nam.map(([y, g]) => r2(y ? 'Năm ' + y : 'Không có ngày bán', vnd(g.tien) + 'đ', `${chi(g.slm)} chỉ · ${g.n} món · vốn ${vnd(g.von)}đ`)).join('')}</div>`;
    if (K.daTang && K.daTang.n) h += `<h2>Đã tặng</h2><div class="group">${r2(`${K.daTang.n} món`, vnd(K.daTang.von) + 'đ', `${chi(K.daTang.slm)} chỉ · giá vốn, không tính lãi/lỗ`)}</div>`;
    if (muc.length) h += `<h2>Theo mục đích</h2><div class="group">${muc.map(([k, g]) => r2(E(k || 'Chưa ghi'), vnd(g.tien) + 'đ', `${chi(g.slm)} chỉ · ${g.n} món`)).join('')}</div>`;
    if (K.phieu.length) h += `<h2>Phiếu bán gộp</h2><div class="group">${K.phieu.map(p => r2(`${dmy(p.ngay)} · ${p.n} món`, vnd(p.cong) + 'đ', p.khop ? 'Khớp tổng phiếu' : `<span class="vgd">Lệch: phiếu ${vnd(p.tong)}đ</span>`)).join('')}</div>`;
    const ds = (t, a, k) => a.length ? `<details class="vgdt"><summary>${t} (${a.length})</summary><div class="group">${a.slice(0, 200).map(d => `<div class="cell"><span>Dòng ${d.r}: ${E(d.ten || d.goc || '')}<small>${E(d[k].join('; '))}</small></span></div>`).join('')}</div></details>` : '';
    h += ds('Dòng lỗi, không nhập', P.loi, 'loi') + ds('Cần xem lại (vẫn nhập)', P.canh, 'canh');
    const nX = (P.daXoa || []).length; if (nX) h += `<div class="group vgg"><label class="cell row"><span>Đã xóa trước đây — ${nX} món. Khôi phục</span><input type="checkbox" id="vNx" class="sw" role="switch"></label></div><p class="hint">Mặc định không nhập lại món đã xóa.</p>`;
    if (nG) h += `<div class="group vgg"><label class="cell row"><span>Dùng ${nG} giá trong sheet BangGia làm giá nhập tay</span><input type="checkbox" id="vNg" class="sw" role="switch"${Object.keys(cur).length ? '' : ' checked'}></label></div>`;
    h += `<p class="foot">${E(K.thongBao)}.</p><button type="button" class="btn wide" id="vNok"${P.moi.length || nG || nX ? '' : ' disabled'}>${P.moi.length ? `Nhập ${P.moi.length} món` : nG ? 'Chỉ lấy bảng giá' : nX ? 'Nhập' : 'Không có gì mới'}</button>`;
    out.innerHTML = h;
    // Nút theo công tắc: không có món mới thì chỉ bấm được khi bật Khôi phục hoặc bật lấy bảng giá
    const nut = () => { const b = $('vNok'), g = nG && $('vNg') && $('vNg').checked, x = nX && $('vNx') && $('vNx').checked; if (P.moi.length) return; b.textContent = x ? 'Nhập' : g ? 'Chỉ lấy bảng giá' : 'Không có gì mới'; b.disabled = !(g || x); };
    if ($('vNg')) $('vNg').onchange = nut; if ($('vNx')) $('vNx').onchange = nut; nut();
    $('vNok').onclick = () => {
      const dot = 'nhap-' + S.uid(), dungGia = nG && $('vNg') && $('vNg').checked, giaM = dungGia ? G.tuBang(bg) : [], them = [...P.moi, ...($('vNx') && $('vNx').checked ? TsNhap.khoiPhuc(P.daXoa) : [])];
      try {
        const ch = S.commit(m => { for (const x of them) { const b = { ...x, dot }; delete b.id; if (!m.ts.has(x.id)) S.put(m, 'ts', x.id, S.tsBody(b)); } for (const [id, x] of giaM) S.put(m, 'ts', id, S.tsBody(x)); });
        dong(); S.toast(them.length ? `Đã nhập ${them.length} món${giaM.length ? ' và bảng giá' : ''}` : 'Đã lấy bảng giá', ch.length ? S.back(ch) : null);
      } catch (e) { S.fail(e); }
    };
  }

  // ----- xuất CSV (mở được bằng Excel): cột như sheet GiaoDich + số tính hôm nay -----
  function csv() {
    const t = T(), gia = G.bang(), c = s => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, n = v => v == null || v === '' ? '' : String(v);
    const TT = { giu: 'Đang giữ', ban: 'Đã bán', tang: 'Đã tặng' };
    const head = ['Mã', 'Chủ sở hữu', 'Thương hiệu', 'Loại', 'Tên hàng', 'Mã giá', 'Số lượng (chỉ)', 'Số món', 'Ngày mua', 'Trọng lượng', 'Tiền công (sau giảm)', 'Giảm công', 'Giá vàng (không công)', 'Tổng tiền mua', 'Ngày bán', 'Tiền bán', 'Mục đích bán', 'Chưa chắc', 'Ghi chú', 'Trạng thái', 'Giá mua lại/chỉ hôm nay', 'Giá trị hôm nay', 'Lời/Lỗ (có công)', 'Lời/Lỗ (không công)'];
    const L = items().sort((a, b) => String(a.ngayMua || '').localeCompare(String(b.ngayMua || '')));
    const rows = L.map(x => { const r = t.laiLo(x, gia); return [c(x.goc), c(x.chu || TOI), c(x.hieu), c(x.loai), c(x.ten), c(x.maGia), (slm(x) / DV()).toString(), n(x.mon), c(x.ngayMua), typeof x.tl === 'number' ? String(x.tl) : c(x.tl), n(x.cong), n(x.giam), n(t.vonKhong(x)), n(x.tong), c(x.ngayBan), r.tt === 'giu' ? '' : n(x.tienBan || 0), c(x.mucDich), x.chuaChac ? c('Có') : '', c(x.ghiChu), c(TT[r.tt]), n(r.giaMua), r.tt === 'giu' ? n(r.thu) : '', n(r.lai), n(r.laiKC)]; });
    S.give('so-vang-' + S.today() + '.csv', 'text/csv', '\ufeff' + [head.map(c), ...rows].map(r => r.join(',')).join('\r\n')).catch(() => S.toast('Chưa xuất được tệp, bạn thử lại nhé.'));
  }

  // ----- sự kiện -----
  document.addEventListener('click', e => {
    if (e.target.closest('[data-govang]')) return mo(true);
    if (e.target.closest('[data-vang-an]')) return doiAn();
  });
  function wire() {
    const v = $('v-vang'); if (!v) return;
    $('vBack').onclick = ve; $('vEye').onclick = doiAn; $('vAdd').onclick = () => moMon('');
    v.addEventListener('click', e => {
      const q = s => e.target.closest(s);
      if (q('[data-vmo]')) return moKhoa();
      if (q('[data-vdk]')) { const k = K(); return k && k.bat().then(() => { S.toast('Đã đăng ký lại Face ID cho Sổ vàng.'); S.draw(); }, er => { const x = $('vKErr'); if (x) x.textContent = er.message; }); }
      const tb = q('[data-vtab]'); if (tb) { st.tab = tb.dataset.vtab; st.chon = null; return draw(); }
      const tt = q('[data-vtt]'); if (tt) { st.tt = tt.dataset.vtt; return draw(); }
      if (q('[data-vcc]')) { st.cc = !st.cc; return draw(); }
      if (q('[data-vthem]')) return moMon('');
      if (q('[data-vchon]')) { st.chon = new Set(); st.tt = 'giu'; return draw(); }
      if (q('[data-vchon-thoi]')) { st.chon = null; return draw(); }
      if (q('[data-vchon-ban]')) return moBan([...st.chon]);
      if (q('[data-vnhap]')) return moNhap();
      if (q('[data-vcsv]')) return csv();
      const lg = q('[data-vlay]'); if (lg) return layGia(lg);
      const g = q('[data-vgia]'); if (g) return moGia(g.dataset.vgia);
      const r = q('[data-vid]'); if (r) { if (st.chon) { const id = r.dataset.vid; st.chon.has(id) ? st.chon.delete(id) : st.chon.add(id); return draw(); } return moMon(r.dataset.vid); }
    });
    v.addEventListener('change', e => { if (e.target.id === 'vChu') { st.chu = e.target.value; draw(); } else if (e.target.id === 'vLoai') { st.loai = e.target.value; draw(); } else if (e.target.id === 'vTt') { st.tt = e.target.value; draw(); } });
    const d = dlg();
    d.addEventListener('click', e => { const q = s => e.target.closest(s); const b = q('[data-vban]'); if (b) return moBan([b.dataset.vban]); const t2 = q('[data-vtang]'); if (t2) return moBan([t2.dataset.vtang], true); const x = q('[data-vxoa]'); if (x) return xoa(x.dataset.vxoa); });
    d.addEventListener('focusout', e => { if (e.target.matches && e.target.matches('[data-vtien]')) { const n = S.money(e.target.value); if (typeof n === 'number') e.target.value = vnd(n); } });
  }
  wire();
  // Cài đặt: công tắc khoá Face ID / Touch ID
  function dongBoCongTac() {
    const c = $('khV'), n = $('khN'), k = K(); if (!c) return;
    c.checked = !!(k && k.dangBat()); c.disabled = !(k && k.coThe());
    if (n) n.textContent = !(k && k.coThe()) ? 'Trình duyệt này chưa hỗ trợ Face ID / Touch ID cho trang web' : c.checked ? 'Đang bật' : 'Đang tắt, ai cầm máy cũng xem được';
  }
  { const c = $('khV'); if (c) c.addEventListener('click', e => {
    e.preventDefault(); const k = K(); if (!k) return; const bat = !k.dangBat();
    (bat ? k.bat() : k.tat()).then(() => { dongBoCongTac(); S.toast(bat ? 'Đã khoá Sổ vàng bằng Face ID / Touch ID.' : 'Đã tắt khoá Sổ vàng.'); }, er => { dongBoCongTac(); S.toast(er.message); });
  }); }
  dongBoCongTac();
  addEventListener('sothuchi-khoa', () => { dongBoCongTac(); S.draw(); });
  addEventListener('hashchange', () => { if (location.hash === '#vang') mo(); else if (S.view() === 'vang') { st.chon = null; S.go('home'); } });
  // Giá mới về (gia.js báo) thì vẽ lại thẻ và màn
  addEventListener('sothuchi-gia', () => S.draw());
  if (window.Gia && Gia.on) try { Gia.on('doi', () => S.draw()); } catch (e) { }
  window.VANG = { the, draw, mo, csv, _st: st };
  if (location.hash === '#vang') mo(); else S.draw();
})();
