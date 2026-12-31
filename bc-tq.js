// Tab báo cáo "Thói quen": chi theo thứ trong tuần, đầu / giữa / cuối tháng, khoản nhỏ lặt vặt, ngày không chi, ngày chi nhiều nhất.
// Kỳ chọn chung với tab Nơi chi & thẻ (window.BCKY). "Đã chi" cộng như tab Tháng: BAO.h.net.
(function () {
  if (!window.BC) return;
  // ----- kỳ dùng chung (bc-noi.js và bc-tq.js đều có, ai nạp trước thì tạo) -----
  if (!window.BCKY) {
    let k = 1; try { k = +localStorage.getItem('sothuchi.bc.ky') || 1; } catch (e) { }
    window.BCKY = {
      get: () => [1, 3, 12].includes(k) ? k : 1,
      set(n) { k = n; try { localStorage.setItem('sothuchi.bc.ky', String(n)); } catch (e) { } },
      // { from, to, days, k, label } ; tháng đang chạy thì tính tới hôm nay
      range(ctx) {
        const H = ctx.H, n = this.get(), from = H.addM(ctx.ym, -(n - 1)) + '-01', end = H.endOf(ctx.ym), to = end > ctx.today ? ctx.today : end;
        const days = Math.max(1, H.num(to) - H.num(from) + 1), label = n === 1 ? ctx.mShort(ctx.ym) : `${n} tháng tới ${ctx.mShort(ctx.ym).toLowerCase()}`;
        return { from, to, days, k: n, label };
      },
      seg(ctx) { const n = this.get(), r = this.range(ctx); return `<div class="seg bcky" role="group" aria-label="Kỳ báo cáo" style="margin:0 0 6px">${[[1, 'Tháng này'], [3, '3 tháng'], [12, '12 tháng']].map(([v, l]) => `<button type="button" class="${v === n ? 'on' : ''}" aria-pressed="${v === n}" data-bcky="${v}">${l}</button>`).join('')}</div><p class="foot" style="margin:0 4px 4px">${ctx.S.E(r.label)}: ${dmy(r.from)} đến ${dmy(r.to)}</p>`; },
    };
    const dmy = d => +d.slice(8) + '/' + +d.slice(5, 7) + (d.slice(0, 4) === new Date().getFullYear() + '' ? '' : '/' + d.slice(0, 4));
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-bcky]'); if (!b) return;
      window.BCKY.set(+b.dataset.bcky); const t = document.querySelector('[data-bct].on'); if (t) t.click();
    });
  }
  const pct = (a, b) => b > 0 ? Math.round(a * 100 / b) : 0;
  const THU = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'], NGAN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], LAT = 100000;
  const dmy = d => +d.slice(8) + '/' + +d.slice(5, 7);

  function ve(ctx) {
    const { S, H } = ctx, E = S.E, vnd = S.vnd, r = BCKY.range(ctx);
    const chi = ctx.all.filter(x => x.date && x.date >= r.from && x.date <= r.to && x.type === 'chi' && H.net(x) > 0), tong = H.sum(chi, H.net);
    let h = BCKY.seg(ctx);
    if (!tong) return h + '<p class="empty">Kỳ này chưa có khoản chi nào.</p>';
    const ngay = new Map(); for (const x of chi) ngay.set(x.date, (ngay.get(x.date) || 0) + H.net(x));
    const d0 = H.num(r.from), all = []; for (let i = 0; i < r.days; i++) all.push(H.iso(d0 + i));
    const wd = d => new Date(d + 'T00:00:00Z').getUTCDay();

    // Thứ trong tuần: trung bình mỗi thứ = tổng chi các ngày thứ đó / số ngày thứ đó trong kỳ
    const sumW = Array(7).fill(0), cntW = Array(7).fill(0); for (const d of all) { const w = wd(d); cntW[w]++; sumW[w] += ngay.get(d) || 0; }
    const avgW = sumW.map((s, i) => cntW[i] ? Math.round(s / cntW[i]) : 0), ord = [1, 2, 3, 4, 5, 6, 0], maxW = Math.max(1, ...avgW), best = ord.reduce((b, i) => avgW[i] > avgW[b] ? i : b, 1);
    const thuong = Math.round((H.sum([1, 2, 3, 4, 5], i => sumW[i])) / Math.max(1, H.sum([1, 2, 3, 4, 5], i => cntW[i]))), cuoi = Math.round((sumW[6] + sumW[0]) / Math.max(1, cntW[6] + cntW[0]));
    h += `<section class="bk"><h3 class="q1">Chi theo thứ trong tuần</h3><div class="bars" role="img" aria-label="Trung bình mỗi ngày: ${E(ord.map(i => `${THU[i]} ${vnd(avgW[i])} đồng`).join(', '))}">`
      + ord.map(i => `<span class="${i === best ? 'on' : ''}"><b>${ctx.short(avgW[i])}</b><i style="height:${Math.round(avgW[i] / maxW * 100)}%"></i><em>${NGAN[i]}</em></span>`).join('') + '</div>'
      + `<p class="foot">${THU[best]} chi nhiều nhất, trung bình ${vnd(avgW[best])}đ mỗi ngày. Ngày thường ${vnd(thuong)}đ, cuối tuần ${vnd(cuoi)}đ mỗi ngày.</p></section>`;

    // Đầu, giữa, cuối tháng
    const P = [['Đầu tháng', 'ngày 1 đến 10', d => +d.slice(8) <= 10], ['Giữa tháng', 'ngày 11 đến 20', d => +d.slice(8) > 10 && +d.slice(8) <= 20], ['Cuối tháng', 'từ ngày 21', d => +d.slice(8) > 20]].map(([t, s, f]) => { const ds = all.filter(f), v = H.sum(ds, d => ngay.get(d) || 0); return { t, s, v, n: ds.length, a: ds.length ? Math.round(v / ds.length) : 0 }; });
    const maxA = Math.max(1, ...P.map(p => p.a)), bigP = P.reduce((b, p) => p.a > b.a ? p : b, P[0]);
    h += `<section class="bk"><h3 class="q1">Đầu, giữa hay cuối tháng</h3><div class="group" role="img" aria-label="${E(P.map(p => `${p.t}: ${vnd(p.v)} đồng, trung bình ${vnd(p.a)} đồng mỗi ngày`).join('; '))}">`
      + P.map(p => `<div class="cell"><span style="flex:1 1 4em;min-width:0">${p.t}<small>${p.s}, ${p.n ? `~${ctx.short(p.a)}/ngày` : 'chưa tới'}</small><span aria-hidden="true" style="display:block;height:6px;border-radius:3px;background:var(--fill);margin-top:6px;overflow:hidden"><i style="display:block;height:100%;width:${(p.a / maxA * 100).toFixed(1)}%;background:var(--acc);border-radius:3px"></i></span></span><span class="rt"><b class="n">${vnd(p.v)}</b><small>${pct(p.v, tong)}%</small></span></div>`).join('') + '</div>'
      + `<p class="foot">${bigP.t} tiêu mạnh nhất tính theo mỗi ngày.</p></section>`;

    // Khoản nhỏ lặt vặt
    const nho = chi.filter(x => H.net(x) < LAT), nt = H.sum(nho, H.net), g = new Map();
    for (const x of nho) { const k = H.key(x) || H.words(x.desc) || '(không tên)', o = g.get(k) || { d: x.desc, n: 0, v: 0, c: x.cat }; o.n++; o.v += H.net(x); if (x.desc) o.d = x.desc; g.set(k, o); }
    const tn = [...g.values()].sort((a, b) => b.v - a.v).slice(0, 5);
    h += `<section class="bk"><h3 class="q1">Khoản nhỏ lặt vặt (dưới ${vnd(LAT)}đ)</h3>` + (nho.length ? `<div class="group"><div class="cell"><span style="flex:1 1 4em;min-width:0">${nho.length} lần<small>Trung bình ${vnd(Math.round(nt / nho.length))}đ mỗi lần, ${(nho.length / r.days).toFixed(1).replace('.', ',')} lần mỗi ngày</small></span><span class="rt"><b class="n">${vnd(nt)}</b><small>${pct(nt, tong)}% số đã chi</small></span></div>`
      + tn.map(o => `<button type="button" class="cell" data-bcat="${E(o.c)}">${S.catIc(o.c)}<span style="flex:1 1 4em;min-width:0">${E(o.d)}<small>${o.n} lần</small></span><span class="rt"><b class="n">${vnd(o.v)}</b></span></button>`).join('') + '</div><p class="foot">Mỗi khoản nhỏ, cộng lại thành một khoản đáng kể.</p>' : '<p class="foot">Kỳ này không có khoản nào dưới mức này.</p>') + '</section>';

    // Ngày
    const khong = all.filter(d => !ngay.has(d)).length, top = [...ngay].sort((a, b) => b[1] - a[1])[0], rong = H.sum(ctx.all.filter(x => x.date && x.date >= r.from && x.date <= r.to), H.net), tb = Math.round(rong / r.days);
    const topX = chi.filter(x => x.date === top[0]).sort((a, b) => H.net(b) - H.net(a)).slice(0, 2).map(x => E(x.desc)).join(', ');
    h += `<section class="bk"><h3 class="q1">Theo ngày</h3><div class="group">`
      + `<div class="cell"><span style="flex:1 1 4em;min-width:0">Trung bình mỗi ngày<small>${vnd(rong)}đ trong ${r.days} ngày, đã trừ hoàn tiền</small></span><span class="rt"><b class="n">${vnd(tb)}</b></span></div>`
      + `<div class="cell"><span style="flex:1 1 4em;min-width:0">Ngày không chi gì<small>${pct(khong, r.days)}% số ngày</small></span><span class="rt"><b class="n">${khong} ngày</b></span></div>`
      + `<div class="cell"><span style="flex:1 1 4em;min-width:0">Ngày chi nhiều nhất: ${THU[wd(top[0])].toLowerCase()} ${dmy(top[0])}<small>${topX}</small></span><span class="rt"><b class="n">${vnd(top[1])}</b></span></div></div></section>`;
    return h;
  }
  BC.reg('tq', 'Thói quen', 40, ve);
})();
