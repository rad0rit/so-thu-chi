// Tab báo cáo "Nơi chi & thẻ": top nơi chi, chi theo nguồn tiền / thẻ, online với tại quán, hoàn tiền theo thẻ.
// Kỳ chọn chung với tab Thói quen (window.BCKY): tháng đang xem, 3 tháng hoặc 12 tháng kết thúc ở tháng đang xem.
// "Đã chi" cộng như tab Tháng: BAO.h.net (đã trừ phần của người khác trong khoản nhóm, không gồm tích sản).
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
  const bar = (p, c) => `<span aria-hidden="true" style="display:block;height:6px;border-radius:3px;background:var(--fill);margin-top:6px;overflow:hidden"><i style="display:block;height:100%;width:${Math.max(0, Math.min(100, p)).toFixed(1)}%;background:${c || 'var(--acc)'};border-radius:3px"></i></span>`;
  const pct = (a, b) => b > 0 ? Math.round(a * 100 / b) : 0;

  function ve(ctx) {
    const { S, H } = ctx, E = S.E, vnd = S.vnd, r = BCKY.range(ctx);
    const L = ctx.all.filter(x => x.date && x.date >= r.from && x.date <= r.to);
    const chi = L.filter(x => x.type === 'chi' && H.net(x) > 0), tong = H.sum(chi, H.net);
    let h = BCKY.seg(ctx);
    if (!tong) return h + '<p class="empty">Kỳ này chưa có khoản chi nào.</p>';
    const ten = id => { const s = ctx.srcs.find(o => o.id === id); return s ? s.name : 'Chưa rõ nguồn'; }, laThe = id => { const s = ctx.srcs.find(o => o.id === id); return !!s && s.kind === 'the'; };
    const nhom = (A, f) => { const g = new Map(); for (const x of A) { const k = f(x); const o = g.get(k) || { k, tot: 0, n: 0, last: x, cats: new Map() }; o.tot += H.net(x); o.n++; if (x.date >= o.last.date) o.last = x; o.cats.set(x.cat, (o.cats.get(x.cat) || 0) + H.net(x)); g.set(k, o); } return [...g.values()].sort((a, b) => b.tot - a.tot); };
    const catOf = o => [...o.cats].sort((a, b) => b[1] - a[1])[0][0], noi = x => H.key(x) || H.words(x.desc) || '(không tên)';

    // Top nơi chi
    const top = nhom(chi, noi), t10 = top.slice(0, 10);
    const backT = H.sum(L.filter(H.isBack), H.own), rong = H.sum(L, H.net);
    h += `<section class="bk"><h3 class="q1">Chi nhiều nhất ở đâu</h3><p class="foot">Đã chi ${vnd(rong)}đ${backT ? ` (đã trừ ${vnd(backT)}đ hoàn tiền)` : ''}, cộng như tab Tháng. Phần trăm dưới đây tính trên ${vnd(tong)}đ đã quẹt ở ${top.length} nơi, 10 nơi đầu chiếm ${pct(H.sum(t10, o => o.tot), tong)}%.</p><div class="group">`
      + t10.map(o => { const c = catOf(o); return `<button type="button" class="cell" data-bcat="${E(c)}" aria-label="${E((o.last.desc || o.k) + ', ' + c + ', ' + vnd(o.tot) + ' đồng, ' + o.n + ' lần')}">${S.catIc(c)}<span style="flex:1 1 4em;min-width:0">${E(o.last.desc || o.k)}<small>${o.n} lần, mỗi lần ~${ctx.short(Math.round(o.tot / o.n))}</small></span><span class="rt"><b class="n">${vnd(o.tot)}</b><small>${pct(o.tot, tong)}%</small></span></button>`; }).join('') + '</div></section>';

    // Theo nguồn tiền / thẻ
    const ng = nhom(chi, x => x.src || '');
    h += `<section class="bk"><h3 class="q1">Chi bằng nguồn tiền nào</h3><div class="group" role="img" aria-label="${E(ng.map(o => `${ten(o.k)}: ${vnd(o.tot)} đồng, ${pct(o.tot, tong)}%`).join('; '))}">`
      + ng.map(o => `<div class="cell"><span style="flex:1 1 4em;min-width:0">${E(ten(o.k))}${laThe(o.k) ? ' <small style="display:inline;color:var(--mute)">· thẻ</small>' : ''}${bar(pct(o.tot, tong))}<small>${o.n} khoản</small></span><span class="rt"><b class="n">${vnd(o.tot)}</b><small>${pct(o.tot, tong)}%</small></span></div>`).join('') + '</div>';
    const theTot = H.sum(ng.filter(o => laThe(o.k)), o => o.tot);
    h += `<p class="foot">Quẹt thẻ tín dụng ${vnd(theTot)}đ, ${pct(theTot, tong)}% số đã chi.</p></section>`;

    // Online với tại quán
    const isOnl = x => window.THE && THE.online ? THE.online(x) : x.onl === 'y';
    const on = chi.filter(isOnl), onT = H.sum(on, H.net), offT = tong - onT, topOn = nhom(on, noi).slice(0, 5);
    h += `<section class="bk"><h3 class="q1">Online hay tại quán</h3><div class="group" role="img" aria-label="Online ${vnd(onT)} đồng, ${pct(onT, tong)}%; tại quán ${vnd(offT)} đồng, ${100 - pct(onT, tong)}%">`
      + `<div class="cell"><span style="flex:1 1 4em;min-width:0">Mua online${bar(pct(onT, tong))}<small>${on.length} khoản</small></span><span class="rt"><b class="n">${vnd(onT)}</b><small>${pct(onT, tong)}%</small></span></div>`
      + `<div class="cell"><span style="flex:1 1 4em;min-width:0">Tại quán, cửa hàng${bar(100 - pct(onT, tong), 'var(--mute)')}<small>${chi.length - on.length} khoản</small></span><span class="rt"><b class="n">${vnd(offT)}</b><small>${100 - pct(onT, tong)}%</small></span></div></div>`;
    if (topOn.length) h += `<p class="foot">Online nhiều nhất: ${topOn.map(o => `${E(o.last.desc || o.k)} ${vnd(o.tot)}đ`).join(', ')}.</p>`;
    h += '<p class="foot">Online đoán theo tên nơi bán, hoặc theo công tắc "Mua online" khi ghi khoản.</p></section>';

    // Hoàn tiền nhận được
    const back = L.filter(H.isBack), bt = new Map(); for (const x of back) bt.set(x.src || '', (bt.get(x.src || '') || 0) + H.own(x));
    const bl = [...bt].sort((a, b) => b[1] - a[1]), btot = H.sum(bl, o => o[1]);
    h += `<section class="bk"><h3 class="q1">Hoàn tiền nhận được</h3>` + (bl.length ? `<div class="group">${bl.map(([k, v]) => `<div class="cell"><span style="flex:1 1 4em;min-width:0">${E(ten(k))}<small>${back.filter(x => (x.src || '') === k).length} lần</small></span><span class="rt"><b class="n">+${vnd(v)}</b></span></div>`).join('')}</div><p class="foot">Tổng ${vnd(btot)}đ, bằng ${(btot * 100 / tong).toFixed(1).replace('.', ',')}% số đã quẹt. Đã trừ vào số đã chi ở đầu trang.</p>` : '<p class="foot">Kỳ này chưa ghi khoản hoàn tiền nào.</p>') + '</section>';
    return h;
  }
  BC.reg('noi', 'Nơi chi & thẻ', 30, ve);
})();
