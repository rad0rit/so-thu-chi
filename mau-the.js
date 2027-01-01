// Danh mục ưu đãi thẻ (uu-dai.js, window.PERKS) gắn vào thẻ của người dùng và tự cập nhật.
// Thẻ gắn danh mục lưu mau: id thẻ trong danh mục, mauKiem: ngày kiểm điều khoản đã dùng, mauBo: tên ưu đãi danh mục người dùng đã xoá.
// Ưu đãi lấy từ danh mục có tu: id. Danh mục có ngày kiểm mới hơn → thay các ưu đãi tu: id bằng bản mới, giữ nguyên ưu đãi người dùng tự thêm hoặc đã sửa (đã bỏ tu).
// Tệp thuần tính toán, không đụng giao diện hay bộ nhớ: app.js gọi rồi tự lưu qua commit.
(function (root) {
  const strip = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const slug = t => strip(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const okId = v => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v);
  const okDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const words = t => strip(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  // Mã ngắn ổn định cho ưu đãi (cùng thẻ, cùng vị trí, cùng tên → cùng mã), dưới 40 ký tự như cardExtra giữ
  const hash = s => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  function bankOf(p, banks) {
    if (p.bank) return String(p.bank);
    const w = words(p.the), B = (banks || []).map(b => ({ b, w: words(b.bank) })).filter(o => o.w.length).sort((x, y) => y.w.length - x.w.length);
    const o = B.find(o => o.w.every((v, i) => w[i] === v)); return o ? o.b.bank : (String(p.the || '').split(' ')[0] || 'Khác');
  }
  function list(perks, banks) {
    const seen = new Set();
    return (perks || []).filter(p => p && p.the && Array.isArray(p.uu)).map(p => {
      let id = okId(p.id) ? p.id : slug(p.the); while (seen.has(id)) id = (id + '-2').slice(0, 60); seen.add(id);
      return { ...p, id, bank: bankOf(p, banks), kiem: okDate(p.kiem) ? p.kiem : '' };
    });
  }
  const het = (p, today) => !!(p.hieu_luc && okDate(p.hieu_luc.den) && p.hieu_luc.den < today);
  const minDate = (a, b) => !a ? b : !b ? a : a < b ? a : b;
  // Ưu đãi danh mục, sẵn sàng lưu vào thẻ (cardExtra lọc lại lần nữa)
  // Gói hội viên đang dùng của thẻ (p.goi), mặc định theo danh mục
  function goiOf(p, c) { const g = p && p.goi; if (!g || !Array.isArray(g.ds) || !g.ds.length) return null; return g.ds.find(x => x.id === (c && c.mauGoi)) || g.ds.find(x => x.id === g.macdinh) || g.ds[0]; }
  // Ưu đãi chọn được (p.chon): trong nhom, trừ các tên trong tru
  const chonDuoc = p => p && p.chon ? p.uu.filter(u => u && u.nhom === p.chon.nhom && !(p.chon.tru || []).includes(u.ten)).map(u => u.ten) : [];
  function perksOf(p, bo, c) {
    const skip = new Set((bo || []).map(t => slug(t))), den = p.hieu_luc && okDate(p.hieu_luc.den) ? p.hieu_luc.den : '';
    const g = goiOf(p, c), tru = p.chon ? p.chon.tru || [] : [], cd = chonDuoc(p), da = (c && Array.isArray(c.mauChon) ? c.mauChon : []).filter(t => cd.includes(t));
    return p.uu.filter(u => u && !skip.has(slug(u.ten)) && !(da.length && cd.includes(u.ten) && !da.includes(u.ten)))
      .map(u => g && u.nhom === p.goi.nhom ? { ...u, tran: g.tran, ...(tru.includes(u.ten) ? {} : { pt: g.pt }) } : u)
      .map((u, i) => ({ ...u, id: ('m' + hash(p.id + '|' + i + '|' + (u.ten || ''))).slice(0, 40), tu: p.id, nguon: /^https:\/\//.test(u.nguon || '') ? u.nguon : p.nguon || '', het: minDate(okDate(u.het) ? u.het : '', den) }));
  }
  const dayAdd = (d, n) => ((d - 1 + n) % 31) + 1;
  // Gắn (lần đầu) hoặc cập nhật: trả về phần cần đổi của thẻ. lanDau: điền thêm ngày sao kê, hạn trả, phí nếu thẻ chưa có.
  // Lần đầu gắn: ưu đãi cũ cùng tên với một ưu đãi danh mục (chép từ mẫu cũ hoặc tự gõ) được thay bằng bản danh mục mới, để không trùng và đúng điều khoản mới.
  function apply(c, p, lanDau) {
    const bo = c.mau === p.id && Array.isArray(c.mauBo) ? c.mauBo : [], moi = perksOf(p, bo, c), ten = new Set(p.uu.map(u => slug(u.ten)));
    // Lần đầu gắn, ưu đãi cũ bị thay khi: cùng tên, hoặc chép từ mẫu cũ (có nguồn), hoặc trùng danh mục / nơi bán với một ưu đãi danh mục. Ưu đãi "mọi chi tiêu" tự gõ khác tên thì giữ.
    const M = root.MCC, mccCat = u => { const o = []; if (M && u.mcc) M.parse(u.mcc).forEach(([a, b]) => { for (let m = a; m <= b && m < a + 2000; m++) { const c = M.catOf(m); if (c) o.push(c); } }); return o; };
    const catD = new Set(p.uu.flatMap(u => [...(u.cats || []), ...mccCat(u)]).filter(c => c !== 'Khác')), noiD = new Set(p.uu.flatMap(u => String(u.noi || '').split(',').map(t => slug(t)).filter(Boolean)));
    const cu = u => ten.has(slug(u.ten)) || !!u.nguon || (u.cats || []).some(x => catD.has(x)) || String(u.noi || '').split(',').map(t => slug(t)).some(t => t && noiD.has(t));
    const user = (c.uu || []).filter(u => u.tu !== p.id && !(lanDau && !u.tu && cu(u)));
    const room = Math.max(0, 20 - user.length), o = { mau: p.id, mauKiem: p.kiem || '', uu: [...moi.slice(0, room), ...user] };
    if (c.mau !== p.id) o.mauBo = [];
    if (lanDau) {
      const chot = c.chot || (Number.isInteger(p.chot) && p.chot >= 1 && p.chot <= 31 ? p.chot : 0);
      if (!c.chot && chot) o.chot = chot;
      if (!c.han && chot && Number.isInteger(p.han_sau) && p.han_sau > 0 && p.han_sau < 60) o.han = dayAdd(chot, p.han_sau);
      if (!c.pnN && Number.isSafeInteger(p.phi_nam) && p.phi_nam > 0) o.pnN = p.phi_nam;
    }
    return o;
  }
  const stale = (c, p) => !!(c && p && c.mau === p.id && p.kiem && (!c.mauKiem || p.kiem > c.mauKiem));
  // Các thẻ cần cập nhật khi mở app: [{ id, name, kiem, patch }]
  function due(srcs, L) {
    const by = new Map(L.map(p => [p.id, p]));
    return (srcs || []).filter(c => c.kind === 'the' && c.mau && stale(c, by.get(c.mau))).map(c => { const p = by.get(c.mau); return { id: c.id, name: c.name, kiem: p.kiem, patch: apply(c, p, false) }; });
  }
  // Thẻ cũ chưa gắn danh mục nhưng tên khớp một thẻ trong danh mục (THE.mauHit: khớp ngân hàng và tên)
  function hit(c, L, banks) {
    if (!c || c.kind !== 'the' || c.mau || !root.THE) return null;
    const H = root.THE.mauHit(c.name, L, banks || []), i = H.findIndex(Boolean); return i >= 0 ? L[i] : null;
  }
  // Tìm trong danh mục: mọi từ gõ phải có trong tên thẻ, ngân hàng hoặc tên gọi khác
  function find(L, q) {
    const w = words(q); if (!w.length) return L;
    return L.filter(p => { const h = words([p.bank, p.the, ...(p.find || [])].join(' ')).join(' '); return w.every(v => h.includes(v)); });
  }
  // Thẻ trong sổ trùng tên với thẻ danh mục (để đề nghị gắn vào thay vì tạo trùng)
  function same(srcs, p, banks) {
    const n = words(p.the).join(' ');
    return (srcs || []).find(c => c.kind === 'the' && !c.hidden && (c.mau === p.id || words(c.name).join(' ') === n)) || (srcs || []).find(c => c.kind === 'the' && !c.hidden && !c.mau && hit(c, [p], banks)) || null;
  }
  root.MAU = { goiOf, chonDuoc, slug, okId, okDate, list, perksOf, apply, stale, due, hit, find, same, het, bankOf };
})(typeof window !== 'undefined' ? window : globalThis);
