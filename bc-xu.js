// Tab báo cáo "Xu hướng": 12 tháng gần nhất tính tới tháng đang xem. Cộng như tab Tháng (H.net, H.isThu + H.own).
// Tháng chưa có khoản nào không tính vào trung bình. Màu danh mục luôn đi kèm nhãn chữ.
(function () {
  if (!window.BC) return;
  const MAU = ['oklch(0.62 0.15 255)', 'oklch(0.68 0.15 45)', 'oklch(0.63 0.13 155)', 'oklch(0.6 0.15 320)', 'oklch(0.72 0.13 90)'], KHAC = 'var(--mute)';
  function tinh(all, ym, H, today) {
    const ms = []; for (let i = 11; i >= 0; i--) ms.push(H.addM(ym, -i));
    const rows = ms.map(k => { const A = all.filter(x => x.date && x.date.slice(0, 7) === k), cats = new Map(); for (const x of A) { const n = H.net(x); if (!n) continue; const c = H.isBack(x) ? H.BACK : x.cat || 'Khác'; cats.set(c, (cats.get(c) || 0) + n); } return { ym: k, has: A.length > 0, chi: H.sum(A, H.net), thu: H.sum(A.filter(H.isThu), H.own), cats }; });
    const tong = new Map(); rows.forEach(r => r.cats.forEach((v, c) => tong.set(c, (tong.get(c) || 0) + v)));
    const top = [...tong].filter(([c, v]) => v > 0 && c !== H.BACK).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);
    rows.forEach(r => { r.parts = top.map(c => Math.max(0, r.cats.get(c) || 0)); r.khac = Math.max(0, r.chi - r.parts.reduce((n, v) => n + v, 0)); r.de = r.thu - r.chi; r.pct = r.thu > 0 ? Math.round(r.de / r.thu * 100) : null; });
    // Tháng đang chạy (chưa hết tháng) không tính vào trung bình
    const dang = today && ym === today.slice(0, 7), co = rows.filter(r => r.has), du = co.filter(r => !(dang && r.ym === ym)), tb = L => L.length ? Math.round(L.reduce((n, r) => n + r.chi, 0) / L.length) : null;
    // Tăng đều: 3 tháng có dữ liệu liền nhau cuối cùng (tính tới tháng đang xem), mỗi tháng nhiều hơn tháng trước
    const last = rows.slice(-3), tang = last.length === 3 && last.every(r => r.has) ? [...tong.keys()].filter(c => c !== H.BACK).map(c => ({ cat: c, v: last.map(r => r.cats.get(c) || 0) })).filter(o => o.v[0] > 0 && o.v[1] > o.v[0] && o.v[2] > o.v[1]).sort((a, b) => (b.v[2] - b.v[0]) - (a.v[2] - a.v[0])).slice(0, 3) : [];
    return { rows, top, co: co.length, du: du.length, dang, tb3: tb(du.slice(-3)), n3: Math.min(3, du.length), tb12: tb(du), tang };
  }
  function ve(ctx) {
    const { all, ym, S, H, short } = ctx, E = S.E, vnd = S.vnd, r = tinh(all, ym, H, ctx.today), M = k => 'T' + +k.slice(5);
    if (!r.co) return '<p class="empty">Sổ chưa có khoản nào trong 12 tháng gần đây.</p>';
    const big = Math.max(1, ...r.rows.map(x => Math.max(x.chi, x.thu)));
    // Thu và chi mỗi tháng: hai cột cạnh nhau
    const tc = `<div class="bars" style="gap:3px;padding:16px 6px 10px" role="img" aria-label="${E(r.rows.filter(x => x.has).map(x => `${M(x.ym)}: thu ${vnd(x.thu)}, chi ${vnd(Math.max(0, x.chi))} đồng`).join('; '))}">${r.rows.map(x => `<span${x.ym === ym ? ' class="on"' : ''}><span style="display:flex;flex:1 1 auto;flex-direction:row;gap:1px;align-items:flex-end;width:100%;justify-content:center"><i style="height:${Math.max(x.thu > 0 ? 2 : 0, x.thu / big * 100)}%;background:oklch(0.64 0.13 155);max-width:14px"></i><i style="height:${Math.max(x.chi > 0 ? 2 : 0, Math.max(0, x.chi) / big * 100)}%;max-width:14px;background:oklch(0.66 0.16 40)${x.ym === ym ? '' : ';opacity:.8'}"></i></span><em>${+x.ym.slice(5)}</em></span>`).join('')}</div>`
      + `<p class="foot"><span aria-hidden="true" style="display:inline-block;width:10px;height:10px;border-radius:3px;background:oklch(0.64 0.13 155);vertical-align:-1px"></span> Thu (cột trái) · <span aria-hidden="true" style="display:inline-block;width:10px;height:10px;border-radius:3px;background:oklch(0.66 0.16 40);vertical-align:-1px"></span> Chi (cột phải)</p>`;
    const bang = `<div class="group">${r.rows.filter(x => x.has).slice().reverse().map(x => `<div class="cell"><span>${ctx.mShort(x.ym)}<small>Thu ${vnd(x.thu)}đ · chi ${vnd(Math.max(0, x.chi))}đ</small></span><b class="n ${x.de < 0 ? 'hot' : 'amt thu'}">${x.de < 0 ? '−' : '+'}${short(Math.abs(x.de))}${x.pct != null ? `<small style="display:block;font-weight:400;color:var(--mute)">${x.pct < 0 ? '−' + -x.pct : x.pct}% để dành</small>` : ''}</b></div>`).join('')}</div>`;
    const topChi = Math.max(1, ...r.rows.map(x => Math.max(0, x.chi)));
    const ten = [...r.top, 'Khác'], mau = i => i < r.top.length ? MAU[i] : KHAC;
    const chong = `<div class="bars" style="gap:3px;padding:16px 6px 10px" role="img" aria-label="Chi theo danh mục từng tháng: ${E(r.rows.filter(x => x.has).map(x => M(x.ym) + ' ' + ten.map((c, i) => `${c} ${vnd(i < r.top.length ? x.parts[i] : x.khac)}`).join(', ')).join('; '))}">${r.rows.map(x => `<span${x.ym === ym ? ' class="on"' : ''}><span style="display:flex;flex:0 1 auto;min-height:0;justify-content:flex-start;align-items:stretch;flex-direction:column-reverse;width:100%;max-width:22px;height:${Math.max(0, x.chi) / topChi * 100}%;border-radius:6px 6px 3px 3px;overflow:hidden;gap:1px">${[...x.parts, x.khac].map((v, i) => v > 0 ? `<i style="flex:${v} 1 0;min-height:1px;background:${mau(i)};border-radius:0;max-width:none"></i>` : '').join('')}</span><em>${+x.ym.slice(5)}</em></span>`).join('')}</div>`;
    const tong = i => r.rows.reduce((n, x) => n + (i < r.top.length ? x.parts[i] : x.khac), 0);
    const chu = `<div class="group">${ten.map((c, i) => { const v = tong(i); return v > 0 ? `<button type="button" class="cell"${c === 'Khác' && i === r.top.length ? '' : ` data-bcat="${E(c)}"`}><i aria-hidden="true" style="width:14px;height:14px;border-radius:4px;flex:none;background:${mau(i)}"></i><span>${E(c === 'Khác' && i === r.top.length ? 'Các danh mục khác' : c)}<small>Trung bình ${vnd(Math.round(v / r.co))}đ mỗi tháng</small></span><b class="n">${short(v)}</b></button>` : ''; }).join('')}</div>`;
    return `<section class="bk"><h3 class="q1">Thu và chi 12 tháng</h3>${tc}<div class="group"><div class="cell"><span>Chi TB ${r.n3} tháng gần nhất</span><b class="n">${r.tb3 == null ? '—' : vnd(r.tb3) + 'đ'}</b></div><div class="cell"><span>Chi TB ${r.du} tháng có ghi sổ</span><b class="n">${r.tb12 == null ? '—' : vnd(r.tb12) + 'đ'}</b></div></div><p class="foot">Không tính tháng chưa có khoản nào${r.dang ? ' và tháng này (chưa hết tháng)' : ''}. Chi đã trừ hoàn tiền, không gồm tích sản.</p></section>`
      + (r.tang.length ? `<section class="bk"><h3 class="q1">Tăng đều 3 tháng liền</h3><div class="group">${r.tang.map(o => `<button type="button" class="cell" data-bcat="${E(o.cat)}">${S.catIc(o.cat)}<span>${E(o.cat)}<small>${o.v.map(v => short(v)).join(' → ')}</small></span><b class="n hot">+${short(o.v[2] - o.v[0])}</b></button>`).join('')}</div><p class="foot">Chỉ để bạn để ý, không phải lúc nào tăng cũng là xấu.</p></section>` : '')
      + `<section class="bk"><h3 class="q1">Chi theo danh mục</h3>${chong}${chu}</section>`
      + `<section class="bk"><h3 class="q1">Để dành từng tháng</h3>${bang}<p class="foot">Để dành = thu − chi trong tháng. Tỷ lệ tính trên tổng thu.</p></section>`;
  }
  BC.reg('xu', 'Xu hướng', 20, ve);
  window.BC_XU = { tinh };
})();
