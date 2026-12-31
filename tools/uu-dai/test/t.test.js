'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const K = require('../kiem.js'), G = require('../ghep.js');
let ok = 0, bad = 0; const t = (n, c) => { if (c) ok++; else { bad++; console.log('LỖI: ' + n); } };
const T = '2026-12-31';
const good = () => ({ id: 'vpbank-stepup', bank: 'VPBank', the: 'VPBank StepUp Mastercard', find: ['StepUp'], nguon: 'https://www.vpbank.com.vn/a.pdf', kiem: '2026-12-30', chac: true,
  hieu_luc: { tu: '2026-01-01', den: '' }, chot: 21, han_sau: 15, phi_nam: 499000, ghi_chu: 'x',
  uu: [{ ten: 'Mua online', kieu: 'tien', pt: 6, cats: ['Online'], noi: '', tran: 300000, ky: 'sk', mcc: '5311, 5811-5814' },
    { ten: 'Ăn uống', kieu: 'diem', pt: 2, gia: 1, cats: ['Ăn uống'], ky: 'thang', nhom: 'A', trannhom: 500000 },
    { ten: 'Siêu thị', kieu: 'tien', pt: 3, cats: ['Siêu thị, đi chợ'], ky: 'sk', nhom: 'A', trannhom: 500000, tran: 200000 }] });
const has = (r, s) => r.errors.some(e => e.includes(s)), hasW = (r, s) => r.warns.some(e => e.includes(s));
const one = f => { const c = good(); f(c); return K.check([c], { today: T }); };
// tốt
let r = K.check([good()], { today: T }); t('thẻ tốt không lỗi: ' + r.errors, r.errors.length === 0); t('thẻ tốt không cảnh báo: ' + r.warns, r.warns.length === 0);
// hỏng
t('id sai', has(one(c => c.id = 'VPBank StepUp'), 'id sai'));
t('id trùng', has(K.check([good(), good()], { today: T }), 'trùng'));
t('thiếu bank', has(one(c => delete c.bank), 'thiếu bank'));
t('http không https', has(one(c => c.nguon = 'http://www.vpbank.com.vn/a'), 'https'));
t('domain lạ chỉ cảnh báo', (r = one(c => c.nguon = 'https://blog.example.com/x'), !r.errors.length && hasW(r, 'domain lạ')));
t('domain con ok', !one(c => c.nguon = 'https://hsbc.com.vn/x').warns.length);
t('kiem tương lai', has(one(c => c.kiem = '2027-02-01'), 'tương lai'));
t('kiem ngày sai', has(one(c => c.kiem = '2026-02-30'), 'kiem'));
t('chac thiếu', has(one(c => delete c.chac), 'chac'));
t('chac false cảnh báo', hasW(one(c => c.chac = false), 'chac:false'));
t('hiệu lực đã qua cảnh báo', hasW(one(c => c.hieu_luc.den = '2026-06-30'), 'đã qua'));
t('quá 20 ưu đãi', has(one(c => { while (c.uu.length < 21) c.uu.push({ ...c.uu[0], ten: 'x' + c.uu.length }); }), 'tối đa 20'));
t('kieu sai', has(one(c => c.uu[0].kieu = 'cash'), 'kieu'));
t('pt 0', has(one(c => c.uu[0].pt = 0), 'pt'));
t('pt 150', has(one(c => c.uu[0].pt = 150), 'pt'));
t('pt 25 cảnh báo', hasW(one(c => c.uu[0].pt = 25), '> 20%'));
t('diem thiếu gia', has(one(c => delete c.uu[1].gia), 'gia'));
t('danh mục lạ', has(one(c => c.uu[0].cats = ['Shopping']), 'danh mục lạ'));
t('tran lẻ', has(one(c => c.uu[0].tran = 1000.5), 'tran'));
t('tran âm', has(one(c => c.uu[0].tran = -1), 'tran'));
t('pt 5 không trần cảnh báo', hasW(one(c => delete c.uu[0].tran), 'không có trần'));
t('mcc sai', has(one(c => c.uu[0].mcc = '541, abc'), 'mcc'));
t('mcc khoảng ngược', has(one(c => c.uu[0].mcc = '5814-5811'), 'mcc'));
t('mcc khoảng trắng ok', !one(c => c.uu[0].mcc = '5411 5499;5811-5814').errors.length);
t('nhom trannhom lệch giữa các mục', has(one(c => delete c.uu[1].trannhom), 'trannhom khác nhau'));
t('nhom kiểu cũ: cùng tran làm trần chung ok', !one(c => { delete c.uu[1].trannhom; delete c.uu[2].trannhom; c.uu[1].tran = 200000; c.uu[2].tran = 200000; }).errors.length);
t('nhom kiểu cũ: tran khác nhau lỗi', has(one(c => { delete c.uu[1].trannhom; delete c.uu[2].trannhom; c.uu[1].tran = 100000; }), 'cùng tran'));
t('nhom hai trần', has(one(c => c.uu[2].trannhom = 1), 'trannhom khác nhau'));
t('ky sai', has(one(c => c.uu[0].ky = 'nam'), 'ky'));
t('het sai', has(one(c => c.uu[0].het = '31/12/2026'), 'het'));
t('het qua cảnh báo', hasW(one(c => c.uu[0].het = '2026-01-01'), 'hết hạn'));
t('chot 32', has(one(c => c.chot = 32), 'chot'));
t('phi lẻ', has(one(c => c.phi_nam = 1.5), 'phi_nam'));
t('uu rỗng', has(one(c => c.uu = []), 'uu'));
t('không phải mảng', K.check({}, { today: T }).errors.length === 1);
// ghep
const old = [{ the: 'VPBank StepUp Mastercard', find: [], nguon: 'https://www.vpbank.com.vn/o.pdf', kiem: '2026-12-20', chac: true, uu: [{ ten: 'Mua online', kieu: 'tien', pt: 8, cats: [], ky: 'sk', tran: 400000 }, { ten: 'Xăng', kieu: 'tien', pt: 1, cats: ['Đi lại'], ky: 'sk' }] },
  { the: 'MSB Online', find: [], nguon: 'https://www.msb.com.vn/o.pdf', kiem: '2026-12-20', chac: true, uu: [{ ten: 'Online', kieu: 'tien', pt: 10, cats: [], ky: 'sk', tran: 300000 }] }].map(c => ({ ...c, id: G.slug(c.the), bank: c.the.split(' ')[0] }));
const a = good(), b = { ...good(), id: 'acb-a', bank: 'ACB', the: 'ACB Visa A', kiem: '2026-12-29' }, a2 = { ...good(), kiem: '2026-12-31', ghi_chu: 'mới hơn' };
const m = G.merge([a, b, a2], old);
t('gộp trùng giữ kiem mới', m.list.find(c => c.id === 'vpbank-stepup').ghi_chu === 'mới hơn');
t('giữ thẻ cũ chưa kiểm lại', m.list.some(c => c.the === 'MSB Online') && m.warns.some(w => w.includes('chưa kiểm lại: MSB Online')));
t('sắp theo bank', m.list.map(c => c.bank).join() === 'ACB,MSB,VPBank');
t('PERKS_V là kiem mới nhất', m.ver === '2026-12-31');
t('thứ tự khoá', Object.keys(m.list[0])[0] === 'id' && Object.keys(m.list[0]).slice(-1)[0] === 'uu');
const d = G.diff(old, m.list).join('\n');
t('diff thẻ mới', d.includes('+ Thẻ mới: ACB Visa A'));
t('diff giảm %', d.includes('Mua online 8% → 6% (GIẢM)'));
t('diff giảm trần', d.includes('trần 400.000 → 300.000 (GIẢM)'));
t('diff bỏ ưu đãi', d.includes('− bỏ ưu đãi Xăng'));
t('diff thêm ưu đãi', d.includes('+ ưu đãi Ăn uống'));
// render đọc lại được như tệp thật, chạy được bằng readOld
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uu-')), f = path.join(dir, 'uu-dai.js');
fs.writeFileSync(f, G.render(m.list, m.ver)); const back = G.readOld(f);
t('render đọc lại', back.length === 3 && back[2].uu.length === 3);
t('render có PERKS_V', fs.readFileSync(f, 'utf8').includes("window.PERKS_V = '2026-12-31';"));
t('render mỗi thẻ 1 dòng', fs.readFileSync(f, 'utf8').split('\n').filter(l => l.startsWith('  {')).length === 3);
// CLI: tệp hỏng → thoát 1, không ghi; tệp tốt → ghi
const gdir = path.join(dir, 'g'); fs.mkdirSync(gdir);
fs.writeFileSync(path.join(gdir, 'nhom1.json'), JSON.stringify([a, b])); fs.writeFileSync(path.join(gdir, 'nhom2.json'), '{hỏng');
const ra = path.join(dir, 'ra.js'), run = files => { try { return { code: 0, out: execFileSync('node', [path.join(__dirname, '..', 'ghep.js'), '--cu', f, '--ra', ra, '--today', T, ...files], { encoding: 'utf8' }) }; } catch (e) { return { code: e.status, out: e.stdout }; } };
let x = run([path.join(gdir, 'nhom1.json'), path.join(gdir, 'nhom2.json')]);
t('CLI JSON hỏng thoát 1', x.code === 1 && !fs.existsSync(ra));
x = run([path.join(gdir, 'nhom1.json')]);
t('CLI tốt ghi tệp: ' + x.out, x.code === 0 && fs.existsSync(ra));
x = run([path.join(gdir, 'nhom1.json')]);
t('CLI chạy lại: không đổi', x.code === 0 && x.out.includes('không đổi'));
let k; try { k = execFileSync('node', [path.join(__dirname, '..', 'kiem.js'), path.join(gdir, 'nhom2.json')], { encoding: 'utf8' }); } catch (e) { k = e.status; }
t('kiem.js CLI JSON hỏng thoát 1', k === 1);
// bản đang chạy trong repo đọc được và qua kiem sau khi gán id/bank
const liveF = process.env.UU_DAI || [path.join(__dirname, '..', '..', '..', 'uu-dai.js'), '/home/claude/so-thu-chi/uu-dai.js'].find(p => fs.existsSync(p)), live = G.readOld(liveF), rl = K.check(live.map(c => ({ ...c, id: G.slug(c.the) })), { today: T });
t('uu-dai.js hiện tại qua kiem (lỗi: ' + rl.errors.join(' | ') + ')', live.length >= 15 && rl.errors.length === 0);
console.log(`t.test.js: ${ok} đạt, ${bad} lỗi`); if (rl.warns.length) console.log('Cảnh báo bản hiện tại:\n  ' + rl.warns.join('\n  '));
process.exit(bad ? 1 : 0);
