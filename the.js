// Thẻ tín dụng: kỳ sao kê, hạn trả, đối chiếu, ưu đãi. Chỉ là hàm tính, không đụng màn hình hay kho lưu.
// Mọi số đều "theo sổ": sổ thiếu khoản thì số ở đây cũng thiếu.
(function (root) {
  const DAY = 864e5, VN = root.VN, pad = n => String(n).padStart(2, '0');
  const num = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY, iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  // Ngày thứ d của tháng (m có thể âm hoặc quá 12). Tháng không có ngày đó thì lấy ngày cuối tháng; 31 là "cuối tháng"
  const at = (y, m, d) => { const a = new Date(Date.UTC(y, m - 1, 1)), yy = a.getUTCFullYear(), mm = a.getUTCMonth() + 1, last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${pad(mm)}-${pad(Math.min(d, last))}`; };
  const okDay = d => Number.isInteger(d) && d >= 1 && d <= 31;
  // Kỳ chứa ngày day; back = 1 là kỳ liền trước
  function cycle(chot, day, back) {
    let y = +day.slice(0, 4), m = +day.slice(5, 7); if (at(y, m, chot) < day) m++; m -= back || 0;
    return { from: iso(num(at(y, m - 1, chot)) + 1), to: at(y, m, chot) };
  }
  const month = day => ({ from: day.slice(0, 8) + '01', to: at(+day.slice(0, 4), +day.slice(5, 7), 31) });
  // Hạn trả: lần đầu gặp ngày han, cách ngày chốt ít nhất 5 ngày
  function due(to, han) { const y = +to.slice(0, 4), m = +to.slice(5, 7); for (let i = 0; i < 3; i++) { const d = at(y, m + i, han); if (num(d) - num(to) >= 5) return d; } }

  const REWARD = /hoan tien (the|ky|chi tieu|thang)|cash ?back|ky bill|tien thuong|doi diem/;
  const isBack = x => x.type === 'thu' && x.cat === 'Hoàn tiền', text = x => VN.strip((x.desc || '') + ' ' + (x.said || ''));
  const isReward = x => isBack(x) && REWARD.test(text(x)); // ngân hàng thưởng, không phải đơn hàng bị trả lại
  const inside = (x, p) => x.date >= p.from && x.date <= p.to;
  const owed = x => x.type === 'chi' || x.type === 'chuyen' ? x.amount : isBack(x) ? -x.amount : 0; // chuyển đi từ thẻ: rút tiền mặt, nạp ví, vẫn phải trả
  const spent = (txs, id, p) => txs.reduce((n, x) => n + (x.src !== id || !inside(x, p) ? 0 : owed(x)), 0);

  // Kỳ đã chốt gần nhất và kỳ đang chạy
  function status(card, txs, today) {
    if (!okDay(card.chot)) return null;
    const cur = cycle(card.chot, today), old = cycle(card.chot, today, 1), id = card.id;
    const book = spent(txs, id, old), bank = card.sk && Number.isSafeInteger(card.sk[old.to]) ? card.sk[old.to] : null;
    const pays = (a, b) => txs.reduce((n, x) => n + (x.type === 'chuyen' && x.to === id && x.date >= a && x.date <= b ? x.amount : 0), 0), paid = pays(iso(num(old.to) + 1), today), owe = bank === null ? book : bank;
    // Trả trước ngày chốt: chỉ trừ phần dư khi biết chắc kỳ trước nữa phải trả bao nhiêu (ngân hàng báo). Không chắc thì chỉ nhắc, không trừ: thà báo dư nợ còn hơn báo thiếu
    const pre = cycle(card.chot, today, 2), preBank = card.sk && Number.isSafeInteger(card.sk[pre.to]) ? card.sk[pre.to] : null, early = bank === null ? pays(old.from, old.to) : 0;
    const extra = preBank !== null ? Math.max(0, early - preBank) : 0, maybe = preBank === null && early > 0 ? early : 0, left = Math.max(0, owe - paid - extra);
    const han = okDay(card.han) ? due(old.to, card.han) : '';
    return { cur: { ...cur, sum: spent(txs, id, cur) }, old: { ...old, book, bank, paid, extra, maybe, owe, left, due: han, days: han ? num(han) - num(today) : null }, n: txs.filter(x => x.src === id && inside(x, old)).length };
  }

  // Ngân hàng báo bank, sổ có book: gợi ý chỗ lệch, không tự thêm hay bớt khoản nào
  function diff(card, txs, p, bank) {
    const id = card.id, rows = txs.filter(x => x.src === id && owed(x)), ins = rows.filter(x => inside(x, p)).sort((a, b) => a.date.localeCompare(b.date)), gap = bank - spent(txs, id, p), v = owed, hints = [];
    if (!gap) return { gap, hints };
    const near = rows.filter(x => !inside(x, p) && num(x.date) >= num(p.from) - 4 && num(x.date) <= num(p.to) + 4 && v(x) === gap); // nằm ngoài kỳ sát mép
    near.forEach(x => hints.push({ k: 'ngoai', x }));
    ins.filter(x => v(x) === -gap).forEach(x => hints.push({ k: num(x.date) - num(p.from) < 4 || num(p.to) - num(x.date) < 4 ? 'mep' : 'thua', x }));
    if (gap < 0) { const seen = new Map(); for (const x of ins) { const k = x.date + x.amount + x.type + VN.strip(x.desc || ''); if (seen.has(k) && v(x) === -gap) hints.push({ k: 'doi', x }); seen.set(k, x); } }
    if (gap > 0) { const days = [...new Set(ins.map(x => x.date))]; let prev = iso(num(p.from) - 1); for (const d of [...days, iso(num(p.to) + 1)]) { if (num(d) - num(prev) > 4) hints.push({ k: 'trong', from: iso(num(prev) + 1), to: iso(num(d) - 1) }); prev = d; } }
    const one = new Set(), out = hints.filter(h => { const k = h.x ? h.x.id : h.k + h.from; return !one.has(k) && one.add(k); });
    return { gap, hints: out.filter(h => h.k !== 'trong').slice(0, 3).concat(out.filter(h => h.k === 'trong').sort((a, b) => num(b.to) - num(b.from) - num(a.to) + num(a.from)).slice(0, 2)) };
  }

  // ----- ưu đãi: { id, ten, kieu: tien|diem, pt: % giá trị nhận lại, gia: đồng mỗi điểm, cats, noi, tran, toi, ky: sk|thang, het, ghi }
  const keys = u => VN.strip(u.noi || '').split(',').map(s => s.trim()).filter(Boolean), wide = u => !(u.cats || []).length && !keys(u).length;
  const has = (t, k) => (' ' + t.replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + k.replace(/[^a-z0-9]+/g, ' ').trim()) || k.length > 5 && t.replace(/[^a-z0-9]/g, '').includes(k.replace(/[^a-z0-9]/g, ''));
  const counts = x => x.cat !== 'Phí, thuế, bảo hiểm' && x.cat !== 'Tích sản, đầu tư';
  const fits = (u, x) => { if (wide(u)) return counts(x); const t = text(x); return (u.cats || []).includes(x.cat) || keys(u).some(k => has(t, k)); };
  const alive = (u, today) => !u.het || u.het >= today;
  const order = list => list.slice().sort((a, b) => wide(a) - wide(b) || b.pt - a.pt); // mỗi khoản chỉ hưởng một ưu đãi: cụ thể trước, rồi % cao
  function perks(card, txs, today) {
    const list = card.uu || [], mine = txs.filter(x => x.src === card.id), out = new Map();
    for (const u of list) { const byCycle = u.ky !== 'thang' && okDay(card.chot), p = byCycle ? cycle(card.chot, today) : month(today); out.set(u, { u, ...p, byCycle, sum: 0, all: 0, live: alive(u, today) }); }
    const rank = order(list.filter(u => alive(u, today)));
    for (const x of mine) {
      const s = x.type === 'chi' ? 1 : isBack(x) && !isReward(x) ? -1 : 0; if (!s) continue;
      // khoản hoàn mang danh mục "Hoàn tiền": xét theo danh mục đoán từ tên nơi bán
      const y = s > 0 ? x : { ...x, cat: VN.findCat(x.desc || '', 'chi', []) };
      if (counts(y)) for (const u of rank) { const o = out.get(u); if (inside(x, o)) o.all += s * x.amount; }
      const u = rank.find(u => inside(x, out.get(u)) && fits(u, y)); if (u) out.get(u).sum += s * x.amount;
    }
    const per = u => u.kieu === 'diem' ? u.gia || 1 : 1, raw = u => Math.max(0, out.get(u).sum) * u.pt / 100 / per(u), used = new Map();
    const pool = u => u.nhom ? 'n:' + VN.strip(u.nhom) + '/' + u.kieu + '/' + out.get(u).from + out.get(u).to : u; // cùng nhóm thì chung một trần
    for (const u of list) if (alive(u, today)) used.set(pool(u), (used.get(pool(u)) || 0) + raw(u));
    return list.map(u => {
      const o = out.get(u), all = used.get(pool(u)) || 0, got = Math.floor((u.tran ? Math.min(raw(u), u.tran) : raw(u)) + 1e-6), allGot = Math.floor((u.tran ? Math.min(all, u.tran) : all) + 1e-6);
      return { ...o, sum: Math.max(0, o.sum), got, allGot, full: !!u.tran && all >= u.tran - 1e-6, need: Math.max(0, (u.toi || 0) - Math.max(0, o.all)), room: u.tran && u.pt ? Math.max(0, Math.ceil((u.tran - all) * per(u) * 100 / u.pt - 1e-6)) : null };
    });
  }
  // Quẹt thẻ nào cho một danh mục (hoặc tên nơi bán)
  function best(cards, txs, today, cat, shop) {
    const x = { type: 'chi', cat, desc: shop || '', said: '' }, out = [];
    for (const c of cards) {
      const st = perks(c, txs, today), u = order((c.uu || []).filter(u => alive(u, today))).find(u => fits(u, x)); if (!u) continue;
      out.push({ card: c, ...st.find(s => s.u === u) });
    }
    return out.sort((a, b) => a.full - b.full || !!a.need - !!b.need || b.u.pt - a.u.pt || a.need - b.need);
  }
  root.THE = { cycle, month, due, status, diff, perks, best, spent, isReward, okDay, num };
})(typeof window === 'undefined' ? globalThis : window);
