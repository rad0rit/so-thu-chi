// Tab Nhóm: chia tiền kiểu Tricount. Chỉ vẽ màn hình và hộp thoại; mọi lần ghi đi qua SO.commit() của app.js,
// khoản nhóm và khoản sổ cá nhân liên kết ghi cùng một lần bằng NhomSo.save/drop (nhom-so.js), số dư và ai trả ai do Chia (chia.js) tính.
(function () {
  const S = window.SO; if (!S) return;
  const $ = i => document.getElementById(i), $$ = (q, r = document) => [...r.querySelectorAll(q)], E = S.E, vnd = S.vnd;
  let cur = '', tab = 'khoan', ed = null, edG = null; // cur: nhóm đang xem · ed: khoản đang mở trong hộp thoại · edG: nhóm đang sửa

  // ----- đọc dữ liệu -----
  const groups = () => [...S.mem().grp].map(([id, g]) => ({ ...g, id }));
  const grpGet = id => { const g = S.mem().grp.get(id); return g && { ...g, id }; };
  const itemsOf = id => [...S.mem().gx].filter(([, x]) => x.g === id).map(([k, x]) => ({ ...x, id: k }));
  const me = g => (g.tv.find(t => t.toi) || {}).id || '';
  const nameOf = (g, id) => (g.tv.find(t => t.id === id) || {}).ten || 'Người đã xóa';
  const bal = (g, L) => window.Chia ? Chia.balances(g, L || itemsOf(g.id)) : {};
  const used = (g, L) => { const u = new Set(); for (const x of L || itemsOf(g.id)) { u.add(x.by); if (x.den) u.add(x.den); Object.keys(x.chia || {}).forEach(k => u.add(k)); } return u; };
  const newId = () => Math.random().toString(36).slice(2, 8);
  // Đọc số tiền cho VoiceOver: "1 triệu 200 nghìn đồng" thay vì "1.200.000"
  function say(n) {
    n = Math.round(Math.abs(n)); if (!n) return '0 đồng'; const p = [];
    for (const [v, w] of [[1e9, 'tỷ'], [1e6, 'triệu'], [1e3, 'nghìn']]) if (n >= v) { p.push(Math.floor(n / v) + ' ' + w); n %= v; }
    if (n) p.push(String(n)); return p.join(' ') + ' đồng';
  }
  const money = (n, cls = '') => `<b class="n ${cls}" aria-label="${say(n)}">${vnd(n)}</b>`;
  const cell = (attr, icon, text, sub) => `<button type="button" class="cell" ${attr}><i class="tile">${S.ic(icon)}</i><span>${text}${sub ? `<small>${sub}</small>` : ''}</span>${S.ic('right')}</button>`;
  const face = g => g.ic ? `<i class="tile gface" aria-hidden="true">${E(g.ic)}</i>` : `<i class="tile" aria-hidden="true">${S.ic('users')}</i>`;
  // Số dư của Tôi thành chữ, màu luôn đi kèm chữ
  const stand = (v, you = 'Bạn') => v > 0 ? `<span class="gin">${you} được nhận ${vnd(v)}đ</span>` : v < 0 ? `<span class="gout">${you} nợ ${vnd(-v)}đ</span>` : `<span>${you} không nợ ai</span>`;

  // ----- danh sách nhóm -----
  let showOld = false;
  function drawList() {
    const G = groups(), open = G.filter(g => !g.luu).sort((a, b) => (b.upd || 0) - (a.upd || 0)), old = G.filter(g => g.luu);
    let get = 0, owe = 0; const du = new Map(open.map(g => { const v = bal(g)[me(g)] || 0; v > 0 ? get += v : owe -= v; return [g.id, v]; }));
    $('gHero').innerHTML = G.length ? `<div class="duo"><div><span>Được nhận lại</span>${money(get)}</div><div><span>Còn nợ</span>${money(owe)}</div></div>` : '';
    const row = g => { const L = itemsOf(g.id), v = du.has(g.id) ? du.get(g.id) : bal(g, L)[me(g)] || 0; return `<button type="button" class="cell gr" data-g="${E(g.id)}">${face(g)}<span>${E(g.ten)}<small>${g.tv.length} người · ${L.length} khoản</small><small>${L.length ? stand(v) : 'Chưa có khoản nào'}</small></span>${S.ic('right')}</button>`; };
    $('nhom').innerHTML = !G.length
      ? `<div class="group blank"><p><b>Chia tiền với bạn bè</b>Ghi ai trả, chia cho ai. Sổ tính ai nợ ai, và chỉ cộng phần của bạn vào “Đã chi”.</p><button type="button" class="btn soft" data-gnew>Tạo nhóm</button></div>`
      : `${open.length ? `<div class="group">${open.map(row).join('')}</div>` : '<p class="empty">Mọi nhóm đã lưu trữ.</p>'}<button type="button" class="btn soft wide gnew" data-gnew>${S.ic('plus')}Tạo nhóm</button>`
        + (old.length ? `<div class="h2"><h2>Đã lưu trữ</h2><button type="button" class="more2" data-gold aria-expanded="${showOld}">${showOld ? 'Thu gọn' : `Xem ${old.length} nhóm`}</button></div>${showOld ? `<div class="group">${old.map(row).join('')}</div>` : ''}` : '');
  }

  // ----- chi tiết nhóm -----
  function drawGrp() {
    const g = grpGet(cur); if (!g) { cur = ''; return S.go('nhom'); }
    const L = itemsOf(g.id), du = bal(g, L), m = me(g), tong = window.Chia ? Chia.tong(g, L) : 0, mine = window.Chia ? Chia.cuaToi(g, L) : 0;
    $('grpHero').innerHTML = `<h1 class="gh1">${g.ic ? `<span aria-hidden="true">${E(g.ic)}</span> ` : ''}${E(g.ten)}</h1><p class="cmp">${g.tv.length} người · giữ quỹ: ${E(nameOf(g, g.giu))}</p><div class="duo trio"><div><span>Tổng nhóm</span>${money(tong)}</div><div><span>Phần của bạn</span>${money(mine)}</div><div><span>${(du[m] || 0) < 0 ? 'Bạn còn nợ' : 'Bạn được nhận'}</span>${money(Math.abs(du[m] || 0))}</div></div>`;
    const T = [['khoan', 'Khoản'], ['du', 'Số dư'], ['tra', 'Trả nhau']];
    let h = `<button type="button" class="btn wide gadd" data-xnew>${S.ic('plus')}Thêm khoản</button><div class="seg gseg" role="tablist" aria-label="Xem">${T.map(([k, l]) => `<button type="button" role="tab" id="gt-${k}" aria-selected="${tab === k}" aria-controls="gPane" class="${tab === k ? 'on' : ''}" data-gtab="${k}">${l}</button>`).join('')}</div><div id="gPane" role="tabpanel" aria-labelledby="gt-${tab}">`;
    if (tab === 'khoan') h += L.length ? days(g, L) : `<p class="empty">Chưa có khoản nào. Chạm “Thêm khoản” để ghi khoản đầu tiên.</p>`;
    if (tab === 'du') {
      const top = Math.max(1, ...Object.values(du).map(Math.abs));
      h += `<div class="group">${g.tv.map(t => { const v = du[t.id] || 0; return `<div class="cell gdu"><span>${E(t.ten)}${t.roi ? ' <small>(đã rời)</small>' : ''}<small>${v > 0 ? `<span class="gin">được nhận ${vnd(v)}đ</span>` : v < 0 ? `<span class="gout">còn nợ ${vnd(-v)}đ</span>` : 'không nợ ai'}</small><i class="gbar ${v < 0 ? 'neg' : ''}" aria-hidden="true"><i style="width:${Math.abs(v) / top * 100}%"></i></i></span></div>`; }).join('')}</div><p class="foot">Số dương là trả nhiều hơn phần của mình, số âm là còn nợ. Tổng các số dư luôn bằng 0.</p>`;
    }
    if (tab === 'tra') {
      const P = window.Chia ? Chia.settle(du, g.tv.map(t => t.id)) : [];
      h += P.length ? `<div class="group">${P.map(p => `<div class="cell gpay"><span><b>${E(nameOf(g, p.from))} <span aria-hidden="true">→</span><span class="vh"> trả cho </span> ${E(nameOf(g, p.to))}</b><small>${p.from === m ? 'Bạn chuyển' : p.to === m ? 'Bạn nhận' : 'Giữa hai bạn ấy'}</small></span>${money(p.amount)}<button type="button" class="pill" data-paid="${E(p.from)}|${E(p.to)}|${p.amount}" aria-label="Đánh dấu ${E(nameOf(g, p.from))} đã trả ${E(nameOf(g, p.to))} ${say(p.amount)}">Đã trả</button></div>`).join('')}</div><p class="foot">Cách trả ít lần chuyển nhất. Có thể bạn trả cho người không trực tiếp trả hộ bạn, tổng vẫn đúng.</p>`
        : `<p class="empty">${L.length ? 'Không ai nợ ai. Nhóm đã xong.' : 'Chưa có khoản nào.'}</p>`;
    }
    $('grp').innerHTML = h + '</div>';
  }
  function days(g, L) {
    const m = me(g), D = new Map(); for (const x of [...L].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0))) D.has(x.date) ? D.get(x.date).push(x) : D.set(x.date, [x]);
    return [...D].map(([d, a]) => `<section class="day"><h3><span>${E(S.dayName(d))}</span></h3><div class="group">${a.map(x => {
      const sub = x.loai === 'tra' ? `${E(nameOf(g, x.by))} trả ${E(nameOf(g, x.den))}` : `${E(nameOf(g, x.by))} trả · chia ${Object.keys(x.chia).filter(k => x.chia[k] > 0).length}${(x.chia[m] || 0) > 0 ? ` · phần bạn ${vnd(x.chia[m])}` : ''}`;
      return `<div class="item gxr"><button type="button" class="tx" data-x="${E(x.id)}">${S.catIc(x.cat)}<span class="t"><b>${E(x.desc)}</b><small>${sub}</small></span><b class="n amt ${x.loai === 'tra' ? 'chuyen' : ''}" aria-label="${say(x.amount)}">${vnd(x.amount)}</b></button></div>`;
    }).join('')}</div></section>`).join('');
  }
  function draw() { if (S.view() === 'grp') drawGrp(); else drawList(); }

  // ----- tạo, sửa nhóm -----
  const errG = t => { $('gErr').textContent = t || ''; $('gErr').hidden = !t; };
  function openN(g) {
    S.hush(); errG(''); const base = g ? { ...g, tv: g.tv.map(t => ({ ...t })) } : { ten: '', ic: '', tv: [{ id: newId(), ten: 'Tôi', toi: 1 }], giu: '' };
    edG = { ...base, used: g ? used(g) : new Set(), du: g ? bal(g) : {} };
    $('hN').textContent = g ? 'Sửa nhóm' : 'Tạo nhóm'; $('gTen').value = base.ten; $('gIc').value = base.ic || ''; $('gNew').value = '';
    drawN(); S.show($('dN'), 'hN'); if (!g) $('gTen').focus();
  }
  function drawN() {
    const g = edG;
    $('gTv').innerHTML = g.tv.map((t, i) => { const lock = t.toi || g.used.has(t.id) || (g.du[t.id] || 0) !== 0; return `<div class="cell row gtv"><input data-tvi="${i}" value="${E(t.ten)}" maxlength="40" autocomplete="off" aria-label="Tên thành viên ${i + 1}"${t.toi ? ' readonly' : ''}>${t.toi ? '<small>Bạn</small>' : ''}<button type="button" class="x" data-tvx="${i}" aria-label="${lock ? `Không xóa được ${E(t.ten)}: ${t.toi ? 'đây là bạn' : 'đã có khoản trong nhóm'}` : 'Xóa ' + E(t.ten)}"${lock ? ' disabled' : ''}>${S.ic('close')}</button></div>`; }).join('');
    $('gGiu').innerHTML = S.opts(g.tv.map(t => [t.id, t.ten]), g.giu || me(g));
  }
  function addPeople() {
    const names = $('gNew').value.split(/[,;\n]| và /).map(s => s.trim()).filter(Boolean); if (!names.length) return false;
    const have = new Set(edG.tv.map(t => VN.strip(t.ten)));
    for (const n of names) { if (edG.tv.length >= 30) { errG('Mỗi nhóm tối đa 30 người.'); break; } if (have.has(VN.strip(n))) continue; have.add(VN.strip(n)); edG.tv.push({ id: newId(), ten: n.slice(0, 40) }); }
    $('gNew').value = ''; drawN(); return true;
  }
  $('gNewB').onclick = () => { errG(''); addPeople(); $('gNew').focus(); };
  $('gNew').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); errG(''); addPeople(); } };
  $('gTv').addEventListener('input', e => { const i = e.target.dataset.tvi; if (i !== undefined) { edG.tv[+i].ten = e.target.value; $('gGiu').options[+i].textContent = e.target.value; } });
  $('gTv').addEventListener('click', e => { const b = e.target.closest('[data-tvx]'); if (b && !b.disabled) { const t = edG.tv[+b.dataset.tvx]; edG.tv.splice(+b.dataset.tvx, 1); if (edG.giu === t.id) edG.giu = ''; drawN(); } });
  $('gGiu').onchange = () => { edG.giu = $('gGiu').value; };
  $('fN').onsubmit = e => {
    e.preventDefault(); if (!$('dN').open) return; addPeople();
    const ten = $('gTen').value.trim(); if (!ten) { errG('Đặt tên cho nhóm, ví dụ: Đà Lạt 12/2026.'); return $('gTen').focus(); }
    if (edG.tv.some(t => !t.ten.trim())) return errG('Có thành viên chưa có tên.');
    if (edG.tv.length < 2) { errG('Thêm ít nhất một người nữa để chia.'); return $('gNew').focus(); }
    const id = edG.id || S.uid(), d = S.gBody({ ...edG, ten, ic: $('gIc').value, giu: $('gGiu').value, at: edG.at || Date.now() });
    if (!d) return errG('Thông tin nhóm chưa đúng, bạn xem lại tên các thành viên.');
    try {
      const ch = S.commit(m => S.put(m, 'grp', id, d)), isNew = !edG.id; $('dN').close();
      if (isNew) { cur = id; tab = 'khoan'; S.go('grp', true); }
      S.toast((isNew ? 'Đã tạo nhóm ' : 'Đã sửa nhóm ') + ten, S.back(ch));
    } catch (e) { errG(S.why(e)); }
  };

  // ----- khoản nhóm -----
  const radio = (id, v) => { const a = $$('input', $(id)); if (v !== undefined) a.forEach(r => r.checked = r.value === v); return (a.find(r => r.checked) || {}).value; };
  const errX = t => { $('xErr').textContent = t || ''; $('xErr').hidden = !t; };
  let xCatV = '', catTouched = false;
  function setXCat(c) { xCatV = c; $('xCat').innerHTML = `<span>Danh mục</span><b>${S.catIc(c)}${E(c)}</b>${S.ic('down')}`; $$('button', $('xGrid')).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === c))); }
  const xGridOn = on => { $('xGrid').hidden = !on; $('xCat').setAttribute('aria-expanded', String(on)); };
  // x: khoản có sẵn (sửa) hoặc mẫu (thêm mới, "Đã trả")
  function openX(gid, x) {
    const g = grpGet(gid); if (!g) return; S.hush(); errX('');
    const old = x && x.id ? x : null, tx = old && old.tx && S.mem().tx.get(old.tx), m = me(g);
    ed = { g: gid, id: old ? old.id : '', loai: (x && x.loai) || 'chi', by: (x && x.by) || m, den: (x && x.den) || '', cach: (x && x.cach) || 'deu',
      who: new Set(old && old.loai !== 'tra' ? Object.keys(old.chia) : g.tv.filter(t => !t.roi).map(t => t.id)), nhap: { ...((x && x.nhap) || {}) }, tx: tx ? old.tx : '' };
    $('hX').textContent = old ? 'Sửa khoản nhóm' : ed.loai === 'tra' ? 'Ghi trả lại' : 'Thêm khoản nhóm';
    radio('xLoai', ed.loai); radio('xCach', ed.cach);
    $('xAmt').value = x && x.amount ? vnd(x.amount) : ''; fitX(); $('xDesc').value = (x && x.desc) || ''; $('xDate').value = (x && x.date) || S.today(); $('xSaid').value = (x && x.said) || '';
    catTouched = !!old; $('xGrid').innerHTML = S.catGrid('chi', x && x.cat); setXCat((x && x.loai !== 'tra' && x.cat) || VN.OTHER.chi); xGridOn(false);
    const srcNow = tx ? (tx.type === 'chuyen' ? tx.src || tx.to : tx.src) : '';
    $('xSrc').innerHTML = S.opts([['', 'Chưa chọn'], ...S.srcs().filter(s => !s.hidden || s.id === srcNow).map(s => [s.id, s.name])], srcNow || '');
    $('xDel').hidden = !old; $('xDelQ').hidden = true;
    drawX(true); S.show($('dX'), 'hX'); if (!x || !x.amount) $('xAmt').focus();
  }
  const fitX = () => { $('xAmt').style.width = Math.max(1, $('xAmt').value.length) + .4 + 'ch'; };
  const amtX = () => { const v = $('xAmt').value.trim(); if (!v) return 0; const n = S.money(v); return typeof n === 'number' ? n : NaN; };
  const chips = (g, sel, multi, only) => g.tv.filter(t => !only || only(t)).map(t => `<button type="button" class="chip${sel(t.id) ? ' on' : ''}" aria-pressed="${sel(t.id)}" data-tv="${E(t.id)}">${E(t.ten)}${t.toi ? ' (bạn)' : ''}</button>`).join('');
  // rebuild: vẽ lại cả ô nhập từng người (đổi người, đổi cách chia); không thì chỉ cập nhật số, để ô đang gõ không mất con trỏ
  function drawX(rebuild) {
    const g = grpGet(ed.g); if (!g) return; const m = me(g), tra = ed.loai === 'tra';
    $('xByL').textContent = tra ? 'Ai trả lại' : 'Ai trả';
    $('xBy').innerHTML = chips(g, id => ed.by === id, false, t => !t.roi || t.id === ed.by);
    $('xDenW').hidden = !tra; $('xChiaW').hidden = tra; $('xCat').hidden = tra; $('xGrid').hidden = tra || $('xGrid').hidden;
    if (tra) $('xDen').innerHTML = chips(g, id => ed.den === id, false, t => t.id !== ed.by && (!t.roi || t.id === ed.den));
    const mine = tra ? ed.by === m || ed.den === m : ed.by === m;
    $('xSrcW').hidden = !mine; $('xSrcL').textContent = tra && ed.den === m ? 'Nhận vào' : tra ? 'Chuyển từ' : 'Trả bằng';
    if (tra) { $('xLech').textContent = ''; $('xOk').disabled = false; return; }
    $('xFor').innerHTML = chips(g, id => ed.who.has(id), true, t => !t.roi || ed.who.has(t.id));
    const ids = g.tv.map(t => t.id).filter(id => ed.who.has(id)), A = amtX(), c = ed.cach;
    if (rebuild) $('xPre').innerHTML = ids.map(id => `<div class="cell row xp"><span>${E(nameOf(g, id))}</span>${c === 'deu' ? '' : `<input data-nh="${E(id)}" inputmode="${c === 'phan' ? 'decimal' : 'numeric'}" autocomplete="off" value="${ed.nhap[id] === undefined ? '' : E(c === 'phan' ? String(ed.nhap[id]).replace('.', ',') : vnd(ed.nhap[id]))}" placeholder="${c === 'phan' ? '1' : 'chia đều'}" aria-label="${c === 'phan' ? 'Số phần của ' : 'Số tiền của '}${E(nameOf(g, id))}">`}${c === 'phan' ? '<small class="xu">phần</small>' : ''}<b class="n" data-sh="${E(id)}"></b></div>`).join('') || '<p class="foot xnone">Chọn ít nhất một người.</p>';
    const nh = {}, neg = c !== 'deu' && ids.some(id => ed.nhap[id] < 0), sai = c !== 'deu' && ids.some(id => Number.isNaN(ed.nhap[id]));
    for (const id of ids) if (ed.nhap[id] !== undefined && ed.nhap[id] !== '' && ed.nhap[id] >= 0) nh[id] = ed.nhap[id];
    const r = A > 0 && ids.length && window.Chia ? Chia.split(A, ids, c, c === 'deu' ? {} : nh, ed.by) : null;
    for (const id of ids) { const b = $('xPre').querySelector(`[data-sh="${CSS.escape(id)}"]`); if (b) { const v = r ? r.chia[id] || 0 : 0; b.textContent = r ? vnd(v) : ''; b.setAttribute('aria-label', r ? say(v) : ''); } }
    const lech = !r ? 0 : r.lech;
    $('xLech').innerHTML = neg ? '<em>Không nhận số âm</em>' : sai ? `<em>Có ô ${c === 'phan' ? 'số phần' : 'số tiền'} chưa đúng</em>` : !ids.length ? '' : !(A > 0) ? '' : lech > 0 ? `<em>Còn lệch ${vnd(lech)}đ</em>` : lech < 0 ? `<em>Vượt ${vnd(-lech)}đ so với số tiền</em>` : c === 'phan' && !Object.values(nh).some(v => +v > 0) ? '<em>Nhập số phần cho ít nhất một người</em>' : `Khớp ${vnd(A)}đ${r.chia[m] !== undefined ? `, phần bạn ${vnd(r.chia[m])}đ` : ''}`;
    $('xOk').disabled = !ids.length || !!lech || neg || sai; $('xWarn').hidden = true;
    ed.r = r;
  }
  $('xAmt').oninput = () => { errX(''); fitX(); drawX(); };
  $('xAmt').onblur = () => { const n = amtX(); if (n > 0) { $('xAmt').value = vnd(n); fitX(); } };
  $('xDesc').oninput = () => { if (!catTouched && $('xDesc').value.trim().length > 2) setXCat(VN.findCat($('xDesc').value, 'chi', S.rules())); };
  $('xCat').onclick = () => xGridOn($('xGrid').hidden);
  $('xGrid').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { catTouched = true; setXCat(b.dataset.c); xGridOn(false); } };
  $('xLoai').onchange = () => { ed.loai = radio('xLoai'); if (ed.loai === 'tra' && (!ed.den || ed.den === ed.by)) { const g = grpGet(ed.g); ed.den = (g.tv.find(t => t.id !== ed.by && !t.roi) || {}).id || ''; } drawX(true); };
  $('xCach').onchange = () => { ed.cach = radio('xCach'); ed.nhap = {}; drawX(true); };
  $('xBy').onclick = e => { const b = e.target.closest('[data-tv]'); if (!b) return; ed.by = b.dataset.tv; if (ed.den === ed.by) ed.den = ''; drawX(true); };
  $('xDen').onclick = e => { const b = e.target.closest('[data-tv]'); if (b) { ed.den = b.dataset.tv; drawX(); } };
  $('xFor').onclick = e => { const b = e.target.closest('[data-tv]'); if (!b) return; const id = b.dataset.tv; ed.who.has(id) ? ed.who.delete(id) : ed.who.add(id); drawX(true); };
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
    const g = grpGet(ed.g), tra = ed.loai === 'tra'; drawX();
    if (tra && !ed.den) return errX('Chọn người nhận tiền.');
    if (!tra && (!ed.r || ed.r.lech)) return errX(ed.who.size ? 'Phần chia chưa khớp số tiền.' : 'Chọn ít nhất một người để chia.');
    if (!tra && ed.cach !== 'deu' && [...ed.who].some(id => ed.nhap[id] < 0)) return errX('Không nhận số âm.');
    if (!tra && ed.cach !== 'deu' && [...ed.who].some(id => Number.isNaN(ed.nhap[id]))) return errX('Có ô số tiền chưa đúng.');
    const ids = g.tv.map(t => t.id).filter(id => ed.who.has(id)), nhap = {}; if (!tra && ed.cach !== 'deu') for (const id of ids) if (Number.isFinite(ed.nhap[id])) nhap[id] = ed.nhap[id];
    const d = S.gxBody({ g: ed.g, loai: ed.loai, desc: $('xDesc').value.trim() || (tra ? `${nameOf(g, ed.by)} trả ${nameOf(g, ed.den)}` : xCatV), cat: tra ? '' : xCatV, amount: A, date: $('xDate').value, said: $('xSaid').value.trim(), by: ed.by, den: tra ? ed.den : undefined, cach: tra ? 'tien' : ed.cach, nhap, chia: tra ? undefined : ed.r.chia });
    if (!d) return errX('Khoản này chưa đúng, bạn xem lại.');
    const m = me(g), mine = tra ? ed.by === m || ed.den === m : ed.by === m, opt = { id: ed.id || '', src: mine ? $('xSrc').value : undefined };
    // khoản gắn dòng sao kê: đổi người trả (tach) hoặc khác số tiền (lech) thì hỏi ngay trong hộp thoại trước khi lưu
    const w = window.NhomSo && NhomSo.warnOf ? NhomSo.warnOf(S.read(), d, opt) : '', key = w + JSON.stringify([d.amount, d.by, d.den, d.loai]);
    if (w && ed.okWarn !== key) { $('xWarnT').textContent = (NhomSo.WARN && NhomSo.WARN[w]) || 'Khoản này đang gắn dòng sao kê.'; $('xWarn').hidden = false; $('xWarn').dataset.key = key; $('xWarnOk').focus(); return; }
    try {
      let r; const ch = S.commit(M => { r = NhomSo.save(M, d, opt); }); const wasNew = !ed.id; $('dX').close();
      const p = !tra && d.chia[m] !== undefined ? `, phần bạn ${vnd(d.chia[m])}đ` : '';
      S.toast(`${wasNew ? 'Đã lưu' : 'Đã sửa'} ${d.desc}, ${vnd(A)}đ${p}`, S.back(ch));
    } catch (e) { errX(e && e.code === 'nhom' ? e.msg : S.why(e)); }
  };
  const dropX = withTx => { const x = ed; try { const ch = S.commit(M => NhomSo.drop(M, x.id, { withTx })); $('dX').close(); S.toast(`Đã xóa khoản nhóm${withTx && x.tx ? ' và khoản trong sổ' : ''}`, S.back(ch)); } catch (e) { errX(S.why(e)); } };
  $('xDel').onclick = () => { if (!ed.tx) return dropX(false); $('xDelQ').hidden = false; $('xDelA').focus(); };
  $('xWarnOk').onclick = () => { ed.okWarn = $('xWarn').dataset.key; $('xWarn').hidden = true; $('fX').requestSubmit(); };
  $('xWarnNo').onclick = () => { $('xWarn').hidden = true; $('xOk').focus(); };
  $('xDelA').onclick = () => dropX(true); $('xDelB').onclick = () => dropX(false);

  // ----- bấm trên màn hình -----
  $('gAdd').onclick = () => openN(null);
  $('grpBack').onclick = () => S.go('nhom');
  $('grpEd').onclick = () => { const g = grpGet(cur); if (g) openN(g); };
  $('nhom').addEventListener('click', e => {
    const g = e.target.closest('[data-g]'); if (g) { cur = g.dataset.g; tab = 'khoan'; return S.go('grp', true); }
    if (e.target.closest('[data-gnew]')) return openN(null);
    if (e.target.closest('[data-gold]')) { showOld = !showOld; drawList(); }
  });
  $('grp').addEventListener('click', e => {
    const t = e.target.closest('[data-gtab]'); if (t) { tab = t.dataset.gtab; drawGrp(); const b = $('gt-' + tab); return b && b.focus({ preventScroll: true }); }
    if (e.target.closest('[data-xnew]')) return openX(cur, null);
    const x = e.target.closest('[data-x]'); if (x) { const it = itemsOf(cur).find(i => i.id === x.dataset.x); return it && openX(cur, it); }
    const p = e.target.closest('[data-paid]'); if (p) { const [by, den, a] = p.dataset.paid.split('|'); return openX(cur, { loai: 'tra', by, den, amount: +a, desc: '' }); }
  });
  // phím mũi tên trên dải Khoản · Số dư · Trả nhau
  $('grp').addEventListener('keydown', e => { if (!e.target.closest('[data-gtab]') || !/^Arrow(Left|Right)$/.test(e.key)) return; const T = ['khoan', 'du', 'tra'], i = (T.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3; tab = T[i]; drawGrp(); $('gt-' + tab).focus(); });

  window.NHOM = { draw, openGx(id) { const x = S.mem().gx.get(id); if (!x) return S.toast('Không còn khoản nhóm này.'); cur = x.g; tab = 'khoan'; S.go('grp', true); openX(x.g, { ...x, id }); }, open(id) { cur = id; S.go('grp', true); }, say };
  if (['nhom', 'grp'].includes(S.view())) draw();
})();
