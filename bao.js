// Hỏi sổ, báo cáo theo tháng, khoản lặp. Chỉ là hàm tính trên máy, không đụng màn hình hay kho lưu.
(function (root) {
  const VN = root.VN, DAY = 864e5, pad = n => String(n).padStart(2, '0'), strip = s => VN.strip(String(s || ''));
  const num = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY, iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const INV = 'Tích sản, đầu tư', BACK = 'Hoàn tiền', isBack = x => x.type === 'thu' && x.cat === BACK, isInv = x => x.type === 'chi' && x.cat === INV;
  // Thu dùng chung với ts-so.js (window.isThu): thu không phải Hoàn tiền và không phải "Bán tích sản". Gọi lúc chạy nên nạp bao.js trước ts-so.js vẫn đúng.
  const SELL = 'Bán tích sản', thuFb = x => x.type === 'thu' && x.cat !== BACK && x.cat !== SELL, isThu = x => (typeof root.isThu === 'function' ? root.isThu : thuFb)(x);
  // Tích sản ròng như Tổng quan (app.js): mua (chi Tích sản) − bán (thu "Bán tích sản", theo số tiền). Sổ không có khoản bán thì y như cũ.
  const isSell = x => x.type === 'thu' && x.cat === SELL, invNet = L => sum(L.filter(isInv), own) - sum(L.filter(isSell), amt);
  const own = x => (x.type === 'chi' || x.type === 'thu') && root.Chia && root.Chia.mine ? root.Chia.mine(x) : x.amount; // khoản chi/thu nhóm: chỉ phần của tôi
  const net = x => isBack(x) ? -own(x) : x.type === 'chi' && !isInv(x) ? own(x) : 0, sum = (a, f) => a.reduce((n, x) => n + f(x), 0), amt = x => x.amount;
  const addM = (m, n) => { const k = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(k / 12)}-${pad(k % 12 + 1)}`; }, endOf = m => iso(num(addM(m, 1) + '-01') - 1), month = m => ({ from: m + '-01', to: endOf(m) });
  const words = s => strip(s).replace(/[^a-z0-9]+/g, ' ').trim(), key = x => words(x.desc).split(' ').filter(w => !/\d/.test(w)).slice(0, 4).join(' ');

  // ----- hỏi sổ -----
  const SURE = /\b(bao nhieu|may tien|het may|may lan|(?:het|xai|tieu|chi|mat|ton) nhieu(?= tien| *$| trong| thang| tuan| hom| cho))\b/, SOFT = /\b(nhieu nhat|lon nhat|dat nhat|gan nhat|gan day nhat|khi nao|bao gio|hom nao|ngay nao|the nao)\b/;
  const DOING = /^ ?(?:\S+ ){0,2}?(mua|an|uong|cho|di|do|nap|gui|dong|sua|dat|sam|tang|bieu|phai tra|tra tien|grab|taxi)\b/, VAGUE = /\b(hom|ngay|khi|luc|bao) (nao|gio) (do|cung|thi|tra|bay|di)\b/;
  // Tiền nằm ở đâu trong câu cũng là câu ghi: "1.5 triệu", "5 chục", "10 đô", "35k"
  const CASH = /\d[\d.,]*\s*(?:k|nghin|ngan|ngin|tr|trieu|cu|chuc|tram|ty|ti|dong|vnd|do|do la|usd|euro|yen|te|xu|lit|chai)\b|\d(?:d|k|tr)\b|[$€]\s*\d|\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|may|nua|vai)\s+(?:chuc|tram|trieu|nghin|cu|ty|do)\b|\b(?:chuc|tram)\s+(?:nghin|ngan|ngin|k|trieu|dong|cu)\b/;
  const N = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10, 'muoi mot': 11, 'muoi hai': 12, gieng: 1, chap: 12 }, NW = '\\d{1,3}|muoi mot|muoi hai|mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi|gieng|chap', toN = s => N[s] || +s;
  function when(t, today) { // { from, to, label, a, b }
    const m0 = today.slice(0, 7), y0 = +today.slice(0, 4), wd = (new Date(num(today) * DAY).getUTCDay() + 6) % 7, back = n => iso(num(today) - n); let m;
    const hit = (m, from, to, label, cmp) => ({ from, to, label, cmp, a: m.index, b: m.index + m[0].length }), f = r => new RegExp('(?:trong |cua |vao |tinh )?\\b(?:' + r + ')\\b').exec(t);
    const dmy = (d, k, y) => { const s = y0 && `${y || y0}-${pad(k)}-${pad(d)}`; return !(k >= 1 && k <= 12 && d >= 1 && s <= endOf(s.slice(0, 7))) ? '' : !y && s > today ? `${y0 - 1}-${s.slice(5)}` : s; }, show = s => `${+s.slice(8)}/${+s.slice(5, 7)}${+s.slice(0, 4) === y0 ? '' : '/' + s.slice(0, 4)}`;
    if (m = f('(?:tu )?(?:ngay )?(\\d{1,2})(?:[/-](\\d{1,2}))? (?:den|toi) (?:ngay )?(\\d{1,2})(?:(?:[/-]| thang )(\\d{1,2})| thang nay)?')) { const k2 = +(m[4] || m[2] || m0.slice(5)), B = dmy(+m[3], k2), A = dmy(+m[1], +(m[2] || k2)); if (A && B && A <= B) return hit(m, A, B, `Từ ${show(A)} đến ${show(B)}`); return null; }
    if (m = f('(?:ngay|mung|hom) (\\d{1,2}) thang (\\d{1,2})(?: nam (20\\d\\d))?')) { const s = dmy(+m[1], +m[2], m[3] && +m[3]); if (s) return hit(m, s, s, 'Ngày ' + show(s)); }
    if (m = f('(?:ngay|mung|hom) (\\d{1,2})(?![\\d/.-])(?: thang (?:nay))?')) { let s = `${m0}-${pad(+m[1])}`; if (s > today) s = `${addM(m0, -1)}-${pad(+m[1])}`; if (+m[1] >= 1 && s <= endOf(s.slice(0, 7))) return hit(m, s, s, 'Ngày ' + show(s)); }
    if (m = f('(thu (?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat)(?: (tuan nay|tuan truoc|vua roi|vua qua|roi|truoc))?')) { const w = { hai: 0, ba: 1, tu: 2, nam: 3, sau: 4, bay: 5, 2: 0, 3: 1, 4: 2, 5: 3, 6: 4, 7: 5 }[m[1].slice(4)] ?? 6, c = m[1] === 'chu nhat' ? 6 : w; let n = wd - c; if (m[2] === 'tuan truoc') n += 7; else if (n < 0 || n === 0 && /roi|qua|truoc/.test(m[2] || '')) n += 7; return hit(m, back(n), back(n), 'Ngày ' + show(back(n))); }
    if (m = f('cuoi tuan(?: (nay|truoc|roi|vua roi|qua))?')) { let n = wd - 5; if (n < 0 || m[1] && m[1] !== 'nay') n += 7; return hit(m, back(n), back(n - 1), 'Cuối tuần ' + show(back(n))); }
    if (m = f('quy ([1-4])(?: nam (20\\d\\d|nay|ngoai))?')) { const q = +m[1]; let y = m[2] ? /20/.test(m[2]) ? +m[2] : m[2] === 'nay' ? y0 : y0 - 1 : y0; if (!m[2] && `${y}-${pad(q * 3 - 2)}` > m0) y--; return hit(m, `${y}-${pad(q * 3 - 2)}-01`, endOf(`${y}-${pad(q * 3)}`), `Quý ${q}${y === y0 ? '' : '/' + y}`); }
    if (m = f('hom nay|bua nay')) return hit(m, today, today, 'Hôm nay'); if (m = f('hom qua|bua qua')) return hit(m, back(1), back(1), 'Hôm qua'); if (m = f('hom kia|bua kia')) return hit(m, back(2), back(2), 'Hôm kia');
    if (m = f('tuan (?:nay)|tu dau tuan')) return hit(m, back(wd), today, 'Tuần này'); if (m = f('tuan (?:truoc|roi|vua roi|qua)')) return hit(m, back(wd + 7), back(wd + 1), 'Tuần trước');
    if (m = f(`(?:trong )?(${NW}) (ngay|tuan|thang) (?:qua|gan day|gan nhat|vua qua|vua roi|tro lai day|truoc)`)) { const n = toN(m[1]); if (n > 0) return m[2] === 'thang' ? hit(m, addM(m0, 1 - n) + '-01', today, `${n} tháng gần đây`) : hit(m, back(n * (m[2] === 'tuan' ? 7 : 1) - 1), today, `${n} ${m[2] === 'tuan' ? 'tuần' : 'ngày'} gần đây`); }
    if (m = f('thang nay|tu dau thang(?: nay)?(?: den nay| toi gio)?')) return hit(m, m0 + '-01', endOf(m0), 'Tháng này', addM(m0, -1)); if (m = f('thang (?:truoc|roi|vua roi|vua qua)')) { const k = addM(m0, -1); return hit(m, k + '-01', endOf(k), 'Tháng trước'); }
    if (m = f(`thang (${NW})(?: nam (20\\d\\d|nay|ngoai|truoc))?`)) { const k = toN(m[1]); if (k >= 1 && k <= 12) { let y = m[2] ? /20/.test(m[2]) ? +m[2] : m[2] === 'nay' ? y0 : y0 - 1 : k > +today.slice(5, 7) ? y0 - 1 : y0; const q = `${y}-${pad(k)}`; return hit(m, q + '-01', endOf(q), 'Tháng ' + k + (y === y0 ? '' : '/' + y)); } }
    if (m = f('nam nay|tu dau nam(?: nay)?(?: den nay| toi gio)?')) return hit(m, y0 + '-01-01', y0 + '-12-31', 'Năm nay'); if (m = f('nam (?:ngoai|truoc|roi)')) return hit(m, y0 - 1 + '-01-01', y0 - 1 + '-12-31', 'Năm ngoái'); if (m = f('nam (20\\d\\d)')) return hit(m, m[1] + '-01-01', m[1] + '-12-31', 'Năm ' + m[1]);
    if (m = f('tu truoc (?:den|toi) (?:nay|gio)|tat ca|tu hoi nao (?:den|toi) gio')) return hit(m, '0000-01-01', '9999-12-31', 'Từ trước tới nay');
    if (m = f('(?:ngay )?(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](20\\d\\d))?')) { const d = +m[1], k = +m[2]; let y = m[3] ? +m[3] : y0, s = `${y}-${pad(k)}-${pad(d)}`; if (!m[3] && s > today) s = `${--y}-${s.slice(5)}`; if (k >= 1 && k <= 12 && d >= 1 && s <= endOf(s.slice(0, 7))) return hit(m, s, s, `Ngày ${d}/${k}${y === y0 ? '' : '/' + y}`); }
    return null;
  }
  const PARTS = VN.catNames('chi').filter(c => c !== VN.OTHER.chi).flatMap(c => c.split(', ').map(p => [strip(p), c])).filter(p => p[0].length > 4 && p[0] !== 'mua sam khac').concat([['sieu thi', 'Siêu thị, đi chợ'], ['di cho', 'Siêu thị, đi chợ'], ['mua vang', INV], ['mua sam', 'Mua sắm khác']]).sort((a, b) => b[0].length - a[0].length);
  const FILL = /\b(bao nhieu|may tien|het may|may lan|nhieu nhat|lon nhat|dat nhat|gan day nhat|gan nhat|khi nao|bao gio|hom nao|ngay nao|lan|khoan|muc|danh muc|tong cong|tong|cong|tien|het|chi tieu|chi phi|chi|tieu|xai|ton|da|toi|minh|em|anh|roi|la|thi|vay|the|nhi|a|ha|cho|trong|o|tai|nao|gi|cai|nhung|cac|nay|duoc|bi|moi|vao|ve|cua|nhat|co|con|mua|hom|di|nhieu|duoc|dong|so|xem|hoi|biet|giup|vua|tra|bang|qua|quet|tin dung|tai khoan|the)\b/g;
  const PET = VN.catNames('chi').includes('Thú cưng') ? 'Thú cưng' : '';
  const CATW = [[/\b(vang|tich san|dau tu|co phieu|chung khoan|chung chi quy)\b/, INV], ...(PET ? [[/\b(?:nuoi )?(?:meo|cho meo|thu cung|pet|thu y)\b|\bnuoi (?:cho|ca|chim)\b/, PET]] : [])];
  const catOf = s => { const c = PARTS.find(c => new RegExp('\\b' + c[0] + '\\b').test(s)); if (c) return c[1]; const w = CATW.find(w => w[0].test(s)); return w ? w[1] : ''; };
  const GEN = new Set('an uong ngoai nha gui choi lam hang ngay do linh tinh dich vu khac ban be nguoi rieng chung'.split(' '));
  const STOP = new Set('ra thi con chi tieu xai het bao may tong tat da minh toi em anh roi la duoc nua trong cua o tai la sao vay nhi'.split(' '));
  // Kỳ mà when() chưa có: "từ tháng 9 đến tháng 11", "đầu/giữa/cuối tháng", "cuối năm ngoái", "6 tháng đầu năm", "quý này/quý trước"
  function spans(t, today) {
    const m0 = today.slice(0, 7), y0 = +today.slice(0, 4), k0 = +today.slice(5, 7), d0 = +today.slice(8), out = []; let m;
    const H = (m, from, to, label) => out.push({ from, to, label, a: m.index, b: m.index + m[0].length }), yr = s => /20/.test(s) ? +s : s === 'nay' ? y0 : y0 - 1, Y = y => y === y0 ? '' : '/' + y;
    const yOf = (k, s) => s ? yr(s) : k > k0 ? y0 - 1 : y0, YS = '(?: nam (20\\d\\d|nay|ngoai|truoc))?';
    for (const re = new RegExp(`\\b(?:tu )?thang (${NW})${YS} (?:den|toi|cho den|-) (?:het )?thang (${NW}|nay)${YS}\\b`, 'g'); m = re.exec(t);) {
      const k2 = m[3] === 'nay' ? k0 : toN(m[3]), y2 = m[3] === 'nay' ? y0 : yOf(k2, m[4]), k1 = toN(m[1]), y1 = m[2] ? yr(m[2]) : k1 <= k2 ? y2 : y2 - 1, a = `${y1}-${pad(k1)}`, b = `${y2}-${pad(k2)}`;
      if (k1 >= 1 && k1 <= 12 && k2 >= 1 && k2 <= 12 && a <= b) H(m, a + '-01', endOf(b), `Từ tháng ${k1}${Y(y1)} đến tháng ${k2}${Y(y2)}`); else return null;
    }
    for (const re = new RegExp(`\\b(dau|giua|cuoi) thang(?: (nay|truoc|roi|vua roi|vua qua|${NW})${YS})?\\b`, 'g'); m = re.exec(t);) {
      if (prevW(t, m.index) === 'tu') continue; const s = { dau: 1, giua: 11, cuoi: 21 }[m[1]]; let q;
      if (!m[2]) q = d0 >= s ? m0 : addM(m0, -1); else if (m[2] === 'nay') q = m0; else if (/^(truoc|roi|vua)/.test(m[2])) q = addM(m0, -1); else { const k = toN(m[2]); if (!(k >= 1 && k <= 12)) return null; q = `${yOf(k, m[3])}-${pad(k)}`; }
      const e = s === 21 ? +endOf(q).slice(8) : s + 9, k = +q.slice(5), y = +q.slice(0, 4);
      H(m, `${q}-${pad(s)}`, `${q}-${pad(e)}`, `${{ dau: 'Đầu', giua: 'Giữa', cuoi: 'Cuối' }[m[1]]} tháng ${k}${Y(y)} (${s}–${e}/${k})`);
    }
    for (const re = new RegExp(`\\b(${NW}) thang (dau|cuoi) nam(?: (nay|ngoai|truoc|roi|20\\d\\d))?\\b`, 'g'); m = re.exec(t);) {
      const n = toN(m[1]), y = m[3] ? yr(m[3] === 'roi' ? 'ngoai' : m[3]) : y0; if (!(n >= 1 && n <= 12)) return null;
      const a = m[2] === 'dau' ? 1 : 13 - n, b = m[2] === 'dau' ? n : 12; H(m, `${y}-${pad(a)}-01`, endOf(`${y}-${pad(b)}`), `${n} tháng ${m[2] === 'dau' ? 'đầu' : 'cuối'} năm ${y} (tháng ${a}–${b})`);
    }
    for (const re = /\b(dau|cuoi) nam(?: (nay|ngoai|truoc|roi|20\d\d))?\b/g; m = re.exec(t);) {
      if (prevW(t, m.index) === 'tu' || out.some(o => m.index >= o.a && m.index < o.b)) continue;
      const k = m[1] === 'dau' ? 1 : 12, y = m[2] ? yr(m[2] === 'roi' ? 'ngoai' : m[2]) : k === 12 && k0 < 12 ? y0 - 1 : y0;
      H(m, `${y}-${pad(k)}-01`, endOf(`${y}-${pad(k)}`), `${m[1] === 'dau' ? 'Đầu' : 'Cuối'} năm ${y} (tháng ${k})`);
    }
    for (const re = new RegExp(`\\b(?:tu )?thang (${NW})${YS} (?:den|toi|cho den) (?:nay|bay gio|gio|hom nay)\\b`, 'g'); m = re.exec(t);) {
      if (out.some(o => m.index >= o.a && m.index < o.b)) continue; const k = toN(m[1]), y = yOf(k, m[2]); if (!(k >= 1 && k <= 12)) return null;
      H(m, `${y}-${pad(k)}-01`, today, `Từ tháng ${k}${Y(y)} đến nay`);
    }
    for (const re = /\bquy (nay|truoc|roi|vua roi|vua qua)\b/g; m = re.exec(t);) {
      let q = Math.ceil(k0 / 3), y = y0; if (m[1] !== 'nay') { q--; if (!q) { q = 4; y--; } }
      H(m, `${y}-${pad(q * 3 - 2)}-01`, endOf(`${y}-${pad(q * 3)}`), `Quý ${q}${Y(y)}`);
    }
    return out;
  }
  // Nhiều kỳ trong một câu: trả { R: [kỳ], t: câu đã che phần kỳ bằng '§' }
  function periods(t, today) {
    const X = spans(t, today); if (!X) return null; const R = [];
    const mask = (s, a, b) => s.slice(0, a) + '§'.repeat(b - a) + s.slice(b);
    for (const h of X.sort((a, b) => a.a - b.a)) if (!R.some(r => h.a < r.b && r.a < h.b)) { R.push(h); t = mask(t, h.a, h.b); }
    for (let i = 0, h; i < 4 && (h = when(t, today)); i++) { R.push(h); t = mask(t, h.a, h.b); }
    if (R.length > 1 && R.some(r => r.from === '0000-01-01')) return null;
    return { R: R.sort((a, b) => a.from.localeCompare(b.from)), t };
  }
  const CONJ = /\b(?:va|voi|cong|hoac)\b/;
  const prevW = (s, i) => (/(\S+) $/.exec(s.slice(Math.max(0, i - 14), i)) || [])[1] || '';
  const HAY = new WeakMap(); // chữ đã bỏ dấu của từng khoản, giữ giữa các lần hỏi (ô nhập hỏi lại mỗi lần gõ)
  // Trả null nếu không phải câu hỏi. Câu có số tiền luôn là câu ghi.
  function ask(text, all, sources, today, rules, th) {
    if (!th) { // "tháng này chi trên 1 triệu bao nhiêu khoản": đếm khoản theo ngưỡng, chỉ khi chắc là hỏi
      const u = ' ' + strip(text).replace(/[?!;:"“”]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() + ' ', m = /\b(tren|duoi|hon|lon hon|nho hon|it hon|vuot|vuot qua) (\d+(?:[.,]\d+)*) ?(k|nghin|ngan|ngin|tr|trieu|cu|chuc|tram)?(?: dong| d| vnd)?(?= )/.exec(u);
      if (m && /\b(bao nhieu|may) (khoan|giao dich|lan)\b/.test(u) && (u.match(/\d/g) || []).length === m[2].replace(/\D/g, '').length && !/\d/.test(u.slice(m.index + m[0].length).replace(/\b(bao nhieu|may) (khoan|giao dich|lan)\b.*/, ''))) {
        const n = /^\d{1,3}([.,]\d{3})+$/.test(m[2]) ? +m[2].replace(/[.,]/g, '') : +m[2].replace(',', '.'), v = n * ({ k: 1e3, nghin: 1e3, ngan: 1e3, ngin: 1e3, tr: 1e6, trieu: 1e6, cu: 1e6, chuc: 1e4, tram: 1e5 }[m[3]] || 1);
        if (!(v >= 1000) || !isFinite(v)) return null; const r = ask(u.slice(0, m.index) + ' ' + u.slice(m.index + m[0].length), all, sources, today, rules, { op: /duoi|nho|it/.test(m[1]) ? '<' : '>', v });
        return r && r.kind === 'lan' ? r : r ? { kind: 'chua' } : null;
      }
    }
    let t = ' ' + strip(text).replace(/[?!.,;:"“”]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() + ' '; const sure = SURE.test(t) || !!th; if (!sure && !SOFT.test(t) || CASH.test(t) || VN.amounts(String(text).replace(/\d+\s+(ngày|tuần|tháng|ngay|tuan|thang)(?=[\s?.,]|$)/gi, ' ').replace(/(^|\s)\d{1,2}\/\d{1,2}(\/(?:20)?\d\d)?(?=[\s?.,]|$)/g, ' ')).some(a => a.fx || (a.v || 0) >= 1e4)) return null;
    if (!sure && (VAGUE.test(t) || DOING.test(t) && !/\?\s*$/.test(String(text)) && !/\bthe nao\b/.test(t))) return null;
    if (/\b(khong nho|chang nho|quen mat|quen roi|khong biet)\s*$/.test(t) || /\b(khong nho|chang nho|quen mat)\b/.test(t) && !/\b(khong nho|chang nho|quen mat) (la )?(thang|tuan|nam|hom|ngay|quy)\b/.test(t)) return null;
    // Câu kể thiếu tiền: "thẻ nào quẹt cũng được", "ngày nào cũng uống", "mua bao nhiêu thứ", "khi nào rảnh mua vé"
    if (/\b(nao|gi) (?:\S+ ){0,3}?cung\b/.test(t) || /\bbao nhieu (thu|mon|cai|nguoi|chiec|qua|ly|to|goi|hop|cuon|ky|kg|lit|cay|trai|bo|dua|ban)\b/.test(t) || !sure && /\b(khi nao|bao gio|luc nao|hom nao|ngay nao) (ranh|co|can|xong|het|duoc|ve|nhan|toi|den|lanh|di|xin|nho)\b/.test(t)) return null;
    // Sổ không lưu giờ: "tối qua", "sáng nay" tính cả ngày
    let allDay = false; const nfc = String(text).normalize('NFC').toLowerCase(), BUOI = /\b(sang|trua|chieu|toi|dem|khuya)(?: hom)? (qua|nay)\b/g;
    if ((nfc === strip(nfc) ? BUOI.test(t) : /(sáng|trưa|chiều|tối|đêm|khuya)(\s+hôm)?\s+(qua|nay)(?=[\s?.,!]|$)/.test(nfc)) && (BUOI.lastIndex = 0, true)) { t = t.replace(BUOI, (s, b, w) => 'hom ' + w); allDay = true; }
    // Trung bình mỗi tháng, mỗi tuần
    const PER = /\b(?:trung binh |binh quan )?(?:moi|mot|hang|1) (thang|tuan)\b(?! (?:qua|gan day|gan nhat|vua qua|vua roi|tro lai day|truoc|nay|roi))|\b(?:trung binh|binh quan) (thang|tuan)\b/g, pm = (() => { for (let m; m = PER.exec(t);) if (!/^(ngay|mung|hom|thu|trong|lan)$/.test(prevW(t, m.index))) return m; return null; })(), per = pm ? pm[1] || pm[2] : ''; if (pm) t = t.slice(0, pm.index) + ' ' + t.slice(pm.index + pm[0].length);
    const PP = periods(t, today); if (!PP) return { kind: 'chua' };
    const R = PP.R, p0 = R[0] || null, one = R.length === 1 ? R[0] : null;
    const p = !R.length ? { ...month(today.slice(0, 7)), label: 'Tháng này', cmp: addM(today.slice(0, 7), -1) } : one || { from: R[0].from, to: R.reduce((m, r) => r.to > m ? r.to : m, ''), label: R.map((r, i) => i ? r.label[0].toLowerCase() + r.label.slice(1) : r.label).join(' và ') };
    if (allDay) { if (!R.length) return { kind: 'chua' }; p.label += ' (cả ngày)'; }
    const inR = R.length > 1 ? d => R.some(r => d >= r.from && d <= r.to) : d => d >= p.from && d <= p.to;
    let rest = PP.t.replace(/§+(?:\s+(?:va|voi|cung|cong|hoac|den|toi)\s+§+)+/g, '§').replace(/§+/g, ' ');
    if (VN.amounts(rest).some(a => (a.v || 0) >= 1000)) return null; if (th) rest = rest.replace(/\b(bao nhieu|may) (khoan|giao dich|lan)\b/g, ' bao nhieu ');
    const perDay = !per && (/\b(trung binh (?:moi |mot )?ngay|moi ngay|mot ngay)\b/.test(rest) || /\btrung binh\b/.test(rest) && !/\b(moi|mot|hang) (thang|tuan|lan)\b/.test(rest)); if (perDay) rest = rest.replace(/\btrung binh\b|\b(moi|mot) ngay\b/g, ' ');
    // Loại trừ: "trừ du lịch ra", "không tính vàng", "ngoài ăn uống", "không dùng thẻ"
    const exc = [];
    for (let g = 0, m; g < 3 && (m = (() => { const re = /\b(ngoai tru|tru ra|tru|khong tinh den|khong tinh|khong ke|khong (?:dung|quet|xai|tra bang)|ngoai)\b(?! ra\b)/g; for (let m; m = re.exec(rest);) if (!/^(bi|duoc|khau|da|an|o|di|ben|mua|choi|ra)$/.test(prevW(rest, m.index))) return m; return null; })()); g++) {
      const ws = rest.slice(m.index + m[0].length).trim().split(' '), tg = []; for (const w of ws) { if (!w || STOP.has(w) || tg.length >= 5) break; tg.push(w); }
      let end = m.index + m[0].length; const tail = rest.slice(end); const mm = new RegExp('^\\s*' + tg.join('\\s+') + '(\\s+ra\\b)?').exec(tail); end += mm ? mm[0].length : 0;
      if (!tg.length) return { kind: 'chua' };
      exc.push({ how: m[1], tg: tg.join(' ') }); rest = rest.slice(0, m.index) + ' ' + rest.slice(end);
    }
    // Còn chữ chỉ ngày hoặc phép tính chưa hiểu: nói thẳng, không trả một con số sai
    if (/\b(khong|quy (nay|truoc|roi)|dau (thang|nam|tuan)|cuoi (thang|nam)|giua thang)\b/.test(rest) && !/\btu dau (thang|nam|tuan)\b/.test(rest)) return { kind: 'chua' };
    if (/\b(trung binh|moi (thang|tuan|lan|ngay)|hang (thang|tuan)|tru|ngoai tru|khong tinh|so voi|hon|nua thang|dau thang|cuoi thang|dau nam|cuoi nam|thang (\d+|nay|truoc)|ngay \d+|nam \d+|nam (nay|ngoai)|quy \d+|tuan|mung \d+|hom (nay|qua)|chu nhat)\b/.test(rest.replace(/\b(quet|dung|xai|nen)\b.*\bhon\b/, ' '))) return { kind: 'chua' };
    if (/\bthe nao\b/.test(rest) && /\b(quet|dung|xai|nen|tra bang|loi|tot)\b/.test(rest)) return exc.length || per || R.length ? { kind: 'chua' } : { kind: 'the', kw: rest.replace(/\bthe nao\b/, ' ').replace(/\b(quet|dung|xai|nen|loi hon|loi nhat|loi|tot hon|tot nhat|tot|hon)\b/g, ' ').replace(FILL, ' ').replace(/\s+/g, ' ').trim() };
    if (/\bthe nao\b/.test(rest) && !/(nhieu|lon|phai tra|no)\b/.test(rest)) return null;
    // nguồn tiền, một hay nhiều
    let ids = null, named = ''; const said = /\b(the|tai khoan|vi|tien mat|tin dung|bang)\b/.test(rest) && !/\bthe nao\b/.test(rest), first = s => words(s.name).split(' ')[0], bank = sources.some(s => { const w = first(s); return w.length > 1 && s.kind !== 'mat' && (' ' + rest + ' ').includes(' ' + w + ' '); });
    const many = new Set(sources.filter(s => s.kind !== 'mat').map(first).filter(w => w.length > 1 && rest.includes(' ' + w + ' '))), cash = /\btien mat\b/.test(rest), td = /\b(the tin dung|cac the|moi the|tat ca the)\b/.test(rest) && !many.size;
    if (many.size > 1 || (many.size || td) && cash) {
      const S = sources.filter(s => s.kind !== 'mat' && many.has(first(s)) || cash && s.kind === 'mat' || td && s.kind === 'the'); if (!S.length) return { kind: 'chua' };
      ids = new Set(S.map(s => s.id)); named = td ? 'thẻ tín dụng' + (cash ? ' và tiền mặt' : '') : S.map(s => s.name).join(' và ');
      for (const w of [...S.map(s => words(s.name)), ...many, 'tien mat', 'the tin dung', 'tin dung'].sort((a, b) => b.length - a.length)) rest = rest.replace(new RegExp('\\b' + w + '\\b', 'g'), ' ');
    } else if (said || bank) { const s = VN.findSource(rest, sources), L = s.id ? [s.id] : s.cand || []; if (L.length) { ids = new Set(L); const S = sources.filter(x => ids.has(x.id)); named = S.length === 1 ? S[0].name : S.length === sources.filter(x => x.kind === 'the').length && S.every(x => x.kind === 'the') ? 'mọi thẻ tín dụng' : S.length + ' thẻ'; for (const x of S) for (const w of [...String(x.alias || '').split(','), x.name, ...words(x.name).split(' ')].map(words).filter(Boolean).sort((a, b) => b.length - a.length)) rest = rest.replace(new RegExp('\\b' + w + '\\b', 'g'), ' '); } }
    if (/\b(con no|no bao nhieu|phai tra|han tra|den han)\b/.test(rest)) return exc.length || per || R.length > 1 ? { kind: 'chua' } : { kind: 'no', ids: ids ? [...ids] : null, named };
    const P = { from: p.from, to: p.to, label: p.label }; if (R.length > 1) P.ranges = R.map(r => ({ from: r.from, to: r.to, label: r.label }));
    if (/\b(da )?tra (no )?(the|tin dung)\b|\btra no\b/.test(t)) { if (exc.length || per) return { kind: 'chua' }; const cards = new Set(sources.filter(s => s.kind === 'the' && (!ids || ids.has(s.id))).map(s => s.id)), L = all.filter(x => x.type === 'chuyen' && cards.has(x.to) && inR(x.date)).sort((a, b) => b.date.localeCompare(a.date)); return { p: P, named, kind: 'tong', type: 'tra', cat: '', kw: '', note: allDay ? 'Sổ không lưu giờ nên tính cả ngày.' : '', total: sum(L, amt), n: L.length, rows: L }; }
    const inP = x => inR(x.date) && (!ids || ids.has(x.src) || x.type === 'chuyen' && ids.has(x.to)), base = { p: P, named };
    if (/\b(con lai|du bao nhieu|con bao nhieu|con du)\b/.test(rest)) { if (exc.length || per) return { kind: 'chua' }; const L = all.filter(inP), thu = sum(L.filter(isThu), own), chi = sum(L, net), inv = invNet(L); return { ...base, kind: 'con', thu, chi, inv, total: thu - chi - inv, rows: [] }; }
    const top = /\b(nhieu nhat|lon nhat|dat nhat)\b/.test(rest), count = /\b(may lan|bao nhieu lan)\b/.test(rest), last = /\b(gan nhat|gan day nhat|khi nao|bao gio|hom nao|ngay nao)\b/.test(rest), back = /\b(hoan tien|duoc hoan|hoan lai|hoan)\b/.test(rest), thu = !back && /\b(thu nhap|thu|luong|thuong|nhan duoc|kiem duoc|cho thue)\b/.test(rest.replace(/thu (cung|hai|ba|tu|nam|sau|bay|duc)\b/g, ' '));
    if (per && (top || count || last)) return { kind: 'chua' };
    if (th && (per || perDay || top || last)) return { kind: 'chua' };
    const type = back ? 'hoan' : thu ? 'thu' : 'chi'; let kw = rest.replace(/\b(hoan tien|duoc hoan|hoan lai|hoan)\b/g, back || thu ? ' ' : '$&').replace(/\b(thu nhap|nhan duoc|kiem duoc)\b/g, thu ? ' ' : '$&'), cat = '', note = allDay ? 'Sổ không lưu giờ nên tính cả ngày.' : '';
    const cats = new Set(); if (type === 'chi') {
      for (let c; c = PARTS.find(c => new RegExp('\\b' + c[0] + '\\b').test(kw));) { cats.add(c[1]); for (const q of [c[0], ...c[1].split(', ').map(strip)]) kw = kw.replace(new RegExp('\\b' + q + '\\b', 'g'), ' '); }
      for (const [re, c] of CATW) if (c === PET && re.test(kw) && /\b(nuoi|thu cung|thu y|pet)\b/.test(kw)) { cats.add(c); kw = kw.replace(new RegExp(re.source, 'g'), ' '); note = (note + ` Tính cả mục ${c}.`).trim(); }
    }
    cat = [...cats].join(', ');
    const onlQ = type === 'chi' && /\b(online|onl|truc tuyen|tren mang)\b/.test(kw); if (onlQ) kw = kw.replace(/\b(mua sam |mua hang |mua )?(online|onl|truc tuyen|tren mang)\b/g, ' ');
    if (thu) kw = kw.replace(/\bthu\b/g, ' '); kw = kw.replace(FILL, ' ').replace(/\s+/g, ' ').trim();
    const conj = CONJ.test(kw); kw = kw.replace(/^(?:(?:va|voi|cong|hoac|cung) )+|(?: (?:va|voi|cong|hoac|cung))+$|^(?:va|voi|cong|hoac|cung)$/g, '').trim();
    const inPool = x => type === 'hoan' ? isBack(x) : type === 'thu' ? isThu(x) : x.type === 'chi' || isBack(x), pool = all.filter(inPool), hay = x => { const k = x.desc + ' ' + (x.said || ''), o = HAY.get(x); if (o && o.k === k) return o.h; const h = ' ' + words(k) + ' '; HAY.set(x, { k, h }); return h; };
    const mk = k => { const ws = k.split(' '), core = ws.filter((w, i) => !(i === 0 && ws.length > 1 && /^(do|an|uong|nap|xem)$/.test(w))), ck = core.join(' '), all1 = L => x => L.every(w => hay(x).includes(' ' + w + ' ')), long = core.filter(w => w.length > 3);
      const tries = [x => hay(x).includes(' ' + ck + ' ') || ck.length > 4 && hay(x).replace(/ /g, '').includes(ck.replace(/ /g, '')), all1(core), ...(long.length ? [all1(long)] : [])]; // "đổ xăng" gồm cả khoản chỉ ghi "Xăng"
      return tries.find(f => pool.some(x => inP(x) && f(x))) || tries.find(f => pool.some(f)) || null; };
    const unsure = k => k.includes(' ') || k.length < 3 || GEN.has(k); // không chắc là tên riêng: đừng nói "Không có"
    let pick = null, or = false, kwShow = '';
    if (kw && type === 'chi' && conj && (CONJ.test(kw) || cats.size)) { // "tiki với shopee", "ăn uống với grab": cộng các phần
      const L = kw.split(CONJ).map(s => s.trim()).filter(Boolean), F = [], KW = [];
      for (const k of L) { const f = mk(k); if (f) { F.push(f); KW.push(k); continue; } const c = catOf(k) || (k => { const z = VN.classify(k, 'chi', rules || []); return z.sure && z.cat !== VN.OTHER.chi ? z.cat : ''; })(k); if (!c) return { kind: 'chua' }; cats.add(c); }
      pick = F.length ? x => F.some(f => f(x)) : null; or = true; kwShow = [...cats, ...KW].join(', '); cat = [...cats].join(', ');
    } else if (kw) {
      pick = mk(kw);
      let guess = false; if (!pick && type === 'chi' && !cat) { const k = VN.classify(kw, 'chi', rules || []), c = catOf(kw) || (k.sure && k.cat !== VN.OTHER.chi ? k.cat : ''); if (c) { cat = c; cats.add(cat); guess = true; note = (note + ` Sổ không có khoản nào ghi đúng chữ này, nên tính cả mục ${cat}.`).trim(); } }
      if (!pick && !guess) return unsure(kw) || exc.length || per || R.length > 1 ? { kind: 'chua' } : { ...base, kind: 'khong', kw };
    }
    const inCat = x => x.type === 'chi' && cats.has(x.cat), cat0 = cat, M0 = or ? x => pick && pick(x) || inCat(x) : x => (!pick || pick(x)) && (!cat0 || inCat(x)), isOnl = x => !!(root.THE && root.THE.online(isBack(x) ? { ...x, onl: '' } : x)), M = onlQ ? x => M0(x) && isOnl(x) : M0;
    if (onlQ) { cat = cat ? cat + ', online' : 'Online'; }
    // loại trừ: nguồn, mục, chữ trong khoản
    const ex = [], exName = [];
    for (const { how, tg } of exc) {
      const srcW = /\b(the|tai khoan|vi|tien mat|tin dung)\b/.test(tg) || sources.some(s => s.kind !== 'mat' && first(s).length > 1 && (' ' + tg + ' ').includes(' ' + first(s) + ' '));
      if (/^(?:cac |moi )?the(?: tin dung)?$/.test(tg)) { const C = new Set(sources.filter(s => s.kind === 'the').map(s => s.id)); if (!C.size) return { kind: 'chua' }; ex.push(x => C.has(x.src)); exName.push('thẻ tín dụng'); continue; }
      if (srcW) { const s = VN.findSource(tg, sources), L = s.id ? [s.id] : s.cand || []; if (!L.length) return { kind: 'chua' }; const C = new Set(L); ex.push(x => C.has(x.src)); exName.push(sources.filter(z => C.has(z.id)).map(z => z.name).join(', ')); continue; }
      if (/^khong (dung|quet|xai|tra bang)$/.test(how)) return { kind: 'chua' };
      const parts = tg.split(CONJ).map(s => s.trim()).filter(Boolean);
      for (const k of parts) {
        const c = catOf(k), f = !c && mk(k.replace(FILL, ' ').replace(/\s+/g, ' ').trim() || k), z = !c && !f && VN.classify(k, 'chi', rules || []), c2 = c || (z && z.sure && z.cat !== VN.OTHER.chi ? z.cat : '');
        if (c2) { ex.push(x => x.type === 'chi' && x.cat === c2); exName.push(c2); } else if (f) { const z = pool.find(x => inP(x) && f(x)) || pool.find(f); ex.push(f); exName.push('“' + (z ? z.desc : k) + '”'); } else return { kind: 'chua' };
      }
    }
    if (exName.some(n => cats.has(n))) return { kind: 'chua' };
    const keep = ex.length ? x => !ex.some(f => f(x)) : () => true; if (ex.length) P.label += ', trừ ' + exName.join(', ');
    if (th) P.label += `, khoản ${th.op === '>' ? 'trên' : 'dưới'} ${String(th.v).replace(/\B(?=(\d{3})+$)/g, '.')}đ`;
    const rows = pool.filter(x => inP(x) && M(x) && keep(x) && (type !== 'chi' || cat || pick || !isInv(x)) && (!th || !isBack(x) && (th.op === '>' ? own(x) > th.v : own(x) < th.v))), val = x => type === 'chi' ? isBack(x) ? -own(x) : own(x) : own(x);
    if (perDay) { if (R.length > 1) return { kind: 'chua' }; const a = p.from < '0001' ? rows.reduce((m, x) => x.date < m ? x.date : m, today) : p.from, e = p.to > today ? today : p.to, days = Math.max(1, num(e) - num(a) + 1), T = sum(rows, val); return { ...base, kind: 'ngay', type, cat, kw: or ? kwShow : pick ? kw : '', note, days, sum: T, total: Math.round(T / days), n: rows.length, rows: [] }; }
    if (per) { // chia cho mọi tháng (tuần) đã trọn trong kỳ, tính từ khoản đầu tiên của sổ; tháng trống là 0
      const firstD = all.reduce((m, x) => x.date < m ? x.date : m, '9999-12-31'); if (firstD > today) return { kind: 'chua' };
      const WK = new Map(), kOf = d => { if (per === 'thang') return d.slice(0, 7); let w = WK.get(d); if (!w) { const n = num(d); WK.set(d, w = iso(n - (n + 3) % 7)); } return w; }, U = [];
      const lim = R.length ? R : [{ from: '0000-01-01', to: '9999-12-31' }], inLim = (a, b) => lim.some(r => a >= r.from && b <= r.to);
      if (per === 'thang') for (let m = firstD.slice(0, 7); m < today.slice(0, 7); m = addM(m, 1)) { const a = m + '-01', b = endOf(m); if (inLim(a, b) && !(a < firstD && firstD.slice(8) > '03')) U.push({ k: m, a, b }); }
      else for (let s = num(firstD) + (7 - (num(firstD) + 3) % 7) % 7; s + 6 < num(today); s += 7) { const a = iso(s), b = iso(s + 6); if (inLim(a, b)) U.push({ k: a, a, b }); }
      if (!U.length) return { kind: 'chua' }; const part = per === 'thang' && firstD.slice(8) > '03' && U[0].k === addM(firstD.slice(0, 7), 1) ? ` Tháng ${+firstD.slice(5, 7)}/${firstD.slice(0, 4)} sổ mới ghi từ ngày ${+firstD.slice(8)} nên không tính.` : '';
      const UK = new Set(U.map(u => u.k)), lo = U[0].a, hi = U[U.length - 1].b, inU = x => x.date >= lo && x.date <= hi && UK.has(kOf(x.date)), L = all.filter(x => inU(x) && (!ids || ids.has(x.src))), rs = L.filter(x => inPool(x) && M(x) && keep(x) && (type !== 'chi' || cat || pick || !isInv(x))), T = sum(rs, val);
      const unit = per === 'thang' ? 'tháng' : 'tuần', show = u => per === 'thang' ? `${+u.k.slice(5)}/${u.k.slice(0, 4)}` : `${+u.a.slice(8)}/${+u.a.slice(5, 7)}/${u.a.slice(0, 4)}`, empty = U.filter(u => !L.some(x => kOf(x.date) === u.k)).length;
      const cs = per === 'thang' ? today.slice(0, 7) + '-01' : kOf(today), cur = !R.length || R.some(r => r.from <= today && r.to >= cs);
      const msg = `Chia cho ${U.length} ${unit}${U.length > 1 ? `, từ ${unit} ${show(U[0])} đến ${unit} ${show(U[U.length - 1])}` : ` (${unit} ${show(U[0])})`}${empty ? `, có ${empty} ${unit} không ghi khoản nào tính là 0` : ''}.${cur ? ` ${unit[0].toUpperCase() + unit.slice(1)} này chưa hết nên chưa tính.` : ''}${part}`;
      return { ...base, p: { ...P, label: `Trung bình mỗi ${unit}${R.length ? ', ' + P.label : ex.length ? P.label.slice(P.label.indexOf(', trừ')) : ''}` }, kind: 'tb', per, parts: U.length, units: U.map(u => u.k), sum: T, type, cat, kw: or ? kwShow : pick ? kw : '', note: (note + ' ' + msg).trim(), total: Math.round(T / U.length), n: rs.filter(x => !isBack(x) || type === 'hoan').length, rows: [] };
    }
    const inv0 = type === 'chi' && !cat && !pick && !exc.some(e => catOf(e.tg) === INV) ? invNet(all.filter(inP)) : 0;
    const r = { ...base, inv: inv0, kind: top ? 'top' : count || th ? 'lan' : last ? 'cuoi' : 'tong', type, cat, kw: or ? kwShow : pick ? kw : '', note, total: sum(rows, val), n: rows.filter(x => !isBack(x) || type === 'hoan').length, ...(th ? { nguong: th } : {}) };
    if (last) { const L = pool.filter(x => M(x) && keep(x) && (type === 'hoan' || !isBack(x)) && (!ids || ids.has(x.src)) && x.date <= today && (!p0 || inP(x))).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)); return { ...r, rows: L.slice(0, 5), one: L[0] || null }; }
    r.rows = top ? rows.filter(x => type !== 'chi' || !isBack(x)).sort((a, b) => own(b) - own(a)).slice(0, 5) : rows.sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
    if (top && type === 'chi' && !cat && !pick) { const g = {}; rows.forEach(x => { if (!isBack(x)) g[x.cat] = (g[x.cat] || 0) + own(x); }); r.cats = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 3); }
    if (one && p.cmp && !top && type === 'chi' && !allDay) { const d = today.slice(8), e = `${p.cmp}-${d}`, to = e > endOf(p.cmp) ? endOf(p.cmp) : e, old = pool.filter(x => x.date >= p.cmp + '-01' && x.date <= to && (!ids || ids.has(x.src)) && M(x) && keep(x) && (cat || pick || !isInv(x))); if (old.length) r.was = sum(old, val); }
    return r;
  }


  // ----- báo cáo: 6 tháng, và vì sao khác tháng trước -----
  function report(all, ym, today) {
    const cur = ym === today.slice(0, 7), day = cur ? today.slice(8) : '31', pm = addM(ym, -1), first = all.reduce((m, x) => x.date < m ? x.date : m, '9999-12-31');
    const months = []; for (let i = 5; i >= 0; i--) { const m = addM(ym, -i), L = all.filter(x => x.date.slice(0, 7) === m); months.push({ ym: m, net: sum(L, net), inv: invNet(L), thu: sum(L.filter(isThu), own), has: L.length > 0, part: first.slice(0, 7) === m && first.slice(8) > '03' }); }
    const A = all.filter(x => x.date.slice(0, 7) === ym && x.date.slice(8) <= day && net(x)), B = all.filter(x => x.date.slice(0, 7) === pm && x.date.slice(8) <= day && net(x));
    const group = L => { const g = new Map(); for (const x of L) { const c = isBack(x) ? BACK : x.cat; g.set(c, (g.get(c) || 0) + net(x)); } return g; }, ga = group(A), gb = group(B), cats = [...new Set([...ga.keys(), ...gb.keys()])].map(c => ({ cat: c, now: ga.get(c) || 0, was: gb.get(c) || 0, d: (ga.get(c) || 0) - (gb.get(c) || 0) }));
    const why = c => { const g = new Map(), add = (L, s) => L.filter(x => (isBack(x) ? BACK : x.cat) === c).forEach(x => { const k = key(x) || strip(x.desc), o = g.get(k) || { name: x.desc, d: 0, n: 0, m: 0 }; o.d += s * net(x); s > 0 ? (o.n++, o.name = x.desc) : o.m++; g.set(k, o); }); add(A, 1); add(B, -1); return [...g.values()]; };
    const up = cats.filter(c => c.d > 0).sort((a, b) => b.d - a.d).slice(0, 3).map(c => ({ ...c, why: why(c.cat).filter(o => o.d > 0).sort((a, b) => b.d - a.d).slice(0, 2) })), down = cats.filter(c => c.d < 0).sort((a, b) => a.d - b.d).slice(0, 2);
    const full = months.slice(0, -1).filter(m => m.has && !m.part), now = sum(A, net), was = sum(B, net);
    return { ym, pm, cur, months, now, was, d: now - was, up, down, avg: full.length >= 2 ? Math.round(sum(full, m => m.net) / full.length) : null, avgN: full.length, comparable: B.length > 0, part: months[4].part ? first : '' };
  }

  // ----- khoản lặp: cùng nơi bán, số tiền gần như nhau, mỗi tháng một lần -----
  const SUBS = /netflix|spotify|youtube|icloud|apple|google|chatgpt|openai|claude|canva|adobe|microsoft|github|internet|fpt|viettel|vnpt|mobifone|vinaphone|dien luc|tien dien|tien nuoc|cap nuoc|truyen hinh|tien nha|thue nha|bao hiem|hoc phi|phi quan ly|phi sms/;
  const clamp = (m, d) => { const e = endOf(m); return d > +e.slice(8) ? e : `${m}-${pad(d)}`; };
  function repeats(all, today, skip) {
    const g = new Map(), off = new Set(skip || []); for (const x of all) if (x.type === 'chi' && !x.gop && x.date <= today) { const k = key(x); if (!k) continue; const id = k + '|' + (x.src || ''); g.has(id) ? g.get(id).push(x) : g.set(id, [x]); }
    const out = [];
    for (const [id, L] of g) {
      if (L.length < 2 || off.has(id)) continue; L.sort((a, b) => a.date.localeCompare(b.date));
      const months = new Map(); L.forEach(x => months.set(x.date.slice(0, 7), (months.get(x.date.slice(0, 7)) || 0) + 1)); if ([...months.values()].some(n => n > 3)) continue; // mua lặt vặt nhiều lần một tháng
      const used = new Set(), runs = []; // mỗi gói là một chuỗi: đi ngược từ lần mới nhất, cách 26 đến 35 ngày, số tiền gần nhất với lần sau
      for (let i = L.length - 1; i >= 0; i--) {
        if (used.has(i)) continue; const run = [L[i]], idx = [i];
        for (;;) { let b = -1; for (let j = 0; j < idx[0]; j++) { const gap = num(run[0].date) - num(L[j].date), d = Math.abs(L[j].amount - run[0].amount); if (!used.has(j) && gap >= 26 && gap <= 35 && d <= run[0].amount * .2 && (b < 0 || d < Math.abs(L[b].amount - run[0].amount) || d === Math.abs(L[b].amount - run[0].amount) && Math.abs(gap - 30) < Math.abs(num(run[0].date) - num(L[b].date) - 30))) b = j; } if (b < 0) break; run.unshift(L[b]); idx.unshift(b); }
        if (run.length > 1) { idx.forEach(k => used.add(k)); runs.push(run); }
      }
      if (runs.some((a, i) => runs.some((b, j) => j !== i && b[b.length - 1].amount === a[a.length - 1].amount))) continue; // mua lặt vặt nhiều lần một tháng
      const loose = L.filter((x, i) => !used.has(i)).length; if (loose > L.length / 3) continue;
      for (const run of runs) {
        const z = run[run.length - 1], rid = runs.length > 1 ? id + '|' + z.amount : id; if (off.has(rid)) continue;
        const same = run.every(x => x.amount === z.amount), sub = SUBS.test(strip(z.desc)); if (!(run.length >= 3 || run.length === 2 && same && sub)) continue;
        const days = run.map(x => +x.date.slice(8)), d = days.slice().sort((a, b) => a - b)[days.length >> 1], next = clamp(addM(z.date.slice(0, 7), 1), Math.max(...days) >= 29 ? Math.max(...days) : d), left = num(next) - num(today);
        if (left >= -20) out.push({ id: rid, x: z, n: run.length, same, next, days: left });
      }
    }
    return out.sort((a, b) => a.next.localeCompare(b.next));
  }
  // Phí thường niên: người dùng khai trên thẻ, hoặc suy từ lần thu trước
  function yearly(cards, all, today) {
    const out = [];
    for (const c of cards) {
      let m = c.pnT, n = c.pnN || 0, seen = false; const L = all.filter(x => x.src === c.id && x.type === 'chi' && /thuong nien|annual fee/.test(strip(x.desc + ' ' + (x.said || '')))).sort((a, b) => b.date.localeCompare(a.date)); if (!m && L[0]) { m = +L[0].date.slice(5, 7); n = n || L[0].amount; seen = true; } if (!m) continue;
      let y = +today.slice(0, 4), q = `${y}-${pad(m)}`; if (q < today.slice(0, 7)) q = `${++y}-${pad(m)}`; const z = L[0] && num(q + '-28') - num(L[0].date); if (L[0] && (L[0].date.slice(0, 7) === q || z >= 0 && z < 120)) q = `${y + 1}-${pad(m)}`; // vừa thu rồi
      out.push({ card: c, ym: q, n, seen, days: Math.max(0, num(q + '-01') - num(today)) });
    }
    return out.sort((a, b) => a.ym.localeCompare(b.ym));
  }
  // h: các hàm cộng dùng chung cho các tab báo cáo (bc-*.js), để mọi tab cộng giống tab Tháng và Tổng quan
  root.BAO = { ask, when, report, repeats, yearly, addM, h: { net, own, isThu, isInv, isBack, isSell, invNet, sum, amt, addM, endOf, month, key, words, strip, num, iso, INV, BACK, SELL } };
})(typeof window === 'undefined' ? globalThis : window);
