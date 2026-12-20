// Hỏi sổ, báo cáo theo tháng, khoản lặp. Chỉ là hàm tính trên máy, không đụng màn hình hay kho lưu.
(function (root) {
  const VN = root.VN, DAY = 864e5, pad = n => String(n).padStart(2, '0'), strip = s => VN.strip(String(s || ''));
  const num = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY, iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const INV = 'Tích sản, đầu tư', BACK = 'Hoàn tiền', isBack = x => x.type === 'thu' && x.cat === BACK, isInv = x => x.type === 'chi' && x.cat === INV;
  const net = x => isBack(x) ? -x.amount : x.type === 'chi' && !isInv(x) ? x.amount : 0, sum = (a, f) => a.reduce((n, x) => n + f(x), 0), amt = x => x.amount;
  const addM = (m, n) => { const k = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(k / 12)}-${pad(k % 12 + 1)}`; }, endOf = m => iso(num(addM(m, 1) + '-01') - 1), month = m => ({ from: m + '-01', to: endOf(m) });
  const words = s => strip(s).replace(/[^a-z0-9]+/g, ' ').trim(), key = x => words(x.desc).split(' ').filter(w => !/\d/.test(w)).slice(0, 4).join(' ');

  // ----- hỏi sổ -----
  const SURE = /\b(bao nhieu|may tien|het may|may lan|(?:het|xai|tieu|chi|mat|ton) nhieu(?= tien| *$| trong| thang| tuan| hom| cho))\b/, SOFT = /\b(nhieu nhat|lon nhat|dat nhat|gan nhat|gan day nhat|khi nao|bao gio|hom nao|ngay nao|the nao)\b/;
  const DOING = /^ ?(?:\S+ ){0,2}?(mua|an|uong|cho|di|do|nap|gui|dong|sua|dat|sam|tang|bieu|phai tra|tra tien|grab|taxi)\b/, VAGUE = /\b(hom|ngay|khi|luc|bao) (nao|gio) (do|cung|thi|tra|bay|di)\b/;
  // Tiền nằm ở đâu trong câu cũng là câu ghi: "1.5 triệu", "5 chục", "10 đô", "35k"
  const CASH = /\d[\d.,]*\s*(?:k|nghin|ngan|ngin|tr|trieu|cu|chuc|tram|ty|ti|dong|vnd|do|do la|usd|euro|yen|te|xu|lit|chai)\b|\d(?:d|k|tr)\b|[$€]\s*\d|\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|may|nua|vai)\s+(?:chuc|tram|trieu|nghin|cu|ty|do)\b/;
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
  // Trả null nếu không phải câu hỏi. Câu có số tiền luôn là câu ghi.
  function ask(text, all, sources, today, rules) {
    let t = ' ' + strip(text).replace(/[?!.,;:"“”]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() + ' '; const sure = SURE.test(t); if (!sure && !SOFT.test(t) || CASH.test(t) || VN.amounts(String(text).replace(/\d+\s+(ngày|tuần|tháng|ngay|tuan|thang)(?=[\s?.,]|$)/gi, ' ')).some(a => a.fx || (a.v || 0) >= 1e4)) return null;
    if (!sure && (VAGUE.test(t) || DOING.test(t) && !/\?\s*$/.test(String(text)) && !/\bthe nao\b/.test(t))) return null;
    if (/(sáng|trưa|chiều|tối|đêm|khuya)\s+(qua|nay|hôm)(?=[\s?.,]|$)/i.test(String(text).normalize('NFC')) || /\b(sang|trua|chieu|toi|dem|khuya) (qua|nay)\b/.test(t) || /\b(khong|quy (nay|truoc|roi)|dau (thang|nam|tuan)|cuoi (thang|nam)|giua thang)\b/.test(t) && !/\btu dau (thang|nam|tuan)\b/.test(t)) return { kind: 'chua' }; // chưa chia theo buổi, theo nửa tháng
    const p0 = when(t, today), p = p0 || { ...month(today.slice(0, 7)), label: 'Tháng này', cmp: addM(today.slice(0, 7), -1) }; let rest = p0 ? t.slice(0, p0.a) + ' ' + t.slice(p0.b) : t;
    if (VN.amounts(rest).some(a => (a.v || 0) >= 1000)) return null;
    const perDay = /\b(trung binh (?:moi |mot )?ngay|moi ngay|mot ngay)\b/.test(rest) || /\btrung binh\b/.test(rest) && !/\b(moi|mot|hang) (thang|tuan|lan)\b/.test(rest); if (perDay) rest = rest.replace(/\btrung binh\b|\b(moi|mot) ngay\b/g, ' ');
    // Còn chữ chỉ ngày hoặc phép tính chưa hiểu: nói thẳng, không trả một con số sai
    if (/\b(trung binh|moi (thang|tuan|lan|ngay)|hang (thang|tuan)|tru|ngoai tru|khong tinh|so voi|hon|nua thang|dau thang|cuoi thang|dau nam|cuoi nam|thang (\d+|nay|truoc)|ngay \d+|nam \d+|nam (nay|ngoai)|quy \d+|tuan|mung \d+|hom (nay|qua)|chu nhat)\b/.test(rest.replace(/\b(quet|dung|xai|nen)\b.*\bhon\b/, ' '))) return { kind: 'chua' };
    if (/\bthe nao\b/.test(rest) && /\b(quet|dung|xai|nen|tra bang|loi|tot)\b/.test(rest)) return { kind: 'the', kw: rest.replace(/\bthe nao\b/, ' ').replace(/\b(quet|dung|xai|nen|loi hon|loi nhat|loi|tot hon|tot nhat|tot|hon)\b/g, ' ').replace(FILL, ' ').replace(/\s+/g, ' ').trim() };
    if (/\bthe nao\b/.test(rest) && !/(nhieu|lon|phai tra|no)\b/.test(rest)) return null;
    // nguồn tiền
    let ids = null, named = ''; const said = /\b(the|tai khoan|vi|tien mat|tin dung|bang)\b/.test(rest) && !/\bthe nao\b/.test(rest), bank = sources.some(s => { const w = words(s.name).split(' ')[0]; return w.length > 1 && s.kind !== 'mat' && (' ' + rest + ' ').includes(' ' + w + ' '); });
    const many = new Set(sources.filter(s => s.kind !== 'mat').map(s => words(s.name).split(' ')[0]).filter(w => w.length > 1 && rest.includes(' ' + w + ' '))); if (many.size > 1 || many.size && /\btien mat\b/.test(rest) || /\btin dung (va|voi|cong) /.test(rest)) return { kind: 'chua' };
    if (said || bank) { const s = VN.findSource(rest, sources), L = s.id ? [s.id] : s.cand || []; if (L.length) { ids = new Set(L); const S = sources.filter(x => ids.has(x.id)); named = S.length === 1 ? S[0].name : S.length === sources.filter(x => x.kind === 'the').length && S.every(x => x.kind === 'the') ? 'mọi thẻ tín dụng' : S.length + ' thẻ'; for (const x of S) for (const w of [...String(x.alias || '').split(','), x.name, ...words(x.name).split(' ')].map(words).filter(Boolean).sort((a, b) => b.length - a.length)) rest = rest.replace(new RegExp('\\b' + w + '\\b', 'g'), ' '); } }
    if (/\b(con no|no bao nhieu|phai tra|han tra|den han)\b/.test(rest)) return { kind: 'no', ids: ids ? [...ids] : null, named };
    if (/\b(da )?tra (no )?(the|tin dung)\b|\btra no\b/.test(t)) { const cards = new Set(sources.filter(s => s.kind === 'the' && (!ids || ids.has(s.id))).map(s => s.id)), L = all.filter(x => x.type === 'chuyen' && cards.has(x.to) && x.date >= p.from && x.date <= p.to).sort((a, b) => b.date.localeCompare(a.date)); return { p: { from: p.from, to: p.to, label: p.label }, named, kind: 'tong', type: 'tra', cat: '', kw: '', note: '', total: sum(L, amt), n: L.length, rows: L }; }
    const inP = x => x.date >= p.from && x.date <= p.to && (!ids || ids.has(x.src) || x.type === 'chuyen' && ids.has(x.to)), P = { from: p.from, to: p.to, label: p.label }, base = { p: P, named };
    if (/\b(con lai|du bao nhieu|con bao nhieu|con du)\b/.test(rest)) { const L = all.filter(inP), thu = sum(L.filter(x => x.type === 'thu' && !isBack(x)), amt), chi = sum(L, net), inv = sum(L.filter(isInv), amt); return { ...base, kind: 'con', thu, chi, inv, total: thu - chi - inv, rows: [] }; }
    const top = /\b(nhieu nhat|lon nhat|dat nhat)\b/.test(rest), count = /\b(may lan|bao nhieu lan)\b/.test(rest), last = /\b(gan nhat|gan day nhat|khi nao|bao gio|hom nao|ngay nao)\b/.test(rest), back = /\b(hoan tien|duoc hoan|hoan lai|hoan)\b/.test(rest), thu = !back && /\b(thu nhap|thu|luong|thuong|nhan duoc|kiem duoc|cho thue)\b/.test(rest.replace(/thu (cung|hai|ba|tu|nam|sau|bay|duc)\b/g, ' '));
    const type = back ? 'hoan' : thu ? 'thu' : 'chi'; let kw = rest.replace(/\b(hoan tien|duoc hoan|hoan lai|hoan|thu nhap|nhan duoc|kiem duoc)\b/g, back || thu ? ' ' : '$&'), cat = '';
    const cats = new Set(); if (type === 'chi') for (let c; c = PARTS.find(c => new RegExp('\\b' + c[0] + '\\b').test(kw));) { cats.add(c[1]); for (const q of [c[0], ...c[1].split(', ').map(strip)]) kw = kw.replace(new RegExp('\\b' + q + '\\b', 'g'), ' '); }
    cat = [...cats].join(', '); if (cats.size > 1) kw = kw.replace(/\b(va|voi|cong|cung)\b/g, ' ');
    if (thu) kw = kw.replace(/\bthu\b/g, ' '); kw = kw.replace(FILL, ' ').replace(/\s+/g, ' ').trim();
    const pool = all.filter(x => type === 'hoan' ? isBack(x) : type === 'thu' ? x.type === 'thu' && !isBack(x) : x.type === 'chi' || isBack(x)), hay = x => ' ' + words(x.desc + ' ' + (x.said || '')) + ' ';
    let pick = null, note = '';
    if (kw) {
      const ws = kw.split(' '), core = ws.filter((w, i) => !(i === 0 && ws.length > 1 && /^(do|an|uong|nap|xem)$/.test(w))), ck = core.join(' '), all1 = L => x => L.every(w => hay(x).includes(' ' + w + ' ')), long = core.filter(w => w.length > 3);
      const tries = [x => hay(x).includes(' ' + ck + ' ') || ck.length > 4 && hay(x).replace(/ /g, '').includes(ck.replace(/ /g, '')), all1(core), ...(long.length ? [all1(long)] : [])]; // "đổ xăng" gồm cả khoản chỉ ghi "Xăng"
      pick = tries.find(f => pool.some(x => inP(x) && f(x))) || tries.find(f => pool.some(f)) || null;
      if (!pick && type === 'chi' && !cat) { const k = VN.classify(kw, 'chi', rules || []); if (k.sure && k.cat !== VN.OTHER.chi) { cat = k.cat; cats.add(cat); note = `Sổ không có khoản nào ghi đúng chữ này, nên tính cả mục ${cat}.`; } } if (!pick && !note) return { ...base, kind: 'khong', kw }; }
    const rows = pool.filter(x => inP(x) && (!pick || pick(x)) && (!cat || x.type === 'chi' && cats.has(x.cat)) && (type !== 'chi' || cat || pick || !isInv(x))), val = x => type === 'chi' ? isBack(x) ? -x.amount : x.amount : x.amount;
    if (perDay) { const a = p.from < '0001' ? rows.reduce((m, x) => x.date < m ? x.date : m, today) : p.from, e = p.to > today ? today : p.to, days = Math.max(1, num(e) - num(a) + 1), T = sum(rows, val); return { ...base, kind: 'ngay', type, cat, kw: pick ? kw : '', note, days, sum: T, total: Math.round(T / days), n: rows.length, rows: [] }; }
    const inv0 = type === 'chi' && !cat && !pick ? sum(all.filter(x => inP(x) && isInv(x)), amt) : 0;
    const r = { ...base, inv: inv0, kind: top ? 'top' : count ? 'lan' : last ? 'cuoi' : 'tong', type, cat, kw: pick ? kw : '', note, total: sum(rows, val), n: rows.filter(x => !isBack(x) || type === 'hoan').length };
    if (last) { const L = pool.filter(x => (!pick || pick(x)) && (!cat || x.type === 'chi' && cats.has(x.cat)) && (type === 'hoan' || !isBack(x)) && (!ids || ids.has(x.src)) && x.date <= today && (!p0 || inP(x))).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)); return { ...r, rows: L.slice(0, 5), one: L[0] || null }; }
    r.rows = top ? rows.filter(x => type !== 'chi' || !isBack(x)).sort((a, b) => b.amount - a.amount).slice(0, 5) : rows.sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
    if (top && type === 'chi' && !cat && !pick) { const g = {}; rows.forEach(x => { if (!isBack(x)) g[x.cat] = (g[x.cat] || 0) + x.amount; }); r.cats = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 3); }
    if (p.cmp && !top && type === 'chi') { const d = today.slice(8), e = `${p.cmp}-${d}`, to = e > endOf(p.cmp) ? endOf(p.cmp) : e, old = pool.filter(x => x.date >= p.cmp + '-01' && x.date <= to && (!ids || ids.has(x.src)) && (!pick || pick(x)) && (!cat || x.type === 'chi' && cats.has(x.cat)) && (cat || pick || !isInv(x))); if (old.length) r.was = sum(old, val); }
    return r;
  }

  // ----- báo cáo: 6 tháng, và vì sao khác tháng trước -----
  function report(all, ym, today) {
    const cur = ym === today.slice(0, 7), day = cur ? today.slice(8) : '31', pm = addM(ym, -1), first = all.reduce((m, x) => x.date < m ? x.date : m, '9999-12-31');
    const months = []; for (let i = 5; i >= 0; i--) { const m = addM(ym, -i), L = all.filter(x => x.date.slice(0, 7) === m); months.push({ ym: m, net: sum(L, net), inv: sum(L.filter(isInv), amt), thu: sum(L.filter(x => x.type === 'thu' && !isBack(x)), amt), has: L.length > 0, part: first.slice(0, 7) === m && first.slice(8) > '03' }); }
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
  root.BAO = { ask, when, report, repeats, yearly, addM };
})(typeof window === 'undefined' ? globalThis : window);
