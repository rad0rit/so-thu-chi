// Tách một câu nói tiếng Việt thành các giao dịch thu / chi / chuyển.
// Chạy ngay trong trình duyệt, không cần mạng. Dùng: VN.parse(text, sources, today)
(function (root) {
  const strip = s => [...s.normalize('NFC').toLowerCase()].map(c =>
    c === 'đ' ? 'd' : (c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')[0] || c)).join('');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // So khớp cả cụm từ; nếu câu có dấu thì so đúng dấu ("phở" khác "phố")
  const has = (text, kw, max = 2) => {
    const t = text.normalize('NFC').toLowerCase(), plain = strip(t);
    const hit = (hay, k) => new RegExp('(^|[^\\p{L}\\p{N}])(' + k.split('|').map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'u').test(hay);
    const marks = [...t].filter((c, i) => c !== plain[i]).length;
    return hit(t, kw) || marks < max && hit(plain, strip(kw));
  };

  // [tên, từ khóa, từ yếu (chỉ dùng khi không có gì rõ hơn), mô tả cho Claude]
  const CATS = {
    chi: [
      ['Ăn uống', 'ăn sáng|ăn trưa|ăn xế|bữa sáng|bữa trưa|bữa tối|bắp rang|bắp nước|nước ngọt|pepsi|coca|combo gà|ăn tối|ăn vặt|ăn khuya|ăn nhà hàng|đi ăn|nhà hàng|quán ăn|buffet|cà phê|cafe|cà phê sữa|coffee|cơm tấm|cơm trưa|cơm|phở|bún|bánh mì|bánh tráng|bánh bao|bánh kem|bánh cuốn|bánh xèo|trà sữa|trà đá|trà đào|trà chanh|lẩu|nướng|nhậu|bia|rượu|sinh tố|nước mía|nước ép|shopeefood|grabfood|befood|highlands|starbucks|phúc long|the coffee house|katinat|kfc|lotteria|jollibee|mcdonald|pizza|gà rán|hủ tiếu|mì quảng|mì cay|xôi|chè|kem que|ăn kem|sushi|bít tết|cháo|gỏi cuốn|ốc|hải sản', 'ăn|uống|trà|nước|bánh|kem|bữa|gà|mì', 'ăn uống bên ngoài, quán, cà phê, đặt đồ ăn'],
      ['Siêu thị, đi chợ', 'đi chợ|chợ|siêu thị|bách hóa xanh|bách hoá xanh|winmart|vinmart|coopmart|co.opmart|co.op|lotte mart|aeon|emart|mega market|big c|go!|tops market|circle k|familymart|7 eleven|ministop|gs25|cửa hàng tiện lợi|rau củ|rau|thịt heo|thịt bò|thịt|cá|trứng|trái cây|gạo|nước mắm|dầu ăn|gia vị|mì gói|mì tôm|sữa tươi|sữa chua|sữa|tạp hóa|tạp hoá|nước rửa chén|nước giặt|bột giặt|nước xả|nước lau sàn|giấy vệ sinh|khăn giấy|kem đánh răng|dầu gội|sữa tắm|xà phòng|nước suối|thùng bia|đồ ăn vặt', '', 'thực phẩm và đồ dùng hằng ngày mua ở chợ, siêu thị, tạp hóa'],
      ['Đi lại', 'đổ xăng|xăng|grab|grabbike|grabcar|taxi|be bike|xanh sm|xe ôm|gửi xe|giữ xe|đỗ xe|vé xe buýt|xe buýt|vé xe|vé tàu|metro|rửa xe|sửa xe|thay nhớt|thay lốp|vá xe|bảo dưỡng xe|đăng kiểm|phí cầu đường|vetc|epass|sạc xe|phạt nguội', '', 'đi lại hằng ngày, xăng, gửi xe, sửa xe'],
      ['Du lịch', 'du lịch|vé máy bay|đặt phòng|khách sạn|homestay|resort|airbnb|agoda|booking|traveloka|klook|tour|visa|hộ chiếu|hành lý|vé tham quan|vietjet|vietnam airlines|bamboo airways|thuê xe máy|chuyến đi|esim|đà lạt|nha trang|phú quốc|đà nẵng|hội an|vũng tàu|phan thiết|mũi né|quy nhơn|sa pa|sapa|hạ long|hàn quốc|nhật bản|thái lan|singapore|seoul|tokyo|bangkok', '', 'vé máy bay, khách sạn, tour, visa, chi phí cho chuyến đi xa'],
      ['Giải trí', 'xem phim|vé phim|rạp phim|cgv|galaxy cinema|netflix|spotify|youtube premium|youtube|game|nạp game|steam|playstation|nintendo|karaoke|concert|vé concert|bida|bowling|công viên|vé số|xổ số|câu cá|đá banh|sân bóng|sân cầu lông|cầu lông|pickleball|bể bơi|đi bơi', '', 'phim, nhạc, game, vé sự kiện, thể thao vui chơi'],
      ['Điện tử, công nghệ', 'điện thoại|iphone|ipad|macbook|laptop|máy tính|màn hình|bàn phím|chuột|tai nghe|airpods|đồng hồ thông minh|apple watch|sạc dự phòng|cáp sạc|củ sạc|ốp lưng|loa|tivi|máy ảnh|ổ cứng|thẻ nhớ|usb|router|thế giới di động|cellphones|fpt shop|phong vũ', '', 'thiết bị điện tử và phụ kiện'],
      ['Quần áo, làm đẹp', 'quần áo|quần|áo|giày|dép|túi xách|balo|ba lô|thắt lưng|nón|mũ bảo hiểm|nón bảo hiểm|kính mắt|mắt kính|vớ|đồng hồ|nước hoa|mỹ phẩm|son|kem chống nắng|kem dưỡng|sữa rửa mặt|cắt tóc|hớt tóc|làm tóc|gội đầu|nhuộm tóc|nail|spa|massage|uniqlo|zara|coolmate|hasaki|guardian', '', 'quần áo, giày dép, mỹ phẩm, cắt tóc, spa'],
      ['Nhà cửa, hóa đơn', 'tiền điện|hóa đơn điện|tiền nước|tiền nhà|thuê nhà|tiền internet|internet|wifi|tiền mạng|tiền điện thoại|thẻ điện thoại|thẻ cào|nạp điện thoại|cước điện thoại|cước|4g|5g|phí chung cư|phí quản lý|tiền rác|sửa nhà|sơn nhà|xây nhà|sửa điện|sửa ống nước|hóa đơn|hoá đơn|bình gas|đổi gas|gas|giúp việc|dọn nhà|nội thất|bàn ghế|tủ lạnh|máy giặt|máy lạnh|vệ sinh máy lạnh|quạt|nồi|chảo|chăn|nệm|gối|đèn|bóng đèn|ikea|điện máy xanh', '', 'điện, nước, mạng, điện thoại, sửa chữa, đồ gia dụng'],
      ['Sức khỏe', 'mua thuốc|thuốc|vitamin|thực phẩm chức năng|khám bệnh|khám|bệnh viện|phòng khám|nha khoa|nhổ răng|trám răng|cạo vôi|bác sĩ|nhà thuốc|long châu|pharmacity|an khang|xét nghiệm|tiêm ngừa|vắc xin|vaccine|tập gym|phòng gym|gym|yoga|whey|bảo hiểm y tế|bảo hiểm sức khỏe|khẩu trang', '', 'thuốc, khám chữa bệnh, tập luyện'],
      ['Gia đình, quà tặng', ['gửi','tặng','đưa','biếu'].flatMap(v=>['mẹ','má','ba','bố','ông','bà'].map(k=>v+' '+k)).join('|')+'|cho mẹ|cho ba|cho bố|cho ông|cho bà|cho em|cho cháu|cho con|biếu|quà|quà sinh nhật|sinh nhật|mừng cưới|đám cưới|đám giỗ|đám tang|phúng điếu|phúng|lì xì|từ thiện|ủng hộ|quyên góp|công đức|bỉm|tã|đồ chơi', '', 'cho người thân, quà, hiếu hỉ, từ thiện'],
      ['Học tập, công việc', 'học phí|khóa học|khoá học|udemy|coursera|sách|lệ phí thi|phí thi|thi chứng chỉ|chứng chỉ|chatgpt|claude|copilot|github|domain|tên miền|hosting|azure|microsoft 365|văn phòng phẩm|bút|vở|in ấn|photocopy', '', 'học, sách, thi chứng chỉ, phần mềm và dịch vụ phục vụ công việc'],
      ['Thú cưng', 'thú cưng|cho mèo|cho chó|thức ăn mèo|thức ăn chó|hạt mèo|hạt cho mèo|cát mèo|cát vệ sinh|pate mèo|pate|thú y|triệt sản|tắm chó|tắm mèo|royal canin|whiskas', '', 'đồ ăn, thuốc, dịch vụ cho chó mèo nuôi trong nhà'],
      ['Kinh doanh', 'nhập hàng|nhập pate|nhập pate mèo|lấy hàng|lấy sỉ|tiền hàng|trả tiền hàng|chạy quảng cáo|quảng cáo facebook|quảng cáo|phí sàn|ship hàng cho khách|đóng gói|thùng carton|vốn', '', 'chi để bán hàng hoặc làm thêm: nhập hàng, quảng cáo, đóng gói'],
      ['Tích sản, đầu tư', 'mua vàng|chỉ vàng|phân vàng|lượng vàng|cây vàng|vàng sjc|vàng nhẫn|nhẫn trơn|etf|chứng chỉ quỹ|cổ phiếu|chứng khoán|trái phiếu|gửi tiết kiệm|tiết kiệm|e1vfvn30|fmarket|mua đất|tiền đất', 'vàng', 'vàng, quỹ, cổ phiếu, tiết kiệm, đất'],
      ['Phí, thuế, bảo hiểm', 'phí thường niên|phí chuyển đổi|phí ngân hàng|phí rút tiền|phí sms|phí trả góp|lãi vay|lãi thẻ|lãi trả góp|phí phạt|nộp phạt|thuế|bảo hiểm nhân thọ|bảo hiểm xe|bảo hiểm|công chứng|lệ phí', '', 'phí ngân hàng, lãi phải trả, thuế, bảo hiểm, tiền phạt'],
      ['Mua sắm khác', 'shopee|lazada|tiki|tiktok shop|amazon|taobao|đồ gia dụng', 'mua|đặt|sắm', 'mua đồ không thuộc mục nào ở trên'],
    ],
    thu: [
      ['Lương, thưởng', 'lương|nhận lương|thưởng|phụ cấp|lương tháng 13', '', 'từ công việc chính'],
      ['Hoàn tiền', 'hoàn tiền|cashback|hoàn lại|được hoàn|refund', '', 'hoàn tiền thẻ, trả hàng'],
      ['Cho thuê', 'cho thuê|người thuê|tiền thuê|tiền cọc', '', 'cho thuê nhà, đất'],
      ['Lãi, đầu tư', 'lãi|tiền lãi|lãi tiết kiệm|cổ tức|lợi nhuận|bán vàng|chỉ vàng|phân vàng|cây vàng|bán etf|bán cổ phiếu', '', 'lãi, cổ tức, bán tài sản'],
      ['Kinh doanh', 'bán|bán pate|bán hàng|khách trả|khách chuyển|doanh thu|hoa hồng|affiliate|facebook trả|youtube trả|tiền hàng|khách mua|khách cọc|khách đặt', '', 'bán hàng, hoa hồng, nội dung'],
      ['Quà, được cho', 'được cho|được tặng|được biếu|'+['mẹ','má','ba','bố','ông','bà','cô','chú','bác','dì','cậu','ông nội','bà nội','ông ngoại','bà ngoại','anh trai','chị gái'].map(k=>['cho','chuyển','gửi','tặng','biếu'].map(v=>k+' '+v).join('|')).join('|')+'|lì xì|mừng tuổi', '', 'được cho, tặng'],
    ],
  };
  const OTHER = { chi: 'Khác', thu: 'Thu khác', chuyen: 'Chuyển tiền' };
  const catNames = t => t === 'chuyen' ? [OTHER.chuyen] : [...CATS[t].map(c => c[0]), OTHER[t]];
  const catGuide = t => CATS[t].map(c => c[0] + ': ' + c[3]).join('\n');

  // Chấm điểm: cụm càng dài càng rõ nghĩa ("nước rửa chén" thắng "nước"),
  // cụm mở đầu câu được cộng điểm ("ăn trưa ở siêu thị" là ăn uống).
  const IDX = {};
  for (const t of ['chi', 'thu']) IDX[t] = CATS[t].flatMap(c => [1, 2].flatMap(i => c[i] ? c[i].split('|').map(k =>
    ({ c: c[0], k, p: strip(k), weak: i === 2 })) : []));
  const at = (hay, k) => { // vị trí cụm từ đứng riêng, -1 nếu không có
    for (let i = hay.indexOf(k); i >= 0; i = hay.indexOf(k, i + 1))
      if (!/[\p{L}\p{N}]/u.test(hay[i - 1] || ' ') && !/[\p{L}\p{N}]/u.test(hay[i + k.length] || ' ')) return i;
    return -1;
  };
  // Câu không có dấu nào (gõ nhanh) thì mới được so theo chữ đã bỏ dấu
  const noMarks = s => { const t = s.normalize('NFC').toLowerCase(); return strip(t) === t; };
  const L = '[^\\p{L}\\p{N}]', RC = {};
  // Biểu thức viết bằng tiếng Việt có dấu, khớp trọn từ. Nhóm đầu là ký tự đứng trước.
  const bare = (s, un) => un ? strip(s).replace(/p\{l\}/g, 'p{L}') : s;
  const rx = (s, un) => RC[s + '|' + !!un] = RC[s + '|' + !!un] || new RegExp('(^|' + L + ')(?:' + bare(s, un) + ')(?![\\p{L}\\p{N}])', 'u');
  const find = (s, t, un, re) => { const m = (re || rx(s, un)).exec(un ? strip(t) : t.toLowerCase()); if (m) { m.a = m.index + m[1].length; m.b = m.index + m[0].length; } return m; };
  const lead = (s, t, un) => find(s, t, un, new RegExp('(^|' + L + ')(?:' + bare(s, un) + ')', 'u')); // không đòi hết từ ở cuối
  const test = (s, t, un) => !!find(s, t, un);
  const starts = (s, t, un) => { const m = find(s, t, un); return m && !t.slice(0, m.a).trim() ? m : null; };
  const ends = (s, t, un) => new RegExp('(^|' + L + ')(?:' + bare(s, un) + ')\\s*$', 'u').test(un ? strip(t) : t.toLowerCase());

  // ---------- quy tắc học từ người dùng ----------
  // Khóa giữ nguyên dấu ("bàn" khác "bạn"). Quy tắc lưu từ bản trước có khóa không dấu, vẫn chạy.
  const oldKey = s => strip(s).replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:mua|tra|dat|dong|di|tien|nhan)\s+)+(?=\S)/, '');
  const words = s => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const ruleKey = s => noMarks(s) ? oldKey(s) : words(s).replace(/^(?:(?:mua|trả|đặt|đóng|đi|tiền|nhận)\s+)+(?=\S)/, '');
  const GENERIC = /^(an|uong|tra|nuoc|banh|kem|bua|ga|mi|mua|dat|sam|tien|di|cho|dong|nhan|gui|chi|thu|ban|do|hang|phi|le|ve|nha|xe|khac|hoa don|chuyen khoan|thu khac|giao dich)$/;
  function ruleHit(r, text, flat, flatPlain, un) {
    const key = words(r.key), plain = strip(key), accented = key !== plain, single = !key.includes(' ');
    if (!key) return false;
    if (ruleKey(text) === key || oldKey(text) === key || un && oldKey(text) === oldKey(key)) return true; // đúng y nội dung đã dạy
    if (GENERIC.test(plain) && !accented || GENERIC.test(key) || single && !accented && plain.length < 4) return false;
    return accented && !un ? flat.includes(' ' + key + ' ') : !(un && single && plain.length < 4) && flatPlain.includes(' ' + plain + ' ');
  }
  // → { cat, sure }: sure = false khi chỉ đoán theo từ chung chung
  function classify(text, type, rules) {
    if (type === 'chuyen') return { cat: OTHER.chuyen, sure: true };
    const t = text.normalize('NFC').toLowerCase(), plain = strip(t), flat = ' ' + words(t) + ' ', flatPlain = strip(flat), un = t === plain;
    const marks = [...t].filter((c, i) => c !== plain[i]).length;
    const pick = loose => {
      const hits = IDX[type].filter(x => !loose || loose === 2 && !/^(ban|cho|tra)$/.test(x.p) || x.p.length > 3).map(x => ({ ...x, i: at(loose ? plain : t, loose ? x.p : x.k) })).filter(x => x.i >= 0);
      const strong = hits.filter(x => !x.weak), pool = strong.length ? strong : hits;
      if (!pool.length) return null;
      const first = Math.min(...pool.map(x => x.i));
      pool.forEach(x => x.s = /^(mua|đặt|sắm)$/.test(x.k) ? 0 : x.k.length + (x.i === first ? 4 : 0));
      pool.sort((a, b) => b.s - a.s || a.i - b.i);
      return { cat: pool[0].c, sure: loose !== 2 && strong.length > 0, k: pool[0].k };
    };
    const a = pick(false), b = a && a.sure || marks >= 2 ? null : pick(true);
    const base = a && a.sure ? a : b && b.sure ? b : un && (!a || /^(mua|đặt|sắm)$/.test(a.k)) && !b && pick(2) || a || b || { cat: OTHER[type], sure: false };
    const r = (rules || []).filter(r => r.type === type && r.key && ruleHit(r, text, flat, flatPlain, un)).sort((x, y) => y.key.length - x.key.length)[0];
    if (r) { // khóa một từ ("bàn") nhường cho cụm rõ hơn có chứa nó ("bàn phím"), trừ khi đúng y nội dung đã dạy
      const key = strip(words(r.key)), exact = oldKey(text) === oldKey(key), k = strip(base.k || '');
      if (exact || key.includes(' ') || !base.sure || k === key || !(' ' + k + ' ').includes(' ' + key + ' ')) return { cat: r.cat, sure: true, learned: true };
    }
    return { cat: base.cat, sure: base.sure };
  }
  const findCat = (text, type, rules) => classify(text, type, rules).cat;
  // từ khóa rõ nghĩa bắt đầu đúng tại vị trí i
  const kwAt = (t, i, un) => IDX.chi.some(x => !x.weak && (un ? x.p : x.k) && t.startsWith(un ? x.p : x.k, i) && !/[\p{L}\p{N}]/u.test(t[i + x.k.length] || ' '));

  // ---------- số tiền ----------
  const W = { 'không': 0, 'một': 1, 'mốt': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'tư': 4, 'năm': 5, 'lăm': 5, 'nhăm': 5, 'sáu': 6, 'bảy': 7, 'bẩy': 7, 'tám': 8, 'chín': 9 };
  const PLAIN = { khong: 'không', mot: 'một', hai: 'hai', ba: 'ba', bon: 'bốn', tu: 'tư', nam: 'năm', lam: 'lăm', nham: 'nhăm', sau: 'sáu', bay: 'bảy', tam: 'tám', chin: 'chín', tram: 'trăm', chuc: 'chục', linh: 'linh', le: 'lẻ', ruoi: 'rưỡi', nua: 'nửa', vai: 'vài', may: 'mấy' };
  const U = { ty: 1e9, ti: 1e9, trieu: 1e6, tr: 1e6, cu: 1e6, nghin: 1e3, ngan: 1e3, k: 1e3 };
  const unit = w => w === undefined ? 0 : (/^(tỷ|tỉ|ty|triệu|trieu|tr|củ|nghìn|nghin|ngàn|ngan|k)$/.test(w) ? U[strip(w)] : 0);
  const digit = (w, next) => {
    if (/^\d{1,3}([.,]\d{3})+$/.test(w) && !(next >= 1e6 && w.split(/[.,]/).length === 2)) return +w.replace(/[.,]/g, '');
    return /^\d+([.,]\d+)?$/.test(w) ? +w.replace(',', '.') : NaN;
  };
  // từ có thể đứng ngay sau số tiền nói tắt ("cà phê 45 thẻ…")
  const STOP = /^(bằng|bang|qua|từ|tu|thẻ|the|ví|vi|tiền|tien|vào|vao|sang|đồng|dong|đ|d|vnd|vnđ|hôm|hom|ngày|ngay|sáng|trưa|chiều|tối|chuyển|quẹt|cho|và|rồi|với|voi|ở|tại)$/;
  // từ cho biết câu đã sang ý khác, nên "1 triệu 2 …" chắc là 1.200.000
  const STOP2 = /^(giảm|giam|còn|con|trả|tra|thanh|được|duoc|nhưng|trong|của|cua|mình|minh|về|ve|bị|do|để|khách|khach|hết|mua|ăn|an|uống|đi|di|đổ|đóng|dong|nạp|gửi|gui|chưa|đã|da|nhận|cả|chia|trừ|tru|thối|o|tai)$/;
  // từ đếm: "20 nghìn 2 ly" là hai ly, không phải phần lẻ
  const COUNT = 'cái|con|ly|chai|vé|người|ngày|đêm|tháng|lần|ký|kí|kg|hộp|đôi|chiếc|tấm|bộ|cuốn|quyển|món|phần|tô|bát|suất|bao|thùng|gói|lon|năm|tuần|giờ|tiếng|ổ|quả|trái|bịch|túi|cây|lít|lạng|gram|g|ml|km|m|m2|phòng|bữa|đĩa|dĩa|tá|két|cặp|cốc|viên|vỉ|lọ|tuýp|nồi|khách|chỉ|phân|lượng|buổi|trận|tập|chuyến|căn|đứa|bạn|hũ|chục|xấp|ram|gb|inch|tuổi|chứng';
  const isCount = w => !!w && new RegExp('^(' + COUNT + ')$').test(w);
  const isCountP = w => !!w && new RegExp('^(' + strip(COUNT) + ')$').test(w);
  // số đứng sau các từ này là mã, cỡ, số thứ tự, không phải tiền
  const CODE = /^(iphone|ipad|galaxy|samsung|note|size|sz|cỡ|số|so|lớp|lop|phòng|phong|tầng|tang|quận|quan|phường|khóa|khoá|đời|doi|windows|win|office|ps|pixel|xiaomi|redmi|oppo|vivo|realme|macbook|gen|tập|kênh|tháng|thang|năm|thứ|thu|ngày|ngay|mùng|mồng|kỳ|ky|lần|lan|đợt|dot|tuyến|đường|hẻm|lô|lo|toà|tòa|block|series|pro|max|plus|mini|ultra|model|mã|ma|level|vòng|top|chương|bài|phở|pho|airpods|watch|ram|route)$/;
  const FX = /^(usd|đô|đôla|dola|dollar|đollar|won|yên|yen|euro|eur|ơ|baht|bath|krw|jpy|thb|tệ|cny|sgd|gbp|aud|cad|hkd|twd|myr|ringgit|rupiah|[$€£¥₩฿])$/;

  function amounts(text, sources) {
    const T = text.normalize('NFC').toLowerCase(), un = noMarks(text), spans = srcSpans(T, sources || []);
    let tk = [...T.matchAll(/\d+(?:[.,]\d+)*|\p{L}+|[$€£¥₩฿]/gu)].map(m => ({ w: m[0], a: m.index, b: m.index + m[0].length, s: spans.some(x => m.index >= x.a && m.index < x.b) }));
    // "150 000", "4 500 000": số viết cách nhóm
    for (let i = 0; i < tk.length; i++) {
      if (!/^\d{1,3}$/.test(tk[i].w) || tk[i].s || +tk[i].w === 0 || i && (CODE.test(tk[i - 1].w) || T[tk[i].a - 1] !== ' ')) continue;
      let j = i + 1; while (tk[j] && /^\d{3}$/.test(tk[j].w) && tk[j].a === tk[j - 1].b + 1 && T[tk[j - 1].b] === ' ') j++;
      if (j > i + 1 && /(^|\D)\d?00$/.test(tk[j - 1].w) && !(tk[j] && (unit(tk[j].w) || isCount(tk[j].w)))) tk.splice(i, j - i, { w: tk.slice(i, j).map(x => x.w).join('.'), a: tk[i].a, b: tk[j - 1].b });
    }
    // chữ số viết không dấu chỉ hiểu khi cả câu không dấu
    if (un) tk.forEach((x, i) => { const p = tk[i - 1] && tk[i - 1].c || ''; x.c = x.w === 'muoi' ? (p in W ? 'mươi' : 'mười') : PLAIN[x.w]; });
    const w = i => tk[i] && (tk[i].c || tk[i].w), raw = i => tk[i] && tk[i].w, stop = i => i >= tk.length || tk[i].s || STOP.test(raw(i));
    const out = [], bare = [], big = x => x === 'trăm' || unit(x) >= 1e6 && !/^(ty|ti|tr|củ)$/.test(x);
    // đọc một số đứng trước đơn vị: "20", "hai mươi lăm", "5 trăm", "hai trăm rưỡi", "trăm hai"
    const num = i => {
      let n = 0, cur = null, j = i, isDigit = false, ask = false, tram = false, loose = false;
      for (; j < tk.length && !tk[j].s; j++) {
        const x = w(j);
        if (/^\d/.test(x)) { if (cur !== null || j > i && !(tram && x.length === 1)) break; cur = digit(x, unit(w(j + 1))); isDigit = j === i; loose = tram; if (isNaN(cur)) return null; }
        else if (x === 'trăm') { if (tram) break; n += (cur === null ? 1 : cur) * 100; if (cur === null && j > i) break; cur = null; tram = true; }
        else if (x === 'mười') { if (cur !== null) break; cur = 10; }
        else if (x === 'mươi') { if (cur === null || cur > 9) break; cur *= 10; loose = false; }
        else if (x === 'chục') { if (cur === null || cur > 99) break; cur *= 10; loose = false; isDigit = false; }
        else if (x === 'linh' || x === 'lẻ') { if (!tram) break; tram = false; }
        else if (x === 'rưỡi') { if (!tram || cur !== null) break; cur = 50; }
        else if (x in W) {
          if (isDigit && cur !== null) break;
          if (cur !== null && cur % 10 === 0 && cur) { cur += W[x]; continue; }
          if (cur !== null) { // "hai lăm nghìn" = 25.000; còn "cho ba năm trăm" là hai số khác nhau
            const t = /^(lăm|nhăm|mốt|tư)$/.test(x);
            if (cur && (t || unit(w(j + 1)) === 1e3)) { ask = ask || !t; cur = cur * 10 + W[x]; loose = false; j++; } break;
          }
          if (/^(năm)$/.test(x) && /^(ngoái|nay|trước|sau|ngoai|truoc)$/.test(raw(j + 1) || '')) break;
          cur = W[x]; loose = tram;
        } else break;
      }
      if (j === i) return null;
      // "ba trăm hai" nói tắt là 320; "ba trăm hai nghìn" thì có thể là 302, phải hỏi
      if (loose && cur > 0 && cur < 10) { cur *= 10; if (unit(w(j)) === 1e3) ask = true; }
      return { v: n + (cur || 0), j, isDigit, ask, tram: n > 0 };
    };
    const fxAt = j => tk[j] && (!j || tk[j].a - tk[j - 1].b < 2) && (FX.test(raw(j)) || un && raw(j) === 'do' && (j + 1 >= tk.length || tk[j + 1].s || /^(la|the|bang|qua|tien)$/.test(raw(j + 1)))) && !(/^yên$/.test(raw(j)) && /^(xe|tâm)$/.test(raw(j + 1) || '')) ? (/^(la|mỹ|my|sing|úc)$/.test(raw(j + 1) || '') ? 2 : 1) : 0;
    const push = (v, i, j, ask) => { // thêm ngoại tệ, "đồng"
      let a = tk[i].a, f = fxAt(j);
      if (f) j += f; else if (i && /^[$€£¥₩฿]$/.test(raw(i - 1))) { f = 1; a = tk[i - 1].a; }
      else if (/^(đ|đồng|vnd|vnđ|dong)$/.test(raw(j) || '')) j++;
      const b = tk[j - 1].b; ask = ask || /\d\s*(k|nghìn|ngàn|triệu|tr)?\s*(hoặc|hay|đến|tới|hoac|den|toi|-|–|~)\s*$/.test(T.slice(0, a)); // "250 hoặc 300 nghìn"
      out.push(f ? { v: 0, a, b, fx: true, raw: T.slice(a, b) } : { v: Math.round(v), a, b, ...(ask || v < 1000 || v > 1e11 ? { ask: true } : {}) }); return j;
    };
    for (let i = 0; i < tk.length;) {
      if (tk[i].s) { i++; continue; }
      const x0 = w(i), prev = raw(i - 1) || '', glued = /\p{L}/u.test(T[tk[i].a - 1] || ' ');
      if ((x0 === 'nửa') && unit(w(i + 1)) >= 1e6) { i = push(unit(w(i + 1)) / 2, i, i + 2); continue; }
      if (/^(vài|mấy)$/.test(x0) && (unit(w(i + 1)) || /^(trăm|chục)$/.test(w(i + 1)))) { let j = i + 1; while (unit(w(j)) || /^(trăm|chục)$/.test(w(j) || '')) j++; out.push({ v: 0, a: tk[i].a, b: tk[j - 1].b, ask: true }); i = j; continue; }
      // "triệu hai", "tỷ rưỡi", không có "một" phía trước
      let s = num(i);
      if (!s && big(x0) && x0 !== 'trăm' && (w(i + 1) === 'rưỡi' || w(i + 1) in W && (i + 2 >= tk.length || stop(i + 2)))) s = { v: 1, j: i };
      if (!s) { i++; continue; }
      const u = unit(w(s.j));
      if (!u) {
        const x = raw(s.j), money = /^(đ|đồng|vnd|vnđ|d|dong)$/.test(x || ''), id = /^0\d{6,}$/.test(raw(i));
        if (s.v > 0 && fxAt(s.j) || s.isDigit && /^[$€£¥₩฿]$/.test(prev)) { i = push(0, i, s.j); continue; }
        if (s.isDigit && !id && !glued && (s.v >= 1000 && (/[.,]/.test(w(i)) || s.v >= 10000) || money)) { push(s.v, i, s.j); i = s.j + (money ? 1 : 0); continue; }
        const word = x => x !== undefined && /^\p{L}/u.test(x);
        if (s.v >= 10 && s.v < 1000 && !glued && !CODE.test(prev) && !(id || /^0/.test(raw(i)))) {
          if (stop(s.j)) bare.push({ v: s.v * 1000, a: tk[i].a, b: tk[s.j - 1].b, bare: true, ...(/^\d/.test(prev) ? { ask: true } : {}) });
          // "rau 15 cá 50 thịt 90 nghìn": số trần kẹp giữa hai món
          else if (word(prev) && !STOP.test(prev) && !STOP2.test(prev) && !(un ? isCountP : isCount)(x) && kwAt(T, tk[s.j].a, un)) bare.push({ v: s.v * 1000, a: tk[i].a, b: tk[s.j - 1].b, bare: true, mid: true });
        }
        i = s.j; continue;
      }
      let total = s.v * u, last = u, j = s.j + 1, ask = s.ask;
      for (;;) {
        if (w(j) === 'rưỡi') { total += last / 2; j++; break; }
        const n = num(j); if (!n) break;
        const u2 = unit(w(n.j)); ask = ask || n.ask;
        if (u2 && u2 < last) { total += n.v * u2; last = u2; j = n.j + 1; continue; }
        // "1 triệu 2" = 1.200.000, "1tr250" = 1.250.000
        if (!u2 && n.v < 1000 && !fxAt(n.j)) {
          const nx = raw(n.j), end = n.j >= tk.length || tk[n.j].s, word = !/^\d/.test(raw(j)), glue = T[tk[j].a - 1] !== ' ';
          if (word && un && raw(j) === 'tu' && n.j < tk.length) break;
          if (word && un && /^(ba|nam|sau|bay)$/.test(raw(j)) && n.j === j + 1 && !end) { ask = true; break; } // "tu" có thể là "từ"
          if (!glue && !end && ((un ? isCountP : isCount)(nx) || /^(mẹ|má|me)$/.test(nx) && n.v === 3)) break;
          const sure = end || glue || STOP.test(nx) || STOP2.test(nx);
          if (!sure && last < 1e6) break;
          if (!sure) ask = true; // "1 triệu 2 <từ lạ>": có thể là 2 món
          total += n.v * last / (n.v < 10 ? 10 : n.v < 100 ? 100 : 1000); j = n.j;
        }
        break;
      }
      i = push(total, i, j, ask);
    }
    if (!out.length) { if (bare.length > 1) bare[0].ask = true; return bare.slice(0, 1).map(({ mid, ...x }) => mid ? { ...x, ask: true } : x); }
    const odd = bare.find(x => x.mid); if (odd) { const n = out.find(x => x.a > odd.a) || out[0]; n.ask = true; }
    return out;
  }
  // Ô sửa số tiền: chỉ một con số rõ ràng, không thì 0
  function amount(text) {
    let s = String(text == null ? '' : text).normalize('NFC').trim().toLowerCase().replace(/\u00a0/g, ' ');
    if (!s || /^[-−–]|[-−–]\s*\d|\d\s*[-−–]$/.test(s)) return 0;
    s = s.replace(/^\+\s*/, '');
    const n = s.replace(/\s*(đồng|vnđ|vnd|đ|₫)\.?$/, '').replace(/(\d) (?=\d{3}(\D|$))/g, '$1.');
    let v = 0;
    if (/^\d+$/.test(n)) v = +n;
    else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(n) || /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(n)) v = +n.replace(/[.,]\d{1,2}$/, '').replace(/[.,]/g, '');
    else if (/^\d{4,}[.,]\d{1,2}$/.test(n)) v = +n.replace(/[.,]\d+$/, '');
    else if (/\p{L}/u.test(s)) { const a = amounts(s); v = a.length === 1 && !a[0].fx && !(a[0].bare && !/trăm|tram|chục|chuc/.test(s)) && !s.slice(0, a[0].a).trim() && !s.slice(a[0].b).trim() ? a[0].v : 0; }
    return v > 0 && v < 1e13 ? v : 0;
  }

  // ---------- ngày ----------
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const NUM = '\\d{1,2}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười';
  const toN = s => /^\d/.test(s) ? +s : { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 }[strip(s)];
  // → { date, a, b, ask? } ; ask = ngày chỉ là phỏng đoán
  function findDate(text, today) {
    const t = text.normalize('NFC').toLowerCase(), un = noMarks(text), back = n => { const d = new Date(today); d.setDate(d.getDate() - n); return iso(d); };
    const hit = (m, date, ask) => ({ date, a: m.a, b: m.b, ...(ask ? { ask: true } : {}) });
    const f = s => find(s, t, un); let m;
    const time = '(?:sáng|trưa|chiều|tối|đêm|khuya)';
    if ((m = f('(?:cách đây|cách nay)\\s+(' + NUM + ')\\s+(ngày|hôm|bữa|tuần)') || f('(' + NUM + ')\\s+(ngày|hôm|bữa|tuần)\\s+trước')) && !/(thứ|thu)\s*$/.test(t.slice(0, m.a))) return hit(m, back(toN(m[2]) * (strip(m[3]) === 'tuan' ? 7 : 1)));
    if ((m = f('(?:' + time + '\\s+)?(?:ngày\\s+)?(?:hôm kia|bữa kia)') || find('hom kia', t, true))) return hit(m, back(2));
    if ((m = f('(?:' + time + '\\s+)?(?:ngày\\s+)?(?:hôm qua|bữa qua)') || find('hom qua', t, true))) return hit(m, back(1));
    if ((m = f(time + '\\s+qua(?!\\s+(?:nhà|chỗ|bên|quán|tiệm|chợ|thẻ|ví|momo|tài khoản|ngân hàng|grab|shopee|zalo))'))) return hit(m, back(1));
    if ((m = f('(?:' + time + '\\s+)?(?:ngày\\s+)?hôm nay|' + time + '\\s+nay|vừa xong|hồi nãy') || find('hom nay', t, true))) return hit(m, back(0));
    const mk = (d, mo, y) => { const x = new Date(y, mo - 1, d); return x.getDate() === +d && x.getMonth() === mo - 1 ? x : null; };
    const full = (m, d, mo, y) => {
      if (y && y.length === 2) y = '20' + y;
      let x = mk(d, mo, y || today.getFullYear()); if (!x) return null;
      if (x > today && !y) { x = mk(d, mo, today.getFullYear() - 1); if (!x) return null; }
      return hit(m, iso(x), x > today || !y && (today - x) / 864e5 > 300);
    };
    const pre = '(?:(?:hôm|ngày|mùng|mồng)\\s+)', md = '(?:0?[1-9]|1[0-2])', dd = '(?:0?[1-9]|[12]\\d|3[01])';
    if ((m = f(pre + '(' + dd + ')\\s*(?:\\/|-|tháng)\\s*(' + md + ')(?:\\s*(?:\\/|-|năm)\\s*(\\d{4}|\\d{2}))?(?![\\/\\d])'))) { const r = full(m, m[2], m[3], m[4]); if (r) return r; }
    if ((m = f('(' + dd + ')\\/(' + md + ')\\/(\\d{4}|\\d{2})') || f('(' + dd + ')\\s+tháng\\s+(' + md + ')(?:\\s+năm\\s+(\\d{4}))?'))) { const r = full(m, m[2], m[3], m[4]); if (r) return r; }
    // "15/12" không có chữ ngày; bỏ qua phân số "1/2 ký" và "24/7"
    if ((m = f('(' + dd + ')\\/(' + md + ')(?![\\/\\d.,])')) && !/^24\/0?7$/.test(m[2] + '/' + m[3]) && !new RegExp('^\\s*(' + COUNT + '|giá|lương|số|tháng|' + strip(COUNT) + ')(?![\\p{L}\\p{N}])', 'u').test(t.slice(m.b)) && !/(số|nhà|hẻm|đường|so|nha|hem|duong)\s*$/.test(t.slice(0, m.a))) { const r = full(m, m[2], m[3]); if (r) return r; }
    const prevMonth = n => { const x = new Date(today.getFullYear(), today.getMonth() - n, 1); return x; };
    const inMonth = (x, d) => new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate() >= d;
    if ((m = f(pre + '(' + dd + ')\\s+tháng\\s+(trước|này|rồi)'))) { const x = prevMonth(strip(m[3]) === 'nay' ? 0 : 1), d = +m[2]; if (inMonth(x, d)) { x.setDate(d); return hit(m, iso(x), x > today); } }
    // "ngày 20", nhưng không phải "2 ngày 20 nghìn", "mỗi ngày 20k", "ngày 2 ly"
    if ((m = f(pre + '(?:(?:mùng|mồng)\\s+)?(' + dd + ')(?![.,\\/]\\d)'))) {
      const after = (/^\s*(\p{L}+|\d+)/u.exec(t.slice(m.b)) || [])[1] || '', bw = t.slice(0, m.a).match(/[\p{L}\d]+/gu) || [], before = /^(\d+|\p{L}+)$/u.test(bw[bw.length - 1] || '') && !unit(bw[bw.length - 2]) ? bw[bw.length - 1] : '';
      if (!unit(after) && !/^(đ|đồng|trăm|chục|usd|đô)$/.test(after) && !(isCount(after) && !/^(phòng|khách|bạn)$/.test(after)) && !/^(\d+|mỗi|moi|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|vài|mấy|cả|nửa|theo)$/.test(before)) {
        const d = +m[2]; let n = d > today.getDate() ? 1 : 0; while (n < 12 && !inMonth(prevMonth(n), d)) n++;
        const x = prevMonth(n); x.setDate(d); return hit(m, iso(x));
      }
    }
    if ((m = f('(?:hôm\\s+)?(?:thứ (hai|ba|tư|năm|sáu|bảy|[2-7])|(chủ nhật))(?:\\s+(tuần trước|tuần rồi|vừa rồi|tuần này))?')) && !/(lần|cái|con|người|chiếc|ly|đứa|tập|vé|căn|phần|kỳ|đợt|món|tháng|năm|lan|cai|nguoi|chiec|tap|ve|can|phan|ky|dot|mon|thang)\s*$/.test(t.slice(0, m.a)) && !(un && m[2] && unit((/^\s*(\p{L}+)/u.exec(t.slice(m.b)) || [])[1]))) {
      const wd = m[3] ? 0 : /^\d/.test(m[2]) ? +m[2] - 1 : toN(m[2] === 'tư' || m[2] === 'tu' ? 'bốn' : m[2]) - 1;
      let n = (today.getDay() - wd + 7) % 7;
      if (/^(tuần trước|tuần rồi|tuan truoc|tuan roi)$/.test(m[4] || '')) n = (today.getDay() + 6) % 7 + 7 - (wd + 6) % 7;
      return hit(m, back(n));
    }
    // nói mơ hồ hoặc chưa tới: ghi tạm, phải hỏi
    if ((m = f('(?:ngày mai|ngày mốt|sáng mai|trưa mai|chiều mai|tối mai|tuần sau|tháng sau)'))) return hit(m, back(0), true);
    if ((m = f('tuần trước|tuần rồi'))) return hit(m, back(7), true);
    if ((m = f('tháng trước|tháng rồi'))) { const x = prevMonth(1); x.setDate(Math.min(today.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return hit(m, iso(x), true); }
    if ((m = f('hôm trước|bữa trước|hôm bữa|hôm nọ|mấy hôm trước|mấy bữa trước'))) return hit(m, back(0), true);
    return null;
  }
  const blank = (s, h) => h ? s.slice(0, h.a) + ' '.repeat(h.b - h.a) + s.slice(h.b) : s;
  const dates = (s, today) => { const r = []; for (let d; r.length < 6 && (d = findDate(s, today)); s = blank(s, d)) r.push(d); return r.sort((x, y) => x.a - y.a); };

  // ---------- nguồn tiền ----------
  const GEN = 'the tin dung|the ghi no|tin dung|ghi no|ngan hang|tai khoan|tien mat|chuyen khoan|credit card|credit|debit|apple pay|vi|the|card|cua toi|cua minh';
  const toks = s => strip(s).split(/[^a-z0-9]+/).filter(x => x && !/^(the|tin|dung|ngan|hang|tai|khoan|vi|ghi|no|bank|card|tk)$/.test(x));
  // tên từ 4 chữ trở lên được viết rời: "vp bank", "mo mo", "tech com bank"
  const flex = k => k.split(/\s+/).map(p => /^[a-z]{4,}$/.test(p) ? p.split('').join('\\s*') : esc(p)).join('\\s*');
  const word = (t, k) => new RegExp('(^|[^a-z0-9])' + flex(k) + '(?![a-z0-9])').test(t);
  const aliases = s => (s.alias || '').split(',').map(a => strip(a.trim())).filter(Boolean);
  // Cách gọi trùng từ thường ngày ("ăn uống", "siêu thị", "du lịch") chỉ là tên thẻ khi đứng sau "thẻ, bằng, qua…" hoặc tên ngân hàng
  const DAILY = /^(online|offline|mua hang|mua sam|chinh|phu|moi|cu|rieng|chung|ca nhan|gia dinh|cong viec|cong ty|hang ngay|hoan tien|tra gop|xang|xang xe|nha|xe|con|me|ba|vo|chong|den|do|xanh|vang|bac|trang|hong|tim|cam)$/;
  const aliasRe = (s, a) => {
    const first = toks(s.name)[0], w = a.split(/\s+/), raw = (s.alias || '').split(',').find(y => strip(y.trim()) === a) || a;
    const plain = !/^(the|vi) /.test(a) && !w.includes(first) && (DAILY.test(a) || classify(raw.trim(), 'chi', []).cat !== OTHER.chi);
    return plain ? '(?<lead>(?:(?:the|bang|qua|quet|tu|ngan hang|tai khoan' + (first ? '|' + flex(first) : '') + ')\\s+)+)' + flex(a) : flex(a);
  };
  // các đoạn chữ là tên nguồn
  function srcSpans(text, sources) {
    const t = strip(text), r = [];
    for (const s of sources) {
      const n = s.kind === 'mat' ? [] : toks(s.name), rest = n.slice(1).map(flex).join('|'), firsts = [...aliases(s).map(a => aliasRe(s, a)), ...n.slice(0, 1).map(flex)];
      const res = firsts.map(k => k + (rest ? '(?:\\s+(?:' + rest + ')(?![a-z0-9]))*' : ''));
      if (rest) res.push('(?:the|bang|qua|quet|tu)\\s+(?:the\\s+)?(?:' + rest + ')');
      for (const e of res) { const g = new RegExp('(^|[^a-z0-9])(' + e + ')(?![a-z0-9])', 'g'); for (let m; (m = g.exec(t));) { r.push({ a: m.index + m[1].length + (m.groups && m.groups.lead ? m.groups.lead.length : 0), b: m.index + m[0].length, id: s.id, plain: !!(m.groups && m.groups.lead) }); if (!m[0].length) g.lastIndex++; } }
    }
    return r;
  }
  function findSource(region, sources) {
    const t = strip(region);
    const kind = /tien mat/.test(t) ? 'mat' : /tin dung|credit/.test(t) ? 'the' : /tai khoan|ghi no|chuyen khoan|debit/.test(t) ? 'tk' : null;
    if (kind === 'mat') { const m = sources.filter(s => s.kind === 'mat'); return m.length === 1 ? { id: m[0].id } : { cand: m.map(s => s.id) }; }
    let best = 0, hits = [];
    for (const s of sources) {
      const n = s.kind === 'mat' ? [] : toks(s.name); let sc = 0;
      if (aliases(s).some(a => new RegExp('(^|[^a-z0-9])' + aliasRe(s, a) + '(?![a-z0-9])').test(t))) sc = 20;
      if (n.length && word(t, n[0])) sc = Math.max(sc, 10 + n.slice(1).filter(x => word(t, x)).length);
      else if (n.slice(1).some(x => new RegExp('(the|bang|qua|quet|tu)\\s+(the\\s+)?' + esc(x) + '(?![a-z0-9])').test(t))) sc = Math.max(sc, 9);
      if (!sc) continue;
      if (sc > best) { best = sc; hits = [s]; } else if (sc === best) hits.push(s);
    }
    if (!hits.length && kind) hits = sources.filter(s => s.kind === kind);
    else if (kind && hits.length > 1) { const f = hits.filter(s => s.kind === kind); if (f.length) hits = f; }
    if (hits.length === 1) return { id: hits[0].id };
    return { cand: hits.map(s => s.id) };
  }

  // ---------- nội dung ----------
  function describe(text, cuts, sources) {
    let s = text.normalize('NFC');
    let chars = s.split('');
    cuts.forEach(c => { for (let i = c.a; i < c.b; i++) chars[i] = '\u0001'; });
    s = chars.join('').replace(/\u0001+/g, ' ~ ');
    const names = [...new Set(sources.flatMap(x => [...toks(x.name), ...aliases(x).filter(a => aliasRe(x, a) === flex(a))]).filter(Boolean))]
      .sort((x, y) => y.length - x.length).map(flex).join('|');
    const el = '(?:' + GEN + (names ? '|' + names : '') + ')(?![a-z0-9])';
    const cut = re => { for (let m; (m = re.exec(strip(s)));) { const i = m.index + (m[1] || '').length; s = s.slice(0, i) + ' ' + s.slice(m.index + m[0].length); } };
    const plains = sources.flatMap(x => aliases(x).map(a => aliasRe(x, a)).filter(z => z.startsWith('(?<lead>')).map(z => z.replace('?<lead>', '?:'))); if (plains.length) cut(new RegExp('(^|[^a-z0-9])(?:' + plains.join('|') + ')(?![a-z0-9])'));
    cut(new RegExp('(^|[^a-z0-9])(?:(?:tra bang|tra qua|thanh toan bang|thanh toan qua|thanh toan|bang|qua|tu|quet|dung|vao|tra)\\s+)(?:' + el + '\\s*)+'));
    cut(new RegExp('(^|[^a-z0-9])(?:the|tai khoan)\\s+(?:' + el + '\\s*)+'));
    cut(/(^|[^a-z0-9])(?:tien mat|(?:khach )?chuyen khoan|quet the)(?![a-z0-9])/);
    const whole = srcSpans(s, sources).sort((x, y) => y.a - x.a); // tên nguồn đứng trơ: "cà phê 30k momo"
    whole.forEach(x => { if (!/[\p{L}\p{N}]/u.test(s.slice(x.b).replace(/~/g, '')) || /~\s*$/.test(s.slice(0, x.a))) s = s.slice(0, x.a) + ' '.repeat(x.b - x.a) + s.slice(x.b); });
    s = s.replace(/(^|\s)(với giá|với|giá|hết|khoảng|tốn|mất|là|tổng cộng|tổng|số tiền|gia|het)\s*(?=~)/gi, ' ').replace(/~/g, ' ').replace(/\s+/g, ' ').trim();
    for (let p; p !== s;) { p = s; s = s.replace(/^(tôi|mình|em|anh|hôm đó|ghi|thêm|vừa|mới|đã|có|và|rồi|với|xong|[,.;:\-–]+)(?=\s|$)\s*/i, '').replace(/[\s,.;:\-–]+$/, '').replace(/\s(với giá|giá|hết|bằng|qua|từ|và|với|là)$/i, ''); }
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  }

  // ---------- thu / chi / chuyển ----------
  const VERB = 'mua|trả|chi|đóng|nạp|đổ|đỗ|ăn|uống|đi|gửi|gởi|biếu|tặng|cho(?!\\s+thuê)|đặt|thuê|sửa|thay|thanh toán|nộp|sắm|đăng ký|gia hạn|khám|cắt|học|ủng hộ|góp|mừng|phúng|nhậu|order|làm|xem|rửa|giặt|bơm|gọi|lấy|tiêu|xài|quẹt|tắm|tiêm|chụp|chơi|tập|cúng|nhập|chuyển|chuyển khoản|lì xì|mời|bao|đãi|tip|ship|vá|in|bảo dưỡng|quyên góp|tất toán|phạt|đưa|mua sắm|chạy|đăng|bù';
  const SELF = 'tôi|mình|tui|tớ|tao';
  const KIN = 'mẹ|má|ba|bố|cha|ông|bà|anh|chị|em|cô|chú|bác|dì|cậu|mợ|thím|dượng|bạn|khách|khách hàng|vợ|chồng|con|con trai|con gái|sếp|công ty|đồng nghiệp|hàng xóm|người ta|người thuê|đứa bạn|thằng bạn|nhỏ bạn|cháu|bạn bè|chủ nhà';
  const LEAD = '(?:(?:' + SELF + '|vừa|mới|đã|được|thì|rồi|với|và|sáng|trưa|chiều|tối|khuya|đêm|hồi|lúc|nãy|có|dùng|bằng|qua|từ|thẻ|ví|tài khoản|thằng|đứa|nhỏ|xong|sau đó|tuần trước)\\s+)*';
  // q: câu đã xóa trắng số tiền và ngày → { type, ask }
  function typeOf(q, sources) {
    const un = noMarks(q), T = s => test(s, q, un), P = strip(q);
    const spans = srcSpans(q, sources); let z = q; spans.forEach(x => z = blank(z, x));
    z = z.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const l0 = lead(LEAD, z + ' ', un); if (l0 && l0.a === 0) z = z.slice(l0.b).trim();
    const zT = s => test(s, z, un), zS = s => starts(s, z, un), kw = s => classify(s, 'chi', []).sure, isSrc = s => { const f = findSource(s, sources); return !!f.id || f.cand.length > 0; };
    const sure = (type, ask) => ({ type, ask: !!ask });

    // rút tiền
    if (zS('rút') && !zS('rút\\s+(?:gọn|thăm)')) return sure('chuyen');
    // trả nợ thẻ: chỉ khi câu không kể món nào khác
    const card = find('(?:trả|thanh toán|đóng|tất toán)\\s+(?:hết\\s+)?(?:(?:nợ|dư nợ|sao kê|tiền)\\s+)*(?:thẻ(?!\\s+(?:điện thoại|cào|gym|tập|thành viên|xe|giới))|tín dụng|dư nợ|sao kê)(?:\\s+(?:tín dụng|ngân hàng))?', q, un);
    if (card) {
      const rest = describe(spans.filter(x => x.plain).reduce(blank, blank(q, card)), [], sources).toLowerCase(), r0 = rest.replace(/^(chuyển khoản|chuyển tiền|chuyển|lấy tiền|lấy|chuyen khoan|chuyen tien|chuyen|hết|toàn bộ|tối thiểu|tháng( này| trước)?|kỳ này|cho|nợ|thẻ|\s)+$/, '');
      const debt = test('nợ|dư nợ|sao kê|tất toán|đóng', q.slice(card.a, card.b), un);
      if (!r0) return { type: 'chuyen', at: card.a };
      if (!debt && (kw(r0) || starts(VERB, r0, un))) return sure('chi');
      return debt && !kw(r0) ? sure('chuyen', /\p{L}{2}/u.test(r0) && !/^tháng/.test(r0)) : sure(debt ? 'chuyen' : 'chi', true);
    }
    // nạp ví, nộp tiền vào tài khoản của mình
    const into = (verb, must) => { const m = lead(verb + '(?:\\s+tiền(?!\\s+mặt))?(?:\\s+(?:vào|vô|cho|lên))?\\s+(?:(?:ví|tài khoản|thẻ)(?!\\s+(?:điện thoại|cào|game))\\s*)?', q.replace(/\s+/g, ' ') + ' ', un); if (!m) return false;
      const s = strip(q.replace(/\s+/g, ' ')).slice(m.b).trim(), hit = srcSpans(s, sources).some(x => x.a === 0); return hit || !must && test('ví|tài khoản', m[0], un) && (!s || /^(tu|bang)\s/.test(s)); };
    if (zS('nạp')) { if (into('nạp') && !kw(describe(q, [], sources))) return sure('chuyen'); }
    const dest = lead('(?:vào|vô|lên)\\s+(?:(?:thẻ|tài khoản|ví|ngân hàng)\\s+)*', q + ' ', un), destSrc = dest && srcSpans(strip(q).slice(dest.b), sources).some(x => !strip(q).slice(dest.b, dest.b + x.a).trim());
    if (destSrc && zS('(?:nộp|gửi|gởi|bỏ|nạp|đưa)') && (/tien mat/.test(P) || !describe(q, [], sources).replace(/^(nộp|gửi|gởi|bỏ|nạp|đưa|nop|gui|bo|nap|dua)( tiền| tien)?$/i, ''))) return sure('chuyen');
    // chuyển giữa hai nguồn của mình
    if (zS('chuyển|chuyển khoản|ck')) {
      const [p, t] = splitTransfer(q);
      if (t && isSrc(p) && isSrc(t)) return sure('chuyen');
      if (dest && destSrc || test('sang|về', q, un) && isSrc(t)) return sure('chuyen', kw(z));
    }

    // tiền vào
    const buys = zS(VERB) && !zS('trả lại|trả hàng|gửi trả');
    if (T('được\\s+(?:\\p{L}+\\s+)?(?:hoàn|trả lại|bồi thường|đền|thối)') || T('hoàn (?:tiền|lại|trả)|cashback|refund')) {
      if (zT('(?:hoàn|trả)(?: lại)?(?: tiền)?\\s+cho(?!\\s+(?:mình|tôi|em|tui))')) return sure('chi', true);
      return sure('thu', buys);
    }
    if (zS('được|trúng\\s+(?:số|thưởng|giải|đề|vé|lô|jackpot)|nhặt được|lượm được|đòi(?: được)?(?: lại)?(?: tiền| nợ)?') || T('được\\s+(?:trả|cho|tặng|biếu|thưởng|lì xì|chia|mẹ cho|ba cho|bố cho)|trúng\\s+(?:số|thưởng|giải|đề)')) return sure('thu', buys);
    if (zS('(?:vay|mượn)(?!\\s+xe)')) return sure('thu', kw(z.replace(/^\S+\s*/, '')));
    // có người khác làm chủ câu: "Nam trả nợ", "mẹ chuyển cho mình"
    if (!zS(VERB) || zS('(?:chi|con|ba|cho)\\s+(?:trai|gái)') || un && zS('ban\\s+(?:trả|chuyển|gửi|cho)')) {
      const m = /^((?:\p{L}+\s+){1,4}?)(trả|tra|hoàn trả|chuyển khoản|chuyển|chuyen khoan|chuyen|gửi|gởi|gui|cho|tặng|tang|biếu|đưa|lì xì|ck|cọc|đặt cọc|đặt|lấy|mua|thanh toán|thanh toan)(?=\s|$)(.*)$/u.exec(z);
      if (m && (!kw(m[1]) || starts('người thuê|khách', m[1], un)) && !test('nhận|bán|thu|lương|thưởng|tiền|phí|hóa đơn|hoá đơn|góp|tiệc|chi', m[1], un) && !test('trả góp', z, un) && !/^tra (sua|da|dao|chanh)/.test(m[2] + m[3])) {
        const who = m[1].trim(), v = strip(m[2]), rest = m[3].trim(), kin = starts(KIN, who, un), mine = test('(?:cho\\s+)?(?:' + SELF + ')', rest, un);
        const guest = starts('khách|khách hàng', who, un), back = starts('nợ|lại|tiền vay|tiền nợ|tiền mượn|nốt', rest, un), alone = /^(anh|em|chị|con|chi)$/.test(who);
        const named = kin || /^(facebook|youtube|google|tiktok|affiliate)/.test(who) || m[1].trim().split(/\s+/).every(x => new RegExp('\\S\\s+' + x[0].toUpperCase() + x.slice(1) + '(?![\\p{L}])', 'u').test(q));
        const other = test('cho\\s+(?!' + SELF + ')', rest, un) && !mine;
        if (/^(mua|lay|dat)$/.test(v)) { if (guest) return sure('thu'); }
        else if (/^gu?i$|^goi$/.test(v) && test('xe|hàng|đồ|tiết kiệm', rest.split(' ')[0] || '', un) || v === 'cho' && starts('mèo|chó|thuê|vay|mượn', rest, un)) { if (v === 'cho' && starts('vay|mượn', rest, un)) return sure('thu', !mine); }
        else if (mine || guest || back) return sure('thu', alone && !mine || other);
        else if (other) return sure('chi', true);
        else return sure('thu', alone || !named || kw(rest) || v === 'cho' && !!rest && !/^(tiền|tien|con|em)/.test(rest));
      }
      if (test('mượn|vay', z, un) && !zT('trả|lãi')) return sure('chi', true); // "Nam mượn 500k"
    }
    if (un && zS('ban') && (kwAt(z, 0, true) || zS('ban\\s+(?:ui|chai|hoc|an|ghe|lam viec)'))) return sure('chi');
    if (zS('thưởng\\s+(?:cho|nhân viên|con|thợ)|bán\\s+kính|nhận\\s+(?:hàng|phòng|xe|đồ)')) return sure('chi', true);
    if (buys || zS(VERB)) return sure('chi');
    if (zS('thu|bán|nhận|lãnh|lĩnh|lương|thưởng') || zT('lương|tiền thưởng|thưởng|nhận được|nhận tiền|thu về|thu tiền|thu nhập|thu nợ|tiền bán|bán được|bán|tiền lãi|lãi tiết kiệm|lãi ngân hàng|cổ tức|cho thuê|tiền về|hoa hồng|doanh thu|phụ cấp|khách trả|khách chuyển')) {
      if (un && zS('ban|thu') && !classify(z, 'thu', []).sure) return sure('thu', true);
      return sure('thu', un && zS('ban') && kw(z.replace(/^ban\s*/, '')) && !zT('pate|khach'));
    }
    // không có động từ, cũng không có món nào quen: không chắc là thu hay chi
    return { type: 'chi', ask: !kw(z), soft: true };
  }
  // trả về [phần nguồn đi, phần nguồn đến]
  function splitTransfer(text) {
    const t = strip(text);
    const m = /(^|\s)(tu|bang)\s/.exec(t), to = /\s(sang|vao|vo|qua|den|ve|toi|len)\s/;
    if (m) {
      const rest = t.slice(m.index + m[0].length), n = to.exec(rest);
      return n ? [m[2] + ' ' + rest.slice(0, n.index), rest.slice(n.index)] : [m[2] + ' ' + rest, t.slice(0, m.index)];
    }
    const n = to.exec(t);
    return n ? [t.slice(0, n.index), t.slice(n.index)] : ['', t];
  }

  // ---------- nhiều số tiền trong một vế ----------
  // Số đứng sau các cụm này không phải một khoản riêng
  const ROLE = [
    ['final', 'còn|còn lại|chỉ còn|giảm còn|giảm xuống|giảm xuống còn|sale còn|còn có'],
    ['mine', '(?:' + SELF + '|em)\\s+(?:chỉ\\s+)?(?:phải\\s+)?(?:trả|góp|chịu)|phần\\s+(?:của\\s+)?(?:' + SELF + ')(?:\\s+là)?'],
    ['ded', '(?:được\\s+)?(?:giảm(?: giá)?|trừ|bớt|khuyến mãi|voucher|mã giảm|hoàn)(?:\\s+(?:voucher|giá|mã|thêm|được|đi|còn))*'],
    ['total', '(?:tổng|tổng cộng|tất cả|cộng lại|hết tất cả)(?:\\s+(?:là|hết))?'],
    ['odd', 'thối|thối lại|thừa|trả trước|đặt cọc|cọc|cọc trước|còn nợ|nợ lại|nợ|trả góp|mỗi tháng|một tháng|hàng tháng|hoặc|hay|tới|đến|khoảng|gần|từ'],
  ];
  const roleOf = (pre, un) => (ROLE.find(r => ends(r[1], pre, un)) || [])[0];
  // "3 vé … mỗi vé 90k" → 270.000
  function perUnit(before, a, after, un) {
    const m = new RegExp('(^|' + L + ')(?:' + (un ? 'moi|tung' : 'mỗi|từng') + ')\\s+(\\p{L}+)(?:\\s+(?:giá|là|hết|gia|la|het))?\\s*$', 'u').exec(before.toLowerCase());
    const n = m ? null : new RegExp('^\\s*(?:\\/\\s*|(?:' + (un ? 'mot|moi' : 'một|mỗi') + ')\\s+)(\\p{L}+)', 'u').exec(after.toLowerCase());
    if (!m && !(n && (un ? isCountP : isCount)(n[1]) && !/^\s+(?!(bằng|qua|từ|thẻ|tiền mặt|momo|tien mat|the|bang)(\s|$))\p{L}/u.test(after.slice(n[0].length)))) return null; // "200k một cái quần" là món khác
    const c = m ? m[2] : n[1], k = new RegExp('(^|' + L + ')(' + (un ? strip(NUM) : NUM) + ')\\s+' + esc(c) + '(?![\\p{L}\\p{N}])', 'u').exec((m ? before.slice(0, m.index) : before).toLowerCase());
    if (!m && !k && /^\s*(một|mot)/.test(after.toLowerCase())) return null;
    const at = m ? m.index + m[1].length : a.a;
    return { v: a.v * (k ? toN(k[2]) : 1), a: at, b: m ? a.b : a.b + n[0].length, ask: !k || /^(người|nguoi|ngày|ngay|tháng|thang|năm|nam|tuần|tuan|bạn|ban|đứa|dua)$/.test(c) };
  }
  const sourcesOut = (s, sources) => srcSpans(s, sources).reduce(blank, s);
  // Tách một vế thành các đoạn, mỗi đoạn một khoản: [{ t, v, fx, cuts, ask, why }]
  function segments(p, sources, today) {
    const un = noMarks(p), ds = dates(p, today), q = ds.reduce(blank, p), am = amounts(q, sources), it = [];
    const mark = (x, why) => { x.ask = true; x.why = x.why || why; };
    am.forEach((a, i) => {
      const from = i ? am[i - 1].b : 0, pre = q.slice(from, a.a), post = q.slice(a.b, i + 1 < am.length ? am[i + 1].a : q.length), cur = it[it.length - 1];
      const role = i ? roleOf(pre, un) : null;
      if (role && cur && !a.fx && !cur.fx) {
        cur.b = a.b; cur.cuts.push({ a: a.a, b: a.b });
        if (role === 'final' || role === 'mine') { cur.v = a.v; cur.ask = !!a.ask || !!cur.odd; cur.why = cur.ask ? 'amount' : ''; cur.cuts = [{ a: cur.a, b: a.b }]; if (it.length > 1) it.forEach(x => mark(x, 'amount')); }
        else if (role === 'ded') { cur.v = Math.max(0, cur.v - a.v); cur.cuts = [{ a: cur.a, b: a.b }]; mark(cur, 'amount'); }
        else if (role === 'total') { if (Math.abs(it.reduce((n, x) => n + x.v, 0) - a.v) > 1) it.forEach(x => mark(x, 'amount')); }
        else { cur.odd = true; mark(cur, 'amount'); }
        return;
      }
      const x = { v: a.v, a: a.a, b: a.b, cuts: [{ a: a.a, b: a.b }], fx: a.fx, raw: a.raw, bare: a.bare };
      if (a.ask || a.fx) mark(x, a.fx ? 'fx' : 'amount');
      const post2 = sourcesOut(post, sources), e = !a.fx && perUnit(q.slice(cur ? cur.b : 0, a.a), { ...a, a: a.a - (cur ? cur.b : 0), b: a.b - (cur ? cur.b : 0) }, post2, un);
      if (e) { const o = cur ? cur.b : 0; Object.assign(x, { v: e.v, a: e.a + o, b: e.b + o, cuts: [{ a: e.a + o, b: e.b + o }] }); if (e.ask) mark(x, 'amount'); }
      if (ends('đưa|khoảng|tầm|gần|hơn|chừng|cỡ', pre, un) && (ends('đưa', pre, un))) mark(x, 'amount');
      it.push(x);
    });
    // "900k chia 3" mà không nói mình trả bao nhiêu
    if (it.length && test('chia\\s+(?:đôi|ba|bốn|năm|đều|tiền|\\d+)|share|hùn', q, un) && !am.some((a, i) => i && roleOf(q.slice(am[i - 1].b, a.a), un) === 'mine')) mark(it[it.length - 1], 'amount');
    if (it.length < 2) return it.map(x => ({ ...x, t: p, q, ds }));

    // Cắt giữa hai số: phần "bằng thẻ…", "tiền mặt" ngay sau số tiền thuộc về khoản trước
    const P = strip(q), sp = srcSpans(q, sources), hasWords = (s) => !!s && /[\p{L}]{2}/u.test(s);
    const tail = end => { // nuốt cụm nguồn (và ngày, nếu câu đặt ngày ở sau)
      for (let e = end, go = true; go;) {
        go = false; const m = /^[\s,]*(?:(?:bang|qua|tu|quet|tra bang|tra qua|tra|thanh toan bang|thanh toan qua|thanh toan|vao|sang|ve)\s+)?(?:(?:the tin dung|the ghi no|the|vi|tai khoan)\s+)?/.exec(P.slice(e)), i = e + m[0].length;
        const s = sp.filter(x => x.a === i).sort((x, y) => y.b - x.b)[0], c = /^(tien mat|chuyen khoan)(?![a-z0-9])/.exec(P.slice(i));
        if (s || c) { e = end = s ? s.b : i + c[0].length; go = true; }
        const d = lateDate && ds.find(d => !P.slice(e, d.a).trim() && d.a >= e); if (d) { e = end = d.b; go = true; }
      }
      return end;
    };
    const content = s => { const d = describe(s, [], sources).replace(/^(sáng|trưa|chiều|tối|khuya|đêm|thì|thêm|còn|mua|trả|chi|hết|mất|tốn|và|với|sang|trua|chieu|toi|het)(\s+|$)/i, '').trim(); return hasWords(d) ? d : ''; };
    const first = content(q.slice(0, it[0].a)), lastText = q.slice(it[it.length - 1].b), lateDate = !!first && !ds.some(d => d.a < it[0].a) && ds.some(d => d.a >= it[it.length - 1].b);
    const ok = (s, raw) => classify(s, 'chi', []).sure || classify(s, 'thu', []).sure || !!starts(LEAD + '(?:' + VERB + '|bán|nhận|được|thu)', raw.trim(), un) || !!starts('(?:' + NUM + ')\\s+(?:' + COUNT + ')\\s+(?!nữa|thôi|rồi)\\p{L}{2,}', raw.trim(), un);
    const cutAt = [0];
    if (!first && content(lastText)) { // "35k ăn sáng 29k cà phê"
      for (let i = 0; i + 1 < it.length; i++) { cutAt.push(it[i + 1].a); const s = content(q.slice(it[i].b, it[i + 1].a)); if (!ok(s, q.slice(it[i].b, it[i + 1].a))) { mark(it[i], 'split'); mark(it[i + 1], 'split'); } }
    } else for (let i = 0; i + 1 < it.length; i++) {
      const c = tail(it[i].b), r = q.slice(c, it[i + 1].a), s = content(r); cutAt.push(c);
      if (!s || !ok(s, r) || !i && !first) { mark(it[i], 'split'); mark(it[i + 1], 'split'); }
    }
    return it.map((x, i) => {
      const a = cutAt[i], b = i + 1 < it.length ? cutAt[i + 1] : p.length, mv = c => ({ ...c, a: c.a - a, b: c.b - a });
      return { ...x, a: x.a - a, b: x.b - a, cuts: x.cuts.map(mv), t: p.slice(a, b), q: q.slice(a, b), ds: ds.filter(d => d.a >= a && d.b <= b).map(mv) };
    });
  }

  // Lỗi nghe nhầm hay gặp; giữ nguyên độ dài chuỗi
  const fixes = s => s.normalize('NFC').replace(/rưởi/gi, 'rưỡi').replace(/(tuần|tháng) rồi(?![\p{L}])/giu, '$1 trước').replace(/tiền mặc(?![\p{L}])/giu, 'tiền mặt').replace(/(^|[^\p{L}])mỳ(?![\p{L}])/giu, '$1mì').replace(/đổ săng/gi, 'đổ xăng')
    .replace(/(\d\s?)cũ(?=\s+(?:rưỡi|\d|thẻ|tiền|bằng|qua|từ|momo|ví)|\s*$|\s*[,.])/gi, '$1củ').replace(/(\d{2,3}\s?)ca(?=\s+(?:thẻ|tiền mặt|bằng|qua|từ|momo|ví)|\s*$|\s*[,.])/gi, '$1k ');

  // Máy nghe nhầm tên ngân hàng: "em ét bi", "mờ ét bê" ra "MB". Chỉ sửa khi đứng sau "thẻ, bằng, qua…"
  // và chỉ về một thẻ mà người dùng ĐANG CÓ; nếu họ có cả MB thì "MB" vẫn là MB.
  const HEAR = {
    msb: 'mb|m b|ms|m s|mbs|nsb|msp|mspi|ms b|m s b|ms bank|em et bi|em et be|em et b|mo et be|mo et bo|mo et bi|mo sot be|mo so bo|mo so be|met be|et bi|em es bi|em xi bi|maritime|hang hai',
    mb: 'm b|em bi|em be|mo be|mo bo|mbi|quan doi', vib: 'v i b|vi bi|vip|vbi|vb|bib|vai bi|vi ai bi|ve i be|vo i bo|vo i be|vi be|viber|quoc te',
    hsbc: 'hsb|hbc|hsc|hsbcc|hs bc|h s b c|sbc|et bi xi|hat et be xe|hat et bi xi|hat sot be xe|ho so bo co|hong kong', acb: 'a c b|acp|abc|a xe be|a xi bi|ay xi bi|a co bo|a chau',
    ocb: 'o c b|ocp|o xe be|o xi bi|phuong dong', shb: 's h b|shp|et hat be|so ho bo', scb: 's c b|et xe be', uob: 'u o b|uop|u o be|iu o bi', bidv: 'b i d v|bi ai di vi|be i de ve|bidi|bivi|bidb', tpbank: 'tp|t p|tb bank|te pe bank|ti pi bank|tien phong',
    vpbank: 'vp|v p|vi pi bank|ve pe bank|vb bank|bp bank|thinh vuong', hdbank: 'hd|h d|hat de bank', vietcombank: 'vcb|viet com|viet com banh|viet com ban|vietcom|ngoai thuong', vietinbank: 'viet tin|vietin|viet tin ban|viet in bank|cong thuong', techcombank: 'tcb|tech|techcom|tech com|tet com bank|tech com ban|tek com bank|tac com bank|ky thuong',
    sacombank: 'sacom|sa com|xa com bank|xacombank|sai com bank|sac com bank|sa com ban|sai gon thuong tin', shinhan: 'shin han|sin han|xin han|sinhan', agribank: 'agri|a gri bank|acri bank|nong nghiep', eximbank: 'exim|e xim bank|ech xim bank', seabank: 'sea|xi bank|si bank', momo: 'mo mo|mo mo mo|mom mo|momoo|mono|mua mo', zalopay: 'zalo|gia lo pay|da lo pay|za lo pay', shopeepay: 'shopee pay|sop pi pay|shopee bay',
  };
  const HEAR2 = { uniq: 'unique|unik|u nic|iu nic|yu nic|u nich|u ni|iu ni|unic|unit|you need|u nit', o2: 'o hai|o 2|ohai|oh 2|o to', mdigi: 'm digi|em digi|em di gi|m di gi|em di di|mo digi|mo di gi|mdg|em digital|m digital|digi', online: 'on lai|onl|on line|onlai', max: 'mac|mak|mach|mark|mat card', cashback: 'cash back|cat back|ket bach|cach bach|cash bach|cashbag|kest bach', evo: 'e vo|i vo|ivo', stepup: 'step up|tep up|stap up', everyday: 'every day|e ri day', digi: 'di gi|digital' };
  const LEADS = 'the tin dung|the ghi no|the|bang|qua|quet|tu|tai khoan|ngan hang|vi|vao|sang|\\d{1,3}(?:[.,]\\d{3})+|(?:\\d+|[a-z]+)\\s+(?:nghin|ngan|trieu)|\\d+\\s?(?:k|tr)';
  function hear(text, sources) {
    const firsts = new Set(sources.filter(s => s.kind !== 'mat').map(s => toks(s.name)[0]).filter(Boolean)), seconds = new Set(sources.flatMap(s => s.kind === 'mat' ? [] : toks(s.name).slice(1))), alias = new Set(sources.flatMap(aliases));
    const swap = (lead, wrong, right) => {
      const alt = wrong.split('|').filter(w => !firsts.has(w) && !firsts.has(w.replace(/ /g, '')) && !alias.has(w)).sort((a, b) => b.length - a.length).map(w => w.split(' ').join('\\s+')).join('|'); if (!alt) return;
      const re = new RegExp('((?:^|[^a-z0-9])(?:' + lead + ')\\s+)(' + alt + ')(?![a-z0-9])');
      for (let m, n = 0; n++ < 8 && (m = re.exec(strip(text)));) { const a = m.index + m[1].length; text = text.slice(0, a) + right + text.slice(a + m[2].length); }
    };
    text = text.normalize('NFC');
    for (const k in HEAR) if (firsts.has(k)) swap(LEADS, HEAR[k], k.length <= 5 && k !== 'momo' ? k.toUpperCase() : k);
    const after = [...firsts].map(esc).join('|');
    for (const k in HEAR2) if (seconds.has(k)) swap('the|the\\s+tin\\s+dung' + (after ? '|' + after : ''), HEAR2[k], k);
    return text;
  }
  // Cụm đứng sau chữ "thẻ" ở cuối khoản: để biết người nói CÓ nêu thẻ dù sổ chưa nhận ra ("thẻ ăn uống")
  const NOTCARD = /^(dien thoai|cao|game|nap|nho|xe|thanh vien|bao hiem|tap|gym|sim|data|can cuoc|sinh vien|thu vien|qua tang|bhyt)(?![a-z0-9])/;
  function cardSaid(text) {
    const t = strip(text), g = /(^|[^a-z0-9])the(?![a-z0-9])\s*/g; let m, r = null;
    while ((m = g.exec(t))) { const rest = text.slice(m.index + m[0].length).split(/[,.;]/)[0].trim(), at = m.index + m[1].length; if (!NOTCARD.test(strip(rest)) && !/\d{4}|\d\s*(k|tr|nghin|trieu)/.test(strip(rest)) && rest.split(/\s+/).length <= 4) r = { a: at, b: text.length, name: rest }; }
    return r;
  }

  // items: { type, amount, date, said, src, to, cand, cat, desc } và khi chưa chắc: ask: true, why: 'amount' | 'split' | 'type' | 'date' | 'fx'
  function parse(text, sources, today, rules) {
    today = today || new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const live = sources.filter(s => !s.hidden), clean = hear(fixes(text).trim(), live), un = noMarks(clean);
    const parts = []; let carry = '', lost = false;
    const look = p => { const q = dates(p, today).reduce(blank, p); return { q, am: amounts(q, live) }; };
    for (const p of clean.split(un ? /[;\n]+|,(?!\d)|\.\s+|\s+(?:va|roi|xong)\s+(?!qua|nay)/i : /[;\n]+|,(?!\d)|\.\s+|\s+(?:và|rồi|xong)\s+/i)) {
      if (!p.trim()) continue;
      const { q, am } = look(p), last = parts[parts.length - 1];
      if (am.length) {
        const pre = q.slice(0, am[0].a), role = last && pre.trim().split(/\s+/).length <= 5 && roleOf(pre, un);
        if (role && role !== 'odd' || role === 'odd' && /thối|thừa|trả trước|nợ|thoi|thua|tra truoc/i.test(pre)) parts[parts.length - 1] = last + ', ' + p.trim(); // "…600k, mình trả 200k"
        else { parts.push((carry + ' ' + p).trim()); carry = ''; }
      } else if (last) {
        // vế sau kể thêm một món khác mà không có số tiền
        const c = classify(describe(p, [], live), 'chi', []); if (c.sure && starts(LEAD + '(?:' + VERB + ')', p.trim(), un) && classify(describe(last, [], live), 'chi', []).cat !== c.cat) lost = true;
        parts[parts.length - 1] += ', ' + p.trim();
      } else carry += ' ' + p.trim() + ',';
    }
    if (!parts.length) return { items: [], ai: !!clean, why: 'amount' };
    const segs = []; parts.forEach(p => segs.push(...segments(p, live, today)));
    if (!segs.length) return { items: [], ai: true, why: 'amount' }; // số chỉ rõ khi đứng một mình
    let ai = false;
    const tail = segs[segs.length - 1], late = tail.ds.find(d => d.a >= tail.b && !segs.some(s => s !== tail && s.ds.length)), seen = { d: late || null };
    let verb = false; const items = segs.map(g => {
      const { t, q } = g, d = g.ds.find(y => !y.ask) || g.ds[0] || null, k0 = g.cuts.reduce(blank, q), ty = typeOf(k0, live), type = ty.type;
      if (d) seen.d = d;
      const when = d || seen.d, x = { type, amount: g.fx ? 0 : g.v, date: when ? when.date : iso(today), said: t.trim(), src: '', to: '', cand: [] };
      const ask = why => { x.ask = true; x.why = x.why || why; };
      if (g.fx) { x.fx = true; x.raw = g.raw; }
      if (g.ask) ask(g.why);
      if (ty.ask && !(ty.soft && verb)) ask('type'); // "mua cam 20k, nho 30k": theo động từ của khoản trước
      verb = type === 'chi' && !ty.ask && !!starts(LEAD + '(?:mua|ăn|uống|đi chợ|trả tiền|đóng)', t, un) || verb && !!ty.soft;
      if (when && when.ask) ask('date');
      const s = strip(k0), rut = /(^| )rut( |$)/.test(s);
      if (type === 'chuyen') {
        const [a, b] = splitTransfer(k0); let f = findSource(a, live), g2 = findSource(b, live);
        if (ty.at > 0 && srcSpans(k0.slice(0, ty.at), live).length) { f = findSource(k0.slice(0, ty.at), live); g2 = findSource(k0.slice(ty.at), live); } // "lấy từ A trả thẻ B"
        else if (rut && !/ (sang|vao) /.test(s)) { g2 = findSource('tien mat', live); f = findSource((a || s).replace(/tien mat/g, ' '), live); }
        else if (!a) { // "trả thẻ acb one 3 triệu techcombank": tên đầu là nơi nhận, tên sau là nơi lấy tiền
          const sp = srcSpans(k0, live).sort((p, q) => p.a - q.a), e = sp.length ? sp.filter(y => y.a === sp[0].a).sort((p, q) => q.b - p.b)[0].b : 0;
          if (e && sp.some(y => y.a >= e)) { g2 = findSource(s.slice(0, e), live); f = findSource(s.slice(e), live); }
          else if (/tien mat/.test(s) && e) { g2 = findSource(s.replace(/tien mat/g, ' '), live); f = findSource('tien mat', live); }
        }
        x.src = f.id || ''; x.cand = f.cand || []; x.to = g2.id || ''; if (x.src && x.src === x.to) { x.to = ''; ask('type'); }
      } else {
        const f = findSource(k0, live), c = cardSaid(k0); x.src = f.id || ''; x.cand = f.cand || [];
        // có nêu thẻ mà không nhận ra: để trống cho người dùng chọn, không mượn nguồn của khoản khác
        if (!x.src && !x.cand.length && c) { x.cand = live.filter(y => y.kind === 'the').map(y => y.id); if (c.name) x.heard = c.name; g.cuts.push({ a: c.a, b: c.b }); }
      }
      const cuts = [...g.cuts, ...g.ds], name = describe(t, cuts, live), bareT = srcSpans(k0, live).reduce(blank, k0);
      let k = classify(name || t, type, rules); if (!k.sure) { const k2 = classify(bareT, type, rules); if (k2.sure) k = k2; }
      x.cat = k.cat;
      x.desc = type === 'chuyen' ? (rut ? 'Rút tiền' : /(^| )(tra|thanh toan|dong|tat toan) /.test(s) ? 'Trả thẻ' : /(^| )(nap|nop|gui|bo) /.test(s) ? 'Nạp tiền' : 'Chuyển tiền') : name || x.cat;
      // số trần ("50") đi với đồ điện tử, cỡ giày áo: dễ là tên máy, cỡ
      if (g.bare && (x.cat === 'Điện tử, công nghệ' || x.cat === 'Quần áo, làm đẹp' && g.v <= 50000)) ask('amount');
      if (!k.sure) ai = true;
      return x;
    });
    // khoản không nêu nguồn: lấy nguồn của khoản sau gần nhất, rồi khoản trước
    const own = items.map(x => x.type !== 'chuyen' && (x.src || x.cand.length) ? x : null);
    items.forEach((x, i) => { if (x.type === 'chuyen' || own[i]) return; const y = own.slice(i + 1).find(Boolean) || own.slice(0, i).reverse().find(Boolean); if (y) { x.src = y.src; x.cand = [...y.cand]; } });
    // "bán pate 300k hạt mèo 200k": khoản sau có thể cũng là tiền bán
    items.forEach((x, i) => { if (i && x.type === 'chi' && items[i - 1].type === 'thu' && starts('bán', items[i - 1].said, un) && !starts(LEAD + '(?:' + VERB + ')', x.said, un)) { x.ask = true; x.why = x.why || 'type'; } });
    if (lost) { const x = items[items.length - 1]; x.ask = true; x.why = x.why || 'split'; }
    if (items.some(x => x.ask)) ai = true;
    return { items, ai };
  }

  // ---------- câu nhóm (chia tiền, quỹ chung): chỉ gọi khi đang mở một nhóm; không phải câu nhóm thì trả null ----------
  // Kết quả: { loai:'chi', amount, desc, cat, date, said, by, ids, cach, nhap, tu?, src, cand, n?, ask?, why? }
  //        | { loai:'tra', by, den, amount, tu?, desc, date, said, src, cand } | { loai:'gop', gop:[{by, amount}], date, said, src, cand }
  //        | { loai:'giao', den, said } | { loai:'them', names:[tên] }
  const SELFW = 'toi|minh|tui|tao|em';
  function nhom(text, grp, sources, today, rules) {
    if (!grp || !Array.isArray(grp.tv) || !grp.tv.length) return null;
    let raw = fixes(String(text || '')).trim(); if (!raw) return null;
    let u = strip(raw); if (u.length !== raw.length) raw = u;
    u = u.replace(/(?<![a-z0-9])moi(?=\s+(?:nguoi|ban|thanh vien)(?![a-z0-9]))/g, (w, i) => /^mỗi$/i.test(raw.slice(i, i + 3)) ? 'mxi' : w); // "mỗi người" (từng người) khác "mọi người" (cả nhóm)
    const live = (sources || []).filter(s => !s.hidden), tv = grp.tv, me = tv.find(t => t.toi) || {}, act = tv.filter(t => !t.roi), quy = !!grp.quy, giu = grp.giu || me.id;
    const tday = today || new Date(), names = tv.filter(t => !t.toi).map(t => [strip(String(t.ten || '')).trim().replace(/\s+/g, ' '), t.id]).filter(n => n[0] && !new RegExp('^(?:' + SELFW + ')$').test(n[0])).sort((a, b) => b[0].length - a[0].length);
    const W = s => '(?<![a-z0-9])(?:' + s + ')(?![a-z0-9])', N1 = W([...names.map(n => esc(n[0]).replace(/ /g, '\\s+')), SELFW].join('|'));
    const LIST = N1 + '(?:\\s*(?:,|\\bva\\b|\\bvoi\\b|\\bcung\\b|\\bvoi lai\\b)?\\s*' + N1 + ')*';
    const idOf = s => { s = strip(s).trim().replace(/\s+/g, ' '); if (new RegExp('^(?:' + SELFW + ')$').test(s)) return me.id || ''; const n = names.find(n => n[0] === s); return n ? n[1] : ''; };
    const idsIn = s => { const out = []; for (const m of s.matchAll(new RegExp(N1, 'g'))) { const id = idOf(m[0]); if (id && !out.includes(id)) out.push(id); } return out; };
    const cuts = [], cut = (a, b) => cuts.push([a, b]), rx = (r, f) => new RegExp(r, f).exec(u);
    const rest = () => cuts.reduce((s, [a, b]) => s.slice(0, a) + ' '.repeat(b - a) + s.slice(b), raw);
    const am = amounts(dates(raw, tday).reduce(blank, raw), live);
    const info = () => { // phần còn lại của câu (bỏ chữ của nhóm): số tiền, mô tả, ngày, nguồn
      const r = rest(), P = parse(r, live, tday, rules).items, x = P.find(x => x.amount) || P[0] || null, f = findSource(r, live);
      return { x, src: x ? x.src || x.to || f.id || '' : f.id || '', cand: x && x.cand && x.cand.length ? x.cand : f.cand || [], date: x ? x.date : iso(tday) };
    };
    let m;
    // thêm người
    if (!am.length && (m = rx('^\\s*them\\s+(?:nguoi\\s+|thanh vien\\s+|ban\\s+)?(.+)$'))) {
      const at = m.index + m[0].length - m[1].length, L = raw.slice(at).split(/\s*,\s*|\s+(?:và|va|với|voi)\s+/i).map(s => s.trim().replace(/[.!]+$/, '')).filter(s => s && s.length <= 40);
      return L.length ? { loai: 'them', names: L } : null;
    }
    // đổi người giữ quỹ
    if (quy && !am.length && ((m = rx('(?:ban giao|giao|chuyen|doi|dua)\\s+(?:lai\\s+)?(?:quy|nguoi giu quy|viec giu quy)\\s+(?:lai\\s+)?(?:cho|sang|qua|thanh)\\s+(' + N1 + ')')) || (m = rx('(' + N1 + ')\\s+(?:se\\s+)?(?:giu|cam)\\s+quy')))) {
      const den = idOf(m[1]); return den ? { loai: 'giao', den, said: raw } : null;
    }
    // kiểm quỹ: "kiểm quỹ còn 85 nghìn", "đếm quỹ được 85k" → { loai:'kiem', dem }
    if (quy && am.length === 1 && rx(W('kiem quy|dem quy|dem lai quy|kiem lai quy|quy thuc te|quy dem duoc|quy con thuc'))) return { loai: 'kiem', dem: am[0].v, date: info().date, said: raw, ...(am[0].ask ? { ask: true, why: 'amount' } : {}) };
    // thu vào quỹ: "thu vào quỹ 200 nghìn bán đồ cũ", "hoàn cọc 500k vào quỹ" → chia đều thành viên chưa rời (chốt C.6)
    if (quy && am.length && !rx(W('gop|dong|nop|dong gop|gop them|dong them')) && (m = rx(W('thu vao quy|nhan vao quy|bo vao quy|cho vao quy|dua vao quy|cong vao quy|vao quy|quy nhan|quy thu')))) {
      cut(m.index, m.index + m[0].length); const r = info(), x = r.x, a = am[0], ids = act.map(t => t.id);
      return { loai: 'thu', tu: 'quy', amount: a.v, desc: x && x.desc && x.desc !== x.cat ? x.desc : 'Thu vào quỹ', cat: '', date: r.date, said: raw, by: giu, ids, cach: 'deu', nhap: {}, src: r.src, cand: r.cand, ...(a.ask ? { ask: true, why: 'amount' } : {}) };
    }
    if (!quy && rx(W('gop|dong|nop')) && rx(W('quy'))) return null; // câu góp quỹ ở nhóm không có quỹ: không phải câu nhóm
    const GOP = W('gop|dong|nop') + '(?:\\s+(?:them|quy|vao quy|tien quy|lai|truoc))*';
    const NN = names.length ? W(names.map(n => esc(n[0]).replace(/ /g, '\\s+')).join('|')) : '(?!)', HALF = '(' + NN + '|' + W('toi|minh') + ')\\s+(?:chi\\s+)?(?:tinh\\s+|an\\s+)?(?:nua|mot nua)\\s+(?:phan|suat)(?![a-z0-9])', KIDS = W('tre em|tre con|con nit|cac chau|cac be|tre nho|em be|con nho') + '\\s+(?:chi\\s+)?(?:tinh\\s+|an\\s+)?(?:nua|mot nua)\\s+(?:phan|suat)(?![a-z0-9])';
    const GROUP = rx(W('chia|share|hun|ca nhom|moi nguoi|tat ca moi nguoi|ung cho|con lai')) || rx(N1 + '\\s+(?:\\d+(?:[.,]\\d+)?|mot|hai|ba|bon|nam)\\s+phan') || rx(HALF) || rx(KIDS);
    // góp quỹ
    if (quy && am.length && rx(GOP) && !GROUP || quy && am.length && rx(W('moi nguoi|mxi nguoi|ca nhom|tat ca') + '\\s+(?:\\S+\\s+){0,2}?' + W('gop|dong|nop')) || quy && am.length && rx(W('gop|dong|nop') + '\\s+(?:\\S+\\s+){0,3}?' + W('moi nguoi|mxi nguoi|ca nhom|moi thanh vien|mxi thanh vien|moi ban|mxi ban'))) {
      const okGop = rx(W('quy')) || rx(N1 + '\\s+(?:(?:da|vua|moi)\\s+)?' + W('gop|dong|nop')) || rx(W('moi nguoi|mxi nguoi|ca nhom|tat ca|moi thanh vien|mxi thanh vien'));
      if (okGop) {
        const all = rx(W('moi nguoi|mxi nguoi|ca nhom|tat ca|moi thanh vien|mxi thanh vien|moi ban|mxi ban')), out = [], am = []; // từng vế: "A góp 100, B góp 50"
        let at = 0; for (const sp of [...u.matchAll(/\s*(?:,|;|\s(?:va|roi)\s)\s*/g), { index: u.length, 0: '' }]) { const seg = raw.slice(at, sp.index); for (const a of amounts(dates(seg, tday).reduce(blank, seg), live)) am.push({ ...a, a: a.a + at, b: a.b + at }); at = sp.index + sp[0].length; }
        if (all && am.length === 1) for (const t of act) out.push({ by: t.id, amount: am[0].v });
        else am.forEach((a, i) => { const seg = u.slice(i ? am[i - 1].b : 0, a.a), L = idsIn(seg); out.push({ by: L.length ? L[L.length - 1] : i ? '' : me.id, amount: a.v }); });
        if (out.some(o => !o.by)) return null;
        for (const a of am) cut(a.a, a.b);
        const r = info(), ask = am.some(a => a.ask);
        return { loai: 'gop', gop: out, date: r.date, said: raw, src: r.src, cand: r.cand, ...(ask ? { ask: true, why: 'amount' } : {}) };
      }
    }
    // trả lại, chuyển cho nhau, hoàn quỹ
    if (am.length && !GROUP) {
      let by = '', den = '', tu = '';
      if (quy && rx(W('quy')) && (m = rx('(?:tra lai|hoan lai|hoan|tra|rut|chuyen lai|gui lai)\\s+(?:cho\\s+)?(' + N1 + ')'))) { by = giu; den = idOf(m[1]); tu = 'quy'; cut(m.index, m.index + m[0].length); const q = rx('(?:(?:tu|bang|lay)\\s+(?:tien\\s+)?quy|quy\\s+(?:tra|hoan))'); if (q) cut(q.index, q.index + q[0].length); }
      else if ((m = rx('(' + N1 + ')\\s+(?:da\\s+|vua\\s+)?(tra lai|tra|chuyen lai|chuyen khoan|chuyen|gui lai|gui|hoan lai|hoan)\\s+(?:lai\\s+)?(?:(?:cho|lai cho)\\s+)?(' + N1 + ')?')) && (/lai/.test(m[2]) || m[3])) { by = idOf(m[1]); den = m[3] ? idOf(m[3]) : by === me.id ? '' : me.id; cut(m.index, m.index + m[0].length); }
      else if ((m = rx('^\\s*(?:da\\s+|vua\\s+)?(?:tra lai|tra|chuyen lai|chuyen khoan cho|chuyen cho|chuyen|gui lai|gui|hoan lai|hoan)\\s+(?:lai\\s+)?(?:cho\\s+)?(' + N1 + ')'))) { by = me.id; den = idOf(m[1]); cut(m.index, m.index + m[0].length); }
      if (by && den && by !== den) {
        const r = info(), a = am[0], ask = !!a.ask;
        return { loai: 'tra', by, den, amount: a.v, ...(tu ? { tu } : {}), date: r.date, said: raw, src: r.src, cand: r.cand, ...(ask ? { ask: true, why: 'amount' } : {}) };
      }
    }
    // khoản chi nhóm
    const fundW = rx('(?:(?:chi|lay|dung|xai|tra|bang|tu|rut)\\s+(?:tu\\s+)?(?:tien\\s+)?quy(?:\\s+(?:tra|chi|ra))?|(?<![a-z])quy\\s+(?:tra|chi|bao|thanh toan))');
    const payM = rx('(' + N1 + ')\\s+(?:da\\s+|vua\\s+)?(?:tu\\s+)?(?:tra|chi|bao|thanh toan|ung)(?!\\s+lai)(?![a-z0-9])');
    const ungM = rx('(?:(' + N1 + ')\\s+)?ung\\s+(?:truoc\\s+)?(?:cho\\s+)?(' + LIST + ')');
    const tuiM = rx(W('tien tui|tui rieng|tien rieng|tu tra|tu bo tien'));
    const choM = rx('(?<![a-z0-9])(?:cho|danh cho)\\s+(' + LIST + ')(?![a-z0-9])');
    const ids0 = choM ? idsIn(choM[1]) : [];
    const trig = GROUP || fundW && quy || payM && idOf(payM[1]) !== me.id || ids0.some(i => i !== me.id) || ungM;
    if (!trig || !am.length) return null;
    let by = me.id, tu = '';
    if (fundW && quy) { tu = 'quy'; by = giu; cut(fundW.index, fundW.index + fundW[0].length); }
    else if (ungM) { by = ungM[1] ? idOf(ungM[1]) : me.id; }
    else if (payM) { by = idOf(payM[1]) || me.id; cut(payM.index, payM.index + payM[0].length); }
    else if (tuiM) by = me.id;
    else if (quy) { tu = 'quy'; by = giu; }
    if (tuiM) cut(tuiM.index, tuiM.index + tuiM[0].length);
    // chia theo phần / theo số tiền
    const nhap = {}; let cach = 'deu', ids = [];
    for (const p of u.matchAll(new RegExp('(' + N1 + ')\\s+(\\d+(?:[.,]\\d+)?|mot|hai|ba|bon|nam|sau)\\s+phan(?![a-z0-9])', 'g'))) { const id = idOf(p[1]); if (!id) continue; nhap[id] = /\d/.test(p[2]) ? +p[2].replace(',', '.') : { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6 }[p[2]]; if (!ids.includes(id)) ids.push(id); cut(p.index, p.index + p[0].length); cach = 'phan'; }
    // "Na nửa phần", "trẻ em nửa phần": người đó 0,5; trẻ em = thành viên tên "bé/cháu/con…" hoặc có hệ số < 1. Người khác theo hệ số mặc định (tv[].he, 1)
    const half = {}; for (const p of u.matchAll(new RegExp(HALF, 'g'))) { const id = idOf(p[1]); if (id) { half[id] = .5; cut(p.index, p.index + p[0].length); } }
    let kidAsk = false; const kidM = rx(KIDS); if (kidM) { for (const t of act) { const h = +t.he; if (h > 0 && h < 1) half[t.id] = h; } if (!Object.keys(half).length) kidAsk = true; cut(kidM.index, kidM.index + kidM[0].length); } // trẻ em = thành viên có hệ số < 1; không ai thì hỏi lại
    if (Object.keys(half).length) cach = 'phan';
    let total = null;
    if (cach === 'deu') am.forEach((a, i) => { const seg = u.slice(i ? am[i - 1].b : 0, a.a), p = new RegExp('(' + N1 + ')\\s*:?\\s*$').exec(seg); const id = p && idOf(p[1]); if (id && i > 0 && !(id in nhap)) { nhap[id] = a.v; if (!ids.includes(id)) ids.push(id); cut((i ? am[i - 1].b : 0) + p.index, a.b); cach = 'tien'; } else if (total === null) total = a; });
    else total = am[0];
    const conM = rx('con lai\\s+(?:thi\\s+)?(?:chia\\s+)?(?:deu\\s+)?(?:cho\\s+)?(' + LIST + ')');
    if (conM) { for (const id of idsIn(conM[1])) if (!ids.includes(id)) ids.push(id); cut(conM.index, conM.index + conM[0].length); }
    if (ungM) { for (const id of idsIn(ungM[2])) if (!ids.includes(id)) ids.push(id); cut(ungM.index, ungM.index + ungM[0].length); }
    if (choM && !ids.length) { ids = ids0; cut(choM.index, choM.index + choM[0].length); } else if (choM && cach === 'deu') cut(choM.index, choM.index + choM[0].length);
    if (!ids.length) ids = act.map(t => t.id);
    if (cach === 'phan') for (const id of ids) if (!(id in nhap)) { const t = tv.find(t => t.id === id) || {}, h = +t.he; nhap[id] = id in half ? half[id] : t.he !== undefined && t.he !== null && t.he !== '' && h >= 0 ? h : 1; }
    const nM = rx('chia\\s+(?:deu\\s+)?(?:cho\\s+)?(\\d{1,2}|doi|hai|ba|bon|nam|sau|bay|tam|chin|muoi)(?:\\s+(?:nguoi|phan|dua))?(?![a-z0-9])'), n = nM ? /\d/.test(nM[1]) ? +nM[1] : { doi: 2, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 }[nM[1]] : 0;
    for (const r of [nM && [nM.index, nM.index + nM[0].length], rx(W('chia deu|chia|deu|ca nhom|moi nguoi|tat ca moi nguoi|share|hun'))].filter(Boolean)) cut(r.index !== undefined ? r.index : r[0], r.index !== undefined ? r.index + r[0].length : r[1]);
    if (!total && cach === 'tien') total = { v: Object.values(nhap).reduce((s, v) => s + v, 0) };
    if (!total) return null;
    // cụm "tôi trả" còn sót (chủ ngữ là mình) cũng bỏ khỏi mô tả
    const self = rx(W(SELFW) + '\\s+(?:da\\s+|vua\\s+)?(?:tra|chi|thanh toan)(?:\\s+tien)?(?![a-z0-9])'); if (self) cut(self.index, self.index + self[0].length);
    const r = info(), x = r.x, ask = !!total.ask || n && n !== ids.length || kidAsk;
    return { loai: 'chi', amount: total.v, desc: x && x.desc && x.desc !== x.cat || x && x.amount ? x.desc : (x && x.cat) || 'Khác', cat: x ? x.cat : OTHER.chi, date: r.date, said: raw, by, ids, cach, nhap: cach === 'deu' ? {} : nhap, ...(tu ? { tu } : {}), src: r.src, cand: r.cand, ...(n ? { n } : {}), ...(ask ? { ask: true, why: total.ask ? 'amount' : kidAsk && !(n && n !== ids.length) ? 'treem' : 'nguoi' } : {}) };
  }
  root.VN = { hear, cardSaid, parse, nhom, amounts, amount, findDate, findSource, catNames, catGuide, findCat, classify, ruleKey, strip, iso, OTHER };
})(typeof window === 'undefined' ? globalThis : window);
