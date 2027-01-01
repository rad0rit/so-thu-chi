{
const $ = i => document.getElementById(i), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const vnd = n => Math.round(n).toLocaleString('vi-VN').replace('-', '−'), KIND = { the: 'Thẻ tín dụng', tk: 'Tài khoản', vi: 'Ví điện tử', mat: 'Tiền mặt' };
const today = () => VN.iso(new Date()), monthName = m => m.slice(5) + '/' + m.slice(0, 4);
// all: mọi khoản; txs: khoản của tháng đang xem; flt: bộ lọc của màn Giao dịch (see: chỉ việc cần xem, ở mọi tháng)
const FREE = { type: '', src: '', cat: '', see: '' };
let ym = today().slice(0, 7), seen = ym, srcs = [], all = [], txs = [], rules = [], flt = { ...FREE }, view = 'home', cardId = '', edit = null, editS = null, undo = null, tt, busy = false;

// ----- lưu trữ: mọi thứ nằm trong localStorage, chỉ đọc và ghi qua read() và commit() -----
// tx, src, rule: [[id, dữ liệu], …]; del: [['tx/<id>', giờ xóa], …]. upd là giờ sửa gần nhất.
// grp: nhóm chia tiền · gx: khoản của nhóm (dấu xóa 'grp/<id>', 'gx/<id>')
const PRE = 'sothuchi.', KEYS = ['tx', 'src', 'rule', 'del', 'grp', 'gx', 'gnk', 'ts'], PART = { tx: 'giao dịch', src: 'nguồn tiền', rule: 'danh mục đã học', del: 'dấu đã xóa', grp: 'nhóm chia tiền', gx: 'khoản của nhóm', gnk: 'nhật ký nhóm', ts: 'tích sản' }; // gnk: nhật ký thay đổi khoản nhóm · ts: tích sản (vàng, sau này chứng chỉ quỹ), dấu xóa 'ts/<id>'
// BAN_SO: phiên bản bản sao và gói đồng bộ (v6: thêm ts). Mọi chỗ xuất bản sao dựng từ KEYS, không viết tay danh sách khóa nữa.
const BAN_SO = 6, dump = m => Object.fromEntries(KEYS.map(k => [k, [...m[k]]]));
const CASH = ['tien-mat', { name: 'Tiền mặt', kind: 'mat', alias: '', order: 0, upd: -1 }];
const empty = () => ({ ...Object.fromEntries(KEYS.map(k => [k, new Map()])), src: new Map([CASH]), lock: '' });
let mem = empty(), trouble = '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const isFull = e => !!e && (/quota/i.test(e.name || '') || e.code === 22 || e.code === 1014);
const why = e => isFull(e) ? 'Máy hết chỗ lưu nên chưa lưu được gì. Hãy lưu bản sao rồi xóa bớt khoản cũ.'
  : e && e.name === 'SecurityError' ? 'Chưa lưu được vì trình duyệt đang chặn lưu dữ liệu.'
  : e && e.code === 'hong' ? 'Chưa lưu được vì dữ liệu cũ đang hỏng. Xem cảnh báo ở đầu trang.'
  : e && e.code === 'ngay' ? 'Còn khoản chưa có ngày, bạn chọn ngày trước khi lưu.'
  : e && e.code === 'doi' ? 'Khoản này đã thay đổi sau đó nên không hoàn tác nữa.' : 'Chưa lưu được, bạn thử lại nhé.';
const fail = e => toast(why(e));

// Chuỗi không đọc được: cất nguyên sang khóa riêng trước, rồi mới dọn chỗ cũ. Phần còn đọc được thì giữ lại.
function setAside(k, s, good) {
  const main = PRE + k, key = main + '.hong-' + Date.now(), rest = () => good.length ? localStorage.setItem(main, JSON.stringify(good)) : localStorage.removeItem(main);
  try { localStorage.setItem(key, s); rest(); } catch (e) {
    localStorage.removeItem(key); if (!isFull(e)) throw e;
    localStorage.removeItem(main); // không đủ chỗ cho hai bản: chuyển chỗ thay vì chép
    try { localStorage.setItem(key, s); rest(); } catch (e2) { localStorage.removeItem(key); localStorage.setItem(main, s); return false; }
  }
  return true;
}
function read() {
  const m = { lock: '' };
  for (const k of KEYS) {
    const s = localStorage.getItem(PRE + k); let a = [];
    if (s) {
      let ok = false;
      try { const j = JSON.parse(s); if (Array.isArray(j)) { a = j.filter(e => Array.isArray(e) && typeof e[0] === 'string' && (k === 'del' ? typeof e[1] === 'number' : e[1] && typeof e[1] === 'object')); ok = a.length === j.length; } } catch (e) { }
      if (!ok && !setAside(k, s, a)) m.lock = k;
    }
    m[k] = new Map(a);
  }
  if (!m.src.size) m.src.set(...CASH);
  return m;
}
// Đọc lại kho, sửa, rồi ghi: được hết hoặc không gì cả. Trả về danh sách thay đổi để hoàn tác.
function commit(fn) {
  const m = read(); if (m.lock) { mem = m; warn(); throw { code: 'hong' }; }
  const was = {}; for (const k of KEYS) was[k] = new Map(m[k]);
  fn(m);
  const ch = [], jobs = [];
  for (const k of KEYS) {
    const n = ch.length; for (const id of new Set([...was[k].keys(), ...m[k].keys()])) if (was[k].get(id) !== m[k].get(id)) ch.push([k, id, was[k].get(id), m[k].get(id)]);
    if (ch.length > n) jobs.push({ key: PRE + k, old: localStorage.getItem(PRE + k), s: JSON.stringify([...m[k]]) });
  }
  const grow = j => j.s.length - (j.old || '').length, done = []; jobs.sort((a, b) => grow(a) - grow(b));
  try { for (const j of jobs) { localStorage.setItem(j.key, j.s); done.push(j); } } catch (e) {
    for (const j of done.reverse()) j.old === null ? localStorage.removeItem(j.key) : localStorage.setItem(j.key, j.old);
    throw e;
  }
  mem = m; warn(); pull(); window.LUU && LUU.ghi(); dbBao(); return ch;
}
// Báo cho đồng bộ nhiều máy (dong-bo.js) là sổ vừa đổi; không báo khi chính nó đang đổ dữ liệu từ mạng vào
let dbNhan = 0;
function dbBao() { const D = window.DongBo, f = D && (D.daGhi || D.daDoi); if (!dbNhan && typeof f === 'function') try { f(); } catch (e) { }
}
// Giờ ghi vào upd/dấu xóa: đã đăng nhập đồng bộ thì dùng giờ đã bù theo máy chủ (DongBo.gio), để máy có đồng hồ sai không "thắng" lần sửa thật
const gio = () => { const D = window.DongBo; return D && typeof D.gio === 'function' ? D.gio() : Date.now(); };
function put(m, k, id, d) { const x = k + '/' + id; m[k].set(id, { ...d, upd: Math.max(gio(), (m.del.get(x) || 0) + 1, (+(m[k].get(id) || {}).upd || 0) + 1) }); m.del.delete(x); }
function rm(m, k, id) { if (m[k].delete(id)) m.del.set(k + '/' + id, gio()); }
// Hoàn tác cũng là một lần sửa. raw: trả lại đúng như trước (dùng khi bỏ một lần nạp bản sao).
function revert(ch, raw) {
  commit(m => {
    let n = 0;
    for (const [k, id, b, a] of ch) {
      if (!raw && k === 'del') continue;
      if (JSON.stringify(m[k].get(id)) !== JSON.stringify(a)) continue;
      n++; if (!raw) b ? put(m, k, id, b) : rm(m, k, id); else b === undefined ? m[k].delete(id) : m[k].set(id, b);
    }
    if (!n) throw { code: 'doi' };
  });
}
const back = (ch, raw) => () => { try { revert(ch, raw); } catch (e) { fail(e); } };
const str = v => v === undefined || v === null ? '' : String(v);
function pull() {
  srcs = [...mem.src].map(([id, d]) => ({ ...d, id, name: str(d.name), alias: str(d.alias) }));
  rules = [...mem.rule].map(([id, d]) => ({ ...d, id, key: str(d.key) }));
  all = [...mem.tx].map(([id, d]) => { const n = +d.amount; return { ...d, id, amount: Number.isFinite(n) ? n : 0, desc: str(d.desc), said: str(d.said), cat: str(d.cat), date: str(d.date), cand: Array.isArray(d.cand) ? d.cand : [], ym: /^\d{4}-\d\d$/.test(d.ym) ? d.ym : str(d.date).slice(0, 7) }; });
  txs = all.filter(t => t.ym === ym);
  draw();
}
// Mở trang, quay lại trang, hoặc thẻ khác vừa ghi
function refresh() {
  try { mem = read(); trouble = ''; } catch (e) { trouble = 'block'; }
  const now = today().slice(0, 7); if (now !== seen) { seen = ym = now; }
  warn(); pull();
}

// ----- cảnh báo về kho: nằm riêng một chỗ, không bị dòng hướng dẫn nào ghi đè -----
const badKeys = () => { const a = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sothuchi\.[a-z]+\.hong-\d+$/.test(k)) a.push(k); } return a.sort(); };
const known = () => { try { const a = JSON.parse(localStorage.getItem(PRE + 'hong-da-xem') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
function warn() {
  let t = '', keys = [];
  if (trouble === 'block') t = 'Trình duyệt đang chặn lưu dữ liệu (có thể do chế độ ẩn danh). Mở trang ở chế độ thường để dùng.';
  else try {
    const k = known(); keys = badKeys().filter(x => !k.includes(x));
    const names = [...new Set(keys.map(x => PART[x.split('.')[1]]))].join(', ');
    if (mem.lock) t = `Không đọc được phần ${PART[mem.lock]} đã lưu, và máy hết chỗ để cất riêng. Sổ tạm khóa ghi để không đè lên dữ liệu cũ. Hãy tải dữ liệu gốc về.`;
    else if (names) t = `Phần ${names} đã lưu trên máy này bị hỏng, không đọc được hết. Bản gốc đã được cất riêng, chưa bị xóa. Hãy tải dữ liệu gốc về, rồi nạp bản sao gần nhất.`;
  } catch (e) { }
  $('warn').hidden = !t; if ($('warnT').textContent !== t) $('warnT').textContent = t;
  $('warnB').hidden = trouble === 'block'; $('warnX').hidden = !!mem.lock;
}
$('warnD').onclick = async () => { const o = {}; for (const k of badKeys()) o[k] = localStorage.getItem(k); if (mem.lock) o[PRE + mem.lock] = localStorage.getItem(PRE + mem.lock); await give('so-thu-chi-du-lieu-goc-' + today() + '.json', 'application/json', JSON.stringify(o)); };
$('warnR').onclick = () => $('rsF').click();
$('warnX').onclick = () => { try { localStorage.setItem(PRE + 'hong-da-xem', JSON.stringify(badKeys())); warn(); } catch (e) { fail(e); } };

// ----- biểu tượng: một bộ nét 1.8 tự vẽ trên lưới 24 -----
const IC = {
  left: 'M14.5 5.5 8 12l6.5 6.5', right: 'M9.5 5.5 16 12l-6.5 6.5', plus: 'M12 5v14M5 12h14', close: 'M6.5 6.5l11 11M17.5 6.5l-11 11', check: 'M5 12.5 10 17.5 19.5 7', down: 'M6 9.5l6 6 6-6',
  search: 'M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6ZM15.8 15.8 20.5 20.5', home: 'M4 10.8 12 4l8 6.8V19a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 19ZM9.5 20v-5.5h5V20', list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  card: 'M5.4 5.5h13.2A2.4 2.4 0 0 1 21 7.9v8.2a2.4 2.4 0 0 1-2.4 2.4H5.4A2.4 2.4 0 0 1 3 16.1V7.9a2.4 2.4 0 0 1 2.4-2.4ZM3 10h18M6.8 14.8h3.4', gear: 'M5 7.5h8M17.5 7.5H19M5 16.5h1.5M11 16.5h8M15.2 9.8a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6ZM8.8 18.8a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z',
  mic: 'M12 14.5a3.3 3.3 0 0 0 3.3-3.3V6.3a3.3 3.3 0 0 0-6.6 0v4.9a3.3 3.3 0 0 0 3.3 3.3ZM5.8 11a6.2 6.2 0 0 0 12.4 0M12 17.3v3.5', keys: 'M5 6.5h14A2 2 0 0 1 21 8.500v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 10.300h.01M10.400 10.300h.01M13.700 10.300h.01M17 10.300h.01M8.500 14h7',
  camera: 'M4.800 7.500h2.700L9.200 5h5.600l1.700 2.500h2.700A1.800 1.800 0 0 1 21 9.300v8a1.800 1.800 0 0 1-1.800 1.800H4.800A1.800 1.800 0 0 1 3 17.300v-8a1.800 1.800 0 0 1 1.800-1.800ZM12 16.200a3.400 3.400 0 1 0 0-6.800 3.400 3.400 0 0 0 0 6.800Z',
  photo: 'M5.500 4.500h13A1.500 1.500 0 0 1 20 6v12a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18V6a1.500 1.500 0 0 1 1.500-1.500ZM4.300 16.500 9 11.800l3.800 3.800 2.200-2.200 4.700 4.300M15.300 9h.01', import: 'M12 3.800v10.400M8 10.500l4 4 4-4M4 15.500V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.500',
  save: 'M12 14.500V4M8 7.700l4-4 4 4M4 15.500V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.500', restore: 'M4.500 5v5h5M5 10a7.500 7.500 0 1 1-.4 4.200', sheet: 'M6.500 3.500h7.800L19 8.200V19a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19V5a1.500 1.500 0 0 1 1.500-1.500ZM14 3.800v4.700h4.700M8.500 12.500h7M8.500 16h7', lock: 'M7 10.500h10a1.500 1.500 0 0 1 1.500 1.500v6.500A1.500 1.500 0 0 1 17 20H7a1.500 1.500 0 0 1-1.500-1.500V12A1.500 1.500 0 0 1 7 10.500ZM8.500 10.300V7.500a3.500 3.500 0 0 1 7 0v2.800',
  coins: 'M9 10c3.3 0 6-1.300 6-3s-2.700-3-6-3-6 1.300-6 3 2.700 3 6 3ZM3 7v4c0 1.700 2.700 3 6 3s6-1.300 6-3V7M3 11v4c0 1.700 2.700 3 6 3 1.100 0 2.100-.1 3-.4M15 13c3.300 0 6 1.300 6 3s-2.700 3-6 3-6-1.300-6-3 2.700-3 6-3ZM21 16v3c0 1.700-2.700 3-6 3s-6-1.300-6-3v-3',
  users: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM3 19.500c.6-3.300 3-5.300 6-5.300s5.400 2 6 5.300M16 4.300a3.300 3.300 0 0 1 0 6.400M18 14.500c1.700.7 2.800 2.400 3.200 5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.5 12h17M12 3c2.400 2.500 3.600 5.500 3.600 9s-1.200 6.500-3.600 9M12 3c-2.400 2.500-3.600 5.500-3.600 9s1.200 6.500 3.600 9',
  trash: 'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12a1.300 1.300 0 0 0 1.300 1.200h6.800a1.300 1.300 0 0 0 1.300-1.200l.8-12M10.200 11v5.500M13.800 11v5.500', alert: 'M12 8v5M12 16.200h.01M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17Z', bank: 'M4 9.500 12 4.500l8 5ZM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16', cash: 'M4 6.500h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM12 14.400a2.400 2.400 0 1 0 0-4.800 2.400 2.400 0 0 0 0 4.800ZM6.300 12h.01M17.700 12h.01', wallet: 'M18 7.500V6a1.500 1.500 0 0 0-1.500-1.500H6A2 2 0 0 0 4 6.500V17a2.500 2.500 0 0 0 2.500 2.500h12A1.500 1.500 0 0 0 20 18V9a1.500 1.500 0 0 0-1.500-1.500H6M16 13.500h.01',
};
// Danh mục: [màu theo vòng sắc độ, nét vẽ]
const CAT = {
  'Ăn uống': [45, 'M5.500 3.500v5a2.800 2.800 0 0 0 5.600 0v-5M8.300 3.500v17M17.500 13.500V3.500c-2.300 1-3.700 3.800-3.700 7v3ZM17.500 13.500v7'],
  'Siêu thị, đi chợ': [145, 'M3.500 10h17l-1.700 8.300a1.800 1.800 0 0 1-1.800 1.500H7a1.800 1.800 0 0 1-1.800-1.500ZM7.800 10l3-5.500M16.200 10l-3-5.500M9.800 13.500v3M14.200 13.500v3'],
  'Đi lại': [235, 'M5.800 19.500a2.800 2.800 0 1 0 0-5.600 2.800 2.800 0 0 0 0 5.600ZM18.200 19.500a2.800 2.800 0 1 0 0-5.600 2.800 2.800 0 0 0 0 5.600ZM8.600 16.700h4.900c0-3 1.500-4.500 3.500-5.200L15 5h-2.800M3.500 10.500h6.300l2.300 3.300'],
  'Du lịch': [210, 'M10.300 13.700 3.800 11.600l1.500-1.700 6.800.2 3.800-4c1.100-1.200 2.900-1.800 3.700-1 .8.800.2 2.600-1 3.700l-4 3.800.2 6.800-1.700 1.500ZM10.300 13.700l-3.500 3.500'],
  'Giải trí': [310, 'M4.500 6.500h15A1 1 0 0 1 20.500 7.500v2.400a2.200 2.200 0 0 0 0 4.200v2.400a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-2.400a2.200 2.200 0 0 0 0-4.200V7.500a1 1 0 0 1 1-1ZM14 9v.01M14 12v.01M14 15v.01'],
  'Điện tử, công nghệ': [265, 'M8.500 3h7A1.800 1.800 0 0 1 17.300 4.800v14.400a1.800 1.800 0 0 1-1.800 1.800h-7a1.800 1.800 0 0 1-1.800-1.800V4.800A1.800 1.800 0 0 1 8.500 3ZM10.800 18h2.400'],
  'Quần áo, làm đẹp': [350, 'M8.700 4.500 3.500 7l1.300 4.500 2.700-.6v8.600h9v-8.600l2.700.6L20.500 7l-5.200-2.500a3.400 3.400 0 0 1-6.600 0Z'],
  'Nhà cửa, hóa đơn': [75, 'M13.300 3 5.500 13.300h5.200L9.800 21l8.700-11h-5.800Z'],
  'Sức khỏe': [20, 'M12 20S4 15.300 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15.300 12 20 12 20ZM12 9.800v4.800M9.600 12.200h4.800'],
  'Gia đình, quà tặng': [5, 'M4 9h16v3.500H4ZM5.500 12.500h13V20h-13ZM12 9v11M12 9C9 9 7.200 7.800 7.200 6.200S10.800 3.500 12 9c1.200-5.500 4.800-4.400 4.800-2.800S15 9 12 9Z'],
  'Học tập, công việc': [190, 'M12 6.800C10.300 5.300 7.500 4.800 3.800 5v13c3.700-.2 6.500.3 8.200 1.800 1.700-1.500 4.500-2 8.200-1.800V5c-3.700-.2-6.500.3-8.200 1.800ZM12 6.800v13'],
  'Thú cưng': [60, 'M12 12.200c-2.700 0-5 2.700-5 4.900 0 1.600 1.200 2.400 2.500 2.200 1-.1 1.600-.5 2.500-.5s1.500.4 2.500.5c1.300.2 2.500-.6 2.500-2.200 0-2.200-2.300-4.900-5-4.900ZM9 8.300a1.500 2 0 1 0 0-4 1.500 2 0 0 0 0 4ZM15 8.300a1.500 2 0 1 0 0-4 1.500 2 0 0 0 0 4ZM4.800 12.700a1.400 1.800 0 1 0 0-3.600 1.400 1.800 0 0 0 0 3.600ZM19.200 12.700a1.400 1.800 0 1 0 0-3.600 1.400 1.800 0 0 0 0 3.600Z'],
  'Kinh doanh': [165, 'M5 11.500V20h14v-8.500M3.500 8.800 5.300 4h13.400l1.800 4.800a2.800 2.800 0 0 1-5.600 0 2.900 2.900 0 0 1-5.800 0 2.800 2.800 0 0 1-5.600 0ZM10 20v-4.500h4V20'],
  'Tích sản, đầu tư': [90, 'M4 18.500 9.500 13l3.500 3 7-8.500M15.500 7H20v4.500'],
  'Phí, thuế, bảo hiểm': [280, 'M12 3.500 5 6v5.500c0 4.300 2.800 7.200 7 9 4.200-1.800 7-4.700 7-9V6ZM9 12l2.200 2.200L15.200 10'],
  'Mua sắm khác': [330, 'M6 8h12l1 10.700a1.500 1.500 0 0 1-1.500 1.600h-11A1.500 1.500 0 0 1 5 18.700ZM8.800 10.500V7a3.200 3.200 0 0 1 6.400 0v3.500'],
  'Khác': [-1, 'M4 5.500A1.500 1.500 0 0 1 5.500 4h6l8.300 8.300a1.500 1.500 0 0 1 0 2.100l-5.400 5.400a1.500 1.500 0 0 1-2.100 0L4 11.500ZM8.300 8.300h.01'],
  'Lương, thưởng': [155, 'M5.500 8h13A1.500 1.500 0 0 1 20 9.500V18a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18V9.500A1.500 1.500 0 0 1 5.500 8ZM9 7.800V6a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 6v1.800M4 13h16M12 12v2.200'],
  'Bán tích sản': [130, 'M4 5.500 9.500 11l3.500-3 7 8.500M15.500 17H20v-4.500'],
  'Hoàn tiền': [175, 'M8.500 5 4.500 9l4 4M4.800 9H14a5.300 5.300 0 0 1 0 10.600H9'],
  'Cho thuê': [80, 'M8 19.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM11 12.700l8.500-8.200M16 7.800l2.500 2.500M13.500 10.300l1.700 1.700'],
  'Lãi, đầu tư': [130, 'M4 18.500 9.500 13l3.500 3 7-8.500M15.500 7H20v4.500'], 'Quà, được cho': [5, ''], 'Thu khác': [155, 'M12 4v12M7 11.500l5 5 5-5M5 20h14'], 'Chuyển tiền': [-1, 'M4 8.500h15M15.500 5l3.500 3.500-3.500 3.500M20 15.500H5M8.500 12 5 15.500 8.500 19'],
};
CAT['Quà, được cho'][1] = CAT['Gia đình, quà tặng'][1];
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, ic = n => svg(IC[n]);
const tint = c => { const h = (CAT[c] || CAT['Khác'])[0]; return h < 0 ? '--k:0' : '--h:' + h; };
const catIc = c => `<i class="cat" style="${tint(c)}">${svg((CAT[c] || CAT['Khác'])[1])}</i>`;
$$('[data-ic]').forEach(e => e.innerHTML = ic(e.dataset.ic) + e.innerHTML);

// Màu thẻ theo màu quen thuộc của ngân hàng, đủ tối để chữ trắng đọc rõ. Không dùng logo.
const PAINT = { Vietcombank: '0d7a43 05442a', VietinBank: '0c5c9c 07305a', BIDV: '0b6e69 063b3f', Agribank: '98233a 4b0e20', Techcombank: 'bf2030 5e0d18', VPBank: '0b8050 064237', MB: '2746b8 12205f', ACB: '1659b4 0a2c66', Sacombank: '1767ad 0b3464', VIB: 'b9540f 5f2309', TPBank: '6d3397 331650', MSB: 'bd4318 611a0c', HDBank: 'b3222b 5a1030', SHB: 'b4560c 5e2708', OCB: '0f7843 07402f', Liobank: '4a3fb0 221c5e', SeABank: 'b02534 4f1020', Eximbank: '1463a5 083257', LPBank: 'a65a10 532a0b', 'Nam A Bank': '1c6aa5 0c3557', PVcomBank: '2a5ea8 142c55', BVBank: '1a5fae 0c2f5c', Timo: '6a35a8 2f1653', KienlongBank: 'b34a17 5c2110', ABBANK: '13786f 083d40', NCB: '1f57a6 0d2a55', HSBC: 'a81d29 33161b', UOB: '1c4587 0b1f42', 'Standard Chartered': '0f6f8f 0a3360', Shinhan: '1a55b5 0b2862', Woori: '1373a8 09385b', 'Public Bank': 'a8232b 4b1016', CIMB: '9d1f28 450d12', 'FE CREDIT': '177a45 0a3f2a', 'Home Credit': 'b5232f 560f18', Cake: 'b42c6c 571234', Vikki: 'a83a1c 501a10', 'LOTTE Finance': 'a82631 4d1018', MoMo: 'a3296e 4f1038', ZaloPay: '1763b5 0a2f60', VNPay: '1a5aa0 0b2a54', ShopeePay: 'b8481b 5c200d', 'Viettel Money': 'b0263a 520f1c' };
const PLAINC = { the: '3d4a58 1b222b', tk: '35576b 172a36', vi: '5a4a78 281f3a', mat: '4d6650 22332a' };
const squash = t => VN.strip(t).replace(/[^a-z0-9+]+/g, ' ').trim();
let BANKS = null;
function bankOf(name) {
  BANKS = BANKS || [...new Set([...(window.CARDS || []).map(b => b.bank), ...(window.WALLETS || [])])].map(n => [squash(n), n]).sort((a, b) => b[0].length - a[0].length);
  const q = squash(name) + ' ', b = BANKS.find(b => q.startsWith(b[0] + ' ')) || BANKS.find(b => b[0].length > 2 && (' ' + q).includes(' ' + b[0] + ' ')); return b ? b[1] : '';
}
function cardFace(s, big) {
  const b = bankOf(s.name), [a, z] = (PAINT[b] || PLAINC[s.kind] || PLAINC.the).split(' '), lead = b && squash(s.name).startsWith(squash(b) + ' ') && s.name.slice(0, b.length).toLowerCase() === b.toLowerCase();
  const mine = txs.filter(x => x.src === s.id), n = sum(mine, 'chi') - tot(mine, isBack), old = !big && s.kind !== 'mat' && !s.im && lastIn(s.id), top = lead ? b : s.name, sub = lead ? s.name.slice(b.length).trim() : s.kind === 'the' ? '' : b && squash(b) !== squash(s.name) ? b : KIND[s.kind] === s.name ? '' : KIND[s.kind];
  return `<${big ? 'div' : 'button type="button"'} class="bc${big ? ' xl' : ''}" style="--a:#${a};--z:#${z}" data-card="${E(s.id)}"><span class="bt"><b>${E(top)}</b><i>${s.kind === 'the' ? '<svg class="chipg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 6h13A1.500 1.500 0 0 1 20 7.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 16.500v-9A1.500 1.500 0 0 1 5.500 6ZM4 10h5v4H4M20 10h-5v4h5M9 6v12M15 6v12"/></svg>' : ic({ tk: 'bank', vi: 'wallet', mat: 'cash' }[s.kind] || 'card')}</i></span><span class="bs">${E(sub)}</span><span class="ba"><small>Chi ${mShort(ym).toLowerCase()}</small><b class="n">${signed(n)}</b>${old && old.days > 7 ? `<em>${old.days} ngày chưa nhập</em>` : ''}</span></${big ? 'div' : 'button'}>`;
}

// ----- hiển thị -----
const sn = id => (srcs.find(s => s.id === id) || {}).name || '';
const live = () => srcs.filter(s => !s.hidden).sort((a, b) => (a.order || 0) - (b.order || 0));
const realDate = s => { if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return VN.iso(d); };
const dayName = d => { if (!realDate(d)) return 'Ngày không rõ: ' + d; const x = new Date(d + 'T00:00'), n = d === today() ? 'Hôm nay' : d === ago(1) ? 'Hôm qua' : ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][x.getDay()]; return n + ', ' + x.getDate() + '/' + (x.getMonth() + 1) + (d.slice(0, 4) === today().slice(0, 4) ? '' : '/' + d.slice(0, 4)); };
const mShort = m => 'Tháng ' + +m.slice(5) + (m.slice(0, 4) === today().slice(0, 4) ? '' : '/' + m.slice(0, 4));
const addM = (m, n) => { const [y, k] = m.split('-').map(Number); return VN.iso(new Date(y, k - 1 + n, 1)).slice(0, 7); };
const sum = (a, t) => a.reduce((n, x) => n + (x.type === t ? x.amount : 0), 0);
const byNew = (a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0);
// Chi thật = chi trừ tiền được hoàn, không gồm tích sản (vàng, quỹ). Chỉ là cách cộng, không đổi khoản nào trong sổ.
const INV = 'Tích sản, đầu tư', BACK = 'Hoàn tiền', isBack = x => x.type === 'thu' && x.cat === BACK, isInv = x => x.type === 'chi' && x.cat === INV;
// own: phần của tôi (chi chia nhóm có phan → phan; khoản cũ → amount). Số quẹt thật vẫn ở amount cho thẻ, sao kê, ưu đãi
// thu nhóm (đợt 3): khoản thu có phan thì "Thu" chỉ cộng phần của tôi, amount vẫn là số thật vào tài khoản
const own = x => x.type === 'thu' ? (x.nhom && Number.isSafeInteger(x.phan) ? x.phan : x.amount) : window.Chia ? Chia.mine(x) : x.type === 'chi' && Number.isSafeInteger(x.phan) ? x.phan : x.amount, sumOwn = a => a.reduce((n, x) => n + (x.type === 'chi' ? own(x) : 0), 0), sumThu = a => a.reduce((n, x) => n + (x.type === 'thu' ? own(x) : 0), 0);
const net = x => isBack(x) ? -x.amount : x.type === 'chi' && !isInv(x) ? own(x) : 0, tot = (a, f) => a.reduce((n, x) => n + (f(x) ? x.amount : 0), 0);
// Thu dùng chung (ts-so.js: window.isThu): không gồm Hoàn tiền và "Bán tích sản". Bán tích sản trừ vào ô Tích sản (số ròng mua − bán).
// thuOf giữ đúng cách cộng cũ (sumThu − hoàn) cho sổ không có Bán tích sản, để số cũ không đổi một đồng.
const SELL = 'Bán tích sản', isSell = x => x.type === 'thu' && x.cat === SELL, isThuX = x => (typeof window.isThu === 'function' ? window.isThu : y => y.type === 'thu' && y.cat !== BACK && y.cat !== SELL)(x);
const thuOf = a => a.reduce((n, x) => n + (isThuX(x) ? own(x) : isBack(x) ? own(x) - x.amount : 0), 0);
const signed = n => (n < 0 ? '−' : '') + vnd(Math.abs(n));
let byId = new Map(), byOf = null; const twinOf = x => { if (byOf !== all) { byOf = all; byId = new Map(all.map(t => [t.id, t])); } const w = x.nghi && byId.get(x.nghi); return w && w.type === x.type && w.amount === x.amount && (!sn(x.src) || w.src === x.src) ? w : undefined; };
// Khoản đang chờ hoàn tự đóng khi thẻ đó có khoản vào cùng số tiền, từ ngày mua trở đi
let choOf = null, choDone = new Map();
function backOf(x) {
  if (choOf !== all) { choOf = all; choDone = new Map(); const used = new Set(), ins = all.filter(t => t.type === 'thu' && (t.cat === BACK || t.cat === VN.OTHER.thu)), C = all.filter(t => t.cho), can = [];
    for (const c of C) { const w = squash(c.desc).split(' ').filter(w => w.length > 2); for (const t of ins) if (t.src === c.src && t.amount === c.amount && t.date >= c.date) can.push({ c, t, n: (w.some(k => squash(t.desc).includes(k)) ? 0 : 1e5) + (new Date(t.date) - new Date(c.date)) / DAY }); }
    for (const k of can.sort((a, b) => a.n - b.n)) if (!choDone.has(k.c.id) && !used.has(k.t.id)) { used.add(k.t.id); choDone.set(k.c.id, k.t); } }
  return choDone.get(x.id);
}
const todo = { cho: x => !!x.cho && !backOf(x), src: x => !sn(x.src) && x.type !== 'chuyen' && !x.no, xem: x => !!x.xem, trung: x => !!twinOf(x) };
// ----- sổ đủ chưa: bản sao và lần nhập gần nhất của từng thẻ -----
const DAY = 864e5, bkAt = () => { try { return +localStorage.getItem(PRE + 'bk') || 0; } catch (e) { return 0; } };
function unsaved() { const t = bkAt(), a = all.filter(x => (x.upd || x.at || 0) > t), n = a.length, old = a.reduce((m, x) => Math.min(m, x.upd || x.at || 0), Date.now()); return n >= 30 || n && Date.now() - old >= 7 * DAY ? n : 0; }
function nhapRead() { try { const o = JSON.parse(localStorage.getItem(PRE + 'nhap') || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } } // lần nhập không có khoản mới
function nhapWrite(o) { try { localStorage.setItem(PRE + 'nhap', JSON.stringify(o)); dbBao(); } catch (e) { } }
function lastIn(id) {
  let luc = 0, den = ''; for (const l of lots()) for (const x of l.rows) if (x.type === 'chuyen' ? l.src === id && l.rows.every(y => y.type === 'chuyen') : x.src === id) { luc = Math.max(luc, l.at); if (x.date > den) den = x.date; }
  if (!luc) return null; const k = +nhapRead()[id]; if (k <= Date.now()) luc = Math.max(luc, k);
  return { luc, den, days: Math.round((new Date(today() + 'T00:00') - new Date(VN.iso(new Date(luc)) + 'T00:00')) / DAY) };
}
const stale = () => live().filter(s => s.kind !== 'mat' && !s.im).map(s => ({ s, ...lastIn(s.id) })).filter(x => x.days > 7).sort((a, b) => b.days - a.days);
const searching = () => view === 'tx' && $('q').value.trim();
function shown() {
  const q = VN.strip($('q').value.trim()), f = flt;
  return (q || f.see ? all : txs).filter(t => (!f.see || todo[f.see](t)) && (!f.type || (f.type === 'nhom' ? !!t.nhom : t.type === f.type)) && (!f.src || t.src === f.src || t.to === f.src) && (!f.cat || (f.cat === 'Online' ? t.type === 'chi' && THE.online(t) : t.cat === f.cat)) && (!q || (t.hay = t.hay || VN.strip([t.desc, t.cat, sn(t.src), sn(t.to), t.said, vnd(t.amount)].join(' '))).includes(q))).sort(byNew);
}
const amt = x => `<b class="n amt ${E(x.type)}">${x.type === 'thu' ? '+' : ''}${vnd(x.amount)}</b>`;
// at: thẻ đang xem, khi đó dòng phụ ghi danh mục thay vì tên thẻ
// Khoản sổ liên kết nhóm, có tên nhóm đứng đầu: "Lẩu · MSB · phần bạn 300.000", "Lẩu · Nợ nhóm · Nam trả", "Lẩu · Lan trả · vào VCB",
// quỹ: "Quỹ · Tiền mặt · phần bạn 40.000", "A góp quỹ · vào Tiền mặt", "Góp quỹ cho A · từ VCB", "Giao quỹ cho A", "Hoàn quỹ cho A"
function grpSub(x, sub) {
  const i = window.NhomSo && mem.grp && mem.gx ? NhomSo.info(x, mem.grp, mem.gx) : null, on = (w, s) => sn(s) ? ` · ${w} ${E(sn(s))}` : '', by = E(i && i.by || 'Bạn nhóm'), den = E(i && i.den || 'bạn nhóm');
  let s = sub;
  if (x.type === 'chuyen') {
    const vao = i && i.role === 'vao', ra = i && i.role === 'ra';
    if (i && i.loai === 'thu') s = 'Thu vào quỹ' + on('vào', x.to);
    else if (i && i.loai === 'gop') s = vao ? by + ' góp quỹ' + on('vào', x.to) : 'Góp quỹ cho ' + den + on('từ', x.src);
    else if (i && i.giao) s = vao ? 'Nhận quỹ từ ' + by + on('vào', x.to) : 'Giao quỹ cho ' + den + on('từ', x.src);
    else if (i && i.tu === 'quy') s = vao ? 'Hoàn quỹ từ ' + by + on('vào', x.to) : 'Hoàn quỹ cho ' + den + on('từ', x.src);
    else s = vao ? by + ' trả' + on('vào', x.to) : ra ? 'Trả ' + den + on('từ', x.src) : !x.src && sn(x.to) ? E(x.desc) + on('vào', x.to) : sub;
  } else if (x.type === 'thu' && (x.nhom || x.no)) {
    if (x.no) s = 'Được chia · ' + by + ' nhận';
    else if (Number.isSafeInteger(x.phan) && x.phan !== x.amount) s += ` · phần bạn <span class="n">${vnd(x.phan)}</span>`;
  } else if (x.type === 'chi') {
    if (x.no) s = 'Nợ nhóm' + (i ? ' · ' + (i.tu === 'quy' ? 'quỹ' : by) + ' trả' : '');
    else { if (i && i.tu === 'quy') s = 'Quỹ · ' + s; if (Number.isSafeInteger(x.phan) && x.phan !== x.amount) s += ` · phần bạn <span class="n">${vnd(x.phan)}</span>`; }
  }
  return i && i.nhom ? E(i.nhom) + ' · ' + s : s;
}
function row(x, at) {
  let sub = x.type === 'chuyen' ? `${E(sn(x.src) || 'Chưa rõ')} sang ${E(sn(x.to) || 'chưa rõ')}` : at ? E(x.cat) : sn(x.src) ? E(sn(x.src)) : '<em>Chưa rõ nguồn</em>';
  if (x.nhom || x.no) sub = grpSub(x, sub);
  let h = `<button type="button" class="tx" data-id="${E(x.id)}">${catIc(x.cat)}<span class="t"><b>${E(x.desc)}</b><small>${x.xem ? '<em>Cần xem lại</em>, ' : ''}${x.cho ? backOf(x) ? `Đã hoàn ${E(dm(backOf(x).date))}, ` : '<em>Chờ hoàn tiền</em>, ' : ''}${x.gop ? `Góp ${x.gop} kỳ, ` : ''}${sub}</small></span>${amt(x)}</button>`;
  if (x.xem && flt.see === 'xem' && view === 'tx') h += `<div class="ask"><button type="button" class="pill" data-ok="${E(x.id)}">Đúng rồi</button><button type="button" class="pill" data-id="${E(x.id)}">Sửa</button></div>`;
  if (todo.src(x)) { const cd = live().filter(s => x.cand.includes(s.id)), o = cd.length ? cd : live(); h += `<div class="ask"><span>${x.type === 'thu' ? 'Vào đâu?' : 'Trả bằng?'}</span>${o.map(s => `<button type="button" class="pill" data-pick="${E(x.id)}" data-s="${E(s.id)}">${E(s.name)}</button>`).join('')}</div>`; }
  if (todo.cho(x) && flt.see === 'cho' && view === 'tx') h += `<div class="ask"><button type="button" class="pill" data-nocho="${E(x.id)}">Không chờ nữa</button></div>`;
  const w = twinOf(x); if (w) h += `<div class="twin"><p>Giống “${E(w.desc)}” ngày ${E(dm(w.date))} đã nhập từ thẻ. Có phải cùng một khoản?</p><button type="button" class="pill" data-one="${E(x.id)}">Cùng một khoản</button><button type="button" class="pill" data-two="${E(x.id)}">Hai khoản khác nhau</button></div>`;
  return `<div class="item">${h}</div>`;
}
// Danh sách dài vẽ dần theo từng cụm ngày, cuộn tới đâu vẽ tới đó
const watch = window.IntersectionObserver ? new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.grow && e.target.grow()), { rootMargin: '900px' }) : null;
function fill(el, rows, at, key) {
  const want = el.key === key ? Math.max(60, el.n || 0) : 60; el.key = key; el.n = 0; el.innerHTML = '';
  const days = new Map(); for (const r of rows) days.has(r.date) ? days.get(r.date).push(r) : days.set(r.date, [r]);
  const q = [...days], put1 = n => { let h = ''; while (q.length && n > 0) { const [d, a] = q.shift(), c = sumOwn(a), t = sumThu(a); h += `<section class="day"><h3><span>${E(dayName(d))}</span><span class="n">${c ? vnd(c) : t ? '+' + vnd(t) : ''}</span></h3><div class="group">${a.map(r => row(r, at)).join('')}</div></section>`; n -= a.length; el.n += a.length; } return h; };
  el.innerHTML = put1(want); if (!q.length) return;
  const m = document.createElement('div'); m.className = 'more'; el.append(m);
  m.grow = () => { m.insertAdjacentHTML('beforebegin', put1(80)); if (!q.length) { watch && watch.unobserve(m); m.remove(); } else if (watch) { watch.unobserve(m); watch.observe(m); } };
  if (watch) watch.observe(m); else while (q.length) m.grow();
}

function curve(a, b, n) { // đường cộng dồn của tháng này (đậm) và tháng trước (chấm)
  a = a.map(v => Math.max(0, v)); b = b.map(v => Math.max(0, v)); const top = Math.max(0, ...a, ...b); if (!top) return '';
  const p = v => v.map((y, i) => `${(i / (n - 1) * 100).toFixed(2)},${(38 - y / top * 36).toFixed(2)}`).join(' '), e = a.length - 1;
  return `<div class="curve" aria-hidden="true"><svg viewBox="0 0 100 40" preserveAspectRatio="none">${b.length ? `<polyline class="was" points="${p(b)}"/>` : ''}${e > 0 ? `<polygon points="0,40 ${p(a)} ${(e / (n - 1) * 100).toFixed(2)},40"/><polyline points="${p(a)}"/>` : ''}</svg>${a.length ? `<i style="left:${e / (n - 1) * 100}%;top:${(38 - a[e] / top * 36) / 40 * 100}%"></i>` : ''}</div>`;
}
function drawHome() {
  const now = today(), cur = ym === now.slice(0, 7), pm = addM(ym, -1), prev = all.filter(t => t.ym === pm && net(t)), c = txs.reduce((n, x) => n + net(x), 0), hoan = tot(txs, isBack), mua = tot(txs, isInv), ban = tot(txs, isSell), inv = mua - ban, t = thuOf(txs), old = stale();
  const len = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), n = Math.max(len(ym), len(pm)), cum = (rows, upto) => { const d = Array(upto).fill(0); rows.forEach(x => { d[Math.min(+x.date.slice(8) || 1, upto) - 1] += net(x); }); let s = 0; return d.map(v => s += v); };
  const day = cur ? +now.slice(8) : len(ym), b = cum(prev, len(pm)), was = prev.length ? b[Math.min(day, b.length) - 1] : 0, nowC = cur ? txs.reduce((n, x) => n + (x.date <= now ? net(x) : 0), 0) : c, d = nowC - was, pn = mShort(pm).toLowerCase();
  const lack = cur ? old.filter(o => prev.some(x => x.src === o.s.id)) : [];
  const cmp = !prev.length || ym > now.slice(0, 7) ? '' : lack.length ? `Chưa đủ để so với ${pn}: ${lack.length > 1 ? lack.length + ' thẻ' : E(lack[0].s.name)} chưa nhập gần đây` : d === 0 ? `Bằng ${cur ? 'cùng kỳ ' : ''}${pn}` : `${d < 0 ? 'Ít hơn' : 'Nhiều hơn'} <b class="n">${vnd(Math.abs(d))}đ</b> so với ${cur ? 'cùng kỳ ' : ''}${pn}`;
  $('hero').innerHTML = `<p class="lab">Đã chi${all.some(x => x.nhom) ? ' (phần của bạn)' : ''}</p><p class="num n" id="sC">${signed(c)}<small>đ</small></p>${cmp ? `<p class="cmp">${cmp}</p>` : ''}${c || prev.length ? curve(ym > now.slice(0, 7) ? [] : cum(txs, day), prev.length ? b : [], n) : ''}<div class="duo hd3${mua || ban ? ' trio' : ''}"><div><span>Thu</span><b class="n" id="sT">${vnd(t)}</b></div>${mua || ban ? `<div><span>Tích sản</span><b class="n" id="sI">${inv < 0 ? signed(inv) : vnd(inv)}</b></div>` : ''}<div><span>Còn lại</span><b class="n" id="sL">${signed(t - c - inv)}</b></div></div>`;
  if (!all.length) { $('home').innerHTML = (window.VANG && VANG.the && mem.ts.size ? VANG.the() : '') + `<h2 class="first">Bắt đầu bằng một khoản</h2><div class="group"><button type="button" class="cell" data-do="noi"><i class="tile">${ic('mic')}</i><span>Nói một câu<small>“Ăn sáng 35 nghìn tiền mặt, đổ xăng 80 nghìn”</small></span>${ic('right')}</button><button type="button" class="cell" data-do="imp"><i class="tile">${ic('import')}</i><span>Nhập giao dịch thẻ<small>Từ ảnh lịch sử giao dịch, PDF, Excel</small></span>${ic('right')}</button><button type="button" class="cell" data-do="the"><i class="tile">${ic('card')}</i><span>Thêm thẻ của bạn<small>Để sổ nhận ra khi bạn nhắc tên</small></span>${ic('right')}</button><button type="button" class="cell" data-do="rs"><i class="tile">${ic('restore')}</i><span>Nạp bản sao<small>Nếu bạn đã dùng sổ ở nơi khác</small></span>${ic('right')}</button></div>`; return; }
  const nS = all.filter(todo.src).length, nX = all.filter(todo.xem).length, nT = all.filter(todo.trung).length, nB = unsaved(), C = all.filter(todo.cho), dueL = cardsDue();
  const cell = (attr, icon, text, sub) => `<button type="button" class="cell" ${attr}><i class="tile">${ic(icon)}</i><span>${text}${sub ? `<small>${sub}</small>` : ''}</span>${ic('right')}</button>`;
  const needs = [nB ? cell('data-bk', 'save', `${nB} khoản chưa có bản sao`, 'Chạm, chọn “Lưu vào Tệp” (Save to Files), rồi iCloud Drive') : '', ...dueL.map(({ s, st }) => cell(`data-gocard="${E(s.id)}"`, 'card', `${E(s.name)}: ${dueText(st.old.days)}`, `Còn ${vnd(st.old.left)}đ ${st.old.bank === null ? 'theo sổ' : 'theo sao kê'}`)), nT ? cell('data-see="trung"', 'alert', `${nT} khoản có thể ghi trùng`) : '', nS ? cell('data-see="src"', 'card', `${nS} khoản chưa rõ nguồn tiền`) : '', nX ? cell('data-see="xem"', 'alert', `${nX} khoản nhập từ thẻ cần xem lại`) : '',
    C.length ? cell('data-see="cho"', 'restore', `${C.length} khoản chờ hoàn tiền`, `${vnd(sum(C, 'chi'))}đ, lâu nhất từ ${E(dm(C.reduce((a, x) => x.date < a ? x.date : a, '9999-12-31')))}`) : '', old.length === 1 ? cell(`data-imp="${E(old[0].s.id)}"`, 'import', `${E(old[0].s.name)}: ${old[0].days} ngày chưa nhập`, 'Khoản mới nhất ' + E(dm(old[0].den))) : old.length ? cell('data-old', 'import', `${old.length} thẻ hơn 7 ngày chưa nhập`, old.slice(0, 3).map(o => E(o.s.name)).join(', ') + (old.length > 3 ? '…' : '')) : ''].join('');
  // Báo cáo để ngay đầu Tổng quan cho dễ thấy (trước đây nằm dưới Chi theo danh mục, phải cuộn mới thấy)
  const baoBtn = `<div class="group which"><button type="button" class="cell" data-do="bao"><i class="tile">${ic('list')}</i><span>Báo cáo<small>Tháng, năm, xu hướng, nơi chi, thói quen, ngân sách</small></span>${ic('right')}</button></div>`;
  let h = baoBtn + nhomRow() + (window.VANG && VANG.the ? VANG.the() : '') + (needs ? `<div class="group need" aria-label="Cần bạn xem"><h2>Cần bạn xem</h2>${needs}</div>` : '');
  const soon = [...BAO.repeats(all, today(), lapRead()).filter(o => o.days >= -3 && o.days <= 7).map(o => `<div class="cell"><i class="tile">${ic('restore')}</i><span>${E(o.x.desc)}<small>${o.days > 0 ? `khoảng ${dm(o.next)}, còn ${o.days} ngày` : o.days === 0 ? 'khoảng hôm nay' : `thường trừ ngày ${dm(o.next)}`}${sn(o.x.src) ? ', ' + E(sn(o.x.src)) : ''}</small></span><b class="n">${o.same ? '' : '~'}${vnd(o.x.amount)}</b></div>`),
    ...BAO.yearly(live().filter(s => s.kind === 'the'), all, today()).filter(y => y.days <= 45).map(y => `<button type="button" class="cell" data-gocard="${E(y.card.id)}"><i class="tile">${ic('card')}</i><span>Phí thường niên ${E(y.card.name)}<small>${y.days ? `từ ${dm(y.ym + '-01')}, còn ${y.days} ngày` : 'trong tháng này'}. Gọi ngân hàng xin miễn trước khi bị thu</small></span>${y.n ? `<b class="n">${y.seen ? '~' : ''}${vnd(y.n)}</b>` : ic('right')}</button>`)].join('');
  if (soon && ym === now.slice(0, 7)) h += `<h2${h ? '' : ' class="first"'}>Sắp tới</h2><div class="group">${soon}</div>`;
  const g = {}; txs.forEach(x => { if (net(x) > 0) g[x.cat] = (g[x.cat] || 0) + net(x); }); // chi chia nhóm: chỉ phần của tôi
  const all0 = c + hoan, cats = Object.entries(g).sort((a, b) => b[1] - a[1]), top = cats.slice(0, 5), rest = cats.slice(5), pct = v => v / all0 < .01 ? '<1%' : Math.round(v / all0 * 100) + '%';
  h += `<h2${h ? '' : ' class="first"'} id="catH">Chi theo danh mục</h2>`;
  const extra = (hoan ? `<button type="button" class="cell cr" data-cat="${BACK}" data-t="thu">${catIc(BACK)}<span>Được hoàn lại<small>Đã trừ vào số đã chi</small></span><b class="n">−${vnd(hoan)}</b></button>` : '') + (mua ? `<button type="button" class="cell cr" data-cat="${INV}">${catIc(INV)}<span>Tích sản<small>Để riêng, không tính là chi</small></span><b class="n">${vnd(mua)}</b></button>` : '') + (ban ? `<button type="button" class="cell cr" data-cat="${SELL}" data-t="thu">${catIc(SELL)}<span>Bán tích sản<small>Đã trừ vào Tích sản, không tính là thu</small></span><b class="n">−${vnd(ban)}</b></button>` : '');
  h += cats.length || extra ? `<div class="group cats" aria-labelledby="catH">${cats.length ? `<div class="split" aria-hidden="true">${top.map(([k, v]) => `<i style="${tint(k)};flex:${v}"></i>`).join('')}${rest.length ? `<i style="--k:0;flex:${rest.reduce((n, r) => n + r[1], 0)}"></i>` : ''}</div>` : ''}${(moreCats ? cats : top).map(([k, v]) => `<button type="button" class="cell cr" data-cat="${E(k)}">${catIc(k)}<span>${E(k)}<small class="n">${pct(v)}</small></span><b class="n">${vnd(v)}</b></button>`).join('')}${rest.length ? `<button type="button" class="cell link" id="moreCats">${moreCats ? 'Thu gọn' : `Xem thêm ${rest.length} danh mục`}</button>` : ''}${extra}</div>` : `<p class="empty">${mShort(ym)} chưa có khoản chi nào.</p>`;
  const r5 = [...txs].sort(byNew).slice(0, 5);
  if (r5.length) h += `<div class="h2"><h2>Gần đây</h2><button type="button" class="more2" data-all>Xem tất cả</button></div><div class="group">${r5.map(x => row(x).replace('</small></span>', `, ${E(dayName(x.date).split(',')[x.date >= ago(1) ? 0 : 1].trim().replace(/^H/, 'h'))}</small></span>`)).join('')}</div>`;
  $('home').innerHTML = h;
}
// Một hàng dưới khối Đã chi: số dư của Tôi ở các nhóm (chạm mở tab Nhóm). Sổ không có nhóm thì không có gì
function nhomRow() {
  const t = window.NhomSo && NhomSo.tongToi ? NhomSo.tongToi(mem) : null; if (!t || !(t.cho || t.no || t.giu)) return '';
  const a = [t.cho ? `Đang cho ứng <b class="n">${vnd(t.cho)}đ</b>` : '', t.no ? `Đang nợ <b class="n">${vnd(t.no)}đ</b>` : ''].filter(Boolean).join(' · ') || 'Đã hết nợ nhóm';
  const k = t.nhom.filter(n => n.giu), sub = t.giu ? `Đang giữ quỹ ${vnd(t.giu)}đ${k.length === 1 ? ' của nhóm ' + E(k[0].ten) : ` của ${k.length} nhóm`} (tiền giữ hộ, trả lại khi kết thúc)` : '';
  return `<div class="group which gnom"><button type="button" class="cell" data-gonhom aria-label="Nhóm: ${E(String(a).replace(/<[^>]+>/g, ''))}${sub ? '. ' + sub : ''}"><i class="tile">${ic('users')}</i><span>${a}${sub ? `<small>${sub}</small>` : ''}</span>${ic('right')}</button></div>`;
}
$('home').addEventListener('click', e => { if (e.target.closest('[data-gonhom]')) { if (flt.see) flt = { ...FREE }; go('nhom', true); } });
let moreCats = false;
function drawTx() {
  const T = [['', 'Tất cả'], ['chi', 'Chi'], ['thu', 'Thu'], ['chuyen', 'Chuyển'], ...(all.some(x => x.nhom) || flt.type === 'nhom' ? [['nhom', 'Chia nhóm']] : [])], cats = [...new Set(all.map(x => x.cat))].sort((a, b) => a.localeCompare(b, 'vi')), S = [...live(), ...srcs.filter(s => s.hidden)];
  const pick = (id, name, any, o, v) => `<label class="chip sel${v ? ' on' : ''}"><span>${E(v ? (o.find(p => p[0] === v) || [])[1] || v : name)}</span>${ic('down')}<select id="${id}" aria-label="Lọc theo ${name.toLowerCase()}">${opts([['', any], ...o], v)}</select></label>`;
  const keepX = $('chips').scrollLeft;
  $('chips').innerHTML = flt.see ? `<button type="button" class="chip on" data-free>${{ src: 'Chưa rõ nguồn', xem: 'Cần xem lại', trung: 'Có thể ghi trùng', cho: 'Chờ hoàn tiền' }[flt.see]}${ic('close')}</button>${flt.see === 'xem' && all.filter(todo.xem).length > 1 ? '<button type="button" class="chip" id="okAll">Tất cả đều đúng</button>' : ''}` : `${T.map(([v, l]) => `<button type="button" class="chip${flt.type === v ? ' on' : ''}" aria-pressed="${flt.type === v}" data-type="${v}">${l}</button>`).join('')}${pick('fSrc', 'Nguồn', 'Mọi nguồn', S.map(s => [s.id, s.name]), flt.src)}${pick('fCat', 'Danh mục', 'Mọi danh mục', [['Online', 'Mua online'], ...cats.map(c => [c, c])], flt.cat)}`;
  $('chips').scrollLeft = keepX;
  const rows = shown(), q = $('q').value.trim(), on = q || flt.type || flt.src || flt.cat || flt.see, c = sumOwn(rows), hoan = tot(rows, isBack), t = thuOf(rows), ban = tot(rows, isSell);
  $('sumup').innerHTML = on && rows.length ? `<p>${rows.length} khoản${q || flt.see ? ' ở mọi tháng' : ''}${c ? `, chi <b class="n">${vnd(c)}</b>` : ''}${t ? `, thu <b class="n">${vnd(t)}</b>` : ''}${hoan ? `, hoàn <b class="n">${vnd(hoan)}</b>` : ''}${ban ? `, bán tích sản <b class="n">${vnd(ban)}</b>` : ''}</p>` : '';
  if (rows.length) return fill($('list'), rows, '', JSON.stringify([ym, flt, q]));
  $('list').innerHTML = `<div class="empty">${flt.see ? '<p>Xong hết rồi, không còn khoản nào cần xem.</p>' : on ? '<p>Không có khoản nào khớp.</p><button type="button" class="btn soft" data-free>Bỏ lọc</button>' : `<p>${mShort(ym)} chưa có giao dịch.</p><button type="button" class="btn soft" data-do="noi">Ghi khoản đầu tiên</button>`}</div>`; $('list').key = '';
}
function drawCards() {
  const L = live(), part = (t, a) => a.length ? `<h2>${t}</h2><div class="wallet">${a.map(s => cardFace(s)).join('')}</div>` : '';
  const cr = L.filter(s => s.kind === 'the'), ac = L.filter(s => s.kind === 'tk' || s.kind === 'vi'), ca = L.filter(s => s.kind === 'mat');
  $('cards').innerHTML = `<button type="button" class="btn wide" data-do="imp">${ic('import')}Nhập giao dịch thẻ</button><div class="group which"><button type="button" class="cell" data-do="chon"><i class="tile">${ic('card')}</i><span>Chọn thẻ bạn có<small>Sổ tự gắn ưu đãi theo điều khoản ngân hàng và tự cập nhật</small></span>${ic('right')}</button></div>${cr.some(s => s.uu && s.uu.length) ? `<div class="group which"><button type="button" class="cell" data-do="which"><i class="tile">${ic('card')}</i><span>Quẹt thẻ nào lợi hơn?<small>So ưu đãi còn lại của các thẻ</small></span>${ic('right')}</button></div>` : ''}${cr.length ? part('Thẻ tín dụng', cr) : `<div class="group blank"><p><b>Chưa có thẻ nào</b>Thêm thẻ để sổ nhận ra khi bạn nhắc tên, và để nhập lịch sử giao dịch của thẻ.</p><button type="button" class="btn soft" data-do="chon">Chọn thẻ bạn có</button><button type="button" class="btn quiet" data-do="the">Tự nhập tên thẻ</button></div>`}${part('Tài khoản và ví', ac)}${part('Tiền mặt', ca)}`;
}
// ----- kỳ sao kê và ưu đãi của thẻ (the.js tính) -----
const dueText = n => n > 1 ? `còn ${n} ngày đến hạn trả` : n === 1 ? 'mai là hạn trả' : n === 0 ? 'hôm nay là hạn trả' : `quá hạn trả ${-n} ngày`;
const cardsDue = () => live().filter(s => s.kind === 'the' && s.chot && s.han).map(s => ({ s, st: THE.status(s, all, today()) })).filter(({ st }) => st.old.left > 0 && st.old.days <= 7 && st.old.days >= -10).sort((a, b) => a.st.old.days - b.st.old.days);
function cycleHtml(s) {
  const t = THE.status(s, all, today());
  if (!t) return `<div class="group which"><button type="button" class="cell" data-c2="ngay"><i class="tile">${ic('alert')}</i><span>Thêm ngày sao kê và hạn trả<small>Để biết phải trả bao nhiêu, trước ngày nào</small></span>${ic('right')}</button></div>`;
  const o = t.old, has = t.n > 0 || o.bank !== null || o.paid > 0, gap = o.bank === null ? 0 : o.bank - o.book;
  return `<h2>Kỳ sao kê</h2><div class="group ky"><div class="kyt"><span>Kỳ ${dm(o.from)} đến ${dm(o.to)}, đã chốt</span>${!has ? '<b>Chưa có khoản nào trong sổ</b>' : o.left ? `<b class="n">${vnd(o.left)}<small>đ còn phải trả</small></b>` : `<b class="done">${ic('check')}${o.du ? `Thẻ đang dư ${vnd(o.du)}đ` : o.owe > 0 ? 'Đã trả đủ' : 'Không phải trả'}</b>`}`
    + (has && o.left && o.due ? `<p class="${o.days <= 7 ? 'hot' : ''}">Trả trước ${dm(o.due)}, ${dueText(o.days)}</p>` : has && o.left ? '<p>Chưa có ngày hạn trả. Chạm Sửa để thêm.</p>' : '')
    + (has ? `<p>${o.bank === null ? `Theo sổ ${vnd(o.book)}đ` : `Ngân hàng báo ${o.bank < 0 ? `thẻ dư ${vnd(-o.bank)}đ, không phải trả` : vnd(o.bank) + 'đ'}, ${!gap ? 'khớp với sổ' : `<em>sổ ${gap > 0 ? 'thiếu' : 'thừa'} ${vnd(Math.abs(gap))}đ</em>`}`}${o.paid ? `, đã trả ${vnd(o.paid)}đ` : ''}${o.extra ? `, đã trả trước ngày chốt ${vnd(o.extra)}đ${o.exSo ? ' (tính theo sổ kỳ trước)' : ''}` : ''}</p>` : '')
    + (o.maybe && o.left ? `<p>Trong kỳ có trả ${vnd(o.maybe)}đ trước ngày chốt, chưa trừ ở đây. Đối chiếu để có số đúng.</p>` : '')
    + `<div class="kyb">${o.left ? '<button type="button" class="pill" data-c2="tra">Ghi đã trả</button>' : ''}<button type="button" class="pill" data-c2="doi">${o.bank === null ? 'Đối chiếu' : 'Xem đối chiếu'}</button>${s.han ? `<a class="pill" href="lich/${String(s.han).padStart(2, '0')}.ics">Nhắc trong Lịch</a>` : ''}</div></div><div class="cell kyn"><span>Kỳ đang chạy<small>${dm(t.cur.from)} đến ${dm(t.cur.to)}${t.cur.chua && o.paid > o.owe ? `<br>Đã trả dư ${vnd(o.paid - Math.max(0, o.owe))}đ so với sổ. Sổ chưa đủ khoản kỳ trước nên chưa tính là trả trước: nhập số ngân hàng báo ở Đối chiếu để sổ trừ đúng.` : ''}${t.cur.truoc ? `<br>Đã trả trước ${vnd(t.cur.truoc)}đ, chốt kỳ sẽ trừ ra${t.cur.sum > 0 ? (t.cur.left ? `: còn ${vnd(t.cur.left)}đ` : ', đã đủ cho kỳ này') : ''}` : ''}</small></span><b class="n">${signed(t.cur.sum)}đ</b></div></div>`;
}
function gopHtml(s) {
  const L = all.filter(x => x.src === s.id && THE.isGop(x)).map(x => ({ x, g: THE.gopAt(x, s.chot || 31, THE.cycle(s.chot || 31, today()).to, THE.refOf(x, all)) })).filter(o => !o.g.done); if (!L.length) return '';
  return `<h2>Đang trả góp</h2><div class="group">${L.map(({ x, g }) => `<button type="button" class="cell" data-gtx="${E(x.id)}">${catIc(x.cat)}<span>${E(x.desc)}<small>Kỳ ${Math.max(1, g.k)}/${g.n}, mỗi kỳ ${vnd(g.base)}đ</small></span><span class="rt"><b class="n">${vnd(g.left)}</b><small>còn sau kỳ này</small></span></button>`).join('')}</div><p class="foot">Sổ tính đủ giá vào ngày mua. Số phải trả mỗi kỳ chỉ gồm phần góp của kỳ đó, chưa gồm phí trả góp.</p>`;
}
const unit = u => u.kieu === 'diem' ? ' điểm' : 'đ', perkHead = u => `${u.kieu === 'diem' ? 'Điểm' : 'Hoàn'} ${String(u.pt).replace('.', ',')}%`;
const perkWhere = u => perkWhere0(u) + (u.mcc ? ` · MCC ${u.mcc.length > 24 ? u.mcc.slice(0, 22) + '…' : u.mcc}` : '') + (u.min1 ? ` · từ ${vnd(u.min1)}đ/giao dịch` : ''), perkWhere0 = u => [...(u.cats || []), ...str(u.noi).split(',').map(s => s.trim()).filter(Boolean)].slice(0, 4).join(', ') + ((u.cats || []).length + str(u.noi).split(',').filter(s => s.trim()).length > 4 ? '…' : '') || 'Mọi chi tiêu';
function perkNote(o) {
  const u = o.u, end = dm(o.to); if (!o.live) return `Đã hết hạn ${dm(u.het)}`;
  if (o.need > 0) return `Chi thêm ${vnd(o.need)}đ trước ${end} mới đủ mức tối thiểu ${vnd(u.toi)}đ`;
  return o.full ? `Đã đạt trần tới ${end}, nên dùng thẻ khác` : o.room !== null ? `Còn chi được ${vnd(o.room)}đ nữa tới khi đạt trần, đến ${end}` : `Tính đến ${end}`;
}
// Các khoản được tính vào ưu đãi trong kỳ, mới nhất trước, để đối chiếu với sao kê. Hoàn tiền trả hàng thì trừ đi
function perkItems(o) {
  if (!o.live || !o.items || !o.items.length) return '';
  const L = o.items.slice().sort((a, b) => b.x.date.localeCompare(a.x.date)), per = o.u.kieu === 'diem' ? o.u.gia || 1 : 1, n = L.length;
  return `<details class="uuL"><summary>Xem ${n} khoản được tính kỳ này</summary>${L.map(({ x, s }) => `<button type="button" class="uuR" data-gtx="${E(x.id)}"><span>${E(dm(x.date))}</span><b>${E(x.desc || x.cat)}</b><span class="n">${s < 0 ? "−" : ""}${vnd(x.amount)}đ</span><small class="n">${s < 0 ? '−' : '+'}${vnd(Math.floor(x.amount * o.u.pt / 100 / per))}${unit(o.u)}</small></button>`).join('')}</details>`;
}
// Danh mục ưu đãi (mau-the.js): thẻ đã gắn thì ghi nguồn và ngày kiểm; thẻ cũ khớp tên thì gợi ý gắn 1 chạm
const mauL = () => window.MAU ? MAU.list(window.PERKS || [], window.CARDS || []) : [];
const dmy = d => d ? d.split('-').reverse().join('/') : '';
// Thẻ có gói hội viên / danh mục tự đăng ký (VIB Max Card...): chọn ngay trên màn thẻ, sổ đổi % và trần chung theo đó
function mauGoiHtml(s, p) {
  const g = MAU.goiOf(p, s), cd = MAU.chonDuoc(p), da = (s.mauChon || []).filter(t => cd.includes(t)); if (!g && !cd.length) return '';
  const bo = t => t.replace(/^[^:]*:\s*/, '');
  return `<h2>Gói và danh mục của thẻ</h2><div class="group">${g ? `<label class="cell row mGoi"><span>Gói hội viên<small>${g.pt}% danh mục đăng ký, trần chung ${vnd(g.tran)} ${p.uu.some(u => u.kieu === 'diem') ? 'điểm' : 'đ'}/kỳ</small></span><select data-mgoi aria-label="Gói hội viên">${p.goi.ds.map(x => `<option value="${E(x.id)}"${x.id === g.id ? ' selected' : ''}>${E(x.ten)} · ${String(x.pt).replace('.', ',')}%</option>`).join('')}</select></label>` : ''}${cd.length ? `<div class="cell mChon"><span>Danh mục đã đăng ký${p.chon.so < cd.length ? ` (chọn ${p.chon.so})` : ''}<small>${da.length ? 'Chỉ danh mục này được hoàn theo gói, còn lại tính mức ngoài danh mục' : `Chưa chọn: sổ đang tính cả ${cd.length} danh mục. Chọn đúng danh mục trên app ngân hàng để gợi ý thẻ chính xác`}</small></span><div class="chips">${cd.map(t => `<button type="button" class="chip${da.includes(t) ? ' on' : ''}" aria-pressed="${da.includes(t)}" data-mchon="${E(t)}">${E(bo(t))}</button>`).join('')}</div></div>` : ''}</div>`;
}
function mauDoi(id, doi) {
  const L = mauL(); let p = null;
  try { const ch = setCard(id, c => { p = L.find(x => x.id === c.mau); if (!p) return {}; const n = { ...c, ...doi }; return { ...doi, ...MAU.apply(n, p, false) }; }); if (p) { const g = MAU.goiOf(p, srcs.find(x => x.id === id)); toast(doi.mauGoi ? `Đã đổi sang gói ${g ? g.ten : ''}` : 'Đã lưu danh mục đã đăng ký', back(ch)); } } catch (e) { fail(e); }
}
function mauHtml(s) {
  const L = mauL(), p = s.mau && L.find(x => x.id === s.mau);
  if (p) return `<p class="foot mauF">Theo điều khoản ngân hàng, kiểm ${dmy(p.kiem)}${p.nguon ? ` · <a href="${E(p.nguon)}" target="_blank" rel="noopener">Xem điều khoản</a>` : ''} · Tự cập nhật${p.chac === false ? '. Điều khoản không ghi rõ còn hiệu lực, bạn kiểm lại giúp' : ''}${MAU.het(p, today()) ? `. Chương trình đã hết hạn ${dmy(p.hieu_luc.den)}` : ''}.${p.ghi_chu ? `<br>${E(p.ghi_chu)}` : ''}</p>`;
  const h = window.MAU && MAU.hit(s, L, window.CARDS || []);
  return h ? `<div class="group which"><button type="button" class="cell" data-do="mauc"><i class="tile">${ic('check')}</i><span>Gắn ưu đãi tự cập nhật cho thẻ này<small>Theo điều khoản ${E(h.the)}, kiểm ${dmy(h.kiem)}. Sổ tự cập nhật khi ngân hàng đổi</small></span>${ic('right')}</button></div>` : '';
}
function perkHtml(s) {
  const L = THE.perks(s, all, today());
  const mp = s.mau && window.MAU && mauL().find(x => x.id === s.mau);
  return `${mp ? mauGoiHtml(s, mp) : ''}<h2>Ưu đãi của thẻ</h2><div class="group">${L.map(o => `<button type="button" class="cell uu${o.live ? '' : ' no'}" data-uu="${E(o.u.id)}"><span><b>${perkHead(o.u)} · ${E(o.u.ten)}</b>${perkWhere(o.u) === o.u.ten ? '' : `<small>${E(perkWhere(o.u))}</small>`}${o.live ? `${o.u.tran ? `<i class="track"><i style="width:${Math.min(100, o.allGot / o.u.tran * 100)}%"></i></i>` : ''}<small class="n">Tạm tính ${vnd(o.got)}${o.u.tran ? ' / ' + vnd(o.u.tran) : ''}${unit(o.u)}${o.u.nhom && o.u.tran ? `, cả nhóm ${vnd(o.allGot)}${o.gtran ? ' / ' + vnd(o.gtran) : ''}` : ''}</small>` : ''}<small class="${o.full || o.need ? 'hot' : ''}">${E(perkNote(o))}</small></span>${ic('right')}</button>${perkItems(o)}`).join('')}<button type="button" class="cell link" data-c2="uu">${ic('plus')}Thêm ưu đãi</button></div>${mauHtml(s)}${L.length ? `<p class="foot">Số tạm tính theo sổ. Ngân hàng còn loại trừ một số giao dịch.${L.some(o => o.u.ky === 'sk' && !o.byCycle) ? ' Chưa có ngày sao kê nên đang tính theo tháng.' : ''}</p>` : ''}`;
}
function freshHtml(s) {
  const f = s.kind !== 'mat' && lastIn(s.id); if (!f) return '';
  return `<div class="fresh${f.days > 7 && !s.im ? ' old' : ''}"><p>Nhập lần cuối ${f.days > 0 ? f.days + ' ngày trước' : 'hôm nay'}, khoản mới nhất ${E(dm(f.den))}</p><button type="button" class="pill" id="imT">${s.im ? 'Bật nhắc' : 'Tắt nhắc'}</button></div>`;
}
function drawCard() {
  const s = srcs.find(s => s.id === cardId); if (!s) return go('cards');
  const rows = txs.filter(x => x.src === s.id || x.to === s.id).sort(byNew);
  $('card').innerHTML = `${cardFace(s, 1)}<div class="pair"><button type="button" class="btn" data-do="impc">${ic('import')}Nhập giao dịch thẻ</button><button type="button" class="btn soft" data-do="tayc" aria-label="Nhập tay một khoản cho thẻ này">Nhập tay</button>${s.kind === 'the' ? '<button type="button" class="btn soft" data-do="trac" aria-label="Ghi một lần thanh toán thẻ này">Thanh toán</button>' : ''}<button type="button" class="btn soft" id="edS">Sửa</button></div>${lots().some(l => l.src === s.id) ? `<button type="button" class="btn quiet lotb" data-do="lotc">Xem lại và xóa theo lần nhập</button>` : ''}${freshHtml(s)}${s.kind === 'the' ? cycleHtml(s) + gopHtml(s) + perkHtml(s) : ''}${rows.length && s.kind === 'the' ? '<h2>Giao dịch</h2>' : ''}`;
  if (rows.length) fill($('cardList'), rows, s.id, ym + s.id); else $('cardList').innerHTML = `<p class="empty">${mShort(ym)} chưa có khoản nào của ${E(s.name)}. Nhập lịch sử giao dịch để sổ tự tách thành từng khoản.</p>`;
}
function drawSet() {
  $('lotD').hidden = !lots().length;
  bkText(); const off = srcs.filter(s => s.hidden); $('offD').hidden = !off.length; $('csvT').textContent = 'Xuất CSV ' + mShort(ym).toLowerCase();
  $('offL').innerHTML = off.map(s => `<div class="cell"><span>${E(s.name)}</span><button type="button" class="pill" data-show="${E(s.id)}">Hiện lại</button></div>`).join('');
  $('ruD').hidden = !rules.length; $('ruN').textContent = `Danh mục đã học (${rules.length})`;
  $('ruL').innerHTML = [...rules].sort((a, b) => a.key.localeCompare(b.key)).map(r => `<div class="cell">${catIc(str(r.cat))}<span>${E(r.name || r.key)}<small>${E(r.cat)}</small></span><button type="button" class="pill" data-forget="${E(r.id)}" aria-label="Quên ${E(r.name || r.key)}">Xóa</button></div>`).join('');
}
const DRAW = { home: drawHome, tx: drawTx, cards: drawCards, card: drawCard, set: drawSet, nhom: () => window.NHOM && NHOM.draw(), grp: () => window.NHOM && NHOM.draw(), vang: () => window.VANG && VANG.draw() }, posY = {};
function draw() {
  if ($('dL').open) drawL();
  $$('.monT').forEach(e => e.textContent = mShort(ym));
  const far = all.some(t => t.ym > ym); $$('[data-step="1"]').forEach(b => b.disabled = ym >= today().slice(0, 7) && !far);
  DRAW[view]();
}
function go(v, top) {
  if (v !== view) { posY[view] = scrollY; $('v-' + view).hidden = true; view = v; $('v-' + v).hidden = false; } else top = true;
  $$('#tabs [data-tab]').forEach(b => { const on = b.dataset.tab === (v === 'card' ? 'cards' : v === 'grp' ? 'nhom' : v === 'vang' ? (menu().vang ? 'vang' : 'home') : v); b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  draw(); scrollTo(0, top ? 0 : posY[v] || 0);
}
// Thanh menu dưới: người dùng bật/tắt từng mục (Cài đặt → Thanh menu dưới). Chỉ lưu trên máy này, không đồng bộ, không vào bản sao
const MN = 'sothuchi.menu', MN0 = { tx: true, cards: true, nhom: true, vang: false, an: false };
function menu() { try { return { ...MN0, ...JSON.parse(localStorage.getItem(MN) || '{}') }; } catch (e) { return { ...MN0 }; } }
function applyMenu() {
  const m = menu(), nav = $('tabs'), fab = $('fab'), order = ['home', 'tx', 'cards', 'nhom', 'vang', 'set'];
  const on = order.filter(k => k === 'home' || k === 'set' || m[k]), L = Math.max(1, Math.floor(on.length / 2));
  for (const k of order) { const b = nav.querySelector(`[data-tab="${k}"]`); if (b) b.hidden = !on.includes(k); }
  on.forEach((k, i) => { if (i === L) nav.appendChild(fab); nav.appendChild(nav.querySelector(`[data-tab="${k}"]`)); }); if (L >= on.length) nav.appendChild(fab);
  nav.style.gridTemplateColumns = `repeat(${L}, 1fr) var(--fabc, 68px) repeat(${on.length - L}, 1fr)`;
  $$('#mnD [data-mn]').forEach(c => { c.checked = !!m[c.dataset.mn]; });
  if (!m.an) document.body.classList.remove('mnAn');
}
$('mnD').addEventListener('change', e => { const c = e.target.closest('[data-mn]'); if (!c) return; const m = menu(); m[c.dataset.mn] = c.checked; try { localStorage.setItem(MN, JSON.stringify(m)); } catch (er) { } applyMenu(); });
// Tự ẩn khi cuộn xuống, hiện lại khi cuộn lên hoặc tới đầu/cuối trang
{ let y0 = scrollY; addEventListener('scroll', () => { if (!menu().an) return; const y = scrollY, d = y - y0; if (Math.abs(d) < 8) return; document.body.classList.toggle('mnAn', d > 0 && y > 60 && y + innerHeight < document.documentElement.scrollHeight - 8); y0 = y; }, { passive: true }); }
applyMenu();
$('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; if (flt.see) flt = { ...FREE }; go(b.dataset.tab); };
$('fab').onclick = () => openG();
$('cardBack').onclick = () => go('cards');
document.addEventListener('click', e => {
  const b = e.target.closest('[data-step]'), d = e.target.closest('[data-do]'), c = e.target.closest('button[data-card]');
  if (b) { ym = addM(ym, +b.dataset.step); pull(); }
  if (c) { cardId = c.dataset.card; go('card', true); }
  if (d) ({ noi: () => openG(), imp: () => openI(''), impc: () => openI(cardId), trac: () => { const c = srcs.find(x => x.id === cardId), t = c && THE.status(c, all, today()), n = t ? t.old.left : 0; openTx({ id: null, type: 'chuyen', amount: n, desc: 'Thanh toán thẻ ' + (c ? c.name : ''), cat: VN.OTHER.chuyen, date: today(), src: '', to: cardId, cand: [] }, (n ? `Kỳ đã chốt còn ${vnd(n)}đ, sửa số nếu bạn trả khác. ` : (t && t.cur.left ? `Kỳ đang chạy đã chi ${vnd(t.cur.left)}đ chưa trả. ` : '') + 'Gõ số tiền bạn trả, trả trước hạn cũng được: tới ngày sao kê sổ tự trừ ra. ') + 'Chọn tài khoản bạn dùng để trả, rồi chạm Lưu.'); }, tayc: () => { const c = srcs.find(x => x.id === cardId); openTx({ id: null, type: 'chi', amount: 0, desc: '', cat: VN.OTHER.chi, date: today(), src: cardId, to: '', cand: [], said: '', autoCat: true }, 'Ghi tay một khoản' + (c ? ' của ' + c.name : '') + '.'); }, lot: () => openL(''), lotc: () => openL(cardId), which: () => openQ(), bao: () => openB(), the: () => openS(null), chon: () => openM(), mauc: () => mauLink(cardId), rs: () => $('rsF').click() })[d.dataset.do]();
});
$('home').addEventListener('click', e => {
  const c = e.target.closest('[data-cat]'), s = e.target.closest('[data-see]');
  if (e.target.closest('#moreCats')) { moreCats = !moreCats; return drawHome(); }
  if (e.target.closest('[data-bk]')) return $('bk').click();
  if (e.target.closest('[data-old]')) return go('cards', true);
  const gc = e.target.closest('[data-gocard]'); if (gc) { cardId = gc.dataset.gocard; return go('card', true); }
  const im = e.target.closest('[data-imp]'); if (im) return openI(im.dataset.imp);
  const f = c ? { type: c.dataset.t || 'chi', cat: c.dataset.cat } : s ? { see: s.dataset.see } : e.target.closest('[data-all]') ? {} : null;
  if (f) { flt = { ...FREE, ...f }; $('q').value = ''; go('tx', true); }
});
$('v-tx').addEventListener('click', e => {
  const t = e.target.closest('[data-type]'); if (t) { flt.type = t.dataset.type; return draw(); }
  if (e.target.closest('[data-free]')) { flt = { ...FREE }; $('q').value = ''; return draw(); }
  if (e.target.closest('#okAll')) try { const ids = all.filter(todo.xem).map(x => x.id), ch = commit(m => ids.forEach(i => { const c = m.tx.get(i); if (c) put(m, 'tx', i, body({ ...c, xem: 0 })); })); toast(`Đã xác nhận ${ids.length} khoản`, back(ch)); } catch (e) { fail(e); }
});
$('chips').addEventListener('change', e => { flt[e.target.id === 'fSrc' ? 'src' : 'cat'] = e.target.value; draw(); });
$('q').oninput = () => view === 'tx' && drawTx();
$('q').onkeydown = e => { if (e.key === 'Enter') $('q').blur(); };

// ----- tấm trượt -----
// Thứ tự mở thật, không phải thứ tự trong trang: tấm mở sau nằm trên
let stack = [];
const top1 = () => (stack = stack.filter(d => d.open)).at(-1);
function show(d, h) { stack = stack.filter(x => x !== d); stack.push(d); d.style.transform = ''; d.showModal(); d.scrollTop = 0; $(h).focus({ preventScroll: true }); place(); }
$$('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
$$('dialog').forEach(d => {
  d.addEventListener('close', () => place());
  d.addEventListener('click', e => { if (e.target === d && d !== $('dI') && d !== $('dT')) { const r = d.getBoundingClientRect(); if (e.clientY < r.top) d.close(); } });
  // Vuốt phần đầu xuống để đóng
  const h = d.querySelector('.head'); let y0 = null, dy = 0;
  h.onpointerdown = e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; h.setPointerCapture(e.pointerId); d.style.transition = 'none'; };
  h.onpointermove = e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${dy}px)`; };
  h.onpointerup = h.onpointercancel = () => { if (y0 === null) return; y0 = null; d.style.transition = ''; d.style.transform = ''; if (dy > 110) d.close(); };
});
// Bàn phím iPhone che đáy trang mà không báo cho CSS: tự đo rồi nhấc tấm trượt lên
if (window.visualViewport) { const v = visualViewport, f = () => { const kb = Math.max(0, innerHeight - v.height - v.offsetTop), s = document.documentElement.style; s.setProperty('--kb', (v.scale > 1.01 ? 0 : kb) + 'px'); document.body.classList.toggle('kb', kb > 120); }; v.addEventListener('resize', f); v.addEventListener('scroll', f); }
// Thông báo nằm trên thanh tab; khi đang mở tấm trượt thì nằm trong tấm trượt để vẫn bấm được
const place = () => { const d = top1(); d ? d.querySelector('.head').after($('toast')) : document.body.append($('toast')); };
const hush = () => { clearTimeout(tt); undo = null; $('toast').hidden = true; };
function toast(s, u, label) { clearTimeout(tt); undo = u || null; place(); $('toast').hidden = false; $('toastT').textContent = s; $('toastU').hidden = !u; $('toastU').textContent = label || 'Hoàn tác'; tt = setTimeout(hush, 8000); }
$('toastU').onclick = () => { const u = undo; hush(); u && u(); };
const smooth = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';

// ----- ghi từ câu nói hoặc câu gõ -----
// need: khoản phải hỏi lại. pend: các khoản của câu đang hỏi dở, còn nguyên cho tới khi được lưu.
const need = x => !x.amount || !!x.fx || !!x.ask;
let pend = null, asking = false, way = 'noi', voice = null, vState = 'idle', vWhy = '', settled = '', deaf = false; // deaf: câu đã ghi xong, bỏ chữ micro trả về trễ
const gopOf = t => { const m = /\b(?:tra )?gop\b[^\d,]{0,16}(\d{1,2})\s*(?:thang|ky)\b/.exec(VN.strip(t || '').replace(/\d+([.,]\d+)?\s*(%|phan tram)/g, ' ')); return m && +m[1] > 1 && +m[1] <= 60 ? +m[1] : 0; };
const itemsOf = v => pend && pend.text === v ? pend.items : VN.parse(v, srcs, undefined, rules).items.map(x => { const g = x.type === 'chi' && gopOf(x.said); return g ? { ...x, gop: g, desc: x.desc.replace(/[\s,]*(trả góp|tra gop|góp)\b.*$/i, '').trim() || x.desc } : x; });
// Câu nói khi đang mở một nhóm (VN.nhom hiểu, NhomSo ghi): khoản chi/trả lại/góp quỹ/giao quỹ/thêm người. Không phải câu nhóm thì ghi như cũ.
const grpNow = () => { const id = view === 'grp' && window.NHOM && NHOM.cur ? NHOM.cur() : '', g = id && mem.grp && mem.grp.get(id); return g && !g.luu ? { ...g, id } : null; };
const tenOf = (g, id) => (g.tv.find(t => t.id === id) || {}).ten || '?';
// Ngoài màn nhóm: câu có dấu hiệu chia nhóm (chữ "chia", "quỹ", "cả nhóm"… hoặc tên thành viên viết đúng dấu) thì hỏi "Ghi vào nhóm nào?".
// gPick: { text, id } nhóm người dùng chọn cho đúng câu này; id '' = ghi vào sổ riêng như cũ.
let gPick = null;
const SIG = /(^|[^\p{L}])(chia|share|hùn|cả nhóm|mọi người|ứng cho|ứng trước cho|quỹ)(?=$|[^\p{L}])/u, reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const gRecent = id => { let t = 0; for (const [, x] of mem.gx) if (x && x.g === id) t = Math.max(t, +x.upd || +x.at || 0); return t || +(mem.grp.get(id) || {}).upd || 0; };
const gPicked = v => gPick && gPick.text === v ? gPick.id : null;
function gCands(v) {
  if (!v || pend || grpNow() || gPicked(v) !== null || !window.NhomSo || !window.Chia || !VN.nhom || !mem.grp || !mem.grp.size) return [];
  const low = v.normalize('NFC').toLowerCase(), sig = SIG.test(low), out = [];
  for (const [id, g0] of mem.grp) {
    if (!g0 || g0.luu) continue; const g = { ...g0, id }, named = g.tv.filter(t => !t.toi && t.ten && new RegExp('(^|[^\\p{L}\\p{N}])' + reEsc(t.ten.normalize('NFC').toLowerCase()) + '(?=$|[^\\p{L}\\p{N}])', 'u').test(low)).length;
    if (!sig && !named) continue; const r = VN.nhom(v, g, srcs, undefined, rules); if (!r || r.loai === 'them') continue;
    out.push({ id, ten: g.ten, ic: g.ic || '', named, t: gRecent(id) });
  }
  return out.sort((a, b) => b.named - a.named || b.t - a.t);
}
const gAskHtml = C => `<div class="ans"><p>Ghi vào nhóm nào?</p><div class="group">${C.map(c => `<button type="button" class="tx" data-gpick="${E(c.id)}"><span class="t"><b>${c.ic ? E(c.ic) + ' ' : ''}${E(c.ten)}</b></span></button>`).join('')}<button type="button" class="tx" data-gpick=""><span class="t"><b>Ghi vào sổ riêng</b></span></button></div></div>`;
function gSay(v) {
  const pk = v && !pend ? gPicked(v) : null, g0 = pk && mem.grp.get(pk), g = pk === '' || !v || pend || !window.NhomSo || !window.Chia || !VN.nhom ? null : pk ? g0 && !g0.luu ? { ...g0, id: pk } : null : grpNow(); if (!g) return null;
  const r = VN.nhom(v, g, srcs, undefined, rules); if (!r) return null;
  const me = (g.tv.find(t => t.toi) || {}).id, o = { g, r, me, err: '', warn: '' };
  if (r.loai === 'kiem') { // kiểm quỹ: Chia.kiemQuy dựng khoản chênh lệch (chi quỹ nếu thiếu, thu vào quỹ nếu dư), chia đều người chưa rời
    const L = [...mem.gx].filter(([, x]) => x && x.g === g.id).map(([id, x]) => ({ ...x, id })), k = r.ask ? null : Chia.kiemQuy(g, L, r.dem, { date: r.date });
    o.con = Chia.quy(g, L).con; if (r.ask) o.err = 'Chưa rõ số tiền đếm được.'; else if (!k) o.err = `Quỹ khớp sổ: ${vnd(o.con)}đ, không cần ghi gì.`;
    else { Object.assign(r, { loai: k.loai, tu: 'quy', kiem: 1, by: k.by, amount: k.amount, ids: Object.keys(k.chia), cach: 'deu', nhap: {}, desc: k.desc, cat: k.cat, said: v }); o.kiem = r.dem; }
    if (o.err) return o;
  }
  const money = r.loai === 'chi' || r.loai === 'tra' || r.loai === 'thu';
  if (r.loai === 'chi' || r.loai === 'thu') { const sp = Chia.split(r.amount, r.ids, r.cach, r.nhap, r.by); o.chia = sp.chia; o.err = r.ask && r.why === 'treem' ? 'Ai là trẻ em? Đặt hệ số nửa phần cho thành viên đó trong Sửa nhóm, hoặc nói “<tên> nửa phần”.' : r.ask && r.why === 'nguoi' ? `Câu nói chia ${r.n} người nhưng nhóm chọn được ${r.ids.length} người. Hãy nói rõ tên, hoặc ghi ở nút Thêm khoản.` : sp.lech ? 'Phần chia chưa khớp số tiền. Hãy ghi ở nút Thêm khoản.' : ''; }
  if ((money || r.loai === 'gop') && r.ask && !o.err) o.err = 'Chưa rõ số tiền. Hãy nói lại, ví dụ “ăn lẩu 1 triệu 2 chia đều”.';
  if (money) {
    o.d = gxBody({ g: g.id, loai: r.loai, desc: r.loai === 'tra' ? (r.tu === 'quy' ? 'Hoàn quỹ cho ' + tenOf(g, r.den) : `${tenOf(g, r.by)} trả ${tenOf(g, r.den)}`) : r.desc, cat: r.loai === 'tra' ? '' : r.cat, amount: r.amount, date: r.date, said: v, by: r.by, den: r.den, cach: r.cach || 'tien', nhap: r.nhap || {}, chia: o.chia, tu: r.tu, ...(r.kiem ? { kiem: 1 } : {}) });
    if (!o.d && !o.err) o.err = 'Khoản này chưa đúng. Hãy ghi ở nút Thêm khoản.';
    if (o.d && !o.err && NhomSo.warnInfo) try { o.warn = NhomSo.warnInfo(read(), o.d, {}).text || ''; } catch (e) { o.warn = ''; }
  }
  return o;
}
function gHtml(o) {
  const { g, r, me } = o, N = id => E(tenOf(g, id)), tot = r.loai === 'gop' ? r.gop.reduce((n, x) => n + x.amount, 0) : r.amount || 0;
  const row = (cat, b, small, n) => `<div class="group"><div class="tx">${catIc(cat)}<span class="t"><b>${b}</b><small>${small}</small></span>${n ? `<b class="n amt">${vnd(n)}</b>` : ''}</div></div>`;
  const h = o.kiem !== undefined || r.loai === 'kiem' ? row(VN.OTHER.chuyen, 'Kiểm quỹ', `Đếm được ${vnd(o.kiem !== undefined ? o.kiem : r.dem)}đ, sổ ghi ${vnd(o.con || 0)}đ${r.amount && o.kiem !== undefined ? ` · ${r.loai === 'thu' ? 'dư' : 'thiếu'} ${vnd(r.amount)}đ, chia đều ${r.ids.length} người` : ''}`, r.amount || 0)
    : r.loai === 'thu' ? row(r.cat || VN.OTHER.thu, E(r.desc), [`Nhóm ${E(g.ten)}`, r.tu === 'quy' ? 'thu vào quỹ' : N(r.by) + ' nhận', `chia ${r.ids.length}`, o.chia && o.chia[me] !== undefined ? `phần bạn ${vnd(o.chia[me])}` : 'bạn không có phần'].join(' · '), r.amount)
    : r.loai === 'chi' ? row(r.cat, E(r.desc), [`Nhóm ${E(g.ten)}`, r.tu === 'quy' ? 'từ quỹ' : N(r.by) + ' trả', `chia ${r.ids.length}`, o.chia && o.chia[me] !== undefined ? `phần bạn ${vnd(o.chia[me])}` : 'bạn không có phần'].join(' · '), r.amount)
    : r.loai === 'tra' ? row(VN.OTHER.chuyen, r.tu === 'quy' ? 'Hoàn quỹ cho ' + N(r.den) : `${N(r.by)} trả ${N(r.den)}`, `Nhóm ${E(g.ten)}${r.src && sn(r.src) ? ' · ' + E(sn(r.src)) : ''}`, r.amount)
    : r.loai === 'gop' ? row(VN.OTHER.chuyen, `Góp quỹ ${r.gop.length} người`, r.gop.map(x => `${N(x.by)} ${vnd(x.amount)}`).join(', '), tot)
    : r.loai === 'giao' ? row(VN.OTHER.chuyen, 'Giao quỹ cho ' + N(r.den), `Nhóm ${E(g.ten)}`, 0)
    : row(VN.OTHER.chi, 'Thêm vào nhóm', E(r.names.join(', ')), 0);
  return h + (o.err ? `<p class="foot">${E(o.err)}</p>` : o.warn ? `<p class="foot">${E(o.warn)}</p>` : '');
}
function gSave(o) {
  const { g, r, me } = o; let ch, msg;
  if (o.err) throw { code: 'nhom', msg: o.err };
  if (r.loai === 'them') {
    const have = new Set(g.tv.map(t => VN.strip(t.ten).trim())), add = r.names.filter((n, i, L) => !have.has(VN.strip(n).trim()) && L.findIndex(k => VN.strip(k) === VN.strip(n)) === i).map(n => ({ id: Math.random().toString(36).slice(2, 8), ten: n }));
    if (!add.length) throw { code: 'nhom', msg: 'Những người này đã có trong nhóm.' };
    const { id, ...old } = g, d = gBody({ ...old, tv: [...g.tv, ...add] }); if (!d) throw { code: 'nhom', msg: 'Nhóm có tối đa 30 người, tên dài tối đa 40 chữ.' };
    ch = commit(m => put(m, 'grp', g.id, d)); msg = `Đã thêm ${add.map(t => t.ten).join(', ')} vào nhóm`;
  } else if (r.loai === 'giao') { ch = commit(m => NhomSo.giao(m, g.id, r.den, { date: today() })); msg = 'Đã giao quỹ cho ' + tenOf(g, r.den); }
  else if (r.loai === 'gop') { const src = r.src || (g.giu === me ? 'tien-mat' : ''); ch = commit(m => NhomSo.gop(m, g.id, r.gop, { date: r.date, said: r.said, ...(src ? { src } : {}) })); msg = `Đã ghi góp quỹ ${r.gop.length} người, ${vnd(r.gop.reduce((n, x) => n + x.amount, 0))}đ`; }
  else {
    const mine = r.loai === 'tra' ? r.by === me || r.den === me : r.by === me;
    ch = commit(m => NhomSo.save(m, o.d, { id: '', ...(mine ? { src: r.src || (r.tu === 'quy' ? 'tien-mat' : '') } : {}) }));
    msg = `Đã lưu vào nhóm ${o.d.desc}, ${vnd(o.d.amount)}đ${r.loai === 'chi' && o.chia[me] !== undefined ? `, phần bạn ${vnd(o.chia[me])}đ` : ''}`;
  }
  toast(msg + (o.warn ? '. ' + o.warn : ''), back(ch)); last = ch; if (window.NHOM && NHOM.draw) NHOM.draw();
}
let asRec = ''; // câu người dùng bảo là khoản cần ghi, không phải câu hỏi
const question = v => v && !pend && v !== asRec ? BAO.ask(v, all, srcs, today(), rules) : null;
// ----- trả lời câu hỏi (bao.js tính) -----
const spell = n => n < 0 ? '−' + vnd(-n) : vnd(n);
function answerHtml(r) {
  const who = r.named ? ', ' + r.named : '', list = L => L && L.length ? `<div class="group">${L.slice(0, 8).map(x => `<button type="button" class="tx" data-ans="${E(x.id)}">${catIc(x.cat)}<span class="t"><b>${E(x.desc)}</b><small>${E(dayName(x.date))}${sn(x.src) ? ', ' + E(sn(x.src)) : ''}</small></span>${amt(x)}</button>`).join('')}</div>${L.length > 8 ? `<p class="foot">Và ${L.length - 8} khoản nữa.</p>` : ''}` : '', head = (small, big, foot) => `<div class="ans"><p>${E(small)}</p><b class="n">${big}</b>${foot ? `<p>${foot}</p>` : ''}</div>`;
  if (r.kind === 'chua') return '<div class="ans"><p>Sổ chưa hiểu câu hỏi này. Thử hỏi ngắn hơn:</p><p>“Tháng này ăn uống bao nhiêu?”<br>“Tuần trước thẻ MB hết bao nhiêu?”<br>“Từ 1/12 đến 10/12 chi bao nhiêu?”</p></div>';
  if (r.kind === 'the') return `<div class="ans"><p>So ưu đãi của các thẻ${r.kw ? ' cho “' + E(r.kw) + '”' : ''}</p><button type="button" class="btn soft" data-ansq="${E(r.kw)}">Xem thẻ nào lợi hơn</button></div>`;
  if (r.kind === 'no') { const L = live().filter(s => s.kind === 'the' && (!r.ids || r.ids.includes(s.id))), T = L.map(s => ({ s, st: THE.status(s, all, today()) })), ok = T.filter(t => t.st); return (ok.length ? head('Còn phải trả' + who, vnd(ok.reduce((n, t) => n + t.st.old.left, 0)) + '<small>đ</small>', 'Theo sổ, của kỳ sao kê vừa chốt') + `<div class="group">${ok.map(({ s, st }) => `<div class="cell">${swatch(s)}<span>${E(s.name)}<small>${st.old.left ? st.old.due ? `trước ${dm(st.old.due)}, ${dueText(st.old.days)}` : 'chưa có ngày hạn trả' : 'không còn nợ kỳ này'}</small></span><b class="n">${vnd(st.old.left)}</b></div>`).join('')}</div>` : '') + (T.length > ok.length || !T.length ? `<p class="foot">${T.length ? `${T.length - ok.length} thẻ chưa có ngày sao kê nên chưa tính được.` : 'Không thấy thẻ tín dụng nào.'}</p>` : ''); }
  const what = r.kw ? `“${r.kw}”` : r.cat || { chi: 'Đã chi', thu: 'Thu', hoan: 'Được hoàn', tra: 'Trả nợ thẻ' }[r.type] || '', small = `${r.p.label}${who}${what ? ', ' + (r.kw || r.cat ? what : what.toLowerCase()) : ''}`;
  if (r.kind === 'khong') return head(`${r.p.label}${who}`, 'Không có', `Sổ không có khoản nào khớp “${E(r.kw)}”`);
  if (r.kind === 'con') return head(`${r.p.label}${who}, còn lại`, spell(r.total) + '<small>đ</small>', `Thu ${vnd(r.thu)}đ, chi ${spell(r.chi)}đ${r.inv ? `, tích sản ${vnd(r.inv)}đ` : ''}`);
  if (r.kind === 'cuoi') return r.one ? head('Lần gần nhất' + (what && (r.kw || r.cat) ? ', ' + what : ''), E(dayName(r.one.date)), `${E(r.one.desc)}, ${vnd(r.one.amount)}đ`) + (r.rows.length > 1 ? list(r.rows) : '') : head(small, 'Chưa có', 'Sổ chưa có khoản nào như vậy');
  if (r.kind === 'ngay') return head(small + ', trung bình mỗi ngày', spell(r.total) + '<small>đ</small>', `${r.note ? E(r.note) + ' ' : ''}Tổng ${spell(r.sum)}đ trong ${r.days} ngày`);
  if (r.kind === 'tb') return head(small, spell(r.total) + '<small>đ</small>', `Tổng ${spell(r.sum)}đ. ${r.note ? E(r.note) : ''}`);
  if (r.kind === 'lan') return head(small, `${r.n} lần`, `Tổng ${spell(r.total)}đ${r.note ? '. ' + E(r.note) : ''}`) + list(r.rows);
  if (r.kind === 'top') return r.rows.length ? (r.cats ? head(`${r.p.label}${who}, chi nhiều nhất`, E(r.cats[0][0]), r.cats.map(c => `${E(c[0])} ${vnd(c[1])}đ`).join('<br>')) : head(small + ', lớn nhất', vnd(r.rows[0].amount) + '<small>đ</small>', E(r.rows[0].desc))) + '<h3 class="q1">Khoản lớn nhất</h3>' + list(r.rows) : head(small, 'Chưa có khoản nào');
  const d = r.was === undefined ? null : r.total - r.was; return head(small, spell(r.total) + '<small>đ</small>', [r.note ? E(r.note) : '', r.n ? r.n + ' khoản' : 'Chưa có khoản nào', d === null ? '' : d === 0 ? 'bằng cùng kỳ tháng trước' : `${d > 0 ? 'nhiều hơn' : 'ít hơn'} ${vnd(Math.abs(d))}đ so với cùng kỳ tháng trước`, r.inv ? `chưa gồm ${vnd(r.inv)}đ tích sản` : ''].filter(Boolean).join(', ').replace('., ', '. ')) + list(r.rows);
}
$('pre').addEventListener('click', e => { const b = e.target.closest('[data-gpick]'); if (b) { gPick = { text: $('txt').value.trim(), id: b.dataset.gpick }; preview(); } });
$('pre').addEventListener('click', e => { const a = e.target.closest('[data-ans]'), k = e.target.closest('[data-ansq]'), x = a && all.find(x => x.id === a.dataset.ans); if (e.target.closest('[data-asrec]')) { asRec = $('txt').value.trim(); return preview(); } if (x) openTx(x); if (k) { $('dG').close(); openQ(k.dataset.ansq); } });
function preview() {
  const v = $('txt').value.trim(); if (pend && pend.text !== v) pend = null;
  const Q = question(v); if (Q) { $('pre').innerHTML = answerHtml(Q) + '<button type="button" class="btn quiet" data-asrec>Không phải câu hỏi, ghi khoản này</button>'; $('go').hidden = true; return drawMic(); }
  const G = gSay(v); if (G) { $('pre').innerHTML = gHtml(G); $('go').hidden = !!G.err || way === 'chup'; $('go').textContent = 'Lưu vào nhóm'; return drawMic(); }
  const GC = gCands(v); if (GC.length) { $('pre').innerHTML = gAskHtml(GC); $('go').hidden = true; return drawMic(); }
  const a = v ? itemsOf(v) : [];
  $('pre').innerHTML = a.length ? `<div class="group">${a.map(x => `<div class="tx">${catIc(x.cat)}<span class="t"><b>${E(x.desc)}</b><small>${[x.type === 'chuyen' ? E(sn(x.src) || 'chưa rõ') + ' sang ' + E(sn(x.to) || 'chưa rõ') : sn(x.src) ? E(sn(x.src)) : '<em>Chưa rõ nguồn</em>', x.gop ? `trả góp ${x.gop} kỳ` : '', x.date !== today() ? E(dayName(x.date)) : ''].filter(Boolean).join(', ')}</small></span>${x.fx || !x.amount ? '<em>Sẽ hỏi số tiền</em>' : need(x) ? `<span class="q">${amt(x)}<em>Sẽ hỏi lại</em></span>` : amt(x)}</div>`).join('')}</div>` : '';
  $('go').hidden = !v || way === 'chup'; $('go').textContent = a.length > 1 ? `Lưu ${a.length} khoản` : 'Lưu'; drawMic();
}
const body = x => ({ type: x.type, amount: x.amount, desc: x.desc, cat: x.cat, src: x.src || '', to: x.to || '', cand: x.cand || [], date: x.date, ym: x.date.slice(0, 7), said: x.said || '', at: x.at || Date.now(), ...(x.xem ? { xem: 1 } : {}), ...(x.cho && x.type === 'chi' ? { cho: 1 } : {}), ...(x.type === 'chi' && (x.onl === 'y' || x.onl === 'n') ? { onl: x.onl } : {}), ...(x.type === 'chi' && Number.isInteger(x.mcc) && x.mcc >= 0 && x.mcc <= 9999 ? { mcc: x.mcc } : {}), ...(x.type === 'chi' && !x.nhom && Number.isInteger(x.gop) && x.gop > 1 && x.gop <= 60 ? { gop: x.gop } : {}), ...(x.nghi ? { nghi: String(x.nghi).slice(0, 100) } : {}), ...(x.imp ? { imp: 1 } : {}), ...(x.imp && x.tep ? { tep: String(x.tep).slice(0, 80) } : {}), ...(typeof x.ts === 'string' && x.ts && x.type !== 'chuyen' ? { ts: x.ts.slice(0, 2000) } : {}),
  ...(x.nhom && typeof x.nhom === 'string' ? { nhom: x.nhom.slice(0, 100) } : {}), ...(x.nhom && (x.type === 'chi' || x.type === 'thu') && Number.isSafeInteger(x.phan) && x.phan >= 0 && x.phan <= x.amount ? { phan: x.phan } : {}), ...(x.nhom && (x.type === 'chi' || x.type === 'thu') && x.no ? { no: 1 } : {}) }); // thu nhóm: phan = phần của tôi, no = phần người khác cầm hộ // nhom: mã khoản nhóm liên kết · phan: phần của tôi (Đã chi tính phần này) · no: người khác trả hộ, chưa có nguồn · cho: chờ hoàn tiền · gop: số kỳ trả góp (sổ vẫn tính đủ giá vào ngày mua) · xem: cần xem lại · nghi: mã khoản đã nhập từ thẻ mà khoản này có thể trùng · imp: nhập từ sao kê, ảnh thẻ · tep: khoản này đọc từ ảnh nào · ts: mã món tích sản liên kết (một mã, hoặc nhiều mã cách nhau bằng dấu phẩy cho phiếu bán nhiều món)
async function submit() {
  let text = $('txt').value.trim(); if (!text || busy || $('dT').open) return;
  busy = true; $('go').disabled = true;
  try {
    if (voice && voice.active) { await voice.stop(); text = $('txt').value.trim() || text; }
    if (question(text)) return preview(); // câu hỏi: trả lời, không ghi gì
    const G = gSay(text); // đang mở một nhóm và là câu nhóm: ghi vào nhóm
    if (!G && gCands(text).length) return preview(); // chưa chọn nhóm: hỏi trước, chưa ghi gì
    if (G) { try { gSave(G); gPick = null; } catch (e) { if (e && e.code === 'nhom') { $('pre').innerHTML = gHtml({ ...G, err: e.msg }); $('go').hidden = true; return; } throw e; } deaf = true; pend = null; $('txt').value = ''; settled = ''; $('dG').close(); return; }
    deaf = true;
    let items = itemsOf(text);
    if (!items.length) items = [{ type: 'chi', amount: 0, desc: text.slice(0, 200), cat: VN.findCat(text, 'chi', rules), date: today(), said: text, cand: [] }];
    const good = items.filter(x => !need(x)), rest = items.filter(need); let done = null;
    if (good.length) done = save(good); // lưu phần đã rõ trong một lần, phần còn lại giữ trong ô nhập rồi hỏi từng khoản
    keep(rest, new Set(good.map(x => x.said)), rest.length, text);
    if (rest.length) asking = true;
    $('dG').close(); if (done && !rest.length) done(); pump();
  } catch (e) { fail(e); } finally { busy = false; $('go').disabled = false; }
}
// Ô nhập chỉ còn phần chưa ghi, nên bấm Lưu lại không ghi trùng
function keep(rest, gone, n, whole) {
  if (!rest.length) { pend = null; $('txt').value = ''; }
  else {
    const said = rest.map(x => x.said && !gone.has(x.said) ? x.said : x.desc), t = !gone.size && whole ? whole : [...new Set(said)].join(', ').replace(/\s+/g, ' ').trim();
    pend = { text: t, items: rest, n }; $('txt').value = t;
  }
  settled = $('txt').value; preview();
}
const months = items => [...new Set(items.map(x => x.date.slice(0, 7)))];
function reveal(ms) { flt = { ...FREE }; $('q').value = ''; if (!ms.includes(ym)) ym = [...ms].sort().pop(); pull(); }
let last = []; // thay đổi của lần ghi gần nhất, để Hoàn tác gồm cả việc chọn nguồn ngay sau đó
// Trả về hàm đưa câu hỏi nguồn tiền vào tầm mắt, gọi sau khi tấm trượt đã đóng
// Khoản nói, gõ, chụp có thể đã nằm trong ảnh thẻ nhập trước đó: vẫn lưu, rồi hỏi một chạm
function markTwins(items) {
  const L = lots().flatMap(l => l.rows), used = new Set(all.filter(todo.trung).map(x => x.nghi)), words = t => squash(t).split(' ').filter(w => w.length > 2), gap = (a, b) => Math.abs(new Date(a) - new Date(b)) / DAY, can = [], got = new Map();
  items.forEach((x, i) => {
    if (x.type === 'chuyen' || x.imp) return; const W = new Set(words(items.length > 1 ? x.desc : x.desc + ' ' + (x.said || '')));
    for (const t of L) if (!used.has(t.id) && t.type === x.type && t.amount === x.amount && (!x.src || t.src === x.src)) { const g = gap(t.date, x.date), same = words(t.desc).some(w => W.has(w)); if (g <= (same ? 3 : 1)) can.push({ i, t, n: (same ? 0 : 10) + g }); }
  });
  for (const c of can.sort((a, b) => a.n - b.n)) if (!got.has(c.i) && !used.has(c.t.id)) { got.set(c.i, c.t.id); used.add(c.t.id); } // trùng tên trước, rồi gần ngày
  return items.map((x, i) => got.has(i) ? { ...x, nghi: got.get(i) } : x);
}
function save(items, rule) {
  items = markTwins(items); const twins = items.filter(x => x.nghi).length;
  const at = Date.now(), ids = items.map(uid);
  const ch = commit(m => { items.forEach((x, i) => put(m, 'tx', ids[i], body({ ...x, at: at + i }))); if (rule) put(m, 'rule', rule.id, rule.d); }); last = ch;
  const ms = months(items); reveal(ms); const far = ms.filter(m => m !== ym).map(monthName).join(', ');
  toast((items.length > 1 ? `Đã lưu ${items.length} khoản, tổng ${vnd(items.reduce((n, x) => n + x.amount, 0))}đ` : 'Đã lưu ' + items[0].desc + ', ' + vnd(items[0].amount) + 'đ') + (far ? '. Có khoản nằm ở tháng ' + far : '') + (rule ? '. ' + rule.say : '') + (twins ? '. Có khoản giống khoản đã nhập từ thẻ, bạn xem giúp' : ''), back(ch));
  const open = ids.find(i => { const x = all.find(t => t.id === i); return x && (todo.src(x) || todo.trung(x)); });
  return () => { if (!open) return; const f = () => document.querySelector(`.view:not([hidden]) :is([data-pick="${open}"],[data-one="${open}"])`); if (!f()) { flt = { ...FREE, see: todo.src(all.find(t => t.id === open)) ? 'src' : 'trung' }; go('tx', true); } const a = f() && f().closest('.item'); if (a) { const r = a.getBoundingClientRect(); if (r.bottom > innerHeight - 190 || r.top < 60) a.scrollIntoView({ block: 'center', behavior: smooth() }); } };
}
$('say').onsubmit = e => { e.preventDefault(); submit(); };
$('txt').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } };
$('txt').oninput = () => { settled = $('txt').value.trim(); preview(); };

// ----- micro: trạng thái trên màn hình luôn lấy từ voice.js, không tự đoán -----
const WHY = {
  silent: ['Chưa nghe thấy gì', 'Đưa máy gần hơn rồi nói lại.'], stalled: ['Micro của Safari bị kẹt', 'Chạm Nói lại. Vẫn kẹt thì dùng micro trên bàn phím, cách này luôn chạy.'],
  denied: ['Chưa được phép dùng micro', 'Mở Cài đặt của iPhone, chọn Safari, Micro, rồi chọn Cho phép.'], blocked: ['Không nói trực tiếp được ở đây', 'Dùng micro trên bàn phím: chạm ô nhập rồi chạm biểu tượng micro ở góc bàn phím.'],
  network: ['Bộ nhận giọng nói chưa kết nối được', 'Kiểm tra mạng rồi nói lại.'], error: ['Micro vừa gặp lỗi', 'Chạm Nói lại để mở lại micro.'],
};
function drawMic() {
  const v = $('txt').value.trim(), on = vState !== 'idle', bad = !on && WHY[vWhy];
  $('mic').className = vState; $('mic').setAttribute('aria-label', on ? 'Dừng nghe' : 'Chạm để nói');
  $('micT').textContent = { opening: 'Đang mở micro…', listening: 'Đang nghe, bạn nói đi', hearing: 'Đang nghe, chạm để dừng' }[vState] || (v ? 'Chạm để nói thêm' : 'Chạm để nói');
  $('micErr').hidden = !bad; $('micBox').hidden = !!bad; if (bad) { $('micErr').querySelector('b').textContent = bad[0]; $('micErr').querySelector('p').textContent = bad[1]; }
  $('heard').innerHTML = v ? E(v) : bad ? '' : '<span>Ví dụ: ăn sáng 35 nghìn tiền mặt, đổ xăng 80 nghìn. Hoặc hỏi: tháng này ăn uống bao nhiêu?</span>'; $('heard').classList.toggle('has', !!v); $('heard').setAttribute('aria-label', v ? v + '. Chạm để sửa' : 'Gõ thay vì nói');
}
function setWay(w, focus) {
  way = w; if (w !== 'noi' && voice && voice.active) voice.cancel();
  $$('[data-way]').forEach(b => { const on = b.dataset.way === w; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  $('pNoi').hidden = w !== 'noi'; $('pGo').hidden = w !== 'go'; $('pChup').hidden = w !== 'chup'; $('pre').hidden = w === 'chup'; preview();
  if (focus) { const t = $('txt'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
function listen() { if (!voice || voice.active) return; settled = $('txt').value.trim(); deaf = false; vWhy = ''; hush(); voice.start(); }
if (window.createVoice) voice = createVoice({
  onState(s, r) { vState = s; vWhy = s === 'idle' ? r || '' : ''; drawMic(); },
  onText(t) { if (deaf) return; $('txt').value = settled ? settled.replace(/[\s,.;]+$/, '') + ', ' + t : t; preview(); },
});
$('mic').onclick = () => { if (voice && voice.active) voice.stop(); else listen(); };
$('micAgain').onclick = listen;
$('micKeys').onclick = () => { $('goHint').textContent = 'Chạm biểu tượng micro ở góc bàn phím rồi nói.'; setWay('go', true); };
$('heard').onclick = () => { if (voice && voice.active) voice.stop(); setWay('go', true); };
$('say').addEventListener('click', e => { const b = e.target.closest('[data-way]'); if (b) { $('goHint').textContent = ''; setWay(b.dataset.way, b.dataset.way === 'go'); } });
function openG(w) { hush(); vWhy = ''; $('goHint').textContent = voice ? '' : 'Muốn nói thì chạm biểu tượng micro ở góc bàn phím.'; w = w || (way === 'chup' && !job ? 'noi' : way); if (w === 'noi' && !voice) w = 'go'; show($('dG'), 'hG'); setWay(w, w === 'go'); }
if (!voice) document.querySelector('[data-way=noi]').hidden = true;
$('dG').addEventListener('close', () => { asRec = ''; if (voice && voice.active) voice.cancel(); pump(); });
$('toImp').onclick = () => { $('dG').close(); openI(''); };

const DOUBT = { amount: 'Chưa chắc số tiền, bạn kiểm tra rồi chạm Lưu.', split: 'Câu này có thể gồm nhiều khoản, bạn kiểm tra số tiền và nội dung.', type: 'Chưa chắc là chi, thu hay chuyển, bạn chọn giúp.', date: 'Chưa chắc ngày, bạn xem lại giúp.' };
// Mỗi lúc chỉ một hộp thoại: hỏi hết các khoản của câu nói, rồi tới hóa đơn đã đọc xong
function pump() {
  const d = top1(); if (d) { if (d === $('dG') && found && way === 'chup') { way = 'noi'; d.close(); } return; }
  if (asking && pend && pend.items.length) {
    const x = pend.items[0], i = pend.n - pend.items.length + 1;
    const msg = x.fx ? `Khoản này là ngoại tệ${x.raw ? ' (' + x.raw + ')' : ''}, bạn điền số tiền VNĐ.` : !x.amount ? 'Chưa rõ số tiền, bạn điền giúp.' : DOUBT[x.why] || 'Chưa chắc khoản này, bạn kiểm tra rồi chạm Lưu.';
    return openTx({ ...x, amount: x.fx ? 0 : x.amount, id: null, ask1: x }, (pend.n > 1 ? `Khoản ${i}/${pend.n}. ` : '') + msg + (x.said ? ' Bạn đã nói: “' + x.said + '”' : ''));
  }
  asking = false;
  if (found) { const f = found; found = null; openTx(f.x, f.msg); }
  nextReceipt();
}

// ----- sửa giao dịch -----
const opts = (a, v) => a.map(([k, l]) => `<option value="${E(k)}"${k === v ? ' selected' : ''}>${E(l)}</option>`).join('');
const radio = (id, v) => { const a = $$('input', $(id)); if (v !== undefined) a.forEach(r => r.checked = r.value === v); return (a.find(r => r.checked) || {}).value; };
const onlTile = () => `<button type="button" data-onl aria-pressed="${$('eOnl').checked}"><i class="cat" style="${tint('Điện tử, công nghệ')}">${svg(IC.globe)}</i><span>Online</span></button>`;   // bật/tắt Mua online, không đổi danh mục
const catGrid = (t, cur) => { const a = VN.catNames(t); if (cur && !a.includes(cur)) a.push(cur); return a.map(c => `<button type="button" data-c="${E(c)}" aria-pressed="${c === cur}">${catIc(c)}<span>${E(c)}</span></button>`).join(''); };
let eCat = '';
function setCat(c) { eCat = c; const onl = radio('eType') === 'chi' && $('eOnl').checked; $('eCat').innerHTML = `<span>Danh mục</span><b>${catIc(c)}${E(c)}${onl ? ' · Online' : ''}</b>${ic('down')}`; $$('button[data-c]', $('eGrid')).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === c))); }
const grid = on => { $('eGrid').hidden = !on; $('eCat').setAttribute('aria-expanded', String(on)); };
const gopUI = () => { const c = srcs.find(s => s.id === $('eSrc').value); $('lGop').hidden = radio('eType') !== 'chi' || !!(edit && (edit.row || edit.nhom)) || !(c && c.kind === 'the' || $('eGop').value); };
$('eSrc').addEventListener('change', gopUI);
// Mua online: dùng cho ưu đãi thẻ phạm vi "Online". Mặc định đoán theo tên nơi bán; người dùng bật/tắt khác với đoán thì ghi lại (onl: 'y' | 'n')
const onlGuess = (desc, said) => !!(window.THE && THE.online({ desc, said }));
// MCC: ô để trống thì sổ đoán theo tên nơi bán (MCC thường gặp), ghi số thì dùng số đó
function mccUI(x) { $('eMcc').value = window.MCC && MCC.ok(x.mcc) ? String(x.mcc).padStart(4, '0') : ''; const g = window.MCC && !MCC.ok(x.mcc) && MCC.guess((x.desc || '') + ' ' + (x.said || '')); $('eMccH').textContent = g ? 'Thường gặp: ' + MCC.say(g) : ''; }
function onlUI(x) { const g = onlGuess(x.desc, x.said); $('eOnl').checked = x.onl === 'y' || x.onl !== 'n' && g; $('eOnlH').textContent = x.onl ? 'Bạn đã chọn' : g ? 'Tự nhận theo tên nơi bán' : ''; onlShow(); }
const onlPick = (desc, said) => { const v = $('eOnl').checked; return v === onlGuess(desc, said) ? '' : v ? 'y' : 'n'; };
function typeUI(cat) { $('lCho').hidden = radio('eType') !== 'chi' || !!(edit && edit.row); $('lOnl').hidden = radio('eType') !== 'chi'; $('lMcc').hidden = radio('eType') !== 'chi'; const t = radio('eType'), names = VN.catNames(t); $('eGrid').innerHTML = catGrid(t, cat) + (t === 'chi' ? onlTile() : ''); setCat(cat || names[names.length - 1]); grid(false); $('eCat').hidden = t === 'chuyen'; $('lTo').hidden = t !== 'chuyen'; $('lSrc').textContent = t === 'thu' ? 'Vào nguồn' : t === 'chuyen' ? 'Từ nguồn' : 'Nguồn tiền'; gopUI(); }
$('eCat').onclick = () => { grid($('eGrid').hidden); if (!$('eGrid').hidden) $('eCat').scrollIntoView({ block: 'nearest', behavior: smooth() }); };
$('eGrid').onclick = e => { const o = e.target.closest('[data-onl]'); if (o) { $('eOnl').checked = !$('eOnl').checked; onlSync(); return; } const b = e.target.closest('[data-c]'); if (b) { if (edit) edit.autoCat = false; setCat(b.dataset.c); grid(false); } };
// Ghi tay: chưa chọn danh mục thì đoán theo nội dung đang gõ (Phở 24 → Ăn uống), kèm Mua online và MCC thường gặp
$('eDesc').addEventListener('input', () => { if (!edit || !edit.autoCat) return; const d = $('eDesc').value.trim(), t = radio('eType'); if (!d) return; const c = VN.findCat(d, t, rules); if (c) setCat(c); if (t === 'chi') { onlUI({ desc: d }); mccUI({ desc: d }); } });
function onlShow() { const t = $('eGrid').querySelector('[data-onl]'); if (t) t.setAttribute('aria-pressed', String($('eOnl').checked)); if (eCat) setCat(eCat); }
function onlSync() { $('eOnlH').textContent = 'Bạn đã chọn'; onlShow(); }
$('eOnl').addEventListener('change', onlSync);
const err = t => { $('eErr').textContent = t || ''; $('eErr').hidden = !t; };
function openTx(x, msg) {
  if (x.id) hush(); err('');
  edit = x; const pic = x.img || x.shot; $('rcImg').hidden = !pic; $('rcImg').className = ''; if (pic) $('rcImg').src = pic; else $('rcImg').removeAttribute('src');
  const op = [...new Set((Array.isArray(x.options) ? x.options : []).map(o => +(o && typeof o === 'object' ? o.v ?? o.amount : o)).filter(v => Number.isSafeInteger(v) && v > 0))];
  $('rcAmt').innerHTML = op.length > 1 || op.length && op[0] !== x.amount ? op.map(v => `<button type="button" class="pill n" data-v="${v}">${vnd(v)}</button>`).join('') : '';
  $('said').textContent = msg || (x.row && !x.date ? 'Khoản này chưa có ngày. ' : '') + (x.row && x.why && (x.check || x.side) ? str(x.why).replace(/\.?\s*$/, '. ') : '') + (x.xem ? 'Xem lại khoản này rồi chạm Lưu. ' : '') + (x.said ? (x.xem || x.imp || x.row ? 'Trên sao kê: “' : 'Bạn đã ghi: “') + x.said + '”' : ''); $('said').hidden = !$('said').textContent; $('eLot').hidden = !(x.id && !$('dL').open && lots().some(l => l.rows.some(r => r.id === x.id))); $('hT').textContent = x.row && x.row.miss ? 'Thêm khoản còn thiếu' : x.id || x.row ? 'Sửa giao dịch' : x.img ? 'Kiểm tra hóa đơn' : 'Bổ sung giao dịch';
  $('eCho').checked = !!x.cho; onlUI(x); mccUI(x); { const g = x.gop || 0, o = [...new Set([3, 6, 9, 12, 18, 24, 36, g])].filter(Boolean).sort((a, b) => a - b); $('eGop').innerHTML = opts([['', 'Không'], ...o.map(n => [n, n + ' kỳ'])], g || ''); } radio('eType', x.type); typeUI(x.cat); $('eDate').value = x.date; setAmt(x.amount ? vnd(x.amount) : ''); $('eDesc').value = x.desc;
  const o = v => opts([['', 'Chưa chọn'], ...srcs.filter(s => !s.hidden || s.id === v).map(s => [s.id, s.name])], v || '');
  $('eSrc').innerHTML = o(x.src); $('eTo').innerHTML = o(x.to); $('eDel').hidden = !x.id;
  linkUI(x); show($('dT'), 'hT'); if (!x.amount) $('eAmt').focus();
}
const setAmt = v => { $('eAmt').value = v; fitAmt(); };
const fitAmt = () => { $('eAmt').style.width = Math.max(1, $('eAmt').value.length) + .4 + 'ch'; };
$('eType').onchange = () => { const t = radio('eType'); typeUI(edit && edit.type === t ? edit.cat : ''); };
// Số tiền gõ tay. Trả về số nguyên dương, hoặc câu báo lỗi.
function money(v) {
  v = v.normalize('NFC').trim(); if (!v) return 'Điền số tiền giúp nhé.';
  if (/^\(?\s*[-−–]/.test(v)) return 'Số tiền phải lớn hơn 0, không ghi dấu trừ.';
  let n = NaN;
  if (typeof VN.amount === 'function') { const r = VN.amount(v); n = typeof r === 'number' ? r : r && typeof r === 'object' ? +(r.v ?? r.amount) : NaN; }
  else {
    const t = v.replace(/\s*(₫|đồng|đ|vnđ|vnd)\.?$/i, '').trim(); let m;
    if (/^\d+$/.test(t)) n = +t;
    else if (/^\d{1,3}(?:([.,\s])\d{3})(?:\1\d{3})*$/.test(t)) n = +t.replace(/\D/g, '');
    else if ((m = /^(\d{1,3}(?:([.,\s])\d{3})(?:\2\d{3})*)([.,])(\d{1,2})$/.exec(t)) && m[3] !== m[2]) n = Math.round(+(m[1].replace(/\D/g, '') + '.' + m[4]));
    else if ((m = /^(\d{4,})[.,](\d{1,2})$/.exec(t))) n = Math.round(+(m[1] + '.' + m[2]));
    else if (/\p{L}/u.test(t)) { const a = VN.amounts(v); if (a.length === 1) n = a[0].v; }
  }
  return Number.isSafeInteger(n) && n > 0 ? n : /^[0\s.,]+$/.test(v) ? 'Số tiền phải lớn hơn 0.' : 'Chưa hiểu số tiền này. Ví dụ: 45.000, 45k hoặc 1,5 triệu.';
}
$('eAmt').oninput = () => { err(''); fitAmt(); };
$('eAmt').onblur = () => { const n = money($('eAmt').value); if (typeof n === 'number') setAmt(vnd(n)); };
// Đổi danh mục một lần thì nhớ cho những lần sau
function learned(old, x) {
  const key = VN.ruleKey(x.desc).slice(0, 80); if (old.cat === x.cat || old.type !== x.type || x.type === 'chuyen' || key.length < 2) return null;
  return { id: x.type + '-' + key.replace(/ /g, '-'), d: { key, type: x.type, cat: x.cat, name: x.desc.slice(0, 80) }, say: `Từ nay “${x.desc}” sẽ vào ${x.cat}` };
}
$('fT').onsubmit = e => {
  e.preventDefault(); if (!$('dT').open) return;
  const n = money($('eAmt').value); if (typeof n === 'string') { err(n); return $('eAmt').focus(); }
  if (!realDate($('eDate').value)) { err($('eDate').value ? 'Ngày này không có thật, bạn chọn lại.' : 'Chọn ngày của khoản này.'); return $('eDate').focus(); }
  const t = radio('eType'), old = edit, cat = t === 'chuyen' ? VN.OTHER.chuyen : eCat, x = { ...old, type: t, amount: n, date: $('eDate').value, desc: $('eDesc').value.trim() || cat || VN.OTHER[t], cat, src: $('eSrc').value, to: t === 'chuyen' ? $('eTo').value : '', xem: 0, nghi: n === old.amount && t === old.type ? old.nghi : '', cho: t === 'chi' && $('eCho').checked ? 1 : 0, onl: t === 'chi' ? onlPick($('eDesc').value.trim(), old.said) : '', mcc: t === 'chi' && /^\d{1,4}$/.test($('eMcc').value.trim()) ? +$('eMcc').value.trim() : undefined, gop: t === 'chi' && !$('lGop').hidden ? +$('eGop').value || 0 : 0 };
  try {
    if (old.row) { // khoản còn nằm trong màn xem lại, chưa vào sổ
      const it = old.row, day = imp.asks.filter(a => a.kind === 'ngay').map(a => a.id); mark(it, { type: x.type, amount: x.amount, date: x.date, dateBy: 'tay', ask: (it.ask || []).filter(i => !day.includes(i)), desc: x.desc, cat: x.cat, src: x.src, to: x.to, check: false, on: true });
      if (it.miss) { it.miss.done = true; delete it.miss; it.k = imp.seq++; imp.items.push(it); }
      $('dT').close(); return drawImp();
    }
    let done = null;
    if (!old.id) {
      done = save([x], old.img ? learned(old, x) : null);
      if (old.ask1 && pend) keep(pend.items.filter(y => y !== old.ask1), new Set([old.ask1.said]), pend.n);
    } else {
      const a = body(old), b = body(x);
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        const rule = learned(old, x), from = ym;
        const ch = commit(m => { if (!m.tx.has(old.id)) throw { code: 'mat' }; put(m, 'tx', old.id, b); if (rule) put(m, 'rule', rule.id, rule.d); });
        const moved = b.date.slice(0, 7) !== old.ym && !searching() && !flt.see; if (moved) reveal(months([b]));
        $('dT').close();
        toast((moved ? `Đã chuyển sang tháng ${monthName(ym)}: ` : old.xem && JSON.stringify({ ...a, xem: 1 }) === JSON.stringify({ ...b, xem: 1 }) ? 'Đã xác nhận ' : 'Đã sửa ') + x.desc + ', ' + vnd(n) + 'đ' + (rule ? '. ' + rule.say : ''), () => { if (moved) ym = from; back(ch)(); });
      }
    }
    $('dT').close(); if (done && !top1()) done();
  } catch (e) {
    if (e && e.code === 'mat') { edit = { ...old, id: null, at: 0 }; $('eDel').hidden = true; $('hT').textContent = 'Bổ sung giao dịch'; return err('Khoản này vừa bị xóa ở một thẻ khác. Chạm Lưu lần nữa nếu muốn ghi lại, hoặc đóng để bỏ.'); }
    err(why(e));
  }
};
$('eDel').onclick = () => { const x = edit; try { const ch = commit(m => { if (window.NhomSo && NhomSo.dropTx) NhomSo.dropTx(m, x.id, { put, rm }); else { if (m.tx.has(x.id)) unlink(m, x.id); rm(m, 'tx', x.id); } }); $('dT').close(); ch.length ? toast('Đã xóa ' + x.desc + (x.nhom ? '. Khoản trong nhóm vẫn giữ' : ''), back(ch)) : toast('Khoản này đã được xóa từ trước.'); } catch (e) { err(why(e)); } };
// Khoản sổ cá nhân thuộc một khoản nhóm (nhom): số tiền và loại sửa ở nhóm, ở đây chỉ sửa nguồn, ngày, nội dung, danh mục
const gxOf = x => x && x.nhom && mem.gx.get(x.nhom), grpOf = g => g && mem.grp.get(g.g);
function linkUI(x) {
  const g = gxOf(x), lock = !!x.nhom; $('eAmt').readOnly = lock; $$('input', $('eType')).forEach(r => r.disabled = lock); $('eNhom').hidden = !g;
  if (lock) { const n = grpOf(g); $('said').textContent = [$('said').textContent, `Khoản này thuộc nhóm ${n ? n.ten : 'đã xóa'}${x.type === 'chi' && Number.isSafeInteger(x.phan) ? `, phần của bạn ${vnd(x.phan)}đ` : ''}. Số tiền và cách chia sửa ở nhóm.`].filter(Boolean).join(' '); $('said').hidden = false; }
}
// Xóa khoản sổ cá nhân: khoản nhóm vẫn giữ, chỉ bỏ liên kết
function unlink(m, id) { for (const [k, g] of m.gx) if (g.tx === id) { const { tx, ...r } = g; put(m, 'gx', k, { ...r, boTx: 1 }); } } // boTx: người dùng đã xóa khoản sổ, sửa khoản nhóm không tạo lại
$('eNhom').onclick = () => { const g = edit && edit.nhom; $('dT').close(); if (g && window.NHOM) NHOM.openGx(g); };
// Micro nghe tên thẻ ra chữ lạ ("thẻ ăn uống"): chọn đúng thẻ một lần thì nhớ vào "cách gọi khác" của thẻ đó
function learnHeard(x, id) {
  const c = !x.imp && !x.row && VN.cardSaid(x.said), src = srcs.find(s => s.id === id); if (!c || !c.name || !src || src.kind === 'mat') return;
  const f = VN.findSource(VN.hear(x.said, live()), live()); if (f.id || f.cand.length) return;
  const call = 'thẻ ' + c.name.toLowerCase(), alias = [src.alias, call].filter(Boolean).join(', '); if (alias.length > 200) return;
  const ch = commit(m => { const d = m.src.get(id); if (d) put(m, 'src', id, { ...d, alias }); }); if (ch.length) toast(`Lần sau nghe “${call}” sẽ hiểu là ${src.name}`, back(ch));
}
$('app').addEventListener('click', e => {
  const w1 = e.target.closest('[data-one]'), w2 = e.target.closest('[data-two]'), tg = e.target.closest('#imT');
  const nc = e.target.closest('[data-nocho]'); if (nc) try { const id = nc.dataset.nocho, x = all.find(t => t.id === id), ch = commit(m => { const c = m.tx.get(id); if (c) put(m, 'tx', id, body({ ...c, cho: 0 })); }); return toast('Thôi chờ hoàn ' + (x ? x.desc : ''), back(ch)); } catch (e) { return fail(e); }
  if (w1 || w2) { const id = (w1 ? w1.dataset.one : w2.dataset.two), x = all.find(t => t.id === id); if (x) try { const ch = commit(m => { const c = m.tx.get(id), w = c && c.nhom && m.tx.get(c.nghi); if (w1 && w) { put(m, 'tx', c.nghi, body({ ...w, nhom: c.nhom, phan: c.phan, no: c.no })); for (const [k, g] of m.gx) if (g.tx === id) put(m, 'gx', k, { ...g, tx: c.nghi }); } else if (w1 && c) unlink(m, id); if (c) w1 ? rm(m, 'tx', id) : put(m, 'tx', id, body({ ...c, nghi: '' })); }); /* khoản nhóm: liên kết chuyển sang khoản nhập từ thẻ */ toast(w1 ? `Đã bỏ khoản ghi trùng ${x.desc}, ${vnd(x.amount)}đ` : 'Đã giữ cả hai khoản', back(ch)); } catch (e) { fail(e); } return; }
  if (tg) try { const s = srcs.find(s => s.id === cardId), ch = commit(m => { const c = m.src.get(cardId); if (c) put(m, 'src', cardId, sBody({ ...c, im: !c.im })); }); return toast(s.im ? `Sẽ nhắc khi ${s.name} lâu chưa nhập` : `Không nhắc nhập ${s.name} nữa`, back(ch)); } catch (e) { return fail(e); }
  const p = e.target.closest('[data-pick]'), k = e.target.closest('[data-ok]'), r = e.target.closest('[data-id]'), x = all.find(t => t.id === (p ? p.dataset.pick : k ? k.dataset.ok : r && r.dataset.id)); if (!x) return;
  if (!p && !k) return openTx(x);
  try {
    if (k) { const ch = commit(m => { const c = m.tx.get(x.id); if (c) put(m, 'tx', x.id, body({ ...c, xem: 0 })); }); return toast('Đã xác nhận ' + x.desc, back(ch)); }
    for (const c of commit(m => { const c = m.tx.get(x.id); if (c) put(m, 'tx', x.id, { ...c, src: p.dataset.s, cand: [] }); })) { const l = last.find(l => l[0] === 'tx' && l[1] === x.id); if (l && c[1] === x.id && JSON.stringify(l[3]) === JSON.stringify(c[2])) l[3] = c[3]; }
    learnHeard(x, p.dataset.s);
  } catch (e) { fail(e); }
});

// ----- ảnh hóa đơn: nhận dạng chữ ngay trên máy (ocr.js), ảnh không gửi đi đâu -----
// job: ảnh đang đọc (chạy nền, không khóa việc ghi tay). found: ảnh đã đọc xong, chờ tấm trượt trống.
let queue = [], count = 0, job = null, found = null;
const stopped = ac => new Promise((_, no) => ac.signal.addEventListener('abort', () => no({ code: 'abort' }), { once: true }));
function status(t, p) {
  $('reading').hidden = !t; $('shot').hidden = !!t; $$('.ocrT').forEach(e => e.textContent = t); $('reading').querySelector('.track i').style.width = (p || 0) * 100 + '%';
  $('ocr').hidden = !t; // nằm dưới tấm trượt khi đang mở
}
async function readReceipt(f, ac) {
  if (!window.OCR || OCR.available === false) throw { code: 'net' };
  const halt = stopped(ac); halt.catch(() => { }); let best = null;
  for (const mode of ['6', '4']) { // thử cách đọc thứ hai khi chưa thấy dòng tổng tiền
    const t = await Promise.race([OCR.text(f, { mode, signal: ac.signal, onProgress: (p, l) => job && job.ac === ac && status(l || 'Đang đọc hóa đơn…', p) }), halt]);
    const r = VN.receipt(t, live(), new Date(), rules);
    if (!best || r.sure && !best.sure || r.amount && !best.amount) best = r;
    if (best.sure) break;
  }
  return best;
}
async function nextReceipt() {
  if (job || found || !queue.length || $('dT').open && edit && edit.img) return;
  const j = job = { ac: new AbortController() }, f = queue.shift(), url = URL.createObjectURL(f), no = count > 1 ? ` (ảnh ${count - queue.length}/${count})` : '';
  status('Đang mở ảnh…'); let x = { type: 'chi', amount: 0, desc: '', cat: VN.OTHER.chi, date: today(), cand: [], options: [] }, msg;
  try {
    x = await readReceipt(f, j.ac);
    msg = !x.amount ? 'Chưa đọc ra số tiền, bạn điền giúp.' : x.sure ? 'Đã đọc từ ảnh. Xem lại rồi chạm Lưu.' : 'Chưa chắc dòng nào là tổng tiền, bạn kiểm tra lại.';
    if (x.amount && !x.dated) msg += ' Ảnh không rõ ngày nên để hôm nay.';
  } catch (e) {
    const c = e && e.code;
    if (c === 'abort') { URL.revokeObjectURL(url); msg = null; }
    else msg = c === 'timeout' ? 'Bộ đọc chữ không phản hồi. Xem ảnh rồi điền tay, hoặc thử lại khi mạng tốt hơn.' : c === 'net' ? (navigator.onLine === false ? 'Đang mất mạng: cần mạng lần đầu để đọc ảnh, sau đó đọc được cả khi không có mạng. Bạn xem ảnh rồi điền tay nhé.' : 'Chưa tải được bộ đọc chữ. Kiểm tra mạng, hoặc xem ảnh rồi điền tay.') : 'Không đọc được ảnh này, bạn điền tay giúp.';
  }
  job = null; status('');
  if (msg === null) return pump();
  found = { x: { ...x, id: null, img: url }, msg: msg + no };
  if (top1() && way !== 'chup') status('Đã đọc xong ảnh, sẽ mở khi bạn đóng ô đang dùng.', 1); // không đè lên khoản đang sửa dở
  pump();
}
$$('.ocrX').forEach(b => b.onclick = () => { queue = []; if (job) { job.ac.abort(); toast('Đã hủy đọc ảnh.'); } });
const addImages = fs => { fs = [...fs].filter(f => f.type.startsWith('image/') || /\.(heic|jpe?g|png|webp)$/i.test(f.name)); if (!fs.length) return; if (!queue.length && !job && !found && !$('dT').open) count = 0; queue.push(...fs); count += fs.length; nextReceipt(); };
$('cam').onclick = () => $('camF').click(); $('pic').onclick = () => $('picF').click();
$('camF').onchange = $('picF').onchange = e => { addImages(e.target.files); e.target.value = ''; };
document.addEventListener('paste', e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])]; if (f.length) { e.preventDefault(); addImages(f); } });
$('dT').addEventListener('close', () => {
  if ($('dT').open) return; const x = edit; edit = null;
  if (x && x.img) { URL.revokeObjectURL(x.img); $('rcImg').removeAttribute('src'); }
  // Đóng mà chưa lưu khoản đang hỏi: thôi hỏi, các khoản còn lại vẫn nằm trong ô nhập
  if (x && x.ask1 && pend && pend.items.includes(x.ask1)) { asking = false; toast(`Còn ${pend.items.length} khoản chưa lưu`, () => openG('go'), 'Mở lại'); }
  if (found) status(''); pump();
});
$('dS').addEventListener('close', () => { if ($('dS').open) return; afterS = null; if (found) status(''); pump(); });
$('rcImg').onclick = () => $('rcImg').classList.toggle('big');
$('rcAmt').onclick = e => { const b = e.target.closest('button'); if (b) { setAmt(vnd(+b.dataset.v)); err(''); } };
if (!VN.receipt || !window.WebAssembly) document.querySelector('[data-way=chup]').hidden = true;
// #mau: đọc thử một hóa đơn vẽ sẵn để kiểm tra máy
if (location.hash === '#mau') {
  const c = document.createElement('canvas'), L = ['HÓA ĐƠN MẪU', 'BÁCH HÓA XANH', 'Ngày: ' + today().split('-').reverse().join('/') + ' 19:32', 'Thịt heo ba rọi|89.000', 'Rau muống|12.000', 'Sữa tươi|64.000', 'Giảm giá|-15.000', 'TỔNG TIỀN THANH TOÁN|150.000', 'Tiền khách đưa|200.000', 'Tiền thừa|50.000'];
  c.width = 720; c.height = 560; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 720, 560); x.fillStyle = '#111'; x.font = '26px Arial,sans-serif';
  L.forEach((l, i) => { const [a, b] = l.split('|'); x.textAlign = 'left'; x.fillText(a, 36, 60 + i * 50); if (b) { x.textAlign = 'right'; x.fillText(b, 684, 60 + i * 50); } });
  setTimeout(() => c.toBlob(b => addImages([new File([b], 'mau.png', { type: 'image/png' })])), 300);
}

// ----- nguồn tiền -----
// Gợi ý tên thẻ, ngân hàng, ví từ cards.js; gõ không dấu, tên tắt hoặc một phần tên đều được
let afterS = null;
let catalog = null, sugAt = -1;
const options = kind => {
  catalog = catalog || { the: (window.CARDS || []).flatMap(b => b.cards.map(c => ({ name: b.bank + ' ' + c, find: ' ' + squash(b.bank + ' ' + c + ' ' + b.find), head: squash(b.bank + ' ' + c), old: b.old }))),
    tk: (window.CARDS || []).filter(b => !b.old && !/credit|finance|saison|jaccs|mirae/i.test(b.bank)).map(b => ({ name: b.bank, find: ' ' + squash(b.bank + ' ' + b.find), head: squash(b.bank) })),
    vi: (window.WALLETS || []).map(n => ({ name: n, find: ' ' + squash(n), head: squash(n) })) };
  return catalog[kind] || [];
};
function suggest() {
  $('nKy').hidden = radio('nKind') !== 'the';
  const kind = radio('nKind'), q = squash($('nName').value), words = q.split(' ').filter(Boolean), list = options(kind);
  $('nName').placeholder = { the: 'Gõ ngân hàng hoặc tên thẻ, ví dụ: vpbank', tk: 'Gõ tên ngân hàng', vi: 'Ví dụ: MoMo', mat: 'Ví dụ: Tiền mặt ở nhà' }[kind];
  // Chữ gõ liền cũng khớp: "vpbankz", "supercard"
  const tight = q.replace(/ /g, ''), hit = !q ? [] : list.map((o, i) => ({ o, i, s: o.head === q ? 0 : o.head.startsWith(q) ? 1 : words.every(w => (' ' + o.head).includes(' ' + w)) ? 2 : words.every(w => o.find.includes(' ' + w)) ? 3 : tight.length > 3 && o.head.replace(/ /g, '').includes(tight) ? 4 : 9 })).filter(x => x.s < 9).sort((a, b) => a.s - b.s || !!a.o.old - !!b.o.old || a.i - b.i);
  const done = hit.length === 1 && hit[0].s === 0, have = new Set(srcs.filter(s => !editS || s.id !== editS.id).map(s => s.kind + squash(s.name)));
  sugAt = -1; $('sug').hidden = !hit.length || done; $('nName').setAttribute('aria-expanded', String(!$('sug').hidden)); $('nName').removeAttribute('aria-activedescendant');
  $('sug').innerHTML = done ? '' : hit.slice(0, 60).map(({ o }, i) => { const h = have.has(kind + o.head); return `<button type="button" role="option" id="sug${i}" aria-selected="false" data-n="${E(o.name)}"${h ? ' disabled' : ''}>${E(o.name)}${h ? '<small>đã có</small>' : o.old ? '<small>đã ngừng</small>' : ''}</button>`; }).join('');
  $('sug').scrollTop = 0;
  $('sugN').textContent = q && list.length && !hit.length ? 'Không có trong danh sách, bạn cứ gõ tên rồi bấm Lưu.' : '';
}
const pickName = n => { $('nName').value = n; $('sug').hidden = true; $('sugN').textContent = ''; $('nName').setAttribute('aria-expanded', 'false'); };
$('nName').oninput = suggest; $('nKind').onchange = suggest;
$('sug').onclick = e => { const b = e.target.closest('[data-n]'); if (b && !b.disabled) { pickName(b.dataset.n); $('nName').blur(); } };
$('nName').onkeydown = e => {
  const a = $('sug').hidden ? [] : [...$('sug').querySelectorAll('button:not(:disabled)')]; if (!a.length || e.isComposing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugAt = e.key === 'ArrowDown' ? (sugAt + 1) % a.length : (Math.max(sugAt, 0) + a.length - 1) % a.length; a.forEach((b, i) => { b.classList.toggle('on', i === sugAt); b.setAttribute('aria-selected', String(i === sugAt)); }); a[sugAt].scrollIntoView({ block: 'nearest' }); $('nName').setAttribute('aria-activedescendant', a[sugAt].id); }
  else if (e.key === 'Enter' && sugAt >= 0) { e.preventDefault(); pickName(a[sugAt].dataset.n); }
  else if (e.key === 'Escape') { e.preventDefault(); $('sug').hidden = true; }
};
const errS = t => { $('nErr').textContent = t || ''; $('nErr').hidden = !t; };
function openS(s, then) { hush(); errS(''); editS = s; $('hS').textContent = s ? 'Sửa nguồn tiền' : 'Thêm nguồn tiền'; $('nName').value = s ? s.name : ''; radio('nKind', s ? s.kind : 'the'); $('nAlias').value = s ? s.alias || '' : ''; const dayOpts = [['', 'Chưa có'], ...Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? 'Cuối tháng' : 'Ngày ' + (i + 1)])]; $('nChot').innerHTML = opts(dayOpts, s && s.chot || ''); $('nHan').innerHTML = opts(dayOpts, s && s.han || ''); $('nPnT').innerHTML = opts([['', 'Chưa có'], ...Array.from({ length: 12 }, (_, i) => [i + 1, 'Tháng ' + (i + 1)])], s && s.pnT || ''); $('nPnN').value = s && s.pnN ? vnd(s.pnN) : ''; $('nHide').hidden = !s; $('nMau').hidden = !!s || !(window.PERKS || []).length; suggest(); $('sug').hidden = true; $('sugN').textContent = ''; show($('dS'), 'hS'); afterS = then || null; if (!s) $('nName').focus(); }
const sBody = s => ({ name: s.name, kind: s.kind, alias: s.alias || '', order: s.order || 0, hidden: !!s.hidden, ...(s.im ? { im: 1 } : {}), ...cardExtra(s) }); // im: không nhắc nhập thẻ này
// chot: ngày sao kê · han: ngày hạn trả · sk: { ngày chốt: số ngân hàng báo } · uu: ưu đãi. Chỉ giữ giá trị hợp lệ, dùng chung cho lưu và nạp bản sao
const okMau = v => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v); // mã thẻ trong danh mục ưu đãi (mau-the.js)
function cardExtra(s) {
  const o = {}, n = v => Number.isSafeInteger(v) && v > 0 ? v : 0; if (THE.okDay(s.chot)) o.chot = s.chot; if (THE.okDay(s.han)) o.han = s.han; if (Number.isInteger(s.pnT) && s.pnT >= 1 && s.pnT <= 12) o.pnT = s.pnT; if (n(s.pnN)) o.pnN = s.pnN; /* phí năm từ danh mục có thể chưa có tháng: yearly() suy tháng từ lần thu trước */ // pnT, pnN: tháng và số tiền phí thường niên
 
  const sk = s.sk && typeof s.sk === 'object' ? Object.entries(s.sk).filter(([d, v]) => realDate(d) && Number.isSafeInteger(v)).sort().slice(-24) : []; if (sk.length) o.sk = Object.fromEntries(sk);
  const uu = (Array.isArray(s.uu) ? s.uu : []).filter(u => u && typeof u === 'object' && Number.isFinite(u.pt) && u.pt > 0 && u.pt <= 100).slice(0, 20).map(u => ({ id: str(u.id).slice(0, 40) || uid(), ten: str(u.ten).slice(0, 80) || 'Ưu đãi', kieu: u.kieu === 'diem' ? 'diem' : 'tien', pt: u.pt, gia: Number.isFinite(u.gia) && u.gia > 0 ? u.gia : 0, cats: (Array.isArray(u.cats) ? u.cats : []).filter(c => typeof c === 'string').slice(0, 20), noi: str(u.noi).slice(0, 300), tran: n(u.tran), toi: n(u.toi), ...(n(u.min1) ? { min1: n(u.min1) } : {}), ...(u.nhom && n(u.trannhom) ? { trannhom: n(u.trannhom) } : {}), ...(window.MCC && MCC.clean(u.mcc) ? { mcc: MCC.clean(u.mcc) } : {}), ...(window.MCC && MCC.clean(u.trumcc) ? { trumcc: MCC.clean(u.trumcc) } : {}), ky: u.ky === 'thang' ? 'thang' : 'sk', het: realDate(u.het) ? u.het : '', nhom: str(u.nhom).slice(0, 40), ghi: str(u.ghi).slice(0, 400), nguon: /^https:\/\//.test(u.nguon) ? str(u.nguon).slice(0, 300) : '', ...(okMau(u.tu) ? { tu: u.tu } : {}) })); if (uu.length) o.uu = uu;
  // mau: thẻ gắn danh mục ưu đãi (mau-the.js), mauKiem: ngày kiểm điều khoản đã dùng, mauBo: tên ưu đãi danh mục người dùng đã xoá
  // mauKhong: người dùng đã bấm Hoàn tác khi sổ tự gắn danh mục cho thẻ này, không tự gắn lại
  if (s.mauKhong === 1 && !okMau(s.mau)) o.mauKhong = 1;
  if (okMau(s.mau) && typeof s.mauGoi === 'string' && /^[a-z0-9-]{1,20}$/.test(s.mauGoi)) o.mauGoi = s.mauGoi;
  if (okMau(s.mau) && Array.isArray(s.mauChon)) { const ch = s.mauChon.filter(t => typeof t === 'string' && t).map(t => t.slice(0, 80)).slice(0, 10); if (ch.length) o.mauChon = ch; }
  if (okMau(s.mau)) { o.mau = s.mau; if (realDate(s.mauKiem)) o.mauKiem = s.mauKiem; const bo = (Array.isArray(s.mauBo) ? s.mauBo : []).filter(t => typeof t === 'string' && t).map(t => t.slice(0, 80)).slice(0, 20); if (bo.length) o.mauBo = bo; }
  return o;
}
$('add').onclick = () => openS(null);
$('v-card').addEventListener('click', e => {
  const gt = e.target.closest('[data-gtx]'), gx = gt && all.find(x => x.id === gt.dataset.gtx); if (gx) return openTx(gx);
  const b = e.target.closest('[data-c2]'), u = e.target.closest('[data-uu]'), s = srcs.find(s => s.id === cardId); if (!s || !b && !u) return;
  if (u) return openU(s, (s.uu || []).find(x => x.id === u.dataset.uu));
  const t = THE.status(s, all, today());
  ({ ngay: () => { openS(s); $('nChot').focus(); }, uu: () => openU(s), doi: () => openK(s),
    tra: () => openTx({ id: null, type: 'chuyen', amount: t.old.left, desc: 'Trả nợ thẻ ' + s.name, cat: VN.OTHER.chuyen, date: today(), src: '', to: s.id, cand: [] }, 'Chọn tài khoản bạn dùng để trả, rồi chạm Lưu. Khoản này là chuyển tiền, không tính vào chi.') })[b.dataset.c2]();
});
// Đối chiếu với số ngân hàng báo
let recS = null;
function openK(s) { hush(); recS = s; const t = THE.status(s, all, today()); $('kT').textContent = `${s.name}, kỳ ${dm(t.old.from)} đến ${dm(t.old.to)}`; $('kAmt').value = kShow(t.old.bank); $('kErr').hidden = true; if (!$('kNeg')) $('kAmt').closest('label').insertAdjacentHTML('afterend', '<p class="foot">Thẻ đang dư (sao kê ghi số âm hoặc “CR”)? <button type="button" class="pill" id="kNeg">Thêm hoặc bỏ dấu trừ</button></p>'); drawK(); show($('dK'), 'hK'); if (t.old.bank === null) $('kAmt').focus(); }
function drawK() {
  recS = srcs.find(s => s.id === recS.id); const o = THE.status(recS, all, today()).old; $('kDel').hidden = o.bank === null; if (o.bank === null) return $('kOut').innerHTML = `<p class="foot">Sổ đang có ${vnd(o.book)}đ trong kỳ này.</p>`;
  const d = THE.diff(recS, all, o, o.bank), say = { ngoai: x => `“${E(x.desc)}” ${vnd(x.amount)}đ ngày ${dm(x.date)} nằm sát ngoài kỳ, ngân hàng có thể tính vào kỳ này`, mep: x => `“${E(x.desc)}” ${vnd(x.amount)}đ ngày ${dm(x.date)} nằm sát mép kỳ, ngân hàng có thể tính sang kỳ khác`, thua: x => `“${E(x.desc)}” ${vnd(x.amount)}đ ngày ${dm(x.date)} đúng bằng phần lệch`, doi: x => `“${E(x.desc)}” ${vnd(x.amount)}đ ngày ${dm(x.date)} có hai khoản giống hệt` };
  $('kOut').innerHTML = !d.gap ? `<p class="found ok">${ic('check')}<span>Khớp, đúng ${o.bank < 0 ? 'thẻ dư ' + vnd(-o.bank) : vnd(o.bank)}đ</span></p>` : `<p class="found">Sổ ${d.gap > 0 ? 'thiếu' : 'thừa'} ${vnd(Math.abs(d.gap))}đ</p><p class="foot">Sổ có ${signed(o.book)}đ, ngân hàng báo ${o.bank < 0 ? `thẻ dư ${vnd(-o.bank)}đ (không phải trả). Phần lệch có thể là tiền bạn trả dư từ kỳ trước` : vnd(o.bank) + 'đ'}.</p>${d.hints.length ? `<h3 class="q1">Nên xem trước</h3><div class="group">${d.hints.map(h => h.k === 'trong' ? `<button type="button" class="cell" data-kimp><i class="tile">${ic('import')}</i><span>Từ ${dm(h.from)} đến ${dm(h.to)} không có khoản nào<small>Chạm để nhập thêm ảnh</small></span>${ic('right')}</button>` : `<button type="button" class="cell" data-ktx="${E(h.x.id)}">${catIc(h.x.cat)}<span>${say[h.k](h.x)}</span>${ic('right')}</button>`).join('')}</div>` : '<p class="foot">Chưa thấy khoản nào khớp đúng phần lệch. Có thể do phí, lãi, hoặc nợ kỳ trước chưa trả hết.</p>'}<p class="foot">Sổ chỉ gợi ý, không tự thêm hay bớt khoản nào.</p>`;
}
const setCard = (id, f) => commit(m => { const c = m.src.get(id); if (c) put(m, 'src', id, sBody({ ...c, ...f(c) })); });
// Số ngân hàng báo: số âm khi thẻ dư có ("-250.000", "(250.000)", "dư 250.000", "250.000 CR")
const kShow = b => b === null ? '' : b < 0 ? '-' + vnd(-b) : vnd(b);
function kNum(raw) {
  let v = raw.normalize('NFC').trim(), neg = false, m;
  if ((m = /^(?:(?:dư|du)\s+)?(?:nợ|no)(?:\s+(?:cuối kỳ|cuoi ky))?\s*:?\s*(.+)$/i.exec(v)) || (m = /^(.+?)\s*\(?\s*(?:dr|dư nợ|du no|nợ|no)\s*\)?\.?$/i.exec(v))) v = m[1].trim(); // dư nợ, DR: số dương
  else if ((m = /^\(\s*(.+?)\s*\)$/.exec(v)) || (m = /^[-−–]\s*(.+)$/.exec(v)) || (m = /^(?:thẻ\s+)?(?:dư|du)(?:\s+(?:có|co))?\s*:?\s*(.+)$/i.exec(v)) || (m = /^(.+?)\s*\(?\s*(?:dư có|dư|du co|du|cr)\s*\)?\.?$/i.exec(v))) { neg = true; v = m[1].trim(); }
  if (/^[0\s.,]+(đ|₫)?$/.test(v)) return 0; const n = money(v); return typeof n === 'string' ? n : neg ? -n : n;
}
$('fK').onsubmit = e => { e.preventDefault(); const n = kNum($('kAmt').value); if (typeof n === 'string') { $('kErr').textContent = n; $('kErr').hidden = false; return; } $('kErr').hidden = true; $('kAmt').blur(); $('kAmt').value = kShow(n); const to = THE.status(recS, all, today()).old.key; try { const ch = setCard(recS.id, c => ({ sk: { ...c.sk, [to]: n } })); drawK(); toast(n < 0 ? `Đã lưu: thẻ dư ${vnd(-n)}đ` : `Đã lưu số đối chiếu ${vnd(n)}đ`, () => { back(ch)(); if ($('dK').open && recS) { $('kAmt').value = kShow(THE.status(srcs.find(s => s.id === recS.id) || recS, all, today()).old.bank); drawK(); } }); } catch (e) { $('kErr').textContent = why(e); $('kErr').hidden = false; } };
$('dK').addEventListener('click', e => { if (!e.target.closest('#kNeg')) return; const v = $('kAmt').value.trim(); $('kAmt').value = /^[-−]/.test(v) ? v.replace(/^[-−]\s*/, '') : '-' + v.replace(/^(?:thẻ\s+)?(?:dư|du)(?:\s+(?:có|co))?\s*:?\s*/i, ''); $('kAmt').focus(); });
$('kDel').onclick = () => { const to = THE.status(recS, all, today()).old.key; try { const ch = setCard(recS.id, c => { const sk = { ...c.sk }; delete sk[to]; return { sk }; }); $('dK').close(); toast('Đã xóa số đối chiếu', back(ch)); } catch (e) { fail(e); } };
$('kOut').onclick = e => { const t = e.target.closest('[data-ktx]'), i = e.target.closest('[data-kimp]'), x = t && all.find(x => x.id === t.dataset.ktx); if (x) openTx(x); if (i) { $('dK').close(); openI(recS.id); } };
// Thêm, sửa một ưu đãi
let uS = null, uE = null, uCats = new Set();
const offers = s => { const H = THE.mauHit(s.name, window.PERKS || [], window.CARDS || []); return (window.PERKS || []).map((p, i) => ({ p, i, hit: H[i] })); }; // chỉ gợi ý nút khi khớp cả ngân hàng và tên thẻ
function openU(s, u) {
  hush(); uS = s; uE = u || null; const v = u || { ten: '', kieu: 'tien', pt: '', gia: 0, cats: [], noi: '', tran: 0, toi: 0, ky: 'sk', het: '', ghi: '' };
  $('hU').textContent = u ? 'Sửa ưu đãi' : 'Thêm ưu đãi'; $('uErr').hidden = true; $('uTen').value = v.ten; radio('uKieu', v.kieu); $('uPt').value = v.pt ? String(v.pt).replace('.', ',') : ''; $('uGia').value = v.gia ? String(v.gia).replace('.', ',') : ''; $('uNoi').value = v.noi; $('uTran').value = v.tran ? vnd(v.tran) : ''; $('uToi').value = v.toi ? vnd(v.toi) : ''; $('uMin1').value = v.min1 ? vnd(v.min1) : ''; $('uMcc').value = v.mcc || ''; $('uTruMcc').value = v.trumcc || ''; $('uKy').value = v.ky; $('uHet').value = v.het; $('uGhi').value = v.ghi; $('uNhom').value = v.nhom || ''; $('uTranN').value = v.trannhom ? vnd(v.trannhom) : ''; uCats = new Set(v.cats); $('uDel').hidden = !u;
  $('uSrc').innerHTML = v.nguon ? `<a href="${E(v.nguon)}" target="_blank" rel="noopener">Xem điều khoản của ngân hàng</a>` : '';
  const O = u ? [] : offers(s), hit = O.filter(o => o.hit); $('uMau').innerHTML = !O.length ? '' : `${hit.map(o => `<button type="button" class="btn soft wide" data-mau="${o.i}">Dùng mẫu ${E(o.p.the)} (${o.p.uu.length} ưu đãi)</button>${o.p.chac ? '' : '<p class="foot hot">Điều khoản của thẻ này không ghi rõ còn hiệu lực, bạn kiểm lại với ngân hàng.</p>'}`).join('')}<label class="cell row"><span>${hit.length ? 'Mẫu thẻ khác' : 'Lấy theo mẫu'}</span><select id="uPick"><option value="">Chọn thẻ</option>${O.map(o => `<option value="${o.i}">${E(o.p.the)}</option>`).join('')}</select></label>`;
  drawU(); show($('dU'), 'hU');
}
// Nhắc nhẹ khi tên nhóm trùng ưu đãi khác nhưng không gộp trần được (khác kỳ, hoặc điểm chưa có giá trị đồng)
function warnU() {
  let w = $('uWarn'); if (!w) { $('uNhom').closest('label').insertAdjacentHTML('afterend', '<p class="foot hot" id="uWarn" aria-live="polite" hidden></p>'); w = $('uWarn'); }
  const g = $('uGia').value.trim(), t = THE.nhomWarn({ id: uE ? uE.id : '', nhom: $('uNhom').value, kieu: radio('uKieu'), ky: $('uKy').value, gia: +(/^\d{1,3}([.,]\d{3})+$/.test(g) ? g.replace(/[.,]/g, '') : g.replace(',', '.')) || 0 }, uS ? uS.uu : []); w.textContent = t; w.hidden = !t;
}
$('uNhom').addEventListener('input', () => warnU()); $('uKy').addEventListener('change', () => warnU()); $('uGia').addEventListener('input', () => warnU());
function drawU() { warnU(); const diem = radio('uKieu') === 'diem'; $('lGia').hidden = !diem; $('tTran').textContent = diem ? 'Trần mỗi kỳ (điểm)' : 'Trần mỗi kỳ (đồng)'; $('uCat').innerHTML = ['Online', ...VN.catNames('chi').filter(c => c !== INV)].map(c => `<button type="button" class="chip${uCats.has(c) ? ' on' : ''}" aria-pressed="${uCats.has(c)}" data-c="${E(c)}">${E(c)}</button>`).join(''); }
$('uKieu').onchange = drawU; $('uCat').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; uCats.has(b.dataset.c) ? uCats.delete(b.dataset.c) : uCats.add(b.dataset.c); drawU(); };
function addOffer(i) {
  const p = (window.PERKS || [])[i]; if (!p) return;
  try { const id = uS.id, have = new Set((uS.uu || []).map(u => squash(u.ten))), add = p.uu.filter(u => !have.has(squash(u.ten))).slice(0, 20 - (uS.uu || []).length).map(u => ({ ...u, id: uid(), ghi: [u.ghi, p.ghi_chu].filter(Boolean).join('. '), nguon: p.nguon })); if (!add.length) { $('uErr').textContent = (uS.uu || []).length >= 20 ? 'Mỗi thẻ lưu được tối đa 20 ưu đãi.' : 'Thẻ này đã có các ưu đãi trong mẫu.'; $('uErr').hidden = false; return; }
    const ch = setCard(id, c => ({ uu: [...(c.uu || []), ...add] })); $('dU').close(); toast(`Đã thêm ${add.length} ưu đãi, theo điều khoản xem ngày ${p.kiem.split('-').reverse().join('/')}. Bạn kiểm lại giúp`, back(ch)); } catch (e) { $('uErr').textContent = why(e); $('uErr').hidden = false; }
}
// ----- Chọn thẻ bạn có: tạo thẻ (hoặc gắn vào thẻ trùng tên đã có) kèm ưu đãi theo danh mục, tự cập nhật về sau -----
let mSel = new Map(); // id thẻ danh mục -> ngày sao kê người dùng chọn ('' = chưa biết)
function openM() { if ($('dS').open) $('dS').close(); hush(); mSel = new Map(); $('mQ').value = ''; $('mErr').hidden = true; drawM(); show($('dM'), 'hM'); }
function drawM() {
  const L = mauL(), F = MAU.find(L, $('mQ').value), dayOpts = [['', 'Chưa biết'], ...Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? 'Cuối tháng' : 'Ngày ' + (i + 1)])], g = new Map();
  F.forEach(p => { if (!g.has(p.bank)) g.set(p.bank, []); g.get(p.bank).push(p); });
  $('mL').innerHTML = !F.length ? `<p class="empty">Chưa có thẻ khớp “${E($('mQ').value)}” trong danh mục. Bạn vẫn có thể <button type="button" class="link" data-do="the">tự nhập tên thẻ</button>.</p>`
    : [...g].sort((a, b) => a[0].localeCompare(b[0], 'vi')).map(([b, A]) => `<h3 class="bkH">${E(b)}</h3><div class="group">${A.map(p => {
      const on = mSel.has(p.id), c = MAU.same(srcs, p, window.CARDS || []), het = MAU.het(p, today()), need = on && !p.chot && !(c && c.chot);
      return `<label class="cell row"><span>${E(p.the)}<small>${p.uu.length} ưu đãi · kiểm ${dmy(p.kiem)}${p.chac === false ? ' · chưa chắc còn hiệu lực' : ''}${het ? ' · đã hết hạn' : ''}${c ? ` · gắn vào “${E(c.name)}” đã có` : ''}</small></span><input type="checkbox" class="sw" role="switch" data-mid="${E(p.id)}"${on ? ' checked' : ''}></label>${need ? `<div class="mCh"><label for="mc-${E(p.id)}">Ngày sao kê</label><select id="mc-${E(p.id)}" data-mchot="${E(p.id)}">${opts(dayOpts, mSel.get(p.id) || '')}</select><small class="foot">Xem trên sao kê hoặc app ngân hàng. Chưa biết thì sổ tính theo tháng.</small></div>` : ''}`;
    }).join('')}</div>`).join('') + '<p class="foot">Danh mục do sổ tra từ trang chính thức của ngân hàng và cập nhật hằng tháng. Ưu đãi bạn tự sửa sẽ được giữ nguyên.</p>';
  const n = mSel.size; $('mOk').disabled = !n; $('mOk').textContent = n ? `Thêm ${n} thẻ` : 'Chọn ít nhất một thẻ';
}
$('mQ').addEventListener('input', drawM);
$('mL').addEventListener('change', e => {
  const t = e.target.closest('[data-mid]'), c = e.target.closest('[data-mchot]');
  if (t) { t.checked ? mSel.set(t.dataset.mid, '') : mSel.delete(t.dataset.mid); drawM(); const x = $('mL').querySelector(`[data-mid="${t.dataset.mid}"]`); if (x) x.focus(); }
  if (c) mSel.set(c.dataset.mchot, c.value);
});
$('mOk').onclick = () => {
  const L = mauL(), pick = [...mSel].map(([id, chot]) => ({ p: L.find(x => x.id === id), chot: +chot || 0 })).filter(o => o.p); if (!pick.length) return;
  let made = 0, linked = 0, nu = 0, first = '';
  try {
    const ch = commit(m => pick.forEach(({ p, chot }, i) => {
      const c = MAU.same([...m.src].map(([id, x]) => ({ ...x, id })), p, window.CARDS || []);
      if (c) { const base = { ...m.src.get(c.id), ...(chot && !c.chot ? { chot } : {}) }, o = MAU.apply(base, p, true); put(m, 'src', c.id, sBody({ ...base, ...o })); linked++; nu += o.uu.filter(u => u.tu).length; first = first || c.id; }
      else { const id = uid(), base = { name: p.the.slice(0, 60), kind: 'the', alias: '', order: Date.now() + i, ...(chot ? { chot } : {}) }, o = MAU.apply(base, p, true); put(m, 'src', id, sBody({ ...base, ...o })); made++; nu += o.uu.length; first = first || id; }
    }));
    $('dM').close(); if (pick.length === 1) { cardId = first; go('card', true); } else go('cards');
    toast([made ? `Đã thêm ${made} thẻ` : '', linked ? `gắn danh mục cho ${linked} thẻ đã có` : ''].filter(Boolean).join(', ') + `, ${nu} ưu đãi tự cập nhật`, back(ch));
  } catch (e) { $('mErr').textContent = why(e); $('mErr').hidden = false; }
};
// Thẻ cũ khớp tên danh mục: gắn 1 chạm (bỏ các ưu đãi chép từ mẫu kiểu cũ cùng nguồn để không trùng)
function mauLink(id) {
  const c = srcs.find(x => x.id === id), p = MAU.hit(c, mauL(), window.CARDS || []); if (!p) return;
  try { let n = 0; const ch = setCard(id, x => { const o = MAU.apply(x, p, true); n = o.uu.filter(u => u.tu).length; return o; }); toast(`Đã gắn ${n} ưu đãi theo điều khoản ${p.the}, tự cập nhật về sau`, back(ch)); } catch (e) { fail(e); }
}
// Mở app: thẻ đã ghi từ trước (chưa gắn danh mục) mà tên khớp một thẻ trong danh mục thì tự gắn: ưu đãi danh mục thay các ưu đãi cùng tên,
// ưu đãi khác người dùng tự thêm giữ nguyên. Hoàn tác thì đánh dấu mauKhong để không tự gắn lại.
function mauTuGan() {
  const L = mauL(); if (!L.length) return;
  const A = srcs.filter(c => c.kind === 'the' && !c.hidden && !c.mau && c.mauKhong !== 1).map(c => ({ c, p: MAU.hit(c, L, window.CARDS || []) })).filter(x => x.p);
  if (!A.length) return;
  try {
    const ch = commit(m => A.forEach(({ c, p }) => { const x = m.src.get(c.id); if (x) put(m, 'src', c.id, sBody({ ...x, ...MAU.apply({ ...x, id: c.id }, p, true) })); }));
    const ten = A.map(x => x.c.name).slice(0, 3).join(', ') + (A.length > 3 ? '…' : '');
    toast(`Đã áp ưu đãi mới theo điều khoản ngân hàng cho ${A.length === 1 ? 'thẻ ' + ten : A.length + ' thẻ: ' + ten}, tự cập nhật về sau`, () => {
      try { revert(ch); commit(m => A.forEach(({ c }) => { const x = m.src.get(c.id); if (x) put(m, 'src', c.id, sBody({ ...x, mauKhong: 1 })); })); } catch (e) { fail(e); }
    });
  } catch (e) { console.error(e); }
}
// Mở app: danh mục có ngày kiểm mới hơn thì cập nhật ưu đãi các thẻ đã gắn (giữ ưu đãi người dùng tự thêm/sửa), báo một lần, hoàn tác được
function mauSync() {
  mauTuGan();
  const L = mauL(), D = L.length ? MAU.due(srcs, L) : []; if (!D.length) return;
  try {
    // Danh mục kiểm lại hằng tháng nên ngày kiểm đổi dù điều khoản giữ nguyên: chỉ báo thẻ có ưu đãi thật sự đổi, còn lại cập nhật lặng lẽ
    const sig = uu => JSON.stringify((uu || []).filter(u => u.tu).map(({ id, ...r }) => r)), doi = [];
    const ch = commit(m => D.forEach(d => { const c = m.src.get(d.id), p = c && L.find(x => x.id === c.mau); if (!p) return; const n = MAU.apply({ ...c, id: d.id }, p, false); if (sig(n.uu) !== sig(c.uu)) doi.push(d); put(m, 'src', d.id, sBody({ ...c, ...n })); }));
    if (doi.length) toast(doi.length === 1 ? `Ưu đãi thẻ ${doi[0].name} đã cập nhật theo điều khoản ${dm(doi[0].kiem)}` : `Đã cập nhật ưu đãi ${doi.length} thẻ theo điều khoản mới của ngân hàng`, back(ch));
  } catch (e) { console.error(e); }
}
$('uMau').onclick = e => { const b = e.target.closest('[data-mau]'); if (b) addOffer(+b.dataset.mau); }; $('uMau').onchange = e => { if (e.target.value !== '') addOffer(+e.target.value); e.target.value = ''; };
$('fU').onsubmit = e => {
  e.preventDefault(); const bad = (t, el) => { $('uErr').textContent = t; $('uErr').hidden = false; el.focus(); }, dec = id => +$(id).value.trim().replace(/%/g, '').replace(',', '.'), amt0 = id => { const v = $(id).value.trim(); return !v || /^0+$/.test(v) ? 0 : money(v); };
  const pt = dec('uPt'), tran = amt0('uTran'), toi = amt0('uToi'), min1 = amt0('uMin1'), tranN = amt0('uTranN'), giaT = $('uGia').value.trim(), gia = !giaT ? 0 : /^\d{1,3}([.,]\d{3})+$/.test(giaT) ? +giaT.replace(/[.,]/g, '') : dec('uGia');
  if (!(pt > 0 && pt <= 100)) return bad('Nhập phần trăm từ 0 đến 100, ví dụ 10 hoặc 0,5.', $('uPt')); if (typeof tran === 'string') return bad(tran, $('uTran')); if (typeof toi === 'string') return bad(toi, $('uToi')); if (typeof min1 === 'string') return bad(min1, $('uMin1')); if (typeof tranN === 'string') return bad(tranN, $('uTranN')); if (!(gia >= 0)) return bad('Giá trị một điểm phải là số, ví dụ 1 hoặc 0,5.', $('uGia'));
  const u = { ...(uE || {}), id: uE ? uE.id : uid(), ten: $('uTen').value.trim() || (uCats.size ? [...uCats][0] : $('uNoi').value.trim() || 'Mọi chi tiêu'), kieu: radio('uKieu'), pt, gia, cats: [...uCats], noi: $('uNoi').value.trim(), tran, toi, min1, mcc: $('uMcc').value.trim(), trumcc: $('uTruMcc').value.trim(), ky: $('uKy').value, het: $('uHet').value, nhom: $('uNhom').value.trim(), trannhom: $('uNhom').value.trim() ? tranN : 0, ghi: $('uGhi').value.trim() };
  delete u.tu; // sửa ưu đãi lấy từ danh mục: thành của người dùng, lần cập nhật danh mục sau không ghi đè
  if (!uE && (uS.uu || []).length >= 20) return bad('Mỗi thẻ lưu được tối đa 20 ưu đãi.', $('uTen'));
  try { const ch = setCard(uS.id, c => ({ uu: uE ? (c.uu || []).map(x => x.id === u.id ? u : x) : [...(c.uu || []), u], ...(uE && uE.tu && uE.tu === c.mau ? { mauBo: [...(c.mauBo || []), uE.ten] } : {}) })); $('dU').close(); toast((uE ? 'Đã sửa ' : 'Đã thêm ') + u.ten, back(ch)); } catch (e) { bad(why(e), $('uTen')); }
};
$('uDel').onclick = () => { try { const u = uE, ch = setCard(uS.id, c => ({ uu: (c.uu || []).filter(x => x.id !== u.id), ...(u.tu && u.tu === c.mau ? { mauBo: [...(c.mauBo || []), u.ten] } : {}) })); $('dU').close(); toast('Đã xóa ' + u.ten, back(ch)); } catch (e) { fail(e); } };
// Báo cáo và khoản lặp
const lapRead = () => { try { const a = JSON.parse(localStorage.getItem(PRE + 'lap') || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch (e) { return []; } };
const lapWrite = a => { try { localStorage.setItem(PRE + 'lap', JSON.stringify(a.slice(-200))); dbBao(); return true; } catch (e) { return false; } };
function openB() { hush(); drawB(); show($('dB'), 'hB'); }
function drawB() {
  // Thanh tab loại báo cáo (bc.js). Tab khác Tháng: tệp bc-*.js vẽ
  const BCx = window.BC, tab = BCx ? BCx.cur() : 'thang';
  if (BCx) $('bcT').innerHTML = BCx.tabs().filter(t => t.id === 'thang' || t.ve).map(t => `<button type="button" role="tab" class="chip${t.id === tab ? ' on' : ''}" aria-selected="${t.id === tab}" data-bct="${t.id}">${E(t.ten)}</button>`).join('');
  if (BCx && tab !== 'thang') { $('bao').innerHTML = BCx.ve(tab, { all, ym, today: today(), srcs, rules, S: window.SO, H: BAO.h, mShort, short }); return; }
  const r = BAO.report(all, ym, today()), top = Math.max(1, ...r.months.map(m => m.net)), T = mShort(r.ym).toLowerCase(), P = mShort(r.pm).toLowerCase(), old = r.cur ? stale().filter(o => all.some(x => x.src === o.s.id && x.ym === r.pm)) : [], rep = BAO.repeats(all, today(), lapRead());
  const line = o => `<small>${E(o.name)} ${o.d > 0 ? '+' : '−'}${vnd(Math.abs(o.d))}đ${!o.m ? ', tháng trước chưa có' : o.n !== o.m ? `, ${o.n} lần thay vì ${o.m}` : ''}</small>`, part = (c, s) => `<button type="button" class="cell" data-bcat="${E(c.cat)}">${catIc(c.cat)}<span>${E(c.cat)}${(c.why || []).map(line).join('')}</span><b class="n ${s > 0 ? 'hot' : 'amt thu'}">${s > 0 ? '+' : '−'}${vnd(Math.abs(c.d))}</b></button>`;
  $('bao').innerHTML = `<section class="bk" aria-label="Đã chi 6 tháng"><div class="bars" role="img" aria-label="${E(r.months.map(m => `${mShort(m.ym)}: ${vnd(Math.max(0, m.net))} đồng`).join(', '))}">${r.months.map(m => `<span class="${m.ym === r.ym ? 'on' : ''}"><b class="n">${m.has ? short(m.net) : ''}</b><i style="height:${Math.max(m.has ? 2 : 0, m.net / top * 100)}%"></i><em>T${+m.ym.slice(5)}</em></span>`).join('')}</div>`
    + (r.avg !== null ? `<p class="foot">Trung bình ${r.avgN} tháng trước: ${vnd(r.avg)}đ mỗi tháng. Đã trừ hoàn tiền, không gồm tích sản.</p>` : '<p class="foot">Đã trừ hoàn tiền, không gồm tích sản.</p>') + '</section>'
    + `<section class="bk"><h3 class="q1">Vì sao khác ${P}?</h3>` + (!r.comparable ? `<p class="foot">Sổ chưa có khoản nào của ${P}${r.cur ? ' tới ngày này' : ''} để so.</p>` : `<p class="found">${r.d === 0 ? 'Bằng' : (r.d > 0 ? 'Nhiều hơn ' : 'Ít hơn ') + vnd(Math.abs(r.d)) + 'đ'}</p><p class="foot">${r.cur ? `Tới hôm nay: ${spell(r.now)}đ, cùng kỳ ${P}: ${spell(r.was)}đ.` : `${mShort(r.ym)}: ${spell(r.now)}đ, ${P}: ${spell(r.was)}đ.`}${r.part ? ` Sổ chỉ bắt đầu từ ${dm(r.part)} nên ${P} chưa đủ.` : ''}${old.length ? ` ${old.length > 1 ? old.length + ' thẻ' : E(old[0].s.name)} lâu chưa nhập nên ${T} có thể còn thiếu.` : ''}</p>${r.up.length ? `<h3 class="q1">Tăng nhiều nhất</h3><div class="group">${r.up.map(c => part(c, 1)).join('')}</div>` : ''}${r.down.length ? `<h3 class="q1">Giảm nhiều nhất</h3><div class="group">${r.down.map(c => part(c, -1)).join('')}</div>` : ''}`) + '</section>'
    + `<section class="bk"><h3 class="q1">Khoản lặp hằng tháng</h3>${rep.length ? `<div class="group">${rep.map(o => `<div class="cell">${catIc(o.x.cat)}<span>${E(o.x.desc)}<small>${o.same ? '' : 'khoảng '}${vnd(o.x.amount)}đ, ${o.days < 0 ? `đáng lẽ ngày ${dm(o.next)}` : `lần tới khoảng ${dm(o.next)}`}</small></span><button type="button" class="pill" data-lap="${E(o.id)}" aria-label="Không nhắc ${E(o.x.desc)}">Không nhắc</button></div>`).join('')}</div><p class="foot">Cộng khoảng ${vnd(rep.reduce((n, o) => n + o.x.amount, 0))}đ mỗi tháng. Sổ chỉ nhắc, không tự ghi.</p>` : '<p class="foot">Chưa thấy khoản nào lặp. Sổ cần khoảng 3 tháng dữ liệu để nhận ra.</p>'}</section>`;
}
const short = n => { const a = Math.abs(n), s = n < 0 ? '−' : ''; return s + (a >= 1e9 ? (a / 1e9).toFixed(1).replace('.', ',') + ' tỷ' : a >= 1e6 ? (a / 1e6).toFixed(a < 1e7 ? 1 : 0).replace('.', ',') + 'tr' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : a); };
$('bcT').onclick = e => { const b = e.target.closest('[data-bct]'); if (!b || !window.BC) return; BC.chon(b.dataset.bct); drawB(); $('bao').scrollTop = 0; b.scrollIntoView({ inline: 'nearest', block: 'nearest' }); };
$('bao').onclick = e => {
  const l = e.target.closest('[data-lap]'), c = e.target.closest('[data-bcat]');
  if (l) { const was = lapRead(); if (!lapWrite([...was, l.dataset.lap])) return toast('Máy hết chỗ lưu nên chưa tắt nhắc được.'); drawB(); draw(); toast('Sẽ không nhắc khoản này nữa', () => { lapWrite(was); drawB(); draw(); }); }
  if (c) { $('dB').close(); const k = c.dataset.bcat; flt = { ...FREE, type: k === BACK ? 'thu' : 'chi', cat: k }; $('q').value = ''; go('tx', true); }
};
// Quẹt thẻ nào
let qCat = 'Ăn uống', qPick = 'Ăn uống';   // qPick: chip người dùng chọn; qCat: chip đang sáng (đoán theo nơi bán khi có gõ)
function openQ(shop) { hush(); $('qShop').value = shop || ''; drawQ(); show($('dQ'), 'hQ'); }
const mccHint = shop => { const g = shop && window.MCC && MCC.guess(shop, true); return g ? ` MCC thường gặp của nơi này: ${E(MCC.say(g))}, ngân hàng có thể ghi khác.` : ''; };
function drawQ() {
  // Gõ tên nơi bán online (Shopee, Lazada, TikTok…) thì chọn Online, vẫn xét cả ưu đãi theo danh mục của nơi bán đó
  // Mỗi lần gõ đoán lại từ đầu (không giữ chip của lần gõ trước); xóa hết chữ thì về chip đã chọn. Gõ dở ("highland") vẫn nhận nơi bán quen
  const shop = $('qShop').value.trim(); let kCat = '';
  if (shop) { const k = VN.classify(shop, 'chi', rules); const nm = VN.strip(shop), byName = VN.catNames('chi').find(c => c.split(', ').some(w => VN.strip(w) === nm || nm.length >= 4 && VN.strip(w).startsWith(nm)));   // gõ tên danh mục ("siêu thị", "ăn uống")
    kCat = byName || (k.sure ? k.cat : window.MCC && MCC.catOf(MCC.guess(shop, true)) || ''); qCat = THE.online({ desc: shop }) || window.MCC && MCC.guess(shop, true) === 5262 ? 'Online' : kCat; } else qCat = qPick;
  $('qCat').innerHTML = ['Online', ...VN.catNames('chi').filter(c => c !== INV)].map(c => `<button type="button" class="chip${qCat === c ? ' on' : ''}" aria-pressed="${qCat === c}" data-c="${E(c)}">${E(c)}</button>`).join('');
  const L = THE.best(live().filter(s => s.kind === 'the'), all, today(), qCat === 'Online' && kCat ? kCat : qCat, shop, qCat === 'Online');
  $('qOut').innerHTML = L.length ? `<div class="group">${L.map((o, i) => `<div class="cell${o.full ? ' off' : ''}">${swatch(o.card)}<span><b>${E(o.card.name)}</b><small>${perkHead(o.u)} · ${E(o.u.ten)}</small><small class="${o.full || o.need ? 'hot' : ''}">${E(perkNote(o))}</small></span>${!i && !o.full && !o.need ? '<em class="tag">Lợi nhất</em>' : ''}</div>`).join('')}</div><p class="foot">Xếp theo ưu đãi bạn đã lưu và số đã chi trong sổ.${mccHint(shop)}</p>` : '<p class="empty">Chưa thẻ nào có ưu đãi cho mục này.</p>';
}
$('qCat').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { $('qShop').value = ''; qCat = qPick = b.dataset.c; drawQ(); } }; $('qShop').oninput = drawQ;
$('v-card').addEventListener('click', e => { if (e.target.closest('#edS')) openS(srcs.find(s => s.id === cardId)); });
$('v-card').addEventListener('change', e => { const g = e.target.closest('[data-mgoi]'); if (g) mauDoi(cardId, { mauGoi: g.value }); });
$('v-card').addEventListener('click', e => {
  const b = e.target.closest('[data-mchon]'); if (!b) return;
  const c = srcs.find(x => x.id === cardId), p = c && mauL().find(x => x.id === c.mau); if (!p || !p.chon) return;
  const t = b.dataset.mchon, cd = MAU.chonDuoc(p); let da = (c.mauChon || []).filter(x => cd.includes(x));
  da = da.includes(t) ? da.filter(x => x !== t) : p.chon.so === 1 ? [t] : [...da, t].slice(-p.chon.so);
  mauDoi(cardId, { mauChon: da });
});
$('fS').onsubmit = e => { e.preventDefault(); const name = $('nName').value.trim(); if (!name || !$('dS').open) return;
  const id = editS ? editS.id : uid(), d = { name, kind: radio('nKind'), alias: $('nAlias').value.trim() }, then = afterS; if (d.kind === 'the') { d.chot = +$('nChot').value || undefined; d.han = +$('nHan').value || undefined; d.pnT = +$('nPnT').value || undefined; const raw = $('nPnN').value.trim(), pn = !raw || /^0+$/.test(raw) ? 0 : money(raw); if (typeof pn === 'string') { $('nErr').textContent = pn; $('nErr').hidden = false; return $('nPnN').focus(); } d.pnN = pn || undefined; }
  try { commit(m => put(m, 'src', id, sBody({ order: Date.now(), ...editS, ...m.src.get(id), ...d }))); $('dS').close(); if (then) then(id); else toast((editS ? 'Đã sửa ' : 'Đã thêm ') + name); } catch (e) { errS(why(e)); } };
const setHidden = (id, h) => commit(m => { const c = m.src.get(id); if (c) put(m, 'src', id, sBody({ ...c, hidden: h })); });
$('nHide').onclick = () => { const s = editS; try { const ch = setHidden(s.id, true); $('dS').close(); go('cards'); toast('Đã ẩn ' + s.name + '. Hiện lại trong Cài đặt', back(ch)); } catch (e) { errS(why(e)); } };
$('set').addEventListener('click', e => {
  const on = e.target.closest('[data-show]'), no = e.target.closest('[data-forget]');
  try {
    if (on) { const ch = setHidden(on.dataset.show, false); return toast('Đã hiện lại ' + sn(on.dataset.show), back(ch)); }
    if (no) { const r = rules.find(r => r.id === no.dataset.forget); if (!r) return; const ch = commit(m => rm(m, 'rule', r.id)); return toast(`Đã quên “${r.name || r.key}”`, back(ch)); }
  } catch (e) { fail(e); }
});

// ----- nhập giao dịch thẻ: ảnh lịch sử, PDF, Excel, CSV (statement.js) -----
// imp.step: pick chọn thẻ và tệp · run đang đọc · pass hỏi mật khẩu PDF · review xem lại. items chỉ vào sổ khi chạm Lưu.
let imp = null;
const REASON = { password: 'tệp khóa mật khẩu, đã bỏ qua', unsupported: 'loại tệp này chưa đọc được', empty: 'không thấy giao dịch nào', get net() { return navigator.onLine === false ? 'đang mất mạng: cần mạng lần đầu để đọc ảnh, PDF, Excel' : 'chưa tải được bộ đọc, kiểm tra mạng'; }, timeout: 'đọc quá lâu nên đã dừng', image: 'ảnh không mở được' };
const newImp = src => { dropImp(imp); imp = { step: 'pick', src: src || '', fixed: !!src, errs: [], items: [], asks: [], miss: [], anh: [] }; };
// next: thẻ muốn nhập tiếp trong khi còn bản xem lại dở, phải hỏi trước khi bỏ bản cũ
function openI(src) {
  hush(); if (!imp || imp.step !== 'review') newImp(src); else if (src && src !== imp.src) imp.next = src;
  show($('dI'), 'hI'); drawImp();
}
const cardChoices = () => { const L = live().filter(s => s.kind !== 'mat'); return [...L.filter(s => s.kind === 'the'), ...L.filter(s => s.kind !== 'the')]; };
const swatch = s => { const [a, z] = (PAINT[bankOf(s.name)] || PLAINC[s.kind] || PLAINC.the).split(' '); return `<i class="mini" style="--a:#${a};--z:#${z}"></i>`; };
function drawImp(keepY) {
  const d = $('dI'), y = d.querySelector('.sc') ? d.querySelector('.sc').scrollTop : 0, p = imp, s = srcs.find(s => s.id === p.src); d.dataset.at = p.next ? 'clash' : p.step;
  if (p.next) {
    const n = p.items.filter(x => x.on).length, to = sn(p.next), same = p.next === p.src; $('hI').textContent = 'Còn lần nhập chưa lưu';
    return $('imp').innerHTML = `<div class="mid left"><i class="tile">${ic('alert')}</i><b>${n} khoản của ${E(sn(p.src))} chưa lưu</b><p>${same ? 'Bỏ thì các khoản này và chỗ bạn đã sửa sẽ mất.' : `Muốn nhập cho ${E(to)}, bạn lưu xong hoặc bỏ lần này trước.`}</p></div><div class="clash"><button type="button" class="btn wide" data-i="keep">Giữ, xem tiếp ${n} khoản</button><button type="button" class="btn wide del" data-i="drop">${same ? 'Bỏ lần nhập này' : `Bỏ, nhập cho ${E(to)}`}</button></div>`;
  }
  $('hI').textContent = p.step === 'review' ? 'Xem lại trước khi lưu' : 'Nhập giao dịch thẻ'; let h = '';
  if (p.step === 'pick') {
    const L = cardChoices();
    h = p.errs.length ? `<div class="alert" role="alert">${ic('alert')}<div><b>${E(p.head || 'Chưa đọc được khoản nào')}</b>${p.errs.map(e => `<p>${E(e)}</p>`).join('')}</div></div>` : '';
    if (p.fixed && s) h += `<div class="group"><button type="button" class="cell" data-i="other">${swatch(s)}<span>${E(s.name)}</span><small>Đổi thẻ</small></button></div>`;
    else h += `<h3 class="q1">Giao dịch của thẻ nào?</h3><div class="group" role="radiogroup" aria-label="Chọn thẻ">${L.map(s => `<button type="button" class="cell" role="radio" aria-checked="${p.src === s.id}" data-isrc="${E(s.id)}">${swatch(s)}<span>${E(s.name)}</span><i class="dot">${ic('check')}</i></button>`).join('')}<button type="button" class="cell link" data-i="new">${ic('plus')}Thêm thẻ khác</button></div>`;
    h += `<h3 class="q1">Lấy từ đâu?</h3><div class="group${s ? '' : ' off'}"><button type="button" class="cell" data-i="pics"${s ? '' : ' disabled'}><i class="tile">${ic('photo')}</i><span>Ảnh chụp màn hình<small>Mở app ngân hàng, vào lịch sử giao dịch, chụp từng màn. Chọn nhiều ảnh một lần, chụp chồng nhau cũng được.</small></span>${ic('right')}</button><button type="button" class="cell" data-i="file"${s ? '' : ' disabled'}><i class="tile">${ic('sheet')}</i><span>Tệp sao kê<small>PDF (kể cả có mật khẩu), Excel hoặc CSV ngân hàng gửi qua email.</small></span>${ic('right')}</button></div><p class="foot lock">${ic('lock')}<span>Ảnh và tệp được đọc ngay trên máy, không gửi đi đâu.</span></p>`;
  } else if (p.step === 'run') h = `<div class="mid"><div class="track"><i style="width:${p.p * 100}%"></i></div><b id="impL" role="status"></b><p>${s ? 'Sẽ xếp vào ' + E(s.name) : ''}</p><button type="button" class="btn soft" data-i="stop">Hủy</button></div>`;
  else if (p.step === 'pass') h = `<form id="passF"><div class="mid left"><i class="tile">${ic('lock')}</i><b>Tệp này có mật khẩu</b><p>${E(p.name)}. Ngân hàng thường ghi cách đặt mật khẩu trong email gửi kèm sao kê.</p></div><label class="fld"><span>Mật khẩu mở tệp</span><input type="password" id="pw" autocomplete="off" autocapitalize="off" aria-describedby="pwE"></label><p class="err" id="pwE" role="alert"${p.wrong ? '' : ' hidden'}>Mật khẩu chưa đúng, bạn thử lại.</p><p class="foot lock">${ic('lock')}<span>Chỉ dùng để mở tệp trên máy này, không lưu lại.</span></p><button class="btn wide">Mở tệp</button><button type="button" class="btn quiet" data-i="skip">Bỏ qua tệp này</button></form>`;
  else h = reviewHtml(p, s);
  $('imp').innerHTML = h; if (p.step === 'run') impProg(); if (p.step === 'review') { impCount(); if (keepY !== false) d.querySelector('.sc').scrollTop = y; }
  if (p.step === 'pass') $('pw').focus();
}
// Một khoản: tên, rồi danh mục. Lý do cần xem chỉ là nhãn ngắn, chạm vào khoản mới hiện đầy đủ
const openAsk = x => (x.ask || []).some(id => imp.asks.some(a => a.id === id && !a.done)), flagged = x => x.check && !x.side && !openAsk(x);
const dm = d => realDate(d) ? +d.slice(8) + '/' + +d.slice(5, 7) + (d.slice(0, 4) === today().slice(0, 4) ? '' : '/' + d.slice(0, 4)) : 'chưa rõ ngày';
const SIDE = { dup: 'Có thể trùng khoản đã ghi', pay: 'Trả nợ thẻ', bo: 'Đã bỏ qua' };
const dupText = x => { const t = all.find(t => t.id === x.dup); return `${dm(x.date)}. ` + (t ? `Giống “${t.desc}” ngày ${dm(t.date)}` : pairOld().some(t => t.id === x.dup) ? 'Đã để riêng lần trước vì mua rồi hủy' : x.dup === 'anh-cu' ? 'Ảnh này đã nhập trước đó' : SIDE.dup); };
const dupsOf = p => p.items.filter(x => x.side === 'dup');
const impRow0 = x => `<div class="ir${x.on ? '' : ' no'}${x.side === 'dup' ? ' du' : ''}" data-row="${x.k}"><button type="button" class="ck" role="checkbox" aria-checked="${x.on}" aria-label="Lưu khoản ${E(x.desc)}" data-ck="${x.k}"><i>${ic('check')}</i></button><button type="button" class="ci" data-icat="${x.k}" aria-label="Danh mục ${E(x.cat)}, chạm để đổi">${catIc(x.cat)}</button><button type="button" class="tx" data-iedit="${x.k}"><span class="t"><b>${E(x.desc)}</b><small>${x.side === 'dup' ? E(dupText(x)) : x.side ? E(dm(x.date) + ', ' + SIDE[x.side].toLowerCase()) : (flagged(x) ? '<em class="tag">Xem lại</em>' : '') + E(x.cat)}</small></span>${amt(x)}</button></div>`;
// "Chia nhóm…" trên từng dòng nhập (T29): khoản vẫn lưu như nhập thường (giữ imp, nghi, nguồn, số quẹt), kèm khoản nhóm liên kết do Tôi trả, chia đều
const nhomMo = () => [...mem.grp].filter(([, g]) => g && !g.luu && window.NhomSo && NhomSo.meOf(g));
function impNhom(x) {
  if (!x.on || x.side || !(x.type === 'chi' || x.type === 'thu') || !(x.amount > 0) || !window.NhomSo || !window.Chia) return '';
  const G = nhomMo(); if (!G.length) return ''; const c = x.chiaNhom, k = x.k;
  if (!c) return `<div class="ask"><button type="button" class="pill" data-inhom="${k}">Chia nhóm…</button></div>`;
  const g = mem.grp.get(c.g); if (!g) return '';
  const parts = Chia.split(x.amount, c.ids, 'deu', {}, NhomSo.meOf(g)).chia, me = NhomSo.meOf(g);
  return `<div class="ask" style="flex-wrap:wrap;row-gap:6px;overflow:visible" aria-label="Chia nhóm ${E(g.ten)}">${G.length > 1 ? G.map(([id, n]) => `<button type="button" class="pill" aria-pressed="${id === c.g}" data-inhomg="${k}" data-g="${E(id)}">${id === c.g ? '✓ ' : ''}${E(n.ten)}</button>`).join('') : `<span>${E(g.ten)}:</span>`}${(g.tv || []).filter(t => !t.roi || c.ids.includes(t.id)).map(t => `<button type="button" class="pill" aria-pressed="${c.ids.includes(t.id)}" data-inhomt="${k}" data-t="${E(t.id)}">${c.ids.includes(t.id) ? '✓ ' : ''}${E(t.ten)}</button>`).join('')}<span>${c.ids.length ? `chia đều, phần bạn ${vnd(parts[me] || 0)}` : 'chọn người'}</span><button type="button" class="pill" data-inhomx="${k}">Bỏ chia</button></div>`;
}
const impRow = x => impRow0(x) + impNhom(x);
$('imp').addEventListener('click', e => {
  const b = e.target.closest('[data-inhom],[data-inhomg],[data-inhomt],[data-inhomx]'); if (!b || !imp || !imp.items) return;
  const x = imp.items.find(y => y.k === +(b.dataset.inhom || b.dataset.inhomg || b.dataset.inhomt || b.dataset.inhomx)); if (!x) return;
  const pickG = id => { const g = mem.grp.get(id); x.chiaNhom = { g: id, ids: (g.tv || []).filter(t => !t.roi).map(t => t.id) }; };
  if (b.dataset.inhom) pickG((nhomMo()[0] || [])[0]);
  else if (b.dataset.inhomg) pickG(b.dataset.g);
  else if (b.dataset.inhomt) { const L = x.chiaNhom.ids, t = b.dataset.t; x.chiaNhom.ids = L.includes(t) ? L.filter(i => i !== t) : (mem.grp.get(x.chiaNhom.g).tv || []).map(v => v.id).filter(i => i === t || L.includes(i)); }
  else delete x.chiaNhom;
  drawImp();
});
// Khoản nhóm cho một dòng nhập có "Chia nhóm…": Tôi trả (chi) / Tôi cầm tiền về (thu), chia đều người đã chọn
const impGx = x => { const g = mem.grp.get(x.chiaNhom.g), me = NhomSo.meOf(g); return { g: x.chiaNhom.g, loai: x.type === 'thu' ? 'thu' : 'chi', desc: x.desc, cat: x.cat, amount: x.amount, date: x.date, by: me, cach: 'deu', nhap: {}, chia: Chia.split(x.amount, x.chiaNhom.ids, 'deu', {}, me).chia }; };
const noDay = x => x.on && !realDate(x.date);
function impCount() {
  const on = imp.items.filter(x => x.on), n = on.length, wait = on.filter(noDay).length, b = $('impSave');
  const wait1 = !n && (imp.asks.some(a => !a.done && (a.kind !== 'ngay' || askRows(a).length)) || imp.miss.some(m => !m.done)), left = imp.items.some(x => !x.side || x.side === 'bo');
  const apart = !n && !wait1 && (pairsApart(imp).length || imp.items.some(x => x.side === 'dup')); // không có gì mới cũng là một lần nhập, khi mọi câu hỏi đã trả lời
  b.disabled = !n && !apart; b.textContent = wait ? `Chọn ngày cho ${wait} khoản` : n ? `Lưu ${n} khoản` : apart ? left ? 'Xong, không lưu khoản nào' : 'Xong, không có khoản mới' : wait1 && imp.items.length ? 'Còn câu hỏi phía trên' : 'Chưa chọn khoản nào';
  const D = dupsOf(imp), skip = D.filter(x => !x.on).length, j = $('dupJ'); if (j) { j.hidden = !skip; j.querySelector('span').textContent = `${skip} khoản giống khoản đã ghi, chưa chọn`; $('dupA').textContent = skip ? 'Chọn tất cả' : 'Bỏ chọn'; }
  $('iC').textContent = vnd(sum(on, 'chi')) + 'đ'; $('iT').textContent = vnd(sum(on, 'thu')) + 'đ';
}
// Ảnh thứ i theo thứ tự Statement đã xếp là tệp nào trong các tệp đã chọn. Không chắc thì không hiện ảnh
function shotOf(i) { const p = imp, a = p.anh[i]; return a && p.urls && Number.isInteger(a.pick) ? p.urls[a.pick] || '' : ''; }
const thumbs = (list, top) => { const u = [...new Set(list)].filter(i => i >= 0 && shotOf(i)).slice(0, 2); return u.length ? `<div class="thumbs">${u.map((i, n) => `<button type="button" data-zoom="${i}" aria-label="Phóng to ảnh ${i + 1}"><img src="${shotOf(i)}" alt="" style="object-position:${top || n ? 'top' : u.length > 1 ? 'bottom' : 'center'}"><span>Ảnh ${i + 1}</span></button>`).join('')}</div>` : ''; };
const askRows = a => imp.items.filter(x => (x.ask || []).includes(a.id));
// Khoảng ngày hợp lệ của cụm. Không chặn trên thì chặn ở hôm nay
const spanOf = a => ({ lo: realDate(a.lo) ? a.lo : '', hi: realDate(a.hi) && a.hi < today() ? a.hi : today() });
function daysIn(a) { const { lo, hi } = spanOf(a), out = []; if (!lo) return out; const d = new Date(lo + 'T00:00'); while (VN.iso(d) <= hi && out.length < 8) { out.push(VN.iso(d)); d.setDate(d.getDate() + 1); } return out.length > 6 ? [] : out.reverse(); }
function askHtml(a) {
  const L = askRows(a), n = a.kind === 'ngay' ? L.length : a.n || L.length, id = E(a.id), guess = realDate(a.goi) ? a.goi : '';
  if (a.done) return `<div class="qdone" tabindex="-1" data-done="${id}">${ic('check')}<span>${E(a.done)}</span><button type="button" class="pill" data-redo="${id}">Đổi</button></div>`;
  if (a.kind === 'ngay' && !n) return '';
  const half = isTrung(a) && L.some(x => x.side === 'pair'), shot = a.id === 'ngay-chup' && (/“([^”]+)”/.exec(a.text) || [])[1], these = n > 1 ? n + ' khoản này' : 'Khoản này', head = shot && guess ? `“${shot}” trong ảnh là ${dm(guess)}?` : a.kind === 'ngay' ? guess ? `${these} là ngày ${dm(guess)}?` : `${these} là ngày nào?` : half ? 'Cùng một khoản đã ghi?' : isTrung(a) ? `${these} đã có trong sổ?` : a.kind === 'chong' ? 'Một hay hai khoản?' : `${these} là gì?`;
  // Câu hỏi đã lên tiêu đề thì bỏ câu hỏi cuối trong phần giải thích
  const why = shot ? `Đúng nếu ảnh chụp hôm nay. Ảnh chụp hôm trước thì chọn lại ngày, các khoản khác ghi “Hôm nay”, “Hôm qua” tự dời theo.` : str(a.text).replace(/\s*[^.!?]*\?\s*$/, '').trim(), B = (v, l, soft) => `<button type="button" class="btn${soft ? ' soft' : ''}" data-ans="${E(v)}">${E(l)}</button>`;
  const opt = a.opts && a.opts.length ? a.opts : a.kind === 'chong' ? [{ v: 'giu', label: 'Hai khoản' }, { v: 'gop', label: 'Một khoản' }] : [{ v: 'hoan', label: 'Hoàn tiền' }, { v: 'no', label: 'Tôi trả nợ thẻ' }];
  const { lo, hi } = spanOf(a), few = guess ? [] : daysIn(a), val = a.val || '', bad = val && !inSpan(a, val);
  const btn = a.kind !== 'ngay' ? opt.map(o => B(o.v, o.label, 1)).join('') : a.free ? '' : guess ? B(guess, 'Đúng, ' + dm(guess)) + '<button type="button" class="btn soft" data-free-day>Chọn ngày khác</button>'
    : (few.length ? few.map(d => B(d, dm(d), 1)).join('') : '<button type="button" class="btn" data-free-day>Chọn ngày</button>') + `<button type="button" class="btn quiet" data-ans="bo">Bỏ ${n > 1 ? n + ' ' : ''}khoản này</button>`;
  // iPhone tự điền hôm nay khi mở bánh xe ngày, nên chọn xong phải bấm xác nhận mới tính
  const free = a.kind === 'ngay' && a.free ? `<div class="qday"><label class="cell row"><span>Ngày</span><input type="date" data-day${lo ? ` min="${lo}"` : ''} max="${hi}" value="${val}" aria-label="Ngày của ${n} khoản này"></label><p class="err"${bad ? '' : ' hidden'}>${spanText(a)}</p><div class="qb"><button type="button" class="btn" data-use${val && !bad ? '' : ' disabled'}>${val ? 'Dùng ngày ' + dm(val) : 'Chưa chọn ngày'}</button><button type="button" class="btn soft" data-back-day>Quay lại</button></div></div>` : '';
  let h = `<section class="qa" data-ask="${id}" aria-label="${E(head)}"><div class="qh"><div><h3>${E(head)}</h3>${why ? `<p>${E(why)}</p>` : ''}</div>${thumbs(a.kind === 'ngay' ? L.map(x => x.anh).slice(0, 1) : L.map(x => x.anh), a.kind === 'ngay')}</div>${free || `<div class="qb${few.length ? ' many' : a.kind !== 'ngay' && opt.some(o => o.label.length > 15) ? ' tower' : ''}">${btn}</div>`}</section>`;
  if (a.kind === 'ngay') {
    const main = L.filter(x => !x.side), cut = a.all || main.length < 5 ? main : main.slice(0, 3), off = L.length - main.length;
    if (main.length) h += `<section class="day wait"><h3><span>${guess ? `Tạm xếp ${dm(guess)}` : 'Chưa có ngày'}</span></h3><div class="group">${cut.map(impRow).join('')}${cut.length < main.length ? `<button type="button" class="cell link" data-all-of="${id}">Xem cả ${main.length} khoản</button>` : ''}</div></section>`;
    if (off) h += `<p class="foot">${off} khoản còn lại ${L.every(x => !x.side || x.side === 'pair') ? 'là mua rồi hủy' : 'không được tính'}, nằm ở cuối danh sách.</p>`;
  }
  return h;
}
const inSpan = (a, d) => { const { lo, hi } = spanOf(a); return realDate(d) && d <= hi && (!lo || d >= lo); };
const spanText = a => { const { lo, hi } = spanOf(a); return lo && lo === hi ? `Chỉ có thể là ${dm(lo)}.` : lo ? `Chọn ngày từ ${dm(lo)} tới ${dm(hi)}.` : `Chọn ngày từ ${dm(hi)} trở về trước.`; };
function pairHtml(p) {
  const P = new Map(); p.items.forEach(x => { if (x.side === 'pair') P.has(x.pair) ? P.get(x.pair).push(x) : P.set(x.pair, [x]); }); if (!P.size) return '';
  const L = [...P.values()], on = L.filter(a => a[0].on).length, tot = L.reduce((n, a) => n + a[0].amount, 0), buy = a => a.find(x => x.type === 'chi') || a[0], ret = a => a.find(x => x.type === 'thu') || a[1] || a[0];
  return `<section class="day"><div class="group"><button type="button" class="cell" data-pairs aria-expanded="${!!p.pairs}"><i class="tile">${svg(CAT['Hoàn tiền'][1])}</i><span>Mua rồi hủy: ${L.length} cặp, <span class="n">${vnd(tot)}đ</span><small>${on ? on === L.length ? 'Đang ghi cả mua và hoàn' : `Đang ghi ${on} cặp` : 'Không tính vào Chi và Thu'}</small></span><i class="turn">${ic('down')}</i></button>${p.pairs ? L.map(a => `<div class="ir${a[0].on ? '' : ' no'}"><button type="button" class="ck" role="checkbox" aria-checked="${a[0].on}" aria-label="Ghi cả mua và hoàn ${E(a[0].desc)}" data-ckp="${E(a[0].pair)}"><i>${ic('check')}</i></button><div class="tx"><span class="t"><b>${E(a[0].desc)}</b><small>Mua ${dm(buy(a).date)}, hoàn ${dm(ret(a).date)}</small></span><b class="n amt">${vnd(a[0].amount)}</b></div></div>`).join('') + `<button type="button" class="cell link" data-pall="${on < L.length ? 1 : ''}">${on < L.length ? 'Ghi cả mua và hoàn' : 'Không ghi các cặp này'}</button>` : ''}</div></section>`;
}
const missHtml = p => p.miss.map((m, i) => { if (m.done) return ''; const a = p.anh[m.anh], near = [m.truoc, m.sau].map(str).filter(Boolean).map(t => `“${t.slice(0, 60)}”`);
  return `<section class="qa"><div class="qh"><div><h3>Thiếu 1 khoản${a ? ` ở ảnh ${m.anh + 1}` : ''}</h3><p>${a && a.dem > a.doc ? `Ảnh có ${a.dem} khoản, đọc được ${a.doc}. ` : ''}${near.length > 1 ? `Khoản thiếu nằm giữa ${E(near[0])} và ${E(near[1])}.` : near.length ? `Khoản thiếu nằm ${m.truoc ? 'dưới' : 'trên'} ${E(near[0])}.` : 'Có số tiền đọc không ra.'}</p></div>${thumbs([m.anh])}</div><div class="qb"><button type="button" class="btn soft" data-miss="${i}">Thêm tay</button><button type="button" class="btn quiet" data-nomiss="${i}">Bỏ qua</button></div></section>`; }).join('');
function reviewHtml(p, s) {
  const held = new Set(p.asks.filter(a => a.kind === 'ngay' && !a.done).flatMap(askRows)), main = p.items.filter(x => !x.side && !held.has(x)), D = dupsOf(p), side = p.items.filter(x => x.side && x.side !== 'pair' && x.side !== 'dup'), days = new Map(), chk = p.items.filter(flagged).length;
  for (const x of [...main].sort((a, b) => b.date.localeCompare(a.date))) days.has(x.date) ? days.get(x.date).push(x) : days.set(x.date, [x]);
  const lost = days.get(''); days.delete('');
  const seen = p.total, full = p.pics && seen && !p.errs.length && !p.miss.some(m => !m.done) && p.anh.every(a => a.dem > 0 && a.dem === a.doc), bySuy = a => a.filter(x => x.dateBy === 'suy').length;
  return `<div class="sc">${full ? `<p class="found ok">${ic('check')}<span>Đã đọc đủ ${seen} khoản trong ${p.anh.length} ảnh</span></p>` : `<p class="found">Tìm thấy ${p.items.length} khoản</p>`}${p.trungAnh ? `<p class="found ok">${ic('check')}<span>Đã bỏ ${p.trungAnh} khoản trùng giữa các ảnh</span></p>` : ''}${D.length ? `<button type="button" class="dupj" id="dupJ"><span></span>${ic('down')}</button>` : ''}<p class="into">${s ? swatch(s) + E(s.name) : ''}</p>`
    + (p.tong ? (() => { const c = p.items.reduce((n, x) => n + (x.type === 'chi' ? x.amount : 0), 0), d = p.tong - c; return `<p class="into${d ? ' hot' : ''}">${d ? `Sao kê ghi tổng ${vnd(p.tong)}đ, các khoản đọc được cộng ${vnd(c)}đ, lệch ${vnd(Math.abs(d))}đ` : `Khớp tổng trên sao kê ${vnd(p.tong)}đ`}</p>`; })() : '') + '<div class="duo2" aria-live="polite" aria-label="Tổng các khoản đang chọn"><div><span>Chi</span><b class="n" id="iC"></b></div><div><span>Thu</span><b class="n" id="iT"></b></div></div>'
    + (p.errs.length ? `<div class="alert">${ic('alert')}<div>${p.errs.map(e => `<p>${E(e)}</p>`).join('')}</div></div>` : '')
    + p.asks.map(askHtml).join('') + missHtml(p)
    + (lost ? `<section class="day wait"><h3><span>Chưa có ngày, chạm từng khoản để chọn</span></h3><div class="group">${lost.map(impRow).join('')}</div></section>` : '')
    + (chk ? `<button type="button" class="hintw" data-next>${ic('alert')}<span>${chk} khoản đọc chưa chắc, chạm để xem</span>${ic('down')}</button>` : '')
    + [...days].map(([d, a]) => { const n = bySuy(a); return `<section class="day"><h3><span>${E(dayName(d))}</span><span class="n">${sum(a, 'chi') ? vnd(sum(a, 'chi')) : sum(a, 'thu') ? '+' + vnd(sum(a, 'thu')) : ''}</span></h3>${n ? `<p class="suy">${n < a.length ? n + ' khoản: ngày' : 'Ngày'} suy từ ảnh trước và sau</p>` : ''}<div class="group">${a.map(impRow).join('')}</div></section>`; }).join('')
    + pairHtml(p) + (D.length ? `<section class="day" id="dupS"><div class="duph"><h3 class="sideh">Giống khoản đã ghi</h3><button type="button" class="pill" id="dupA"></button></div><div class="group">${D.map(impRow).join('')}</div></section>` : '') + (side.length ? `<section class="day"><h3 class="sideh"><span>Có thể không cần lưu</span></h3><div class="group">${side.map(impRow).join('')}</div></section>` : '')
    + (p.skipped ? `<p class="foot">Bỏ qua ${p.skipped} dòng không phải giao dịch.</p>` : '') + '<button type="button" class="btn quiet" data-i="again">Bỏ lần nhập này</button></div><div class="dock"><button type="button" class="btn wide" id="impSave"></button></div>';
}
// Làm sạch khoản nhận từ Statement. Khoản không rõ ngày để trống, không bao giờ tự thay bằng hôm nay
function tidy(list, p, first) {
  // Khoản trả nợ thẻ cần có trong sổ để biết thẻ còn nợ bao nhiêu: tích sẵn (có hay chưa có ngày sao kê), trừ khi sổ đã có khoản trả cùng số tiền gần đó
  const cs = srcs.find(s => s.id === p.src);
  const plans = all.filter(x => x.src === p.src && THE.isGop(x)), usedG = new Set();
  if (plans.length) list = Object.assign(list.map(x => {
    if (!x || x.type !== 'chi' || x.dup || x.pair || !realDate(x.date)) return x; const w = VN.strip(str(x.desc) + ' ' + str(x.said)), named = /\b(gop|tra gop|installment|instalment|epp|ipp|trg)\b/.test(w), frac = /(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/.exec(w), c0 = cs && cs.chot || 31;
    const g = plans.find(g => { const b = g.amount / g.gop, id = g.id + x.date.slice(0, 7), a = THE.gopAt(g, c0, THE.cycle(c0, x.date).to, THE.refOf(g, all)); return !usedG.has(id) && x.date > g.date && Math.abs(x.amount - b) <= Math.max(2000, b * .02) && (a.pay || THE.gopAt(g, c0, THE.cycle(c0, x.date, 1).to).pay) && (named || frac && +frac[2] === g.gop && Math.abs(+frac[1] - a.k) <= 1); }); if (!g) return x; usedG.add(g.id + x.date.slice(0, 7)); return { ...x, off: true, check: false, why: `Đã nằm trong khoản trả góp “${g.desc}”` };
  }), { asks: list.asks });
  if (cs) {
    const pays = list.filter(x => x && x.type === 'chuyen' && x.to === p.src && !x.pair), can = [], got = new Map(), used = new Set(), gap = (a, b) => realDate(a) && realDate(b) ? Math.abs(new Date(a) - new Date(b)) / DAY : 4;
    for (const x of pays) for (const t of all) if (t.type === 'chuyen' && t.to === p.src && t.amount === x.amount && gap(t.date, x.date) <= 5) can.push({ x, t, n: gap(t.date, x.date) });
    for (const c of can.sort((a, b) => a.n - b.n)) if (!got.has(c.x) && !used.has(c.t.id)) { got.set(c.x, c.t.id); used.add(c.t.id); } // mỗi khoản trong sổ chỉ nhận một dòng: trả hai lần cùng số tiền là hai khoản
    list = Object.assign(list.map(x => !pays.includes(x) ? x : got.has(x) ? { ...x, dup: got.get(x), off: true } : { ...x, off: false, ...(x.dup ? { dup: '', check: true, why: 'Giống một khoản trả nợ đã ghi nhưng sổ chỉ có một, kiểm tra lại' } : {}) }), { asks: list.asks });
  }
  const old = new Map(p.items.map(x => [x.k, x]));
  return list.filter(x => x && Number.isSafeInteger(x.amount) && x.amount > 0 && has(VN.OTHER, x.type)).map(x => {
    const was = first ? null : old.get(x.k), unsure = first && (x.dateBy === 'thieu' || p.pics && !x.dateBy && x.check && x.date === today()), off = !!x.off;
    return { ...x, date: realDate(x.date) && !unsure ? x.date : '', desc: str(x.desc).slice(0, 200), said: str(x.said).slice(0, 1000), cat: str(x.cat) || VN.OTHER[x.type], src: x.type === 'chuyen' ? x.src : x.src || p.src, ask: Array.isArray(x.ask) ? x.ask : x.ask ? [x.ask] : [],
      k: first || x.k === undefined ? p.seq++ : x.k, on: was && !!was.off === off && !!was.dup === !!x.dup ? was.on : !off, side: x.pair !== undefined && x.pair !== null && x.pair !== '' ? 'pair' : x.dup ? 'dup' : off ? x.type === 'chuyen' || x.kind === 'pay' ? 'pay' : 'bo' : '', cat0: was ? was.cat0 : x.cat, type0: was ? was.type0 : x.type };
  });
}
// Câu hỏi trùng sổ (trung-N) được Statement tính lại sau mỗi lần trả lời: thay các câu chưa trả lời bằng bộ mới. Đọc .asks trước tidy vì tidy tạo mảng khác
const isTrung = a => /^trung-/.test(a.id);
function take(list, p, first) {
  const ask = (list.asks || []).map(a => ({ ...a, id: str(a.id) })); p.items = tidy(list, p, first);
  p.asks = [...p.asks.filter(a => a.done || !isTrung(a)), ...ask.filter(a => askRows(a).length)];
}
// mine: những gì người dùng tự sửa trên một khoản, giữ lại khi đổi câu trả lời
const mark = (x, o) => { Object.assign(x, o); x.mine = { ...x.mine, ...o }; };
function reply(a, v, quiet) {
  const p = imp, L = askRows(a), ks = new Set(L.map(x => x.k)), isDay = a.kind === 'ngay' && v !== 'bo'; if (isDay && !inSpan(a, v)) return;
  a.snap = p.items.map(x => ({ ...x })); a.v = v; p.log = p.log.filter(x => x !== a); p.log.push(a);
  a.done = '…'; if (Statement.answer) take(Statement.answer(p.items, a.id, v), p);
  const hit = p.items.filter(x => ks.has(x.k));
  if (isDay) { hit.forEach(x => Object.assign(x, { date: v, dateBy: 'tay' })); }
  else if (v === 'bo') hit.forEach(x => { if (x.side !== 'pair') Object.assign(x, { off: true, on: false, side: x.side || 'bo' }); });
  const o = (a.opts || []).find(o => o.v === v), name = { giu: 'Hai khoản', gop: 'Một khoản', hoan: 'Hoàn tiền', no: 'Trả nợ thẻ' };
  a.done = isDay ? `${L.length} khoản: ngày ${dm(v)}` : v === 'bo' ? `Đã bỏ ${L.length} khoản không rõ ngày` : (isTrung(a) ? `${L.length} khoản giống sổ: ` : a.kind === 'chong' && L[0] ? L[0].desc + ': ' : `${a.n || L.length} khoản: `) + (o ? o.label : name[v] || v).toLowerCase();
  a.free = false; if (quiet) return; drawImp(); const d = document.querySelector(`[data-done="${CSS.escape(a.id)}"]`); if (d) d.focus({ preventScroll: true });
}
// Đổi câu trả lời: quay về trước lúc trả lời, rồi làm lại các câu trả lời và chỗ tự sửa sau đó
function redo(a) {
  const p = imp, now = p.items, at = p.log.indexOf(a), later = p.log.slice(at + 1), ks = new Set(a.snap.map(x => x.k)); p.log = p.log.slice(0, at);
  [a, ...later].forEach(x => x.done = ''); p.items = [...a.snap, ...now.filter(x => !ks.has(x.k))];
  if (Statement.answer) take(Statement.answer(p.items, ''), p); else p.asks = p.asks.filter(x => !isTrung(x));
  // Câu trùng sổ có thể đã khác sau khi đổi: chỉ trả lời lại khi vẫn là đúng câu đó
  for (const x of later) { const y = p.asks.find(y => y.id === x.id && y.text === x.text && !y.done); if (y && askRows(y).length) reply(y, x.v, true); }
  const mine = new Map(now.filter(x => x.mine).map(x => [x.k, x.mine])); p.items.forEach(x => { if (mine.has(x.k)) mark(x, mine.get(x.k)); }); drawImp();
}
// Nút cuối khi còn khoản thiếu ngày: đưa tới câu hỏi, không có câu hỏi thì mở chính khoản đó
function askDay() {
  const x = imp.items.find(noDay), a = imp.asks.find(a => !a.done && a.kind === 'ngay' && askRows(a).some(noDay)), el = a && $('imp').querySelector(`[data-ask="${CSS.escape(a.id)}"]`);
  if (el) { el.scrollIntoView({ block: 'start', behavior: smooth() }); el.classList.remove('hey'); void el.offsetWidth; el.classList.add('hey'); } else if (x) openTx({ ...x, id: null, row: x });
}
const dropImp = p => { if (p && p.urls) { p.urls.forEach(u => u && URL.revokeObjectURL(u)); p.urls = null; } };
const impProg = () => { const b = $('impL'); if (!b) return; b.textContent = (imp.files.length > 1 ? `${imp.pics ? 'Ảnh' : 'Tệp'} ${Math.min(imp.i + 1, imp.files.length)}/${imp.files.length}: ` : '') + (imp.label || 'Đang mở…'); $('imp').querySelector('.track i').style.width = imp.p * 100 + '%'; };
async function runImp(files, pics) {
  if (!files.length) return; const p = imp;
  if (!window.Statement) { p.errs = ['Phần đọc sao kê chưa tải xong. Kiểm tra mạng rồi tải lại trang.']; return drawImp(); }
  dropImp(p); Object.assign(p, { files, pics, i: 0, p: 0, label: '', errs: [], res: [], step: 'run', head: '', ac: new AbortController() }); drawImp();
  const ac = p.ac, halt = stopped(ac); halt.catch(() => { });
  try {
    for (; p.i < files.length; p.i++) {
      const f = files[p.i]; let pw, tried = false;
      for (; ;) try {
        const r = await Promise.race([Statement.read(f, { password: pw, signal: ac.signal, today: today(), pick: p.i, onProgress: (q, l) => { if (imp !== p || ac.signal.aborted) return; p.p = (p.i + Math.max(0, Math.min(1, q || 0))) / files.length; p.label = l; impProg(); } }), halt]);
        p.res.push(r); break;
      } catch (e) {
        const c = e && e.code; if (c === 'abort' || ac.signal.aborted) throw { code: 'abort' };
        if (c === 'password') {
          pw = undefined; Object.assign(p, { step: 'pass', name: f.name, wrong: !!e.wrong || tried }); drawImp(); tried = true;
          pw = await Promise.race([new Promise(r => p.answer = r), halt]); p.answer = null; Object.assign(p, { step: 'run', label: 'Đang mở tệp…' }); drawImp();
          if (pw) continue;
        }
        p.errs.push(`${f.name}: ${REASON[c] || 'không đọc được'}.`); break;
      } finally { if (imp === p && p.step !== 'pass') p.p = (p.i + 1) / files.length; }
      pw = undefined; // mật khẩu không giữ lại sau khi đọc xong tệp
    }
    const m = p.res.length ? Statement.merge(p.res) : null, rows = m ? m.rows : [], M = m && m.meta || {};
    if (!rows.length) { if (m && !p.errs.length) p.errs.push('Không thấy giao dịch nào. Chụp rõ phần có ngày và số tiền rồi thử lại.'); p.step = 'pick'; p.fixed = !!p.src; return drawImp(); }
    p.skipped = (m.skipped || []).length;
    Object.assign(p, { items: [], seq: 0, pairs: false, log: [], asks: (M.ask || []).map(a => ({ ...a, id: str(a.id) })), miss: (M.miss || []).map(x => ({ ...x })), anh: M.anh || [], trungAnh: M.trungAnh || 0, urls: pics ? files.map(f => URL.createObjectURL(f)) : null });
    take(Statement.toItems(rows, { srcId: p.src, rules, existing: [...all, ...pairOld()], today: today() }), p, true);
    p.tong = !pics && M.total > 0 ? M.total : 0;
    p.total = p.items.length; p.asks = p.asks.filter(a => askRows(a).length);
    p.step = 'review'; p.res = p.files = null; drawImp(false);
  } catch (e) { if (imp !== p) return; p.step = 'pick'; p.errs = e && e.code === 'abort' ? [] : ['Có lỗi khi đọc, bạn thử lại nhé.']; p.fixed = !!p.src; drawImp(); }
}
$('impP').onchange = e => { const f = [...e.target.files]; e.target.value = ''; runImp(f, true); };
$('impF').onchange = e => { const f = [...e.target.files]; e.target.value = ''; runImp(f, false); };
$('imp').onsubmit = e => { e.preventDefault(); const v = $('pw').value; if (!v) return $('pw').focus(); $('pw').value = ''; imp.answer && imp.answer(v); };
let pickK = null;
$('imp').onclick = e => {
  const q = s => e.target.closest(s), a = q('[data-i]'), s = q('[data-isrc]'), c = q('[data-ck]'), k = q('[data-icat]'), ed = q('[data-iedit]'), it = b => imp.items.find(x => x.k === +b), g = q('[data-ask]'), A = g && imp.asks.find(a => a.id === g.dataset.ask), at = n => e.target.closest(`[data-${n}]`);
  if (s) { imp.src = s.dataset.isrc; return drawImp(); }
  if (c) { const x = it(c.dataset.ck); mark(x, { on: !x.on }); c.setAttribute('aria-checked', String(x.on)); c.parentNode.classList.toggle('no', !x.on); return impCount(); }
  if (k) { pickK = it(k.dataset.icat); $('cGrid').innerHTML = catGrid(pickK.type, pickK.cat); return show($('dC'), 'hC'); }
  if (ed) { const x = it(ed.dataset.iedit); return openTx({ ...x, id: null, row: x }); }
  if (q('#impSave')) return saveImp();
  if (q('#dupJ')) return $('dupS').scrollIntoView({ block: 'start', behavior: smooth() });
  if (q('#dupA')) { const D = dupsOf(imp), on = D.some(x => !x.on); D.forEach(x => mark(x, { on })); return drawImp(); }
  if (at('zoom')) { $('bigP').src = shotOf(+at('zoom').dataset.zoom); $('hP').textContent = 'Ảnh ' + (+at('zoom').dataset.zoom + 1); return show($('dP'), 'hP'); }
  if (A && at('ans')) return reply(A, at('ans').dataset.ans);
  if (A && at('free-day')) { A.free = true; return drawImp(); }
  if (A && at('back-day')) { A.free = false; A.val = ''; return drawImp(); }
  if (A && at('use')) return reply(A, A.val);
  if (at('all-of')) { imp.asks.find(a => a.id === at('all-of').dataset.allOf).all = true; return drawImp(); }
  if (at('redo')) return redo(imp.asks.find(a => a.id === at('redo').dataset.redo));
  if (at('pairs')) { imp.pairs = !imp.pairs; return drawImp(); }
  if (at('ckp') || at('pall')) { const id = at('ckp') && at('ckp').dataset.ckp, L = imp.items.filter(x => x.side === 'pair' && (!id || String(x.pair) === id)), on = id ? !L[0].on : !!at('pall').dataset.pall; L.forEach(x => mark(x, { on })); return drawImp(); }
  if (at('miss')) { const m = imp.miss[+at('miss').dataset.miss], x = { type: 'chi', amount: 0, desc: '', cat: VN.OTHER.chi, date: '', src: imp.src, to: '', cand: [], said: '', ask: [], anh: m.anh, side: '', cat0: VN.OTHER.chi, type0: 'chi', miss: m }; return openTx({ ...x, id: null, row: x, shot: shotOf(m.anh) }, 'Nhìn ảnh rồi điền khoản còn thiếu.'); }
  if (at('nomiss')) { imp.miss[+at('nomiss').dataset.nomiss].done = true; return drawImp(); }
  if (at('next')) { const x = imp.items.find(flagged), el = x && $('imp').querySelector(`[data-row="${x.k}"]`); if (el) { el.scrollIntoView({ block: 'center', behavior: smooth() }); openTx({ ...x, id: null, row: x }); } return; }
  if (a) ({ other: () => { imp.fixed = false; drawImp(); }, new: () => openS(null, id => { imp.src = id; imp.fixed = true; drawImp(); }), pics: () => $('impP').click(), file: () => { $('impF').accept = (window.Statement && Statement.accept) || ''; $('impF').click(); }, stop: () => imp.ac.abort(), again: () => { imp.next = imp.src; drawImp(); }, keep: () => { imp.next = ''; drawImp(); }, drop: () => { newImp(imp.next); drawImp(); }, skip: () => imp.answer && imp.answer('') })[a.dataset.i]();
};
// Ngày gõ ở thẻ hỏi chỉ là nháp cho tới khi chạm "Dùng ngày"
$('imp').addEventListener('change', e => { if (!e.target.matches('[data-day]')) return; const g = e.target.closest('[data-ask]'), a = imp.asks.find(a => a.id === g.dataset.ask), v = a.val = realDate(e.target.value) ? e.target.value : '', ok = !!v && inSpan(a, v), b = g.querySelector('[data-use]'); b.disabled = !ok; b.textContent = v ? 'Dùng ngày ' + dm(v) : 'Chưa chọn ngày'; g.querySelector('.err').hidden = !v || ok; });
$('dP').addEventListener('close', () => $('bigP').removeAttribute('src'));
// Đổi danh mục một nơi bán thì các khoản cùng tên trong lần nhập này đổi theo
$('cGrid').onclick = e => { const b = e.target.closest('[data-c]'); if (!b || !pickK) return; const n = imp.items.filter(x => x.type === pickK.type && x.desc === pickK.desc && !mark(x, { cat: b.dataset.c })).length; $('dC').close(); drawImp(); if (n > 1) toast(`Đã đổi ${n} khoản ${pickK.desc} sang ${b.dataset.c}`); };
// Cặp mua rồi hủy không vào sổ, nhưng phải nhớ để lần nhập sau không coi một nửa là khoản mới.
// Khóa riêng sothuchi.pair: [[ngày, tiền, loại, tên, nguồn], …]. Hỏng hay hết chỗ thì coi như không có, không cản việc lưu.
const PAIRS = 400, okPair = e => Array.isArray(e) && realDate(e[0]) && Number.isSafeInteger(e[1]) && e[1] > 0 && (e[2] === 'chi' || e[2] === 'thu') && typeof e[3] === 'string' && typeof e[4] === 'string';
function pairRead() { try { const a = JSON.parse(localStorage.getItem(PRE + 'pair') || '[]'); return Array.isArray(a) ? a.filter(okPair).map(e => [e[0], e[1], e[2], e[3].slice(0, 200), e[4].slice(0, 100)]) : []; } catch (e) { return []; } }
function pairWrite(a) { try { a.length ? localStorage.setItem(PRE + 'pair', JSON.stringify(a.slice(-PAIRS))) : localStorage.removeItem(PRE + 'pair'); dbBao(); return true; } catch (e) { return false; } }
const pairOld = () => pairRead().map(([date, amount, type, desc, src], i) => ({ id: 'de-rieng-' + i, date, amount, type, desc, src, to: '', said: '', imp: true }));
// Những dòng chưa có trong a, tính cả số lần lặp
function pairNew(a, list) { const n = new Map(); a.forEach(e => { const k = JSON.stringify(e); n.set(k, (n.get(k) || 0) + 1); }); return list.filter(e => { const k = JSON.stringify(e), c = n.get(k) || 0; if (c) n.set(k, c - 1); return !c; }); }
function pairAdd(list, all) { const a = pairRead(), add = all ? list : pairNew(a, list.filter(okPair)); return add.length && pairWrite([...a, ...add]) ? add : []; }
function pairDrop(list) { if (!list.length) return; const a = pairRead(); for (const e of list) { const k = JSON.stringify(e), i = a.findLastIndex(x => JSON.stringify(x) === k); if (i >= 0) a.splice(i, 1); } pairWrite(a); }
// Các cặp để riêng trong lần nhập này mà sổ và phần đã nhớ chưa có đủ CẢ HAI nửa. Khoản cũ đã khớp với dòng khác thì không tính lại
function pairsApart(p) {
  const used = new Set(p.items.map(x => x.dup).filter(Boolean)), left = new Map(), key = (d, a, t, s) => [d, a, t, s].join('|'), P = new Map(), out = [];
  for (const x of [...all, ...pairOld()]) if (!used.has(x.id)) { const k = key(x.date, x.amount, x.type, x.src); left.set(k, (left.get(k) || 0) + 1); }
  p.items.forEach(x => { if (x.side === 'pair' && !x.on && realDate(x.date)) P.has(x.pair) ? P.get(x.pair).push(x) : P.set(x.pair, [x]); });
  for (const c of P.values()) { const ks = c.map(x => key(x.date, x.amount, x.type, x.src)); if (ks.every(k => left.get(k) > 0)) ks.forEach(k => left.set(k, left.get(k) - 1)); else c.forEach(x => out.push([x.date, x.amount, x.type, x.desc, x.src])); }
  return out.filter(okPair);
}
const backLot = (ch, lot) => () => { try { if (ch.length) revert(ch); pairDrop(lot); } catch (e) { fail(e); } };
// Nhãn ảnh lưu cùng khoản, để sau này xem lại hoặc xóa theo từng ảnh. Ảnh thì không lưu.
const tepOf = (p, x) => { const a = p.pics && Number.isInteger(x.anh) && p.anh[x.anh]; return a ? `Ảnh ${x.anh + 1}${/^IMG_?\d+/i.test(a.name || '') ? ', ' + a.name.replace(/\.\w+$/, '') : ''}` : ''; };
function saveImp() {
  const p = imp, pick = p.items.filter(x => x.on), apart = pairsApart(p); if (p.step !== 'review') return;
  if (!pick.length) { const lot = pairAdd(apart, true), was = nhapRead(); nhapWrite({ ...was, [p.src]: Date.now() }); dropImp(p); imp = null; $('dI').close(); draw(); return toast('Không có khoản mới' + (lot.length ? '. Đã nhớ các cặp mua rồi hủy' : ''), lot.length ? () => { backLot([], lot)(); nhapWrite(was); draw(); } : null); }
  if (pick.some(noDay)) return askDay();
  const at = Date.now(), ids = pick.map(uid), learn = new Map(); pick.forEach(x => { const r = learned({ type: x.type0, cat: x.cat0 }, x); if (r) learn.set(r.id, r.d); });
  try {
    const ch = commit(m => { pick.forEach((x, i) => { if (!realDate(x.date)) throw { code: 'ngay' }; put(m, 'tx', ids[i], body({ ...x, xem: x.check ? 1 : 0, imp: 1, tep: tepOf(p, x), at: at - i })); if (x.chiaNhom && x.chiaNhom.ids.length && m.grp.has(x.chiaNhom.g)) NhomSo.save(m, impGx(x), { txId: ids[i], put, rm }); }); learn.forEach((d, id) => put(m, 'rule', id, d)); }), lot = pairAdd(apart, true); last = ch;
    const n = pick.filter(x => x.check).length, skip = dupsOf(p).filter(x => !x.on).length; dropImp(p); imp = null; $('dI').close(); flt = { ...FREE }; $('q').value = '';
    const ms = months(pick); if (!ms.includes(ym)) { ym = [...ms].sort().pop(); pull(); } cardId = p.src; go('card', true);
    toast(`Đã lưu ${pick.length} khoản${skip ? `, bỏ qua ${skip} khoản giống khoản đã ghi` : ''}${n ? `, ${n} khoản cần xem lại` : ''}`, backLot(ch, lot));
  } catch (e) { fail(e); }
}
$('dI').addEventListener('close', () => {
  if ($('dI').open) return; const p = imp; if (p) p.next = '';
  if (p && p.ac && (p.step === 'run' || p.step === 'pass')) { p.ac.abort(); dropImp(p); imp = null; }
  else if (p && p.step === 'review') toast(`Còn ${p.items.filter(x => x.on).length} khoản chưa lưu`, () => openI(''), 'Mở lại');
  pump();
});

// ----- xem lại các lần nhập, xóa hàng loạt khoản sai -----
// Một lần nhập = các khoản nhập từ thẻ được lưu cùng lúc (at cách nhau 1 phần nghìn giây). Khoản nhập trước khi có dấu imp thì nhận qua chữ sao kê.
const isImp = x => !!x.imp || !!x.said && !VN.amounts(x.said).some(a => a.v === x.amount);
let lotC = null, lotA = null;
function lots() {
  if (lotA === all) return lotC; lotA = all; const L = []; let g = null;
  for (const x of all.filter(isImp).sort((a, b) => (b.at || 0) - (a.at || 0))) { if (!g || g.end - (x.at || 0) > 1000) L.push(g = { at: x.at || 0, rows: [] }); g.end = x.at || 0; g.rows.push(x); }
  for (let i = L.length; i--;) if (L[i].rows.length < 2 && !L[i].rows[0].imp) L.splice(i, 1); // một khoản lẻ không có dấu: có thể là khoản nói
  for (const l of L) { l.id = String(l.end); const n = {}; l.rows.forEach(x => { const k = x.type === 'chuyen' ? x.to : x.src; n[k] = (n[k] || 0) + 1; }); l.src = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''; }
  return lotC = L;
}
let lot = null; // { src: chỉ xem thẻ này, ids: các khoản của lần đang xem, pick: khoản chọn để xóa }
const when = t => { const d = new Date(t); return `${dayName(VN.iso(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function openL(src, x) {
  hush(); lot = { src, ids: null, pick: new Set(), one: !!x }; const l = x && lots().find(l => l.rows.some(r => r.id === x.id)); if (l) pickLot(l);
  show($('dL'), 'hL'); drawL(); if (x) { const b = $('lots').querySelector(`[data-lot-edit="${CSS.escape(x.id)}"]`); b && b.scrollIntoView({ block: 'center' }); }
}
const pickLot = l => { lot.ids = new Set(l.rows.map(x => x.id)); lot.at = l.at; lot.pick = new Set(); };
const lotRow = x => `<div class="ir" data-lrow="${E(x.id)}"><button type="button" class="ck" role="checkbox" aria-checked="${lot.pick.has(x.id)}" aria-label="Chọn xóa ${E(x.desc)}, ${vnd(x.amount)} đồng" data-lck="${E(x.id)}"><i>${ic('check')}</i></button><button type="button" class="tx" data-lot-edit="${E(x.id)}">${catIc(x.cat)}<span class="t"><b>${E(x.desc)}</b><small>${x.xem ? '<em class="tag">Xem lại</em>' : ''}${E(dm(x.date))}, ${E(x.cat)}</small></span>${amt(x)}</button></div>`;
const lotSum = a => [sum(a, 'chi') ? 'chi ' + vnd(sum(a, 'chi')) + 'đ' : '', sum(a, 'thu') ? 'thu ' + vnd(sum(a, 'thu')) + 'đ' : ''].filter(Boolean).join(', ');
function lotParts(rows) { // theo ảnh nếu biết, không thì theo ngày
  const m = new Map(), by = rows.some(x => x.tep), key = x => by ? str(x.tep) || 'Không rõ ảnh' : x.date;
  for (const x of [...rows].sort(by ? (a, b) => str(a.tep).localeCompare(str(b.tep), 'vi', { numeric: true }) || b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0) : byNew)) m.has(key(x)) ? m.get(key(x)).push(x) : m.set(key(x), [x]);
  return [...m].map(([k, a]) => ({ k, name: by ? k : dayName(k), a, by }));
}
function drawL() {
  if (!lot) return; const sc = $('lots').querySelector('.sc'), y = sc ? sc.scrollTop : 0, rows = lot.ids ? all.filter(x => lot.ids.has(x.id)) : [];
  if (lot.ids && !rows.length) { lot.ids = null; lot.pick.clear(); }
  $('dL').dataset.at = lot.ids ? 'one' : 'all'; $('hL').textContent = lot.ids ? 'Khoản đã nhập' : 'Các lần nhập';
  if (!lot.ids) {
    const L = lots().filter(l => !lot.src || l.src === lot.src);
    $('lots').innerHTML = L.length ? `<div class="sc"><p class="foot">Chọn một lần nhập để xem từng khoản và xóa các khoản sai.</p><div class="group">${L.map(l => { const s = srcs.find(s => s.id === l.src), t = new Set(l.rows.map(x => x.tep).filter(Boolean)).size; return `<button type="button" class="cell" data-lot="${l.id}">${s ? swatch(s) : `<i class="tile">${ic('import')}</i>`}<span>${E(when(l.at))}<small>${E(s ? s.name : 'Chưa rõ thẻ')}, ${l.rows.length} khoản${t ? ` từ ${t} ảnh` : ''}<br>${lotSum(l.rows)}</small></span>${ic('right')}</button>`; }).join('')}</div></div>` : '<p class="empty">Chưa có lần nhập nào.</p>';
    return;
  }
  for (const i of [...lot.pick]) if (!rows.some(x => x.id === i)) lot.pick.delete(i);
  const P = lotParts(rows), nx = rows.filter(x => x.xem).length, n = lot.pick.size, s = srcs.find(s => s.id === (rows[0].type === 'chuyen' ? rows[0].to : rows[0].src));
  $('lots').innerHTML = `<div class="sc">${lot.one ? '' : `<button type="button" class="back lback" data-l="back">${ic('left')}Các lần nhập</button>`}<p class="into">${s ? swatch(s) + E(s.name) + ', ' : ''}nhập ${E(when(lot.at).replace(/^H/, 'h'))}</p><p class="foot">Đánh dấu khoản sai để xóa. Chạm vào tên để sửa.</p>
    <div class="qb lq"><button type="button" class="pill" data-l="all">${n === rows.length ? 'Bỏ chọn' : `Chọn cả ${rows.length} khoản`}</button>${nx && nx < rows.length ? `<button type="button" class="pill" data-l="xem">Chọn ${nx} khoản cần xem lại</button>` : ''}</div>`
    + P.map((p, i) => `<section class="day"><div class="duph"><h3 class="sideh">${E(p.name)}<small>${p.a.length} khoản${lotSum(p.a) ? ', ' + lotSum(p.a) : ''}</small></h3><button type="button" class="pill" data-lpart="${i}" aria-label="${p.a.every(x => lot.pick.has(x.id)) ? 'Bỏ chọn' : 'Chọn'} ${E(p.name)}">${p.a.every(x => lot.pick.has(x.id)) ? 'Bỏ chọn' : p.by ? 'Chọn cả ảnh' : 'Chọn cả ngày'}</button></div><div class="group">${p.a.map(lotRow).join('')}</div></section>`).join('')
    + `</div><div class="dock"><button type="button" class="btn wide del" id="lotDel"${n ? '' : ' disabled'}>${n ? `Xóa ${n} khoản` : 'Chưa chọn khoản nào'}</button></div>`;
  $('lots').querySelector('.sc').scrollTop = y;
}
$('lots').addEventListener('click', e => {
  const q = s => e.target.closest(s), flip = a => { const on = !a.every(i => lot.pick.has(i)); a.forEach(i => on ? lot.pick.add(i) : lot.pick.delete(i)); drawL(); }, rows = lot.ids ? all.filter(x => lot.ids.has(x.id)) : []; let b;
  if (b = q('[data-lot]')) { const l = lots().find(l => l.id === b.dataset.lot); if (l) { pickLot(l); drawL(); $('lots').querySelector('.sc').scrollTop = 0; } return; }
  if (b = q('[data-lck]')) { flip([b.dataset.lck]); const c = $('lots').querySelector(`[data-lck="${CSS.escape(b.dataset.lck)}"]`); return c && c.focus({ preventScroll: true }); }
  if (b = q('[data-lot-edit]')) { const x = rows.find(x => x.id === b.dataset.lotEdit); return x && openTx(x); }
  if (b = q('[data-lpart]')) return flip(lotParts(rows)[+b.dataset.lpart].a.map(x => x.id));
  if (b = q('[data-l]')) { if (b.dataset.l === 'back') { lot.ids = null; lot.pick.clear(); return drawL(); } return flip(rows.filter(x => b.dataset.l === 'all' || x.xem).map(x => x.id)); }
  if (q('#lotDel') && lot.pick.size) try {
    const ids = [...lot.pick], was = lot.ids, at = lot.at, ch = commit(m => ids.forEach(i => rm(m, 'tx', i))), n = ch.filter(c => c[0] === 'tx').length;
    toast(`Đã xóa ${n} khoản`, () => { if (lot && !lot.ids) { lot.ids = was; lot.at = at; } back(ch)(); });
  } catch (e) { fail(e); }
});
$('eLot').onclick = () => { const x = edit; $('dT').close(); openL('', x); };
$('dL').addEventListener('close', () => { if (!$('dL').open) lot = null; });

// ----- đưa tệp ra ngoài: bảng chia sẻ của iPhone, hoặc tải xuống -----
async function give(name, type, data) {
  const f = new File([data], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
// ----- xuất CSV -----
async function csv(rows, name) {
  const c = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, T = { chi: 'Chi', thu: 'Thu', chuyen: 'Chuyển' };
  const data = '\ufeff' + [['Ngày', 'Loại', 'Số tiền', 'Phần của tôi', 'Nội dung', 'Danh mục', 'Nguồn', 'Đến', 'Câu nói', 'Cần xem'], ...[...rows].sort(byNew).map(x => [x.date, T[x.type], x.amount, x.type === 'chi' || x.type === 'thu' ? own(x) : '', x.desc, x.cat, sn(x.src), sn(x.to), x.said, x.xem ? 'x' : ''])].map(r => r.map(c).join(',')).join('\r\n');
  try { await give(name, 'text/csv', data); } catch (e) { toast('Chưa xuất được tệp, bạn thử lại nhé.'); }
}
$('csv').onclick = () => csv(txs, 'thu-chi-' + ym + '.csv');
$('csvAll').onclick = () => csv(all, 'thu-chi-tat-ca-' + today() + '.csv');
// CSV một nhóm (T31): mỗi khoản một dòng, mỗi thành viên một cột "phần"; dòng cuối "Tổng chi" = tổng nhóm. Muốn PDF: mở tệp rồi dùng "In" của Safari.
// NHOMCSV.text(grpId, kho?) → chuỗi CSV · NHOMCSV.xuat(grpId) → tải/chia sẻ tệp. Không có nguồn tiền, thẻ hay câu nói.
const NHOMCSV = (() => {
  const c = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  function text(grpId, kho) {
    const K = kho || mem, g = K.grp.get(grpId); if (!g) return '';
    const tv = g.tv || [], nm = id => (tv.find(t => t.id === id) || {}).ten || '?', xs = [...K.gx.values()].filter(x => x && x.g === grpId).sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.at || 0) - (b.at || 0));
    const L = { chi: 'Chi', thu: 'Thu', gop: 'Góp quỹ' }, loai = x => x.loai === 'tra' ? x.giao ? 'Bàn giao quỹ' : x.tu === 'quy' ? 'Hoàn quỹ' : 'Trả lại' : (L[x.loai || 'chi'] || x.loai) + (x.tu === 'quy' ? ' (quỹ)' : '');
    const ai = x => x.tu === 'quy' && (x.loai === 'chi' || x.loai === 'thu') ? `Quỹ (${nm(x.by)} giữ)` : x.tra && Object.keys(x.tra).length > 1 ? Object.entries(x.tra).map(([k, v]) => `${nm(k)} ${vnd(v)}`).join(' + ') : nm(x.by);
    const head = ['Ngày', 'Loại', 'Nội dung', 'Danh mục', 'Số tiền', 'Người trả / nhận', 'Đến', ...tv.map(t => 'Phần ' + t.ten)];
    const rows = xs.map(x => { const p = x.loai === 'chi' || x.loai === 'thu' || !x.loai; return [x.date, loai(x), x.desc, x.cat, x.amount, ai(x), x.den ? nm(x.den) : '', ...tv.map(t => p ? (x.chia || {})[t.id] || 0 : '')]; });
    const chi = xs.filter(x => (x.loai || 'chi') === 'chi'), tong = ['', 'Tổng chi', '', '', chi.reduce((n, x) => n + x.amount, 0), '', '', ...tv.map(t => chi.reduce((n, x) => n + ((x.chia || {})[t.id] || 0), 0))];
    return '\ufeff' + [head, ...rows, tong].map(r => r.map(c).join(',')).join('\r\n');
  }
  async function xuat(grpId) { const g = mem.grp.get(grpId), t = text(grpId); if (!t) return; try { await give('nhom-' + VN.strip(g.ten || 'nhom').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + today() + '.csv', 'text/csv', t); } catch (e) { toast('Chưa xuất được tệp, bạn thử lại nhé.'); } }
  return { text, xuat };
})();
window.NHOMCSV = NHOMCSV;

// ----- sao lưu -----
function bkText() { let t = 0; try { t = +localStorage.getItem(PRE + 'bk'); } catch (e) { } $('bkNote').textContent = (t ? 'Gần nhất: ' + new Date(t).toLocaleDateString('vi-VN') : 'Chưa có bản sao nào') + '. Chọn “Lưu vào Tệp” (Save to Files), rồi iCloud Drive'; }
$('bk').onclick = async () => {
  try { mem = read(); } catch (e) { }
  if (!await give('so-thu-chi-' + today() + '.json', 'application/json', JSON.stringify({ v: BAN_SO, ...dump(mem), pair: pairRead(), lap: lapRead() }))) return;
  try { localStorage.setItem(PRE + 'bk', Date.now()); toast('Đã lưu bản sao'); } catch (e) { toast('Đã lưu bản sao, nhưng máy hết chỗ nên không ghi được ngày sao lưu.'); } draw(); bkText();
};
// Kiểm một mục trong bản sao: đúng kiểu thì trả về bản sạch, không thì null
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), text = (v, n) => v === undefined || v === null ? '' : typeof v === 'string' ? v.slice(0, n) : null;
const time = v => typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, gio()) : 0;
const stamp = x => typeof x.upd === 'number' ? x.upd : time(x.at); // bản kiểu cũ chưa có upd
const CLEAN = {
  tx(x) {
    const amount = typeof x.amount === 'string' && /^\d{1,15}$/.test(x.amount) ? +x.amount : x.amount; // bản cũ từng lưu số dưới dạng chữ
    if (!['chi', 'thu', 'chuyen'].includes(x.type) || !Number.isSafeInteger(amount) || amount <= 0 || !realDate(x.date)) return null;
    const s = { desc: text(x.desc, 200), cat: text(x.cat, 60), src: text(x.src, 100), to: text(x.to, 100), said: text(x.said, 1000) }; if (Object.values(s).includes(null)) return null;
    s.cat = s.cat || VN.OTHER[x.type]; s.desc = s.desc || s.cat;
    return { ...body({ ...x, ...s, amount, cand: Array.isArray(x.cand) ? x.cand.filter(c => typeof c === 'string').slice(0, 50) : [], at: time(x.at) || 1 }), upd: time(x.upd) || time(x.at) };
  },
  src(x) { const name = text(x.name, 60), alias = text(x.alias, 200); if (!name || !name.trim() || alias === null || typeof x.kind !== 'string' || !has(KIND, x.kind)) return null; return { ...sBody({ name: name.trim(), kind: x.kind, alias, order: Number.isFinite(x.order) ? x.order : 0, hidden: x.hidden === true, im: !!x.im, chot: x.chot, han: x.han, pnT: x.pnT, pnN: x.pnN, sk: x.sk, uu: x.uu, mau: x.mau, mauKiem: x.mauKiem, mauBo: x.mauBo, mauKhong: x.mauKhong, mauGoi: x.mauGoi, mauChon: x.mauChon }), upd: x.upd === -1 ? -1 : time(x.upd) }; },
  rule(x) { const key = text(x.key, 80), cat = text(x.cat, 60), name = text(x.name, 80); if (!key || !cat || name === null || !['chi', 'thu'].includes(x.type)) return null; return { key, type: x.type, cat, ...(name ? { name } : {}), upd: time(x.upd) }; },
  grp(x) { const g = gBody(x); return g && { ...g, at: time(x.at) || 1, upd: time(x.upd) || time(x.at) }; },
  gx(x) { const g = gxBody(x); return g && { ...g, at: time(x.at) || 1, upd: time(x.upd) || time(x.at) }; },
  gnk(x) { const g = gnkBody(x); return g && { ...g, upd: time(x.upd) || g.at }; },
  ts(x) { const g = tsBody(x); return g && { ...g, at: time(x.at) || 1, upd: time(x.upd) || time(x.at) }; },
};
// Nhóm và khoản nhóm: bản sạch hoặc null. Dùng chung cho lưu (nhom.js) và nạp bản sao.
// grp: { ten ≤60, ic emoji ≤8 ký tự, tv: [{ id, ten, toi?: 1, roi?: 1 }] 1…30 người, đúng một toi, giu: mã người giữ quỹ, luu?: 1 lưu trữ, ma? }
const chars = (s, n) => Array.from(s).slice(0, n).join(''), okId = v => typeof v === 'string' && v.length > 0 && v.length <= 40;
// mau: cách chia lần trước của nhóm { cach, nhap: { mã: số }, ai: [mã] } ("Dùng cách chia lần trước")
function mauOf(o, ids) {
  if (!o || typeof o !== 'object' || !['deu', 'phan', 'tien'].includes(o.cach) || !Array.isArray(o.ai)) return null;
  const ai = [...new Set(o.ai.filter(i => ids.has(i)))].slice(0, 30), nhap = {};
  for (const [k, v] of Object.entries(o.nhap && typeof o.nhap === 'object' ? o.nhap : {})) if (ids.has(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e15) nhap[k] = v;
  return ai.length ? { cach: o.cach, nhap, ai } : null;
}
function gBody(x) {
  if (!x || typeof x !== 'object') return null;
  const ten = text(x.ten, 60), ic = typeof x.ic === 'string' ? chars(x.ic.trim(), 8) : '', tv = Array.isArray(x.tv) ? x.tv : null;
  if (!ten || !ten.trim() || !tv || !tv.length || tv.length > 30) return null;
  const seen = new Set(), L = [];
  for (const p of tv) { if (!p || !okId(p.id) || seen.has(p.id) || typeof p.ten !== 'string' || !p.ten.trim()) return null; seen.add(p.id); L.push({ id: p.id, ten: chars(p.ten.trim(), 40), ...(p.toi ? { toi: 1 } : {}), ...(p.roi && !p.toi ? { roi: 1 } : {}), ...(typeof p.he === 'number' && Number.isFinite(p.he) && p.he > 0 && p.he <= 1000 && p.he !== 1 ? { he: p.he } : {}) }); } // he: hệ số mặc định (A + vợ = 2 phần)
  const me = L.filter(p => p.toi); if (me.length !== 1) return null;
  return { ten: ten.trim(), ...(ic ? { ic } : {}), tv: L, giu: seen.has(x.giu) ? x.giu : me[0].id, ...(x.luu ? { luu: 1 } : {}), ...(x.quy ? { quy: 1 } : {}), ...(okId(x.ma) ? { ma: x.ma } : {}), ...(mauOf(x.mau, seen) ? { mau: mauOf(x.mau, seen) } : {}), at: x.at || Date.now() }; // quy: nhóm có quỹ chung, giu = người giữ quỹ hiện tại
}
// gx: { g, loai 'chi' | 'tra' | 'gop' (góp quỹ), tu?: 'quy' (chi/tra từ quỹ), giao?: 1 (tra bàn giao quỹ), desc, cat, amount, date, ym, said (ghi chú), by: người trả / người chuyển, den: người nhận (tra),
//       cach 'deu' | 'phan' | 'tien', nhap: { mã: số người dùng gõ }, chia: { mã: đồng } tổng đúng bằng amount, tx: mã khoản sổ cá nhân liên kết }
// Khoản tra luôn có chia = { [den]: amount }: số dư mọi khoản cùng một công thức du[by] += amount, du[i] −= chia[i].
function gxBody(x) {
  if (!x || typeof x !== 'object' || typeof x.g !== 'string' || !x.g || x.g.length > 100) return null;
  const amount = x.amount, loai = ['chi', 'tra', 'gop', 'thu'].includes(x.loai) ? x.loai : '';
  if (!loai || !Number.isSafeInteger(amount) || amount <= 0 || amount > 1e15 || !realDate(x.date) || !okId(x.by)) return null;
  const s = { desc: text(x.desc, 200), cat: text(x.cat, 60), said: text(x.said, 1000), tx: text(x.tx, 100), tx2: text(x.tx2, 100), anh: text(x.anh, 40) }; if (Object.values(s).includes(null)) return null;
  const nums = (o, ok) => { if (!o || typeof o !== 'object' || Array.isArray(o)) return null; const e = Object.entries(o); if (e.length > 30 || e.some(([k, v]) => !okId(k) || !ok(v))) return null; return Object.fromEntries(e); }, dong = v => Number.isSafeInteger(v) && v >= 0, so = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e15;
  let chia, nhap = {}, cach = 'tien';
  if (loai === 'tra' || loai === 'gop') { if (!okId(x.den) || loai === 'tra' && x.den === x.by && x.tu !== 'quy') return null; chia = { [x.den]: amount }; } // gop: người góp → người giữ lúc đó, được by === den (người giữ tự góp)
  else { chia = nums(x.chia, dong); nhap = x.nhap === undefined ? {} : nums(x.nhap, so); cach = ['deu', 'phan', 'tien'].includes(x.cach) ? x.cach : ''; if (!chia || !nhap || !cach || !Object.keys(chia).length || Object.values(chia).reduce((a, b) => a + b, 0) !== amount) return null; }
  // tra (nhiều người trả, chi/thu): { mã: đồng } tổng đúng amount; by là một người trong đó. Thiếu hoặc sai thì bỏ (một người trả như cũ)
  let tra = null; if ((loai === 'chi' || loai === 'thu') && x.tra !== undefined) { tra = nums(x.tra, v => Number.isSafeInteger(v) && v > 0); if (!tra || Object.keys(tra).length < 2 || Object.values(tra).reduce((a, b) => a + b, 0) !== amount) tra = null; else if (!(x.by in tra)) return null; }
  s.cat = s.cat || (loai === 'chi' ? VN.OTHER.chi : loai === 'thu' ? VN.OTHER.thu : VN.OTHER.chuyen); s.desc = s.desc || s.cat;
  return { g: x.g, loai, desc: s.desc, cat: s.cat, amount, date: x.date, ym: x.date.slice(0, 7), said: s.said, by: x.by, ...(loai === 'tra' || loai === 'gop' ? { den: x.den } : {}), ...(tra ? { tra } : {}), ...(x.tu === 'quy' && loai !== 'gop' ? { tu: 'quy' } : {}), ...(x.kiem && x.tu === 'quy' && (loai === 'chi' || loai === 'thu') ? { kiem: 1 } : {}), ...(s.anh ? { anh: s.anh } : {}), ...(s.tx2 ? { tx2: s.tx2 } : {}), ...(x.giao && loai === 'tra' ? { giao: 1 } : {}), cach, nhap, chia, ...(s.tx ? { tx: s.tx } : x.boTx ? { boTx: 1 } : {}), at: x.at || Date.now() }; // boTx: đã xóa khoản sổ liên kết, không tạo lại
}
// gnk: một dòng nhật ký nhóm { g, x: mã khoản, loai 'them' | 'sua' | 'xoa', at, t?: mô tả ngắn, truoc?, sau?: bản khoản (≤ 4.000 ký tự) }
function gnkBody(x) {
  if (!x || typeof x !== 'object' || typeof x.g !== 'string' || !x.g || x.g.length > 100 || !['them', 'sua', 'xoa'].includes(x.loai)) return null;
  const t = text(x.t, 300), xs = text(x.x, 100), at = time(x.at); if (t === null || xs === null || !at) return null;
  const snap = o => o && typeof o === 'object' && !Array.isArray(o) && JSON.stringify(o).length <= 4000 ? o : undefined, a = snap(x.truoc), b = snap(x.sau);
  return { g: x.g, x: xs, loai: x.loai, at, ...(t ? { t } : {}), ...(a ? { truoc: a } : {}), ...(b ? { sau: b } : {}) };
}
// ts: một món/lô tích sản (đặc tả plan/v9/VANG-*.md). Trường lõi sai kiểu thì bỏ cả món; trường phụ sai kiểu thì bỏ trường đó.
// Trường chưa biết (bản app mới hơn, chứng chỉ quỹ) được giữ nguyên nếu là chữ/số/đúng-sai ngắn, để đồng bộ không làm rơi dữ liệu.
// { goc, nhom 'vang'|'ccq', chu, hieu, loai, ten, maGia, slm (số nguyên, 1/10.000 chỉ), ngayMua, tl, cong, giam, giaVang, tong (đồng),
//   ngayBan, tienBan, mucDich, chuaChac?: 1, ghiChu, tt 'giu'|'ban'|'tang'|'doi', mon? (số món nữ trang), tx?, phieu?, cha?, at }
// slm: số nguyên theo đơn vị của ts-tinh.js (1/10.000 chỉ). Ở đây chỉ kiểm là số nguyên dương, không đổi đơn vị.
const TS_TEXT = { goc: 40, chu: 40, hieu: 60, loai: 120, ten: 200, maGia: 40, mucDich: 40, ghiChu: 1000, tx: 2000, txBan: 2000, phieu: 60, cha: 100, nguon: 120 };
const TS_DONG = ['giaVang', 'tienBan', 'phiGop'], TS_AM = ['cong', 'giam'], TS_LOI = new Set(['id', 'upd', 'at', 'slm', 'tong', 'tl', 'tt', 'nhom', 'ngayMua', 'ngayBan', 'chuaChac', 'mon', ...Object.keys(TS_TEXT), ...TS_DONG, ...TS_AM]);
function tsBody(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const slm = typeof x.slm === 'string' && /^\d{1,12}$/.test(x.slm) ? +x.slm : x.slm, tong = x.tong === undefined || x.tong === null ? 0 : x.tong;
  if (!Number.isSafeInteger(slm) || slm < (x.kieu === 'gia' ? 0 : 1) || slm > 1e12 || !Number.isSafeInteger(tong) || tong < 0 || tong > 1e15) return null;
  const tt = x.tt === undefined ? 'giu' : x.tt; if (!['giu', 'ban', 'tang', 'doi'].includes(tt)) return null;
  const o = { nhom: x.nhom === 'ccq' ? 'ccq' : 'vang', slm, tong, tt };
  for (const [k, n] of Object.entries(TS_TEXT)) { const v = x[k]; if (typeof v === 'string' && v) o[k] = v.slice(0, n); }
  for (const k of TS_DONG) { const v = x[k]; if (Number.isSafeInteger(v) && v >= 0 && v <= 1e15) o[k] = v; }
  for (const k of TS_AM) { const v = x[k]; if (Number.isSafeInteger(v) && Math.abs(v) <= 1e15) o[k] = v; } // công âm: tiệm bù tiền (dữ liệu thật có)
  if (typeof x.tl === 'number' && Number.isFinite(x.tl) && x.tl >= 0 && x.tl <= 1e12) o.tl = x.tl; else if (typeof x.tl === 'string' && x.tl.trim()) o.tl = x.tl.slice(0, 40);
  if (Number.isSafeInteger(x.mon) && x.mon > 0 && x.mon <= 1e6) o.mon = x.mon;
  if (realDate(x.ngayMua)) o.ngayMua = x.ngayMua;
  if (realDate(x.ngayBan)) o.ngayBan = x.ngayBan;
  if (x.chuaChac === true || x.chuaChac === 1) o.chuaChac = 1;
  let more = 0;
  for (const [k, v] of Object.entries(x)) {
    if (TS_LOI.has(k) || !/^[A-Za-z_][A-Za-z0-9_]{0,23}$/.test(k) || more >= 30) continue;
    const ok = typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v) || typeof v === 'string' && v.length <= 500 || Array.isArray(v) && v.length <= 20 && v.every(e => typeof e === 'string' && e.length <= 60);
    if (ok) { o[k] = Array.isArray(v) ? v.slice() : v; more++; }
  }
  o.at = typeof x.at === 'number' && Number.isFinite(x.at) && x.at > 0 ? x.at : Date.now();
  if (typeof x.upd === 'number' && Number.isFinite(x.upd) && x.upd > 0) o.upd = x.upd; // put() vẫn đặt upd mới khi ghi; CLEAN.ts kẹp theo giờ máy chủ
  return o;
}
// Dấu xóa (kể cả ts/): món đã xóa không sống lại từ bản sao, đồng bộ hay nhập lại, trừ khi người dùng khôi phục sau đó
// (hoàn tác, "khôi phục" khi nhập: put() đặt upd mới hơn dấu xóa). Nhập Excel: màn vàng chuyển các mã ts/ cho TsNhap.xem({ xoa }).
// Gộp bản sao: bản sửa sau thắng, khoản đã xóa không sống lại, nguồn trùng tên và loại thì nhập làm một
function merge(m, d) {
  const n = { add: 0, up: 0, keep: 0, gone: 0, del: 0, bad: 0 }, same = new Map(), kin = s => s.kind + '/' + VN.strip(str(s.name).trim());
  const each = (k, f) => { for (const e of Array.isArray(d[k]) ? d[k] : []) { const ok = Array.isArray(e) && typeof e[0] === 'string' && e[0] && e[0].length <= 100 && e[1] && typeof e[1] === 'object', x = ok ? CLEAN[k](e[1]) : null; x ? f(e[0], x) : n.bad++; } };
  for (const e of Array.isArray(d.del) ? d.del : []) {
    const p = Array.isArray(e) && typeof e[0] === 'string' && /^(tx|rule|grp|gx|gnk|ts)\/(.+)$/.exec(e[0]), t = p && time(e[1]); if (!t) { n.bad++; continue; }
    const c = m[p[1]].get(p[2]); if (c && stamp(c) > t) continue;
    if (c) { m[p[1]].delete(p[2]); n.del++; }
    if (t > (m.del.get(e[0]) || 0)) m.del.set(e[0], t);
  }
  const take = k => (id, x) => {
    const c = m[k].get(id), t = m.del.get(k + '/' + id);
    if (!c && t !== undefined) { if (stamp(x) <= t) return n.gone++; m.del.delete(k + '/' + id); }
    if (c && stamp(c) >= stamp(x)) return n.keep++;
    m[k].set(id, x); c ? n.up++ : n.add++;
  };
  each('src', (id, x) => {
    const twin = m.src.has(id) ? null : [...m.src].find(([, s]) => kin(s) === kin(x)); if (!twin) return take('src')(id, x);
    same.set(id, twin[0]); n.keep++;
    const a = str(twin[1].alias).split(',').map(s => s.trim()).filter(Boolean), more = x.alias.split(',').map(s => s.trim()).filter(s => s && !a.some(b => VN.strip(b) === VN.strip(s)));
    const im = x.im && !twin[1].im, X = cardExtra(x), ex = Object.fromEntries(Object.entries(X).filter(([k]) => twin[1][k] === undefined));
    if (X.uu && !ex.uu) { const had = new Set(twin[1].uu.map(u => squash(str(u.ten)))), add = X.uu.filter(u => !had.has(squash(u.ten))); if (add.length) ex.uu = [...twin[1].uu, ...add].slice(0, 20); }
    if (X.sk && !ex.sk && Object.keys(X.sk).some(d => twin[1].sk[d] === undefined)) ex.sk = { ...X.sk, ...twin[1].sk };
    if (more.length || im || Object.keys(ex).length) m.src.set(twin[0], { ...twin[1], ...ex, alias: [...a, ...more].join(', '), ...(im ? { im: 1 } : {}), upd: gio() });
  });
  const to = i => same.get(i) || i, fix = x => ({ ...x, src: to(x.src), to: to(x.to), cand: [...new Set((Array.isArray(x.cand) ? x.cand : []).map(to))] });
  if (same.size) for (const [id, x] of [...m.tx]) if (same.has(x.src) || same.has(x.to)) m.tx.set(id, fix(x));
  each('tx', (id, x) => take('tx')(id, fix(x))); each('rule', take('rule')); each('grp', take('grp')); each('gx', take('gx')); each('gnk', take('gnk')); each('ts', take('ts'));
  n.to = to; return n;
}
$('rs').onclick = () => $('rsF').click();
$('rsF').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d = null; try { d = JSON.parse(await f.text()); } catch (e) { }
  if (!d || typeof d !== 'object' || !KEYS.some(k => k !== 'del' && Array.isArray(d[k]))) return toast('Tệp này không phải bản sao của sổ thu chi.');
  if (d.v != null && !(Number(d.v) <= BAN_SO)) return toast('Bản sao này từ phiên bản sổ mới hơn. Hãy tải lại trang để có bản mới rồi nạp lại, để không mất phần nào.'); // bản cũ nạp bản mới sẽ cắt mất trường lạ
  try {
    const blank = !all.length, bk0 = localStorage.getItem(PRE + 'bk'), lap0 = lapRead(); let n; const ch = commit(m => { n = merge(m, d); }), lot = pairAdd((Array.isArray(d.pair) ? d.pair : []).filter(okPair).map(e => [e[0], e[1], e[2], e[3].slice(0, 200), n.to(e[4])]));
    if (Array.isArray(d.lap)) lapWrite([...new Set([...lapRead(), ...d.lap.filter(x => typeof x === 'string').map(x => x.slice(0, 200))])]); // mã nguồn có thể khác máy, khi đó chỉ là nhắc lại
    if (blank && all.length) { try { localStorage.setItem(PRE + 'bk', Date.now()); } catch (e) { } draw(); } // sổ trống vừa nạp từ bản sao: bản sao đó đang đủ
    const say = [[n.add, 'thêm'], [n.up, 'cập nhật'], [n.del, 'xóa'], [n.keep, 'giữ bản đang có'], [n.gone, 'đã xóa trước đó nên không thêm lại'], [n.bad, 'bỏ qua vì hỏng']].filter(x => x[0]).map(([a, b]) => b + ' ' + a + ' mục').join(', ').replace(/đã xóa trước đó nên không thêm lại (\d+) mục/, 'không thêm lại $1 mục đã xóa').replace(/bỏ qua vì hỏng (\d+) mục/, 'bỏ qua $1 mục hỏng');
    toast((ch.length ? 'Đã nạp bản sao: ' : 'Không có gì mới để nạp: ') + (say || 'tệp trống') + '.', ch.length ? () => { try { revert(ch, true); pairDrop(lot); lapWrite(lap0); if (blank) { bk0 === null ? localStorage.removeItem(PRE + 'bk') : localStorage.setItem(PRE + 'bk', bk0); draw(); } } catch (e) { fail(e); } } : null);
  } catch (e) { fail(e); }
};

// ----- cho dong-bo.js (đồng bộ nhiều máy): gói dữ liệu như bản sao v6, hợp nhất không tạo bước hoàn tác -----
function goi() {
  const m = read(); if (m.lock) throw { code: 'hong' }; // sổ đang hỏng: không gửi bản thiếu lên mạng
  return { v: BAN_SO, ...dump(m), pair: pairRead(), lap: lapRead(), nhap: nhapRead() };
}
function nhan(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw { code: 'goi' };
  if (d.v != null && !(Number(d.v) <= BAN_SO)) throw { code: 'moi' };
  dbNhan++;
  try {
    let n; const blank = !all.length, ch = commit(m => { n = merge(m, d); });
    const lot = pairAdd((Array.isArray(d.pair) ? d.pair : []).filter(okPair).map(e => [e[0], e[1], e[2], e[3].slice(0, 200), n.to(e[4])]));
    const lap0 = lapRead(), lap = [...new Set([...lap0, ...(Array.isArray(d.lap) ? d.lap : []).filter(x => typeof x === 'string').map(x => x.slice(0, 200))])], dl = lap.length > lap0.length && lapWrite(lap);
    const nh0 = nhapRead(), nh = { ...nh0 }; let dn = false;
    if (d.nhap && typeof d.nhap === 'object' && !Array.isArray(d.nhap)) for (const [k, v] of Object.entries(d.nhap)) { const id = n.to(k), t = +v; if (k.length <= 100 && Number.isFinite(t) && t > 0 && t <= Date.now() + 864e5 && !(+nh[id] >= t)) { nh[id] = t; dn = true; } }
    if (dn) nhapWrite(nh);
    if (blank && all.length) try { localStorage.setItem(PRE + 'bk', Date.now()); } catch (e) { } // sổ trống vừa nhận từ mạng: không nhắc bản sao ngay
    const doi = !!(ch.length || lot.length || dl || dn); if (doi && !ch.length) draw();
    return { add: n.add, up: n.up, del: n.del, keep: n.keep, gone: n.gone, bad: n.bad, doi };
  } finally { dbNhan--; }
}
const dem = d => d ? (Array.isArray(d.tx) ? d.tx.length : 0) : read().tx.size;
function xoaMay() { // chỉ gọi khi người dùng chọn xóa sổ trên máy này lúc đăng xuất đồng bộ
  dbNhan++; try { for (const k of [...KEYS, 'pair', 'lap', 'nhap', 'bk']) localStorage.removeItem(PRE + k); } finally { dbNhan--; }
  refresh();
}
// ----- cho nhom.js (tab Nhóm) dùng chung lưu trữ và giao diện: mọi lần ghi vẫn đi qua commit() -----
window.SO = { KEYS, BAN_SO, read, commit, put, rm, uid, body, gBody, gxBody, tsBody, CLEAN, merge, unlink, back, toast, fail, why, hush, show, go, draw, openTx, money, realDate, opts, vnd, signed, E, ic, svg, catIc, catGrid, today, dayName, smooth,
  mem: () => mem, all: () => all, srcs: () => srcs, rules: () => rules, live, sn, view: () => view, goi, nhan, dem, xoaMay, give, dump };
// ----- khởi động -----
refresh(); go('home'); setTimeout(mauSync, 0);
const homeScr = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches, where = ok => $('where').textContent = `Bạn đang mở sổ ${homeScr ? 'từ biểu tượng ngoài Màn hình chính' : 'trong trình duyệt'}. ${ok ? 'Máy đã nhận giữ sổ này, không tự dọn.' : 'Máy có thể tự dọn sổ khi thiếu chỗ, nên bạn nhớ lưu bản sao.'}`;
where(false); navigator.storage && navigator.storage.persist && navigator.storage.persist().then(where).catch(() => { });
addEventListener('storage', e => { if (e.key === null || e.key.startsWith(PRE) && !e.key.startsWith(PRE + 'dongbo.')) refresh(); });
document.addEventListener('visibilitychange', () => document.hidden || refresh());
addEventListener('pageshow', e => e.persisted && refresh());
// Mở thẳng một màn hoặc một việc từ đường dẫn (widget, phím tắt, dấu trang). #vang do vang.js lo
const ROUTE = { '#tx': () => go('tx'), '#giaodich': () => go('tx'), '#cards': () => go('cards'), '#the': () => go('cards'), '#nhom': () => go('nhom'), '#settings': () => go('set'), '#caidat': () => go('set'), '#ghi': () => openG(), '#nhap': () => openI(''), '#quet': () => openQ(), '#baocao': () => openB() };
function route() { const f = ROUTE[location.hash]; if (!f) return; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } setTimeout(f, 0); }
addEventListener('hashchange', route); route();
}
