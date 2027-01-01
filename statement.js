// Nhập giao dịch của một thẻ từ ảnh chụp màn hình, PDF sao kê, Excel hoặc CSV. Tất cả chạy trên máy.
// Phần nhận dạng là hàm thuần (parseLines, parseGrid, merge, toItems), chạy được trong node.
// Phần tải thư viện (pdf.js, SheetJS, OCR) nằm ở cuối tệp. Không dùng lookbehind.
(function (root) {
  const VN = root.VN, strip = s => VN.strip(String(s == null ? '' : s)), pad = n => String(n).padStart(2, '0');
  const err = (code, o) => Object.assign(new Error(code), { code }, o);
  const DAY = 864e5, num = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY, iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const dayOf = t => !t ? VN.iso(new Date()) : typeof t === 'string' ? t.slice(0, 10) : VN.iso(t);
  const letters = s => (strip(s).match(/[a-z]/g) || []).length;

  // ---------- ngày ----------
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }, MN = Object.keys(MON).join('|');
  const real = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return m >= 1 && m <= 12 && d >= 1 && x.getUTCMonth() === m - 1; };
  const blank = (s, a, b) => s.slice(0, a) + ' '.repeat(b - a) + s.slice(b);
  // Các ngày trong một dòng: [{ a, b, d, m, y (0 nếu thiếu), rel }]. short: cho phép dd/mm không năm ở vị trí bất kỳ
  function dates(text, short) {
    let s = strip(text), out = [];
    const take = (re, f) => { for (const m of [...s.matchAll(re)]) { const p = (m[1] || '').length, a = m.index + p, b = m.index + m[0].length, r = f(m); if (!r) continue; if (r.rel === undefined && !(r.d >= 1 && r.d <= 31 && r.m >= 1 && r.m <= 31)) continue; out.push({ a, b, ...r }); s = blank(s, a, b); } };
    const yr = y => !y ? 0 : +y < 100 ? 2000 + +y : +y;
    take(/(^|[^\d.,\/])(20\d\d)[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?!\d)/g, m => ({ y: +m[2], m: +m[3], d: +m[4], iso: true }));
    take(/(^|[^\d.,\/])(\d{1,2})\s?([\/.\-])\s?(\d{1,2})\s?[\/.\-]\s?(20\d\d|\d\d)(?![\d]|[.,]\d)/g, m => ({ d: +m[2], m: +m[4], y: yr(m[5]) }));
    take(/(^|[^\da-z:])(\d{1,2})\s*(?:thang|thg|th|t)\.?\s*(\d{1,2})(?!\d|[.,]\d{1,3}(?!\d))(?:[,\s\-\/]*(?:nam\s*)?(20\d\d))?/g, m => ({ d: +m[2], m: +m[3], y: yr(m[4]) }));
    take(new RegExp('(^|[^\\da-z])(\\d{1,2})[\\s\\-\\/]?(' + MN + ')[a-z]*(?:[\\s,]+(20\\d\\d)|[\\-\\/]?(20\\d\\d|\\d\\d))?(?![\\da-z])', 'g'), m => ({ d: +m[2], m: MON[m[3]], y: yr(m[4] || m[5]) }));
    take(new RegExp('(^|[^\\da-z])(' + MN + ')[a-z]*\\.?\\s(\\d{1,2})(?:,?\\s(20\\d\\d))?(?![\\d:])', 'g'), m => ({ d: +m[3], m: MON[m[2]], y: yr(m[4]) }));
    take(short ? /(^|[\s(\t])(\d{1,2})\/(\d{1,2})(?![\d\/]|[.,]\d)/g : /(^\s*)(\d{1,2})\/(\d{1,2})(?![\d\/]|[.,]\d)/g, m => ({ d: +m[2], m: +m[3], y: 0 }));
    take(/(^\s*)(\d\d)-(\d\d)(?=\s|$)/g, m => ({ d: +m[2], m: +m[3], y: 0 }));
    take(/(^|[^a-z])(hom nay|today|hom qua|yesterday|hom kia)(?![a-z])/g, m => ({ rel: /nay|today/.test(m[2]) ? 0 : /kia/.test(m[2]) ? 2 : 1 }));
    return out.sort((x, y) => x.a - y.a);
  }
  const TIME = /(^|[^\d:.,\/])((?:[01]?\d|2[0-3])\s?[:h]\s?[0-5]\d(?:\s?:\s?[0-5]\d)?)(?![\d\/]|[.,]\d)(?:\s?(am|pm|sa|ch)(?![a-z]))?/;
  const clock = t => { const m = TIME.exec(strip(t)); return m ? m[2].replace(/\s/g, '').replace('h', ':').replace(/^(\d):/, '0$1:').slice(0, 5) : ''; };
  // Suy năm và kiểm tra ngày. c: { today, from, to, mdy }
  function fix(x, c) {
    if (!x) return { date: '', sure: false };
    if (x.rel !== undefined) return { date: iso(num(c.today) - x.rel), sure: true };
    let { d, m, y } = x, sure = true; if (c.mdy && !x.iso || m > 12 && d <= 12) [d, m] = [m, d];
    if (!y) { // năm gần nhất sao cho ngày không nằm sau cuối kỳ sao kê (hoặc hôm nay)
      const end = num(c.to || c.today) + (c.to ? 3 : 1); y = +(c.to || c.today).slice(0, 4) + 1;
      while (y > 2000 && !(real(y, m, d) && num(`${y}-${pad(m)}-${pad(d)}`) <= end)) y--;
    }
    if (!real(y, m, d)) return { date: '', sure: false };
    const s = `${y}-${pad(m)}-${pad(d)}`, n = num(s);
    if (n > num(c.today) + 1 || n < num(c.today) - 366 * 12) sure = false;
    if (c.from && c.to && (n < num(c.from) - 100 || n > num(c.to) + 10)) sure = false;
    return { date: s, sure };
  }

  // ---------- số tiền ----------
  const CUR = 'vnđ|vnd|đồng|đ|₫|usd|us\\$|eur|jpy|krw|thb|sgd|myr|cny|rmb|gbp|aud|cad|hkd|twd|idr|php|khr|lak|chf|nzd|inr|[$€£¥₩฿]', SYM = { '$': 'USD', 'US$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₩': 'KRW', '฿': 'THB', RMB: 'CNY' };
  const VND = /^(vnđ|vnd|đồng|đ|₫|d)$/i, cur = s => !s ? '' : VND.test(s) ? 'VND' : SYM[s.toUpperCase()] || s.toUpperCase();
  const NUM = /\d{1,3}(?:[.,]\s?\d{3})+(?:[.,]\d{1,2}(?!\d))?|\d{1,3}(?: \d{3})+(?=\s?(?:đ|₫|vnd))|\d+[.,]\d{1,2}(?!\d)|\d+/gi;
  const PRE = new RegExp('(?:^|[\\s(])((?:cr|dr)(?=[\\s:]))?[\\s:]*([+\\-−–—~])?\\s?(?:(' + CUR + ')\\s?)?([+\\-−–—~])?\\s?(\\()?$', 'i');
  const POST = new RegExp('^(\\s?\\))?(?:(-)(?![\\d\\p{L}]))?(?:\\s?(' + CUR + ')(?![\\p{L}\\d]))?(?:\\s?(cr|dr|c|d|\\+|-)(?![\\p{L}\\d]))?', 'iu');
  const value = s => { s = s.replace(/\s/g, ''); const m = /^(.*)[.,](\d{1,2})$/.exec(s); return m ? { v: +(m[1].replace(/[.,]/g, '') + '.' + m[2]), dec: true } : { v: +s.replace(/[.,]/g, ''), dec: false }; };
  // Mọi số tiền trong dòng: [{ a, b, v, cur, sign, cr, odd }]
  function money(text, ocr) {
    // vạch ngăn dính trước số ("l-12,000đ", "|345,000đ"). Vạch rồi chỉ 1-2 chữ số, không dấu: có thể là số 1, để dòng đó cho cột đọc lại
    const s = String(text).replace(/(^|\s)[l|I!¦¡]+(?=(?:[+\-−–—~]\s?\d{1,3}|\d{3})(?:[.,]\d{3})+(?!\d{2}))/g, (m, a) => ' '.repeat(m.length)), out = []; let end = 0;
    for (const m of s.matchAll(NUM)) {
      let a = m.index, b = a + m[0].length, odd = /^0\d*[.,]\d{3}/.test(m[0]); const before = s.slice(end, a), p = PRE.exec(before);
      if (!p) continue;
      if (/\d/.test(s[b] || '')) { if (ocr && /[.,]\d{3}$/.test(m[0]) && /^\d(?=\s|$)/.test(s.slice(b))) { odd = true; b++; } else continue; } // "148.7004": chữ đ bị đọc thành số
      let q = POST.exec(s.slice(b)); if (q[3] && !p[3] && /^\s+\d+[.,]\d\d(?!\d)/.test(s.slice(b + q[0].length)) && !/^\d{1,3}[.,]\d\d$/.test(m[0])) q = ['', '', '', '', ''];  // "305,000 USD 12.00"
      if (/^[.,][^\s\d]/.test(s.slice(b)) && /\d/.test(s.slice(b, b + 5))) continue; // "1,234,ó78": số đọc hỏng, không lấy phần cụt
      const c = p[3] || q[3] || '', grouped = /[., ]\s?\d{3}/.test(m[0]), x = value(m[0]);
      if (!grouped && !x.dec && !c) continue;                                  // số trần: mã, số lượng
      if (!c && /^\s?(?:%|[\/:*#\-]\d|\p{L})/u.test(s.slice(b)) && !/^(?:cr|dr)/i.test(s.slice(b).trim())) if (/^(?:%|[\/:*#]|\p{L})/u.test(s.slice(b))) continue;
      if (/^\s?%/.test(s.slice(b))) continue;
      if (!x.v && !x.dec && !c) continue;
      const neg = /[\-−–—~]/, plus = p[2] === '+' || p[4] === '+' || q[4] === '+', minus = neg.test((p[2] || '') + (p[4] || '') + (q[2] || '')) || q[4] === '-' || !!(p[5] && q[1]);
      out.push({ a: a - (p[0].length - (/^[\s]/.test(p[0]) ? 1 : 0)), b: b + q[0].length, v: x.v, dec: x.dec, cur: cur(c), sign: plus ? '+' : minus ? '-' : '', cr: /^c/i.test(p[1] || q[4] || '') ? 'cr' : /^d/i.test(p[1] || q[4] || '') ? 'dr' : '', odd }); end = b + q[0].length;
    }
    // "0.00", "12.00" không có loại tiền: để nơi gọi quyết định
    return out;
  }
  const isFx = t => t.cur && t.cur !== 'VND', isV = t => t.cur === 'VND' || !t.cur && (t.v >= 1000 || !t.dec);
  const fxText = t => `${t.cur || '?'} ${t.dec ? t.v.toFixed(2) : t.v}`;

  // ---------- dòng không phải giao dịch ----------
  const SUM = /du no|so du|\bdu (dau|cuoi)\b|balance|han muc|credit limit|available|toi thieu|minimum|tong (cong|so|tien|phat|chi|thu|du|gia|thanh|hoan|no|co)|\btong\b\s*(?:$|[:\/\d])|sub ?total|\btotal\b|da thanh toan|paid during|da chi tieu|chi tieu thang|con lai|kha dung|phai thanh toan|can thanh toan|amount due|den han|due date|han thanh toan|thanh toan truoc|please pay|ky sao ke|statement (date|period|balance)|ngay (lap|chot|in|sao ke|den han)|sao ke|so the\b|card (no|number)|so tai khoan|account n|diem thuong|diem tich|reward|bonus point|loyalty|points? (earned|balance)|cong don|mang sang|carried forward|brought forward|ty gia|exchange rate|lai suat|interest rate|annual percentage/;
  const CHROME = /^(trang|page)\s*\d|hotline|tong dai|www\.|https?:|@|ma so thue|dia chi|address|khach hang|quy khach|customer|kinh gui|\bdear\b|luu y|\bnote\b|lien he|contact|ngan hang tmcp|joint stock|swift|chu the|cardholder|\btrang \d+ ?\/ ?\d+|page \d+ of|chung tu nay|signature|giao dich gan day|lich su giao dich|tat ca giao dich|xem (tat ca|them|chi tiet)|tim kiem|bo loc|search|recent transactions|^(trang chu|tien ich|cai dat|thong bao|tai khoan|the cua toi|giao dich|uu dai|chuyen tien|thanh toan|quet qr|home|menu|back|quay lai)$/;
  const HEAD = [['date', /ngay (gd|giao dich|mua|thuc hien)|trans(action)?\.? ?date|date of trans|^ngay$|^date$|thoi gian/], ['post', /hach toan|he thong|ghi so|cap nhat|post(ing|ed)?\.? ?date|value date|hieu luc|process(ing)? date|ngay ghi/], ['desc', /dien giai|noi dung|mo ta|chi tiet|description|detail|merchant|don vi chap nhan|narrative|^giao dich$|ten giao dich/], ['amt', /so tien|amount|ghi no|ghi co|debit|credit|gia tri|quy doi|phat sinh/]];
  const headerScore = t => HEAD.filter(h => h[1].test(t) || h[0] === 'date' && /(^|\s)ngay(\s|$)/.test(t)).length;
  const isHeader = t => headerScore(t) >= 2 && !/20\d\d|\d{3}/.test(t);
  const colRole = t => /nguyen te|so tien goc|original|foreign|ngoai te/.test(t) ? 'fx' : /quy doi/.test(t) ? 'vnd' : /ghi no|phat sinh no|debit|tien ra|chi ra|so tien chi|^no$|^chi$/.test(t) ? 'debit' : /ghi co|phat sinh co|tien vao|so tien thu|^credit$|credit amount|^co$|^thu$|\bcredit\b(?! card)/.test(t) ? 'credit' : /^phi$|^fee|phi giao dich/.test(t) ? 'fee' : /so du|balance|du no/.test(t) ? 'bal' : /\(?vnd\)?|thanh toan|statement amount|billing/.test(t) && /so tien|amount|vnd/.test(t) ? 'vnd' : /so tien|amount|gia tri|phat sinh/.test(t) ? 'amt' : '';

  const BANKS = [['MSB', /\bmsb\b|maritime/], ['VIB', /\bvib\b/], ['HSBC', /\bhsbc\b/], ['Sacombank', /sacombank/], ['Techcombank', /techcombank/], ['VPBank', /vpbank/], ['TPBank', /tpbank/], ['Vietcombank', /vietcombank|\bvcb\b/], ['VietinBank', /vietinbank/], ['BIDV', /\bbidv\b/], ['ACB', /\bacb\b/], ['MB', /\bmb ?bank\b|mbbank/], ['SHB', /\bshb\b/], ['Eximbank', /eximbank/], ['OCB', /\bocb\b/], ['HDBank', /hdbank/], ['SeABank', /seabank/], ['Shinhan Bank', /shinhan/], ['Standard Chartered', /standard chartered/], ['UOB', /\buob\b/], ['LPBank', /lpbank/], ['Cake', /cake by/], ['Home Credit', /home credit/], ['FE Credit', /fe credit/]];
  const bankOf = t => { let best = '', n = 0; for (const [name, re] of BANKS) { const k = (t.match(new RegExp(re.source, 'g')) || []).length; if (k > n) { best = name; n = k; } } return best; };

  // Kỳ sao kê, tổng phát sinh, kiểu ngày
  function context(lines, today) {
    const m = { bank: bankOf(strip(lines.slice(0, 40).join('\n'))), from: '', to: '', total: null }, c = { today, from: '', to: '', mdy: false };
    let a12 = 0, b12 = 0, rank = 0; m.rank = 0; for (const l of lines) for (const d of dates(l)) if (!d.iso && d.y && d.rel === undefined) { if (d.d > 12) a12++; if (d.m > 12) b12++; }
    c.mdy = b12 > 1 && !a12;
    lines.forEach((l, i) => {
      const t = strip(l), near = t + ' ' + strip(lines[i + 1] || '');
      if (!c.to || c.one) {
        const range = /ky sao ke|statement period|tu ngay|from|period|giai doan|thoi gian|den ngay/.test(t), ds = dates(range ? l + '\n' + (dates(l, true).length < 2 ? lines[i + 1] || '' : '') : l, true).filter(d => d.y);
        if (range && ds.length >= 2) { const p = fix(ds[0], { today, mdy: c.mdy }), q = fix(ds[1], { today, mdy: c.mdy }), n = p.date && q.date ? num(q.date) - num(p.date) : -1; if (n > 0 && n < 370) { c.from = p.date; c.to = q.date; c.one = false; } }
        else if (!c.to && /ngay (lap|chot|sao ke|in sao ke)|statement date/.test(t)) { const d = dates(ds.length ? l : lines[i + 1] || '', true).filter(d => d.y)[0], q = d && fix(d, { today, mdy: c.mdy }); if (q && q.date) { c.to = q.date; c.from = iso(num(q.date) - 31); c.one = true; } }
      }
      const r = /total debit|phat sinh trong ky|tong (so tien )?(phat sinh|ghi) no|tong phat sinh(?! co)|tong chi tieu|total (purchase|spending)/.test(t) ? 3 : /tong (cong|so tien|gia tri)|^total\b/.test(t) && !/co\b|credit|limit|thanh toan|diem|point|du no|due/.test(t) ? 1 : 0;
      if (r > rank) { const x = money(l).filter(isV); const y = x.length ? x : headerScore(near) < 2 && !dates(lines[i + 1] || '').length ? money(lines[i + 1] || '').filter(isV) : []; if (y.length) { rank = m.rank = r; m.total = Math.round(y[0].v); } }
    });
    delete c.one; m.from = c.from; m.to = c.to; return { m, c };
  }

  // ---------- chiều tiền ----------
  const PAY = /payment.{0,12}(received|thank)|thank you|thanh toan (du no|the td|the tin dung|the\b(?! cao)|sao ke|no the|khoan vay the|toan bo du no)|tra no( the)?|nop tien( mat)? vao|tt (the td|the tin dung|du no)|(thu|trich) no (tu dong|the)|auto ?(debit|pay)|credit card payment|card repayment|repayment|tat toan du no/;
  const BACK = /hoan (tien|phi|tra|lai|ung)|refund|reversal|reversed|cash ?back|tra hang|huy (giao dich|gd)|void|chargeback|dao giao dich|\breturn(ed)?\b/;
  const FEE = /phi (thuong nien|hoi vien|giao dich|gd|chuyen doi|quan ly|xu ly|cham|phat|rut|ung|ngoai te|sms|dich vu|phat hanh|tra cham|cap lai|vuot|thanh toan|tra gop|bao hiem)|annual fee|late (payment )?(fee|charge)|\bfees?\b|finance charge|interest( charge)?|service charge|tien lai|\blai (phat sinh|trong han|qua han|the|suat|mua|rut|tin dung|vay|cham)|^lai$|\bvat\b|thue gtgt|penalty/;
  const CASH = /rut tien|ung tien|cash advance|atm (withdraw|cash)|withdrawal|cash disbursement|^atm\b/;
  const PLAN = /tra gop|tra truoc|installment|instalment|\bepp\b|\bipp\b|\btrg\b|\bky (thu )?\d{1,2} ?[\/]|(^|\s)\d{1,2}\/\d{1,2} (ky|thang)|easy ?pay/;
  // Trong một tệp: dấu trừ là tiền ra (app ngân hàng) hay tiền về thẻ (sao kê)? Xem số đông.
  function direct(list) {
    const n = { '-': 0, '+': 0, '': 0 }; let g = 0; list.forEach(e => { if (!e.side) { if (e.green && !e.sign) g++; else n[e.sign]++; } });
    const minusOut = g > 0 && n['-'] > 0 || n['-'] >= n[''] || n['+'] > 0 && n['+'] + n['-'] >= n[''];
    for (const e of list) {
      const t = strip(e.desc), back = BACK.test(t), pay = !back && PAY.test(t) && !FEE.test(t.replace(/thank you/, '')), known = back || pay;
      let d = '', ok = true;
      if (e.side) d = e.side; else if (e.cr) d = e.cr === 'cr' ? 'in' : 'out';
      else if (e.green) { d = 'in'; if (e.sign === '-') { ok = false; e.note = e.note || 'Số màu xanh nhưng có dấu trừ'; d = 'out'; } }
      else if (e.sign === '+') { d = 'in'; if (n['+'] > 2 && !n['-'] && !known && n['+'] > n['']) { d = 'out'; ok = false; } }
      else if (e.sign === '-') { d = minusOut ? 'out' : 'in'; if (!minusOut && !known) ok = false; }
      else if (e.cell && n['-'] > 1 && n['-'] > n['']) { d = 'in'; ok = known; if (!ok) e.note = e.note || 'Không có dấu trừ như các khoản khác nên coi là tiền vào'; } // ô tiền đọc lại rõ ràng không có dấu
      else d = known ? 'in' : 'out';
      if (known && d === 'out' && !e.green && !(FEE.test(t))) { if (pay || e.sign === '-' || !e.sign) { if (e.side || e.cr) ok = false; else { d = 'in'; ok = e.sign === '' || !minusOut; } } else ok = false; }
      if (minusOut && n['-'] > 1 && !e.sign && !e.green && !e.cell && !e.cr && !e.side && !known) { ok = false; e.note = e.note || 'Không thấy dấu trừ, kiểm tra là chi hay thu'; }
      e.dir = d; if (!ok) { e.sure = false; e.note = e.note || 'Chưa chắc là tiền ra hay tiền về thẻ'; }
    }
  }
  // Chọn số VNĐ trong các số của một khoản; cái còn lại là ngoại tệ
  function choose(ts) {
    const fx = ts.filter(isFx), v = ts.filter(t => !isFx(t)), big = v.filter(isV), small = v.filter(t => !isV(t));
    const r = { fx: fx[0] ? fxText(fx[0]) : '', sure: true, note: '', pick: null, side: '' };
    const roles = v.filter(t => t.role);
    if (roles.some(t => /debit|credit|vnd|amt/.test(t.role))) {
      const by = k => roles.find(t => t.role === k && t.v > 0), db = by('debit'), cr = by('credit');
      r.pick = db || cr || by('vnd') || by('amt'); if (db && !cr) r.side = 'out'; else if (cr && !db) r.side = 'in'; else if (db && cr) { r.sure = false; r.note = 'Dòng có cả ghi nợ và ghi có'; }
      const f = roles.find(t => t.role === 'fx'); if (!r.fx && f && f.v > 0 && r.pick && Math.abs(f.v - r.pick.v) > 1) r.fx = fxText(f);
      if (r.pick && r.pick.sign && r.side === 'out' && r.pick.sign === '-') r.side = ''; // ghi nợ mà âm: để dấu quyết định
      if (r.pick) { if (!isV(r.pick) && r.pick.v < 1000 && r.pick.role !== 'vnd') { r.fx = r.fx || fxText(r.pick); r.pick = null; } return r; }
    }
    if (big.length) {
      const nz = big.filter(t => t.v > 0), u = [...new Set(nz.map(t => Math.round(t.v)))];
      r.pick = nz[nz.length - 1] || null;
      if (u.length > 1) { const tagged = nz.filter(t => t.cur === 'VND'); if (tagged.length === 1) r.pick = tagged[0]; else { r.sure = false; r.note = 'Dòng có nhiều số tiền'; } }
      if (!r.fx && small.some(t => t.v > 0)) { r.fx = fxText(small.find(t => t.v > 0)); }
      return r;
    }
    if (!r.fx && small[0] && small.some(t => t.v > 0)) r.fx = fxText(small.find(t => t.v > 0));
    return r;
  }

  // ---------- chữ thành dòng ----------
  // cells [{ t, x, x2, y, h }] -> dòng theo trục y; khoảng trống lớn giữa hai ô thành tab
  function rowsFrom(cells) {
    const c = cells.filter(q => q.t && q.t.trim()).map(q => ({ ...q, t: q.t.normalize('NFC') })).sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2)), rows = [];
    const hs = c.map(q => q.h).sort((a, b) => a - b), H = hs[hs.length >> 1] || 10;
    for (const q of c) { const m = q.y + q.h / 2, r = rows.slice(-4).reverse().find(r => Math.abs(r.m - m) < Math.min(H, Math.max(q.h, 1)) * .45 && !r.c.some(z => Math.min(z.x2, q.x2) - Math.max(z.x, q.x) > Math.min(z.x2 - z.x, q.x2 - q.x) * .5)); if (r) { r.c.push(q); r.m = (r.m * (r.c.length - 1) + m) / r.c.length; } else rows.push({ m, c: [q] }); }
    return rows.sort((a, b) => a.m - b.m).map(r => {
      r.c.sort((a, b) => a.x - b.x); let text = '', last = null; const out = [];
      for (const q of r.c) {
        const gap = last ? q.x - last.x2 : 0, unit = Math.max(q.h, 1);
        if (last && gap < unit * 1.1) { const sp = gap > unit * .12 || /\s$/.test(last.t) || /^\s/.test(q.t); const add = (sp ? ' ' : '') + q.t.trim(); last.t = last.t.trimEnd() + add; last.x2 = q.x2; last.conf = Math.min(last.conf ?? 100, q.conf ?? 100); last.h = Math.max(last.h, q.h); }
        else { last = { ...q, t: q.t.trim() }; out.push(last); }
      }
      for (const q of out) { if (text) text += '\t'; q.a = text.length; text += q.t; q.b = text.length; }
      return { text, cells: out, y: Math.min(...out.map(q => q.y)), h: Math.max(...out.map(q => q.h)) };
    });
  }

  // Kết quả OCR.lines -> dòng: giữ các từ tesseract đã xếp chung một dòng (ảnh nghiêng), bỏ rác do biểu tượng
  function fromOCR(ls) {
    const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], all = ls.flatMap(l => l.cells); if (!all.length) return []; const H = mid(all.map(q => q.h));
    const btn = /(^|\s)(chuyển (đổi )?trả góp|trả góp ngay)/i, fix = root.OCR && root.OCR.fixNum || (t => t);
    return rowsFrom(ls.flatMap(l => { const at = btn.exec(l.cells.map(q => q.t).join(' ')); let n = -1; const c = l.cells.filter(q => { const a = n + 1; n = a + q.t.length; return !at || n <= at.index || /\d[.,]\d{3}/.test(q.t); }).map(q => ({ ...q, t: fix(q.t) })).filter((q, i, z) => !(at && z.length === 1 && q.t.length < 4)).filter(q => /[\p{L}\p{N}+\-−–—•*?]/u.test(q.t) && !(q.h > H * 2.1 && (q.conf < 70 || q.t.length < 4))); if (!c.length) return []; const h = mid(c.map(q => q.h)), m = mid(c.map(q => q.y + q.h / 2)); return c.map(q => ({ ...q, y: m - h / 2, h })); }));
  }

  // Hai mẩu ở giữa hai khoản: cắt ở khoảng trống lớn nhất. Trả về số dòng thuộc khoản trên.
  function cut(a, mid, b) {
    if (!mid.length) return 0;
    const all = [a, ...mid, b]; if (all.some(l => l.y === undefined)) return -1;
    const g = all.slice(1).map((l, i) => l.y + l.h / 2 - all[i].y - all[i].h / 2), k = g.indexOf(Math.max(...g)), rest = g.filter((_, i) => i !== k);
    return g[k] > Math.max(...rest) * 1.18 ? k : -1;
  }

  // ---------- bảng: mỗi khoản có ngày ở đầu dòng ----------
  const LEAD = /^\s*(?:(?:stt|no)?\s*\d{1,3}[\s.)\t|]+)?/i;
  function lead(text) { // các ngày mở đầu dòng
    const ds = dates(text), out = []; let p = 0;
    const st = LEAD.exec(text)[0].length; if (ds[0] && ds[0].a > 0 && ds[0].a <= st + 1) p = ds[0].a;
    for (const d of ds) { if (d.rel !== undefined || /[^\s|\-–:,.]/.test(text.slice(p, d.a).replace(TIME, ''))) break; out.push(d); p = d.b; if (out.length === 2) break;
      const t = /^\s*[,\-–]?\s*\d{1,2}:\d{2}(:\d{2})?/.exec(text.slice(p)); if (t) p += t[0].length; }
    // ngày thứ hai dạng dd/mm không năm
    if (out.length === 1 && !out[0].y) { const r = /^[\s|\-–]+/.exec(text.slice(p)), q = r && dates(text.slice(p + r[0].length))[0]; if (q && q.a === 0) { out.push({ ...q, a: p + r[0].length, b: p + r[0].length + q.b }); p = out[1].b; } }
    return { ds: out, end: p };
  }
  function tail(text, from, ocr) { // cụm số tiền cuối dòng
    const ts = money(text.slice(from), ocr).map(t => ({ ...t, a: t.a + from, b: t.b + from })); if (!ts.length) return { ts: [], a: text.length, b: text.length };
    let i = ts.length - 1; while (i > 0 && /^[\s|]*(?:[A-Z]{3})?[\s|]*$/.test(text.slice(ts[i - 1].b, ts[i].a))) i--;
    return { ts: ts.slice(i), a: ts[i].a, b: ts[ts.length - 1].b };
  }
  const noisy = t => SUM.test(t) || CHROME.test(t) || isHeader(t);
  function table(lines, c, skipped, ocr) {
    let cols = [], swap = false, descX = null; const tx = [], info = [];
    const roleOf = (l, t) => { if (!l.cells || !cols.length) return ''; const q = l.cells.find(q => t.b > q.a && t.a < q.b && t.b <= q.b + 1) || l.cells.find(q => t.a >= q.a - 1 && t.a < q.b); if (!q) return '';
      let best = '', bd = 1e9; for (const k of cols) { const d = Math.min(Math.abs(q.x2 - k.x2), Math.abs((q.x + q.x2) / 2 - (k.x + k.x2) / 2), Math.abs(q.x - k.x)); if (d < bd) { bd = d; best = k.role; } } return best; };
    lines.forEach((l, i) => {
      const t = strip(l.text), L = lead(l.text);
      if (!L.ds.length && isHeader(t)) {
        if (l.cells) { const f = l.cells.map(q => ({ role: colRole(strip(q.t)), x: q.x, x2: q.x2 })).filter(k => k.role); if (f.length) cols = f; const d = l.cells.find(q => HEAD[2][1].test(strip(q.t))); if (d) descX = d.x; }
        const p = HEAD[1][1].exec(t), q = HEAD[0][1].exec(t); if (p && q) swap = p.index < q.index; else if (/hach toan|ghi so|post/.test(t) && !q) swap = false;
        info[i] = { k: 'noise' }; return;
      }
      const T = tail(l.text, L.end, ocr), body = l.text.slice(L.end, T.a).replace(/[\s|]+/g, ' ').trim(), bt = strip(body), plain = strip(l.text.slice(0, T.a));
      const noise = L.ds.length ? /^(du no|so du|tong|han muc|diem)|previous balance|closing balance|opening balance|statement balance|minimum|han thanh toan|den han|due date|toi thieu|carried forward/.test(bt) && !/thanh toan du no|reversal/.test(bt) || !letters(body) && L.ds.length === 2 && !T.ts.length && /ky sao ke|period|tu ngay/.test(strip((lines[i - 1] || {}).text || '')) : noisy(T.ts.length ? plain : t);
      if (noise) { info[i] = { k: 'noise' }; if (T.ts.length) skipped.push({ raw: l.text, why: 'Dòng tổng hợp, không phải giao dịch' }); return; }
      if (L.ds.length) info[i] = { k: 'tx', L, T, body }; else info[i] = { k: 'text', T, body };
    });
    // gắn số tiền nằm ở dòng kế cho khoản chưa có số
    const anchors = info.map((x, i) => x && x.k === 'tx' ? i : -1).filter(i => i >= 0);
    const own = {}; const give = (a, i, up) => (own[a] = own[a] || []).push({ i, up });
    const fits = (l, prev) => { if (l.y === undefined || prev.y === undefined) return true; const gap = l.y + l.h / 2 - prev.y - prev.h / 2; return Math.abs(gap) < Math.max(l.h, prev.h) * 2.6 && !(descX !== null && l.cells && l.cells[0].x < descX - l.h * 3); };
    anchors.forEach((a, n) => {
      const b = anchors[n + 1] ?? lines.length, mid = []; let j = a + 1; while (j < b && info[j].k === 'text') mid.push(j++);
      const clean = j === b && b < lines.length; let k = clean ? cut(lines[a], mid.map(i => lines[i]), lines[b]) : -1;
      if (k < 0) { k = clean && !info[a].body && info[b].body ? mid.length : clean && info[a].body && !info[b].body && info[b].T.ts.length && lines[a].y === undefined ? 0 : mid.length; if (!clean) k = Math.min(k, 3); }
      let prev = lines[a]; for (let q = 0; q < k; q++) { if (!fits(lines[mid[q]], prev)) { k = q; break; } prev = lines[mid[q]]; give(a, mid[q], false); }
      prev = lines[b]; if (clean) for (let q = mid.length - 1; q >= k; q--) { if (!fits(lines[mid[q]], prev)) break; prev = lines[mid[q]]; give(b, mid[q], true); }
      if (!n && !info[a].body) { let q = a - 1, p = lines[a]; while (q >= 0 && info[q].k === 'text' && fits(lines[q], p) && a - q < 3) { p = lines[q]; give(a, q, true); q--; } }
    });
    const used = new Set(Object.values(own).flat().map(o => o.i));
    for (const a of anchors) {
      const x = info[a], mine = (own[a] || []).sort((p, q) => p.i - q.i), ups = mine.filter(o => o.up), dn = mine.filter(o => !o.up);
      let ts = x.T.ts.map(t => ({ ...t, role: roleOf(lines[a], t) })); const parts = [...ups.map(o => o.i), a, ...dn.map(o => o.i)], words = [], extra = [];
      let left = lines[a].text.slice(x.T.b).trim(); if (/^[\d\s.,()|]*$/.test(left) || letters(left) < 3) left = '';
      for (const i of parts) {
        const o = info[i]; words.push(i === a ? (o.body + ' ' + left).trim() : o.body);
        if (i !== a && o.T.ts.length) { const v = o.T.ts.map(t => ({ ...t, role: roleOf(lines[i], t) })); if (!ts.length || v.every(isFx) || /^[\s\d.,]*$/.test(o.body) && !v.some(isV)) ts = ts.concat(v); else if (letters(o.body) >= 3) extra.push({ i, v, body: o.body }); else ts = ts.concat(v); }
      }
      for (const e of extra) words.splice(words.indexOf(e.body), 1);
      const d0 = x.L.ds.length > 1 && swap ? x.L.ds[1] : x.L.ds[0], raw = parts.map(i => lines[i].text.replace(/\t/g, ' ')).join(' ');
      const D = fix(d0, c), conf = lines[a].cells ? Math.min(...lines[a].cells.filter(q => /\d/.test(q.t)).map(q => q.conf ?? 100)) : 100;
      tx.push({ raw, desc: words.filter(Boolean).join(' '), ts, D, time: clock(lines[a].text.slice(0, x.L.end + 12)), conf });
      for (const e of extra) tx.push({ raw: lines[e.i].text.replace(/\t/g, ' '), desc: e.body, ts: e.v, D: { date: D.date, sure: false }, time: '', conf: 100, note: 'Dòng này không có ngày, tạm lấy ngày của khoản trên' });
    }
    info.forEach((x, i) => { if (x && x.k === 'text' && !used.has(i) && x.T.ts.length) {
      const prev = anchors.filter(a => a < i).pop(), v = x.T.ts.some(isV);
      if (v && prev !== undefined && anchors.some(a => a > i) && letters(x.body) >= 3) tx.push({ raw: lines[i].text, desc: x.body, ts: x.T.ts, D: { date: fix(info[prev].L.ds[0], c).date, sure: false }, time: '', conf: 100, note: 'Dòng này không có ngày, tạm lấy ngày của khoản trên' });
      else skipped.push({ raw: lines[i].text, why: 'Có số tiền nhưng không có ngày giao dịch' }); } });
    return tx;
  }

  // ---------- màn hình app: tên, số tiền, ngày nằm ở các dòng khác nhau ----------
  const DULL = /^(thanh cong|hoan thanh|da (ghi no|hach toan|xu ly)|cho (xu ly|ghi no|hach toan)|dang (xu ly|cho)|pending|posted|success(ful)?|completed|the (tin dung|chinh|phu|visa|mastercard|jcb)|credit card|visa|mastercard|master card|jcb|napas|giao dich (the|thanh toan|mua hang|online|truc tuyen)|thanh toan (the|online|truc tuyen|hoa don|pos|qr)?|mua (hang|sam)( online)?|chi tieu|purchase|an uong|di chuyen|di lai|giai tri|mua sam|khac|hoa don|du lich|suc khoe|chi tiet|vnd|d)$/;
  const FAIL = /that bai|khong thanh cong|bi tu choi|tu choi|da huy|declined|failed|cancell?ed/, WAIT = /cho (xu ly|ghi no|hach toan|quyet toan)|dang (xu ly|cho)|pending|tam giu|processing/;
  const MASK = /(?:[x*•·.]{2,}\s?)+\d{3,4}|\b\d{4}\s?[x*•]{2,}[\s\dx*•]*/i;
  const tidy = s => s.replace(new RegExp(MASK.source, 'gi'), ' ').replace(/[\s|•·>»›‹«]+/g, ' ').trim();
  // bỏ rác do biểu tượng cạnh tên cửa hàng: "@) Shopee", "Ó Highlands"
  const unicon = s => { let t = s.trim().replace(/^[\\\/|'"`~_“”‘’]+(?=[\p{L}\p{N}]{2})/u, ''); for (let n = 0; n < 3; n++) { const m = /^(\S{1,3})\s+(?=\S{2})/u.exec(t); if (!m) break; const w = m[1]; if (/[^\p{L}\p{N}.&\-]/u.test(w) && !/^\(/.test(w) || /^[\p{L}]$/u.test(w) && letters(t) > 4 || /^\d$/.test(w) && letters(t) > 4 && !/^\d-/.test(t)) t = t.slice(m[0].length); else break; } return t.replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+[^\p{L}\p{N}\s]{1,2}$/u, '').trim(); };
  // lines[i].amt: số tiền đã đọc lại từ ô cắt riêng ({ v, sign, green, bad }). Có cột tiền thì chỉ các ô đó là khoản.
  function screen(lines, c, skipped, ocr, extra) {
    const col = lines.some(l => l.amt), right = Math.max(...lines.map(l => l.cells ? Math.max(...l.cells.map(q => q.x2)) : 0));
    const info = lines.map(l => {
      const ds = dates(l.text, true), all = money(l.text, ocr).filter(t => !ds.some(d => d.a < t.b && t.a < d.b)), ts = l.amt ? [l.amt] : all; let rest = l.text;
      for (const x of [...ds, ...all].sort((p, q) => q.a - p.a)) rest = blank(rest, Math.max(0, x.a), x.b);
      const time = clock(rest); if (time) { const m = TIME.exec(strip(rest)); rest = blank(rest, m.index, m.index + m[0].length); }
      rest = rest.replace(/^[\s\d]{1,3}(?=\t)/, '').replace(/(^|\s)(?:luc|thu (?:hai|ba|tu|nam|sau|bay)|chu nhat|ngay|lúc|thứ (?:hai|ba|tư|năm|sáu|bảy)|chủ nhật|ngày|t[2-7]|cn|mon|tue|wed|thu|fri|sat|sun)(?=[\s,.\-]|$)/gi, ' ').replace(/(^|\s)[,.\-–:]+(?=\s|$)/g, ' ');
      const cell = l.cells && l.cells[0], icon = cell && l.cells.length > 1 && cell.t.length <= 3 && /^/.test(cell.t) && letters(rest) > 6 ? rest.replace(cell.t, ' ') : rest;
      const name = unicon(tidy(icon)), v = l.amt ? ts : col ? [] : ts.filter(isV), f = l.amt ? all.filter(isFx) : ts.filter(t => !isV(t) && (isFx(t) || t.v > 0));
      return { l, t: strip(l.text), ds, time, ts, v, f, name: letters(name) >= 2 ? name : '', conf: l.cells ? Math.min(100, ...l.cells.filter(q => /\d/.test(q.t)).map(q => q.conf ?? 100)) : 100 };
    });
    // đánh dấu dòng tổng hợp; nhãn và số có thể nằm ở hai dòng liền nhau
    info.forEach((x, i) => {
      const payish = (PAY.test(x.t) || BACK.test(x.t)) && !/(so du|han muc|kha dung|balance)[^\d]{0,12}\d/.test(x.t);
      if (isHeader(x.t) && !x.v.length || CHROME.test(x.t.trim()) && !x.v.length) x.noise = true;
      else if (SUM.test(x.t) && !payish) { x.noise = true; const n = info[i + 1], p = info[i - 1], only = q => q && (q.v.length || q.ts.length) && !q.name && !q.ds.length && !q.time;
        if (!x.v.length) { if (only(n)) n.noise = true; else if (only(p) && !p.v.some(t => t.sign) && !info.slice(Math.max(0, i - 3), i - 1).some(q => q.name && !q.noise)) p.noise = true; } }
    });
    info.forEach(x => { if (x.l.badDay) { x.noise = false; x.ds = []; x.name = ''; x.time = ''; } });
    info.forEach(x => { if (x.noise && x.ts.length) skipped.push({ raw: x.l.text.replace(/\t/g, ' '), why: 'Dòng tổng hợp, không phải giao dịch' }); });
    const A = []; info.forEach((x, i) => { if (!x.noise && x.v.length) A.push(i); });
    info.forEach((x, i) => { if (!col && !x.noise && !x.v.length && x.f.length && !A.some(a => Math.abs(a - i) <= 2)) A.push(i); }); A.sort((a, b) => a - b);
    if (!A.length) return [];
    const isA = new Set(A), item = {}, put = (a, i) => { (item[a] = item[a] || []).push(i); };
    // dòng chỉ có ngày (không giờ, không tên): tiêu đề nhóm, trừ khi mỗi khoản đều có một dòng như vậy ngay dưới nó
    const D = info.map((x, i) => i).filter(i => info[i].ds.length && !info[i].noise && !isA.has(i)), near = i => { const p = info[i - 1], n = info[i + 1], q = info[i].l; if (q.y === undefined) return 0; if (!p) return 1; if (!n) return -1; const u = q.y - p.l.y - p.l.h, d = n.l.y - q.y - q.h; return u < d * .85 ? -1 : d < u * .85 ? 1 : 0; };
    const bare = D.filter(i => !info[i].time && !info[i].name && !info[i].f.length), low = bare.filter(i => near(i) < 0).length, per = bare.length > 1 && bare.length >= A.length * .8 && (low > bare.length / 2 || !low && bare.every(i => !near(i)) && bare[0] > A[0] && bare[bare.length - 1] > A[A.length - 1]);
    const head = new Set([...info.keys()].filter(i => info[i].l.badDay)); (per ? [] : bare.filter(i => i < A[0] || !(near(i) < 0 && bare.length >= A.length * .8))).forEach(i => head.add(i));
    const own = D.filter(i => !head.has(i)), odd = own.length && own[0] < A[0] && own[own.length - 1] < A[A.length - 1] && own.some(i => info[i].time) && own.every(i => !near(i)) && !!info[A[0]].name;
    const above = own.length ? own[0] < A[0] && own[own.length - 1] < A[A.length - 1] && !odd : false;       // ngày đứng trên khoản của nó
    const nameAbove = !info[A[0]].name && info.slice(0, A[0]).some(x => x.name && !x.noise);
    for (let n = -1; n < A.length; n++) {
      const a = n < 0 ? -1 : A[n], b = A[n + 1] ?? lines.length; let seg = []; const groups = [seg];
      for (let i = a + 1; i < b; i++) { if (info[i].noise || head.has(i)) { if (seg.length || groups.length === 1) groups.push(seg = []); } else seg.push(i); }
      const up = groups.length > 1 ? groups[0] : null, dn = groups.length > 1 ? groups[groups.length - 1] : null;
      if (groups.length > 1) { if (a >= 0) up.slice(0, 3).forEach(i => put(a, i)); if (b < lines.length) dn.slice(-3).forEach(i => put(b, i)); continue; }
      if (a < 0) { if (b < lines.length) seg.slice(-3).forEach(i => { const g = info[b].l.y === undefined ? 0 : info[b].l.y - info[i].l.y; if (!g || g < info[b].l.h * 7) put(b, i); }); continue; }
      if (b >= lines.length) { seg.slice(0, 3).forEach(i => put(a, i)); continue; }
      let k = cut(info[a].l, seg.map(i => info[i].l), info[b].l);
      if (k < 0) { k = 0; const all = !nameAbove && !above; if (all) k = seg.length; else seg.forEach((i, j) => { const x = info[i]; if (x.ds.length || x.time && !x.name ? !above : !nameAbove) k = j + 1; }); }
      seg.forEach((i, j) => put(j < k ? a : b, i));
    }
    info.forEach((x, i) => { if (x.noise && x.ds.length === 1 && x.ds[0].a < 14 && !/han|sao ke|statement|due|period/.test(x.t)) head.add(i); }); // "19/12/2026  Tổng chi 518.000đ" cũng là tiêu đề ngày
    let day = null; const days = {}; info.forEach((x, i) => { if (head.has(i)) day = x.ds[0] ? { ...x.ds[0], doubt: x.l.doubt } : null; days[i] = day; });
    const out = [];
    for (const a of A) {
      const x = info[a], mine = (item[a] || []).sort((p, q) => p - q), rel = [a, ...mine], text = rel.sort((p, q) => p - q).map(i => info[i].l.text.replace(/\t/g, ' ')).join(' '), T = strip(text);
      if (FAIL.test(T)) { skipped.push({ raw: text, why: 'Giao dịch không thành công' }); continue; }
      const dated = x.ds.length ? x : info[mine.find(i => info[i].ds.length)], dd = dated ? dated.ds[0] : days[a] || null; let Dt = fix(dd, c), note = '';
      if (Dt.date > c.today) Dt = { date: '', sure: false }; // ngày mai trở đi: đọc nhầm, không dùng
      if (!Dt.date) Dt = { date: '', sure: false }; else if (dated ? dated.l.doubt : dd.doubt) { Dt.sure = false; note = 'Đọc hai lần ra hai ngày khác nhau'; }
      else if (dated && odd && a === A[A.length - 1]) { Dt.sure = false; note = 'Ngày của khoản cuối ảnh chưa rõ'; }
      const cand = [x.name, ...mine.filter(i => i < a).reverse().map(i => info[i].name), ...mine.filter(i => i > a).map(i => info[i].name)].filter(n => n && letters(n) >= 2);
      const good = cand.filter(n => !DULL.test(strip(n).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()) && !WAIT.test(strip(n)));
      let desc = good[0] || cand[0] || ''; if (good[1] && /^(giao dich|thanh toan|mua hang|chi tieu)( (tai|cho|thanh toan|the|voi))*$/.test(strip(desc))) desc = good[1];
      // tên dài xuống dòng: dòng ngay dưới, cùng lề, trong khi dòng trên đã gần chạm cột tiền
      if (x.name && desc === x.name && x.l.cells) { let p = x.l; for (const i of mine.filter(i => i > a)) { const q = info[i], z = q.l.cells && q.l.cells[0]; if (!z || !q.name || q.ds.length || q.time || q.f.length || Math.abs(z.x - x.l.cells[0].x) > z.h * .7 || q.l.y - p.y > Math.max(p.h, z.h) * 2 || x.l.cells[0].x2 < right * .5 || DULL.test(strip(q.name))) break; desc += ' ' + q.name; p = q.l; } }
      if (x.l.amt && x.l.amt.bad) { extra && extra.miss.push({ i: a, y: Math.round(x.l.y), desc, edge: x.l.amt.edge || '', page: x.l.amt.page }); continue; }
      const fx = [...x.f, ...mine.flatMap(i => info[i].f)], ts = [...x.v.map(t => ({ ...t, cur: t.cur || 'VND' })), ...fx];
      out.push({ i: a, rel: Dt.date && dd ? dd.rel : undefined, raw: text, desc, ts, D: Dt, time: x.time || (mine.map(i => info[i].time).find(Boolean) || ''), conf: x.conf, note, tag: T, wait: WAIT.test(T) });
    }
    if (extra) extra.heads = [...head].filter(i => !info[i].noise || info[i].ds.length).map(i => { const d = info[i].l.badDay ? '' : fix(info[i].ds[0], c).date; return { i, d: d > c.today ? '' : d, rel: info[i].ds[0] && info[i].ds[0].rel }; });
    return out;
  }

  // Bộ đọc chữ tiếng Việt hay tự thêm dấu vào chữ in không dấu ("DICH VU" -> "DỊCH VỤ"). Có chữ không thể đứng không dấu trong câu có dấu
  // (vần ie, uo, ye: THUONG, DIEN; hoặc từ quen: HANG, CONG) thì cả tên là chữ không dấu: bỏ hết dấu, giữ nguyên hoa thường.
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC'), marked = s => plain(s) !== s.normalize('NFC');
  const SYL = /^(?:ngh?|[cgknpt]h|tr|gi|qu|[bcdghklmnprstvx])?[aeiouy]{1,3}(?:ng|nh|ch|[cmnpt])?$/, MUST = /^(?:ngh?|[cgknpt]h|tr|gi|[bcdghklmnprstvx])?(?:(?:ie|uo|uye)(?:ng|[cmnptu])|yen|yeu)$|^(?:cong|hang|dich|vu|banh|benh|kham|sieu|phe|xang|dau|toan|hoan|quan|phuc|duc|khach|trach|nhiem|buu|sach)$/;
  function unmark(s) {
    s = s.replace(/(^|\s)C[OƠÔÓÒỞỚỜ]{1,3}(?=\.\s?OP)|(^|\s)C[ƠÔÓÒỞỚỜ](?=\s?OP(?:MART|FOOD|XTRA|SMILE))/gu, (m, a, b) => (a || b || '') + 'CO'); // "CO.OPXTRA" hay bị đọc thành "CƠO.OPXTRA"
    if (!marked(s)) return s; let a = 0, b = 0;
    for (const w of s.match(/[\p{L}\p{M}]+/gu) || []) { if (marked(w)) { a++; continue; } const t = w.toLowerCase(); if (MUST.test(t)) return plain(s); if (w.length > 1 && SYL.test(t)) b++; }
    return a / (a + b) < (s === s.toUpperCase() ? .5 : .3) ? plain(s) : s;
  }

  // khoản thô -> Row
  function finish(tx, m, skipped, ocr) {
    const list = [];
    for (const x of tx) {
      const p = choose(x.ts), raw = x.raw.replace(/\s+/g, ' ').trim(), text = x.desc.replace(/\s+/g, ' ').replace(/^[\s\-–:|.,]+|[\s\-–:|,]+$/g, ''), desc = ocr ? unmark(text) : text;
      if (!p.pick || !(Math.round(p.pick.v) > 0)) {
        if (p.fx && x.ts.some(t => t.v > 0)) skipped.push({ raw, why: 'Chỉ có số ngoại tệ (' + p.fx + '), chưa có số VNĐ. Hãy nhập tay theo số ngân hàng quy đổi' });
        else if (letters(desc) > 2 && x.D.date) skipped.push({ raw, why: x.ts.length ? 'Số tiền bằng 0' : 'Không thấy số tiền' });
        continue;
      }
      if (letters(desc) < 2 && !ocr) { skipped.push({ raw, why: 'Không có diễn giải' }); continue; }
      const amount = Math.round(p.pick.v), low = x.conf < 55 && ocr, tiny = amount < 1000;
      const sure = (x.D.sure || !x.D.date) && p.sure && !p.pick.odd && !p.pick.note && !low && !tiny && letters(desc) >= 2 && !x.wait;
      list.push({ ...(x.rel === undefined ? {} : { rel: x.rel }), date: x.D.date, dateBy: x.D.date ? 'doc' : 'thieu', amount, dir: 'out', desc: desc || raw.slice(0, 60), raw, sure, fx: p.fx, time: x.time || '', i: x.i, green: !!p.pick.green, cell: !!p.pick.cell, sign: p.pick.sign, cr: p.pick.cr, side: p.side,
        note: x.note || p.note || p.pick.note || (x.D.date && !x.D.sure ? 'Ngày nằm ngoài kỳ, kiểm tra lại' : p.pick.odd || low ? 'Số tiền đọc từ ảnh chưa rõ' : tiny ? 'Số tiền rất nhỏ, kiểm tra lại' : x.wait ? 'Đang chờ ghi nhận, số tiền có thể đổi' : letters(desc) < 2 ? 'Không đọc được tên' : '') });
    }
    const was = list.map(e => [e.sure, e.note]); direct(list);
    // "Tổng cộng" có thể là tổng chi trừ tổng thu: quy về tổng tiền ra khi khớp
    if (m.rank === 1 && m.total) { const sum = d => list.filter(e => e.dir === d).reduce((s, e) => s + e.amount, 0), O = sum('out'), I = sum('in'); if (I && Math.abs(O - I) === m.total) m.total = O; }
    return list.map(({ sign, cr, side, note, green, cell, i, ...r }, k) => ({ ...r, ...(note ? { why: note } : {}), ...(ocr ? { _: { sign, cr, side, green, cell, i, sure: was[k][0], note: was[k][1] } } : {}) }));
  }

  // lines: [chuỗi] hoặc [{ text, cells, y, h }]
  // Màn "chi tiết một giao dịch" của app ngân hàng (MSB, VIB...): nhãn rồi giá trị, cùng dòng hoặc dòng dưới.
  // Số tiền: dòng "Số tiền" hoặc dòng tiền có dấu +/- đứng riêng; ngày: "Ngày thực hiện/giao dịch" hoặc "hh:mm - dd/mm/yyyy"; nội dung có thể nhiều dòng.
  const DL = [['amt', /^(so tien|amount|so tien giao dich)\b/], ['bill', /^(so hoa don|ma giao dich|so tham chieu|ma tham chieu|so gd|ref)/], ['mcc', /^(ma danh muc chi tieu|mcc)\b|\(mcc\)/], ['desc', /^(noi dung|mo ta|dien giai|description|content)( giao dich)?\b/],
    ['kind', /^(loai giao dich|danh muc)\b/], ['date', /^(ngay (thuc hien|giao dich|gd)|thoi gian( giao dich)?)\b/], ['stat', /^(trang thai)( giao dich)?\b/], ['card', /^(so the)\b/], ['chan', /^(kenh giao dich)\b/],
    ['end', /^(tra soat|xem them|giam ap luc|chia nho|chuyen doi|thong tin|giao dich$|chi tiet$)/]];
  function detail(lines, today, ocr) {
    const T = lines.map(l => l.text.normalize('NFC').trim()).filter(Boolean), st = T.map(t => strip(t));
    if (!st.some(t => /^(noi dung|mo ta|dien giai)/.test(t)) || !st.some(t => /^(so tien|[+\-−–]\s?\d[\d.,]*\s?(vnd|d|đ)?$)/.test(t) || /^[+\-−–]\s?\d{1,3}([.,]\d{3})+\s*(vnd|đ|d)?$/.test(t))) return null;
    // chỉ một giao dịch: sao kê/danh sách có nhiều dòng tiền thì không phải màn chi tiết
    if (T.filter(t => /(^|[^\d])\d{1,3}([.,]\d{3})+(?![\d.,])/.test(t)).length > 3) return null;
    const lab = t => { for (const [k, re] of DL) { const m = re.exec(t); if (m) return { k, rest: m.index === 0 ? m[0].length : t.length }; } return null; };
    const val = {}, L = T.map((t, i) => ({ t, s: st[i], lb: lab(st[i]) }));
    for (let i = 0; i < L.length; i++) {
      const x = L[i]; if (!x.lb || x.lb.k === 'end') continue;
      let v = x.t.slice(x.lb.rest).replace(x.lb.k === 'mcc' ? /^[\s:]*(\(mcc\))?[\s:]*/i : /^[\s:]+/, '').replace(/\s*>\s*$/, '').trim(); const out = v ? [v] : [];
      for (let j = i + 1; j < L.length && !L[j].lb && (x.lb.k === 'desc' || !out.length); j++) { out.push(L[j].t); L[j].used = 1; }
      if (val[x.lb.k] === undefined) val[x.lb.k] = out.join(' ').replace(/\s+/g, ' ').trim();
    }
    // số tiền: nhãn "Số tiền" hoặc dòng tiền đứng riêng (có dấu)
    let am = val.amt ? money(val.amt, ocr)[0] : null;
    if (!am) for (const x of L) { if (x.lb || x.used) continue; const m = /^([+\-−–])?\s?(\d{1,3}(?:[.,]\d{3})+)\s*(vnd|đ|d)?$/i.exec(x.t.replace(/\s+(?=vnd|đ)/i, ' ')); if (m) { am = { v: +m[2].replace(/[.,]/g, ''), sign: m[1] ? (m[1] === '+' ? '+' : '-') : '' }; break; } }
    if (!am || !(am.v >= 1000)) return null;
    // ngày: giá trị nhãn ngày hoặc dòng có dd/mm/yyyy (kèm giờ)
    let date = '', time = '';
    const dline = [val.date || '', ...L.filter(x => !x.lb).map(x => x.t)].find(t => /\d{1,2}\/\d{1,2}\/20\d\d/.test(t)) || '';
    const dm = /(\d{1,2})\/(\d{1,2})\/(20\d\d)/.exec(dline); if (dm && +dm[1] <= 31 && +dm[2] <= 12) date = `${dm[3]}-${String(dm[2]).padStart(2, '0')}-${String(dm[1]).padStart(2, '0')}`;
    const tm = /(^|\D)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(dline.replace(/\d{1,2}\/\d{1,2}\/20\d\d/, ' ')); if (tm) time = tm[2].padStart(2, '0') + ':' + tm[3];
    let desc = (val.desc || '').replace(/^(mua sắm|mua sam|thanh toán|thanh toan)\s+tại\s+|^(mua sam|thanh toan)\s+tai\s+/i, '').replace(/\s*MPGS-?\s*VND\s*$/i, '').replace(/\s*~\s*\d+\s*$/, '').trim();
    const t = strip(val.desc || '');
    // chiều tiền: dấu trên số; không dấu thì theo nội dung (hoàn tiền, trả nợ là tiền về thẻ)
    const dir = am.sign === '+' ? 'in' : am.sign === '-' ? 'out' : BACK.test(t) || PAY.test(t) || /loyalty/.test(t) ? 'in' : 'out';
    if (/^from loyalty:?\s*cash ?back$/i.test(desc)) desc = 'Hoàn tiền thẻ';
    // tiền tố cổng thanh toán (PAYOO-, PY-VCB-) và "NH " (nhà hàng) trước tên nơi bán
    let loai = val.kind || ''; desc = desc.replace(/^(payoo|py-vcb|py|vnpay|onepay|mpgs)\s*[-–]\s*/i, ''); if (/^NH\s+\S/.test(desc)) { desc = desc.replace(/^NH\s+/, ''); loai = loai || 'Ăn uống'; }
    const mcc = /^\d{4}$/.test((val.mcc || '').trim()) ? val.mcc.trim() : '', fail = /khong thanh cong|that bai|failed|da huy/.test(strip(val.stat || ''));
    if (fail) return { rows: [], skipped: [{ raw: T.join(' | ').slice(0, 160), why: 'Giao dịch không thành công' }] };
    const raw = T.filter(x => !/^\d{1,2}:\d\d$/.test(x)).join(' | ').slice(0, 300);
    return { rows: [{ date, dateBy: date ? 'doc' : 'thieu', amount: Math.round(am.v), dir, desc: desc || val.desc || 'Giao dịch thẻ', raw, sure: !!date && letters(desc) >= 2, fx: '', time, ...(mcc ? { mcc } : {}), ...(loai ? { loai } : {}), ...(date ? {} : { why: 'Chưa có ngày' }), ...(ocr ? { _: { sign: am.sign, i: 0, sure: !!date } } : {}) }], skipped: [] };
  }
  function parseLines(input, o) {
    o = o || {}; const today = dayOf(o.today), ocr = o.kind === 'image' || !!o.ocr;
    const lines = (typeof input === 'string' ? input.split(/\n/) : input).map(l => typeof l === 'string' ? { text: l.normalize('NFC') } : l).filter(l => l.amt || l.badDay || /[\p{L}\p{N}]/u.test(l.text));
    const { m, c } = context(lines.map(l => l.text), today), skipped = [];
    const DT = detail(lines, today, ocr);
    if (DT) return { rows: DT.rows, skipped: DT.skipped, seq: DT.rows.map((_, k) => ({ r: k })), meta: { kind: o.kind || 'pdf', bank: m.bank, from: '', to: '', total: null, grid: 0, detail: 1 } };
    let T = 0, N = 0; for (const l of lines) { const t = strip(l.text), L = lead(l.text), ms = money(l.text.slice(L.end), ocr).length; if (!ms && L.ds.length < 2 || L.ds.length < 2 && SUM.test(t) && !PAY.test(t)) continue;
      if (L.ds.length === 2 || L.ds.length && ms && (letters(l.text.slice(L.end)) > 4 || o.kind === 'pdf')) T++; else if (ms && !SUM.test(t)) N++; }
    const extra = { miss: [], heads: [] }, grid = T && T >= N * .5 && !lines.some(l => l.amt), tx = grid ? table(lines, c, skipped, ocr) : screen(lines, c, skipped, ocr, extra);
    const rows = finish(tx, Object.assign(m, { today }), skipped, ocr);
    // seq: ngày, khoản và ô không đọc được, từ trên xuống
    const seq = ocr ? [...rows.map((r, k) => ({ i: r._.i ?? k, r: k })), ...extra.heads.map(h => ({ i: h.i, d: h.d, ...(h.rel === undefined ? {} : { rel: h.rel }) })), ...extra.miss.map(q => ({ i: q.i, miss: q }))].sort((a, b) => a.i - b.i).map(({ i, ...e }) => e) : rows.map((_, k) => ({ r: k }));
    return { rows, skipped: skipped.slice(0, 80), seq, meta: { kind: o.kind || 'pdf', bank: m.bank, from: m.from, to: m.to, total: m.total, grid } };
  }

  // Kết quả OCR.table -> các dòng đã thay số tiền và ngày bằng lần đọc số
  function fromTable(T, today) {
    const fixN = root.OCR && root.OCR.fixNum || (t => t), clean = t => t.replace(/[^\d]/g, ''), ms = [], ls = T.lines.map(l => ({ ...l, cells: l.cells.map(q => ({ ...q })) })); let clock = '';
    // thanh trạng thái: dòng đầu màn hình, bắt đầu bằng giờ
    const lim = Math.min(T.H, T.W * 2.3) * .06, keep = ls.map(l => { const t = fixN(l.cells[0] ? l.cells[0].t : ''), m = /^([01]?\d|2[0-3])[:.]([0-5]\d)/.exec(t); if (l.y + l.h / 2 < lim && m) { clock = m[1].padStart(2, '0') + ':' + m[2]; return false; } return true; });
    const add = [], badY = [], doubt = []; // dòng ngày
    for (const d of T.days || []) {
      const ok = t => { const q = dates(t)[0], f = q && fix(q, { today }); return f && f.date && f.date <= today && num(f.date) > num(today) - 366 * 12 ? f.date : ''; }, a = ok(d.t), b = ok(d.page), v = a || b, w = d.line >= 0 ? ls[d.line].cells.slice(d.at, d.at + d.n) : [], t = v && v.split('-').reverse().join('/');
      if (w.length) { if (v) { w[0].t = t; w[0].x2 = w[w.length - 1].x2; w.slice(1).forEach(q => q.t = ''); } else if (d.head) badY.push(d.y + d.h / 2); } else add.push({ y: d.y, h: d.h, cells: [{ t: t || '?', x: d.x, x2: d.x2, y: d.y, h: d.h, conf: 90 }] }) && !v && badY.push(d.y + d.h / 2);
      if (v && (a && b && a.slice(5) !== b.slice(5) || !a)) doubt.push(d.y + d.h / 2);
    }
    for (const c of T.cells) { // cột tiền
      const val = t => { const q = money(t.replace(/[~—–−]/g, '-'), true).filter(isV)[0]; return q && !q.odd ? q : null; }, a = c.edge ? null : c.t ? val(c.t) : null, p = c.edge ? null : val(c.page || ''), q = a || p, m = { v: q ? q.v : 0, dec: false, cur: 'VND', sign: (a && a.sign) || (p && p.sign) || '', cr: '', green: c.green, cell: true, bad: !q, edge: c.edge, page: c.page, y: c.y + c.h / 2 };
      if (q) { if (a && p && a.v !== p.v) m.note = `Đọc hai lần ra hai số: ${a.v.toLocaleString('vi-VN')} và ${p.v.toLocaleString('vi-VN')}`; else if (!a || !p && c.conf < 80) m.note = 'Số tiền đọc từ ảnh chưa rõ'; }
      ls.forEach(l => l.cells.forEach(z => { const k = (z.x + z.x2) / 2, y = z.y + z.h / 2; if (k > c.x - 4 && k < c.x2 + c.h * 2 && y > c.y - 3 && y < c.y + c.h + 3 || T.left && y > c.y - c.h * .4 && y < c.y + c.h * 1.4 && z.x2 <= c.x + c.h * .5 && (z.t.length <= 3 || letters(z.t) < 3)) z.t = ''; }));
      m.text = q ? `${m.sign}${q.v.toLocaleString('en-US')} đ` : '?'; add.push({ y: c.y, h: c.h, cells: [{ t: m.text, x: c.x, x2: c.x2, y: c.y, h: c.h, conf: 100 }] }); ms.push(m);
    }
    const rows = fromOCR([...ls.filter((l, i) => keep[i]).map(l => ({ ...l, cells: l.cells.filter(q => q.t) })).filter(l => l.cells.length), ...add]), near = y => rows.map(l => [Math.abs(l.y + l.h / 2 - y), l]).sort((a, b) => a[0] - b[0])[0];
    for (const m of ms) { const n = rows.filter(l => l.cells.some(q => q.t.includes(m.text))).map(l => [Math.abs(l.y + l.h / 2 - m.y), l]).sort((a, b) => a[0] - b[0])[0]; if (n) n[1].amt = m; }
    for (const y of badY) { const n = near(y); if (n) n[1].badDay = true; } for (const y of doubt) { const n = near(y); if (n) n[1].doubt = true; }
    return { lines: rows, clock };
  }
  // Ảnh có cột tiền: một lần đọc trang + một lần đọc số là đủ. T là kết quả OCR.table. Trả null nếu phải đi đường cũ.
  function parseTable(T, o) {
    if (!T.cells) return null; const today = dayOf(o && o.today), plain = parseLines(fromOCR(T.lines), { today, kind: 'image' }); if (plain.meta.grid) return null;
    const { lines, clock } = fromTable(T, today), r = parseLines(lines, { today, kind: 'image' }); r.meta.clock = clock; return r;
  }

  // ---------- Excel / CSV ----------
  const serial = v => typeof v === 'number' && v > 20000 && v < 80000;
  const cellDate = v => { if (v instanceof Date) return { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate(), iso: true, a: 0 }; if (serial(v)) { const s = iso(Math.floor(v) - 25569); return { y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8), iso: true, a: 0 }; } const d = typeof v === 'string' ? dates(v.trim())[0] : null; return d && d.a < 12 ? d : null; };
  const str = v => v == null ? '' : v instanceof Date ? VN.iso(v) : String(v).replace(/\s+/g, ' ').trim();
  function cellMoney(v) {
    if (typeof v === 'number') return v ? { v: Math.abs(v), sign: v < 0 ? '-' : '', cr: '', cur: '', dec: !Number.isInteger(v), n: true } : null;
    const s = str(v); if (!/\d/.test(s)) return null;
    const t = money(s)[0]; if (t) return t.v ? t : null;
    const m = /^([+\-−(]?)\s?(\d+)\)?$/.exec(s); return m && +m[2] ? { v: +m[2], sign: m[1] === '+' ? '+' : m[1] ? '-' : '', cr: '', cur: '', dec: false } : null;
  }
  function roles(row) {
    const r = {}; row.forEach((v, i) => { const t = strip(str(v)); if (!t || t.length > 70 || typeof v === 'number' || /^(no\.?|stt|#)$/i.test(str(v))) return; const set = k => { if (r[k] === undefined) r[k] = i; };
      if (/loai tien|currency|^tien te|^ccy|^nguyen te$/.test(t)) return set('cur'); if (/trang thai|status/.test(t)) return set('status'); if (/no\/co|dr\/cr|d\/c|cr\/dr|loai (gd|giao dich|phat sinh)|^type$|transaction type/.test(t)) return set('type');
      if (HEAD[1][1].test(t) && !HEAD[0][1].test(t)) return set('post');
      const k = colRole(t); if (k && !/^ngay|date/.test(t) && !(k === 'fee' && !/^phi|^fee/.test(t))) return set(k);
      if (HEAD[0][1].test(t) || /^ngay\b/.test(t)) return set('date'); if (HEAD[2][1].test(t)) return set('desc'); });
    return r;
  }
  const full = r => (r.date !== undefined || r.post !== undefined) && ['debit', 'credit', 'vnd', 'amt', 'fx'].some(k => r[k] !== undefined);
  function guess(g) { // không có dòng tiêu đề: đoán cột theo nội dung
    const n = Math.max(0, ...g.map(r => r.length)), r = {}, cnt = f => Array.from({ length: n }, (_, i) => g.filter(x => f(x[i])).length), top = (a, used) => { let b = -1; a.forEach((v, i) => { if (v > g.length * .3 && !used.includes(i) && (b < 0 || v > a[b])) b = i; }); return b; };
    const odd = Array.from({ length: n }, (_, i) => g.some(x => typeof x[i] === 'number' && !(x[i] > 40000 && x[i] < 55000))), dd = cnt(v => !!cellDate(v)).map((v, i) => odd[i] ? 0 : v), d = top(dd, []); if (d < 0) return null; const m = cnt(v => { const t = (typeof v === 'number' || !cellDate(v)) && cellMoney(v); return !!t && t.v >= 1000; }), a = top(m, [d, ...dd.map((v, i) => v > g.length * .3 ? i : -1)]); if (a < 0) return null;
    const L = Array.from({ length: n }, (_, i) => i === d || i === a ? 0 : g.reduce((s, x) => s + letters(str(x[i])), 0)), t = L.indexOf(Math.max(...L)); if (!L[t]) return null;
    return { date: d, amt: a, desc: t };
  }
  function parseGrid(grid, o) {
    o = o || {}; const today = dayOf(o.today), g = grid.map(r => Array.from(r || [], v => v === undefined ? '' : v)), flat = g.map(r => r.map(v => v instanceof Date ? VN.iso(v) : typeof v === 'number' ? v.toLocaleString('en-US') : str(v)).filter(Boolean).join('  '));
    const { m, c } = context(flat, today), skipped = [], tx = []; let R = null, guessed = false, two = false; c.mdy = false;
    const any = g.some(r => full(roles(r)));
    if (!any) { const two = g.slice(0, 60).some((r, i) => g[i + 1] && full(roles(r.map((v, j) => str(v) + ' ' + str(g[i + 1][j]))))); if (!two) { R = guess(g); guessed = !!R; if (R) R.vn = {}; } }
    let a12 = 0, b12 = 0, last = null; g.forEach(r => r.forEach(v => { if (typeof v === 'string') { const d = dates(v.trim())[0]; if (d && d.y && !d.iso) { if (d.d > 12) a12++; if (d.m > 12) b12++; } } })); c.mdy = b12 > 1 && !a12;
    g.forEach((r, i) => {
      if (!r.some(v => str(v))) return;
      const h = roles(r); if (full(h)) { R = h; R.vn = Object.fromEntries(Object.keys(h).map(k => [k, /vnd|quy doi/.test(strip(str(r[h[k]])))])); last = null; if (R.desc === undefined) { const n = g[i + 1] && roles(g[i + 1]); if (n && n.desc !== undefined) R.desc = n.desc; } return; }
      if (!any && !guessed && g[i + 1]) { const u = roles(r.map((v, j) => str(v) + ' ' + str(g[i + 1][j]))); if (full(u) && !r.some(v => cellDate(v))) { R = u; R.vn = {}; two = true; return; } }
      if (!R || two) { two = false; return; }
      const dv = R.date !== undefined ? r[R.date] : '', d = cellDate(dv) || (R.post !== undefined && R.date === undefined ? cellDate(r[R.post]) : null), raw = flat[i];
      let desc = R.desc !== undefined ? str(r[R.desc]) : r.map(str).filter(s => letters(s) > 3).sort((a, b) => b.length - a.length)[0] || '';
      const t = strip(desc), all = strip(raw), ts = [], code = R.cur !== undefined ? cur(str(r[R.cur])) : '';
      for (const k of ['debit', 'credit', 'vnd', 'amt', 'fx']) { if (R[k] === undefined) continue; const q = cellMoney(r[R[k]]); if (!q) continue; if (k === 'fx' && !q.cur) q.cur = code; if (/amt|debit|credit/.test(k) && !q.cur && code && code !== 'VND' && !R.vn[k]) q.cur = code; ts.push({ ...q, role: k }); }
      if (!d) {
        const label = strip(r.map(str).filter(s => letters(s)).join(' '));
        if (last && desc && !ts.length && !noisy(label) && r.filter(v => str(v)).length === 1) { last.desc += ' ' + desc; last.raw += ' ' + desc; return; }
        last = null; if (!ts.length) return;
        if (SUM.test(label) || /^tong\b|^total\b/.test(label)) skipped.push({ raw, why: 'Dòng tổng hợp, không phải giao dịch' }); else skipped.push({ raw, why: 'Có số tiền nhưng không có ngày giao dịch' }); return;
      }
      if (/^(du no|so du|tong|han muc|diem)|previous balance|closing balance|opening balance|minimum/.test(t)) { last = null; skipped.push({ raw, why: 'Dòng tổng hợp, không phải giao dịch' }); return; }
      if (R.status !== undefined && FAIL.test(strip(str(r[R.status])))) { last = null; skipped.push({ raw, why: 'Giao dịch không thành công' }); return; }
      const ty = R.type !== undefined ? strip(str(r[R.type])) : '', D = fix(d, c), fee = R.fee !== undefined ? cellMoney(r[R.fee]) : null;
      for (const q of ts) { if (/^(cr?|co|ghi co|credit|tien vao)$/.test(ty)) q.cr = 'cr'; else if (/^(dr?|no|ghi no|debit|tien ra)$/.test(ty)) q.cr = 'dr'; if (q.role !== 'fx' && !q.cur && (R.vnd !== undefined || R.debit !== undefined || q.v >= 1000)) q.cur = 'VND'; }
      if (ty && letters(desc) < 2) desc = str(r[R.type]);
      last = { raw, desc, ts, D: guessed ? { ...D, sure: D.sure } : D, time: clock(str(dv)), conf: 100, wait: R.status !== undefined && WAIT.test(strip(str(r[R.status]))), note: fee && fee.v ? 'Cột phí có ' + fee.v + ', chưa cộng vào' : guessed ? 'Tệp không có dòng tiêu đề, cột được đoán' : '' };
      if (last.note) last.D = { ...last.D, sure: false }; tx.push(last);
    });
    const rows = finish(tx, Object.assign(m, { today }), skipped, false);
    return { rows, skipped: skipped.slice(0, 80), meta: { kind: o.kind || 'sheet', bank: m.bank, from: m.from, to: m.to, total: m.total } };
  }
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, ''); const sep0 = /^sep=(.)\r?\n/i.exec(text); if (sep0) text = text.slice(sep0[0].length);
    const score = s => { const n = split(text.slice(0, 20000), s).slice(0, 60).map(r => r.length).filter(x => x > 1), k = {}; n.forEach(x => k[x] = (k[x] || 0) + x); return Math.max(0, ...Object.values(k)); };
    const sep = sep0 ? sep0[1] : [';', '\t', ',', '|'].map(s => [s, score(s)]).sort((a, b) => b[1] - a[1])[0][0];
    return split(text, sep);
  }
  function split(t, sep) {
    const rows = []; let r = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"' && !f.trim()) { q = true; f = ''; } else if (ch === sep) { r.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(f); rows.push(r); r = []; f = ''; } else f += ch; }
    if (f || r.length) { r.push(f); rows.push(r); } return rows;
  }
  function decode(buf) {
    const b = new Uint8Array(buf); if (b[0] === 255 && b[1] === 254) return new TextDecoder('utf-16le').decode(b); if (b[0] === 254 && b[1] === 255) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1258').decode(b).normalize('NFC'); }
  }

  const ZOOM = .7;
  // ---------- gộp nhiều ảnh ----------
  const key = s => strip(s).replace(/[^a-z0-9]/g, ''), alike = (a, b) => { a = key(a); b = key(b); if (!a || !b) return true; if (a.includes(b) || b.includes(a)) return true; const g = s => new Set(Array.from({ length: Math.max(1, s.length - 1) }, (_, i) => s.slice(i, i + 2))), x = g(a), y = g(b); let n = 0; x.forEach(k => y.has(k) && n++); return 2 * n / (x.size + y.size) >= .5; };
  const times = (a, b) => !a.time || !b.time || a.time === b.time;
  const same = (a, b) => a.amount === b.amount && a.dir === b.dir && times(a, b) && (a.date === b.date || !a.date || !b.date || !a.sure || !b.sure) && (alike(a.desc, b.desc) || !a.sure || !b.sure);
  const close = (a, b) => a.date === b.date && alike(a.desc, b.desc) && times(a, b) && a.dir === b.dir && String(a.amount).length === String(b.amount).length;
  // ---------- nhiều ảnh của một danh sách cuộn: xếp thứ tự, suy ngày, dòng chồng mép ----------
  // Mỗi ảnh P = { name, clock, mod, pick, seq: [{ h:1, d } tiêu đề (d '' nếu không đọc ra) | { row } | { miss }] }
  const rowsOf = p => p.seq.filter(e => e.row).map(e => e.row), dOf = e => e.h ? e.d : e.row && e.row.date || '', daysOf = p => p.seq.map(dOf).filter(Boolean);
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7);
  function trend(ps) { let s = 0; for (const p of ps) { const d = daysOf(p); for (let i = 1; i < d.length; i++) s += Math.sign(num(d[i]) - num(d[i - 1])); } return Math.sign(s); }
  // Đoạn chồng: đuôi A = đầu B. strong: có ít nhất 2 số tiền khác nhau, hoặc trùng giờ, hoặc trọn cả ảnh
  function lap(A, B) {
    const a = rowsOf(A), b = rowsOf(B);
    for (let k = Math.min(a.length, b.length); k; k--) {
      const t = a.slice(-k), hit = [], off = []; let ok = true;
      for (let i = 0; i < k && ok; i++) { const x = t[i], y = b[i]; if (same(x, y)) hit.push([x, y]); else if (close(x, y) && (x.time && y.time || !x.sure || !y.sure)) off.push([x, y]); else ok = false; }
      if (!ok || !hit.length || off.length > Math.max(1, hit.length / 3)) continue;
      const strong = new Set(hit.map(q => q[0].amount)).size > 1 || hit.some(([x, y]) => x.time && x.time === y.time) || k > 1 && k === b.length && k === a.length; if (off.length && !strong) continue;
      return { k, strong, hit, off };
    }
    return { k: 0, strong: false, hit: [], off: [] };
  }
  const absorb = (a, b) => { // b là bản chụp thứ hai của a: giữ a, lấy phần rõ hơn
    if (!a.sure && b.sure) { a.amount = b.amount; a.desc = b.desc; a.raw = b.raw; a.sure = true; delete a.why; if (b.why) a.why = b.why; }
    if (!a.date && b.date) { a.date = b.date; a.dateBy = 'doc'; } if (!a.time) a.time = b.time;
  };
  function inside(A, B) { // B nằm gọn trong A?
    const a = rowsOf(A), b = rowsOf(B); if (!b.length || b.length > a.length) return -1;
    for (let s = 0; s + b.length <= a.length; s++) if (b.every((y, i) => same(a[s + i], y)) && (new Set(b.map(x => x.amount)).size > 1 || b.some((y, i) => y.time && y.time === a[s + i].time) || b.length > 1 && b.length === a.length)) return s;
    return -1;
  }
  // Khoảng ngày [lo, hi] của từng khoản không ngày theo một thứ tự ảnh. Một ngày chỉ có một tiêu đề, nên tiêu đề phía sau là chặn KHÔNG gồm.
  const isRel = e => e.h ? !!e.rel : !!e.row && e.row.rel !== undefined;
  function bounds(ps, o, D, today) {
    const f = o.flatMap(i => ps[i].seq.filter(e => !e.miss)), out = new Map(); let t = '', tr = false, bad = false, after = []; let n = { d: '', h: false }; // chặn phía dưới, quét ngược
    for (let i = f.length - 1; i >= 0; i--) { after[i] = n; const d = dOf(f[i]); if (d) n = { d, h: !!f[i].h, rel: isRel(f[i]) }; }
    f.forEach((e, i) => {
      const d = dOf(e); if (e.h && !d) { bad = true; return; } if (d) { t = d; tr = isRel(e); bad = false; return; } if (!e.row) return;
      const S = after[i]; let lo, hi; if (D < 0) { hi = t ? iso(num(t) - (bad ? 1 : 0)) : today; lo = S.d ? iso(num(S.d) + (S.h ? 1 : 0)) : ''; } else { lo = t ? iso(num(t) + (bad ? 1 : 0)) : ''; hi = S.d ? iso(num(S.d) - (S.h ? 1 : 0)) : today; }
      const rel = t && tr || S.d && S.rel; if (rel) { if (S.d && S.rel && D < 0 || t && tr && D > 0) lo = ''; } // chặn tính theo "Hôm nay" có thể lùi lại
      if (hi > today) hi = today; if (lo && lo > hi) { lo = ''; hi = today; out.set(e.row, { lo, hi, go: '', bad: true, S: '' }); return; }
      out.set(e.row, { lo, hi, go: t && !bad && t <= hi && (!lo || t >= lo) ? t : '', bad, rel, S: S.d, sh: S.h });
    });
    return out;
  }
  function order(ps, D, laps) {
    const key = ps.map(p => { const d = daysOf(p); return d.length ? num(d[0]) * D : null; }), end = ps.map(p => { const d = daysOf(p); return d.length ? num(d[d.length - 1]) * D : null; }), n = ps.length, all = ps.map((_, i) => i);
    const fits = o => { let last = -1e9, at = -1; for (const i of o) { if (key[i] === null) continue; if (key[i] < last && !(at >= 0 && laps[at][i].strong)) return false; last = end[i]; at = i; } return true; };
    const sort = (v, strict) => { if (n < 2 || v.some(x => x === null || x === undefined || Number.isNaN(x)) || new Set(v).size < (strict ? n : 2)) return []; return [1, -1].map(s => [...all].sort((a, b) => s * (v[a] - v[b]))).filter(fits); };
    const dated = key.filter(k => k !== null).length, no = p => { const m = /(\d{3,})(?!.*\d{3})/.exec(p.name || ''); return m ? +m[1] : null; }, A = sort(ps.map(no), true);
    if (A.length === 1 && dated > 1) return { main: A[0], all: A, strong: true, hint: true }; // tên tệp tăng dần và ngày trong ảnh xác nhận đúng một chiều
    // yếu: chỉ để gợi ý. Ngày phải đúng với MỌI cách xếp còn lại thì mới coi là suy được
    const cand = [...A, ...sort(ps.map((p, i) => p.pick === undefined || p.pick === null ? i : +p.pick), true), ...sort(ps.map(p => +p.mod), true)], must = []; for (const i of all) for (const j of all) if (i !== j && laps[i][j].strong && !laps[j][i].strong) must.push([i, j]);
    const LIM = 3000; const go = must => { const res = [], prev = {}; must.forEach(([i, j]) => prev[j] = prev[j] === undefined ? i : -1); let steps = 0;
      const step = (o, last, at) => { if (res.length > LIM || ++steps > 2e5) return; if (o.length === n) { res.push(o); return; } for (const i of all) { if (o.includes(i) || prev[i] >= 0 && prev[i] !== at) continue; if (key[i] !== null) { if (key[i] < last && !(at !== undefined && laps[at][i].strong)) continue; step([...o, i], end[i], i); } else step([...o, i], last, i); } };
      step([], -1e9); return { res, full: res.length <= LIM && steps <= 2e5 }; };
    let g = go(must); if (!g.res.length && must.length) g = go([]);
    if (!g.full || !g.res.length) { const o = cand.find(fits) || [...all].sort((a, b) => (key[a] ?? 1e9) - (key[b] ?? 1e9) || a - b); return { main: o, all: null, strong: false, hint: false }; }
    const set = new Set(g.res.map(o => o.join())), h = cand.find(o => set.has(o.join())); return { main: h || g.res[0], all: h ? [h, ...g.res] : g.res, strong: false, hint: !!h };
  }
  function mergeImages(list, today) {
    const ps = list.map((r, n) => { const rows = r.rows.map(x => ({ ...x, dateBy: x.dateBy || (x.date ? 'doc' : 'thieu') })), f = r.meta.file || {}; return { name: f.name || '', mod: f.mod, pick: f.pick ?? n, clock: r.meta.clock || '', seq: (r.seq || rows.map((_, k) => ({ r: k }))).map(e => e.miss ? { miss: e.miss } : e.r !== undefined ? { row: rows[e.r] } : { h: true, d: e.d || '', rel: e.rel !== undefined }) }; });
    // chiều tiền: số đông của cả lô, không phải của từng ảnh
    const raw = ps.flatMap(rowsOf).filter(x => x._); if (raw.length) { const L = raw.map(x => ({ ...x._, desc: x.desc, row: x })); direct(L); L.forEach(e => { e.row.dir = e.dir; e.row.sure = e.sure; if (e.note) e.row.why = e.note; else delete e.row.why; delete e.row._; }); }
    const D = trend(ps) || -1;
    for (const p of ps) { let t = ''; for (const e of p.seq) { if (e.h && e.d) { if (t && (num(e.d) - num(t)) * D < 0) e.odd = true; else t = e.d; } } // tiêu đề đi ngược chiều: chắc là đọc nhầm
      let odd = false; for (const e of p.seq) { if (e.h) odd = !!e.odd; else if (odd && e.row && e.row.date) { e.row.sure = false; e.row.why = 'Ngày đi ngược thứ tự danh sách, kiểm tra lại'; } } p.seq = p.seq.filter(e => !e.odd); }
    const dem = ps.map(p => ({ name: p.name, rows: rowsOf(p).length })), gone = new Set();
    ps.forEach((B, j) => { if (!rowsOf(B).length) return; const i = ps.findIndex((A, i) => i !== j && !gone.has(i) && (rowsOf(A).length > rowsOf(B).length || i < j) && inside(A, B) >= 0); if (i >= 0) { const s = inside(ps[i], B); rowsOf(B).forEach((y, q) => absorb(rowsOf(ps[i])[s + q], y)); gone.add(j); } });
    const live = ps.map((_, i) => i).filter(i => !gone.has(i)), Q = live.map(i => ps[i]), laps = Q.map((a, i) => Q.map((b, j) => i === j ? { k: 0 } : lap(a, b))), ord = order(Q, D, laps), o = ord.main, kill = new Set(), asks = [];
    for (let q = 1; q < o.length; q++) { const c = laps[o[q - 1]][o[q]]; if (!c.strong) continue; c.hit.forEach(([a, b]) => { absorb(a, b); kill.add(b); }); c.off.forEach(([a, b]) => { a.sure = false; a.why = `Hai ảnh đọc ra hai số khác nhau (${a.amount} và ${b.amount})`; if (!a.date && b.date) { a.date = b.date; a.dateBy = 'doc'; } kill.add(b); }); }
    Q.forEach(p => p.seq = p.seq.filter(e => !kill.has(e.row)));
    // ngày
    const nDated = Q.filter(p => daysOf(p).length).length, ks = ord.all && ord.all.map(a => bounds(Q, a, D, today)), info = new Map();
    for (const row of o.flatMap(i => rowsOf(Q[i]))) {
      if (row.date) { row.dateBy = row.dateBy === 'suy' ? 'suy' : 'doc'; row.lo = row.hi = row.date; continue; }
      let lo = '', hi = today, k0 = { go: '', bad: true, S: '' };
      if (ks) { k0 = ks[0].get(row); lo = k0.lo; hi = k0.hi; let bad = k0.bad, rel = k0.rel; for (const k of ks) { const b = k.get(row); lo = !lo || !b.lo ? '' : b.lo < lo ? b.lo : lo; if (b.hi > hi) hi = b.hi; bad = bad || b.bad; rel = rel || b.rel; } k0 = { ...k0, bad, rel }; }
      const by = !ks || k0.bad ? 'thieu' : lo && lo === hi && !k0.rel && (!ord.strong || nDated > 1) ? 'suy' : k0.go && (ord.hint || ks.length === 1) ? 'doan' : 'thieu';
      Object.assign(row, { dateBy: by, date: by === 'suy' ? hi : by === 'doan' ? k0.go : '', lo, hi }); info.set(row, k0);
    }
    for (const p of Q) p.seq.forEach((e, i) => { if (e.row && e.row.date && p.seq.slice(0, i).some(q => q.h && q.d === e.row.date) && p.seq.slice(i).some(q => q.h && q.d !== e.row.date) && !p.seq.some(q => q.miss)) e.row.full = true; });
    // chồng yếu: một dòng giống nhau ở hai mép. So cân bằng mua / hoàn; không quyết được thì giữ cả hai và hỏi
    const id = x => key(x.desc) + '|' + x.amount; const total = x => o.flatMap(i => rowsOf(Q[i])).reduce((t, y) => id(y) === id(x) ? t + (y.dir === 'in' ? 1 : -1) : t, 0);
    for (let q = 1; q < o.length; q++) {
      const A = Q[o[q - 1]], B = Q[o[q]], c = laps[o[q - 1]][o[q]]; if (!c.k || c.strong || c.hit.some(([a, b]) => !rowsOf(A).includes(a) || !rowsOf(B).includes(b))) continue; const x = c.hit[0][0], n = total(x), both = o.some(i => rowsOf(Q[i]).some(y => id(y) === id(x) && y.dir !== x.dir)), merged = n - (x.dir === 'in' ? c.k : -c.k);
      if (both && n === 0) continue; if (both && merged === 0) { c.hit.forEach(([a, b]) => absorb(a, b)); const z = new Set(c.hit.map(h => h[1])); B.seq = B.seq.filter(e => !z.has(e.row)); continue; }
      const at = `chong-${q}`; c.hit.forEach(([, b]) => { (b.ask = b.ask || []).push(at); b.lapOff = true; }); /* bản ở ảnh sau tạm không chọn cho tới khi trả lời */ asks.push({ id: at, kind: 'chong', A: live[o[q - 1]], B: live[o[q]], x });
    }
    // Trùng rải rác giữa hai ảnh (không phải đoạn chồng ở mép): cùng một khoản chụp ở hai màn khác nhau, hoặc chụp lại một đoạn.
    // Ghép một-một khoản cùng ngày đã đọc, cùng số tiền, cùng chiều, tên giống, nên ảnh này có 2 khoản giống nhau mà ảnh kia có 1 thì vẫn giữ 2.
    // Trùng giờ, hoặc cả cặp ảnh trùng từ 2 số tiền khác nhau với tên y hệt: gộp luôn. Còn lại: bản ở ảnh sau để không chọn và hỏi.
    const dated = x => x.date && (x.dateBy === 'doc' || x.dateBy === 'suy'), rai = []; let gop = 0;
    for (let q = 1; q < o.length; q++) for (let r = 0; r < q; r++) {
      const A = Q[o[r]], B = Q[o[q]], used = new Set(), M = [];
      for (const b of rowsOf(B)) { if (!dated(b) || (b.ask || []).some(k => /^chong-/.test(k))) continue; /* dòng chồng mép đã có câu hỏi riêng */ const a = rowsOf(A).find(a => !used.has(a) && dated(a) && a.date === b.date && same(a, b) && alike(a.desc, b.desc)); if (a) { used.add(a); M.push([a, b]); } }
      if (!M.length) continue;
      const many = new Set(M.map(([a]) => a.amount)).size > 1, sure = M.filter(([a, b]) => a.time && b.time && a.time === b.time || many && a.sure && b.sure && key(a.desc) === key(b.desc));
      if (sure.length) { const z = new Set(sure.map(m => m[1])); sure.forEach(([a, b]) => absorb(a, b)); B.seq = B.seq.filter(e => !z.has(e.row)); gop += sure.length; }
      const rest = M.filter(m => !sure.includes(m)); if (rest.length) { const id = `lap-${rai.length + 1}`; rest.forEach(([, b]) => { (b.ask = b.ask || []).push(id); b.lapOff = true; }); rai.push({ id, kind: 'lap', A: live[o[r]], B: live[o[q]], L: rest.map(m => m[1]) }); }
    }
    asks.push(...rai);
    const pos = o.map(i => live[i]), anh = [...pos, ...gone], miss = [], title = e => e ? e.row ? `${e.row.desc} ${e.row.dir === 'in' ? '+' : '-'}${e.row.amount.toLocaleString('vi-VN')}` : e.h && e.d ? dm(e.d) : '' : '';
    pos.forEach((i, at) => { const p = ps[i]; rowsOf(p).forEach(x => x.anh = at);
      p.seq.forEach((e, j) => { if (!e.miss) return; const m = e.miss, nb = m.edge === 'duoi' ? ps[pos[at + 1]] : m.edge === 'tren' ? ps[pos[at - 1]] : null, side = nb && (m.edge === 'duoi' ? rowsOf(nb)[0] : rowsOf(nb).slice(-1)[0]), pair = nb && (m.edge === 'duoi' ? laps[o[at]][o[at + 1]] : laps[o[at - 1]][o[at]]);
        if (nb && (pair.strong || side && letters(m.desc) > 2 && alike(m.desc, side.desc))) return; // dòng bị cắt ở mép đã có đủ ở ảnh kề
        const back = p.seq.slice(0, j).reverse().find(e => e.row || e.h), next = p.seq.slice(j + 1).find(e => e.row || e.h); miss.push({ anh: at, y: m.y, desc: m.desc, edge: m.edge, truoc: title(back), sau: title(next) }); }); });
    return { rows: pos.flatMap(i => rowsOf(ps[i])), src: anh, info, asks, miss, gop, one: ps.length === 1, D, linked: !!(ord.strong || ord.hint), anh: anh.map((i, at) => ({ name: ps[i].name, pick: (list[i].meta.file || {}).pick, dem: dem[i].rows + miss.filter(m => m.anh === at).length, doc: dem[i].rows })), meta: {} };
  }
  // Câu hỏi cho chủ app: gom các khoản liền nhau có cùng khả năng vào một câu
  function questions(rows, g) {
    const out = [], plural = n => `${n} khoản`; let last = null, nth = 0;
    for (const x of rows) {
      if (x.dateBy !== 'doan' && x.dateBy !== 'thieu') { last = null; continue; }
      const k = [x.anh, x.dateBy, x.date, x.lo, x.hi].join('|'); if (!last || last.k !== k) { last = { k, x, n: 0, id: `ngay-${++nth}`, i: g && g.info.get(x) || { S: '' } }; out.push(last); } last.n++; (x.ask = x.ask || []).push(last.id);
    }
    const asks = out.map(q => { const { x, n, i } = q, where = g && !g.one ? ` ở ảnh ${x.anh + 1}` : ''; if (x.dateBy === 'doan') return { id: q.id, kind: 'ngay', n, anh: x.anh, text: `${plural(n)}${where} không có dòng ngày. ${g.linked && x.anh > 0 ? `Ảnh này nối tiếp ảnh ${x.anh} nên có` : 'Có'} thể là ${dm(x.date)}.`, goi: x.date, lo: x.lo || '', hi: x.hi || '', opts: [{ v: x.date, label: `Đúng, ${dm(x.date)}` }, { v: 'bo', label: `Bỏ ${plural(n)} này` }] };
      const why = x.lo && x.hi && x.lo === x.hi ? ` Có thể là ${dm(x.lo)}.` : x.lo && i.S && i.sh && x.lo === iso(num(i.S) + 1) ? ` Chúng nằm trên dòng ${dm(i.S)} nên phải sau ${dm(i.S)}.` : x.lo ? ` Trong khoảng ${dm(x.lo)} đến ${dm(x.hi)}.` : '';
      return { id: q.id, kind: 'ngay', n, anh: x.anh ?? 0, text: `${plural(n)}${where} không có dòng ngày.${why} Là ngày nào?`, goi: '', lo: x.lo || '', hi: x.hi || '', opts: [{ v: 'bo', label: `Bỏ ${plural(n)} này` }] }; });
    for (const a of g ? g.asks : []) { const L = rows.filter(r => (r.ask || []).includes(a.id)), n = L.length, at = i => g.pos(i) + 1; if (n && a.kind === 'lap') { const ds = L.slice(0, 3).map(x => `${nameOf(x.desc).name} ${x.dir === 'in' ? '+' : '-'}${x.amount.toLocaleString('vi-VN')} ngày ${dm(x.date)}`).join(', ') + (n > 3 ? ` và ${n - 3} khoản khác` : ''); asks.push({ id: a.id, kind: 'chong', n, anh: g.pos(a.B), text: `Ảnh ${at(a.B)} có ${n > 1 ? n + ' khoản' : 'khoản'} giống ảnh ${at(a.A)}: ${ds}. Đang tạm không ghi bản ở ảnh ${at(a.B)}. Trùng giữa hai ảnh hay khoản khác?`, goi: 'gop', lo: '', hi: '', opts: [{ v: 'gop', label: 'Trùng, ghi một lần' }, { v: 'giu', label: 'Khoản khác, ghi cả hai' }] }); continue; } if (n && a.kind !== 'lap') asks.push({ id: a.id, kind: 'chong', n, anh: g.pos(a.B), text: `Cuối ảnh ${at(a.A)} và đầu ảnh ${at(a.B)} cùng có ${nameOf(a.x.desc).name} ${a.x.dir === 'in' ? '+' : '-'}${a.x.amount.toLocaleString('vi-VN')}. Đang tạm ghi một lần. Là một hay hai khoản?`, goi: 'gop', lo: '', hi: '', opts: [{ v: 'gop', label: 'Một khoản' }, { v: 'giu', label: 'Hai khoản' }] }); }
    const rel = rows.filter(x => x.rel !== undefined && x.date); if (rel.length) { // một câu cho cả lô; các khoản "Hôm qua" dời theo
      const m = Math.min(...rel.map(x => x.rel)), L = rel.filter(x => x.rel === m), word = ['Hôm nay', 'Hôm qua', 'Hôm kia'][m], d = L[0].date; rel.forEach(x => { x.doi = 'ngay-chup'; }); L.forEach(x => (x.ask = x.ask || []).push('ngay-chup'));
      asks.unshift({ id: 'ngay-chup', kind: 'ngay', n: L.length, anh: L[0].anh ?? 0, text: `Ảnh ghi “${word}”, đúng là ${dm(d)} nếu ảnh chụp hôm nay. Ảnh chụp hôm trước thì chọn lại ngày của nhóm này, các khoản khác ghi theo “Hôm nay”, “Hôm qua” sẽ dời theo. Ngày nào?`, goi: d, lo: '', hi: d, opts: [{ v: d, label: `Đúng, ${dm(d)}` }] });
    }
    const by = {}; rows.forEach(x => { if (x.dir === 'in' && vague(x.desc)) (by[key(x.desc)] = by[key(x.desc)] || []).push(x); });
    Object.values(by).forEach((l, i) => { const id = `mo-${i + 1}`; l.forEach(x => (x.ask = x.ask || []).push(id)); asks.push({ id, kind: 'mo', n: l.length, anh: l[0].anh ?? 0, text: `Ngân hàng ghi chung “${l[0].desc}”. ${l.length > 1 ? plural(l.length) : 'Khoản'} này là gì?`, goi: isDebt(l[0], rows) ? 'no' : 'hoan', lo: '', hi: '', opts: [{ v: 'hoan', label: 'Hoàn tiền' }, { v: 'no', label: 'Tôi trả nợ thẻ' }] }); });
    return asks;
  }
  const vague = d => { const t = strip(d); return BACK.test(t) && PAY.test(t) && !/thank you/.test(t); };
  const isDebt = (r, rows) => r.amount >= rows.filter(x => x.dir === 'out').reduce((s, x) => s + x.amount, 0) / 2; // ngưỡng phỏng đoán

  // Gộp mọi tệp của một lần nhập. Gọi cả khi chỉ có một ảnh / PDF / Excel / CSV.
  function merge(results, o) {
    const list = (results || []).filter(Boolean), today = dayOf(o && o.today || (list[0] && list[0].meta.today)); if (!list.length) return { rows: [], skipped: [], seq: [], meta: { kind: 'image', bank: '', from: '', to: '', total: null, anh: [], miss: [], ask: [] } };
    const pics = list.filter(r => r.meta.kind === 'image' && !r.meta.grid), docs = list.filter(r => !pics.includes(r)), g = pics.length ? mergeImages(pics, today) : null, meta = { ...list[0].meta }, parts = g ? [{ kind: 'image', rows: g.rows }] : [], skipped = list.flatMap(r => r.skipped); let total = 0, totals = 0;
    for (const r of docs) {
      const B = r.rows.map(({ _, ...x }) => ({ ...x, dateBy: x.dateBy || (x.date ? 'doc' : 'thieu') })), gone = new Set();
      for (const P of parts) {
        const A = P.rows; if (!A.length || !B.length) continue;
        if (P.kind !== r.meta.kind) { const used = new Set(); B.forEach((b, j) => { if (gone.has(j)) return; let i = A.findIndex((a, i) => !used.has(i) && same(a, b) && a.date === b.date); if (i < 0) i = A.findIndex((a, i) => !used.has(i) && same(a, b)); if (i >= 0) { used.add(i); gone.add(j); const a = A[i]; if (b.date && a.dateBy !== 'doc') Object.assign(a, { date: b.date, dateBy: 'doc', lo: b.date, hi: b.date }); } }); continue; }
        let best = null; // trượt hai danh sách lên nhau, tìm đoạn trùng dài nhất
        for (let s = -(B.length - 1); s < A.length; s++) {
          const hit = [], off = []; let ok = true; const lo = Math.max(0, s), hi = Math.min(A.length, s + B.length);
          for (let i = lo; i < hi && ok; i++) { const a = A[i], b = B[i - s]; if (same(a, b)) hit.push([a, b, i - s]); else if (close(a, b) || (i === lo || i === hi - 1) && (!a.sure || !b.sure)) off.push([a, b, i - s]); else ok = false; }
          if (ok && hit.length && off.length <= Math.max(1, hit.length / 3) && (!best || hit.length > best.hit.length)) best = { hit, off };
        }
        if (!best) continue;
        for (const [a, b, j] of best.hit) { gone.add(j); absorb(a, b); }
        for (const [a, b, j] of best.off) if (close(a, b)) { gone.add(j); a.sure = false; a.why = `Hai tệp đọc ra hai số khác nhau (${a.amount} và ${b.amount})`; }
      }
      if (r.meta.total != null) { total += r.meta.total; totals++; }
      parts.push({ kind: r.meta.kind, rows: B.filter((_, j) => !gone.has(j)) });
    }
    for (const r of list) for (const k of ['bank', 'from', 'to']) if (!meta[k]) meta[k] = r.meta[k];
    const rows = parts.flatMap(p => p.rows); rows.forEach(x => { if (x.dateBy === 'thieu' && x.lo === undefined) { x.lo = ''; x.hi = today; } });
    if (g) g.pos = i => g.src.indexOf(i);
    const ask = questions(rows, g);
    Object.assign(meta, { total: totals === 1 ? total : null, anh: g ? g.anh : [], miss: g ? g.miss : [], ask, trungAnh: g ? g.gop : 0 }); delete meta.file; delete meta.clock; delete meta.grid;
    return { rows, skipped, seq: rows.map((_, k) => ({ r: k })), meta };
  }

  // Gắn lại chỗ đứng của tiêu đề ngày sau khi danh sách khoản đổi
  const relink = (p, out) => { const left = [...(p.seq || [])], seq = []; out.forEach((x, k) => { const at = left.findIndex(e => e.r !== undefined && p.rows[e.r].raw === x.raw); if (at >= 0) seq.push(...left.splice(0, at + 1).filter(e => e.r === undefined)); seq.push({ r: k }); }); return [...seq, ...left.filter(e => e.r === undefined)]; };
  // Đọc cùng một ảnh hai lần ở hai cỡ: chỗ nào lệch nhau thì đánh dấu, không đoán
  function verify(p, q) {
    const A = p.rows, B = q.rows, n = A.length, m = B.length, W = (a, b) => same(a, b) ? 5 : alike(a.desc, b.desc) && times(a, b) && (a.date === b.date || a.amount === b.amount) ? 3 : a.amount === b.amount && a.date === b.date ? 2 : -9, S = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) S[i][j] = Math.max(S[i + 1][j], S[i][j + 1], W(A[i], B[j]) + S[i + 1][j + 1]);
    const out = [], flag = (r, why) => ({ ...r, sure: false, why: r.sure || !r.why ? why : r.why }); let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && W(A[i], B[j]) > 0 && S[i][j] === W(A[i], B[j]) + S[i + 1][j + 1]) { const a = A[i++], b = B[j++], good = !a.sure && b.sure ? b : a;
        if (a.amount !== b.amount) out.push(flag(a.sure || !b.sure ? a : b, `Đọc hai lần ra hai số: ${a.amount.toLocaleString('vi-VN')} và ${b.amount.toLocaleString('vi-VN')}`)); else if (a.date !== b.date) out.push(a.sure === b.sure ? flag(a, 'Đọc hai lần ra hai ngày khác nhau') : good); else if (a.dir !== b.dir) out.push(flag(a, 'Chưa chắc là tiền ra hay tiền về thẻ')); else out.push(good); }
      else if (i < n && (j >= m || S[i][j] === S[i + 1][j])) out.push(flag(A[i++], 'Chỉ đọc thấy ở một trong hai lần đọc')); else out.push(flag(B[j++], 'Chỉ đọc thấy ở một trong hai lần đọc'));
    }
    // "đã đọc thành khoản" thì không để lại trong danh sách bỏ qua
    const raws = new Set(out.map(r => key(r.raw))); return { rows: out, skipped: p.skipped.filter(s => !raws.has(key(s.raw))), seq: relink(p, out), meta: p.meta };
  }

  // ---------- tên cửa hàng và danh mục ----------
  const EAT = 'Ăn uống', MKT = 'Siêu thị, đi chợ', GO = 'Đi lại', TRIP = 'Du lịch', FUN = 'Giải trí', TECH = 'Điện tử, công nghệ', WEAR = 'Quần áo, làm đẹp', HOME = 'Nhà cửa, hóa đơn', WELL = 'Sức khỏe', FAM = 'Gia đình, quà tặng', WORK = 'Học tập, công việc', PET = 'Thú cưng', BIZ = 'Kinh doanh', TAX = 'Phí, thuế, bảo hiểm', SHOP = 'Mua sắm khác';
  // [mẫu trên chữ không dấu, tên, danh mục, 1 nếu danh mục chỉ là đoán]
  const SHOPS = [
    [/shopee ?food|\bfoody\b|now\.vn/, 'ShopeeFood', EAT], [/shopee ?pay|airpay/, 'ShopeePay', SHOP, 1], [/shopee/, 'Shopee', SHOP], [/lazada/, 'Lazada', SHOP], [/\btiki\b|tiki\.vn/, 'Tiki', SHOP], [/tiktok ?shop/, 'TikTok Shop', SHOP], [/tiktok/, 'TikTok', BIZ, 1], [/sendo/, 'Sendo', SHOP], [/\btemu\b/, 'Temu', SHOP], [/\bshein\b/, 'Shein', WEAR], [/taobao|alipay|aliexpress|1688\.com/, 'Taobao / AliExpress', SHOP], [/amazon web|\baws\b/, 'Amazon Web Services', WORK], [/amazon ?prime|prime ?video/, 'Prime Video', FUN], [/amazon|amzn/, 'Amazon', SHOP],
    [/grab ?food/, 'GrabFood', EAT], [/grab ?mart/, 'GrabMart', MKT], [/\bgrab/, 'Grab', GO], [/green ?sm/, 'Green SM', GO], [/xanh ?sm|\bgsm\b/, 'Xanh SM', GO], [/\bbe ?(group|bike|car)\b/, 'Be', GO], [/mai linh|vinasun|taxi/, 'Taxi', GO], [/\bvetc\b/, 'VETC', GO], [/epass|\bvdtc\b/, 'ePass', GO], [/petrolimex/, 'Petrolimex', GO], [/pv ?oil/, 'PVOIL', GO], [/saigon petro/, 'Saigon Petro', GO], [/(cua hang |chxd|ch ?)?xang dau|\bchxd\b/, 'Xăng dầu', GO], [/vinfast/, 'VinFast', GO], [/futa|phuong trang/, 'Phương Trang', GO], [/vexere/, 'Vexere', GO], [/duong sat|\bdsvn\b/, 'Đường sắt Việt Nam', TRIP],
    [/bach ?hoa ?xanh|\bbhx\b/, 'Bách Hóa Xanh', MKT], [/win ?mart|vin ?mart|wincommerce|\bwm ?(vcc|\+|plus)|^wm\b/, 'WinMart', MKT], [/co\.? ?op ?xtra/, 'Co.opXtra', MKT], [/co\.? ?op ?(mart|food|xtra|smile)|saigon co\.?op/, 'Co.opmart', MKT], [/lotte ?mart/, 'Lotte Mart', MKT], [/aeon/, 'AEON', MKT], [/\bemart\b/, 'Emart', MKT], [/mega ?market/, 'MM Mega Market', MKT], [/big ?c\b|\bgo! |go ?mall/, 'GO! / Big C', MKT], [/tops ?market/, 'Tops Market', MKT], [/circle ?k/, 'Circle K', MKT], [/family ?mart/, 'FamilyMart', MKT], [/\bgs ?25\b/, 'GS25', MKT], [/ministop/, 'MINISTOP', MKT], [/(^|[^a-z0-9])[7z] ?-? ?eleven|seven ?eleven/, '7-Eleven', MKT], [/vinamilk/, 'Vinamilk', MKT], [/annam gourmet/, 'Annam Gourmet', MKT], [/satra ?(food|mart)?/, 'Satra', MKT], [/king ?food ?market/, 'King Food Market', MKT], [/king ?food/, 'Kingfoodmart', MKT],
    [/highlands/, 'Highlands Coffee', EAT], [/starbucks/, 'Starbucks', EAT], [/phuc long/, 'Phúc Long', EAT], [/(the )?coffee house/, 'The Coffee House', EAT], [/katinat/, 'Katinat', EAT], [/trung nguyen/, 'Trung Nguyên', EAT], [/cong ca ?phe|cong caphe/, 'Cộng Cà Phê', EAT], [/cheese ?coffee/, 'Cheese Coffee', EAT], [/gong ?cha/, 'Gong Cha', EAT], [/koi the/, 'KOI Thé', EAT], [/mixue/, 'Mixue', EAT], [/\bkfc\b/, 'KFC', EAT], [/lotteria/, 'Lotteria', EAT], [/jollibee/, 'Jollibee', EAT], [/mc ?donald/, "McDonald's", EAT], [/burger ?king/, 'Burger King', EAT], [/texas chicken/, 'Texas Chicken', EAT], [/pizza ?hut/, 'Pizza Hut', EAT], [/domino/, "Domino's Pizza", EAT], [/pizza ?4p/, "Pizza 4P's", EAT], [/pizza/, 'Pizza', EAT], [/haidilao/, 'Haidilao', EAT], [/golden ?gate/, 'Golden Gate', EAT], [/kichi/, 'Kichi Kichi', EAT], [/gogi/, 'GoGi House', EAT], [/manwah/, 'Manwah', EAT], [/vuvuzela/, 'Vuvuzela', EAT], [/hutong/, 'Hutong', EAT], [/dookki/, 'Dookki', EAT], [/king ?bbq/, 'King BBQ', EAT], [/be ?food/, 'beFood', EAT],
    [/apple\.com|itunes|apple ?services|\bapple bill/, 'Apple (App Store, iCloud)', FUN, 1], [/google ?(one|storage)/, 'Google One', WORK], [/google ?(ads|adwords)/, 'Google Ads', BIZ], [/google ?cloud/, 'Google Cloud', WORK], [/youtube/, 'YouTube Premium', FUN], [/google ?workspace|google ?gsuite/, 'Google Workspace', WORK], [/google/, 'Google Play', FUN, 1], [/facebk|facebook|\bmeta ?pl|\bfb\.me/, 'Facebook Ads', BIZ], [/netflix/, 'Netflix', FUN], [/spotify/, 'Spotify', FUN], [/steam ?(games|purchase|powered)?\b/, 'Steam', FUN], [/playstation|sony interactive/, 'PlayStation', FUN], [/nintendo/, 'Nintendo', FUN], [/garena|vng ?(game|corp)|zing/, 'Nạp game', FUN, 1], [/fpt ?play/, 'FPT Play', FUN], [/\bvie ?on\b/, 'VieON', FUN], [/\bcgv\b/, 'CGV', FUN], [/galaxy ?(cinema|cine|studio)/, 'Galaxy Cinema', FUN], [/bhd ?star/, 'BHD Star', FUN], [/lotte ?cinema/, 'Lotte Cinema', FUN], [/ticket ?box/, 'Ticketbox', FUN],
    [/openai|chatgpt/, 'ChatGPT (OpenAI)', WORK], [/anthropic|claude\.ai|claude/, 'Claude (Anthropic)', WORK], [/microsoft|msft|\bazure\b/, 'Microsoft', WORK], [/github/, 'GitHub', WORK], [/udemy/, 'Udemy', WORK], [/coursera/, 'Coursera', WORK], [/pearson|certiport|\bvue\b/, 'Pearson VUE', WORK], [/adobe/, 'Adobe', WORK], [/canva/, 'Canva', WORK], [/notion/, 'Notion', WORK], [/dropbox/, 'Dropbox', WORK], [/godaddy|namecheap|cloudflare|tenten|mat ?bao|p\.?a ?viet ?nam/, 'Tên miền, hosting', WORK], [/fahasa/, 'Fahasa', WORK], [/phuong nam book|nha sach|bookstore/, 'Nhà sách', WORK],
    [/the gioi di dong|thegioididong|\btgdd\b|mobile world/, 'Thế Giới Di Động', TECH], [/dien ?may ?xanh|\bdmx\b/, 'Điện Máy Xanh', TECH], [/fpt ?(shop|retail|digital)/, 'FPT Shop', TECH], [/cellphone ?s/, 'CellphoneS', TECH], [/phong vu/, 'Phong Vũ', TECH], [/gearvn/, 'GearVN', TECH], [/hoang ha mobile/, 'Hoàng Hà Mobile', TECH], [/nguyen kim/, 'Nguyễn Kim', TECH], [/apple ?store|apple ?vietnam/, 'Apple Store', TECH],
    [/uniqlo/, 'Uniqlo', WEAR], [/\bzara\b/, 'Zara', WEAR], [/\bh ?& ?m\b|\bhm vietnam/, 'H&M', WEAR], [/muji/, 'MUJI', SHOP], [/decathlon/, 'Decathlon', WEAR], [/coolmate/, 'Coolmate', WEAR], [/canifa/, 'Canifa', WEAR], [/\bnike\b/, 'Nike', WEAR], [/adidas/, 'Adidas', WEAR], [/biti'?s/, "Biti's", WEAR], [/hasaki/, 'Hasaki', WEAR], [/guardian/, 'Guardian', WEAR], [/watsons/, 'Watsons', WEAR], [/sociolla|beauty ?box/, 'Mỹ phẩm', WEAR], [/miniso/, 'Miniso', SHOP], [/\bdaiso\b/, 'Daiso', SHOP],
    [/long chau/, 'Nhà thuốc Long Châu', WELL], [/pharmacity/, 'Pharmacity', WELL], [/an khang/, 'Nhà thuốc An Khang', WELL], [/\bvnvc\b/, 'VNVC', WELL], [/vinmec/, 'Vinmec', WELL], [/benh vien|hospital/, 'Bệnh viện', WELL], [/nha thuoc|pharmacy/, 'Nhà thuốc', WELL], [/phong kham|clinic/, 'Phòng khám', WELL], [/nha khoa|dental/, 'Nha khoa', WELL], [/california (fitness|centuryon)|\bcalifit/, 'California Fitness', WELL], [/city ?gym|gym\b|fitness|yoga/, 'Phòng tập', WELL],
    [/vietnam ?airlines|\bvna\b/, 'Vietnam Airlines', TRIP], [/viet ?jet/, 'Vietjet', TRIP], [/bamboo ?air/, 'Bamboo Airways', TRIP], [/vietravel/, 'Vietravel', TRIP], [/air ?asia/, 'AirAsia', TRIP], [/agoda/, 'Agoda', TRIP], [/booking\.com|bookingcom|booking ?bv/, 'Booking.com', TRIP], [/airbnb/, 'Airbnb', TRIP], [/traveloka/, 'Traveloka', TRIP], [/trip\.com|ctrip/, 'Trip.com', TRIP], [/klook/, 'Klook', TRIP], [/expedia|hotels\.com/, 'Expedia', TRIP], [/airalo/, 'Airalo', TRIP], [/hotel|khach san|resort|homestay/, 'Khách sạn', TRIP],
    [/\bevn|dien luc|tien dien/, 'Tiền điện', HOME], [/cap nuoc|sawaco|tien nuoc/, 'Tiền nước', HOME], [/viettel/, 'Viettel', HOME], [/vinaphone|\bvnpt\b/, 'VNPT / VinaPhone', HOME], [/mobifone/, 'MobiFone', HOME], [/fpt ?telecom/, 'FPT Telecom', HOME], [/ikea/, 'IKEA', HOME], [/\bjysk\b/, 'JYSK', HOME], [/nha xinh|index living|\buma\b/, 'Nội thất', HOME],
    [/kids ?plaza|con cung|bibo ?mart|\bmykingdom\b|avakids/, 'Đồ mẹ và bé', FAM], [/pet ?(mart|shop|city|choy)|thu y|paddy/, 'Đồ thú cưng', PET], [/prudential|manulife|dai-?ichi|\baia\b|bao viet|bao minh|\bpvi\b|\bpti\b|generali|chubb|sun ?life|bao hiem|insurance/, 'Bảo hiểm', TAX],
    [/fmarket|dragon ?capital/, 'Fmarket', 'Tích sản, đầu tư'], [/\bpnj\b/, 'PNJ', WEAR, 1], [/\bdoji\b|\bsjc\b/, 'Vàng bạc', 'Tích sản, đầu tư', 1],
  ];
  // chữ chung đủ rõ nghĩa trên sao kê không dấu (không dùng từ một âm tiết dễ trùng tên người)
  const WORDS = [[/nha hang|quan an|restaurant|bistro|\bcafe\b|caphe|ca phe|coffee|tra sua|milk ?tea|com tam|com nieu|banh mi|bakery|\bbbq\b|sushi|ramen|buffet|bun (bo|cha|dau)|\bpho \d|hai san|seafood|\blau\b|kitchen|\bfood\b|\bpub\b|beer|noodle/, EAT], [/sieu thi|super ?market|mini ?mart|\bmart\b|tap hoa|grocery|convenience|trai cay|fruit/, MKT], [/tram xang|petrol|parking|bai (do|giu) xe|gui xe|garage|rua xe|lop xe/, GO], [/tour|travel|du lich|airline|airport|duty free/, TRIP], [/cinema|rap phim|karaoke|game/, FUN], [/thoi trang|fashion|boutique|cosmetic|my pham|\bspa\b|salon|\bnails?\b|giay dep|\bshoes?\b|barber/, WEAR], [/dien thoai|laptop|computer|\bdigital\b|electronic|may tinh/, TECH], [/noi that|furniture|dien may|gia dung/, HOME], [/truong (dai hoc|hoc|th|mam non)|university|school|academy|anh ngu|english|hoc phi|van phong pham/, WORK]];
  const WALLET = [[/\bmomo\b|\bm_service\b/, 'MoMo'], [/zalo ?pay/, 'ZaloPay'], [/vnpay/, 'VNPAY'], [/\bpayoo\b/, 'Payoo'], [/viettel ?(pay|money)/, 'Viettel Money'], [/onepay/, 'OnePay'], [/\b2c2p\b/, '2C2P'], [/paypal/, 'PayPal'], [/smart ?pay/, 'SmartPay'], [/\bmpos\b/, 'mPOS'], [/ngan ?luong/, 'Ngân Lượng'], [/\bappota/, 'AppotaPay'], [/\bfundiin\b/, 'Fundiin'], [/\bkredivo\b/, 'Kredivo']];
  const CITY = '(?:t\\.?p\\.? ?)?(?:ho ?chi ?minh(?: ?city)?|hcmc?|sai ?gon|ha ?noi|da ?nang|hai ?phong|can ?tho|binh ?duong|dong ?nai|lang ?son|khanh ?hoa|nha ?trang|da ?lat|lam ?dong|vung ?tau|hue|singapore|quan \\d{1,2}|thu ?duc)', LAND = '(?:vietnam|viet nam|vnm?|sgp?|usa?|irl|nld|gbr?|hkg|jpn|kor|tha|mys|lux|ie|nl)';
  function clean(desc) { // bỏ mã rác, giữ phần đọc được (so trên bản không dấu, cắt trên chữ gốc)
    let s = desc.normalize('NFC').replace(new RegExp(MASK.source, 'gi'), ' ').replace(/\s+/g, ' ').trim();
    const cutA = re => { const m = re.exec(strip(s)); if (m && m[0].length < s.length && letters(s.slice(m[0].length)) >= 2) s = s.slice(m[0].length).trim(); };
    const cutZ = re => { const m = re.exec(strip(s)); if (m && m.index > 0 && letters(s.slice(0, m.index)) >= 2) s = s.slice(0, m.index).trim(); };
    for (let i = 0; i < 2; i++) {
      cutA(/^(?:retail|pos|ecom(?:merce)?|e-?com|online|purchase|sale|debit|qr|the tin dung|gd|giao dich)\b[\s:\-]*(?:the\b|mua hang\b|thanh toan\b)?[\s:\-]*(?:at\b|tai\b)?\s*/);
      cutA(/^(?:thanh toan|mua hang(?: hoa)?|chi tieu|tt|thanh toan hoa don|thanh toan truc tuyen|payment)(?: (?:hang hoa|dich vu|hoa don|truc tuyen|online|the|pos|qr))*\s?[:\-]?\s(?:(?:tai|at|to|cho|den)\s)?/);
      cutA(new RegExp('^' + LAND + '\\s+' + CITY + '\\s+')); cutA(/^vnm?\s+(?=\S)/);
    }
    cutA(/^(?:mpos|payoo|onepay|vnpay|2c2p|momo|zalopay|paypal|nganluong|sq|sp|tst|google|apple)\s?[*_]\s?/);
    for (let i = 0; i < 3; i++) { cutZ(new RegExp('[\\s,\\-–.]+' + LAND + '\\.?$')); cutZ(new RegExp('[\\s,\\-–.]+' + CITY + '$')); cutZ(/[\s\-*#:]+(?:(?:ref|ma|gd|so|no|id|trace|ft|auth)[\s.:#]*)?[a-z]*\d[a-z\d\-]{4,}$/); }
    return s.replace(/[*_]+/g, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})!.']+$/gu, '').trim() || desc;
  }
  const nice = s => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(\-.&\/])\p{L}/gu, c => c.toUpperCase()).replace(/\b(Cty|Tnhh|Tmcp|Cp|Tm|Dv|Hcm|Atm|Vat|Qr|Bv|Evn)\b/g, c => c.toUpperCase()) : s;
  // Tên hiện trong sổ: ngân hàng ghi không dấu thì giữ nguyên chữ của ngân hàng, không thêm dấu
  const bare = s => letters(s) >= 2 && !marked(s), show = (name, desc) => bare(desc) && (marked(name) || name === nice(clean(desc)).slice(0, 60)) ? clean(desc).slice(0, 60) : name;
  function nameOf(desc, rules) {
    const t = strip(desc), c = clean(desc), ct = strip(c), shop = SHOPS.find(s => s[0].test(ct)) || SHOPS.find(s => s[0].test(t)), w = WALLET.find(x => x[0].test(t));
    const name = shop ? shop[1] : w && (letters(c) < 3 || w[0].test(ct)) ? w[1] : nice(c).slice(0, 60);
    for (const x of [name, c, desc]) { const k = VN.classify(x, 'chi', rules || []); if (k.learned) return { name, cat: k.cat, sure: true }; }
    if (shop) return { name, cat: shop[2], sure: !shop[3], why: shop[3] ? 'Danh mục chỉ là đoán' : '' };
    if (w && name === w[1]) return { name, cat: VN.OTHER.chi, sure: false, why: 'Trả qua ví, chưa rõ mua gì' };
    const g = WORDS.find(x => x[0].test(ct)); if (g) return { name, cat: g[1], sure: true };
    const k = VN.classify(c, 'chi', []), dau = marked(c);
    return { name, cat: k.sure ? k.cat : SHOP, sure: k.sure && dau, why: k.sure && dau ? '' : 'Chưa rõ danh mục' };
  }
  const FEES = [[/hoan/, 'Hoàn phí'], [/thuong nien|annual/, 'Phí thường niên'], [/hoi vien/, 'Phí hội viên'], [/ngoai te|chuyen doi|foreign|currency|oversea/, 'Phí giao dịch ngoại tệ'], [/rut|ung tien|cash/, 'Phí rút tiền mặt'], [/cham|late|penalty|phat/, 'Phí trả chậm'], [/tra gop|install/, 'Phí trả góp'], [/\blai\b|interest|finance/, 'Lãi thẻ'], [/\bvat\b|gtgt/, 'Thuế VAT'], [/sms/, 'Phí SMS']];

  const VI = /\b(phi|lai|tra no|thanh toan|hoan|nop tien|rut tien|ung tien|(thu|trich) no|tat toan|thue|huy|dao)\b/, own = (name, said) => said && bare(said) && VI.test(strip(said)) ? said.slice(0, 80) : name; // tiếng Anh thì vẫn gọi bằng tên tiếng Việt
  const setPay = (it, card) => Object.assign(it, { type: 'chuyen', cat: VN.OTHER.chuyen, desc: own('Thanh toán dư nợ thẻ', it.said), src: '', to: card, off: true, kind: 'pay', why: 'Trả nợ thẻ, không phải khoản chi' });
  function toItems(rows, o) {
    o = o || {}; const src = o.srcId || '', rules = o.rules || [], existing = o.existing || [];
    const items = (rows || []).map(r => {
      const t = strip(r.desc), all = strip(r.raw || r.desc), by = r.dateBy || (r.date ? 'doc' : 'thieu'), it = { type: 'chi', amount: r.amount, desc: '', cat: '', date: r.date, src, to: '', cand: [], said: r.desc, dup: '', off: !!r.lapOff, check: !r.sure, why: r.lapOff ? 'Có thể trùng với ảnh khác' : r.why || (r.sure ? '' : 'Đọc chưa chắc, kiểm tra lại'), dateBy: by, lo: r.lo || '', hi: r.hi || '', anh: r.anh, ask: [...(r.ask || [])], pair: '', kind: '', doi: r.doi || '', full: !!r.full };
      const mark = w => { it.check = true; it.why = it.why ? it.why + '. ' + w : w; };
      if (r.dir === 'in') {
        const refund = () => { const n = nameOf(r.desc.replace(/(giao dịch |gd )?(hoàn tiền|hoàn phí|hoan tien|hoan phi|refund|reversal|cash ?back)/gi, ' ').trim() || r.desc, []); it.name = n.name; Object.assign(it, { type: 'thu', cat: 'Hoàn tiền', desc: BACK.test(t) && own('', r.desc) ? own('', r.desc) : FEE.test(t) || /hoan phi/.test(t) ? own('Hoàn phí', r.desc) : /^(hoan|refund|reversal|cash)/.test(strip(n.name)) || letters(n.name) < 3 ? 'Hoàn tiền' : 'Hoàn tiền ' + show(n.name, r.desc) }); if (PLAN.test(all)) mark('Chuyển sang trả góp'); return n; };
        if (vague(r.desc)) { Object.assign(it, { type: 'thu', cat: 'Hoàn tiền', desc: own('Hoàn tiền thẻ', r.desc) }); if (isDebt(r, rows)) setPay(it, src); mark('Ngân hàng ghi chung trả nợ và hoàn tiền'); }
        else if (BACK.test(t) || FEE.test(t) && !PAY.test(t)) refund();
        else if (PAY.test(t)) setPay(it, src);
        else if (SHOPS.some(x => x[0].test(t))) refund();                        // tiền về từ một nơi bán quen: hoàn tiền
        else { const n = refund(); if (letters(n.name) >= 2) Object.assign(it, { desc: show(n.name, r.desc), cat: VN.OTHER.thu }); mark('Tiền về thẻ, chưa rõ là hoàn tiền hay trả nợ'); }
      } else if (FEE.test(t) && !SHOPS.some(s => s[2] !== TAX && s[0].test(t))) { const f = FEES.slice(1).find(x => x[0].test(t)), k = VN.classify(r.desc, 'chi', rules); Object.assign(it, { desc: own('', r.desc) ? clean(r.desc).slice(0, 60) : f ? f[1] : nice(clean(r.desc)).slice(0, 60), cat: k.learned ? k.cat : TAX }); }
      else if (CASH.test(t)) { Object.assign(it, { type: 'chuyen', cat: VN.OTHER.chuyen, desc: own('Rút tiền mặt từ thẻ', r.desc) }); mark('Rút tiền mặt, chọn nơi nhận'); }
      else { const n = nameOf(r.desc, rules); it.name = n.name; Object.assign(it, { desc: show(n.name, r.desc), cat: n.cat }); if (!n.sure) mark(n.why); if (PLAN.test(all)) mark('Khoản trả góp'); }
      if (by === 'doan') mark('Ngày là phỏng đoán'); else if (by === 'thieu') mark('Chưa có ngày');
      // màn chi tiết có MCC: giữ MCC, khoản chi chưa chắc danh mục thì lấy theo MCC
      // "Loại giao dịch" của app ngân hàng (Ăn uống, Di chuyển...): dùng khi sổ chưa chắc danh mục
      if (r.loai && it.type === 'chi' && it.check && !(r.mcc && /^\d{4}$/.test(r.mcc))) { const M = { 'di chuyen': 'Đi lại', 'mua sam': 'Mua sắm khác' }, k = strip(r.loai), names = VN.catNames ? VN.catNames('chi') : [], c = names.find(n => strip(n) === k) || M[k]; if (c) it.cat = c; }
      if (r.mcc && /^\d{4}$/.test(r.mcc)) { it.mcc = r.mcc; const c = root.MCC && root.MCC.catOf && root.MCC.catOf(+r.mcc); if (c && it.type === 'chi' && (it.check || it.cat === VN.OTHER.chi)) it.cat = c; }
      if (r.fx) it.note = r.fx; it.old = []; return it;
    });
    // Khoản trong sổ có thể là chính khoản này: cùng số tiền, cùng chiều, cùng thẻ hoặc chưa rõ thẻ
    const way = x => x.type === 'thu' || x.type === 'chuyen' && x.to === src && src && x.src !== src ? 'in' : 'out', mineOf = e => !e.src && e.type !== 'chuyen' || e.src === src || e.to === src && src, day = e => /^\d{4}-\d\d-\d\d/.test(e.date || '');
    items.forEach(it => { for (const e of existing) if (e && Math.round(+e.amount) === it.amount && day(e) && mineOf(e) && way(e) === way(it)) it.old.push({ id: e.id, date: e.date.slice(0, 10), desc: e.desc || '', near: !!e.desc && alike(e.desc, it.desc) || !!e.said && alike(e.said, it.said), the: fromCard(e) }); });
    const out = settle(items);
    // hoàn tiền mà khoản mua nằm trong sổ từ trước: vẫn ghi Hoàn tiền, nêu khoản gốc
    out.forEach(it => { if (it.type !== 'thu' || it.pair || !it.name) return; const e = existing.filter(e => e && e.type === 'chi' && Math.round(+e.amount) === it.amount && day(e) && mineOf(e) && (!it.date || e.date.slice(0, 10) <= it.date && num(it.date) - num(e.date) < 120) && alike(e.desc || '', it.name)).sort((a, b) => a.date < b.date ? 1 : -1)[0]; if (e && !it.dup) it.why = (it.why ? it.why + '. ' : '') + `Hoàn của khoản ${e.desc} ngày ${dm(e.date)}`; });
    return out;
  }
  // Khoản cũ từng nhập từ thẻ (ngày đã rõ) hay ghi tay / nói? Câu nói luôn có số tiền, chữ trên sao kê thì không
  const fromCard = e => !!e.imp || !!e.said && !VN.amounts(e.said).some(a => a.v === Math.round(+e.amount));
  const sum = x => `${(x.name || x.desc)} ${x.type === 'thu' || x.kind === 'pay' ? '+' : '-'}${x.amount.toLocaleString('vi-VN')}`, sig = x => [x.amount, x.type === 'chi' ? 'out' : x.type === 'thu' || x.kind === 'pay' ? 'in' : 'out', x.name || x.desc].join('|');
  // Khớp với sổ: khoản cũ từ thẻ thì đòi đúng ngày, đúng tên; khoản ghi tay được lệch 3 ngày
  function match(L, used, strict) {
    const all = [], got = new Map(); L.forEach((it, i) => { if (it.date) for (const e of it.old || []) { if (used.has(e.id)) continue; const d = Math.abs(num(e.date) - num(it.date)); if (e.the ? !d && e.near : d <= 3 && (e.near || !strict)) all.push({ it, i, e, d: d + (e.near ? 0 : .5) }); } });
    all.sort((x, y) => x.d - y.d || x.i - y.i).forEach(({ it, e }) => { if (!got.has(it) && !used.has(e.id)) { got.set(it, e); used.add(e.id); } }); return got;
  }
  const asDup = (it, id, why) => { it.was = it.why; it.dup = id; it.off = true; it.why = why; }, again = e => `Có thể đã ghi: ${e.desc || 'khoản'} ngày ${dm(e.date)}`;
  // Ghép cặp mua / hoàn trước, rồi mới so với sổ. Không phân biệt được thì để off và hỏi một câu gộp (items.asks), không lặng lẽ.
  function settle(items) {
    for (const x of items) { if (x.pair || x.dup && x.chot !== 'cu') { x.why = x.was || ''; x.off = x.kind === 'pay'; x.dup = ''; if (x.pair) { x.pair = ''; x.kind = ''; } } x.ask = x.ask.filter(q => !/^trung-/.test(q)); }
    const keep = new Set(items.filter(x => x.chot === 'cu').map(x => x.dup)), free = x => !x.chot, asks = []; let nth = Math.max(0, ...items.map(x => x.hoi || 0));
    const unpair = x => { if (x.pair) { x.why = x.was || ''; x.off = false; x.pair = x.kind = ''; } }, work = L => { L.forEach(unpair); pairs(L); const used = new Set(keep), U = L.filter(x => !x.pair && free(x)), hit = match(U, used, false), cs = new Map(); L.forEach(x => { if (x.pair) cs.set(x.pair, [...(cs.get(x.pair) || []), x]); });
      const P = [...cs.values()].filter(c => c.every(free)), hp = match(P.flat(), used, true), half = P.filter(c => c.filter(x => hp.has(x)).length === 1); return { U, hit, hp, half, used }; };
    const live = items.filter(x => x.chot !== 'cu'); let w = work(live);
    if (w.half.length) { // cặp trùng một nửa: có ảnh nào đã nhập từ lần trước không? Khi đó khoản mua rồi hủy được để riêng nên sổ không có
      const seen = new Set(), used = new Set(keep), shots = [...new Set(live.map(x => x.anh))].filter(a => a !== undefined);
      for (const a of shots) { const L = live.filter(x => x.anh === a && free(x)), u = new Set(used), m = match(L, u, true), rest = L.filter(x => !m.has(x)); if (m.size < L.length * .6 || new Set([...m.keys()].map(sig)).size < 2) continue;
        if (!rest.every(x => live.some(y => y !== x && y.amount === x.amount && y.name === x.name && (y.type === 'thu') !== (x.type === 'thu')))) continue; L.forEach(x => seen.add(x)); u.forEach(id => used.add(id));
        L.forEach(unpair); m.forEach((e, x) => asDup(x, e.id, again(e))); rest.forEach(x => asDup(x, 'anh-cu', 'Ảnh này đã nhập trước đó, khi ấy khoản này được để riêng vì mua rồi hủy')); }
      if (seen.size) { used.forEach(id => keep.add(id)); w = work(live.filter(x => !seen.has(x))); }
    }
    const { U, hit, hp, half } = w, seq = U.filter(x => x.anh !== undefined), card = x => hit.has(x) && hit.get(x).the, ok = new Set();
    // Trùng chắc: sao kê đủ kỳ; ngày có đủ trong ảnh; hoặc một đoạn liền ở đầu / cuối lô có từ 2 số tiền khác nhau
    for (let i = 0; i < seq.length;) { if (!card(seq[i])) { i++; continue; } let j = i; while (j < seq.length && card(seq[j])) j++; const run = seq.slice(i, j); if ((!i || j === seq.length) && new Set(run.map(sig)).size > 1) run.forEach(x => ok.add(x)); i = j; }
    const doubt = []; hit.forEach((e, x) => { asDup(x, e.id, again(e)); if (e.the ? x.anh !== undefined && !x.full && !ok.has(x) : !e.near && e.date !== x.date) doubt.push(x); });
    const list = L => { const m = new Map(); L.forEach(x => { const k = sum(x) + (x.date ? ` ngày ${dm(x.date)}` : ''); m.set(k, (m.get(k) || 0) + 1); }); const a = [...m].map(([k, n]) => k + (n > 1 ? ` (${n} khoản)` : '')); return a.slice(0, 3).join(', ') + (a.length > 3 ? ` và ${a.length - 3} khoản khác` : ''); };
    if (doubt.length) { const id = `trung-${++nth}`; doubt.forEach(x => { x.ask.push(id); x.check = true; }); asks.push({ id, kind: 'chong', n: doubt.length, anh: doubt[0].anh ?? 0, text: `${doubt.length} khoản giống khoản đã có trong sổ: ${list(doubt)}. Đang tạm không ghi. Là khoản cũ hay khoản mới?`, goi: 'gop', lo: '', hi: '', opts: [{ v: 'giu', label: 'Khoản mới, ghi thêm' }, { v: 'gop', label: 'Khoản cũ, đã ghi rồi' }] }); }
    if (half.length) { const id = `trung-${++nth}`, one = half.map(c => c.find(x => hp.has(x))); one.forEach(x => { x.ask.push(id); x.nua = hp.get(x).id; }); asks.push({ id, kind: 'chong', n: one.length, anh: one[0].anh ?? 0, text: `Sổ đã có ${list(one)}, giống một nửa của ${half.length} cặp mua rồi hủy trong lần nhập này. Nếu là cùng khoản thì cần ghi nốt nửa còn lại. Có phải cùng khoản?`, goi: 'giu', lo: '', hi: '', opts: [{ v: 'gop', label: 'Cùng khoản, ghi nốt nửa kia' }, { v: 'giu', label: 'Cặp khác, để riêng cả hai' }] }); }
    items.asks = asks; items.dup = items.filter(x => x.dup).length; return items;
  }
  // Mua rồi hủy: khoản vào ghép với khoản mua CŨ hơn gần nhất, cùng tên, đúng cùng số tiền. Cả hai mặc định không chọn.
  function pairs(items) {
    let s = 0, last = ''; items.forEach(x => { if (x.date) { if (last) s += Math.sign(num(x.date) - num(last)); last = x.date; } });
    const L = s > 0 ? [...items].reverse() : items, used = new Set(); let n = 0;
    L.forEach((h, i) => { if (h.type !== 'thu' || h.dup || h.off || !h.name) return; let best = null, bd = 1e9;
      L.forEach((m, j) => { if (m.type !== 'chi' || m.dup || m.off || used.has(m) || m.amount !== h.amount || m.name !== h.name) return; const both = m.date && h.date, gap = both ? num(h.date) - num(m.date) : 0; if (gap < 0) return;
        if (!gap && j < i && !(both && m.anh !== h.anh)) return; const d = gap * 1e4 + Math.abs(j - i); if (d < bd) { bd = d; best = m; } }); // cùng ngày, cùng ảnh: khoản mua phải nằm ở phía cũ hơn
      if (!best) return; used.add(best); const id = 'cap-' + (++n); for (const x of [best, h]) { x.was = x.why; Object.assign(x, { pair: id, kind: 'pair', off: true, why: 'Mua rồi hủy, tổng bằng 0' }); } });
    return items;
  }
  // Trả lời một câu hỏi. v: ngày 'YYYY-MM-DD' | 'bo' | 'giu' | 'gop' | 'hoan' | 'no'. Trả mảng mới, không sửa mảng cũ.
  function answer(items, id, v) {
    let out = items.map(x => ({ ...x, ask: [...(x.ask || [])] })); const hit = out.filter(x => x.ask.includes(id)); if (!hit.length) return settle(out);
    const drop = (x, re) => { const f = w => (w || '').split('. ').filter(p => !re.test(p)).join('. '); x.why = f(x.why); x.was = f(x.was); if (!(x.pair || x.dup ? x.was : x.why)) x.check = false; };
    if (/^trung-/.test(id)) hit.forEach(x => { x.hoi = +id.slice(6); if (x.pair) { if (v === 'gop') { const e = x.nua; x.why = x.was || ''; x.pair = x.kind = ''; asDup(x, e, 'Đã ghi trong sổ'); x.chot = 'cu'; } else out.filter(y => y.pair === x.pair).forEach(y => { y.chot = 'cap'; }); }
      else if (v === 'gop') { x.chot = 'cu'; x.check = false; } else { x.why = x.was || ''; x.dup = ''; x.off = x.kind === 'pay'; x.chot = 'moi'; x.check = !!x.why; } });
    else if (v === 'bo' || v === 'gop') out = out.filter(x => !x.ask.includes(id));
    else for (const x of hit) {
      if (/^\d{4}-\d\d-\d\d$/.test(v)) { if (id === 'ngay-chup' && x === hit[0]) { const k = num(v) - num(x.date); if (k) out.forEach(y => { if (y.doi === id && !hit.includes(y) && y.date) y.date = iso(num(y.date) + k); }); } x.date = v; x.dateBy = 'doc'; x.lo = x.hi = v; drop(x, /^(Ngày là phỏng đoán|Chưa có ngày)$/); }
      else if (v === 'hoan') { const c = x.src || x.to; Object.assign(x, { type: 'thu', cat: 'Hoàn tiền', desc: own('Hoàn tiền thẻ', x.said), src: c, to: '', kind: '', off: !!x.dup }); drop(x, /^(Ngân hàng ghi chung|Trả nợ thẻ)/); }
      else if (v === 'no') { const c = x.to || x.src; setPay(x, c); x.was = x.why; x.check = false; }
      else if (v !== 'giu') continue; else if (/^(lap|chong)-/.test(id)) { x.off = false; drop(x, /^Có thể trùng với ảnh khác$/); } x.ask = x.ask.filter(q => q !== id);
    }
    return settle(out);
  }

  // ---------- tải thư viện và mở tệp ----------
  const PDF = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', CMAP = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/', XLS = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => { e.remove(); no(err('net')); }; document.head.append(e); });
  async function readPDF(buf, o, say, race) {
    say(.02, 'Đang tải bộ đọc PDF'); if (!root.pdfjsLib) { await race(script(PDF + 'pdf.min.js')); root.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF + 'pdf.worker.min.js'; }
    const L = root.pdfjsLib, task = L.getDocument({ data: new Uint8Array(buf), password: o.password || undefined, isEvalSupported: false, cMapUrl: CMAP + 'cmaps/', cMapPacked: true, standardFontDataUrl: CMAP + 'standard_fonts/' }); // isEvalSupported: chặn lỗ hổng chạy mã qua phông chữ của bản 3.x
    let doc; try { doc = await race(task.promise); } catch (e) { if (e && e.name === 'PasswordException') throw err('password', { wrong: !!o.password }); if (e && e.code) throw e; throw err(/network|worker|fetch/i.test(e && e.message) ? 'net' : 'unsupported'); }
    try {
      const lines = [], n = Math.min(doc.numPages, 40); let chars = 0, base = 0;
      for (let p = 1; p <= n; p++) {
        say(.1 + .8 * (p - 1) / n, `Đang đọc trang ${p}/${n}`); const page = await race(doc.getPage(p)), vp = page.getViewport({ scale: 1 }), tc = await race(page.getTextContent()), cells = [];
        for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]), h = it.height || Math.hypot(it.transform[2], it.transform[3]) || 8; chars += letters(it.str); cells.push({ t: it.str, x, x2: x + it.width, y: base + y - h, h }); }
        lines.push(...rowsFrom(cells)); base += vp.height + 200;
      }
      if (chars > 60 * Math.min(n, 2)) { const r = parseLines(lines, { today: o.today, kind: 'pdf' }); if (r.rows.length || r.skipped.length > 2) { if (doc.numPages > n) r.skipped.push({ raw: `Trang ${n + 1} đến ${doc.numPages}`, why: 'PDF quá dài, chỉ đọc ' + n + ' trang đầu' }); return r; } }
      if (!root.OCR || !root.OCR.available) throw err('empty');
      const res = [], two = [], k = Math.min(n, 12); // PDF chỉ là ảnh
      for (let p = 1; p <= k; p++) {
        const page = await race(doc.getPage(p)), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(3, 1700 / Math.min(v1.width, v1.height)) }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await race(page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise);
        const ls = await root.OCR.lines(c, { mode: '6', signal: o.signal, onProgress: q => say(.1 + .9 * (p - 1 + q * .65) / k, `Đang đọc chữ trang ${p}/${k}`) }), l2 = await root.OCR.lines(c, { mode: '6', zoom: ZOOM, signal: o.signal, onProgress: q => say(.1 + .9 * (p - .35 + q * .35) / k, `Đang đọc lại trang ${p}/${k}`) });
        res.push(...fromOCR(ls).map(l => shift(l, (p - 1) * 1e5))); two.push(...fromOCR(l2).map(l => shift(l, (p - 1) * 1e5)));
      }
      const po = { today: o.today, kind: 'pdf', ocr: true }, r = verify(parseLines(res, po), parseLines(two, po)); if (doc.numPages > k) r.skipped.push({ raw: `Trang ${k + 1} đến ${doc.numPages}`, why: 'PDF ảnh quá dài, chỉ đọc ' + k + ' trang đầu' }); return r;
    } finally { try { task.destroy(); } catch (e) { } }
  }
  const shift = (l, dy) => ({ ...l, y: l.y + dy });
  // SheetJS chạy trong worker riêng: tệp lạ không chạm được tới trang, treo thì tắt được
  const readXLS = (buf, race) => { let w, url; return race(new Promise((ok, no) => {
    const code = `try{importScripts(${JSON.stringify(XLS)})}catch(e){postMessage({net:1})}onmessage=function(m){try{var b=XLSX.read(new Uint8Array(m.data),{type:'array',cellFormula:false,cellHTML:false,cellStyles:false});postMessage({g:b.SheetNames.map(function(n){return XLSX.utils.sheet_to_json(b.Sheets[n],{header:1,raw:true,defval:'',blankrows:false})})})}catch(e){postMessage({bad:String(e&&e.message||e)})}}`;
    url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); w = new Worker(url);
    const t = setTimeout(() => no(err('timeout')), 60000), done = f => v => { clearTimeout(t); f(v); };
    w.onmessage = m => m.data.net ? done(no)(err('net')) : m.data.g ? done(ok)(m.data.g) : done(no)(/password|encrypt/i.test(m.data.bad) ? err('unsupported', { why: 'Tệp Excel có mật khẩu. Hãy mở bằng Excel rồi lưu lại không mật khẩu.' }) : err('unsupported'));
    w.onerror = () => done(no)(err('net')); w.postMessage(buf);
  })).finally(() => { w && w.terminate(); URL.revokeObjectURL(url); }); };
  // ---------- Statement.sheetRows: hàng thô của một sheet (cho nhập Sổ vàng) ----------
  // Chạy trong worker SheetJS (chuỗi mã ghép từ hàm này, nên hàm phải tự đủ, không dùng biến bên ngoài).
  // Trả mảng các hàng từ hàng 1 (có cả hàng tiêu đề), cột từ A; ô trống là ''; số giữ nguyên số (không làm tròn);
  // ô định dạng ngày ra 'YYYY-MM-DD' (đổi từ số sê-ri, không qua múi giờ); hàng trống hoàn toàn bị bỏ.
  function sheetGrid(X, wb, name) {
    const names = wb.SheetNames || [], pick = name ? names.find(n => n === name) || names.find(n => String(n).trim().toLowerCase() === String(name).trim().toLowerCase()) : names[0];
    if (!pick) return { names, rows: null };
    const ws = wb.Sheets[pick], ref = ws && ws['!ref']; if (!ref) return { names, sheet: pick, rows: [] };
    const R = X.utils.decode_range(ref), d1904 = !!(wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.date1904), p2 = n => String(n).padStart(2, '0');
    const ngay = v => { const n = Math.floor(v); if (!(n >= 0 && n < 2958466)) return null; const base = d1904 ? Date.UTC(1904, 0, 1) : n < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30); const d = new Date(base + n * 864e5); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); };
    const isDate = c => { if (c.t === 'd') return true; if (c.t !== 'n') return false; const z = c.z; if (typeof z === 'number') return X.SSF && X.SSF._table ? X.SSF.is_date(X.SSF._table[z] || '') : false; return !!z && z !== 'General' && X.SSF.is_date(z); };
    const rows = [];
    for (let r = 0; r <= R.e.r; r++) {
      const row = []; let any = false;
      for (let c = 0; c <= R.e.c; c++) {
        const cell = ws[X.utils.encode_cell({ r, c })]; let v = '';
        if (cell && cell.v !== undefined && cell.v !== null && cell.t !== 'e' && cell.t !== 'z') {
          if (cell.t === 'd' && cell.v instanceof Date) v = cell.v.getFullYear() + '-' + p2(cell.v.getMonth() + 1) + '-' + p2(cell.v.getDate());
          else if (isDate(cell) && typeof cell.v === 'number') v = ngay(cell.v) || cell.v;
          else v = cell.v;
        }
        if (v !== '') any = true; row.push(v);
      }
      while (row.length && row[row.length - 1] === '') row.pop();
      if (any) rows.push(row);
    }
    return { names, sheet: pick, rows };
  }
  // sheetRows(file, sheetName?) → Promise<mảng hàng>. Không có sheet đó: lỗi code 'sheet', kèm danh sách tên sheet (e.names).
  const sheetRows = async (file, name) => {
    const buf = await file.arrayBuffer(); if (!buf.byteLength) throw err('empty'); let w, url;
    const g = await new Promise((ok, no) => {
      const code = `var sheetGrid=${sheetGrid.toString()};try{importScripts(${JSON.stringify(XLS)})}catch(e){postMessage({net:1})}onmessage=function(m){try{var b=XLSX.read(new Uint8Array(m.data.buf),{type:'array',cellFormula:false,cellHTML:false,cellStyles:false,cellNF:true,cellDates:false});postMessage({r:sheetGrid(XLSX,b,m.data.name)})}catch(e){postMessage({bad:String(e&&e.message||e)})}}`;
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); w = new Worker(url);
      const t = setTimeout(() => no(err('timeout')), 60000), done = f => v => { clearTimeout(t); f(v); };
      w.onmessage = m => m.data.net ? done(no)(err('net')) : m.data.r ? done(ok)(m.data.r) : done(no)(/password|encrypt/i.test(m.data.bad) ? err('unsupported', { why: 'Tệp Excel có mật khẩu. Hãy mở bằng Excel rồi lưu lại không mật khẩu.' }) : err('unsupported'));
      w.onerror = () => done(no)(err('net')); w.postMessage({ buf, name: name || '' });
    }).finally(() => { w && w.terminate(); url && URL.revokeObjectURL(url); });
    if (!g.rows) throw err('sheet', { names: g.names, why: `Tệp không có sheet “${name}”. Các sheet: ${g.names.join(', ')}.` });
    return g.rows;
  };
  function kindOf(f, b) {
    const n = (f.name || '').toLowerCase(), t = f.type || '', s = String.fromCharCode(...b.slice(0, 8));
    if (s.startsWith('%PDF') || /\.pdf$/.test(n)) return 'pdf'; if (/^image\//.test(t) || /\.(png|jpe?g|webp|heic|heif|gif|bmp)$/.test(n)) return 'image';
    if (s.startsWith('PK') || b[0] === 0xD0 && b[1] === 0xCF || /\.(xlsx?|xlsm|xlsb|ods)$/.test(n)) return 'sheet'; if (/\.(csv|tsv|txt)$/.test(n) || /^text\//.test(t)) return 'csv'; return '';
  }
  async function read(file, o) {
    o = { ...(o || {}) }; const sig = o.signal; if (sig && sig.aborted) throw err('abort');
    let stop; const stopped = new Promise((_, no) => stop = no); stopped.catch(() => { }); const on = () => stop(err('abort')), race = p => { p.catch(() => { }); return Promise.race([p, stopped]); }; sig && sig.addEventListener('abort', on);
    const say = (p, t) => { try { o.onProgress && o.onProgress(Math.max(0, Math.min(1, p)), t); } catch (e) { } };
    try {
      say(0, 'Đang mở tệp'); const buf = await race(file.arrayBuffer()).catch(e => { throw e.code ? e : err('unsupported'); }), b = new Uint8Array(buf); if (!b.length) throw err('empty');
      const kind = kindOf(file, b); let r;
      if (kind === 'pdf') r = await readPDF(buf, o, say, race);
      else if (kind === 'sheet') { say(.2, 'Đang đọc bảng tính'); const gs = (await readXLS(buf, race)).map(g => parseGrid(g, { today: o.today, kind: 'sheet' })).filter(g => g.rows.length || g.skipped.length); r = gs[0] || null; gs.slice(1).forEach(g => { r.rows.push(...g.rows); r.skipped.push(...g.skipped); if (g.rows.length) r.meta.total = null; }); }
      else if (kind === 'csv') { const t = decode(buf); r = /<table/i.test(t) ? (await readXLS(buf, race)).map(g => parseGrid(g, { today: o.today, kind: 'sheet' }))[0] : parseGrid(parseCSV(t), { today: o.today, kind: 'csv' }); if (!r || !r.rows.length) { const q = parseLines(t, { today: o.today, kind: 'csv' }); if (q.rows.length) r = q; } }
      else if (kind === 'image') {
        if (!root.OCR || !root.OCR.available) throw err('unsupported');
        const once = (o2, a, b) => root.OCR.lines(file, { ...o2, signal: sig, onProgress: (p, t) => say(a + (b - a) * p, t) }).then(ls => parseLines(fromOCR(ls), { today: o.today, kind: 'image' }), e => { throw e.code === 'image' ? err('unsupported') : e; });
        // có cột tiền: một lần đọc trang (vie) + một lần đọc dải số (eng). Không thì đọc hai lần ở hai cỡ rồi so
        const T = await root.OCR.table(file, { signal: sig, onProgress: (p, t) => say(p * (p < .8 ? .8 : 1), t) }).catch(e => { throw e.code === 'image' ? err('unsupported') : e; });
        r = parseTable(T, { today: o.today });
        if (!r || !r.rows.length) { r = parseLines(fromOCR(T.lines), { today: o.today, kind: 'image' }); if (!r.rows.length) r = await once({ mode: '4' }, .8, .85); if (r.rows.length) r = verify(r, await once({ mode: '6', zoom: ZOOM }, .85, 1)); }
      } else throw err('unsupported');
      if (!r || !r.rows.length && !(r.seq || []).some(e => e.miss) && !r.skipped.some(s => /ngoại tệ|không có ngày|Không thấy/.test(s.why))) throw err('empty');
      r.meta.file = { name: file.name || '', mod: file.lastModified, pick: o.pick }; r.meta.today = dayOf(o.today); r.seq = r.seq || r.rows.map((_, k) => ({ r: k })); say(1, 'Đã đọc xong'); return r;
    } finally { sig && sig.removeEventListener('abort', on); }
  }

  root.Statement = { sheetRows, accept: 'image/*,.pdf,application/pdf,.xlsx,.xls,.csv,.tsv,.txt,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', read, merge, toItems, answer, parseLines, parseTable, parseGrid, parseCSV, rowsFrom, fromOCR, verify, _: { unmark, dates, money, clean, nameOf, decode, fix, sheetGrid } };
})(typeof window === 'undefined' ? globalThis : window);
