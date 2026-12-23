// Trang chỉ đọc cho bạn bè: nhom.html#v1.<gói>. Không đọc, không ghi localStorage/sessionStorage/IndexedDB; chỉ giải gói bằng Chia.unpack
// rồi tính số dư, quỹ, ai trả ai bằng chính chia.js của app. "Tôi là …" chỉ nhớ trong biến của trang (tải lại là mất).
(function () {
  const $ = id => document.getElementById(id), app = $('app');
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const vnd = n => Math.round(n).toLocaleString('vi-VN').replace('-', '−'), int = v => Number.isSafeInteger(v) ? v : 0;
  let D = null, me = '', tab = 'khoan';

  const name = id => (D.grp.tv.find(t => t.id === id) || {}).ten || '?';
  const label = t => t.ten + (t.toi ? ' (người gửi)' : '');
  const day = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${+m[3]}/${+m[2]}/${m[1]}` : d || ''; };
  const sign = v => v > 0 ? `<span class="up">+${vnd(v)}</span>` : v < 0 ? `<span class="down">${vnd(v)}</span>` : '0';
  const say = v => v > 0 ? `được nhận ${vnd(v)}đ` : v < 0 ? `cần trả ${vnd(-v)}đ` : 'đã xong';

  function calc() {
    const g = D.grp, du = Chia.balances(g, D.gx), q = g.quy && Chia.quy ? Chia.quy(g, D.gx) : null;
    const ids = g.tv.map(t => t.id), st = Chia.settle(du, ids, {});
    return { du, q, ids, st, vi: q ? q.vi : du };
  }

  function khoan(x) {
    const loai = x.loai || 'chi', n = Object.keys(x.chia || {}).filter(k => x.chia[k] > 0).length;
    let who, sub;
    if (loai === 'gop') { who = `${name(x.by)} góp quỹ`; sub = x.by === x.den ? `${name(x.den)} giữ` : `đưa ${name(x.den)} giữ`; }
    else if (loai === 'tra') { who = x.giao ? `Bàn giao quỹ: ${name(x.by)} → ${name(x.den)}` : x.tu === 'quy' ? `Quỹ hoàn ${name(x.den)}` : `${name(x.by)} trả ${name(x.den)}`; sub = x.giao ? 'đổi người giữ quỹ' : 'trả lại'; }
    else { who = x.tu === 'quy' ? `Quỹ trả (${name(x.by)} giữ)` : `${name(x.by)} trả`; sub = n === D.grp.tv.length ? `chia cả nhóm` : `chia ${n}: ` + Object.keys(x.chia).filter(k => x.chia[k] > 0).map(name).join(', '); }
    const mine = me && loai === 'chi' && x.chia[me] ? `<small>phần bạn ${vnd(x.chia[me])}</small>` : '';
    const title = loai === 'chi' ? x.desc || x.cat || 'Khoản chi' : who;
    return `<div class="row"><span class="t"><b>${E(title)}</b><small>${E(day(x.date))} · ${E(loai === 'chi' ? who + ' · ' + sub : sub)}</small></span><span class="n">${vnd(x.amount)}${mine}</span></div>`;
  }

  function draw() {
    const g = D.grp, c = calc(), at = D.at ? new Date(D.at) : null;
    let h = `<h1>${E(g.ic ? g.ic + ' ' : '')}${E(g.ten || 'Nhóm')}</h1><p class="sub">${at ? `Cập nhật lúc ${at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ${at.toLocaleDateString('vi-VN')}` : 'Bản chụp'}${g.tv.some(t => t.toi) ? `, do ${E(name(g.tv.find(t => t.toi).id))} gửi` : ''}. Chỉ để xem, không sửa được.</p>`;
    if (c.q) { const Q = c.q.con; h += `<div class="group quy${Q < 0 ? ' am' : ''}" role="group" aria-label="Quỹ chung"><p>${Q < 0 ? 'Quỹ âm' : 'Quỹ còn'}</p><p class="big n">${vnd(Math.abs(Q))}đ</p><p>${Q < 0 ? `${E(name(g.giu))} đang ứng` : `${E(name(g.giu))} giữ`} · đã góp ${vnd(Object.values(c.q.gop).reduce((a, b) => a + b, 0))}</p></div><div style="height:12px"></div>`; }
    // Tôi là …
    h += `<div class="group me"><p>Bạn là ai trong nhóm? (chỉ nhớ đến khi tải lại trang)</p><div class="chips">${g.tv.map(t => `<button type="button" class="chip" data-me="${E(t.id)}" aria-pressed="${me === t.id}">${E(label(t))}</button>`).join('')}</div>${me ? `<p class="you">Bạn ${E(say(c.du[me]))}${c.q && me === g.giu ? `<br><small class="sub">Bạn đang giữ ${vnd(c.q.con)}đ tiền quỹ của nhóm</small>` : ''}</p>` : ''}</div>`;
    h += `<div class="seg" role="tablist">${[['khoan', 'Khoản'], ['du', 'Số dư'], ['tra', 'Trả nhau']].map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>`;
    if (tab === 'khoan') {
      const L = [...D.gx].sort((a, b) => String(b.date).localeCompare(String(a.date))), chi = D.gx.filter(x => (x.loai || 'chi') === 'chi').reduce((n, x) => n + int(x.amount), 0);
      h += `<h2>${L.length} khoản · tổng chi ${vnd(chi)}đ</h2>` + (L.length ? `<div class="group">${L.map(khoan).join('')}</div>` : '<p class="note">Nhóm chưa có khoản nào.</p>');
    } else if (tab === 'du') {
      if (c.q) {
        const q = c.q, row = id => `<tr${id === me ? ' style="font-weight:600"' : ''}><td>${E(name(id))}</td><td class="n">${vnd(q.gop[id] || 0)}</td><td class="n">${vnd(q.tui[id] || 0)}</td><td class="n">${vnd(q.huong[id] || 0)}</td><td class="n">${sign(q.vi[id] || 0)}</td></tr>`;
        h += `<h2>Số dư</h2><div class="group"><table><thead><tr><th>Người</th><th>Đã góp</th><th>Trả túi</th><th>Được hưởng</th><th>Còn lại</th></tr></thead><tbody>${c.ids.map(row).join('')}</tbody><tfoot><tr><td colspan="4">Quỹ còn (${E(name(g.giu))} giữ)</td><td class="n">${vnd(q.con)}</td></tr></tfoot></table></div><p class="note">Còn lại dương là được nhận lại, âm là còn phải trả.</p>`;
      } else h += `<h2>Số dư</h2><div class="group">${c.ids.map(id => `<div class="row"><span class="t"><b>${E(name(id))}</b><small>${E(say(c.du[id]))}</small></span><span class="n">${sign(c.du[id])}</span></div>`).join('')}</div>`;
    } else {
      h += `<h2>${c.q ? 'Kết thúc quỹ, ai trả ai' : 'Ai trả ai'}</h2>` + (c.st.length ? `<div class="group">${c.st.map(t => `<div class="row"${t.from === me || t.to === me ? ' style="font-weight:600"' : ''}><span class="t"><b>${E(name(t.from))} → ${E(name(t.to))}</b></span><span class="n">${vnd(t.amount)}đ</span></div>`).join('')}</div><p class="note">Ít lần chuyển nhất: có thể bạn trả cho người không trực tiếp trả hộ bạn, tổng vẫn đúng.${c.q && c.q.con > 0 ? ` ${E(name(g.giu))} đang giữ ${vnd(c.q.con)}đ tiền quỹ nên trả từ đó trước.` : ''}</p>` : '<p class="note">Mọi người đã xong, không ai nợ ai.</p>');
    }
    // Nhận nhóm vào sổ của mình (link v2 có mã thật): chỉ khi bấm mới chuyển sang Sổ thu chi (./index.html#nhan=<chuỗi link>)
    if (D.v === 2) h += `<div class="group me" style="margin-top:22px"><p>Bạn cũng dùng Sổ thu chi? Nhận nhóm này vào sổ của bạn để tự ghi tiếp. Chỉ khi bạn bấm, nhóm mới được chép vào sổ.</p><button type="button" class="chip" data-nhan style="width:100%;background:var(--acc);color:#fff">Nhận nhóm vào Sổ thu chi của tôi</button></div>`;
    h += `<footer>Muốn ghi thu chi của riêng bạn?<br><a href="./">Mở Sổ thu chi</a></footer>`;
    app.innerHTML = h;
  }

  function broken(why) {
    D = null; document.title = 'Link không đầy đủ — Sổ thu chi';
    app.innerHTML = `<div class="group err"><b>Link không đầy đủ</b><p class="sub">${E(why || 'Có thể tin nhắn bị cắt mất một đoạn. Hãy nhờ người gửi gửi lại link, hoặc gửi tóm tắt bằng chữ.')}</p></div><footer><a href="./">Mở Sổ thu chi</a></footer>`;
  }
  // Link có mật khẩu (v2.p): hỏi mật khẩu, chỉ giữ trong biến, không lưu đâu cả
  function askPass(sai) {
    D = null; document.title = 'Nhập mật khẩu — Sổ thu chi';
    app.innerHTML = `<h1>Nhóm có mật khẩu</h1><p class="sub">Người gửi đã đặt mật khẩu cho link này. Hỏi họ mật khẩu (đừng gửi chung tin nhắn với link).</p><form class="group me" id="fp" autocomplete="off"><label for="pw" style="display:block;margin-bottom:8px">Mật khẩu</label><input id="pw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" style="font:inherit;width:100%;min-height:48px;border:0;border-radius:12px;padding:0 14px;background:var(--fill);color:var(--ink)">${sai ? '<p class="down" role="alert" style="margin:10px 0 0">Sai mật khẩu, bạn thử lại.</p>' : ''}<button type="submit" class="chip" style="width:100%;margin-top:12px;background:var(--acc);color:#fff">Mở nhóm</button></form>`;
    const f = $('fp'), pw = $('pw'); pw.focus();
    f.onsubmit = async ev => { ev.preventDefault(); const v = pw.value; if (!v) return pw.focus(); f.querySelector('button').disabled = true; await load(v); };
  }
  async function load(pass) {
    const h = location.hash.slice(1);
    if (!h) return broken('Link này không có dữ liệu nhóm.');
    if (!window.Chia || !Chia.unpack || !window.DecompressionStream) return broken('Trình duyệt này chưa mở được link nhóm. Hãy cập nhật iOS/Safari hoặc nhờ người gửi gửi tóm tắt bằng chữ.');
    try { D = await Chia.unpack(h, pass); } catch (e) { if (e && e.code === 'pass') return askPass(!!pass && !e.need); return broken(e && e.code === 'link' && e.message !== 'Link không đầy đủ' ? e.message : ''); }
    if (me && !D.grp.tv.some(t => t.id === me)) me = '';
    document.title = (D.grp.ten || 'Nhóm') + ' — chia tiền'; draw();
  }
  app.addEventListener('click', e => {
    const m = e.target.closest('[data-me]'), t = e.target.closest('[data-tab]');
    if (m) { me = me === m.dataset.me ? '' : m.dataset.me; draw(); }
    if (t) { tab = t.dataset.tab; draw(); }
    // Nhận vào sổ: chuyển nguyên chuỗi link (không kèm mật khẩu) sang index.html#nhan=…; Sổ thu chi tự mở, hỏi lại mật khẩu nếu có
    if (e.target.closest('[data-nhan]') && D) location.href = './index.html#nhan=' + encodeURIComponent(location.hash.slice(1));
  });
  addEventListener('hashchange', () => load());
  load();
})();
