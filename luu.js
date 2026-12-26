// Bản chụp tự động: mỗi ngày một bản đầy đủ các khóa sothuchi.* trong IndexedDB (localStorage có thể đầy), giữ 14 ngày gần nhất.
// Chụp khi mở app và sau lần ghi đầu tiên trong ngày (app.js gọi LUU.ghi()). Không chặn giao diện, lỗi thì im lặng.
// Cũng đăng ký sw.js (mở được khi mất mạng) và báo khi có bản app mới.
(function () {
  const PRE = 'sothuchi.', DB = 'sothuchi-luu', ST = 'ban', KEEP = 14, KEEP_TRUOC = 5;
  // Khóa dữ liệu chính: khôi phục chỉ đụng tới những khóa này. Khóa *.hong-* (dữ liệu hỏng được cất riêng), bk, hong-da-xem và khóa lạ giữ nguyên.
  // Danh sách khóa lấy từ app (SO.KEYS, nạp sau tệp này) khi có; KEYS0 là dự phòng. Thêm khóa mới chỉ sửa KEYS trong app.js.
  const KEYS0 = ['tx', 'src', 'rule', 'del', 'grp', 'gx', 'gnk', 'ts'], EXTRA = ['pair', 'lap', 'nhap'];
  const keys = () => (window.SO && Array.isArray(SO.KEYS) && SO.KEYS.length ? SO.KEYS : KEYS0), MAIN = () => [...keys(), ...EXTRA].map(k => PRE + k);
  // Chỉ trên máy này, không vào bản chụp: tknh (tài khoản nhận tiền), giaodien, giá vàng tải về (gia*), cài đặt màn vàng (vang.*), phiên đồng bộ
  const local = k => k === PRE + 'tknh' || k === PRE + 'giaodien' || k.startsWith(PRE + 'gia') && !k.startsWith(PRE + 'giaodien') || k.startsWith(PRE + 'vang.') || k.startsWith(PRE + 'dongbo.');
  const $ = i => document.getElementById(i), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const day = (t = new Date()) => t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  const later = f => setTimeout(() => (window.requestIdleCallback || (g => g()))(() => { try { f(); } catch (e) { } }), 0);
  const isTruoc = k => /^truoc(-\d+)?$/.test(k); // 'truoc' là tên cũ (một bản), nay mỗi lần khôi phục một bản 'truoc-<giờ>'
  let dbp = null, last = '', busy = false, open = '';

  // Mở IndexedDB, quá 3 giây không trả lời thì coi như hỏng (Safari đôi khi treo), lần sau thử lại
  function db() {
    return dbp = dbp || new Promise((ok, no) => {
      const t = setTimeout(() => no(Object.assign(new Error('treo'), { treo: 1 })), 3000);
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'ngay' });
      r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); no(r.error); }; r.onblocked = () => { clearTimeout(t); no(new Error('blocked')); };
    }).catch(e => { dbp = null; throw e; });
  }
  const tx = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(ST, mode), s = t.objectStore(ST), r = f(s); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const all = () => tx('readonly', s => s.getAll()).then(a => a || []);
  const get = k => tx('readonly', s => s.get(k));
  const put = v => tx('readwrite', s => { s.put(v); });
  const del = k => tx('readwrite', s => { s.delete(k); });

  // Mọi khóa sothuchi.* dạng chuỗi nguyên, đúng như đang nằm trong localStorage
  function grab() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PRE) && !local(k)) o[k] = localStorage.getItem(k); } return o; }
  const count = d => { try { const a = JSON.parse(d[PRE + 'tx'] || '[]'); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; } };
  const snap = (ngay, d) => ({ ngay, at: Date.now(), n: count(d), data: d });
  // Dấu vân tay các khóa dữ liệu chính: biết sổ có đổi gì sau lần khôi phục không (kể cả ở thẻ khác)
  const fp = () => { let h = 5381; const s = MAIN().map(k => k + '\u0001' + localStorage.getItem(k)).join('\u0002'); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + ':' + h; };

  async function chup() {
    const t = day(); if (last === t || busy) return; busy = true;
    try {
      if (!await get(t)) { const d = grab(); if (!Object.keys(d).length) return; await put(snap(t, d)); }
      last = t; await prune(); draw();
    } catch (e) { } finally { busy = false; }
  }
  // Giữ 14 bản ngày; bản trước-khôi-phục: 5 bản mới nhất, cộng bản ĐẦU TIÊN của mỗi ngày còn nằm trong khoảng 14 bản ngày
  // (bản đầu tiên giữ sổ như trước mọi lần thử khôi phục trong ngày, nên không bao giờ bị lần thử thứ sáu đẩy mất)
  async function prune() {
    const L = await all(), D = L.filter(b => !isTruoc(b.ngay)).sort((a, b) => a.ngay < b.ngay ? 1 : -1), T = L.filter(b => isTruoc(b.ngay)).sort((a, b) => b.at - a.at);
    const keepD = D.slice(0, KEEP), from = keepD.length ? keepD[keepD.length - 1].ngay : day(), first = new Map();
    for (const b of T) { const d = day(new Date(b.at)); if (d >= from) first.set(d, b.ngay); } // T giảm dần theo giờ: lần ghi cuối là bản sớm nhất trong ngày
    const keepT = new Set([...T.slice(0, KEEP_TRUOC).map(b => b.ngay), ...first.values()]);
    for (const b of [...D.slice(KEEP), ...T.filter(b => !keepT.has(b.ngay))]) await del(b.ngay);
  }

  // Ghi các khóa dữ liệu chính của bản d vào localStorage (khóa chính không có trong d thì xóa). Hỏng giữa chừng thì trả lại như cũ.
  function apply(d) {
    const M = MAIN(), was = {}; for (const k of M) was[k] = localStorage.getItem(k);
    try { for (const k of M) typeof d[k] === 'string' ? localStorage.setItem(k, d[k]) : localStorage.removeItem(k); }
    catch (e) { try { for (const k of M) was[k] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[k]); } catch (e2) { } throw e; }
    // app.js đọc lại sổ khi nghe sự kiện storage (giống khi thẻ khác vừa ghi)
    try { dispatchEvent(new StorageEvent('storage', { key: null })); } catch (e) { }
  }
  const dmy = s => (+s.slice(8)) + '/' + (+s.slice(5, 7)) + '/' + s.slice(0, 4);
  const hm = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const nice = b => isTruoc(b.ngay) ? 'Trước lần khôi phục ' + new Date(b.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + dmy(day(new Date(b.at))) : dmy(b.ngay) + (b.ngay === day() ? ' (hôm nay)' : '');

  async function restore(k) {
    const b = await get(k); if (!b) return say('Không còn bản chụp này.');
    const cur = grab(), key = 'truoc-' + Date.now();
    try { await put(snap(key, cur)); } catch (e) { return say('Chưa khôi phục được: không chụp được sổ hiện tại để hoàn tác. Sổ vẫn như cũ.'); }
    try { apply(b.data); } catch (e) { del(key).catch(() => { }); return say('Chưa khôi phục được: máy hết chỗ lưu. Sổ vẫn như cũ.'); }
    const after = fp(); open = ''; prune().catch(() => { }).then(draw);
    say(`Đã khôi phục sổ về ${nice(b).replace(' (hôm nay)', '')}: ${b.n} khoản.`, () => {
      // Chỉ hoàn tác khi sổ chưa đổi gì kể từ lúc khôi phục; đã đổi thì không ghi đè
      if (fp() !== after) return say('Sổ đã có thay đổi sau khi khôi phục; bản trước khi khôi phục vẫn nằm trong danh sách.');
      try { apply(cur); say('Đã trả sổ về như trước khi khôi phục.'); } catch (e) { say('Chưa hoàn tác được: máy hết chỗ lưu.'); } draw();
    });
  }

  function download(b) {
    const P = k => { try { const a = JSON.parse(b.data[PRE + k] || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    // Cùng dạng với "Lưu bản sao" nên mở lại được bằng "Nạp bản sao"
    const name = 'so-thu-chi-ban-chup-' + (isTruoc(b.ngay) ? day(new Date(b.at)) + '-truoc-' + hm(b.at).replace(':', 'h') : b.ngay) + '.json', s = JSON.stringify({ v: window.SO && SO.BAN_SO || 6, ...Object.fromEntries(keys().map(k => [k, P(k)])), pair: P('pair'), lap: P('lap') });
    const f = new File([s], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) return navigator.share({ files: [f] }).catch(() => { });
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // ----- giao diện trong Cài đặt -----
  async function draw() {
    const box = $('luuL'); if (!box) return;
    let L; try { L = await all(); } catch (e) {
      box.innerHTML = e && e.treo ? '<div class="cell"><span>Chưa mở được bộ nhớ bản chụp<small>Trình duyệt chưa trả lời hoặc đang chặn lưu dữ liệu. Mở lại trang sau ít phút.</small></span></div>'
        : '<div class="cell"><span>Máy này không cho lưu bản chụp<small>Trình duyệt đang chặn IndexedDB, ví dụ khi duyệt riêng tư.</small></span></div>'; return;
    }
    L.sort((a, b) => isTruoc(a.ngay) !== isTruoc(b.ngay) ? (isTruoc(a.ngay) ? -1 : 1) : isTruoc(a.ngay) ? b.at - a.at : a.ngay < b.ngay ? 1 : -1);
    box.innerHTML = L.length ? L.map(b => `<div class="cell luu${open === b.ngay ? ' on' : ''}" data-luu="${E(b.ngay)}"><span>${E(nice(b))}<small>${b.n.toLocaleString('vi-VN')} khoản · chụp lúc ${hm(b.at)}</small></span><div class="luuB"><button type="button" class="pill" data-luu-hoi>Khôi phục</button><button type="button" class="pill" data-luu-tai>Tải về</button></div>`
      + (open === b.ngay ? `<p class="luuQ">Sổ sẽ trở về đúng như bản này (${b.n.toLocaleString('vi-VN')} khoản). Sổ hiện tại được chụp lại trước nên hoàn tác được.</p><div class="luuB"><button type="button" class="pill luuOk" data-luu-ok>Khôi phục</button><button type="button" class="pill" data-luu-thoi>Thôi</button></div>` : '') + '</div>').join('')
      : '<div class="cell"><span>Chưa có bản chụp nào<small>Sổ tự chụp mỗi ngày khi bạn mở hoặc ghi khoản đầu tiên.</small></span></div>';
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-luu]'); if (c) {
      const k = c.dataset.luu;
      if (e.target.closest('[data-luu-hoi]')) { open = k; draw(); }
      else if (e.target.closest('[data-luu-thoi]')) { open = ''; draw(); }
      else if (e.target.closest('[data-luu-ok]')) restore(k).catch(() => say('Chưa khôi phục được, bạn thử lại nhé.'));
      else if (e.target.closest('[data-luu-tai]')) get(k).then(b => b && download(b)).catch(() => say('Chưa tải về được, bạn thử lại nhé.'));
      return;
    }
    if (e.target.closest('[data-tab=set]')) draw();
    if (e.target.closest('#luuToast button')) { const f = act; hide(); f && f(); }
    if (e.target.closest('#banMoi')) tai();
  });

  // Thông báo riêng của phần này, cùng chỗ với thông báo của app. Mỗi lúc chỉ một thông báo.
  let act = null, tt = 0;
  function hide() { const t = $('luuToast'); if (t) t.hidden = true; act = null; }
  function say(msg, undo) {
    const t = $('luuToast'); if (!t) return; clearTimeout(tt); act = undo || null;
    const a = $('toast'); if (a) a.hidden = true;
    t.querySelector('span').textContent = msg; const b = t.querySelector('button'); b.hidden = !undo; b.textContent = 'Hoàn tác'; t.hidden = false;
    tt = setTimeout(hide, undo ? 8000 : 5000);
  }
  // Thông báo của app hiện lên thì thông báo này nhường chỗ
  if ($('toast') && window.MutationObserver) new MutationObserver(() => { if (!$('toast').hidden) hide(); }).observe($('toast'), { attributes: true, attributeFilter: ['hidden'] });

  // ----- service worker -----
  // Có bản mới: một dải riêng, nằm đó tới khi chạm (không dùng chung thông báo nên không bị thay chỗ)
  let waiting = null, reloading = false;
  const banMoi = w => { if (w) waiting = w; const b = $('banMoi'); if (b) { b.hidden = false; place(); } };
  // Hộp thoại mở dạng modal nằm trên mọi thứ: chuyển dải vào trong hộp thoại đang mở trên cùng, đóng thì trả về trang
  function place() {
    const b = $('banMoi'); if (!b || b.hidden) return;
    const d = [...document.querySelectorAll('dialog[open]')].pop(), to = d || $('ocr') && $('ocr').parentNode;
    if (!to) return; if (d) { if (b.parentNode !== d) d.prepend(b); } else if (b.parentNode !== to) to.insertBefore(b, $('ocr'));
  }
  if (window.MutationObserver) new MutationObserver(place).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
  function tai() { reloading = true; if (waiting && waiting.state === 'installed') waiting.postMessage('tai-lai'); else location.reload(); }
  function sw() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    const had = !!navigator.serviceWorker.controller;
    // Thẻ này tải lại khi chính nó xin; bản mới bật lên từ thẻ khác thì chỉ báo, trang đang chạy vẫn trọn bản cũ
    // Không đang gõ, không mở hộp thoại thì tự tải lại ngay (không mất gì); đang dở tay thì để dải "Có bản mới" như cũ
    const idle = () => !document.querySelector('dialog[open]') && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || had && idle()) { reloading = true; location.reload(); } else if (had) banMoi(); });
    const fresh = w => { if (w && navigator.serviceWorker.controller) banMoi(w); };
    const watch = reg => { fresh(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => w.state === 'installed' && fresh(w)); }); };
    navigator.serviceWorker.register('sw.js').then(reg => { watch(reg); document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { }); }); }).catch(() => { });
  }

  // ----- co số tiền cho vừa khung (số hàng tỷ ở màn hẹp, khi phóng chữ) -----
  // Chỉ co chữ, không cắt số. Co tới 55% cỡ gốc mà vẫn chưa vừa thì cho xuống dòng.
  const FIT = '#sC, .duo b, .trio b, .ba b, .kyt>b, .ans>b, .bars b, .duo2 b';
  let fq = 0;
  function fit() {
    fq = 0;
    for (const el of document.querySelectorAll(FIT)) {
      if (!el.getClientRects().length) continue;
      const kids = [...el.children];
      if (el.dataset.fit !== el.textContent) { el.style.fontSize = el.style.overflowWrap = el.style.whiteSpace = ''; kids.forEach(k => k.style.fontSize = ''); el.dataset.fit = el.textContent; delete el.dataset.fs; }
      const block = getComputedStyle(el).display !== 'inline', p = el.parentElement, ps = getComputedStyle(p);
      const avail = block ? el.clientWidth : p.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight);
      const need = () => block ? el.scrollWidth : el.getBoundingClientRect().width;
      if (!avail || need() <= avail + .5) continue;
      if (!el.dataset.fs) { el.dataset.fs = parseFloat(getComputedStyle(el).fontSize); kids.forEach(k => k.dataset.fs = parseFloat(getComputedStyle(k).fontSize)); }
      const f0 = +el.dataset.fs, cur = parseFloat(getComputedStyle(el).fontSize), f = Math.max(f0 * .55, Math.floor(cur * avail / need() * 10) / 10 - .3), k0 = f / f0;
      el.style.fontSize = f + 'px'; kids.forEach(k => { if (+k.dataset.fs) k.style.fontSize = Math.max(11, k.dataset.fs * k0) + 'px'; });
      if (need() > avail + .5) { el.style.overflowWrap = 'anywhere'; el.style.whiteSpace = 'normal'; }
    }
  }
  const refit = () => { if (!fq) fq = requestAnimationFrame(fit); };
  if (window.MutationObserver) new MutationObserver(refit).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', refit); addEventListener('load', refit); refit();

  window.LUU = { ghi() { if (last !== day()) later(chup); }, chup, all, draw, day };
  if ($('app')) { later(chup); draw(); document.addEventListener('visibilitychange', () => { if (!document.hidden) LUU.ghi(); }); }
  addEventListener('load', () => later(sw));
})();
