#!/usr/bin/env node
// Kiểm danh mục ưu đãi thẻ theo SCHEMA.md. Dùng: node kiem.js [tệp.json ...]  (mặc định: data/nhom<số>.json cạnh tệp này)
// Lỗi: in ra và thoát mã 1. Cảnh báo: in ra, vẫn thoát 0. Có thể require('./kiem.js').check(list, { today }).
'use strict';
const fs = require('fs'), path = require('path');

const CATS = new Set(['Online', 'Ăn uống', 'Siêu thị, đi chợ', 'Đi lại', 'Du lịch', 'Giải trí', 'Điện tử, công nghệ', 'Quần áo, làm đẹp', 'Nhà cửa, hóa đơn', 'Sức khỏe', 'Gia đình, quà tặng', 'Học tập, công việc', 'Thú cưng', 'Kinh doanh', 'Phí, thuế, bảo hiểm', 'Mua sắm khác', 'Khác']);
// Domain chính thức (khớp chính nó hoặc tên miền con). Gặp ngân hàng mới: thêm vào đây sau khi chắc là trang của ngân hàng.
const DOMAINS = ['vib.com.vn', 'techcombank.com', 'techcombank.com.vn', 'vpbank.com.vn', 'tpb.vn', 'tpbank.com.vn', 'mbbank.com.vn', 'acb.com.vn', 'hsbc.com.vn', 'homecredit.vn',
  'uob.com.vn', 'shinhan.com.vn', 'sc.com', 'vietcombank.com.vn', 'bidv.com.vn', 'vietinbank.vn', 'agribank.com.vn', 'sacombank.com.vn', 'msb.com.vn', 'ocb.com.vn',
  'hdbank.com.vn', 'seabank.com.vn', 'shb.com.vn', 'eximbank.com.vn', 'namabank.com.vn', 'lpbank.com.vn', 'cake.vn', 'timo.vn', 'kienlongbank.com', 'vietabank.com.vn',
  'baovietbank.vn', 'pvcombank.com.vn', 'abbank.vn', 'bacabank.com.vn', 'vietbank.com.vn', 'saigonbank.com.vn', 'ncb-bank.vn', 'gpbank.com.vn', 'pgbank.com.vn',
  'wooribank.com.vn', 'publicbank.com.vn', 'citibank.com.vn', 'standardchartered.com.vn', 'hongleongbank.com.vn', 'indovinabank.com.vn', 'vrbank.com.vn',
  'cimbbank.com.vn', 'cimb.com.vn', 'bvbank.net.vn', 'mbv.com.vn', 'vikki.vn', 'tnex.com.vn', 'liobank.vn', 'ubank.vn', 'kbank.com.vn'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const okDay = s => DAY.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const isInt0 = v => Number.isInteger(v) && v >= 0;
// "5411, 5499 5811-5814": mỗi phần 4 chữ số, khoảng a-b với a ≤ b
function okMcc(s) {
  if (typeof s !== 'string') return false;
  const parts = s.split(/[,;\s]+/).filter(Boolean); if (!parts.length) return false;
  return parts.every(p => { const m = /^(\d{4})(?:-(\d{4}))?$/.exec(p); return m && (!m[2] || +m[1] <= +m[2]); });
}
function host(u) { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname.toLowerCase() : null; } catch (e) { return null; } }
const official = h => DOMAINS.some(d => h === d || h.endsWith('.' + d));

function check(list, opt = {}) {
  const today = opt.today || new Date().toISOString().slice(0, 10), errors = [], warns = [], ids = new Map();
  if (!Array.isArray(list)) return { errors: ['Tệp phải là một mảng thẻ'], warns };
  list.forEach((c, i) => {
    const at = `#${i} ${c && c.id || c && c.the || ''}`.trim(), E = m => errors.push(`${at}: ${m}`), W = m => warns.push(`${at}: ${m}`);
    if (!c || typeof c !== 'object') return E('không phải đối tượng');
    if (typeof c.id !== 'string' || !ID.test(c.id)) E('id sai dạng (chữ thường, không dấu, gạch nối)');
    else if (ids.has(c.id)) E(`id trùng với ${ids.get(c.id)}`); else ids.set(c.id, at);
    for (const k of ['bank', 'the']) if (typeof c[k] !== 'string' || !c[k].trim()) E(`thiếu ${k}`);
    if (c.find !== undefined && !(Array.isArray(c.find) && c.find.every(s => typeof s === 'string' && s.trim()))) E('find phải là mảng chuỗi');
    const h = host(c.nguon);
    if (!h) E('nguon phải là link https'); else if (!official(h)) W(`domain lạ ${h}: kiểm là trang chính thức rồi thêm vào DOMAINS`);
    if (c.nguon_phu !== undefined) { if (!Array.isArray(c.nguon_phu)) E('nguon_phu phải là mảng'); else c.nguon_phu.forEach(u => { const hp = host(u); if (!hp) E(`nguon_phu không phải https: ${u}`); else if (!official(hp)) W(`nguon_phu domain lạ ${hp}`); }); }
    if (!okDay(c.kiem)) E('kiem phải là ngày YYYY-MM-DD'); else if (c.kiem > today) E(`kiem ${c.kiem} ở tương lai`);
    if (typeof c.chac !== 'boolean') E('chac phải là true/false'); else if (!c.chac) W('khả nghi: chac:false (không rõ còn hiệu lực)');
    if (c.hieu_luc !== undefined) {
      const hl = c.hieu_luc;
      if (!hl || typeof hl !== 'object') E('hieu_luc phải là { tu, den }');
      else for (const k of ['tu', 'den']) if (hl[k] !== undefined && hl[k] !== '' && !okDay(hl[k])) E(`hieu_luc.${k} sai ngày`);
      if (hl && okDay(hl.den) && hl.den < today) W(`khả nghi: hieu_luc.den ${hl.den} đã qua`);
      if (hl && okDay(hl.tu) && okDay(hl.den) && hl.tu > hl.den) E('hieu_luc.tu sau hieu_luc.den');
    }
    // goi: gói hội viên đổi % và trần chung của các ưu đãi cùng nhom; chon: khách chỉ đăng ký vài danh mục trong nhom
    if (c.goi !== undefined) {
      const g = c.goi, nh = Array.isArray(c.uu) ? c.uu.filter(u => u && u.nhom === (g && g.nhom)) : [];
      if (!g || typeof g.nhom !== 'string' || !nh.length) E('goi.nhom phải là tên nhom có trong uu');
      else if (!Array.isArray(g.ds) || !g.ds.length || !g.ds.every(x => x && /^[a-z0-9-]{1,20}$/.test(x.id) && typeof x.ten === 'string' && x.ten && x.pt > 0 && x.pt <= 100 && Number.isSafeInteger(x.tran) && x.tran >= 0)) E('goi.ds phải là [{ id, ten, pt, tran }]');
      else if (new Set(g.ds.map(x => x.id)).size !== g.ds.length) E('goi.ds trùng id');
      else if (g.macdinh !== undefined && !g.ds.some(x => x.id === g.macdinh)) E('goi.macdinh không có trong goi.ds');
    }
    if (c.chon !== undefined) {
      const k = c.chon, nh = Array.isArray(c.uu) ? c.uu.filter(u => u && u.nhom === (k && k.nhom) && !((k && k.tru) || []).includes(u.ten)) : [];
      if (!k || !nh.length) E('chon.nhom phải có ưu đãi để chọn');
      else if (!(Number.isInteger(k.so) && k.so >= 1 && k.so <= nh.length)) E('chon.so phải từ 1 tới số ưu đãi chọn được');
      else if (k.tru !== undefined && !(Array.isArray(k.tru) && k.tru.every(t => c.uu.some(u => u.ten === t)))) E('chon.tru phải là tên ưu đãi có trong uu');
    }
    if (c.chot !== undefined && !(Number.isInteger(c.chot) && c.chot >= 1 && c.chot <= 31)) E('chot phải là ngày 1-31');
    if (c.han_sau !== undefined && !(Number.isInteger(c.han_sau) && c.han_sau >= 1 && c.han_sau <= 60)) E('han_sau phải là 1-60 ngày');
    if (c.phi_nam !== undefined && !isInt0(c.phi_nam)) E('phi_nam phải là số nguyên đồng ≥ 0');
    if (c.ghi_chu !== undefined && typeof c.ghi_chu !== 'string') E('ghi_chu phải là chuỗi');
    if (!Array.isArray(c.uu) || !c.uu.length) return E('uu phải là mảng có ít nhất 1 ưu đãi');
    if (c.uu.length > 20) E(`uu có ${c.uu.length} ưu đãi, tối đa 20`);
    const nhom = new Map();
    c.uu.forEach((u, j) => {
      const ue = m => E(`uu[${j}] ${u && u.ten || ''}: ${m}`), uw = m => W(`uu[${j}] ${u && u.ten || ''}: ${m}`);
      if (!u || typeof u !== 'object') return ue('không phải đối tượng');
      if (typeof u.ten !== 'string' || !u.ten.trim()) ue('thiếu ten');
      if (u.kieu !== 'tien' && u.kieu !== 'diem') ue('kieu phải là "tien" hoặc "diem"');
      if (!(typeof u.pt === 'number' && u.pt > 0 && u.pt <= 100)) ue('pt phải trong (0, 100]'); else if (u.pt > 20) uw(`khả nghi: pt ${u.pt}% > 20%`);
      if (u.kieu === 'diem' && !(typeof u.gia === 'number' && u.gia > 0)) ue('kieu "diem" cần gia > 0 (1 điểm = bao nhiêu đồng)');
      if (u.gia !== undefined && u.kieu === 'tien' && u.gia) uw('gia chỉ dùng cho kieu "diem"');
      if (!Array.isArray(u.cats)) ue('cats phải là mảng'); else u.cats.forEach(k => { if (!CATS.has(k)) ue(`danh mục lạ "${k}"`); });
      if (u.noi !== undefined && typeof u.noi !== 'string') ue('noi phải là chuỗi');
      for (const k of ['tran', 'toi', 'min1', 'trannhom']) if (u[k] !== undefined && !isInt0(u[k])) ue(`${k} phải là số nguyên ≥ 0`);
      if ((u.tran || 0) === 0 && typeof u.pt === 'number' && u.pt >= 5 && !u.nhom) uw(`khả nghi: hoàn ${u.pt}% mà không có trần`);
      for (const k of ['mcc', 'trumcc']) if (u[k] !== undefined && u[k] !== '' && !okMcc(u[k])) ue(`${k} sai dạng, ví dụ "5411, 5811-5814"`);
      // nhom: chung một trần. Hai cách ghi như app hiểu (the.js): trannhom > 0 (trần chung, tran là trần riêng từng mục),
      // hoặc không có trannhom thì tran của mọi mục trong nhóm là trần chung, phải bằng nhau và > 0
      if (u.nhom !== undefined && u.nhom !== '') { const g = nhom.get(u.nhom) || []; g.push([j, u]); nhom.set(u.nhom, g); }
      if (u.ky !== 'sk' && u.ky !== 'thang') ue('ky phải là "sk" hoặc "thang"');
      if (u.het !== undefined && u.het !== '') { if (!okDay(u.het)) ue('het sai ngày'); else if (u.het < today) uw(`khả nghi: ưu đãi hết hạn ${u.het}`); }
      if (u.ghi !== undefined && typeof u.ghi !== 'string') ue('ghi phải là chuỗi');
    });
    for (const [n, g] of nhom) {
      const tn = new Set(g.map(([, u]) => u.trannhom || 0));
      if (tn.size > 1) { E(`nhom "${n}": các mục ghi trannhom khác nhau`); continue; }
      if ([...tn][0] > 0) continue;
      const tr = new Set(g.map(([, u]) => u.tran || 0));
      if (tr.size > 1 || [...tr][0] === 0) E(`nhom "${n}": không có trannhom thì mọi mục phải cùng tran > 0 (trần chung), hoặc ghi trannhom`);
    }
  });
  return { errors, warns };
}

function readFiles(files) {
  const all = [], errors = [];
  for (const f of files) {
    let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { errors.push(`${path.basename(f)}: JSON hỏng (${e.message})`); continue; }
    if (!Array.isArray(d)) { errors.push(`${path.basename(f)}: phải là mảng`); continue; }
    d.forEach(c => all.push(Object.assign(Object.create({ _file: path.basename(f) }), c)));
  }
  return { all, errors };
}
function defaultFiles() {
  const dir = path.join(__dirname, 'data');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^nhom\d+\.json$/.test(f)).sort().map(f => path.join(dir, f)) : [];
}

if (require.main === module) {
  const files = process.argv.slice(2).length ? process.argv.slice(2) : defaultFiles();
  if (!files.length) { console.error('Không có tệp nào để kiểm'); process.exit(1); }
  const { all, errors: e0 } = readFiles(files), { errors, warns } = check(all.map(c => ({ ...c })));
  warns.forEach(w => console.log('Cảnh báo: ' + w));
  [...e0, ...errors].forEach(e => console.log('LỖI: ' + e));
  console.log(`${files.length} tệp, ${all.length} thẻ, ${e0.length + errors.length} lỗi, ${warns.length} cảnh báo`);
  process.exit(e0.length + errors.length ? 1 : 0);
}
module.exports = { check, readFiles, defaultFiles, okMcc, official, CATS, DOMAINS };
