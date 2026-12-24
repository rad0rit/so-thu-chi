// Giao diện: chế độ Sáng / Tối / Theo máy, 6 màu chủ đạo, 3 cỡ chữ. Nạp ĐỒNG BỘ trong <head> (trước khi vẽ) nên không chớp màu.
// Lưu ở localStorage 'sothuchi.giaodien' = { che: 'may'|'sang'|'toi', mau, co } — chỉ trên máy: không vào bản sao, bản chụp, link.
// Đặt trên <html>: data-che="sang|toi" (Theo máy được đổi ra sang/tối và theo dõi khi máy đổi), data-mau, data-co. Biến màu: plan/v9/ui/TOKENS.md.
(function () {
  const K = 'sothuchi.giaodien', MAU = { la: 'Xanh lá', duong: 'Xanh dương', tim: 'Tím', cam: 'Cam', hong: 'Hồng', xam: 'Xám' }, CO = { vua: 'Vừa', lon: 'Lớn', ratlon: 'Rất lớn' }, CHE = { sang: 'Sáng', toi: 'Tối', may: 'Theo máy' };
  // màu đầu trang cho thanh trạng thái (theme-color) theo màu và chế độ
  const DAU = { la: ['#0a4d40', '#0b2b25'], duong: ['#17438a', '#0f2444'], tim: ['#4f2d85', '#241a3d'], cam: ['#7f3606', '#3a1f0a'], hong: ['#851a47', '#3a1225'], xam: ['#343b43', '#22272c'] };
  const read = () => { let o = {}; try { o = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { } return { che: CHE[o.che] ? o.che : 'may', mau: MAU[o.mau] ? o.mau : 'la', co: CO[o.co] ? o.co : 'vua' }; };
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  let cur = read();
  function apply(o) {
    cur = o; const r = document.documentElement, toi = o.che === 'toi' || o.che === 'may' && !!(mq && mq.matches);
    r.dataset.che = toi ? 'toi' : 'sang'; r.dataset.mau = o.mau; r.dataset.co = o.co;
    for (const m of document.querySelectorAll('meta[name=theme-color]')) { m.removeAttribute('media'); m.content = DAU[o.mau][toi ? 1 : 0]; }
  }
  apply(cur);
  if (mq) (mq.addEventListener ? mq.addEventListener('change', () => cur.che === 'may' && apply(cur)) : mq.addListener(() => cur.che === 'may' && apply(cur)));
  addEventListener('storage', e => { if (e.key === K || e.key === null) apply(read()); }); // thẻ khác đổi giao diện
  function save(o) { const was = localStorage.getItem(K); try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) { } apply(o); return was; }

  // ----- Cài đặt → Giao diện (có xem trước) -----
  function ui() {
    const box = document.getElementById('gdD'); if (!box) return;
    const seg = (name, M, v) => `<div class="seg${Object.keys(M).length > 2 ? '' : ''}" role="radiogroup" aria-label="${name}">${Object.entries(M).map(([k, l]) => `<label><input type="radio" name="gd-${name}" value="${k}"${k === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
    const draw = () => {
      box.innerHTML = `<p class="lb">Chế độ</p>${seg('che', CHE, cur.che)}`
        + `<p class="lb" id="gdML">Màu chủ đạo</p><div class="gdm" role="radiogroup" aria-labelledby="gdML">${Object.entries(MAU).map(([k, l]) => `<label class="gdmo" data-mau-o="${k}"><input type="radio" name="gd-mau" value="${k}"${k === cur.mau ? ' checked' : ''}><i aria-hidden="true"></i><span>${l}</span></label>`).join('')}</div>`
        + `<p class="lb">Cỡ chữ</p>${seg('co', CO, cur.co)}`
        + `<p class="lb">Xem trước</p><div class="gdx" aria-hidden="true"><div class="gdxh"><span>Đã chi</span><b class="n">8.415.000<small>đ</small></b><div class="gdxo"><i><small>Thu</small>25,0 tr</i><i><small>Còn lại</small>11,6 tr</i></div></div><div class="gdxb"><div class="gdxr"><span>Ăn trưa</span><b class="n">120.000</b></div><div class="gdxr"><span>Được nhận</span><b class="n gin">+65.000</b></div><div class="gdxr"><span>Còn nợ</span><b class="n gout">−35.000</b></div><div class="gdxbt"><span class="pill">Nút phụ</span><span class="btn">Nút chính</span></div></div></div>`;
    };
    draw();
    box.addEventListener('change', e => {
      const t = e.target; if (!t.name || !t.name.startsWith('gd-')) return;
      const o = { ...cur, [t.name.slice(3)]: t.value }, was = save(o);
      const say = window.SO && SO.toast; if (say) say(`Đã đổi giao diện: ${CHE[o.che]}, ${MAU[o.mau]}, chữ ${CO[o.co].toLowerCase()}`, () => { was === null ? localStorage.removeItem(K) : localStorage.setItem(K, was); apply(read()); draw(); });
    });
  }
  window.GIAODIEN = { read, apply, save, MAU, CO, CHE, cur: () => cur };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ui) : ui();
})();
