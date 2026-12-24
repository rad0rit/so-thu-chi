// Tab Nhóm: chia tiền kiểu Tricount, có quỹ chung. Chỉ vẽ màn hình và hộp thoại; mọi lần ghi đi qua SO.commit() của app.js,
// khoản nhóm và khoản sổ cá nhân liên kết ghi cùng một lần bằng NhomSo (nhom-so.js); số dư, quỹ, ai trả ai do Chia (chia.js) tính.
(function () {
  const S = window.SO; if (!S) return;
  const $ = i => document.getElementById(i), $$ = (q, r = document) => [...r.querySelectorAll(q)], E = S.E, vnd = S.vnd;
  // cur: nhóm đang xem · tab: Khoản/Số dư/Trả nhau · kf: lọc khoản nhóm có quỹ · openP: người đang mở ở Số dư · hub: trả cho người giữ quỹ
  let cur = '', tab = 'khoan', kf = '', openP = '', hub = false, mot = '', qrOpen = '', ed = null, edG = null, edF = null, edH = null;

  // ----- đọc dữ liệu -----
  const groups = () => [...S.mem().grp].map(([id, g]) => ({ ...g, id }));
  const grpGet = id => { const g = S.mem().grp.get(id); return g && { ...g, id }; };
  const itemsOf = (id, M) => [...(M || S.mem()).gx].filter(([, x]) => x.g === id).map(([k, x]) => ({ ...x, id: k }));
  const me = g => (g.tv.find(t => t.toi) || {}).id || '';
  const nameOf = (g, id) => (g.tv.find(t => t.id === id) || {}).ten || 'Người đã xóa';
  const bal = (g, L) => window.Chia ? Chia.balances(g, L || itemsOf(g.id)) : {};
  const fund = (g, L) => g.quy && window.Chia && Chia.quy ? Chia.quy(g, L || itemsOf(g.id)) : { co: false, con: 0, gop: {}, tui: {}, huong: {}, vi: {}, ung: 0 };
  // số của Tôi dùng chung cho danh sách, hero, Tổng quan: nhóm có quỹ theo "Còn lại" (V), không quỹ theo số dư
  const mineV = (g, L, q) => { q = q || fund(g, L); return (q.co ? q.vi[me(g)] : bal(g, L)[me(g)]) || 0; };
  const used = (g, L) => { const u = new Set(); for (const x of L || itemsOf(g.id)) { u.add(x.by); if (x.den) u.add(x.den); Object.keys(x.chia || {}).forEach(k => u.add(k)); } return u; };
  const isFund = x => x.loai === 'gop' || x.tu === 'quy' || !!x.giao;
  const newId = () => Math.random().toString(36).slice(2, 8);
  // Đọc số tiền cho VoiceOver: "1 triệu 200 nghìn đồng" thay vì "1.200.000"
  function say(n) {
    n = Math.round(Math.abs(n)); if (!n) return '0 đồng'; const p = [];
    for (const [v, w] of [[1e9, 'tỷ'], [1e6, 'triệu'], [1e3, 'nghìn']]) if (n >= v) { p.push(Math.floor(n / v) + ' ' + w); n %= v; }
    if (n) p.push(String(n)); return p.join(' ') + ' đồng';
  }
  const money = (n, cls = '') => `<b class="n ${cls}" aria-label="${n < 0 ? 'âm ' : ''}${say(n)}">${S.signed(n)}</b>`;
  const face = g => g.ic ? `<i class="tile gface" aria-hidden="true">${E(g.ic)}</i>` : `<i class="tile" aria-hidden="true">${S.ic('users')}</i>`;
  // Số dư của Tôi thành chữ, màu luôn đi kèm chữ
  const stand = (v, you = 'Bạn') => v > 0 ? `<span class="gin">${you} được nhận ${vnd(v)}đ</span>` : v < 0 ? `<span class="gout">${you} nợ ${vnd(-v)}đ</span>` : `<span>${you} không nợ ai</span>`;
  const srcOpts = (v, def) => S.opts([['', 'Chưa chọn'], ...S.srcs().filter(s => !s.hidden || s.id === v).map(s => [s.id, s.name])], v || def || '');
  const errIn = id => t => { $(id).textContent = t || ''; $(id).hidden = !t; };
  const fail = (e, err) => err(e && e.code === 'nhom' ? e.msg : S.why(e));

  // ----- ghi quỹ: dùng NhomSo.gop/giao/tach (Dev 3); chưa có thì làm cùng việc bằng save/put trong cùng commit -----
  function gopAll(M, gid, rows, o) {
    if (window.NhomSo && NhomSo.gop) return NhomSo.gop(M, gid, rows, o);
    const g = { ...M.grp.get(gid), id: gid }, m = me(g);
    return rows.map(r => NhomSo.save(M, S.gxBody({ g: gid, loai: 'gop', by: r.by, den: g.giu, amount: r.amount, date: o.date, said: o.said || '', desc: 'Góp quỹ', cat: '' }), { src: (r.by === m) !== (g.giu === m) ? o.src : undefined }).id);
  }
  function giaoTo(M, gid, to, o) {
    if (window.NhomSo && NhomSo.giao) return NhomSo.giao(M, gid, to, o);
    const raw = M.grp.get(gid), g = { ...raw, id: gid }, Q = fund(g, itemsOf(gid, M)).con;
    if (Q < 0) throw { code: 'nhom', msg: `Quỹ đang âm ${vnd(-Q)}đ (${nameOf(g, g.giu)} đang ứng). Hãy góp thêm cho quỹ về ≥ 0 rồi đổi người giữ.` };
    let id = '';
    if (Q > 0) {
      id = S.uid(); const d = S.gxBody({ g: gid, loai: 'tra', giao: 1, by: g.giu, den: to, amount: Q, date: o.date, desc: 'Bàn giao quỹ', cat: '' });
      const t = NhomSo.txFor(d, g, null, o.src, id); if (t) { const tid = S.uid(); S.put(M, 'tx', tid, t); d.tx = tid; }
      S.put(M, 'gx', id, d);
    }
    S.put(M, 'grp', gid, { ...raw, giu: to });
    return id;
  }
  function tachSave(M, d, o) {
    if (window.NhomSo && NhomSo.tach) return NhomSo.tach(M, { ...d, id: o.id || undefined }, o);
    const q = o.tuQuy, rest = d.amount - q, ids = Object.keys(d.chia), w = {}; ids.forEach(i => w[i] = d.chia[i]);
    const c1 = Chia.split(q, ids, 'phan', w, d.by).chia, c2 = {}; ids.forEach(i => c2[i] = d.chia[i] - c1[i]);
    const a = NhomSo.save(M, S.gxBody({ ...d, amount: q, cach: 'tien', nhap: {}, chia: c1 }), { id: o.id, src: o.src }).id;
    const g = M.grp.get(d.g), mine = o.nguoi === me({ ...g });
    const b = NhomSo.save(M, S.gxBody({ ...d, tu: '', by: o.nguoi, amount: rest, cach: 'tien', nhap: {}, chia: c2 }), { src: mine ? o.src2 : undefined }).id;
    return [a, b];
  }

  // ----- danh sách nhóm -----
  let showOld = false;
  function drawList() {
    const G = groups(), open = G.filter(g => !g.luu).sort((a, b) => (b.upd || 0) - (a.upd || 0)), old = G.filter(g => g.luu);
    let get = 0, owe = 0, keep = 0; const du = new Map(open.map(g => { const L = itemsOf(g.id), q = fund(g, L), v = mineV(g, L, q); v > 0 ? get += v : owe -= v; if (q.co && g.giu === me(g) && q.con > 0) keep += q.con; return [g.id, v]; }));
    $('gHero').innerHTML = G.length ? `<div class="duo"><div><span>Được nhận lại</span>${money(get)}</div><div><span>Còn nợ</span>${money(owe)}</div></div>${keep ? `<p class="cmp">Bạn đang giữ quỹ <b class="n">${vnd(keep)}đ</b> của nhóm, không phải tiền của bạn</p>` : ''}` : '';
    const row = g => { const L = itemsOf(g.id), q = fund(g, L), v = du.has(g.id) ? du.get(g.id) : mineV(g, L, q);
      return `<button type="button" class="cell gr" data-g="${E(g.id)}">${face(g)}<span>${E(g.ten)}<small>${g.tv.filter(t => !t.roi).length} người · ${L.length} khoản${q.co ? ` · quỹ ${q.con < 0 ? 'âm ' + vnd(-q.con) : 'còn ' + vnd(q.con)}` : ''}</small><small>${L.length ? stand(v) : 'Chưa có khoản nào'}${q.co && g.giu === me(g) && q.con > 0 ? ` · đang giữ quỹ ${vnd(q.con)}đ` : ''}</small></span>${S.ic('right')}</button>`; };
    $('nhom').innerHTML = !G.length
      ? `<div class="group blank"><p><b>Chia tiền với bạn bè</b>Ghi ai trả, chia cho ai, hoặc góp quỹ chung. Sổ tính ai nợ ai, và chỉ cộng phần của bạn vào “Đã chi”.</p><button type="button" class="btn soft" data-gnew>Tạo nhóm</button></div>`
      : `${open.length ? `<div class="group">${open.map(row).join('')}</div>` : '<p class="empty">Mọi nhóm đã lưu trữ.</p>'}<button type="button" class="btn soft wide gnew" data-gnew>${S.ic('plus')}Tạo nhóm</button>`
        + (old.length ? `<div class="h2"><h2>Đã lưu trữ</h2><button type="button" class="more2" data-gold aria-expanded="${showOld}">${showOld ? 'Thu gọn' : `Xem ${old.length} nhóm`}</button></div>${showOld ? `<div class="group">${old.map(row).join('')}</div>` : ''}` : '');
  }

  // ----- chi tiết nhóm -----
  function quyCard(g, q, L) {
    const giu = nameOf(g, g.giu), sum = f => L.filter(f).reduce((a, x) => a + x.amount, 0), gop = sum(x => x.loai === 'gop'), thu = sum(x => x.loai === 'thu' && x.tu === 'quy' && !x.kiem), chi = sum(x => x.loai === 'chi' && x.tu === 'quy' && !x.kiem), hoan = sum(x => x.loai === 'tra' && x.tu === 'quy' && !x.giao), kiem = sum(x => x.kiem && x.loai === 'thu') - sum(x => x.kiem && x.loai === 'chi'); // góp + thu vào − chi − hoàn ± kiểm = Quỹ còn
    return `<div class="group qcard${q.con < 0 ? ' am' : ''}" aria-label="Quỹ chung"><div class="qtop"><span>${q.con < 0 ? 'Quỹ âm' : 'Quỹ còn'}</span><b class="n" aria-label="${q.con < 0 ? 'Quỹ âm ' : 'Quỹ còn '}${say(q.con)}">${vnd(Math.abs(q.con))}<small>đ</small></b>${q.con < 0 ? `<em>${E(giu)} đang ứng ${vnd(-q.con)}đ</em>` : ''}<p>${E(giu)} giữ · đã góp ${vnd(gop)}${thu ? ` · thu vào ${vnd(thu)}` : ''} · đã chi từ quỹ ${vnd(chi)}${hoan ? ` · đã hoàn ${vnd(hoan)}` : ''}${kiem ? ` · kiểm quỹ ${kiem > 0 ? 'dư' : 'thiếu'} ${vnd(Math.abs(kiem))}` : ''}</p></div>`
      + (g.luu ? '' : `<div class="qb1"><button type="button" class="btn qbg" data-qgop>Góp quỹ</button><button type="button" class="btn qbk" data-xnew>Ghi khoản</button></div><div class="qb2"><button type="button" class="pill" data-qgiao>Đổi người giữ</button><button type="button" class="pill" data-qhoan${q.con > 0 ? '' : ' disabled'}>Hoàn quỹ</button><button type="button" class="pill" data-qthu>Thu vào quỹ</button><button type="button" class="pill" data-qkiem>Kiểm quỹ</button></div>`) + '</div>';
  }
  function drawGrp() {
    const g = grpGet(cur); if (!g) { cur = ''; return S.go('nhom'); }
    const L = itemsOf(g.id), du = bal(g, L), m = me(g), q = fund(g, L), tong = window.Chia ? Chia.tong(g, L) : 0, mine = window.Chia ? Chia.cuaToi(g, L) : 0;
    const vm = mineV(g, L, q);
    $('grpHero').innerHTML = `<h1 class="gh1">${g.ic ? `<span aria-hidden="true">${E(g.ic)}</span> ` : ''}${E(g.ten)}</h1><p class="cmp">${g.tv.filter(t => !t.roi).length} người${q.co ? ` · quỹ chung, ${E(nameOf(g, g.giu))} giữ` : ''}</p><div class="duo trio"><div><span>Tổng chi nhóm</span>${money(tong)}</div><div><span>Phần của bạn</span>${money(mine)}</div><div><span>${vm < 0 ? 'Bạn còn nợ' : 'Bạn được nhận'}</span>${money(Math.abs(vm))}</div></div>${q.co && g.giu === m && q.con > 0 ? `<p class="cmp">Đang giữ quỹ <b class="n">${vnd(q.con)}đ</b>, tiền giữ hộ nhóm</p>` : ''}${q.co ? quyCard(g, q, L) : ''}`; // thẻ Quỹ nằm trong đầu màn (thiết kế Nhom-quy)
    const T = [['khoan', 'Khoản'], ['du', 'Số dư'], ['tra', q.co ? 'Kết thúc' : 'Trả nhau'], ['them', 'Thêm']], zero = L.length && Object.values(du).every(v => !v), done = zero && !q.con;
    let h = g.luu ? `<div class="gluu"><p>Nhóm đã lưu trữ, chỉ xem.</p><button type="button" class="pill" data-gunluu>Khôi phục</button></div>` : q.co ? '' : `<button type="button" class="btn wide gadd" data-xnew>${S.ic('plus')}Thêm khoản</button>`;
    if (zero && q.co && q.con > 0 && !g.luu) h += `<div class="gluu ok"><p>Mọi người đã xong. Quỹ còn ${vnd(q.con)}đ là phần của ${E(nameOf(g, g.giu))}.</p><button type="button" class="pill" data-endq>Kết thúc quỹ</button></div>`;
    if (done && !g.luu) h += `<div class="gluu ok"><p>Mọi người đã xong${q.co ? ', quỹ về 0' : ''}. Lưu trữ nhóm?</p><button type="button" class="pill" data-gluu>Lưu trữ</button></div>`;
    h += `<div class="seg gseg" role="tablist" aria-label="Xem">${T.map(([k, l]) => `<button type="button" role="tab" id="gt-${k}" aria-selected="${tab === k}" aria-controls="gPane" class="${tab === k ? 'on' : ''}" data-gtab="${k}">${l}</button>`).join('')}</div><div id="gPane" role="tabpanel" aria-labelledby="gt-${tab}">`;
    if (tab === 'khoan') {
      const F = [['', 'Tất cả'], ['gop', 'Góp'], ['quy', 'Chi quỹ'], ['tui', 'Chi túi']], ok = x => !kf || (kf === 'gop' ? x.loai === 'gop' : kf === 'quy' ? x.loai === 'chi' && x.tu === 'quy' : x.loai === 'chi' && x.tu !== 'quy'), A = L.filter(ok);
      if (q.co && L.length) h += `<div class="chipw gkf" role="group" aria-label="Lọc khoản">${F.map(([k, l]) => `<button type="button" class="chip${kf === k ? ' on' : ''}" aria-pressed="${kf === k}" data-kf="${k}">${l}</button>`).join('')}</div>`;
      h += A.length ? days(g, A) : `<p class="empty">${L.length ? 'Không có khoản nào khớp.' : 'Chưa có khoản nào. Chạm “Thêm khoản” để ghi khoản đầu tiên.'}</p>`;
    }
    if (tab === 'du') h += q.co ? duQuy(g, L, q) : duPlain(g, du);
    if (tab === 'tra') {
      if (mot && !du[mot]) mot = ''; // đã tất toán xong
      // chia tới đồng, đồng lẻ người trả chịu (chủ app chốt đợt 3: không làm tròn 1.000đ). mot: tất toán riêng một người, ưu tiên người giữ quỹ (nhóm có quỹ) hoặc Tôi
      const P = !window.Chia ? [] : mot && Chia.settleMot ? Chia.settleMot(du, mot, { uu: q.co ? g.giu : m, order: g.tv.map(t => t.id) }) : Chia.settle(du, g.tv.map(t => t.id), hub ? { hub: g.giu } : {});
      if (mot) h += `<div class="gluu ok"><p>Tất toán cho ${E(nameOf(g, mot))}: trả xong thì ${E(nameOf(g, mot))} không còn số dư, rời nhóm được.</p><button type="button" class="pill" data-motx>Xem cả nhóm</button></div>`;
      if (!mot && P.length) h += `<div class="group gket"><p class="gket1">${P.length === 1 ? 'Chỉ cần 1 lần chuyển là xong' : `Chỉ cần ${P.length} lần chuyển là xong`}</p></div>`;
      if (q.co && !mot) h += `<p class="foot gexp">${q.con > 0 ? `${E(nameOf(g, g.giu))} đang giữ ${vnd(q.con)}đ tiền quỹ nên trả từ đó trước. ` : q.con < 0 ? `${E(nameOf(g, g.giu))} đang ứng ${vnd(-q.con)}đ cho quỹ. ` : ''}Chia theo “Còn lại” của từng người, không chia đều số quỹ.</p>`;
      h += P.length ? `<div class="group">${P.map(p => `<div class="cell gpay"><span><b>${E(nameOf(g, p.from))} <span aria-hidden="true">→</span><span class="vh"> trả cho </span> ${E(nameOf(g, p.to))}</b><small>${p.from === m ? 'Bạn chuyển' : p.to === m ? 'Bạn nhận' : 'Giữa hai bạn ấy'}</small></span>${money(p.amount)}${p.to === m && tk() && window.QR ? `<button type="button" class="pill" data-qr="${E(p.from)}|${p.amount}" aria-expanded="${qrOpen === p.from + '|' + p.amount}">Mã QR</button>` : ''}${qrOpen === p.from + '|' + p.amount && p.to === m ? qrBox(g, p) : ''}${g.luu ? '' : `<button type="button" class="pill" data-paid="${E(p.from)}|${E(p.to)}|${p.amount}" aria-label="Đánh dấu ${E(nameOf(g, p.from))} đã trả ${E(nameOf(g, p.to))} ${say(p.amount)}">Đã trả</button>`}</div>`).join('')}</div>`
        + `<label class="cell row ghub"><span>Mọi người trả cho người giữ quỹ (${E(nameOf(g, g.giu))})</span><input type="checkbox" class="sw" role="switch" data-hub${hub ? ' checked' : ''}></label>`
        + `<p class="foot">${hub ? 'Ai nợ thì chuyển cho người giữ quỹ, người giữ chuyển cho ai được nhận. Nhiều lần chuyển hơn nhưng dễ theo dõi.' : 'Cách trả ít lần chuyển nhất. Có thể bạn trả cho người không trực tiếp trả hộ bạn, tổng vẫn đúng.'}</p>${q.co && !g.luu ? '<button type="button" class="btn soft wide" data-keep>Giữ quỹ cho lần sau</button>' : ''}`
        : `<p class="empty">${L.length ? 'Không ai nợ ai. Nhóm đã xong.' : 'Chưa có khoản nào.'}</p>`;
    }
    // Thêm: phần của Dev 2/3 viết thành render(el, …) trong tệp riêng, ở đây chỉ chừa chỗ và gọi (thiếu tệp nào thì bỏ mục đó)
    const has = (o, f) => window[o] && window[o][f || 'render'];
    const R = tab !== 'them' ? [] : [['Mã chuyển khoản cho bạn (VietQR)', has('QRNhom') && (el => QRNhom.render(el, g, L))],
      ['Sổ quỹ theo thời gian', q.co && has('SoQuy') && (el => SoQuy.render(el, g, L))], ['Thống kê theo danh mục và theo người', has('NhomBao') && (el => NhomBao.render(el, g, L))],
      ['Ảnh hóa đơn', has('AnhNhom') && (el => AnhNhom.render(el, g, L))], ['Nhật ký thay đổi', has('NhatKy') && (el => NhatKy.render(el, g, L))]].filter(r => r[1]);
    if (tab === 'them') h += R.length ? R.map(([t], i) => `<h3 class="q1">${t}</h3><div class="grnd" data-r="${i}"></div>`).join('') : '<p class="empty">Chưa có mục nào.</p>';
    if (tab === 'tra' && !mot && L.length) {
      const H = q.co ? q.huong[m] || 0 : window.Chia ? Chia.cuaToi(g, L) : 0, gop = q.co ? q.gop[m] || 0 : 0;
      h += `<h3 class="q1">Trong sổ của bạn</h3><div class="group gso"><div class="cell"><span>Đã chi (phần bạn hưởng)</span>${money(H)}</div>${gop ? `<div class="cell"><span>Tiền góp quỹ ${vnd(gop)}</span><small>không tính là chi</small></div>` : ''}<div class="cell"><span>Tiền trả lại nhau</span><small>ghi là chuyển tiền</small></div></div>`
        + `<h3 class="q1">Gửi cho nhóm</h3><div class="gsend"><button type="button" class="btn soft" data-zq="nhom">Chép tóm tắt</button><button type="button" class="btn soft" data-zq="link">Link chỉ xem</button></div>`;
    }
    $('grp').innerHTML = h + '</div>';
    R.forEach(([, f], i) => { const el = $('grp').querySelector(`[data-r="${i}"]`); try { f(el); } catch (e) { el.innerHTML = '<p class="foot">Chưa hiện được mục này.</p>'; } });
  }
  // VietQR vẽ trên máy (qr.js) cho gợi ý trả về Tôi, dùng "Tài khoản nhận tiền" (chỉ trên máy). Nội dung không dấu: "<nhóm> - <người>"
  function qrBox(g, p) {
    const t = tk(); if (!t) return ''; let svg = '';
    try { const note = `${g.ten} - ${nameOf(g, p.from)}`; svg = QR.svg(QR.vietqr({ bank: t.nh, acc: t.so, amount: p.amount, note }), { px: 4, label: `VietQR ${nameOf(g, p.from)} chuyển ${say(p.amount)}` }); } catch (e) { return '<p class="foot gqrb">Chưa vẽ được mã: kiểm tra tên ngân hàng trong Cài đặt.</p>'; }
    return `<div class="gqrb"><div class="gqr">${svg}</div><p class="foot">${E(nameOf(g, p.from))} mở app ngân hàng, quét mã: số tiền và nội dung đã điền sẵn vào ${E(t.nh)} ${E(t.so.replace(/\d(?=\d{4})/g, '•'))}.</p></div>`;
  }
  function duPlain(g, du) {
    const top = Math.max(1, ...Object.values(du).map(Math.abs));
    return `<div class="group">${g.tv.map(t => { const v = du[t.id] || 0; return `<div class="cell gdu"><span>${E(t.ten)}${t.roi ? ' <small>(đã rời)</small>' : ''}<small>${v > 0 ? `<span class="gin">được nhận ${vnd(v)}đ</span>` : v < 0 ? `<span class="gout">còn nợ ${vnd(-v)}đ</span>` : 'không nợ ai'}</small><i class="gbar ${v < 0 ? 'neg' : ''}" aria-hidden="true"><i style="width:${Math.abs(v) / top * 100}%"></i></i></span>${v && !g.luu ? `<button type="button" class="pill" data-mot="${E(t.id)}">Tất toán</button>` : ''}</div>`; }).join('')}</div><p class="foot">Số dương là trả nhiều hơn phần của mình, số âm là còn nợ. Tổng các số dư luôn bằng 0.</p>`;
  }
  // Nhóm có quỹ: Đã góp · Trả túi · Được hưởng · Còn lại (V), chạm một người để xem các khoản tạo nên số đó
  function duQuy(g, L, q) {
    const du = bal(g, L);
    const n = (o, id) => o[id] || 0;
    const rows = g.tv.map(t => {
      const V = n(q.vi, t.id), on = openP === t.id;
      const mine = on ? L.filter(x => x.by === t.id || x.den === t.id || n(x.chia || {}, t.id) > 0).filter(x => !(x.giao) && !(x.loai === 'gop' && x.den === t.id && x.by !== t.id) && !(x.tu === 'quy' && x.by === t.id && !n(x.chia || {}, t.id) && x.loai === 'chi')) : [];
      const why = x => x.loai === 'gop' ? `góp +${vnd(x.amount)}` : x.loai === 'tra' ? (x.den === t.id ? `nhận ${x.tu === 'quy' ? 'từ quỹ ' : ''}−${vnd(x.amount)}` : `trả lại +${vnd(x.amount)}`) : [x.by === t.id && x.tu !== 'quy' ? `trả túi +${vnd(x.amount)}` : '', n(x.chia, t.id) ? `hưởng −${vnd(x.chia[t.id])}` : ''].filter(Boolean).join(', ');
      return `<div class="qrow"><button type="button" class="qp" data-pv="${E(t.id)}" aria-expanded="${on}"><span class="qn">${E(t.ten)}${t.roi ? ' <small>(đã rời)</small>' : ''}${t.id === g.giu ? ' <small>(giữ quỹ)</small>' : ''}</span><span class="qv ${V > 0 ? 'gin' : V < 0 ? 'gout' : ''}"><small>${V > 0 ? 'được nhận' : V < 0 ? 'còn phải trả' : 'xong'}</small>${money(Math.abs(V))}</span></button>`
        + `<div class="q3" aria-label="Chi tiết của ${E(t.ten)}"><span><small>Đã góp</small>${money(n(q.gop, t.id))}</span><span><small>Trả túi</small>${money(n(q.tui, t.id))}</span><span><small>Được hưởng</small>${money(n(q.huong, t.id))}</span></div>`
        + (on ? `<div class="qlist">${mine.length ? mine.map(x => `<p><span>${E(S.dayName(x.date).split(',').pop().trim())} · ${E(x.desc)}</span><b class="n">${why(x)}</b></p>`).join('') : '<p>Chưa có khoản nào.</p>'}${du[t.id] && !g.luu ? `<button type="button" class="pill" data-mot="${E(t.id)}">Tất toán cho ${E(t.ten)}</button>` : ''}</div>` : '') + '</div>';
    }).join('');
    return `<div class="group qdu">${rows}<div class="qrow qfund"><span>Quỹ còn (${E(nameOf(g, g.giu))} giữ)</span>${money(q.con)}</div></div><p class="foot">Còn lại = Đã góp + Trả túi − Được hưởng (± trả nhau). Người giữ quỹ đang cầm “Quỹ còn” của cả nhóm.</p>`;
  }
  function days(g, L) {
    const m = me(g), D = new Map(); for (const x of [...L].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0))) D.has(x.date) ? D.get(x.date).push(x) : D.set(x.date, [x]);
    const who = x => x.tra ? Object.keys(x.tra).map(i => E(nameOf(g, i))).join(', ') : E(nameOf(g, x.by));
    const chiSub = x => `${x.kiem ? '<i class="qtag">Kiểm quỹ</i> ' : ''}${x.loai === 'thu' ? (x.tu === 'quy' ? `<i class="qtag">Quỹ</i> thu vào quỹ` : `Thu · ${who(x)} cầm tiền`) : x.tu === 'quy' ? `<i class="qtag">Quỹ</i> ${E(nameOf(g, x.by))} chi` : `${who(x)} trả${g.quy ? ' (túi)' : ''}`} · chia ${Object.keys(x.chia).filter(k => x.chia[k] > 0).length}${(x.chia[m] || 0) > 0 ? ` · phần bạn ${vnd(x.chia[m])}` : ''}`;
    return [...D].map(([d, a]) => `<section class="day"><h3><span>${E(S.dayName(d))}</span></h3><div class="group">${a.map(x => {
      const sub = x.loai === 'gop' ? `${E(nameOf(g, x.by))} góp vào quỹ · ${E(nameOf(g, x.den))} giữ` : x.giao ? `Bàn giao quỹ: ${E(nameOf(g, x.by))} → ${E(nameOf(g, x.den))}` : x.loai === 'tra' ? (x.tu === 'quy' ? `<i class="qtag">Quỹ</i> hoàn cho ${E(nameOf(g, x.den))}` : `${E(nameOf(g, x.by))} trả ${E(nameOf(g, x.den))}`) : chiSub(x);
      const icon = x.loai === 'gop' ? `<i class="cat qi" aria-hidden="true">${S.ic('import')}</i>` : x.giao ? `<i class="cat qi" aria-hidden="true">${S.ic('users')}</i>` : S.catIc(x.cat);
      const lab = x.loai === 'gop' ? 'Góp quỹ' : x.giao ? 'Bàn giao quỹ' : '';
      return `<div class="item gxr"><button type="button" class="tx" data-x="${E(x.id)}">${icon}<span class="t"><b>${E(lab && x.desc === 'Góp quỹ' ? lab : x.desc)}</b><small>${sub}</small></span><b class="n amt ${x.loai === 'thu' ? 'thu' : x.loai !== 'chi' ? 'chuyen' : ''}" aria-label="${say(x.amount)}">${x.loai === 'gop' || x.loai === 'thu' ? '+' : ''}${vnd(x.amount)}</b></button></div>`;
    }).join('')}</div></section>`).join('');
  }
  function draw() { if (S.view() === 'grp') drawGrp(); else drawList(); }

  // ----- tạo, sửa nhóm (quỹ chung, rời nhóm, lưu trữ, xóa) -----
  const errG = errIn('gErr');
  function openN(g) {
    S.hush(); errG(''); const base = g ? { ...g, tv: g.tv.map(t => ({ ...t })) } : { ten: '', ic: '', tv: [{ id: newId(), ten: 'Tôi', toi: 1 }], giu: '' };
    const L = g ? itemsOf(g.id) : [];
    edG = { ...base, used: g ? used(g, L) : new Set(), du: g ? bal(g, L) : {}, wasQuy: !!(g && g.quy), hasFund: L.some(isFund) };
    $('hN').textContent = g ? 'Sửa nhóm' : 'Tạo nhóm'; $('gTen').value = base.ten; $('gIc').value = base.ic || ''; $('gNew').value = ''; $('gQuy').checked = !!base.quy; $('gGop0').value = '';
    $('gAct').hidden = !g; $('gXoaQ').hidden = true; $('gLuu').textContent = g && g.luu ? 'Khôi phục nhóm' : 'Lưu trữ nhóm';
    drawN(); S.show($('dN'), 'hN'); if (!g) $('gTen').focus();
  }
  function drawN() {
    const g = edG, quy = $('gQuy').checked;
    $('gTv').innerHTML = g.tv.map((t, i) => {
      const lock = t.toi || g.used.has(t.id) || (g.du[t.id] || 0) !== 0;
      const act = t.toi ? '' : lock ? `<button type="button" class="pill groi" data-tvr="${i}" aria-pressed="${!!t.roi}">${t.roi ? 'Quay lại' : 'Rời nhóm'}</button>` : `<button type="button" class="x" data-tvx="${i}" aria-label="Xóa ${E(t.ten)}">${S.ic('close')}</button>`;
      return `<div class="cell row gtv${t.roi ? ' roi' : ''}"><input data-tvi="${i}" value="${E(t.ten)}" maxlength="40" autocomplete="off" aria-label="Tên thành viên ${i + 1}"${t.toi ? ' readonly' : ''}>${t.toi ? '<small>Bạn</small>' : t.roi ? '<small>Đã rời</small>' : ''}<label class="ghe"><span aria-hidden="true">×</span><input data-he="${i}" inputmode="decimal" autocomplete="off" value="${t.he ? String(t.he).replace('.', ',') : ''}" placeholder="1" aria-label="Hệ số của ${E(t.ten)}: số phần mặc định khi chia theo phần"></label>${act}</div>`;
    }).join('');
    $('gGiu').innerHTML = S.opts(g.tv.filter(t => !t.roi || t.id === g.giu).map(t => [t.id, t.ten]), g.giu || me(g));
    const lockGiu = g.wasQuy && g.hasFund; $('gGiu').disabled = lockGiu; $('lGop0').hidden = !quy || g.wasQuy;
    $('gQuyN').textContent = lockGiu ? 'Đổi người giữ quỹ bằng nút “Đổi người giữ” ở thẻ Quỹ, để tiền quỹ được bàn giao đúng.' : quy ? 'Mọi người góp cho người giữ quỹ, khoản chi mặc định trả từ quỹ.' : 'Bật khi cả nhóm góp tiền cho một người giữ, rồi chi từ đó.';
  }
  function addPeople() {
    const names = $('gNew').value.split(/[,;\n]| và /).map(s => s.trim()).filter(Boolean); if (!names.length) return false;
    const have = new Set(edG.tv.map(t => VN.strip(t.ten)));
    for (const n of names) { if (edG.tv.length >= 30) { errG('Mỗi nhóm tối đa 30 người.'); break; } if (have.has(VN.strip(n))) continue; have.add(VN.strip(n)); edG.tv.push({ id: newId(), ten: n.slice(0, 40) }); }
    $('gNew').value = ''; drawN(); return true;
  }
  $('gNewB').onclick = () => { errG(''); addPeople(); $('gNew').focus(); };
  $('gNew').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); errG(''); addPeople(); } };
  $('gQuy').onchange = () => { errG(''); if (!$('gQuy').checked && edG.hasFund) { $('gQuy').checked = true; errG('Nhóm đã có khoản góp hoặc chi từ quỹ nên không tắt quỹ được.'); } drawN(); };
  $('gTv').addEventListener('input', e => { const i = e.target.dataset.tvi; if (i !== undefined) { edG.tv[+i].ten = e.target.value; const o = [...$('gGiu').options].find(o => o.value === edG.tv[+i].id); if (o) o.textContent = e.target.value; } });
  $('gTv').addEventListener('click', e => {
    const b = e.target.closest('[data-tvx]'); if (b) { const t = edG.tv[+b.dataset.tvx]; edG.tv.splice(+b.dataset.tvx, 1); if (edG.giu === t.id) edG.giu = ''; return drawN(); }
    const r = e.target.closest('[data-tvr]'); if (!r) return; const t = edG.tv[+r.dataset.tvr]; errG('');
    if (!t.roi && t.id === (edG.giu || me(edG)) && $('gQuy').checked && edG.wasQuy) return errG(`${t.ten} đang giữ quỹ. Đổi người giữ quỹ trước khi rời nhóm.`);
    t.roi = t.roi ? 0 : 1; if (t.roi && edG.giu === t.id) edG.giu = me(edG); drawN();
    const v = edG.du[t.id] || 0; if (t.roi && v && edG.id) { errG(`${t.ten} còn số dư ${v > 0 ? 'được nhận ' : 'phải trả '}${vnd(Math.abs(v))}đ. Nên tất toán trước khi rời.`); $('gErr').insertAdjacentHTML('beforeend', ` <button type="button" class="pill" data-tat="${E(t.id)}">Tất toán cho ${E(t.ten)}</button>`); }
  });
  $('gErr').addEventListener('click', e => { const b = e.target.closest('[data-tat]'); if (!b) return; $('dN').close(); mot = b.dataset.tat; tab = 'tra'; drawGrp(); });
  $('gGiu').onchange = () => { edG.giu = $('gGiu').value; };
  $('gTv').addEventListener('change', e => { const i = e.target.dataset.he; if (i === undefined) return; const v = e.target.value.trim(), n = +v.replace(',', '.'); if (!v) delete edG.tv[+i].he; else if (Number.isFinite(n) && n > 0 && n <= 1000) edG.tv[+i].he = n; else { errG('Hệ số là số lớn hơn 0, ví dụ 2 hoặc 0,5.'); e.target.value = edG.tv[+i].he || ''; } });
  $('fN').onsubmit = e => {
    e.preventDefault(); if (!$('dN').open) return; addPeople();
    const ten = $('gTen').value.trim(); if (!ten) { errG('Đặt tên cho nhóm, ví dụ: Đà Lạt 12/2026.'); return $('gTen').focus(); }
    if (edG.tv.some(t => !t.ten.trim())) return errG('Có thành viên chưa có tên.');
    if (edG.tv.filter(t => !t.roi).length < 2) { errG('Thêm ít nhất một người nữa để chia.'); return $('gNew').focus(); }
    const quy = $('gQuy').checked, g0 = $('gGop0').value.trim(), gop0 = !quy || edG.wasQuy || !g0 ? 0 : S.money(g0);
    if (typeof gop0 === 'string') { errG(gop0); return $('gGop0').focus(); }
    const id = edG.id || S.uid(), d = S.gBody({ ...edG, ten, ic: $('gIc').value, giu: edG.wasQuy && edG.hasFund ? edG.giu : $('gGiu').value, quy, at: edG.at || Date.now() });
    if (!d) return errG('Thông tin nhóm chưa đúng, bạn xem lại tên các thành viên.');
    try {
      const isNew = !edG.id, ch = S.commit(M => { if (!isNew && NhomSo.checkGrp) NhomSo.checkGrp(M, id, d); S.put(M, 'grp', id, d); if (gop0 > 0) gopAll(M, id, d.tv.filter(t => !t.roi).map(t => ({ by: t.id, amount: gop0 })), { date: S.today(), src: 'tien-mat' }); });
      $('dN').close(); if (isNew) { cur = id; tab = 'khoan'; kf = ''; S.go('grp', true); }
      S.toast((isNew ? 'Đã tạo nhóm ' : 'Đã sửa nhóm ') + ten + (gop0 > 0 ? `, góp quỹ ${vnd(gop0 * d.tv.filter(t => !t.roi).length)}đ` : ''), S.back(ch));
    } catch (e) { fail(e, errG); }
  };
  const setLuu = (id, on) => { const g = S.mem().grp.get(id); if (!g) return; try { const ch = S.commit(M => S.put(M, 'grp', id, S.gBody({ ...g, luu: on }))); S.toast(on ? `Đã lưu trữ ${g.ten}. Xem lại ở mục “Đã lưu trữ”` : `Đã khôi phục ${g.ten}`, S.back(ch)); } catch (e) { S.fail(e); } };
  $('gLuu').onclick = () => { const id = edG.id, on = !edG.luu; $('dN').close(); setLuu(id, on); if (on) S.go('nhom'); };
  $('gXoa').onclick = () => { errG(''); if (!edG.luu && itemsOf(edG.id).length) return errG('Lưu trữ nhóm trước khi xóa, để không lỡ tay mất số liệu.'); $('gXoaQ').hidden = false; $('gXoaA').focus(); };
  const dropG = withTx => { const id = edG.id, ten = edG.ten; try { const ch = S.commit(M => { for (const x of itemsOf(id, M)) { const t = x.tx && M.tx.get(x.tx); if (t && t.nhom === x.id) withTx && !t.imp ? S.rm(M, 'tx', x.tx) : S.put(M, 'tx', x.tx, S.body({ ...t, nhom: '' })); S.rm(M, 'gx', x.id); } S.rm(M, 'grp', id); }); /* xóa cả nhóm: không qua NhomSo.drop vì khoản quỹ trước bàn giao bị khóa sửa/xóa lẻ */ $('dN').close(); cur = ''; S.go('nhom'); S.toast(`Đã xóa nhóm ${ten}${withTx ? ' và các khoản trong sổ' : ''}`, S.back(ch)); } catch (e) { fail(e, errG); } };
  $('gXoaA').onclick = () => dropG(false); $('gXoaB').onclick = () => dropG(true);

  // ----- khoản nhóm -----
  const radio = (id, v) => { const a = $$('input', $(id)); if (v !== undefined) a.forEach(r => r.checked = r.value === v); return (a.find(r => r.checked) || {}).value; };
  const errX = errIn('xErr');
  let xCatV = '', catTouched = false;
  function setXCat(c) { xCatV = c; $('xCat').innerHTML = `<span>Danh mục</span><b>${S.catIc(c)}${E(c)}</b>${S.ic('down')}`; $$('button', $('xGrid')).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === c))); }
  const xGridOn = on => { $('xGrid').hidden = !on; $('xCat').setAttribute('aria-expanded', String(on)); };
  // x: khoản có sẵn (sửa) hoặc mẫu (thêm mới, "Đã trả")
  function openX(gid, x) {
    const g = grpGet(gid); if (!g) return;
    if (x && x.giao) return S.toast('Khoản bàn giao quỹ. Muốn đổi lại, dùng “Đổi người giữ” ở thẻ Quỹ.');
    if (g.luu) return S.toast('Nhóm đã lưu trữ. Khôi phục để sửa.');
    S.hush(); errX('');
    const old = x && x.id ? x : null, tx = old && old.tx && S.mem().tx.get(old.tx), m = me(g), q = fund(g);
    // "Đã trả" từ người giữ quỹ: trả từ tiền quỹ trước (Q về 0), phần vượt Q là tiền túi
    const tu = x ? x.tu === 'quy' || !x.id && x.loai === 'tra' && g.quy && x.by === g.giu && q.con > 0 ? 'quy' : '' : g.quy ? 'quy' : '';
    ed = { g: gid, id: old ? old.id : '', loai: (x && x.loai) || 'chi', tu, by: (x && x.by) || (tu ? g.giu : m), den: (x && x.den) || '', cach: (x && x.cach) || 'deu', old,
      who: new Set(old && (old.loai === 'chi' || old.loai === 'thu') ? Object.keys(old.chia) : g.tv.filter(t => !t.roi).map(t => t.id)), nhap: { ...((x && x.nhap) || {}) }, tx: tx ? old.tx : '', tachBy: '',
      multi: !!(x && x.tra), tra: { ...((x && x.tra) || {}) }, anh: (x && x.anh) || '' }; // multi: nhiều người cùng trả (chi) / cùng cầm (thu), tra = { mã: đồng }
    ed.avail = q.con + (old && old.loai !== 'gop' && old.tu === 'quy' ? old.amount : 0); // quỹ còn nếu bỏ chính khoản đang sửa
    $('hX').textContent = ed.loai === 'gop' ? 'Sửa khoản góp quỹ' : ed.loai === 'tra' && tu ? (old ? 'Sửa hoàn quỹ' : 'Hoàn quỹ') : ed.loai === 'thu' && tu ? (old ? 'Sửa khoản thu vào quỹ' : 'Thu vào quỹ') : old ? 'Sửa khoản nhóm' : ed.loai === 'tra' ? 'Ghi trả lại' : 'Thêm khoản nhóm';
    radio('xLoai', ed.loai === 'gop' ? 'chi' : ed.loai); radio('xCach', ed.cach); $('xLoai').hidden = ed.loai === 'gop' || (ed.loai === 'tra' && !!tu && !!old);
    $('xAmt').value = x && x.amount ? vnd(x.amount) : ''; fitX(); $('xDesc').value = (x && x.desc) || ''; $('xDate').value = (x && x.date) || S.today(); $('xSaid').value = (x && x.said) || '';
    catTouched = !!old; catFor(ed.loai, x && (x.loai === 'chi' || x.loai === 'thu') ? x.cat : ''); $('xCalc').textContent = '';
    const srcNow = tx ? (tx.type === 'chuyen' ? tx.src || tx.to : tx.src) : '';
    $('xSrc').innerHTML = srcOpts(srcNow, !old && (tu || g.quy) ? 'tien-mat' : '');
    $('xDel').hidden = !old; $('xDelQ').hidden = true; $('xTachW').hidden = true; $('xTach').setAttribute('aria-expanded', 'false');
    $('xAnhB').hidden = !window.AnhNhom; anhV(); drawX(true); S.show($('dX'), 'hX'); if (!x || !x.amount) $('xAmt').focus();
  }
  // danh mục theo loại: chi dùng danh mục chi, thu dùng danh mục thu
  function catFor(loai, cur) { const t = loai === 'thu' ? 'thu' : 'chi', names = VN.catNames(t); $('xGrid').innerHTML = S.catGrid(t, cur); setXCat(cur && (names.includes(cur) || catTouched) ? cur : names[names.length - 1]); xGridOn(false); }
  // ảnh hóa đơn: lưu IndexedDB riêng (anh-nhom.js), khoản chỉ giữ mã; không vào bản sao, không vào link
  const anhV = () => { $('xAnhB').lastChild.textContent = ed.anh ? 'Đổi ảnh' : 'Ảnh hóa đơn'; if (ed.anh && window.AnhNhom) AnhNhom.xem($('xAnhV'), ed.anh, { xoa: true }); else $('xAnhV').innerHTML = ''; };
  const fitX = () => { $('xAmt').style.width = Math.max(1, $('xAmt').value.length) + .4 + 'ch'; };
  // ô số tiền nhận phép cộng "350+420+180" (Chia.calc, không eval); còn lại như ô số tiền của sổ
  const isCalc = v => /\d[\p{L}.,\s]*[-+*/×÷]|\d\s*[kK]?\s*x\s*\d|[()]/u.test(v); // có phép tính sau một số: 350k+420k, 2x300k, 2×300k
  const amtX = () => { const v = $('xAmt').value.trim(); if (!v) return 0; if (isCalc(v) && window.Chia && Chia.calc) { const c = Chia.calc(v); return Number.isFinite(c) && c > 0 ? c : NaN; } const n = S.money(v); return typeof n === 'number' ? n : NaN; };
  const chips = (g, sel, only) => g.tv.filter(t => !only || only(t)).map(t => `<button type="button" class="chip${sel(t.id) ? ' on' : ''}" aria-pressed="${sel(t.id)}" data-tv="${E(t.id)}">${E(t.ten)}${t.toi ? ' (bạn)' : ''}</button>`).join('');
  // Phần quỹ thiếu: số người giữ sẽ ứng nếu chi A từ quỹ
  const short = A => ed.loai === 'chi' && ed.tu === 'quy' && A > 0 && A > ed.avail ? A - Math.max(0, ed.avail) : 0;
  // rebuild: vẽ lại cả ô nhập từng người (đổi người, đổi cách chia); không thì chỉ cập nhật số, để ô đang gõ không mất con trỏ
  function drawX(rebuild) {
    const g = grpGet(ed.g); if (!g) return; const m = me(g), tra = ed.loai === 'tra', gop = ed.loai === 'gop', thu = ed.loai === 'thu', fundTra = tra && ed.tu === 'quy';
    if (ed.tu === 'quy' || tra || gop) ed.multi = false;
    $('xByL').textContent = gop ? 'Người góp' : fundTra ? 'Quỹ trả lại' : tra ? 'Ai trả lại' : thu ? (g.quy || ed.tu ? 'Tiền vào' : 'Ai cầm tiền') : g.quy || ed.tu ? 'Trả từ' : 'Ai trả';
    const fundChip = `<button type="button" class="chip qchip${ed.tu === 'quy' ? ' on' : ''}" aria-pressed="${ed.tu === 'quy'}" data-tu="quy">${thu ? 'Vào quỹ' : 'Quỹ'} (${E(nameOf(g, ed.tu === 'quy' ? ed.by : g.giu))} giữ)</button>`;
    $('xBy').innerHTML = ed.multi ? '' : (!gop && (g.quy || ed.tu) && (!tra || ed.tu === 'quy' || ed.by === g.giu) ? fundChip : '') + chips(g, id => ed.tu !== 'quy' && ed.by === id, t => !t.roi || t.id === ed.by);
    $('xMultiW').hidden = tra || gop || ed.tu === 'quy'; $('xMulti').setAttribute('aria-pressed', String(ed.multi)); $('xMulti').textContent = thu ? 'Nhiều người cùng cầm tiền' : 'Nhiều người cùng trả'; $('xTra').hidden = !ed.multi;
    if (ed.multi && rebuild) $('xTra').innerHTML = g.tv.filter(t => !t.roi || ed.tra[t.id]).map(t => `<div class="cell row xp"><span>${E(t.ten)}${t.toi ? ' (bạn)' : ''}</span><input data-tr="${E(t.id)}" inputmode="numeric" autocomplete="off" value="${ed.tra[t.id] ? vnd(ed.tra[t.id]) : ''}" placeholder="0" aria-label="Số tiền ${E(t.ten)} ${thu ? 'cầm' : 'trả'}"></div>`).join('');
    const A0 = amtX(), tsum = Object.values(ed.tra).reduce((a, b) => a + (b > 0 ? b : 0), 0), tbad = Object.values(ed.tra).some(v => !(v >= 0)), tlech = ed.multi && A0 > 0 ? A0 - tsum : 0;
    if (ed.multi) { const P = Object.entries(ed.tra).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); if (P.length) ed.by = P[0][0]; }
    $('xTraL').innerHTML = !ed.multi ? '' : tbad ? '<em>Có ô số tiền chưa đúng</em>' : !(A0 > 0) ? '' : tlech > 0 ? `<em>Còn thiếu ${vnd(tlech)}đ</em>` : tlech < 0 ? `<em>Vượt ${vnd(-tlech)}đ</em>` : Object.values(ed.tra).filter(v => v > 0).length < 2 ? '<em>Nhập số tiền cho ít nhất hai người</em>' : `Khớp ${vnd(A0)}đ`;
    $('xDenW').hidden = !tra; $('xChiaW').hidden = tra || gop; $('xCat').hidden = tra || gop; $('xGrid').hidden = tra || gop || $('xGrid').hidden;
    $('xMau').hidden = !g.mau || tra || gop; $('xForL').textContent = thu ? 'Ai được hưởng' : 'Chia cho';
    if (tra) $('xDen').innerHTML = chips(g, id => ed.den === id, t => t.id !== ed.by && (!t.roi || t.id === ed.den));
    const mine = tra || gop ? (ed.by === m) !== (ed.den === m) : ed.multi ? ed.tra[m] > 0 : ed.by === m;
    $('xSrcW').hidden = !mine; $('xSrcL').textContent = (tra || gop) && ed.den === m ? 'Nhận vào' : tra || gop ? 'Chuyển từ' : thu ? 'Nhận vào' : ed.tu === 'quy' ? 'Tiền thật ra từ' : 'Trả bằng';
    const A = amtX(), sh = short(A), over = fundTra && A > ed.avail ? A - Math.max(0, ed.avail) : 0; $('xQam').hidden = !sh && !over; $('xTach').hidden = true;
    if (over) { $('xQamT').textContent = ed.avail > 0 ? `Quỹ còn ${vnd(ed.avail)}đ: trả ${vnd(ed.avail)}đ từ quỹ, ${vnd(over)}đ từ tiền túi ${nameOf(g, ed.by)}.` : `Quỹ đã hết: khoản này ghi là tiền túi ${nameOf(g, ed.by)}.`; $('xTachW').hidden = true; }
    if (sh) {
      const giu = nameOf(g, ed.by), c = ed.avail, others = g.tv.filter(t => t.id !== ed.by && !t.roi);
      const wi = window.NhomSo && NhomSo.warnInfo ? NhomSo.warnInfo(S.mem(), { g: ed.g, loai: 'chi', tu: 'quy', by: ed.by, amount: A, date: $('xDate').value || S.today(), cach: 'tien', nhap: {}, chia: { [ed.by]: A } }, { id: ed.id || undefined }) : null;
      $('xQamT').textContent = wi && wi.quyAm ? wi.text.replace(/^.*?(Quỹ)/, '$1') + ' Vẫn lưu được.' : c >= 0 ? `Quỹ chỉ còn ${vnd(c)}đ — ${giu} sẽ ứng ${vnd(sh)}đ. Vẫn lưu được.` : `Quỹ đang âm ${vnd(-c)}đ — ${giu} sẽ ứng thêm ${vnd(sh)}đ (tổng ${vnd(sh - c)}đ). Vẫn lưu được.`;
      $('xTach').hidden = !(c > 0 && others.length); if (ed.tachBy && !others.some(t => t.id === ed.tachBy)) ed.tachBy = '';
      $('xTachBy').innerHTML = chips(g, id => ed.tachBy === id, t => t.id !== ed.by && !t.roi);
      $('xTachT').textContent = ed.tachBy ? `Sẽ ghi hai khoản: quỹ trả ${vnd(c)}đ, ${nameOf(g, ed.tachBy)} trả ${vnd(A - c)}đ (tiền túi). Phần mỗi người giữ nguyên.` : '';
    } else ed.tachBy = '';
    if (Number.isNaN(A)) $('xCalc').textContent = ''; // phép tính sai: ẩn kết quả cũ, tắt Lưu
    if (tra || gop) { $('xLech').textContent = ''; $('xOk').disabled = Number.isNaN(A); $('xWarn').hidden = true; return; }
    $('xFor').innerHTML = chips(g, id => ed.who.has(id), t => !t.roi || ed.who.has(t.id));
    const ids = g.tv.map(t => t.id).filter(id => ed.who.has(id)), c = ed.cach;
    const he = id => { const t = g.tv.find(t => t.id === id); return t && t.he ? t.he : 1; };
    if (rebuild) $('xPre').innerHTML = ids.map(id => `<div class="cell row xp"><span>${E(nameOf(g, id))}</span>${c === 'deu' ? '' : `<input data-nh="${E(id)}" inputmode="${c === 'phan' ? 'decimal' : 'numeric'}" autocomplete="off" value="${ed.nhap[id] === undefined ? '' : E(c === 'phan' ? String(ed.nhap[id]).replace('.', ',') : vnd(ed.nhap[id]))}" placeholder="${c === 'phan' ? String(he(id)).replace('.', ',') : 'chia đều'}" aria-label="${c === 'phan' ? 'Số phần của ' : 'Số tiền của '}${E(nameOf(g, id))}">`}${c === 'phan' ? '<small class="xu">phần</small>' : ''}<b class="n" data-sh="${E(id)}"></b></div>`).join('') || '<p class="foot xnone">Chọn ít nhất một người.</p>';
    const nh = {}, neg = c !== 'deu' && ids.some(id => ed.nhap[id] < 0), sai = c !== 'deu' && ids.some(id => Number.isNaN(ed.nhap[id]));
    for (const id of ids) if (ed.nhap[id] !== undefined && ed.nhap[id] !== '' && ed.nhap[id] >= 0) nh[id] = ed.nhap[id];
    const r = A > 0 && ids.length && window.Chia ? Chia.split(A, ids, c, c === 'deu' ? {} : c === 'phan' && Chia.nhapHe ? Chia.nhapHe(g, ids, nh) : nh, ed.by) : null; // ô phần để trống lấy hệ số của thành viên
    for (const id of ids) { const b = $('xPre').querySelector(`[data-sh="${CSS.escape(id)}"]`); if (b) { const v = r ? r.chia[id] || 0 : 0; b.textContent = r ? vnd(v) : ''; b.setAttribute('aria-label', r ? say(v) : ''); } }
    const lech = !r ? 0 : r.lech;
    $('xLech').innerHTML = neg ? '<em>Không nhận số âm</em>' : sai ? `<em>Có ô ${c === 'phan' ? 'số phần' : 'số tiền'} chưa đúng</em>` : !ids.length ? '' : !(A > 0) ? '' : lech > 0 ? `<em>Còn lệch ${vnd(lech)}đ</em>` : lech < 0 ? `<em>Vượt ${vnd(-lech)}đ so với số tiền</em>` : c === 'phan' && !Object.values(Chia.nhapHe ? Chia.nhapHe(g, ids, nh) : nh).some(v => +v > 0) ? '<em>Nhập số phần cho ít nhất một người</em>' : `Khớp ${vnd(A)}đ${r.chia[m] !== undefined ? `, phần bạn ${vnd(r.chia[m])}đ` : ''}`;
    $('xOk').disabled = Number.isNaN(A) || !ids.length || !!lech || neg || sai || ed.multi && (tbad || !!tlech || Object.values(ed.tra).filter(v => v > 0).length < 2); $('xWarn').hidden = true;
    ed.r = r;
  }
  $('xAmt').oninput = () => { errX(''); $('xCalc').textContent = ''; fitX(); drawX(); };
  $('xAmt').onblur = () => { const v = $('xAmt').value.trim(), n = amtX(); if (n > 0) { $('xCalc').textContent = isCalc(v) ? `${v} = ${vnd(n)}đ` : ''; $('xAmt').value = vnd(n); fitX(); drawX(); } else if (v && isCalc(v)) errX('Phép tính chưa đúng. Ví dụ: 350+420+180'); };
  $('xAnhB').onclick = () => $('xAnhF').click();
  $('xAnhF').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { ed.anh = await AnhNhom.luu(f); anhV(); } catch (e2) { errX(e2 && e2.msg || 'Máy không còn chỗ lưu ảnh. Khoản vẫn lưu được, không kèm ảnh.'); } };
  $('xAnhV').addEventListener('click', e => { if (e.target.closest('[data-boanh]')) { ed.anh = ''; anhV(); } });
  $('xMulti').onclick = () => { ed.multi = !ed.multi; if (ed.multi && !Object.keys(ed.tra).length) { const A = amtX(); if (A > 0) ed.tra = { [ed.by]: A }; } if (!ed.multi) ed.tra = {}; drawX(true); };
  $('xTra').addEventListener('input', e => { const id = e.target.dataset.tr; if (id === undefined) return; const v = e.target.value.trim(); if (!v) delete ed.tra[id]; else if (/^\(?\s*[-−–]/.test(v)) ed.tra[id] = NaN; else { const n = S.money(v); ed.tra[id] = typeof n === 'number' ? n : /^0+$/.test(v) ? 0 : NaN; } drawX(); });
  $('xTra').addEventListener('focusout', e => { const id = e.target.dataset.tr; if (id !== undefined && ed.tra[id] > 0) e.target.value = vnd(ed.tra[id]); });
  // "Dùng cách chia lần trước": lấy grp.mau (cách chia, người được chia, số đã nhập)
  $('xMau').onclick = () => { const g = grpGet(ed.g); if (!g || !g.mau) return; ed.cach = g.mau.cach; ed.who = new Set(g.mau.ai.filter(i => g.tv.some(t => t.id === i && !t.roi))); ed.nhap = { ...g.mau.nhap }; radio('xCach', ed.cach); drawX(true); S.toast('Đã dùng cách chia lần trước'); };
  $('xDesc').oninput = () => { if (!catTouched && $('xDesc').value.trim().length > 2) setXCat(VN.findCat($('xDesc').value, 'chi', S.rules())); };
  $('xCat').onclick = () => xGridOn($('xGrid').hidden);
  $('xGrid').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { catTouched = true; setXCat(b.dataset.c); xGridOn(false); } };
  $('xLoai').onchange = () => { const g = grpGet(ed.g), was = ed.loai; ed.loai = radio('xLoai'); if ((was === 'thu') !== (ed.loai === 'thu') && ed.loai !== 'tra') { catTouched = false; catFor(ed.loai, ''); } if (ed.loai === 'tra') { ed.tu = ''; if (ed.by === '' || !g.tv.some(t => t.id === ed.by)) ed.by = me(g); if (!ed.den || ed.den === ed.by) ed.den = (g.tv.find(t => t.id !== ed.by && !t.roi) || {}).id || ''; } else if (g.quy && (!ed.old || was === 'tra')) { ed.tu = 'quy'; ed.by = g.giu; } drawX(true); }; // đổi loại khi sửa: Chi ↔ Thu ↔ Chuyển
  $('xCach').onchange = () => { ed.cach = radio('xCach'); ed.nhap = {}; drawX(true); };
  $('xBy').onclick = e => {
    const g = grpGet(ed.g), f = e.target.closest('[data-tu]'); if (f) { ed.tu = 'quy'; if (ed.loai === 'tra') { ed.by = g.giu; if (ed.den === ed.by) ed.den = ''; return drawX(true); } ed.by = ed.old && ed.old.tu === 'quy' ? ed.old.by : g.giu; if (ed.by === me(g) && !$('xSrc').value) $('xSrc').value = 'tien-mat'; return drawX(true); }
    const b = e.target.closest('[data-tv]'); if (!b) return; ed.tu = ''; ed.by = b.dataset.tv; if (ed.den === ed.by) ed.den = ''; drawX(true);
  };
  $('xDen').onclick = e => { const b = e.target.closest('[data-tv]'); if (b) { ed.den = b.dataset.tv; drawX(); } };
  $('xFor').onclick = e => { const b = e.target.closest('[data-tv]'); if (!b) return; const id = b.dataset.tv; ed.who.has(id) ? ed.who.delete(id) : ed.who.add(id); drawX(true); };
  $('xTach').onclick = () => { const on = $('xTachW').hidden; $('xTachW').hidden = !on; $('xTach').setAttribute('aria-expanded', String(on)); if (!on) { ed.tachBy = ''; drawX(); } };
  $('xTachBy').onclick = e => { const b = e.target.closest('[data-tv]'); if (b) { ed.tachBy = ed.tachBy === b.dataset.tv ? '' : b.dataset.tv; drawX(); } };
  $('xPre').addEventListener('input', e => {
    const id = e.target.dataset.nh; if (id === undefined) return; const v = e.target.value.trim();
    if (!v) delete ed.nhap[id]; else if (/^\(?\s*[-−–]/.test(v)) ed.nhap[id] = -1; // số âm: không im lặng thành 0
    else if (ed.cach === 'phan') { const n = +v.replace(',', '.'); ed.nhap[id] = Number.isFinite(n) && n >= 0 ? Math.min(n, 1000) : NaN; }
    else { const n = S.money(v); ed.nhap[id] = typeof n === 'number' ? n : /^0+$/.test(v) ? 0 : NaN; }
    drawX();
  });
  $('xPre').addEventListener('focusout', e => { const id = e.target.dataset.nh; if (id !== undefined && ed.cach === 'tien' && Number.isFinite(ed.nhap[id])) e.target.value = vnd(ed.nhap[id]); });
  $('fX').onsubmit = e => {
    e.preventDefault(); if (!$('dX').open) return;
    const A = amtX(); if (!(A > 0)) { errX(Number.isNaN(A) ? 'Chưa hiểu số tiền này. Ví dụ: 1.200.000, 300k hoặc 1,2 triệu.' : 'Điền số tiền giúp nhé.'); return $('xAmt').focus(); }
    if (!S.realDate($('xDate').value)) { errX('Chọn ngày của khoản này.'); return $('xDate').focus(); }
    const g = grpGet(ed.g), tra = ed.loai === 'tra', gop = ed.loai === 'gop', chi = !tra && !gop; drawX();
    if (tra && !ed.den) return errX('Chọn người nhận tiền.');
    if (chi && (!ed.r || ed.r.lech)) return errX(ed.who.size ? 'Phần chia chưa khớp số tiền.' : 'Chọn ít nhất một người để chia.');
    if (chi && ed.cach !== 'deu' && [...ed.who].some(id => ed.nhap[id] < 0)) return errX('Không nhận số âm.');
    if (chi && ed.cach !== 'deu' && [...ed.who].some(id => Number.isNaN(ed.nhap[id]))) return errX('Có ô số tiền chưa đúng.');
    const ids = g.tv.map(t => t.id).filter(id => ed.who.has(id)), nhap = {}; if (chi && ed.cach !== 'deu') for (const id of ids) if (Number.isFinite(ed.nhap[id])) nhap[id] = ed.nhap[id];
    const desc = $('xDesc').value.trim() || (gop ? 'Góp quỹ' : tra ? (ed.tu === 'quy' ? `Quỹ hoàn ${nameOf(g, ed.den)}` : `${nameOf(g, ed.by)} trả ${nameOf(g, ed.den)}`) : xCatV);
    const traM = chi && ed.multi ? Object.fromEntries(Object.entries(ed.tra).filter(([, v]) => v > 0)) : undefined;
    if (traM && (Object.keys(traM).length < 2 || Object.values(traM).reduce((a, b) => a + b, 0) !== A)) return errX(`Số tiền từng người ${ed.loai === 'thu' ? 'cầm' : 'trả'} phải cộng đúng ${vnd(A)}đ.`);
    const d = S.gxBody({ g: ed.g, loai: ed.loai, tu: ed.tu, desc, cat: chi ? xCatV : '', amount: A, date: $('xDate').value, said: $('xSaid').value.trim(), by: ed.by, den: chi ? undefined : ed.den, cach: chi ? ed.cach : 'tien', nhap, chia: chi ? ed.r.chia : undefined, tra: traM, anh: ed.anh });
    if (!d) return errX('Khoản này chưa đúng, bạn xem lại.');
    const m = me(g), mine = chi ? (traM ? traM[m] > 0 : ed.by === m) : (ed.by === m) !== (ed.den === m), opt = { id: ed.id || '', src: mine ? $('xSrc').value : undefined };
    // khoản gắn dòng sao kê: đổi người trả (tach) hoặc khác số tiền (lech) thì hỏi ngay trong hộp thoại trước khi lưu
    const wi = !window.NhomSo ? {} : NhomSo.warnInfo ? NhomSo.warnInfo(S.read(), d, opt) : { codes: [NhomSo.warnOf ? NhomSo.warnOf(S.read(), d, opt) : ''] }, wk = (wi.codes || []).find(c => c === 'tach' || c === 'lech' || c === 'giao') || '', key = wk + JSON.stringify([d.amount, d.by, d.den, d.loai]);
    if (wk === 'giao' && ed.okWarn === key) opt.quaGiao = 1;
    if (wk && ed.okWarn !== key) { ed.pendDrop = undefined; $('xWarnT').textContent = (NhomSo.WARN && NhomSo.WARN[wk]) || 'Khoản này đang gắn dòng sao kê.'; $('xWarn').hidden = false; $('xWarn').dataset.key = key; $('xWarnOk').focus(); return; }
    const sh = short(A), split = sh && ed.tachBy && ed.avail > 0;
    try {
      const over = tra && d.tu === 'quy' && A > ed.avail ? A - Math.max(0, ed.avail) : 0; // trả lại vượt quỹ: phần quỹ còn + phần túi, cùng một lần ghi
      const ch = S.commit(M => { if (split) tachSave(M, d, { id: ed.id, tuQuy: ed.avail, nguoi: ed.tachBy, src: opt.src, src2: undefined }); else if (over) { if (ed.avail > 0) NhomSo.save(M, S.gxBody({ ...d, amount: ed.avail }), opt); const t = { ...d, amount: over }; delete t.tu; NhomSo.save(M, S.gxBody(t), { src: opt.src, id: ed.avail > 0 ? '' : opt.id }); } else NhomSo.save(M, d, opt); if (chi && !d.kiem) { const G0 = M.grp.get(ed.g), mau = { cach: d.cach, nhap: d.nhap, ai: ids }; if (G0 && JSON.stringify(G0.mau) !== JSON.stringify(mau)) S.put(M, 'grp', ed.g, S.gBody({ ...G0, mau })); } /* nhớ cách chia cho lần sau */ }), wasNew = !ed.id; $('dX').close();
      const p = chi && d.chia[m] !== undefined ? `, phần bạn ${vnd(d.chia[m])}đ` : '';
      S.toast(split ? `Đã tách: quỹ trả ${vnd(ed.avail)}đ, ${nameOf(g, ed.tachBy)} trả ${vnd(A - ed.avail)}đ` : `${wasNew ? 'Đã lưu' : 'Đã sửa'} ${d.desc}, ${vnd(A)}đ${p}${sh ? `. ${nameOf(g, d.by)} đang ứng cho quỹ` : ''}`, S.back(ch));
    } catch (e) { fail(e, errX); }
  };
  const dropX = (withTx, qua) => { const x = ed;
    if (!qua && NhomSo.warnInfo && (NhomSo.warnInfo(S.read(), null, { id: x.id, xoa: 1 }).codes || []).includes('giao')) { ed.pendDrop = withTx; $('xDelQ').hidden = true; $('xWarnT').textContent = NhomSo.WARN.giao + ' Vẫn xóa?'; $('xWarn').hidden = false; $('xWarnOk').focus(); return; }
    try { const ch = S.commit(M => NhomSo.drop(M, x.id, { withTx, ...(qua ? { quaGiao: 1 } : {}) })); $('dX').close(); S.toast(`Đã xóa khoản nhóm${withTx && x.tx ? ' và khoản trong sổ' : ''}`, S.back(ch)); } catch (e) { fail(e, errX); } };
  $('xDel').onclick = () => { if (!ed.tx) return dropX(false); $('xDelQ').hidden = false; $('xDelA').focus(); };
  $('xWarnOk').onclick = () => { if (ed.pendDrop !== undefined) { const w = ed.pendDrop; ed.pendDrop = undefined; return dropX(w, true); } ed.okWarn = $('xWarn').dataset.key; $('xWarn').hidden = true; $('fX').requestSubmit(); };
  $('xWarnNo').onclick = () => { $('xWarn').hidden = true; $('xOk').focus(); };
  $('xDelA').onclick = () => dropX(true); $('xDelB').onclick = () => dropX(false);

  // ----- góp quỹ: mỗi người một ô, lưu nhiều khoản trong một lần (hoàn tác một lần) -----
  const errF = errIn('fErr');
  function openF(gid) {
    const g = grpGet(gid); if (!g) return; S.hush(); errF(''); edF = { g: gid, v: {} };
    $('fGiu').textContent = `Tiền góp vào tay ${nameOf(g, g.giu)} (người giữ quỹ). Ai không góp lần này thì để trống.`;
    $('fRows').innerHTML = g.tv.filter(t => !t.roi).map(t => `<div class="cell row xp"><span>${E(t.ten)}${t.toi ? ' (bạn)' : ''}</span><input data-fv="${E(t.id)}" inputmode="numeric" autocomplete="off" placeholder="0" aria-label="Số tiền ${E(t.ten)} góp"></div>`).join('');
    $('fBang').value = ''; $('fDate').value = S.today(); $('fSrc').innerHTML = srcOpts('', 'tien-mat'); drawF(); S.show($('dF'), 'hF'); $('fBang').focus();
  }
  function drawF() {
    const g = grpGet(edF.g), m = me(g), rows = Object.entries(edF.v).filter(([, a]) => a > 0), bad = Object.values(edF.v).some(a => !(a >= 0));
    const recv = g.giu === m && rows.some(([id]) => id !== m), give = g.giu !== m && rows.some(([id]) => id === m);
    $('lfSrc').hidden = !recv && !give; $('fSrcL').textContent = recv ? 'Nhận vào' : 'Chuyển từ';
    $('fSum').innerHTML = bad ? '<em>Có ô số tiền chưa đúng</em>' : rows.length ? `${rows.length} người góp, tổng ${vnd(rows.reduce((a, [, v]) => a + v, 0))}đ` : '';
    $('fOk').disabled = !rows.length || bad;
  }
  const readF = (id, v) => { v = v.trim(); if (!v) delete edF.v[id]; else if (/^\(?\s*[-−–]/.test(v)) edF.v[id] = -1; else { const n = S.money(v); edF.v[id] = typeof n === 'number' ? n : NaN; } };
  $('fRows').addEventListener('input', e => { const id = e.target.dataset.fv; if (id !== undefined) { readF(id, e.target.value); errF(''); drawF(); } });
  $('fRows').addEventListener('focusout', e => { const id = e.target.dataset.fv; if (id !== undefined && edF.v[id] > 0) e.target.value = vnd(edF.v[id]); });
  $('fBangB').onclick = () => { const n = S.money($('fBang').value.trim()); if (typeof n !== 'number') return errF(typeof n === 'string' ? n : 'Điền số tiền mỗi người.'); $$('[data-fv]', $('fRows')).forEach(i => { i.value = vnd(n); edF.v[i.dataset.fv] = n; }); errF(''); drawF(); };
  $('fBang').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('fBangB').click(); } };
  $('fF').onsubmit = e => {
    e.preventDefault(); if (!$('dF').open) return; drawF(); if ($('fOk').disabled) return;
    if (!S.realDate($('fDate').value)) return errF('Chọn ngày góp.');
    const g = grpGet(edF.g), rows = g.tv.filter(t => edF.v[t.id] > 0).map(t => ({ by: t.id, amount: edF.v[t.id] })), sum = rows.reduce((a, r) => a + r.amount, 0);
    try { const ch = S.commit(M => gopAll(M, g.id, rows, { date: $('fDate').value, src: $('lfSrc').hidden ? undefined : $('fSrc').value })); $('dF').close(); S.toast(`Đã ghi ${rows.length} người góp quỹ, ${vnd(sum)}đ`, S.back(ch)); } catch (e2) { fail(e2, errF); }
  };

  // ----- đổi người giữ quỹ, hoàn quỹ -----
  const errH = errIn('hErr');
  function openH(gid, mode) {
    const g = grpGet(gid); if (!g) return; S.hush(); errH(''); const q = fund(g), giu = nameOf(g, g.giu);
    edH = { g: gid, mode, who: '', Q: q.con };
    $('hH').textContent = mode === 'giao' ? 'Đổi người giữ quỹ' : mode === 'kiem' ? 'Kiểm quỹ' : 'Hoàn quỹ'; $('hWhoL').hidden = $('hWho').hidden = mode === 'kiem';
    $('hWhoL').textContent = mode === 'giao' ? 'Người giữ mới' : 'Trả lại cho';
    $('hInfo').textContent = mode === 'giao' ? (q.con > 0 ? `${giu} sẽ giao ${vnd(q.con)}đ tiền quỹ cho người giữ mới.` : q.con === 0 ? 'Quỹ đang hết tiền, chỉ đổi người giữ.' : '') : `Quỹ còn ${vnd(q.con)}đ, ${giu} giữ. Trả lại một phần tiền góp cho một người.`;
    if (mode === 'kiem') $('hInfo').textContent = `Sổ ghi quỹ còn ${vnd(q.con)}đ, ${giu} giữ. Đếm tiền thật rồi nhập số đếm được: phần chênh chia đều cả nhóm.`;
    $('hAmtW').hidden = mode === 'giao'; $('hAmt').value = ''; $('hDate').value = S.today(); $('hSrc').innerHTML = srcOpts('', 'tien-mat');
    if (mode === 'giao' && q.con < 0) errH(`Quỹ đang âm ${vnd(-q.con)}đ (${giu} đang ứng). Hãy góp thêm cho quỹ về ≥ 0 rồi đổi người giữ.`);
    drawH(); S.show($('dH'), 'hH'); if (mode === 'hoan') $('hAmt').focus();
  }
  function drawH() {
    const g = grpGet(edH.g), m = me(g);
    $('hWho').innerHTML = chips(g, id => edH.who === id, t => t.id !== g.giu && !t.roi);
    const mine = edH.mode !== 'kiem' && (g.giu === m) !== (edH.who === m) && (edH.mode === 'hoan' || edH.Q > 0);
    $('lhSrc').hidden = !mine; $('hSrcL').textContent = g.giu === m ? 'Chuyển từ' : 'Nhận vào';
    $('hOk').disabled = edH.mode !== 'kiem' && !edH.who || edH.mode === 'giao' && edH.Q < 0;
  }
  $('hWho').onclick = e => { const b = e.target.closest('[data-tv]'); if (b) { edH.who = b.dataset.tv; drawH(); } };
  $('hAmt').onblur = () => { const n = S.money($('hAmt').value.trim()); if (typeof n === 'number') $('hAmt').value = vnd(n); };
  $('fH').onsubmit = e => {
    e.preventDefault(); if (!$('dH').open || $('hOk').disabled) return; errH('');
    if (!S.realDate($('hDate').value)) return errH('Chọn ngày.');
    const g = grpGet(edH.g), to = edH.who, src = $('lhSrc').hidden ? undefined : $('hSrc').value;
    try {
      if (edH.mode === 'giao') {
        const ch = S.commit(M => giaoTo(M, g.id, to, { date: $('hDate').value, src })); $('dH').close();
        S.toast(`${nameOf(g, to)} giữ quỹ từ nay${edH.Q > 0 ? `, nhận ${vnd(edH.Q)}đ` : ''}`, S.back(ch));
      } else if (edH.mode === 'kiem') { // kiểm quỹ: đếm thiếu → chi từ quỹ, đếm dư → thu vào quỹ, chia đều thành viên chưa rời (C.6 #28)
        const v = $('hAmt').value.trim(), D = /^0+$/.test(v) ? 0 : S.money(v); if (typeof D !== 'number') return errH(typeof D === 'string' ? D : 'Nhập số tiền đếm được.');
        const k = Chia.kiemQuy({ ...g }, itemsOf(g.id), D, { date: $('hDate').value }); if (!k) { $('dH').close(); return S.toast('Khớp với sổ, không ghi gì.'); }
        const d = S.gxBody({ ...k, g: g.id }); if (!d) return errH('Chưa ghi được chênh lệch.');
        const ch = S.commit(M => NhomSo.save(M, d, {})); $('dH').close(); S.toast(`Đã ghi chênh lệch kiểm quỹ ${k.loai === 'chi' ? 'thiếu' : 'dư'} ${vnd(k.amount)}đ, chia đều cả nhóm`, S.back(ch));
      } else {
        const A = S.money($('hAmt').value.trim()); if (typeof A !== 'number') return errH(typeof A === 'string' ? A : 'Điền số tiền.');
        if (A > edH.Q) return errH(`Quỹ chỉ còn ${vnd(Math.max(0, edH.Q))}đ.`);
        const d = S.gxBody({ g: g.id, loai: 'tra', tu: 'quy', by: g.giu, den: to, amount: A, date: $('hDate').value, desc: `Quỹ hoàn ${nameOf(g, to)}`, cat: '' });
        const ch = S.commit(M => NhomSo.save(M, d, { src })); $('dH').close(); S.toast(`Đã hoàn ${vnd(A)}đ từ quỹ cho ${nameOf(g, to)}`, S.back(ch));
      }
    } catch (e2) { fail(e2, errH); }
  };

  // ----- chia sẻ: tóm tắt chữ (cả nhóm, từng người) và link chỉ đọc nhom.html (không có nguồn tiền, thẻ, câu nói) -----
  const LINK_MAX = 4000; // ký tự; quá ngưỡng thì chỉ gửi tóm tắt chữ (Zalo/Messenger có thể cắt link dài)
  async function give(text, what) {
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ text }); return S.toast('Đã mở bảng chia sẻ ' + what); }
      await navigator.clipboard.writeText(text); S.toast('Đã chép ' + what + ', dán vào Zalo hoặc Messenger');
    } catch (e) { if (!(e && e.name === 'AbortError')) S.toast('Chưa chia sẻ được, bạn thử lại nhé.'); }
  }
  function openZ(gid) {
    const g = grpGet(gid); if (!g) return; S.hush(); const m = me(g);
    $('zBody').innerHTML = `<div class="group"><button type="button" class="cell" data-z="nhom"><i class="tile">${S.ic('list')}</i><span>Gửi tóm tắt cả nhóm<small>Ai đã trả, phần mỗi người, ai trả ai${hub ? ', trả qua người giữ quỹ' : ''}</small></span>${S.ic('right')}</button><button type="button" class="cell" data-z="link"><i class="tile">${S.ic('users')}</i><span>Gửi link chỉ đọc<small>Bạn bè mở bằng trình duyệt, xem từng khoản, không sửa được</small></span>${S.ic('right')}</button></div>`
      + `<h3 class="q1">Gửi riêng từng người</h3><div class="group">${g.tv.filter(t => t.id !== m).map(t => `<button type="button" class="cell" data-zp="${E(t.id)}"><span>${E(t.ten)}${t.roi ? ' <small>(đã rời)</small>' : ''}</span>${S.ic('right')}</button>`).join('')}</div>`
      + `<label class="fld"><span>Mật khẩu cho link (không bắt buộc)</span><input id="zPass" type="password" autocomplete="new-password" maxlength="64" aria-describedby="zPassN"></label><p class="hint" id="zPassN">Có mật khẩu thì người mở link phải nhập đúng mới xem được. Gửi mật khẩu riêng, đừng gửi chung tin nhắn với link.</p>`
      + '<p class="foot">Tóm tắt và link chỉ có tên nhóm, tên thành viên và các khoản nhóm. Không có tên thẻ, nguồn tiền hay khoản riêng của bạn.</p>';
    S.show($('dZ'), 'hZ');
  }
  $('zBody').addEventListener('click', e => { const z = e.target.closest('[data-z]'), p = e.target.closest('[data-zp]'); if (p) share('nguoi', p.dataset.zp); else if (z) share(z.dataset.z); });
  async function share(kind, id) {
    const g = grpGet(cur); if (!g || !window.TomTat) return; const L = itemsOf(g.id), o = { gid: g.id, ...(hub ? { hub: g.giu } : {}) };
    if (kind === 'nguoi') return give(TomTat.nguoi(g, L, id, o), 'tóm tắt cho ' + nameOf(g, id));
    if (kind === 'nhom') return give(TomTat.nhom(g, L, o), 'tóm tắt nhóm');
    try {
      const pw = ($('zPass') && $('zPass').value) || '', s = await Chia.pack(g, L, { v: 2, ...(pw ? { pass: pw } : {}) }), url = new URL('nhom.html', location.href).href + '#' + s;
      if (url.length > LINK_MAX) return S.toast('Nhóm quá nhiều khoản để gửi bằng link, hãy dùng tóm tắt chữ.');
      give(url, pw ? 'link chỉ đọc (có mật khẩu)' : 'link chỉ đọc');
    } catch (e2) { S.toast('Chưa tạo được link, bạn gửi tóm tắt chữ nhé.'); }
  }
  $('grpSh').onclick = () => openZ(cur);

  // ----- tài khoản nhận tiền (Cài đặt): chỉ lưu trên máy, khóa riêng, không vào bản sao, không vào link (chỉ in vào mã QR khi người dùng chọn) -----
  const TK = 'sothuchi.tknh', errA = errIn('aErr');
  const tk = () => { try { const o = JSON.parse(localStorage.getItem(TK) || 'null'); return o && /^\d{6,19}$/.test(o.so) ? o : null; } catch (e) { return null; } };
  const tkText = () => { const o = tk(); $('tkN').textContent = o ? `${o.nh} · ${o.so.replace(/\d(?=\d{4})/g, '•')} · ${o.ten}` : 'Chưa có. Dùng để bạn bè chuyển khoản cho bạn'; };
  function openA() { S.hush(); errA(''); const o = tk() || { nh: '', so: '', ten: '' }; $('aNh').value = o.nh; $('aSo').value = o.so; $('aTen').value = o.ten; $('aDel').hidden = !tk();
    $('aNhL').innerHTML = [...new Set([...(window.CARDS || []).filter(b => !b.old).map(b => b.bank), ...(window.WALLETS || [])])].map(n => `<option value="${E(n)}">`).join(''); S.show($('dA'), 'hA'); }
  $('tkB').onclick = openA;
  $('fA').onsubmit = e => {
    e.preventDefault(); const nh = $('aNh').value.trim(), so = $('aSo').value.replace(/[\s.-]/g, ''), ten = VN.strip($('aTen').value.trim()).toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ');
    if (!nh) { errA('Chọn ngân hàng.'); return $('aNh').focus(); } if (!/^\d{6,19}$/.test(so)) { errA('Số tài khoản gồm 6 đến 19 chữ số.'); return $('aSo').focus(); } if (!ten) { errA('Điền tên chủ tài khoản, không dấu.'); return $('aTen').focus(); }
    const was = localStorage.getItem(TK); try { localStorage.setItem(TK, JSON.stringify({ nh, so, ten })); } catch (e2) { return errA(S.why(e2)); }
    $('dA').close(); tkText(); S.toast('Đã lưu tài khoản nhận tiền trên máy này', () => { was === null ? localStorage.removeItem(TK) : localStorage.setItem(TK, was); tkText(); });
  };
  $('aDel').onclick = () => { const was = localStorage.getItem(TK); localStorage.removeItem(TK); $('dA').close(); tkText(); S.toast('Đã xóa tài khoản nhận tiền', () => { if (was !== null) localStorage.setItem(TK, was); tkText(); }); };
  tkText();

  // ----- nhận nhóm từ link vào sổ: index.html#nhan=<v2…> (trang nhom.html có nút "Nhận nhóm vào Sổ thu chi"). Gộp bằng merge(): bản sửa sau thắng, đã xóa không sống lại -----
  const errR = errIn('rErr'); let rv = null; // { s: chuỗi link, d: dữ liệu đã mở, who }
  function openR(str) { rv = { s: str, d: null, who: '' }; errR(''); $('rInfo').textContent = 'Đang mở link…'; $('rPassW').hidden = true; $('rWhoW').hidden = true; $('rOk').textContent = 'Mở link'; S.show($('dR'), 'hR'); tryR(); }
  async function tryR() {
    try { rv.d = await Chia.unpack(rv.s, $('rPassW').hidden ? undefined : $('rPass').value); }
    catch (e) { if (e && e.code === 'pass') { $('rPassW').hidden = false; $('rInfo').textContent = 'Link này có mật khẩu.'; if (!e.need) errR('Sai mật khẩu, bạn thử lại.'); return $('rPass').focus(); } $('rInfo').textContent = ''; return errR('Link không đầy đủ hoặc đã hỏng. Nhờ người gửi gửi lại link.'); }
    if (rv.d.v !== 2) { $('rInfo').textContent = ''; return errR('Link kiểu cũ chỉ để xem. Nhờ người gửi tạo link mới để nhận vào sổ.'); }
    const g = rv.d.grp, had = S.mem().grp.get(g.id); errR(''); $('rPassW').hidden = true;
    $('rInfo').textContent = `${g.ic ? g.ic + ' ' : ''}${g.ten}: ${g.tv.length} người, ${rv.d.gx.length} khoản.${had ? ' Sổ đã có nhóm này, chỉ thêm và cập nhật khoản mới hơn.' : ''}`;
    rv.who = had ? ((had.tv || []).find(t => t.toi) || {}).id || '' : ''; drawR(); $('rWhoW').hidden = false; $('rOk').textContent = 'Nhận vào sổ';
  }
  const drawR = () => { const g = rv.d.grp; $('rWho').innerHTML = g.tv.map(t => `<button type="button" class="chip${rv.who === t.id ? ' on' : ''}" aria-pressed="${rv.who === t.id}" data-rw="${E(t.id)}">${E(t.ten)}</button>`).join(''); $('rOk').disabled = !rv.who; };
  $('rWho').onclick = e => { const b = e.target.closest('[data-rw]'); if (b) { rv.who = b.dataset.rw; drawR(); } };
  $('fR').onsubmit = e => {
    e.preventDefault(); if (!rv) return; if (!rv.d) return tryR(); if (!rv.who) return errR('Chọn bạn là ai trong nhóm.');
    const g = rv.d.grp, grp = { ...g, tv: g.tv.map(t => { const o = { ...t }; delete o.toi; if (t.id === rv.who) { o.toi = 1; delete o.roi; } return o; }), upd: g.upd || rv.d.at || 1 };
    const gx = rv.d.gx.filter(x => x.id).map(x => [x.id, { ...x, cach: x.cach || 'tien', nhap: x.nhap || {}, said: '', upd: x.upd || rv.d.at || 1 }]);
    // chỉ gộp phần thật sự khác: cùng nội dung thì bỏ qua (không làm mới upd, không tạo bước hoàn tác) → nhận lần hai báo "Không có gì mới"
    const M0 = S.mem(), sameG = (a, b) => { if (!a) return false; const k = o => { const x = S.gBody(o); if (!x) return ''; delete x.at; delete x.mau; x.tv = x.tv.map(t => { const c = { ...t }; delete c.toi; return c; }); return JSON.stringify(x); }; return k(a) === k(b); };
    const sameX = (a, b) => { if (!a) return false; const k = o => { const x = S.gxBody(o); if (!x) return ''; for (const f of ['at', 'tx', 'tx2', 'boTx', 'said', 'nhap']) delete x[f]; return JSON.stringify(x); }; return k(a) === k(b); };
    const gNew = sameG(M0.grp.get(g.id), grp) ? [] : [[g.id, M0.grp.get(g.id) ? { ...grp, tv: grp.tv.map(t => ({ ...t, ...(t.id === rv.who ? { toi: 1 } : {}) })) } : grp]], xNew = gx.filter(([id, x]) => !sameX(M0.gx.get(id), x));
    if (!gNew.length && !xNew.length) { $('dR').close(); history.replaceState(null, '', location.pathname + location.search); cur = g.id; tab = 'khoan'; S.go('grp', true); return S.toast('Không có gì mới để nhận'); }
    try {
      let n; const ch = S.commit(M => { n = S.merge(M, { grp: gNew, gx: xNew }); }); $('dR').close(); history.replaceState(null, '', location.pathname + location.search);
      cur = g.id; tab = 'khoan'; S.go('grp', true);
      S.toast(ch.length ? `Đã nhận nhóm ${g.ten}: thêm ${n.add}, cập nhật ${n.up} mục` : 'Không có gì mới để nhận', ch.length ? S.back(ch) : null);
    } catch (e2) { errR(S.why(e2)); }
  };
  const nhan = () => { const m = /^#nhan=(.+)$/.exec(location.hash); if (m && window.Chia && Chia.unpack) openR(decodeURIComponent(m[1])); };
  addEventListener('hashchange', nhan);

  // ----- bấm trên màn hình -----
  $('gAdd').onclick = () => openN(null);
  $('grpBack').onclick = () => S.go('nhom');
  $('grpEd').onclick = () => { const g = grpGet(cur); if (g) openN(g); };
  $('nhom').addEventListener('click', e => {
    const g = e.target.closest('[data-g]'); if (g) { cur = g.dataset.g; tab = 'khoan'; kf = ''; openP = ''; mot = ''; return S.go('grp', true); }
    if (e.target.closest('[data-gnew]')) return openN(null);
    if (e.target.closest('[data-gold]')) { showOld = !showOld; drawList(); }
  });
  $('grp').addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if (b = q('[data-gtab]')) { tab = b.dataset.gtab; drawGrp(); const t = $('gt-' + tab); return t && t.focus({ preventScroll: true }); }
    if (q('[data-xnew]')) return openX(cur, null);
    if (q('[data-qgop]')) return openF(cur);
    if (q('[data-qgiao]')) return openH(cur, 'giao');
    if (q('[data-qhoan]')) return openH(cur, 'hoan');
    if (q('[data-qkiem]')) return openH(cur, 'kiem');
    if (q('[data-qthu]')) { const g = grpGet(cur); return openX(cur, { loai: 'thu', tu: 'quy', by: g.giu, desc: '' }); }
    if (b = q('[data-kf]')) { kf = b.dataset.kf; return drawGrp(); }
    if (b = q('[data-pv]')) { openP = openP === b.dataset.pv ? '' : b.dataset.pv; drawGrp(); const t = $('grp').querySelector(`[data-pv="${CSS.escape(b.dataset.pv)}"]`); return t && t.focus({ preventScroll: true }); }
    if (q('[data-endq]')) { const g = grpGet(cur), Q = fund(g).con; if (Q <= 0) return; try { const ch = S.commit(M => NhomSo.save(M, S.gxBody({ g: g.id, loai: 'tra', tu: 'quy', by: g.giu, den: g.giu, amount: Q, date: S.today(), desc: 'Kết thúc quỹ', cat: '' }), {})); S.toast(`Đã kết thúc quỹ: ${vnd(Q)}đ còn lại là của ${nameOf(g, g.giu)}`, S.back(ch)); } catch (e2) { S.toast(e2 && e2.msg || S.why(e2)); } return; }
    if (b = q('[data-zq]')) return share(b.dataset.zq);
    if (b = q('[data-qr]')) { qrOpen = qrOpen === b.dataset.qr ? '' : b.dataset.qr; return drawGrp(); }
    if (b = q('[data-mot]')) { mot = b.dataset.mot; tab = 'tra'; return drawGrp(); }
    if (q('[data-motx]')) { mot = ''; return drawGrp(); }
    if (q('[data-gluu]')) return setLuu(cur, true);
    if (q('[data-gunluu]')) return setLuu(cur, false);
    if (q('[data-keep]')) { tab = 'khoan'; drawGrp(); return S.toast('Quỹ vẫn giữ nguyên cho lần sau, không ghi gì.'); }
    if (b = q('[data-x]')) { const it = itemsOf(cur).find(i => i.id === b.dataset.x); return it && openX(cur, it); }
    if (b = q('[data-paid]')) { const [by, den, a] = b.dataset.paid.split('|'); return openX(cur, { loai: 'tra', by, den, amount: +a, desc: '' }); }
  });
  // nút trong thẻ Quỹ ở đầu màn nhóm
  $('grpHero').addEventListener('click', e => {
    const q = s => e.target.closest(s), g = grpGet(cur); if (!g) return;
    if (q('[data-xnew]')) return openX(cur, null);
    if (q('[data-qgop]')) return openF(cur);
    if (q('[data-qgiao]')) return openH(cur, 'giao');
    if (q('[data-qhoan]')) return openH(cur, 'hoan');
    if (q('[data-qkiem]')) return openH(cur, 'kiem');
    if (q('[data-qthu]')) return openX(cur, { loai: 'thu', tu: 'quy', by: g.giu, desc: '' });
  });
  $('grp').addEventListener('change', e => { const k = e.target.matches('[data-hub]') ? 'hub' : ''; if (!k) return; hub = e.target.checked; drawGrp(); const t = $('grp').querySelector(`[data-${k}]`); t && t.focus(); });
  // phím mũi tên trên dải Khoản · Số dư · Trả nhau
  $('grp').addEventListener('keydown', e => { if (!e.target.closest('[data-gtab]') || !/^Arrow(Left|Right)$/.test(e.key)) return; const T = ['khoan', 'du', 'tra', 'them'], i = (T.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 3)) % 4; tab = T[i]; drawGrp(); $('gt-' + tab).focus(); });

  setTimeout(nhan, 0);
  window.NHOM = { tk, draw, openGx(id) { const x = S.mem().gx.get(id); if (!x) return S.toast('Không còn khoản nhóm này.'); cur = x.g; tab = 'khoan'; S.go('grp', true); openX(x.g, { ...x, id }); }, open(id) { cur = id; S.go('grp', true); }, say, cur: () => cur };
  if (['nhom', 'grp'].includes(S.view())) draw();
})();
