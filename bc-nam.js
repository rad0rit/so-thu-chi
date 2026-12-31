// Tab báo cáo "Năm": tổng kết một năm. Cộng như tab Tháng: chi = H.net (đã trừ hoàn tiền, không gồm tích sản, khoản nhóm chỉ phần của tôi),
// thu = H.isThu + H.own, tích sản ròng = H.invNet. Nút ‹ › đổi năm (data-bcnam), năm đang xem nhớ trong tệp này.
(function () {
  if (!window.BC) return;
  let nam = null;
  const tinh = (all, y, H, today) => {
    const L = all.filter(x => x.date && x.date.slice(0, 4) === String(y));
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const k = y + '-' + String(m).padStart(2, '0'), A = L.filter(x => x.date.slice(0, 7) === k);
      months.push({ ym: k, chi: H.sum(A, H.net), thu: H.sum(A.filter(H.isThu), H.own), has: A.length > 0 });
    }
    const chi = H.sum(L, H.net), thu = H.sum(L.filter(H.isThu), H.own), inv = H.invNet(L), co = months.filter(m => m.has);
    const cats = new Map(), noi = new Map();
    for (const x of L) {
      const n = H.net(x); if (!n) continue;
      const c = H.isBack(x) ? H.BACK : x.cat || 'Khác'; cats.set(c, (cats.get(c) || 0) + n);
      if (x.type !== 'chi') continue;
      const k = H.key(x) || H.words(x.desc) || '(không tên)', o = noi.get(k) || { ten: x.desc || '(không tên)', d: '', n: 0, lan: 0 };
      o.n += n; o.lan++; if (x.date >= o.d) { o.d = x.date; o.ten = x.desc || o.ten; } noi.set(k, o);
    }
    const topCat = [...cats].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([cat, v]) => ({ cat, v }));
    const topNoi = [...noi.values()].filter(o => o.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
    const lon = L.filter(x => x.type === 'chi' && H.net(x) > 0).sort((a, b) => H.net(b) - H.net(a))[0] || null;
    // Tháng đang chạy chưa hết: không tính vào trung bình và tháng ít nhất
    const tm = today ? today.slice(0, 7) : '', du = co.filter(m => m.ym !== tm), tb = du.length ? Math.round(du.reduce((n, m) => n + m.chi, 0) / du.length) : 0;
    const chiCo = du.filter(m => m.chi > 0), max = chiCo.reduce((a, m) => !a || m.chi > a.chi ? m : a, null), min = chiCo.length > 1 ? chiCo.reduce((a, m) => !a || m.chi < a.chi ? m : a, null) : null;
    return { y, L, months, chi, thu, de: thu - chi, pct: thu > 0 ? Math.round((thu - chi) / thu * 100) : null, inv, soThang: co.length, soDu: du.length, dang: du.length < co.length, tb, max, min, topCat, topNoi, lon, soKhoan: L.filter(x => x.type !== 'chuyen').length };
  };
  function ve(ctx) {
    const { all, ym, S, H, short } = ctx, E = S.E, vnd = S.vnd, cur = +ym.slice(0, 4);
    if (!nam) nam = cur;
    const nams = [...new Set(all.map(x => x.date && +x.date.slice(0, 4)).filter(Boolean))], lo = Math.min(cur, ...nams), hi = Math.max(cur, +ctx.today.slice(0, 4));
    if (nam < lo || nam > hi) nam = cur;
    const r = tinh(all, nam, H, ctx.today), T = m => 'tháng ' + +m.ym.slice(5);
    const nav = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 12px"><button type="button" class="pill" data-bcnam="${nam - 1}"${nam <= lo ? ' disabled style="visibility:hidden"' : ''} aria-label="Năm ${nam - 1}">‹ ${nam - 1}</button><b style="font-size:calc(20px*var(--co))">Năm ${nam}</b><button type="button" class="pill" data-bcnam="${nam + 1}"${nam >= hi ? ' disabled style="visibility:hidden"' : ''} aria-label="Năm ${nam + 1}">${nam + 1} ›</button></div>`;
    if (!r.L.length) return nav + `<p class="empty">Sổ chưa có khoản nào trong năm ${nam}.</p>`;
    const top = Math.max(1, ...r.months.map(m => m.chi)), on = r.max && r.max.ym;
    const bars = `<div class="bars" style="gap:3px;padding:16px 6px 10px" role="img" aria-label="Đã chi từng tháng năm ${nam}: ${E(r.months.filter(m => m.has).map(m => `tháng ${+m.ym.slice(5)} ${vnd(Math.max(0, m.chi))} đồng`).join(', '))}">${r.months.map(m => `<span class="${m.ym === on ? 'on' : ''}"><b class="n">${m.ym === on ? short(m.chi) : ''}</b><i style="height:${Math.max(m.has ? 2 : 0, Math.max(0, m.chi) / top * 100)}%"></i><em>${+m.ym.slice(5)}</em></span>`).join('')}</div>`;
    const kv = (k, v, cls) => `<div class="cell"><span>${k}</span><b class="n${cls ? ' ' + cls : ''}">${v}</b></div>`;
    return nav
      + `<section class="bk"><div class="group">${kv('Tổng thu', vnd(r.thu) + 'đ', 'amt thu')}${kv('Tổng chi', vnd(r.chi) + 'đ')}${kv('Để dành được', (r.de < 0 ? '−' : '') + vnd(Math.abs(r.de)) + 'đ' + (r.pct != null ? ` (${r.pct < 0 ? '−' + -r.pct : r.pct}%)` : ''), r.de < 0 ? 'hot' : 'amt thu')}${r.inv ? kv('Tích sản ròng', (r.inv < 0 ? '−' : '') + vnd(Math.abs(r.inv)) + 'đ') : ''}</div>`
      + `<p class="foot">Chi đã trừ hoàn tiền, không gồm tích sản (vàng, quỹ). Để dành = thu − chi${r.pct == null ? '; chưa có khoản thu nên chưa tính tỷ lệ' : ''}.</p></section>`
      + `<section class="bk"><h3 class="q1">Chi từng tháng</h3>${bars}<p class="foot">${r.soThang} tháng có ghi sổ${r.soDu ? `, trung bình ${vnd(r.tb)}đ mỗi tháng${r.dang ? ' (không tính tháng này, chưa hết tháng)' : ''}` : ''}.${r.max ? ` Nhiều nhất ${T(r.max)}: ${vnd(r.max.chi)}đ.` : ''}${r.min ? ` Ít nhất ${T(r.min)}: ${vnd(r.min.chi)}đ.` : ''}</p></section>`
      + (r.topCat.length ? `<section class="bk"><h3 class="q1">Chi nhiều nhất theo danh mục</h3><div class="group">${r.topCat.map(c => `<button type="button" class="cell" data-bcat="${E(c.cat)}">${S.catIc(c.cat)}<span>${E(c.cat)}<small>${Math.round(c.v / Math.max(1, r.chi) * 100)}% tổng chi · ${vnd(c.v)}đ</small></span><b class="n">${short(c.v)}</b></button>`).join('')}</div></section>` : '')
      + (r.topNoi.length ? `<section class="bk"><h3 class="q1">Chi nhiều nhất theo nơi</h3><div class="group">${r.topNoi.map(o => `<div class="cell"><span>${E(o.ten)}<small>${o.lan} lần · ${vnd(o.n)}đ</small></span><b class="n">${short(o.n)}</b></div>`).join('')}</div></section>` : '')
      + (r.lon ? `<section class="bk"><h3 class="q1">Khoản chi lớn nhất</h3><div class="group"><div class="cell">${S.catIc(r.lon.cat)}<span>${E(r.lon.desc || r.lon.cat)}<small>${+r.lon.date.slice(8)}/${+r.lon.date.slice(5, 7)}/${r.lon.date.slice(0, 4)} · ${E(r.lon.cat)}</small></span><b class="n">${vnd(H.net(r.lon))}</b></div></div></section>` : '')
      + `<p class="foot">${r.soKhoan} khoản thu chi đã ghi trong năm ${nam}.</p>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bcnam]'); if (!b || b.disabled) return;
    nam = +b.dataset.bcnam; const t = document.querySelector('[data-bct="nam"]'); if (t) t.click();
  });
  BC.reg('nam', 'Năm', 10, ve);
  window.BC_NAM = { tinh };
})();
