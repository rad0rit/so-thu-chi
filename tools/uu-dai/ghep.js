#!/usr/bin/env node
// Gộp các tệp nhóm (data/nhom*.json) thành uu-dai.js cho app.
// Dùng: node ghep.js [--cu đường/uu-dai.js] [--ra đường/uu-dai.js] [--today YYYY-MM-DD] [tệp.json ...]
// Mặc định: --cu ../../uu-dai.js (bản đang chạy), --ra ../../uu-dai.js, tệp = data/nhom*.json.
// Kiểm bằng kiem.js trước; có lỗi thì không ghi gì và thoát 1. In báo cáo khác biệt so với bản cũ.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { check, readFiles, defaultFiles } = require('./kiem.js');

const HEAD = ['// Mẫu ưu đãi thẻ tín dụng, đọc từ điều khoản công khai của ngân hàng (xem "nguon" và ngày "kiem"). Có thể đã thay đổi: luôn kiểm lại.',
  '// chac: false nghĩa là văn bản không cho biết còn hiệu lực hay không.'];
const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const slug = s => strip(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const squash = s => strip(s).replace(/[^a-z0-9]/g, '');
// Thứ tự khoá cố định cho tệp ra gọn và diff dễ đọc
const KEYS = ['id', 'bank', 'the', 'find', 'nguon', 'nguon_phu', 'kiem', 'chac', 'hieu_luc', 'chot', 'han_sau', 'phi_nam', 'ghi_chu', 'uu'];
const UKEYS = ['ten', 'kieu', 'pt', 'gia', 'cats', 'noi', 'tran', 'toi', 'min1', 'mcc', 'trumcc', 'nhom', 'trannhom', 'ky', 'het', 'ghi'];
const order = (o, keys) => { const r = {}; keys.forEach(k => { if (o[k] !== undefined) r[k] = o[k]; }); Object.keys(o).forEach(k => { if (!(k in r) && !k.startsWith('_')) r[k] = o[k]; }); return r; };
const tidy = c => order({ ...c, uu: (c.uu || []).map(u => order(u, UKEYS)) }, KEYS);

function readOld(file) {
  if (!file || !fs.existsSync(file)) return [];
  const box = { window: {} }; vm.runInNewContext(fs.readFileSync(file, 'utf8'), box);
  return (box.window.PERKS || []).map(c => ({ ...c, id: c.id || slug(c.the), bank: c.bank || String(c.the || '').split(/\s+/)[0] }));
}
// Thẻ cũ khớp thẻ mới: cùng id, hoặc cùng tên (bỏ dấu, bỏ khoảng trắng)
function sameCard(a, b) { return a.id === b.id || squash(a.the) === squash(b.the); }

function merge(groups, old, opt = {}) {
  const warns = [], byId = new Map();
  for (const c of groups) {
    const p = byId.get(c.id);
    if (!p) byId.set(c.id, c);
    else { warns.push(`trùng id ${c.id}: giữ bản kiem ${p.kiem >= c.kiem ? p.kiem : c.kiem}`); if (c.kiem > p.kiem) byId.set(c.id, c); }
  }
  const out = [...byId.values()];
  for (const o of old) if (!out.some(n => sameCard(n, o))) { out.push(o); warns.push(`chưa kiểm lại: ${o.the} (giữ bản kiem ${o.kiem})`); }
  out.sort((a, b) => a.bank.localeCompare(b.bank, 'vi') || a.the.localeCompare(b.the, 'vi'));
  const ver = out.reduce((m, c) => c.kiem > m ? c.kiem : m, '');
  return { list: out.map(tidy), ver, warns };
}

function diff(old, list) {
  const lines = [], fmt = n => (n || 0).toLocaleString('vi-VN');
  for (const n of list) {
    const o = old.find(x => sameCard(n, x));
    if (!o) { lines.push(`+ Thẻ mới: ${n.the} (${n.uu.length} ưu đãi)`); continue; }
    const key = u => squash(u.ten), om = new Map(o.uu.map(u => [key(u), u])), nm = new Map(n.uu.map(u => [key(u), u]));
    for (const [k, u] of nm) {
      const p = om.get(k);
      if (!p) { lines.push(`  ${n.the}: + ưu đãi ${u.ten} ${u.pt}%`); continue; }
      if (p.pt !== u.pt) lines.push(`  ${n.the}: ${u.ten} ${p.pt}% → ${u.pt}%${u.pt < p.pt ? ' (GIẢM)' : ''}`);
      if ((p.tran || 0) !== (u.tran || 0)) lines.push(`  ${n.the}: ${u.ten} trần ${fmt(p.tran)} → ${fmt(u.tran)}${(u.tran || 0) < (p.tran || 0) && u.tran ? ' (GIẢM)' : ''}`);
    }
    for (const [k, u] of om) if (!nm.has(k)) lines.push(`  ${n.the}: − bỏ ưu đãi ${u.ten}`);
  }
  for (const o of old) if (!list.some(n => sameCard(n, o))) lines.push(`− Bỏ thẻ: ${o.the}`);
  return lines;
}

function render(list, ver) {
  return [...HEAD, 'window.PERKS = [', ...list.map(c => '  ' + JSON.stringify(c) + ','), '];', `window.PERKS_V = '${ver}';`, ''].join('\n');
}

if (require.main === module) {
  const a = process.argv.slice(2), opt = { files: [] };
  for (let i = 0; i < a.length; i++) { if (a[i] === '--cu') opt.cu = a[++i]; else if (a[i] === '--ra') opt.ra = a[++i]; else if (a[i] === '--today') opt.today = a[++i]; else opt.files.push(a[i]); }
  const repo = path.resolve(__dirname, '..', '..'), cu = opt.cu || path.join(repo, 'uu-dai.js'), ra = opt.ra || path.join(repo, 'uu-dai.js');
  const files = opt.files.length ? opt.files : defaultFiles();
  if (!files.length) { console.error('Không có tệp nhóm nào'); process.exit(1); }
  const { all, errors: e0 } = readFiles(files), groups = all.map(c => ({ ...c })), { errors, warns } = check(groups, { today: opt.today });
  if (e0.length || errors.length) { [...e0, ...errors].forEach(e => console.log('LỖI: ' + e)); console.log('Có lỗi, không ghi uu-dai.js'); process.exit(1); }
  const old = readOld(cu), m = merge(groups, old), d = diff(old, m.list);
  [...warns, ...m.warns].forEach(w => console.log('Cảnh báo: ' + w));
  console.log(d.length ? 'Khác biệt so với bản cũ:\n' + d.join('\n') : 'Không có khác biệt về thẻ, % hay trần.');
  const text = render(m.list, m.ver), before = fs.existsSync(ra) ? fs.readFileSync(ra, 'utf8') : '';
  if (text === before) { console.log('uu-dai.js không đổi'); process.exit(0); }
  fs.writeFileSync(ra, text); console.log(`Đã ghi ${ra}: ${m.list.length} thẻ, PERKS_V = ${m.ver}`);
}
module.exports = { merge, diff, render, readOld, slug, squash, sameCard };
