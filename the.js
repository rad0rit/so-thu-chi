// Thẻ tín dụng: kỳ sao kê, hạn trả, đối chiếu, ưu đãi. Chỉ là hàm tính, không đụng màn hình hay kho lưu.
// Mọi số đều "theo sổ": sổ thiếu khoản thì số ở đây cũng thiếu.
(function (root) {
  const DAY = 864e5, VN = root.VN, pad = n => String(n).padStart(2, '0');
  const num = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY, iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  // Ngày thứ d của tháng (m có thể âm hoặc quá 12). Tháng không có ngày đó thì lấy ngày cuối tháng; 31 là "cuối tháng"
  const at = (y, m, d) => { const a = new Date(Date.UTC(y, m - 1, 1)), yy = a.getUTCFullYear(), mm = a.getUTCMonth() + 1, last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${pad(mm)}-${pad(Math.min(d, last))}`; };
  const okDay = d => Number.isInteger(d) && d >= 1 && d <= 31;
  // Kỳ chứa ngày day; back = 1 là kỳ liền trước. Ngày sao kê là ngày ĐẦU kỳ mới: sao kê ngày 5 thì kỳ từ ngày 5 tới ngày 4 tháng sau.
  // key: ngày sao kê chốt kỳ đó (ngày sau ngày cuối kỳ), dùng làm khóa số ngân hàng báo (card.sk)
  function cycle(chot, day, back) {
    let y = +day.slice(0, 4), m = +day.slice(5, 7);
    if (chot === 31) { if (at(y, m, 31) < day) m++; m -= back || 0; const to = at(y, m, 31); return { from: iso(num(at(y, m - 1, 31)) + 1), to, key: to }; }   // 31 = cuối tháng: kỳ là cả tháng
    if (at(y, m, chot) <= day) m++; m -= back || 0;
    const key = at(y, m, chot); return { from: at(y, m - 1, chot), to: iso(num(key) - 1), key };
  }
  const month = day => ({ from: day.slice(0, 8) + '01', to: at(+day.slice(0, 4), +day.slice(5, 7), 31) });
  // Hạn trả: lần đầu gặp ngày han, cách ngày chốt ít nhất 5 ngày
  function due(to, han) { const y = +to.slice(0, 4), m = +to.slice(5, 7); for (let i = 0; i < 3; i++) { const d = at(y, m + i, han); if (num(d) - num(to) >= 5) return d; } }

  const REWARD = /hoan tien (the|ky|chi tieu|thang)|cash ?back|ky bill|tien thuong|doi diem/;
  const isBack = x => x.type === 'thu' && x.cat === 'Hoàn tiền', text = x => VN.strip((x.desc || '') + ' ' + (x.said || ''));
  const isReward = x => isBack(x) && REWARD.test(text(x)); // ngân hàng thưởng, không phải đơn hàng bị trả lại
  const inside = (x, p) => x.date >= p.from && x.date <= p.to;
  const owed = x => x.type === 'chi' || x.type === 'chuyen' ? x.amount : isBack(x) ? -x.amount : 0; // chuyển đi từ thẻ: rút tiền mặt, nạp ví, vẫn phải trả
  // Trả góp: sổ ghi đủ giá ngày mua, nhưng sao kê mỗi kỳ chỉ đòi một phần. Đổi danh sách thành phần phải trả trong kỳ p. Kỳ chứa ngày mua là kỳ 1.
  const step = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
  const isGop = x => x.type === 'chi' && Number.isInteger(x.gop) && x.gop > 1;
  // ref: khoản hoàn đủ tiền của món này. Kỳ có khoản hoàn thì tính nốt phần còn lại rồi trừ đi, các kỳ sau không còn
  function gopAt(x, chot, to, ref) {
    const t0 = cycle(chot, x.date).to, k = step(t0, to), base = Math.floor(x.amount / x.gop), end = ref ? Math.min(x.gop - 1, Math.max(0, step(t0, cycle(chot, ref.date).to))) : x.gop - 1;
    return { k: k + 1, n: x.gop, base, pay: k < 0 || k > end ? 0 : k === end ? x.amount - base * end : base, left: k < 0 ? x.amount : k >= end ? 0 : x.amount - base * (k + 1), done: k > end };
  }
  // Một khoản hoàn chỉ đóng một khoản góp: trùng tên trước, rồi tới khoản mua sớm hơn
  function refOf(x, txs) {
    const same = y => y.src === x.src && y.amount === x.amount, G = txs.filter(y => isGop(y) && same(y)).sort((a, b) => a.date.localeCompare(b.date)), B = txs.filter(y => isBack(y) && same(y)).sort((a, b) => a.date.localeCompare(b.date)); if (!B.length) return undefined;
    const w = y => VN.strip(y.desc || '').split(/[^a-z0-9]+/).filter(v => v.length > 2), can = []; B.forEach((r, i) => G.forEach((g, j) => { if (r.date >= g.date) can.push({ i, j, n: (w(g).some(v => w(r).includes(v)) ? 0 : 1e6) + i * 1e3 + j }); }));
    const ub = new Map(), ug = new Set(); for (const c of can.sort((a, b) => a.n - b.n)) if (!ub.has(c.i) && !ug.has(c.j)) { ub.set(c.i, c.j); ug.add(c.j); }
    for (const [i, j] of ub) if (G[j].id === x.id) return B[i]; return undefined;
  }
  const perCycle = (txs, p, chot) => txs.some(isGop) ? txs.flatMap(x => { if (!isGop(x)) return [x]; const g = gopAt(x, chot, p.to, refOf(x, txs)); return g.pay ? [{ ...x, gop: 0, amount: g.pay, date: inside(x, p) ? x.date : p.from }] : []; }) : txs;
  const spent = (txs, id, p, chot) => perCycle(txs, p, chot).reduce((n, x) => n + (x.src !== id || !inside(x, p) ? 0 : owed(x)), 0);

  // Kỳ đã chốt gần nhất và kỳ đang chạy
  function status(card, txs, today) {
    if (!okDay(card.chot)) return null;
    const cur = cycle(card.chot, today), old = cycle(card.chot, today, 1), id = card.id;
    const book = spent(txs, id, old, card.chot), bank = card.sk && Number.isSafeInteger(card.sk[old.key]) ? card.sk[old.key] : null;
    const pays = (a, b) => txs.reduce((n, x) => n + (x.type === 'chuyen' && x.to === id && x.date >= a && x.date <= b ? x.amount : 0), 0), paid = pays(iso(num(old.to) + 1), today), owe = bank === null ? book : bank;
    // Trả trước ngày chốt: đi từng kỳ từ khoản đầu tiên của thẻ (tối đa 36 kỳ). Tiền trả trong một kỳ trước hết trả phần còn nợ của kỳ trước nó,
    // phần dư thành tiền trả trước, trừ vào kỳ đó khi chốt. Kỳ có số ngân hàng báo thì số đó đã gồm tiền trả trong kỳ.
    const bankOf = p => card.sk && Number.isSafeInteger(card.sk[p.key]) ? card.sk[p.key] : null, mine = txs.filter(x => x.src === id && x.type !== 'chuyen');
    // Khoản trả nợ trước khoản chi đầu tiên ghi trong sổ là trả nợ cũ chưa ghi: không tính thành tiền trả trước
    const first = mine.reduce((m, x) => (x.date && x.date < m ? x.date : m), '9999-12-31');
    // Kỳ trước chưa biết đủ (sổ bắt đầu giữa kỳ, chưa có số ngân hàng báo): tiền trả trong kỳ sau có thể là trả nợ cũ chưa ghi,
    // nên chưa tính là trả trước, chỉ nhắc. Thà báo còn nợ còn hơn báo đã trả đủ rồi trễ hạn.
    let rem = 0, cr = 0, extra = 0, exSo = false, maybe = 0, known = false;
    for (let k = 36; k >= 1; k--) {
      const p = cycle(card.chot, today, k); if (p.to < first && bankOf(p) === null && k > 1) continue;
      const b = bankOf(p), o = b !== null ? b : spent(txs, id, p, card.chot);
      if (b !== null) { rem = Math.max(0, b); cr = Math.max(0, -b); known = true; continue; }
      const got = p.to < first ? 0 : pays(p.from < first ? first : p.from, p.to), pre = known ? Math.max(0, got + cr - rem) : 0;
      if (k === 1) { extra = pre; exSo = pre > 0 && bankOf(cycle(card.chot, today, 2)) === null; maybe = known ? 0 : got; }
      rem = Math.max(0, o - pre); cr = Math.max(0, pre - o); known = p.from >= first;
    }
    const left = Math.max(0, owe - paid - extra);
    const du = owe < 0 ? paid + extra - owe : 0; // ngân hàng báo số âm: thẻ đang dư có, không phải trả
    // Trả dư sau ngày chốt: phần vượt số phải trả của kỳ đã chốt là trả trước cho kỳ đang chạy, ngày chốt tới sẽ trừ ra.
    // Kỳ đã chốt chưa biết đủ thì chưa tính, chỉ báo số đã trả (chua)
    const oldKnown = bank !== null || known, truoc = owe < 0 || !oldKnown ? 0 : Math.max(0, paid + extra - owe), chua = oldKnown ? 0 : pays(iso(num(old.to) + 1), today), curSum = spent(txs, id, cur, card.chot);
    const han = okDay(card.han) ? due(old.key, card.han) : '';
    return { cur: { ...cur, sum: curSum, truoc, chua, left: Math.max(0, curSum - truoc) }, old: { ...old, book, bank, paid, extra, exSo, maybe, owe, left, du, due: han, days: han ? num(han) - num(today) : null }, n: perCycle(txs, old, card.chot).filter(x => x.src === id && inside(x, old)).length };
  }

  // Ngân hàng báo bank, sổ có book: gợi ý chỗ lệch, không tự thêm hay bớt khoản nào
  function diff(card, all, p, bank) {
    const id = card.id, txs = perCycle(all, p, card.chot), rows = txs.filter(x => x.src === id && owed(x)), ins = rows.filter(x => inside(x, p)).sort((a, b) => a.date.localeCompare(b.date)), gap = bank - spent(txs, id, p), v = owed, hints = [];
    if (!gap) return { gap, hints };
    const near = rows.filter(x => !inside(x, p) && num(x.date) >= num(p.from) - 4 && num(x.date) <= num(p.to) + 4 && v(x) === gap); // nằm ngoài kỳ sát mép
    near.forEach(x => hints.push({ k: 'ngoai', x }));
    ins.filter(x => v(x) === -gap).forEach(x => hints.push({ k: num(x.date) - num(p.from) < 4 || num(p.to) - num(x.date) < 4 ? 'mep' : 'thua', x }));
    if (gap < 0) { const seen = new Map(); for (const x of ins) { const k = x.date + x.amount + x.type + VN.strip(x.desc || ''); if (seen.has(k) && v(x) === -gap) hints.push({ k: 'doi', x }); seen.set(k, x); } }
    if (gap > 0) { const days = [...new Set(ins.map(x => x.date))]; let prev = iso(num(p.from) - 1); for (const d of [...days, iso(num(p.to) + 1)]) { if (num(d) - num(prev) > 4) hints.push({ k: 'trong', from: iso(num(prev) + 1), to: iso(num(d) - 1) }); prev = d; } }
    const one = new Set(), out = hints.filter(h => { const k = h.x ? h.x.id : h.k + h.from; return !one.has(k) && one.add(k); });
    return { gap, hints: out.filter(h => h.k !== 'trong').slice(0, 3).concat(out.filter(h => h.k === 'trong').sort((a, b) => num(b.to) - num(b.from) - num(a.to) + num(a.from)).slice(0, 2)) };
  }

  // ----- ưu đãi: { id, ten, kieu: tien|diem, pt: % giá trị nhận lại, gia: đồng mỗi điểm, cats, noi, tran, trannhom: trần chung cả nhóm, toi, min1: chỉ tính giao dịch từ số này, ky: sk|thang, het, ghi }
  const keys = u => VN.strip(u.noi || '').split(',').map(s => s.trim()).filter(Boolean), wide = u => !(u.cats || []).length && !keys(u).length && !u.mcc;
  // MCC: u.mcc là danh sách được tính, u.trumcc danh sách loại trừ ("5811-5814, 5411"). MCC của khoản: đã ghi, hoặc đoán theo tên nơi bán (mcc.js)
  const M = () => root.MCC, mccIn = (x, s) => !!(s && M() && M().inList(M().of(x), s));
  const has = (t, k) => (' ' + t.replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + k.replace(/[^a-z0-9]+/g, ' ').trim()) || k.length > 5 && t.replace(/[^a-z0-9]/g, '').includes(k.replace(/[^a-z0-9]/g, ''));
  const counts = x => x.cat !== 'Phí, thuế, bảo hiểm' && x.cat !== 'Tích sản, đầu tư';
  // "Online": giao dịch không quẹt thẻ tại quầy. Sao kê thường không ghi rõ, nên đoán theo tên nơi bán (sàn, ví, ứng dụng, dịch vụ số, đặt vé/phòng) và chữ online/ecom/www/.com/.vn
  const ONL = ['online', 'ecom', 'e commerce', 'internet', 'www', 'shopee', 'lazada', 'tiki', 'tiktok', 'sendo', '9pay', 'shopeepay', 'momo', 'zalopay', 'vnpay', 'grab', 'gojek', 'be group', 'xanh sm', 'netflix', 'spotify', 'youtube', 'google', 'apple com', 'itunes', 'app store', 'microsoft', 'steam', 'playstation', 'nintendo', 'facebook', 'meta', 'openai', 'chatgpt', 'anthropic', 'claude', 'canva', 'adobe', 'amazon', 'aliexpress', 'taobao', 'temu', 'shein', 'agoda', 'booking', 'traveloka', 'airbnb', 'trip com', 'klook', 'expedia', 'paypal', 'fpt play', 'vieon', 'galaxy play', 'baemin', 'shopeefood', 'foody', 'vexere'];
  const online = x => { if (x.onl === 'y') return true; if (x.onl === 'n') return false; const t = text(x); return ONL.some(k => has(t, k)) || /[a-z0-9]\.(com|vn|net|io)\b/.test(VN.strip(String((x.desc || '') + ' ' + (x.said || ''))).toLowerCase()); };
  const fits = (u, x) => { if (u.min1 > 0 && Number.isFinite(x.amount) && x.amount < u.min1) return false; if (mccIn(x, u.trumcc)) return false; if (wide(u)) return counts(x); const t = text(x); return (u.cats || []).includes(x.cat) || (u.cats || []).includes('Online') && online(x) || keys(u).some(k => has(t, k)) || mccIn(x, u.mcc); };
  const alive = (u, today) => !u.het || u.het >= today;
  const order = list => list.slice().sort((a, b) => wide(a) - wide(b) || b.pt - a.pt); // mỗi khoản chỉ hưởng một ưu đãi: cụ thể trước, rồi % cao
  // Khóa trần chung: tên nhóm, đơn vị (đ: đồng, hoặc điểm chưa biết giá p), cách tính kỳ
  const poolKey = u => 'n:' + VN.strip(u.nhom || '') + '/' + (u.kieu === 'diem' && !(u.gia > 0) ? 'p' : 'd') + '/' + (u.ky === 'thang' ? 'thang' : 'sk');
  // Ưu đãi u cùng tên nhóm với ưu đãi khác của thẻ nhưng không gộp được: trả câu nhắc, gộp được thì ''
  function nhomWarn(u, others) {
    if (!VN.strip(u.nhom || '')) return '';
    const same = (others || []).filter(v => v && v.id !== u.id && VN.strip(v.nhom || '') === VN.strip(u.nhom)), off = same.filter(v => poolKey(v) !== poolKey(u)); if (!off.length) return '';
    const ky = off.some(v => (v.ky === 'thang') !== (u.ky === 'thang')), unit = off.some(v => (v.kieu === 'diem' && !(v.gia > 0)) !== (u.kieu === 'diem' && !(u.gia > 0)));
    return `${ky ? 'Khác cách tính kỳ (kỳ sao kê với tháng)' : ''}${ky && unit ? ', ' : ''}${unit ? (ky ? 'chưa' : 'Chưa') + ' có giá trị một điểm để quy ra đồng' : ''} với ${off.map(v => '“' + (v.ten || 'Ưu đãi') + '”').slice(0, 2).join(', ')}, nên sổ chưa tính chung trần.`;
  }
  function perks(card, txs, today) {
    const list = card.uu || [], mine = txs.filter(x => x.src === card.id && !isGop(x)), out = new Map();
    for (const u of list) { const byCycle = u.ky !== 'thang' && okDay(card.chot), p = byCycle ? cycle(card.chot, today) : month(today); out.set(u, { u, ...p, byCycle, sum: 0, all: 0, items: [], live: alive(u, today) }); }
    const rank = order(list.filter(u => alive(u, today)));
    for (const x of mine) {
      const s = x.type === 'chi' ? 1 : isBack(x) && !isReward(x) ? -1 : 0; if (!s) continue;
      // khoản hoàn mang danh mục "Hoàn tiền": xét theo danh mục đoán từ tên nơi bán
      const y = s > 0 ? x : { ...x, cat: VN.findCat(x.desc || '', 'chi', []) };
      if (counts(y)) for (const u of rank) { const o = out.get(u); if (inside(x, o)) o.all += s * x.amount; }
      const u = rank.find(u => inside(x, out.get(u)) && fits(u, y)); if (u) { out.get(u).sum += s * x.amount; out.get(u).items.push({ x, s }); }   // items: các khoản được tính, để đối chiếu
    }
    const per = u => u.kieu === 'diem' ? u.gia || 1 : 1, raw = u => Math.max(0, out.get(u).sum) * u.pt / 100 / per(u), used = new Map();
    // Cùng nhóm thì chung một trần, tính bằng đồng (điểm × giá trị một điểm). Chỉ gộp khi cùng cách tính kỳ và quy được về cùng đơn vị
    const mul = u => u.kieu === 'diem' && u.gia > 0 ? u.gia : 1, pool = u => u.nhom ? poolKey(u) + '/' + out.get(u).from + out.get(u).to : u;
    for (const u of list) if (alive(u, today)) used.set(pool(u), (used.get(pool(u)) || 0) + (u.nhom && u.trannhom > 0 && u.tran ? Math.min(raw(u), u.tran) : raw(u)) * mul(u));
    return list.map(u => {
      const o = out.get(u), all = used.get(pool(u)) || 0, cap = u.tran * mul(u), got = Math.floor((u.tran ? Math.min(raw(u), u.tran) : raw(u)) + 1e-6);
      const base = { ...o, sum: Math.max(0, o.sum), got, need: Math.max(0, (u.toi || 0) - Math.max(0, o.all)) };
      // Hai tầng trần: u.tran là trần riêng của ưu đãi này, u.trannhom là trần chung của cả nhóm (VIB Super Card: 500.000 điểm mỗi danh mục, 1.000.000 cả kỳ)
      if (u.nhom && u.trannhom > 0) {
        const gcap = u.trannhom * mul(u), mine = raw(u) * mul(u), left = Math.min(u.tran ? cap - mine : Infinity, gcap - all);
        return { ...base, allGot: Math.floor(Math.min(all, gcap) / mul(u) + 1e-6), full: left <= 1e-6, room: u.pt ? Math.max(0, Math.ceil(left * 100 / u.pt - 1e-6)) : null, gtran: u.trannhom };
      }
      const allGot = Math.floor((u.tran ? Math.min(all, cap) : all) / mul(u) + 1e-6);
      return { ...base, allGot, full: !!u.tran && all >= cap - 1e-6, room: u.tran && u.pt ? Math.max(0, Math.ceil((cap - all) * 100 / u.pt - 1e-6)) : null };
    });
  }
  // Quẹt thẻ nào cho một danh mục (hoặc tên nơi bán)
  function best(cards, txs, today, cat, shop, onl) {
    const x = { type: 'chi', cat, desc: shop || '', said: '', ...(onl || cat === 'Online' ? { onl: 'y' } : {}) }, out = [];
    for (const c of cards) {
      const st = perks(c, txs, today), u = order((c.uu || []).filter(u => alive(u, today))).find(u => fits(u, x)); if (!u) continue;
      out.push({ card: c, ...st.find(s => s.u === u) });
    }
    return out.sort((a, b) => a.full - b.full || !!a.need - !!b.need || b.u.pt - a.u.pt || a.need - b.need);
  }
  // Mẫu ưu đãi hợp với tên thẻ người dùng đặt: phải khớp ngân hàng VÀ khớp đủ tên thẻ. Tên chỉ có ngân hàng hoặc chữ chung (Visa, thẻ…) thì không gợi ý
  const GEN = new Set('the tin dung credit card visa mastercard master mc jcb amex american express napas cua toi chinh phu'.split(' '));
  const words = t => VN.strip(t || '').replace(/[+]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); // bỏ dấu +, gạch nối, dấu câu
  function mauHit(name, list, banks) {
    const q = words(name), B = (banks || []).map(b => ({ b, w: words(b.bank), a: words(b.find)[0] })).sort((x, y) => y.w.length - x.w.length);
    const bankOf = w => B.find(o => o.w.length && o.w.every((v, i) => w[i] === v)), mine = (o, w) => w.filter(v => !o.w.includes(v) && v !== o.a && !GEN.has(v));
    return (list || []).map(p => {
      const o = bankOf(words(p.the)); if (!o || !(q.some(v => v === o.a) || o.w.every(v => q.includes(v)))) return false; // khớp ngân hàng: tên hoặc tên tắt đầu tiên
      const us = mine(o, q), known = new Set(o.b.cards.flatMap(words)); if (!us.length) return false;
      return [p.the, ...(p.find || [])].some(n => { const t = mine(o, words(n)); return t.length && (t.join('') === us.join('') || t.every(v => us.includes(v)) && us.every(v => t.includes(v) || !known.has(v))); }); // "m digi" = "mDigi"
    });
  }
  root.THE = { online, mauHit, nhomWarn, poolKey, isGop, gopAt, refOf, cycle, month, due, status, diff, perks, best, spent, isReward, okDay, num };
})(typeof window === 'undefined' ? globalThis : window);
