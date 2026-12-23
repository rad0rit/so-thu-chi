// Thống kê một nhóm: theo danh mục và theo người. Tính thuần (NhomBao.tinh) + vẽ (NhomBao.render) để nhom.js gắn vào màn chi tiết.
// Chỉ đọc grp/gx, không ghi gì. Cần chia.js (window.Chia hoặc require).
(function (root) {
  const C = () => (root && root.Chia) || (typeof require === 'function' ? require('./chia.js') : null);
  const obj = x => Array.isArray(x) ? x[1] : x, int = v => Math.round(+v) || 0;
  const OTHER = 'Khác';

  // tinh(grp, gx) → { tong, thu, cats:[{cat, amount, n, pct}], nguoi:[{id, ten, toi, tra, huong, gop, nhan, vi}], me, cuaToi, quy }
  // tong = Σ khoản chi (= Chia.tong); Σcats.amount = tong; nguoi[i].huong = Σ phần được hưởng; của Tôi = Chia.cuaToi.
  function tinh(grp, gx) {
    const Ch = C(), tv = (grp && grp.tv) || [], L = (gx || []).map(r => { const x = obj(r); return x && { ...x, id: Array.isArray(r) ? r[0] : x.id }; }).filter(x => x && !x.del && !(grp && grp.id && x.g && x.g !== grp.id));
    const cat = new Map(), P = new Map(tv.map(t => [t.id, { id: t.id, ten: t.ten, toi: !!t.toi, roi: !!t.roi, tra: 0, huong: 0, gop: 0, nhan: 0, vi: 0 }]));
    const p = id => { if (!P.has(id)) P.set(id, { id, ten: 'Người đã xóa', toi: false, roi: true, tra: 0, huong: 0, gop: 0, nhan: 0, vi: 0 }); return P.get(id); };
    let tong = 0, thu = 0;
    for (const x of L) {
      const A = int(x.amount), loai = x.loai || 'chi';
      if (loai === 'chi') {
        tong += A; const c = x.cat || OTHER, o = cat.get(c) || { cat: c, amount: 0, n: 0 }; o.amount += A; o.n++; cat.set(c, o);
        if (x.tu !== 'quy') { const tra = x.tra && typeof x.tra === 'object' && Object.keys(x.tra).length ? Object.entries(x.tra) : [[x.by, A]]; for (const [id, v] of tra) p(id).tra += int(v); }
        for (const [id, v] of Object.entries(x.chia || {})) p(id).huong += int(v);
      } else if (loai === 'thu') { thu += A; for (const [id, v] of Object.entries(x.chia || {})) p(id).nhan += int(v); }
      else if (loai === 'gop') p(x.by).gop += A;
    }
    const q = Ch && grp && grp.quy ? Ch.quy(grp, L) : null, du = Ch ? Ch.balances(grp, L) : {};
    for (const o of P.values()) o.vi = q ? q.vi[o.id] || 0 : du[o.id] || 0;
    const cats = [...cat.values()].sort((a, b) => b.amount - a.amount || a.cat.localeCompare(b.cat)).map(c => ({ ...c, pct: tong ? Math.round(c.amount * 1000 / tong) / 10 : 0 }));
    const me = (tv.find(t => t.toi) || {}).id || '';
    return { tong, thu, cats, nguoi: [...P.values()].filter(o => !o.roi || o.tra || o.huong || o.gop || o.nhan || o.vi), me, cuaToi: me && P.has(me) ? P.get(me).huong : 0, quy: q ? q.con : null };
  }

  // render(el, grp, gx): vẽ hai khối "Theo danh mục" (thanh ngang) và "Theo người" vào el. Số tiền đọc được bằng VoiceOver.
  function render(el, grp, gx) {
    if (!el) return null;
    const S = root && root.SO, r = tinh(grp, gx);
    const E = S && S.E || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'));
    const vnd = S && S.vnd || (n => Math.round(n).toLocaleString('vi-VN'));
    const say = root && root.NHOM && root.NHOM.say || (n => vnd(n) + ' đồng'), ic = c => S && S.catIc ? S.catIc(c) : '';
    if (!r.tong && !r.thu) { el.innerHTML = '<p class="foot">Nhóm chưa có khoản chi nào để thống kê.</p>'; return r; }
    const max = r.cats.length ? r.cats[0].amount : 1, q = grp && grp.quy;
    const cats = r.cats.map(c => `<div class="cell nbc"><span class="t">${ic(c.cat)}<b>${E(c.cat)}</b><small>${c.n} khoản · ${String(c.pct).replace('.', ',')}%</small><i class="nbbar" aria-hidden="true"><i style="width:${Math.max(2, Math.round(c.amount * 100 / max))}%"></i></i></span><b class="n" aria-label="${E(say(c.amount))}">${vnd(c.amount)}</b></div>`).join('');
    const ppl = r.nguoi.map(o => `<div class="cell nbp"><span class="t"><b>${E(o.ten)}${o.toi ? ' (bạn)' : ''}</b><small>${[q ? `góp ${vnd(o.gop)}` : '', `trả ${vnd(o.tra)}`, `hưởng ${vnd(o.huong)}`, o.nhan ? `nhận lại ${vnd(o.nhan)}` : ''].filter(Boolean).join(' · ')}</small></span><b class="n" aria-label="Phần hưởng ${E(say(o.huong))}">${vnd(o.huong)}</b></div>`).join('');
    el.innerHTML = `<h3 class="q1">Theo danh mục</h3><p class="foot">Tổng chi nhóm ${vnd(r.tong)}đ${r.thu ? `, tiền nhóm nhận về ${vnd(r.thu)}đ` : ''}${r.me ? `, phần của bạn ${vnd(r.cuaToi)}đ` : ''}</p><div class="group">${cats}</div>`
      + `<h3 class="q1">Theo người</h3><div class="group">${ppl}</div>`;
    return r;
  }

  const api = { tinh, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NhomBao = api;
})(typeof window !== 'undefined' ? window : null);
