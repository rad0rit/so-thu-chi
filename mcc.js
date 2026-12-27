// Mã MCC (mã ngành của nơi bán, 4 chữ số): đoán danh mục cho tên nơi bán quen, và để ưu đãi thẻ xét theo MCC.
// MCC do nơi bán đăng ký với ngân hàng: cùng một nơi có thể có MCC khác nhau (Shopee, Lazada đổi theo món hàng).
// Bảng nơi bán dưới đây là MCC THƯỜNG GẶP, chỉ để đoán khi khoản chưa ghi MCC. Khoản có MCC thật (sao kê, app ngân hàng) thì dùng MCC thật.
// Nguồn tham khảo danh mục MCC: VIB Max Card (vib.com.vn, 27/11/2026), VIB Super Card (16/10/2023), Techcombank, Sacombank. Kiểm 27/12/2026.
(function (root) {
  const VN = root.VN, strip = s => (VN ? VN.strip(String(s || '')) : String(s || '').toLowerCase()).replace(/[^a-z0-9]+/g, ' ').trim();
  // MCC → danh mục của sổ. [từ, đến, danh mục]
  const RANGES = [
    [3000, 3999, 'Du lịch'], [4411, 4411, 'Du lịch'], [4511, 4511, 'Du lịch'], [4582, 4582, 'Du lịch'], [4722, 4723, 'Du lịch'], [7011, 7012, 'Du lịch'], [7032, 7033, 'Du lịch'], [7512, 7519, 'Du lịch'], [10, 10, 'Du lịch'], [70, 70, 'Du lịch'],
    [4111, 4131, 'Đi lại'], [4784, 4789, 'Đi lại'], [5511, 5599, 'Đi lại'], [5983, 5983, 'Đi lại'], [7523, 7523, 'Đi lại'], [7531, 7549, 'Đi lại'],
    [5811, 5814, 'Ăn uống'], [5462, 5462, 'Ăn uống'],
    [5411, 5412, 'Siêu thị, đi chợ'], [5422, 5422, 'Siêu thị, đi chợ'], [5441, 5451, 'Siêu thị, đi chợ'], [5499, 5499, 'Siêu thị, đi chợ'],
    [5815, 5818, 'Giải trí'], [7829, 7829, 'Giải trí'], [7832, 7841, 'Giải trí'], [7911, 7999, 'Giải trí'], [5733, 5735, 'Giải trí'],
    [4812, 4812, 'Điện tử, công nghệ'], [5045, 5045, 'Điện tử, công nghệ'], [5065, 5065, 'Điện tử, công nghệ'], [5722, 5722, 'Điện tử, công nghệ'], [5732, 5732, 'Điện tử, công nghệ'], [5734, 5734, 'Điện tử, công nghệ'], [5946, 5946, 'Điện tử, công nghệ'], [7372, 7379, 'Điện tử, công nghệ'],
    [5137, 5139, 'Quần áo, làm đẹp'], [5611, 5699, 'Quần áo, làm đẹp'], [5977, 5977, 'Quần áo, làm đẹp'], [7230, 7230, 'Quần áo, làm đẹp'], [7296, 7298, 'Quần áo, làm đẹp'], [5948, 5948, 'Quần áo, làm đẹp'],
    [4814, 4816, 'Nhà cửa, hóa đơn'], [4899, 4900, 'Nhà cửa, hóa đơn'], [5200, 5261, 'Nhà cửa, hóa đơn'], [5712, 5719, 'Nhà cửa, hóa đơn'], [6513, 6513, 'Nhà cửa, hóa đơn'], [7349, 7349, 'Nhà cửa, hóa đơn'],
    [5047, 5047, 'Sức khỏe'], [5122, 5122, 'Sức khỏe'], [5912, 5912, 'Sức khỏe'], [5975, 5976, 'Sức khỏe'], [8011, 8099, 'Sức khỏe'],
    [5111, 5111, 'Học tập, công việc'], [5192, 5192, 'Học tập, công việc'], [5942, 5943, 'Học tập, công việc'], [8211, 8299, 'Học tập, công việc'],
    [742, 742, 'Thú cưng'], [5995, 5995, 'Thú cưng'],
    [5945, 5945, 'Gia đình, quà tặng'], [5947, 5947, 'Gia đình, quà tặng'], [5992, 5992, 'Gia đình, quà tặng'], [8398, 8398, 'Gia đình, quà tặng'],
    [7311, 7311, 'Kinh doanh'], [7333, 7333, 'Kinh doanh'], [7399, 7399, 'Kinh doanh'],
    [5960, 5960, 'Phí, thuế, bảo hiểm'], [6300, 6399, 'Phí, thuế, bảo hiểm'], [9211, 9399, 'Phí, thuế, bảo hiểm'],
    [5094, 5094, 'Tích sản, đầu tư'], [5944, 5944, 'Tích sản, đầu tư'], [6211, 6211, 'Tích sản, đầu tư'],
    [780, 780, 'Nhà cửa, hóa đơn'], [1520, 1799, 'Nhà cửa, hóa đơn'], [5039, 5039, 'Nhà cửa, hóa đơn'], [5072, 5074, 'Nhà cửa, hóa đơn'], [5198, 5198, 'Nhà cửa, hóa đơn'], [7210, 7217, 'Nhà cửa, hóa đơn'], [7342, 7342, 'Nhà cửa, hóa đơn'], [7622, 7629, 'Nhà cửa, hóa đơn'], [7641, 7699, 'Nhà cửa, hóa đơn'],
    [5298, 5298, 'Siêu thị, đi chợ'], [5921, 5921, 'Siêu thị, đi chợ'],
    [5021, 5021, 'Kinh doanh'], [5044, 5046, 'Kinh doanh'], [5085, 5085, 'Kinh doanh'], [5169, 5169, 'Kinh doanh'], [2741, 2791, 'Kinh doanh'], [7332, 7339, 'Kinh doanh'], [7361, 7361, 'Kinh doanh'], [7389, 7394, 'Kinh doanh'], [8734, 8743, 'Kinh doanh'], [8911, 8999, 'Kinh doanh'],
    [7251, 7251, 'Quần áo, làm đẹp'], [7295, 7295, 'Gia đình, quà tặng'], [8351, 8351, 'Gia đình, quà tặng'], [7261, 7261, 'Gia đình, quà tặng'], [8641, 8699, 'Gia đình, quà tặng'],
    [7276, 7276, 'Phí, thuế, bảo hiểm'], [7321, 7322, 'Phí, thuế, bảo hiểm'], [8110, 8111, 'Phí, thuế, bảo hiểm'], [9402, 9411, 'Phí, thuế, bảo hiểm'],
    [7221, 7221, 'Giải trí'], [7273, 7273, 'Giải trí'], [7395, 7395, 'Giải trí'], [7800, 7802, 'Giải trí'], [9754, 9754, 'Giải trí'],
    [4729, 4729, 'Đi lại'], [5013, 5013, 'Đi lại'], [7511, 7511, 'Đi lại'], [7524, 7524, 'Đi lại'], [8675, 8675, 'Đi lại'],
    [5099, 5099, 'Mua sắm khác'], [5131, 5131, 'Mua sắm khác'], [5199, 5199, 'Mua sắm khác'], [5297, 5297, 'Mua sắm khác'], [5832, 5832, 'Mua sắm khác'], [5961, 5963, 'Mua sắm khác'], [7278, 7278, 'Mua sắm khác'], [7631, 7631, 'Mua sắm khác'],
    [5262, 5262, 'Mua sắm khác'], [5300, 5399, 'Mua sắm khác'], [5931, 5941, 'Mua sắm khác'], [5949, 5950, 'Mua sắm khác'], [5964, 5969, 'Mua sắm khác'], [5970, 5974, 'Mua sắm khác'], [5978, 5999, 'Mua sắm khác'],
  ];
  const NAMES = { 5811: 'Dịch vụ ăn uống', 5812: 'Nhà hàng', 5813: 'Quán bar', 5814: 'Đồ ăn nhanh, cà phê', 5411: 'Siêu thị', 5499: 'Cửa hàng tiện lợi', 5451: 'Cửa hàng sữa', 4121: 'Taxi, xe công nghệ', 4131: 'Xe khách', 4111: 'Vận tải hành khách', 4784: 'Phí cầu đường', 5541: 'Cây xăng', 5542: 'Cây xăng tự động', 4511: 'Hãng bay', 4722: 'Đại lý du lịch, đặt vé', 7011: 'Khách sạn', 7832: 'Rạp chiếu phim', 5815: 'Nội dung số', 5816: 'Trò chơi số', 5817: 'Ứng dụng số', 5818: 'Dịch vụ số', 4899: 'Truyền hình, dịch vụ mạng', 4814: 'Viễn thông', 4900: 'Điện, nước', 5262: 'Sàn thương mại điện tử', 5311: 'Cửa hàng bách hóa', 5331: 'Cửa hàng tạp hóa', 5399: 'Bán lẻ tổng hợp', 5999: 'Bán lẻ khác', 5651: 'Quần áo', 5941: 'Đồ thể thao', 5732: 'Điện máy, điện thoại', 5912: 'Nhà thuốc', 6300: 'Bảo hiểm', 7399: 'Dịch vụ doanh nghiệp', 5734: 'Phần mềm' };
  // Nơi bán quen → MCC thường gặp. Khóa viết thường, không dấu
  const SHOPS = [
    [5814, 'highlands, starbucks, phuc long, the coffee house, trung nguyen, katinat, cong caphe, kfc, lotteria, mcdonald, jollibee, texas chicken, popeyes, burger king, gongcha, gong cha, koi the, phe la, grabfood, grab food, shopeefood, shopee food, baemin'],
    [5812, 'pizza hut, domino, pizza 4p, golden gate, gogi, kichi kichi, manwah, haidilao, sushi, nha hang, restaurant'],
    [4121, 'grab, be group, xanh sm, green sm, gsm, mai linh, vinasun, gojek'],
    [4131, 'futa, phuong trang, thanh buoi'],
    [4784, 'vetc, epass, vdtc'],
    [5541, 'petrolimex, pvoil, xang dau, cay xang'],
    [5411, 'winmart, vinmart, co op, coopmart, coop food, bach hoa xanh, lotte mart, go mall, big c, mega market, mm mega, emart, kingfoodmart, tops market'],
    [5311, 'aeon, takashimaya, parkson, vincom'],
    [5499, 'circle k, gs25, 7 eleven, familymart, family mart, ministop, mini stop, winmart plus'],
    [5451, 'vinamilk, th true milk'],
    [5262, 'shopee, lazada, tiki, tiktok, sendo, 9pay'],
    [5999, 'amazon, aliexpress, temu, shein, taobao'],
    [5651, 'uniqlo, zara, h m, routine, ivy moda, canifa, owen'],
    [5941, 'decathlon, supersports'],
    [5732, 'the gioi di dong, thegioididong, dien may xanh, fpt shop, cellphones, nguyen kim, hoang ha mobile, di dong viet'],
    [5912, 'pharmacity, long chau, an khang, guardian, watsons, nha thuoc'],
    [7832, 'cgv, lotte cinema, galaxy cinema, bhd, beta cinema, cinestar'],
    [4899, 'netflix, fpt play, vieon, galaxy play, k plus, fpt telecom'],
    [5815, 'spotify, apple music, youtube premium'],
    [5818, 'google, apple com, itunes, app store, microsoft, openai, chatgpt, anthropic, claude, canva, adobe'],
    [5816, 'steam, playstation, nintendo, garena'],
    [4722, 'agoda, booking com, traveloka, trip com, klook, expedia, vexere, ivivu, mytour'],
    [7011, 'khach san, hotel, resort, airbnb'],
    [4511, 'vietjet, vietnam airlines, bamboo airways, vietravel airlines'],
    [4900, 'evn, dien luc, cap nuoc, sawaco'],
    [4814, 'viettel, vnpt, mobifone, vinaphone'],
    [6300, 'prudential, manulife, aia, bao viet, dai ichi, fwd'],
  ].flatMap(([m, s]) => s.split(',').map(k => [strip(k), m])).sort((a, b) => b[0].length - a[0].length);
  // Nơi bán đứng trước trong tên thắng ("CGV Vincom" là rạp phim, không phải trung tâm thương mại); cùng chỗ thì khóa dài hơn thắng
  const at = (t, k) => { const i = (' ' + t + ' ').indexOf(' ' + k + ' '); return i >= 0 ? i : k.length > 5 ? t.replace(/ /g, '').indexOf(k.replace(/ /g, '')) : -1; };
  // prefix: đang gõ dở ("highland", "bach hoa"): từ 4 chữ trở lên thì nhận nơi bán có tên bắt đầu bằng chữ đã gõ
  const guess = (desc, prefix) => { const t = strip(desc); if (!t) return null; let best = null; for (const [k, m] of SHOPS) { const i = at(t, k); if (i >= 0 && (!best || i < best.i || i === best.i && k.length > best.k.length)) best = { i, k, m }; } if (!best && prefix && t.length >= 4) { const h = SHOPS.find(([k]) => k.startsWith(t) || k.replace(/ /g, '').startsWith(t.replace(/ /g, ''))); if (h) return h[1]; } return best ? best.m : null; };
  const ok = n => Number.isInteger(n) && n >= 0 && n <= 9999;
  // MCC của một khoản: MCC đã ghi, không có thì đoán theo tên nơi bán
  const of = x => ok(x && x.mcc) ? x.mcc : guess(((x && x.desc) || '') + ' ' + ((x && x.said) || ''));
  const catOf = m => { if (!ok(m)) return ''; const r = RANGES.find(([a, b]) => m >= a && m <= b); return r ? r[2] : ''; };
  // "5811-5814, 5411" → [[5811, 5814], [5411, 5411]]
  const parse = s => String(s || '').split(/[,;\s]+/).map(p => p.trim()).filter(Boolean).map(p => { const [a, b] = p.split('-').map(Number); return [a, Number.isFinite(b) ? b : a]; }).filter(([a, b]) => ok(a) && ok(b) && a <= b);
  const LISTS = new Map(), inList = (m, s) => { if (!ok(m) || !s) return false; let L = LISTS.get(s); if (!L) LISTS.set(s, L = parse(s)); return L.some(([a, b]) => m >= a && m <= b); };
  const clean = s => parse(s).map(([a, b]) => a === b ? String(a).padStart(4, '0') : String(a).padStart(4, '0') + '-' + String(b).padStart(4, '0')).join(', ').slice(0, 400);
  const say = m => ok(m) ? String(m).padStart(4, '0') + (NAMES[m] ? ' · ' + NAMES[m] : catOf(m) ? ' · ' + catOf(m) : '') : '';
  // Tra cứu: theo mã ("5814"), theo chữ ("cà phê", "hotel") hoặc theo tên nơi bán quen ("highlands"). Cần mcc-data.js
  const find = (q, max = 30) => { const D = root.MCC_DATA; if (!D) return []; const s = strip(q); if (!s) return [];
    const row = r => ({ mcc: r[0], vi: r[1], en: r[2], nhom: D.nhom[r[3]] || '', cat: catOf(r[0]), the: D.the.filter(b => Object.values(b.dm).some(L => inList(r[0], L))).map(b => b.the + ': ' + Object.keys(b.dm).filter(k => inList(r[0], b.dm[k])).join(', ')), tru: D.the.filter(b => b.tru && inList(r[0], b.tru)).map(b => b.the) });
    if (/^\d{1,4}$/.test(s)) { const n = +s; return D.ma.filter(r => String(r[0]).padStart(4, '0').startsWith(s.padStart(Math.min(4, s.length), '0')) || r[0] === n).slice(0, max).map(row); }
    const g = guess(q), hit = r => strip(r[1] + ' ' + r[2]).includes(s);
    return [...(g ? D.ma.filter(r => r[0] === g) : []), ...D.ma.filter(r => r[0] !== g && hit(r))].slice(0, max).map(row); };
  root.MCC = { of, guess, catOf, parse, inList, clean, say, ok, find };
  // Tên nơi bán quen mà từ khóa của sổ chưa chắc: lấy danh mục theo MCC thường gặp
  if (VN && VN.classify && !VN.classify.mcc) {
    const base = VN.classify, findCat0 = VN.findCat;
    const classify = (text, type, rules) => { const r = base(text, type, rules); if (r.sure || type !== 'chi') return r; const c = catOf(guess(text)); return c && VN.catNames('chi').includes(c) ? { cat: c, sure: true, mcc: true } : r; };
    classify.mcc = true; VN.classify = classify; VN.findCat = (text, type, rules) => classify(text, type, rules).cat || findCat0(text, type, rules);
  }
})(typeof window === 'undefined' ? globalThis : window);
