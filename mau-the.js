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
  function perksOf(p, bo) {
    const skip = new Set((bo || []).map(t => slug(t))), den = p.hieu_luc && okDate(p.hieu_luc.den) ? p.hieu_luc.den : '';
    return p.uu.filter(u => u && !skip.has(slug(u.ten))).map((u, i) => ({ ...u, id: ('m' + hash(p.id + '|' + i + '|' + (u.ten || ''))).slice(0, 40), tu: p.id, nguon: /^https:\/\//.test(u.nguon || '') ? u.nguon : p.nguon || '', het: minDate(okDate(u.het) ? u.het : '', den) }));
  }
  const dayAdd = (d, n) => ((d - 1 + n) % 31) + 1;
  // Gắn (lần đầu) hoặc cập nhật: trả về phần cần đổi của thẻ. lanDau: điền thêm ngày sao kê, hạn trả, phí nếu thẻ chưa có.
  // Ưu đãi chép từ mẫu kiểu cũ (không tu, cùng nguồn, cùng tên với một ưu đãi danh mục) coi là bản cũ của danh mục, bỏ để không trùng.
  function apply(c, p, lanDau) {
    const bo = c.mau === p.id && Array.isArray(c.mauBo) ? c.mauBo : [], moi = perksOf(p, bo), ten = new Set(p.uu.map(u => slug(u.ten)));
    const user = (c.uu || []).filter(u => u.tu !== p.id && !(lanDau && !u.tu && u.nguon && u.nguon === p.nguon && ten.has(slug(u.ten))));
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
  root.MAU = { slug, okId, okDate, list, perksOf, apply, stale, due, hit, find, same, het, bankOf };
})(typeof window !== 'undefined' ? window : globalThis);
