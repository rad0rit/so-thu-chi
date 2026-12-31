// Tab báo cáo "Ngân sách": đề xuất ngân sách tháng từ thu chi các tháng trước, lưu trên máy này, theo dõi tiến độ tháng đang chạy.
// Đề xuất: lấy 3 đến 6 tháng đủ gần nhất (bỏ tháng đang chạy, bỏ tháng đầu nếu sổ bắt đầu giữa tháng). Mỗi danh mục: trung vị chi tháng,
// làm tròn lên 10.000đ, không thấp hơn tổng khoản lặp hằng tháng của danh mục đó. Danh mục có trong ít hơn nửa số tháng gộp vào "Dự phòng".
// Chi ở đây là chi gộp theo danh mục (phần của tôi với khoản nhóm), không trừ hoàn tiền, không gồm tích sản.
(function () {
  const BC = window.BC; if (!BC) return;
  const KEY = 'sothuchi.ngansach', DP = 'Dự phòng', BUOC = 10000, CAT = 0.15;
  const pad = n => String(n).padStart(2, '0');
  const addM = (m, n) => { const k = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(k / 12)}-${pad(k % 12 + 1)}`; };
  const soNgay = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
  const len = n => Math.ceil(Math.max(0, n) / BUOC) * BUOC;
  const trungVi = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : Math.round((s[i - 1] + s[i]) / 2); };
  const docNS = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const ghiNS = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } };
  // Chi gộp theo danh mục của một tháng (khoản trả góp: theo phần góp, sổ đã tách sẵn khi có gop thì bỏ để khỏi tính cả món)
  function chiThang(all, H, m, den) { const g = new Map(); for (const x of all) if (x.date && x.date.slice(0, 7) === m && (!den || x.date <= den) && x.type === 'chi' && !H.isInv(x)) g.set(x.cat, (g.get(x.cat) || 0) + H.own(x)); return g; }
  const thuThang = (all, H, m) => all.reduce((n, x) => n + (x.date && x.date.slice(0, 7) === m && H.isThu(x) ? H.own(x) : 0), 0);

  // Các tháng dùng để tính: đủ tháng, có khoản, trước tháng đang chạy; tối đa 6
  function thangDung(all, today) {
    const now = today.slice(0, 7), first = all.reduce((m, x) => x.date && x.date < m ? x.date : m, '9999-12-31');
    if (first === '9999-12-31') return [];
    const bo = first.slice(8) !== '01' ? first.slice(0, 7) : '', co = new Set(all.map(x => x.date && x.date.slice(0, 7)));
    const out = []; for (let m = addM(now, -1); m >= first.slice(0, 7) && out.length < 6; m = addM(m, -1)) if (m !== bo && co.has(m)) out.push(m);
    return out; // mới nhất trước
  }

  // Đề xuất: { thang: [...], dong: [{ cat, de, tb, truoc, lap }], du: dự phòng, tong, thu, deDanh, pct, giam: { cat, bot } | null, it }
  function deXuat(all, today, H, rep) {
    const ms = thangDung(all, today); if (ms.length < 2) return { thang: ms, it: true };
    const per = ms.map(m => chiThang(all, H, m)), cats = new Set(); per.forEach(g => g.forEach((v, k) => v > 0 && cats.add(k)));
    const lap = new Map(); for (const r of rep || []) { const x = r.x; if (x && x.type === 'chi' && !H.isInv(x)) lap.set(x.cat, (lap.get(x.cat) || 0) + H.own(x)); }
    const dong = []; let du = 0;
    for (const c of cats) {
      const v = per.map(g => Math.max(0, g.get(c) || 0)), n = v.filter(a => a > 0).length, tb = Math.round(v.reduce((a, b) => a + b, 0) / v.length), lp = lap.get(c) || 0;
      if (n * 2 < ms.length && !lp) { du += tb; continue; }
      dong.push({ cat: c, de: Math.max(len(trungVi(v)), len(lp)), tb, truoc: v[0], lap: lp });
    }
    dong.sort((a, b) => b.de - a.de);
    du = len(du);
    const tong = dong.reduce((n, d) => n + d.de, 0) + du, thus = ms.map(m => thuThang(all, H, m)), thu = Math.round(thus.reduce((a, b) => a + b, 0) / ms.length);
    const deDanh = thu - tong, pct = thu > 0 ? Math.round(deDanh * 100 / thu) : null;
    // Chi vượt thu: gợi ý giảm danh mục lớn nhất không có khoản lặp, 15%
    let giam = null; if (thu > 0 && deDanh < 0) { const d = dong.find(x => !x.lap); if (d) giam = { cat: d.cat, bot: len(d.de * CAT) }; }
    return { thang: ms, dong, du, tong, thu, deDanh, pct, giam, it: ms.length < 3 };
  }
  // Tiến độ tháng m với ngân sách b: { dong: [{ cat, ns, da, con, pct }], tong, da, du: phần chi ngoài các danh mục có ngân sách, ngay, du bao }
  function tienDo(all, today, H, m, b) {
    const g = chiThang(all, H, m, today), cats = Object.keys(b).filter(k => k !== DP), dong = cats.map(c => { const ns = +b[c] || 0, da = Math.max(0, Math.round(g.get(c) || 0)); return { cat: c, ns, da, con: ns - da, pct: ns ? Math.round(da * 100 / ns) : (da ? 1000 : 0) }; });
    let ngoai = 0; g.forEach((v, k) => { if (!cats.includes(k)) ngoai += Math.max(0, v); }); ngoai = Math.round(ngoai);
    const nsDp = +b[DP] || 0; if (nsDp || ngoai) dong.push({ cat: DP, ns: nsDp, da: ngoai, con: nsDp - ngoai, pct: nsDp ? Math.round(ngoai * 100 / nsDp) : (ngoai ? 1000 : 0), dp: true });
    const tong = dong.reduce((n, d) => n + d.ns, 0), da = dong.reduce((n, d) => n + d.da, 0);
    const cur = m === today.slice(0, 7), ngay = cur ? +today.slice(8, 10) : soNgay(m), N = soNgay(m);
    const doan = cur && ngay >= 7 && ngay < N ? Math.round(da / ngay * N) : null;
    dong.sort((a, b) => b.pct - a.pct);
    return { dong, tong, da, ngay, N, doan };
  }

  // ----- vẽ -----
  const st = { sau: false, lai: false };
  let last = null;
  const mau = p => p > 100 ? 'var(--am)' : p >= 80 ? 'var(--canh-bao)' : 'var(--duong)';
  function ve(ctx) {
    last = ctx; const { all, today, H, S } = ctx, E = S.E, vnd = S.vnd, now = today.slice(0, 7), ns = docNS(), co = ns[now];
    const ten = m => ctx.mShort(m).toLowerCase();
    let h = '';
    if (co && !st.lai) {
      const t = tienDo(all, today, H, now, co), over = t.dong.filter(d => d.pct > 100), gan = t.dong.filter(d => d.pct >= 80 && d.pct <= 100);
      const pTong = t.tong ? Math.round(t.da * 100 / t.tong) : 0;
      h += `<section class="bk"><h3 class="q1">Tiến độ ${E(ten(now))}</h3><div class="group"><div class="cell" style="display:block"><span style="display:flex;justify-content:space-between;gap:8px;color:var(--ink);font-size:calc(16px*var(--co))"><b>Đã chi ${vnd(t.da)}đ</b><b class="n">/ ${vnd(t.tong)}đ</b></span>${bar(pTong)}<small style="display:block;margin-top:6px;color:var(--mute)">${t.da <= t.tong ? `Còn ${vnd(t.tong - t.da)}đ cho ${t.N - t.ngay + (now === today.slice(0, 7) ? 1 : 0)} ngày còn lại` : `Vượt ${vnd(t.da - t.tong)}đ`}${t.doan != null ? `. Theo nhịp chi hiện tại, cuối tháng khoảng ${vnd(t.doan)}đ${t.doan > t.tong ? ', <b style="color:var(--am)">sẽ vượt</b>' : ''}` : t.ngay < 7 ? '. Qua ngày 7 sổ sẽ đoán số cuối tháng.' : ''}</small></div></div>`;
      if (over.length || gan.length) h += `<p class="foot" role="status">${over.length ? `Đã vượt: ${over.map(d => E(d.cat)).join(', ')}. ` : ''}${gan.length ? `Sắp hết (từ 80%): ${gan.map(d => E(d.cat)).join(', ')}.` : ''}</p>`;
      h += `<div class="group">${t.dong.map(d => `<button type="button" class="cell" data-bcat="${E(d.cat)}" style="display:block;text-align:start" aria-label="${E(d.cat)}: đã chi ${vnd(d.da)} trên ${vnd(d.ns)} đồng, ${d.con >= 0 ? 'còn ' + vnd(d.con) : 'vượt ' + vnd(-d.con)} đồng"><span style="display:flex;align-items:center;gap:10px;color:var(--ink);font-size:calc(15px*var(--co))">${d.dp ? '' : S.catIc(d.cat)}<span style="flex:1;min-width:0;overflow-wrap:anywhere">${E(d.cat)}</span><b class="n" style="white-space:nowrap">${vnd(d.da)}<small style="color:var(--mute);font-weight:400"> / ${vnd(d.ns)}</small></b></span>${bar(d.pct)}<small style="display:block;margin-top:4px;color:${d.pct > 100 ? 'var(--am)' : d.pct >= 80 ? 'var(--canh-bao)' : 'var(--mute)'}">${d.con >= 0 ? `Còn ${vnd(d.con)}đ` : `Vượt ${vnd(-d.con)}đ`}${d.ns ? ` · ${d.pct}%` : ' · chưa đặt mức'}${d.dp ? ' · các danh mục chưa đặt mức' : ''}</small></button>`).join('')}</div>`;
      h += `<div class="pair" style="margin:14px 0 6px"><button type="button" class="btn soft" data-bcns-lai>Đề xuất lại tháng này</button><button type="button" class="btn soft" data-bcns-xoa>Bỏ ngân sách</button></div></section>`;
      h += st.sau ? deXuatHtml(ctx, addM(now, 1), ns[addM(now, 1)]) : `<button type="button" class="btn quiet" style="width:100%;margin-top:8px" data-bcns-sau>Xem đề xuất ${E(ten(addM(now, 1)))}</button>`;
      return h + note();
    }
    return deXuatHtml(ctx, now, co) + (st.lai ? '<button type="button" class="btn quiet" style="width:100%;margin-top:8px" data-bcns-huy>Thôi, giữ ngân sách đang dùng</button>' : '') + note();
  }
  const note = () => '<p class="foot">Ngân sách chỉ lưu trên máy này, không vào bản sao. Chi tính theo danh mục, chưa trừ hoàn tiền, không gồm tích sản.</p>';
  const bar = p => `<span aria-hidden="true" style="display:block;height:8px;border-radius:4px;background:var(--fill);margin-top:8px;overflow:hidden"><i style="display:block;height:100%;width:${Math.max(p ? 2 : 0, Math.min(100, p))}%;background:${mau(p)};border-radius:4px"></i></span>`;
  function deXuatHtml(ctx, m, cu) {
    const { all, today, H, S } = ctx, E = S.E, vnd = S.vnd, r = deXuat(all, today, H, window.BAO && BAO.repeats ? BAO.repeats(all, today, []) : []);
    const ten = x => ctx.mShort(x).toLowerCase();
    if (r.thang.length < 2) return `<section class="bk"><h3 class="q1">Đề xuất ngân sách ${E(ten(m))}</h3><p class="empty">Cần ít nhất 2 tháng đủ trong sổ để đề xuất. Sổ hiện có ${r.thang.length} tháng đủ (không tính tháng đang chạy và tháng bắt đầu ghi giữa chừng).</p></section>`;
    const val = c => cu && Number.isFinite(+cu[c]) ? +cu[c] : null, xu = (a, b) => !b ? '' : a > b ? ` · đề xuất <span style="color:var(--am)">cao hơn ${vnd(a - b)}</span>` : a < b ? ` · đề xuất <span style="color:var(--duong)">thấp hơn ${vnd(b - a)}</span>` : '';
    const tuT = ten(r.thang[r.thang.length - 1]), denT = ten(r.thang[0]);
    let h = `<section class="bk"><h3 class="q1">Đề xuất ngân sách ${E(ten(m))}</h3><p class="foot" style="margin:-4px 0 12px">Từ ${r.thang.length} tháng (${E(tuT)} đến ${E(denT)})${r.it ? ', ít dữ liệu nên chỉ để tham khảo' : ''}: mỗi danh mục lấy mức giữa (trung vị), làm tròn lên 10.000đ, không thấp hơn khoản lặp hằng tháng.</p>`;
    h += `<div class="group"><div class="cell" style="display:block"><span style="display:flex;justify-content:space-between;gap:8px;color:var(--ink);font-size:calc(16px*var(--co))"><b>Tổng đề xuất</b><b class="n" id="bcnsT">${vnd(r.tong)}đ</b></span><small style="display:block;margin-top:4px;color:var(--mute)">${r.thu > 0 ? `Thu trung bình ${vnd(r.thu)}đ/tháng → ${r.deDanh >= 0 ? `để dành dự kiến <b style="color:var(--duong)">${vnd(r.deDanh)}đ (${r.pct}%)</b>` : `<b style="color:var(--am)">chi vượt thu ${vnd(-r.deDanh)}đ</b>`}` : 'Sổ chưa có khoản thu để so.'}</small></div></div>`;
    if (r.giam) h += `<p class="foot" role="note">Gợi ý: giảm ${E(r.giam.cat)} khoảng 15% (bớt ${vnd(r.giam.bot)}đ) vì đây là danh mục lớn nhất không phải khoản lặp cố định, dễ điều chỉnh nhất. <button type="button" class="link" data-bcns-giam="${E(r.giam.cat)}" data-bot="${r.giam.bot}">Áp vào bảng</button></p>`;
    const row = (cat, de, tb, truoc, lap, dp) => { const v = val(cat), id = 'bcns-' + Math.abs([...cat].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7)); return `<div class="cell" style="display:block"><span style="display:flex;align-items:center;gap:10px;color:var(--ink);font-size:calc(15px*var(--co))">${dp ? '' : S.catIc(cat)}<label for="${id}" style="flex:1;min-width:0;overflow-wrap:anywhere">${E(cat)}</label><input id="${id}" data-bcns-v="${E(cat)}" inputmode="numeric" autocomplete="off" value="${vnd(v != null ? v : de)}" aria-label="Ngân sách ${E(cat)}, đồng" style="width:118px;flex:none;height:40px;border-radius:10px;border:1px solid var(--vien);background:var(--bg);color:var(--ink);text-align:right;padding:0 10px;font:inherit;font-variant-numeric:tabular-nums"></span><small style="display:block;margin-top:4px;color:var(--mute)">${dp ? 'Gộp các danh mục ít khi chi, trung bình ' + vnd(tb) + 'đ/tháng' : `Trung bình ${vnd(tb)}đ · ${E(ten(r.thang[0]))} ${vnd(truoc)}đ${xu(de, tb)}${lap ? ` · có khoản lặp ${vnd(lap)}đ` : ''}`}</small></div>`; };
    h += `<div class="group" style="margin-top:12px">${r.dong.map(d => row(d.cat, d.de, d.tb, d.truoc, d.lap)).join('')}${row(DP, r.du, r.du, 0, 0, true)}</div>`;
    h += `<button type="button" class="btn wide" style="width:100%;margin-top:14px" data-bcns-dung="${m}">${cu ? 'Lưu ngân sách' : 'Dùng ngân sách này'} cho ${E(ten(m))}</button></section>`;
    return h;
  }

  function veLai() { const b = document.querySelector('[data-bct="ns"]'); if (b) b.click(); }
  function tongLai() { const t = document.getElementById('bcnsT'), S = window.SO; if (!t || !S) return; let n = 0; document.querySelectorAll('[data-bcns-v]').forEach(i => { const v = S.money(i.value); if (typeof v === 'number') n += v; }); t.textContent = S.vnd(n) + 'đ'; }
  document.addEventListener('click', e => {
    const q = s => e.target.closest(s), S = window.SO; if (!S || !q('#bao')) return;
    const d = q('[data-bcns-dung]');
    if (d) {
      const m = d.dataset.bcnsDung, b = {}; let bad = '';
      document.querySelectorAll('[data-bcns-v]').forEach(i => { const v = i.value.trim() === '' || /^0+$/.test(i.value.replace(/\D/g, '')) ? 0 : S.money(i.value); if (typeof v !== 'number') bad = bad || i.dataset.bcnsV; else b[i.dataset.bcnsV] = Math.round(v); });
      if (bad) { S.toast(`Số của ${bad} chưa đúng.`); return; }
      const ns = docNS(); ns[m] = b; if (!ghiNS(ns)) return S.toast('Máy hết chỗ lưu nên chưa lưu được ngân sách.');
      st.lai = false; st.sau = false; S.toast('Đã lưu ngân sách ' + (last ? last.mShort(m).toLowerCase() : '') + '.'); return veLai();
    }
    if (q('[data-bcns-sau]')) { st.sau = true; return veLai(); }
    if (q('[data-bcns-lai]')) { st.lai = true; return veLai(); }
    if (q('[data-bcns-huy]')) { st.lai = false; return veLai(); }
    if (q('[data-bcns-xoa]')) { if (!confirm('Bỏ ngân sách tháng này?')) return; const ns = docNS(), m = (last ? last.today : S.today()).slice(0, 7); delete ns[m]; ghiNS(ns); st.lai = false; return veLai(); }
    const g = q('[data-bcns-giam]');
    if (g) { const i = [...document.querySelectorAll('[data-bcns-v]')].find(x => x.dataset.bcnsV === g.dataset.bcnsGiam); if (i) { const v = S.money(i.value); if (typeof v === 'number') { i.value = S.vnd(Math.max(0, v - +g.dataset.bot)); tongLai(); i.focus(); } } }
  });
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('[data-bcns-v]')) tongLai(); });
  BC.reg('ns', 'Ngân sách', 50, ve);
  window.BCNS = { deXuat, tienDo, thangDung, trungVi, len };
})();
