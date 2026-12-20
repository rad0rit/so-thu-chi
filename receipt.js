// Đọc chữ đã nhận dạng từ ảnh hóa đơn / ảnh chuyển khoản thành một giao dịch.
// VN.receipt(text, sources, today, rules) -> { type, amount, options, desc, cat, date, src, cand }
(function (VN) {
  const strip = VN.strip;
  // Số tiền có dấu phân cách: 125.000 | 1,250,000đ | 125. 000 | 85,000.00 ; hoặc số liền có đ/VND
  const MONEY = /(?<![\d.,\/:-])([+\-−–]?)\s?(\d{1,3}(?:\s?[.,]\s?\d{3})+)(?:[.,]\d{2}(?!\d))?(?![\d\/:])|(?<![\d.,\/:-])([+\-−–]?)\s?(\d{4,9})(?=\s?(?:đ|d|vnd|vnđ|₫)(?![\p{L}]))/giu;
  const money = l => [...l.matchAll(MONEY)].map(m => ({ v: +(m[2] || m[4]).replace(/\D/g, ''), sign: (m[1] || m[3] || '').replace(/[−–]/, '-') }))
    .filter(x => x.v >= 1000 && x.v < 1e10);
  // Chữ đọc thiếu dấu: "1640.100" (mất một dấu chấm), "53K", "84000" đứng cuối dòng. Chỉ dùng khi dòng không có số chuẩn, và luôn báo chưa chắc.
  const NOT = /so hd|hoa don so|\bmst\b|ma so|hotline|\bsdt|\bdt\b|\btel\b|dien thoai|tai khoan|ma gd|ma giao|wifi|pass|\bstt\b/;
  const rough = l => { const t = strip(l); if (NOT.test(t)) return [];
    const m = /(?<![\d.,\/:-])([1-9]\d{3,5})[.,](\d{3})(?=\s*(?:d|vnd|₫)?\s*$)/.exec(t) || /(?<![\d.,\/:-])([1-9]\d{0,3})()\s?k(?=\s*$)/.exec(t) || /(?<![\d.,\/:-]|\d\s)([1-9]\d{3,6}0)()(?=\s*$)/.exec(t);
    if (!m) return []; const v = /k$/.test(m[0]) ? +m[1] * 1000 : +(m[1] + m[2]); return v >= 1000 && v < 1e9 ? [{ v, sign: '', rough: true }] : []; };
  const BAD = /tien thua|thua lai|thoi lai|tra lai|tien thoi|change|khach dua|tien khach|khach tra|tien nhan|tien mat|cash|giam gia|chiet khau|khuyen mai|discount|voucher|\bvat\b|\bthue\b|\btax\b|so du|balance|tam tinh|sub ?total|phi ship|phi van chuyen|phi giao|\bphi\b|\bfee\b|tiet kiem|diem|han muc|don gia|so luong|tong so luong|hotline|\bmst\b/;
  const KEY = [
    [/tong (so )?(tien )?(can |phai )?thanh toan|(can|phai) (thanh toan|tra)|tong cong thanh toan|thanh toan vnd|tong tien (da )?(bao gom|gom|co)|grand total|amount due|total (amount|due|payment)|tong phai tra|tong tien phai/, 6],
    [/so tien (giao dich|chuyen|thanh toan)?|transaction amount|\bamount\b/, 5],
    [/tong cong|tong tien|tong hoa don|tong don|\btotal\b|t\.? ?cong|\btong\b/, 4],
    [/thanh toan|thanh tien/, 3],
  ];
  const BRANDS = ['Bách Hóa Xanh', 'WinMart', 'VinMart', 'Co.opmart', 'Coopmart', 'Co.op Food', 'Lotte Mart', 'AEON', 'Emart', 'MM Mega Market', 'Circle K', 'FamilyMart', 'Family Mart', 'GS25', 'MINISTOP', '7-Eleven', 'Highlands Coffee', 'Starbucks', 'Phúc Long', 'The Coffee House', 'Katinat', 'Trung Nguyên', 'KFC', 'Lotteria', 'Jollibee', "McDonald's", 'Pizza Hut', "Domino's", 'Pizza 4P', 'Golden Gate', 'Kichi Kichi', 'Long Châu', 'Pharmacity', 'An Khang', 'Guardian', 'Hasaki', 'Petrolimex', 'PVOIL', 'Saigon Petro', 'Grab', 'Xanh SM', 'ShopeeFood', 'Shopee', 'Lazada', 'Tiki', 'Thế Giới Di Động', 'Điện Máy Xanh', 'FPT Shop', 'CellphoneS', 'CGV', 'Galaxy Cinema', 'Uniqlo', 'Fahasa', 'IKEA', 'EVN', 'Tops Market', 'Big C', 'GO!'];
  const CAT = [[/petrolimex|pvoil|saigon petro|xang|dau do|ron ?95|e5 ron/, 'Đi lại'], [/\bevn|tien dien|dien luc|cap nuoc|tien nuoc/, 'Nhà cửa, hóa đơn'], [/family ?mart|circle k|gs25|ministop|7-eleven|winmart|bach hoa|mart\b|sieu thi|market/, 'Siêu thị, đi chợ'], [/fahasa|nha sach/, 'Học tập, công việc'], [/pizza|coffee|cafe|ca phe|tra sua|nha hang|quan an|restaurant|kichi|golden gate|quan /, 'Ăn uống'], [/pharma|nha thuoc|benh vien|phong kham/, 'Sức khỏe'], [/hotel|khach san|resort/, 'Du lịch']];

  function total(lines) {
    const best = [], all = [];
    lines.forEach((l, i) => {
      const t = strip(l), m0 = money(l), ms = m0.length ? m0 : rough(l), bad = BAD.test(t);
      if (ms.length) all.push(...ms.map(m => ({ ...m, bad, i })));
      const k = KEY.find(k => k[0].test(t)); if (!k) return;
      const strong = k[1] >= 5 && !/tien mat|tien thua|khach dua|giam|thue|\bvat\b(?!\))/.test(t) || k[1] === 6;
      if (bad && !strong) return;
      let hit = ms[ms.length - 1], far = 0;
      if (!hit && !ms.length) for (far = 1; far <= 2 && !hit; far++) { const n = lines[i + far]; if (n === undefined) break; if (BAD.test(strip(n)) && far > 1) break; const x = money(n).length ? money(n) : rough(n); if (x.length) hit = x[x.length - 1]; }
      if (hit) best.push({ ...hit, s: k[1] - far * .5 + i / lines.length * .4 });
    });
    best.sort((a, b) => b.s - a.s || b.v - a.v);
    const ok = all.filter(x => !x.bad).sort((a, b) => !!a.rough - !!b.rough || b.v - a.v);
    const signed = all.find(x => x.sign && x.i < lines.length * .6);
    const pick = best[0] || signed || ok[0] || null;
    const options = [...new Set([pick, ...best, ...ok, ...all].filter(Boolean).map(x => x.v))].slice(0, 4);
    // không thấy dòng tổng và chỉ có số đọc tạm: để người dùng chọn, không tự điền
    return { v: pick && !(pick.rough && !best[0]) ? pick.v : 0, sign: signed ? signed.sign : '', sure: !!best[0] && !best[0].rough, options };
  }

  function date(lines, today) {
    const c = [];
    lines.forEach((l, i) => {
      const t = strip(l);
      const add = (d, m, y) => { d = +d; m = +m; y = +y; if (y < 100) y += 2000; const x = new Date(y, m - 1, d); const age = (today - x) / 864e5;
        if (x.getMonth() === m - 1 && x.getDate() === d && age > -1 && age < 800) c.push({ x, s: (/ngay|date|thoi gian|gio/.test(t) ? 2 : 0) + (/\d{1,2}[:h]\d\d/.test(t) ? 1 : 0) - i / 1000 }); };
      // bỏ giờ trước, để "09:12 - 15/12/2026" không bị ghép phút 12 với ngày 15
      const u = t.replace(/\d{1,2}\s?[:h]\s?\d{2}(?:\s?:\s?\d{2})?(?!\d)/g, x => ' '.repeat(x.length)).replace(/(^|\s)[\-–](?=\s)/g, '$1 ');
      for (const m of u.matchAll(/(?<!\d)(\d{1,2})\s?[\/.\-]\s?(\d{1,2})\s?[\/.\-]\s?(20\d\d|\d\d)(?!\d)/g)) add(m[1], m[2], m[3]);
      for (const m of u.matchAll(/(?<!\d)(20\d\d)[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?!\d)/g)) add(m[3], m[2], m[1]);
      for (const m of u.matchAll(/(\d{1,2})\s*(?:thang|thg|,? ?th)\s*(\d{1,2}),?\s*(?:nam\s*)?(20\d\d)/g)) add(m[1], m[2], m[3]);
    });
    c.sort((a, b) => b.s - a.s);
    return c.length ? VN.iso(c[0].x) : '';
  }

  // Chữ in không dấu thì giữ nguyên, kể cả khi bộ đọc chữ tự thêm dấu (Statement._.unmark)
  const unmark = s => { const S = (typeof window === 'undefined' ? globalThis : window).Statement; return S && S._ ? S._.unmark(s) : s; }, marked = s => strip(s) !== s.normalize('NFC').toLowerCase();
  const nice = s => { s = unmark(s).replace(/[^\p{L}\p{N}&.'()\- ]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.\-']+|[\s.\-']+$/g, ''); return marked(s) && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(\-])\p{L}/gu, c => c.toUpperCase()) : s; };
  function shop(lines) {
    const flat = ' ' + strip(lines.join(' ')).replace(/[^a-z0-9]+/g, ' ') + ' ', top = ' ' + strip(lines.slice(0, 8).join(' ')).replace(/[^a-z0-9]+/g, ' ') + ' ';
    for (const hay of [top, flat]) { const b = BRANDS.filter(b => hay.includes(' ' + strip(b).replace(/[^a-z0-9]+/g, ' ').trim() + ' ') && strip(b).length > 3).sort((x, y) => y.length - x.length)[0]; if (!b) continue;
      const l = marked(b) && lines.map(unmark).find(l => strip(l).replace(/[^a-z0-9]+/g, ' ').includes(strip(b).replace(/[^a-z0-9]+/g, ' ').trim())); if (!l || marked(l)) return b;
      const p = b.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'); return l === l.toUpperCase() ? p.toUpperCase() : p; }
    const no = /hoa don|phieu|bien lai|receipt|invoice|bill|dia chi|duong|phuong|quan \d|tp\.|ngay|thoi gian|so hd|ban:|ban so|thu ngan|nhan vien|cashier|hotline|\bsdt|dien thoai|\btel|mst|ma so thue|www|http|thanh cong|giao dich|wifi|xin chao|cam on|chi nhanh|\bcn\b/;
    for (const l of lines.slice(0, 7)) { const t = strip(l), n = (t.match(/[a-z]/g) || []).length, dg = (t.match(/\d/g) || []).length; if (n >= 4 && dg <= 2 && n / t.replace(/\s/g, '').length > .75 && !no.test(t)) return nice(l).slice(0, 60); }
    return '';
  }

  VN.receipt = function (text, sources, today, rules) {
    today = today || new Date();
    const lines = text.normalize('NFC').split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim()).filter(l => /[\p{L}\p{N}]/u.test(l));
    const t = strip(lines.join('\n')), live = sources.filter(s => !s.hidden), T = total(lines);
    const bank = /chuyen (khoan|tien)|giao dich thanh cong|nguoi (nhan|huong|thu huong)|tai khoan (nguon|nhan|thu huong)|bien dong|noi dung (chuyen|giao dich)/.test(t);
    const income = bank ? T.sign === '+' || /nhan tien thanh cong|da nhan|tien vao|ghi co/.test(t) : /phieu hoan|hoan tien thanh cong/.test(t);
    const type = income ? 'thu' : 'chi';
    const after = re => { const i = lines.findIndex(l => re.test(strip(l))); if (i < 0) return ''; const m = re.exec(strip(lines[i])), r = lines[i].slice(m.index + m[0].length).replace(/^[\s:.\-]+/, ''); return r.length > 2 ? r : lines[i + 1] || ''; };
    let desc = bank ? nice(after(/noi dung( chuyen (khoan|tien)| giao dich| ck)?|loi nhan|ghi chu/)).slice(0, 80) : '';
    if (bank && (desc.length < 3 || /^[\d\s]+$/.test(desc))) { const who = nice(after(/(ten )?nguoi (nhan|thu huong|huong)|chuyen den|toi/)).slice(0, 60); desc = who && !/^\d/.test(who) ? (income ? 'Nhận từ ' : 'Chuyển cho ') + who : 'Chuyển khoản'; }
    const name = bank ? desc : shop(lines); desc = name || 'Hóa đơn';
    // Danh mục: tên cửa hàng trước, rồi đến các món trên hóa đơn
    let k = name ? VN.classify(name, type, rules) : { sure: false };
    if (!k.sure && type === 'chi') {
      const hit = CAT.find(c => c[0].test(strip(name))) || CAT.find(c => c[0].test(t) && !bank);
      const vote = {}; lines.forEach(l => { if (money(l).length || /\p{L}{3}/u.test(l)) { if (/hoa don|dia chi|duong|thanh toan|tong|tien|thue|cam on|quy khach/.test(strip(l))) return; const c = VN.classify(l.replace(/[\d.,]+/g, ' '), type, []); if (c.sure) vote[c.cat] = (vote[c.cat] || 0) + 1; } });
      const v = Object.entries(vote).sort((a, b) => b[1] - a[1])[0];
      k = CAT.some(c => c === hit && c[0].test(strip(name))) ? { cat: hit[1] } : v && !bank ? { cat: v[0] } : hit ? { cat: hit[1] } : bank ? k : { cat: VN.OTHER.chi };
    }
    let src = '', cand = [];
    for (const l of lines) { const s = strip(l);
      if (/(^|\s)0\s?(d|vnd)?$/.test(s) || !bank && /dia chi|thanh vien|tich diem/.test(s)) continue;
      const f = VN.findSource(/\b(visa|mastercard|jcb)\b/.test(s) ? l + ' thẻ tín dụng' : l, live); if (f.id) { src = f.id; break; } if (f.cand.length && (!cand.length || f.cand.length < cand.length)) cand = f.cand; }
    return { type, amount: T.v, sure: T.sure, options: T.options, desc, cat: k.cat || VN.OTHER[type], date: date(lines, today) || VN.iso(today), dated: !!date(lines, today), src, to: '', cand: src ? [] : cand, said: '' };
  };
})((typeof window === 'undefined' ? globalThis : window).VN);
