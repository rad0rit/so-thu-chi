// Đọc chữ trong ảnh, chạy ngay trên máy (tesseract.js, gói tiếng Việt). Ảnh không gửi đi đâu.
// OCR.text(ảnh, { mode, signal, onProgress }) -> chữ
// OCR.lines(ảnh, ...) -> [{ text, y, h, cells: [{ t, x, x2, y, h, conf }] }]  (toạ độ theo điểm ảnh gốc, cho bảng sao kê)
// OCR.table(ảnh, ...) -> { lines, W, H, eng, cells, days }: như lines, thêm cột tiền và dòng ngày đã cắt ô, đếm, đọc lại bằng bộ chữ số
// OCR.strip(canvas, ...) -> [chuỗi từng dòng], chỉ đọc số
// ảnh: File | Blob | URL | canvas. zoom: phóng thêm, để đọc lần hai ở cỡ khác. Lỗi: { code: 'net' | 'image' | 'timeout' | 'abort' }
(function (root) {
  const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js', STALL = 60;
  const PART = 2000, LAP = 160; // ảnh dài: cắt thành đoạn cao 2000 điểm, chồng mép 160
  let eng = null, job = null, tail = Promise.resolve();
  const err = (code, e) => Object.assign(new Error(code), { code, cause: e });

  // Hai worker riêng: 'vie' đọc tên, 'eng' đọc số. Tách riêng để gói eng hỏng không kéo theo vie, và khỏi nạp lại gói chữ ở mỗi ảnh.
  let dig = null, digBad = 0, idle = 0;
  const kill = p => p && p.then(w => w.terminate && w.terminate()).catch(() => { });
  function drop() { const o = eng, d = dig; eng = dig = null; kill(o); kill(d); }
  async function make(lang) {
    if (!root.Tesseract) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = LIB; e.onload = ok; e.onerror = () => { e.remove(); no(err('net')); }; document.head.append(e); });
    // Bản 6.0.1: tải gói chữ hỏng thì createWorker treo mãi, không báo lỗi; chỉ errorHandler biết
    return new Promise((ok, no) => root.Tesseract.createWorker(lang, 1, { logger: m => job && job.log(m, lang), errorHandler: e => no(err('net', e)) }).then(ok, no));
  }
  const engine = () => eng = eng || make('vie').catch(e => { eng = null; throw e && e.code ? e : err('net', e); });
  // Bộ chữ số: tải hỏng hoặc quá chậm thì trả null, nơi gọi lùi về 'vie'; một phút sau mới thử lại
  async function digits() {
    if (!dig) { if (Date.now() - digBad < 60000) return null; dig = make('eng'); dig.catch(() => { }); }
    const mine = dig; let t, seen = job && job.beat; const slow = new Promise((_, no) => { t = setInterval(() => { if (job && job.beat !== seen) seen = job.beat; else no(err('net')); }, 20000); });
    try { return await Promise.race([mine, slow]); } catch (e) { if (dig === mine) { dig = null; digBad = Date.now(); kill(mine); } return null; } finally { clearInterval(t); }
  }

  // ---------- chuẩn bị ảnh ----------
  async function open(src) {
    if (src && src.getContext) return { im: src, W: src.width, H: src.height, close() { } };
    const url = typeof src === 'string' ? src : URL.createObjectURL(src), im = new Image();
    const close = () => { im.removeAttribute('src'); if (url !== src) URL.revokeObjectURL(url); };
    try { im.src = url; await im.decode(); } catch (e) { close(); throw err('image', e); }
    if (!im.naturalWidth) { close(); throw err('image'); }
    return { im, W: im.naturalWidth, H: im.naturalHeight, close };
  }
  // Tỉ lệ phóng và các đoạn cần đọc. Ảnh thường: cạnh dài tối đa 2200. Ảnh chụp màn hình dài: chỉ tính theo bề ngang.
  function plan(W, H, zoom) {
    zoom = zoom || 1;
    if (H <= W * 2.4) { const k = Math.min(2200 / Math.max(W, H), Math.max(1, 1400 / W)) * zoom; return { k, parts: [{ y: 0, h: H, from: 0, to: H }] }; }
    const k = (W < 1000 ? Math.min(2, 1300 / W) : Math.min(1, 1242 / W)) * zoom, P = PART / k, L = LAP / k, parts = [];
    for (let y = 0; ; y += P - L) { const last = y + P >= H; parts.push({ y, h: Math.min(P, H - y), from: y ? y + L / 2 : 0, to: last ? H : y + P - L / 2 }); if (last) break; }
    return { k, parts };
  }
  // Nền tối: đảo màu. Phải là nền tối thật, không phải hóa đơn sáng đặt trên bàn tối.
  function isDark(g) {
    const n = new Uint32Array(256); let sum = 0;
    for (let i = 0; i < g.length; i++) { n[g[i] | 0]++; sum += g[i]; }
    let mid = 0, c = 0; while ((c += n[mid]) < g.length / 2) mid++;
    let flat = 0; for (let v = Math.max(0, mid - 14); v <= Math.min(255, mid + 14); v++) flat += n[v];
    return sum / g.length < 90 && mid < 70 || mid < 120 && flat > g.length * .55;
  }
  // Chuyển xám, đảo nền tối, san đều bóng đổ để chữ rõ hơn
  function prep(im, W, part, k) {
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(part.h * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); if (!x) throw err('image');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, part.y, W, part.h, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), p = d.data, g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = .299 * p[i * 4] + .587 * p[i * 4 + 1] + .114 * p[i * 4 + 2];
    if (isDark(g)) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
    const B = 40, bw = Math.ceil(w / B), bh = Math.ceil(h / B), b = new Float32Array(bw * bh), n = new Float32Array(bw * bh);
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const j = (y / B | 0) * bw + (q / B | 0); b[j] += g[y * w + q]; n[j]++; }
    for (let j = 0; j < b.length; j++) b[j] /= n[j];
    for (let y = 0; y < h; y++) { const fy = Math.max(0, Math.min(bh - 1, y / B - .5)), y0 = fy | 0, y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0;
      for (let q = 0; q < w; q++) { const fx = Math.max(0, Math.min(bw - 1, q / B - .5)), x0 = fx | 0, x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0;
        const bg = (b[y0 * bw + x0] * (1 - tx) + b[y0 * bw + x1] * tx) * (1 - ty) + (b[y1 * bw + x0] * (1 - tx) + b[y1 * bw + x1] * tx) * ty;
        const i = (y * w + q) * 4; p[i] = p[i + 1] = p[i + 2] = g[y * w + q] / Math.max(bg, 1) * 225; p[i + 3] = 255; } }
    x.putImageData(d, 0, 0); return c;
  }

  // ---------- chạy ----------
  async function run(src, o, fn) {
    const sig = o.signal; if (sig && sig.aborted) throw err('abort');
    let stop, quiet = 0, last = -1, top = 0; clearTimeout(idle);
    const stopped = new Promise((_, no) => stop = no); stopped.catch(() => { });
    const wait = p => { p.catch(() => { }); return Promise.race([p, stopped]); }, say = (p, t) => { top = Math.max(top, Math.min(1, p)); try { o.onProgress && o.onProgress(top, t); } catch (e) { } };
    const onAbort = () => stop(err('abort')); sig && sig.addEventListener('abort', onAbort);
    // Đếm theo nhịp thay vì theo giờ, để lúc máy ngủ không bị tính là treo
    const tick = setInterval(() => { quiet += 5; if (quiet >= STALL) stop(err('timeout')); }, 5000);
    const J = job = { beat: 0, base: .1, span: .9, log(m, lang) { if (m.progress !== last) { last = m.progress; quiet = 0; J.beat++; }
      m.status === 'recognizing text' ? say(J.base + J.span * m.progress, 'Đang đọc chữ trong ảnh') : lang === 'vie' && say(.1 * (m.progress || 0), 'Đang tải bộ đọc chữ, chỉ lần đầu mới lâu'); } };
    let pic = null;
    try {
      say(0, 'Đang mở ảnh'); pic = await wait(open(src));
      const w = await wait(engine());
      const read = async (w, c, psm, wl, blocks) => { await wait(w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: wl || '' })); quiet = 0; const { data } = await wait(w.recognize(c, {}, { text: true, blocks: !!blocks })); quiet = 0; return data; };
      return await fn({ pic, w, o, wait, say, job: J, read, calm: () => { quiet = 0; } });
    } catch (e) { const c = e && e.code; if (c === 'abort' || c === 'timeout') drop(); throw ['abort', 'timeout', 'net', 'image'].includes(c) ? e : err('image', e); }
    finally { clearInterval(tick); sig && sig.removeEventListener('abort', onAbort); pic && pic.close(); job = null; idle = setTimeout(() => { const d = dig; dig = null; kill(d); }, 60000); }
  }
  const flat = data => (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(g => g.lines || []));
  // Đọc cả trang. geo: trả các dòng kèm toạ độ theo điểm ảnh gốc
  async function page(x, geo) {
    const { pic, o } = x, { k, parts } = plan(pic.W, pic.H, o.zoom), out = [], n = parts.length, span = x.job.span;
    for (let i = 0; i < n; i++) {
      const a = parts[i], c = prep(pic.im, pic.W, a, k); x.job.base = .1 + span * i / n; x.job.span = span / n;
      const data = await x.read(x.w, c, o.mode || '6', '', geo || n > 1); c.width = c.height = 0;
      if (!geo && n === 1) return data.text || '';
      for (const l of flat(data)) {
        const y = a.y + l.bbox.y0 / k, h = (l.bbox.y1 - l.bbox.y0) / k, m = y + h / 2;
        if (m < a.from || m >= a.to) continue; // phần chồng mép: mỗi dòng chỉ lấy từ một đoạn
        out.push({ text: l.text.trim(), y, h, cells: (l.words || []).map(q => ({ t: q.text, x: q.bbox.x0 / k, x2: q.bbox.x1 / k, y: a.y + q.bbox.y0 / k, h: (q.bbox.y1 - q.bbox.y0) / k, conf: q.confidence })) });
      }
    }
    return geo ? out : out.map(l => l.text).join('\n');
  }

  // ---------- cột tiền và dòng ngày: cắt ô bằng điểm ảnh, không dựa vào chữ đọc được ----------
  const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  // Sửa chữ trong cụm toàn số: gói 'vie' hay đọc 6 thành ó, é
  // Vạch ngăn dính trước số ("l-12,000đ", "|345,000đ"): chỉ bỏ khi chắc không phải số 1, tức sau vạch là dấu hoặc đã đủ 3 chữ số
  const unbar = t => t.replace(/^[l|I!¦¡]+(?=(?:[+\-−–—~]\d{1,3}|\d{3})(?:[.,]\d{3})+(?!\d{2}))/, '');
  const fixNum = t => fix6(unbar(t)), fix6 = t => /^[\s+\-−–—~(]*[\dóéòôÓÉoOQ][\dóéòôÓÉoOQ.,:\/\-]*\)?(?:\s?(?:đ|₫|vnđ|vnd))?[.,]?$/i.test(t) && (t.match(/\d/g) || []).length >= 2 ? t.replace(/[óéòôÓÉ]/g, '6').replace(/[oOQ]/g, '0') : t;
  // Một dải dọc của ảnh: độ xám (đã đảo nếu nền tối) và điểm xanh lá
  function band(pic, x0, x1) {
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(pic.W, Math.ceil(x1)); const w = x1 - x0, h = pic.H, g = new Uint8Array(w * h), green = new Uint8Array(w * h), c = document.createElement('canvas'), S = Math.min(h, 2000); c.width = w; c.height = S;
    const q = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < h; y += S) { const n = Math.min(S, h - y); q.fillStyle = '#fff'; q.fillRect(0, 0, w, S); q.drawImage(pic.im, x0, y, w, n, 0, 0, w, n); const p = q.getImageData(0, 0, w, n).data;
      for (let i = 0, o = y * w; i < w * n; i++, o++) { const R = p[i * 4], G = p[i * 4 + 1], B = p[i * 4 + 2]; g[o] = .299 * R + .587 * G + .114 * B; green[o] = G > R + 50 && G > B + 50 ? 1 : 0; } }
    c.width = c.height = 0;
    const med = () => { const n = new Uint32Array(256); for (const v of g) n[v]++; let m = 0, s = 0; while ((s += n[m]) < g.length / 2) m++; return m; };
    let bg = med(); const dark = bg < 110; if (dark) { for (let i = 0; i < g.length; i++) g[i] = 255 - g[i]; bg = 255 - bg; }
    const T = Math.min(150, bg - 70), ink = (x, y) => x >= x0 && x < x1 && y >= 0 && y < h && g[y * w + x - x0] < T;
    return { x0, x1, h, bg, dark, ink, green: (x, y) => green[y * w + x - x0] === 1, row: (a, b, y) => { for (let x = Math.max(a, x0); x < Math.min(b, x1); x++) if (g[y * w + x - x0] < T) return true; return false; }, col: (x, a, b) => { for (let y = Math.max(0, a); y < Math.min(b, h); y++) if (ink(x, y)) return true; return false; } };
  }
  const runs = (n, f, gap, min, from) => { const o = []; let s = -1, last = -1; for (let i = from || 0; i < n; i++) if (f(i)) { if (s < 0) s = i; else if (i - last > gap) { if (last + 1 - s >= min) o.push([s, last + 1]); s = i; } last = i; } if (s >= 0 && last + 1 - s >= min) o.push([s, last + 1]); return o; };
  function pieces(B, x0, x1, y0, y1) { // số mảnh mực rời nhau
    const w = x1 - x0, h = y1 - y0, seen = new Uint8Array(w * h); let n = 0;
    for (let i = 0; i < w * h; i++) { if (seen[i] || !B.ink(x0 + i % w, y0 + (i / w | 0))) continue; n++; const st = [i]; seen[i] = 1;
      while (st.length) { const j = st.pop(), x = j % w, y = j / w | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx, v = y + dy, k = v * w + u; if (u >= 0 && v >= 0 && u < w && v < h && !seen[k] && B.ink(x0 + u, y0 + v)) { seen[k] = 1; st.push(k); } } } }
    return n;
  }
  function left(B, x2, a, b) { let s = x2, gap = 0; for (let x = x2; x >= B.x0; x--) { if (B.col(x, a, b)) { s = x; gap = 0; } else if (++gap > (b - a) * .75) break; } return s; }
  // Bỏ chữ đ / VND ở cuối ô, xem màu chữ
  function trim(B, cells, h) {
    const tailOf = t => /vn[dđ]\W*$/i.test(t) ? 3 : /[đ₫d]\W*$/i.test(t) ? 1 : 0, say = {}; for (const c of cells) if (/\d/.test(c.page)) { const t = tailOf(c.page); say[t] = (say[t] || 0) + 1; }
    const usual = +(Object.entries(say).sort((a, b) => b[1] - a[1])[0] || [0])[0];
    for (const c of cells) { // bỏ chữ đ / VND ở cuối
      const z = c.b - c.a, cs = runs(c.x2 + 1, x => B.col(x, c.a, c.b), 1, 1, c.x), t = /\d/.test(c.page) ? tailOf(c.page) || usual : usual; c.end = c.x2 + 1; if (cs.length > 2) { let cutAt = -1, g = .2 * h; for (let i = cs.length - 1; i > 0 && cs[i][0] > c.x2 - h * (t === 3 ? 3.6 : 1.3); i--) { const q = cs[i][0] - cs[i - 1][1]; if (q >= g) { g = q + .01; cutAt = i; } } if (cutAt < 0 && t === 1 && cs[cs.length - 1][1] - cs[cs.length - 1][0] > z * .3) cutAt = cs.length - 1; if (cutAt > 0) c.end = cs[cutAt - 1][1]; }
      let n = 0, gr = 0; for (let y = c.a; y < c.b; y++) for (let x = c.x; x < c.end; x++) if (B.ink(x, y)) { n++; if (B.green(x, y)) gr++; } c.green = gr > n * .3;
    }
  }
  // Vạch ngăn đứng trước số: mảnh mực đầu tiên hẹp, đặc, cao gần bằng chữ, cách số một quãng rõ, và có mặt ở đa số các ô tại cùng chỗ
  function barOf(B, s, x2, a, b) {
    const cs = runs(Math.min(x2 + 1, s + (b - a) * 2), x => B.col(x, a, b), 1, 1, s), z = b - a; if (cs.length < 2) return 0; const [p, q] = cs[0]; if (q - p > z * .22 || cs[1][0] - q < z * .16) return 0;
    let n = 0; for (let y = a; y < b; y++) for (let x = p; x < q; x++) n += B.ink(x, y); return n >= (q - p) * z * .72 ? cs[1][0] : 0;
  }
  // Cột tiền canh trái: các số chung mép trái, mép phải so le. Tìm mép bằng điểm ảnh vì chữ đọc được hay dính vạch, biểu tượng đứng trước.
  function findLeft(pic, ws) {
    const k = pic.W / 1170, W0 = ws.filter(w => /[\dóéoOBS]{1,3}[.,][\dóéoOB]{3}/.test(w.t) && (w.t.match(/\d/g) || []).length >= 3 && (w.t.match(/[^\d\W_đdvnlIóéoOBS]/giu) || []).length < 2 && w.h < 135 * k); if (W0.length < 2) return null;
    const h = mid(W0.map(w => w.h)), B = band(pic, Math.min(...W0.map(w => w.x)) - 3 * h, Math.max(...W0.map(w => w.x2)) + 4 * h);
    const edge = (x, a, b) => { while (x < B.x1 && !B.col(x, a, b)) x++; const s = left(B, x, a, b); return { s, bar: barOf(B, s, B.x1, a, b) }; };
    const C = W0.map(w => { let a = Math.round(w.y), b = Math.round(w.y + w.h); const m = Math.round((w.x + w.x2) / 2); return { w, ...edge(m, a, b) }; }), nb = C.filter(c => c.bar).length, bars = nb >= 2 && nb >= C.length * .6; C.forEach(c => c.x = bars && c.bar || c.s);
    let L = 0, n = 0; for (const c of C) { const q = C.filter(d => Math.abs(d.x - c.x) <= h * .3); if (q.length > n) { n = q.length; L = mid(q.map(d => d.x)); } }
    const right = Math.max(...W0.map(w => W0.filter(v => Math.abs(v.x2 - w.x2) <= 14 * k).length)); if (n < 2 || n <= right) return null;
    const top = Math.min(pic.H, pic.W * 2.3) * .06, cells = [], x9 = L + Math.round(h * 2.5);
    for (const [a, b] of runs(pic.H, y => B.row(L - Math.round(h * .3), x9, y), Math.floor(h * .15), 5)) {
      const z = b - a, low = z >= .25 * h && z <= .7 * h && b >= pic.H - 4; if (!(z > .7 * h && z < 1.45 * h || low) || (a + b) / 2 < top) continue;
      const e = edge(L + Math.round(h * .5), a, b), x = bars && e.bar || e.s; if (Math.abs(x - L) > h * .4) continue;
      let x2 = x, gap = 0; for (let q = x; q < B.x1; q++) { if (B.col(q, a, b)) { x2 = q; gap = 0; } else if (++gap > z * .75) break; } if (x2 - x < h * 1.5) continue;
      const near = ws.filter(w => w.y + w.h / 2 > a - 3 && w.y + w.h / 2 < b + 3 && (w.x + w.x2) / 2 > x - 2 && w.x < x2).sort((p, q) => p.x - q.x), t = near.map(w => fixNum(w.t)).join(' '), cash = /[\dóéoOBS][.,][\dóéoOB]{3}/.test(t);
      if (/\d\s?[\/:]\s?\d|%/.test(t) || !cash && near.some(w => w.conf >= 50 && (/\p{L}{2}/u.test(w.t) || /^[\p{L}\d]{4,}$/u.test(w.t)))) continue; // tên, ngày, giờ, mã ở cùng mép trái
      cells.push({ a, b, x, x2, page: t, edge: b >= pic.H - 4 ? 'duoi' : '' });
    }
    if (cells.length < 2 || cells.length < n * .7) return null; trim(B, cells, h); return { cells, h, dark: B.dark, bg: B.bg, left: true };
  }
  function findMoney(pic, ws) { const L = findLeft(pic, ws); return L || findRight(pic, ws); }
  function findRight(pic, ws) {
    const k = pic.W / 1170, M0 = ws.filter(w => /\d[.,]\d{3}/.test(fixNum(w.t)) && w.h < 90 * k * 1.5); if (M0.length < 2) return null;
    const xs = M0.map(w => w.x2); let best = 0, bn = 0; for (const x of xs) { const n = xs.filter(y => Math.abs(y - x) <= 14 * k).length; if (n > bn) { bn = n; best = x; } } if (bn < 2) return null;
    if (Math.max(...M0.map(a => M0.filter(b => Math.abs(a.x - b.x) <= 8 * k).length)) > bn) return null; // tiền canh trái: không phải cột phải
    const M = M0.filter(w => Math.abs(w.x2 - best) <= 14 * k), h = mid(M.map(w => w.h)), e0 = Math.round(best), B = band(pic, Math.min(...M.map(w => w.x)) - 3 * h, best + 2 * h);
    const tall = [], low = []; for (const [a, b] of runs(pic.H, y => B.row(e0 - Math.round(h * 3), e0 + Math.round(h * 2), y), Math.floor(h * .15), 5)) { let x2 = Math.min(B.x1 - 1, e0 + Math.round(h * 2)); while (x2 > e0 - h * 3 && !B.col(x2, a, b)) x2--; const z = b - a; if (z > .7 * h && z < 1.45 * h) tall.push({ a, b, x2 }); else if (z >= .25 * h && z <= .7 * h) low.push({ a, b, x2 }); }
    const on = tall.filter(c => M.some(w => Math.abs((c.a + c.b) / 2 - w.y - w.h / 2) < h * .5)); if (on.length < 2) return null; const e = mid(on.map(c => c.x2));
    const at = c => ws.filter(w => w.y + w.h / 2 > c.a - 3 && w.y + w.h / 2 < c.b + 3 && w.x2 > e - h * 2.5);
    const top = Math.min(pic.H, pic.W * 2.3) * .06, good = c => { if (Math.abs(c.x2 - e) > 8 * k || (c.a + c.b) / 2 < top || pieces(B, Math.max(B.x0, Math.round(e - h * 7)), Math.min(B.x1, e + 3), c.a, c.b) < 4 && c.x2 - left(B, c.x2, c.a, c.b) < h * 2.5) return false; // biểu tượng, số đếm nhỏ. Ô tiền bị che, gạch vẫn phải đếm
      const z = at(c), t = z.map(w => fixNum(w.t)).join(' '); return !(!/\d/.test(t) && z.some(w => w.conf >= 50 && /\p{L}{3}/u.test(w.t))) && !/\d\s?[\/:]\s?\d|%/.test(t); };
    const cells = tall.filter(good); if (cells.length < 2) return null;
    // ô bị mép ảnh hoặc thanh tiêu đề cắt mất một phần
    const f = cells[0], l = cells[cells.length - 1]; for (const c of cells) if (c.b >= pic.H - 4) c.edge = 'duoi';
    for (const c of low) { if (c.b >= pic.H - 4 && c.a > l.b && good(c)) cells.push({ ...c, edge: 'duoi' }); else if (c.b < f.a && f.a - c.b < h * 7 && good(c) && c === low.filter(q => q.b < f.a).pop()) cells.unshift({ ...c, edge: 'tren' }); }
    for (const c of cells) { let s = left(B, c.x2, c.a, c.b), near = ws.filter(w => w.y + w.h / 2 > c.a - 3 && w.y + w.h / 2 < c.b + 3 && w.x + w.x2 > 2 * s && w.x < c.x2).sort((p, q) => p.x - q.x);
      const at = near.findIndex(w => /\d[.,]\d/.test(fixNum(w.t))); if (at > 0) { const from = /^[+\-−–—~]$/.test(near[at - 1].t) ? at - 1 : at; if (from) { s = Math.max(s, Math.round(near[from].x - h * .12)); near = near.slice(from); } } // "Tổng chi 518.000đ": bỏ phần chữ đứng trước
      c.x = s; c.page = near.map(w => fixNum(w.t)).join(' '); }
    trim(B, cells, h); return { cells, h, dark: B.dark, bg: B.bg };
  }
  const DATE = /^\d{1,2}[\/.\-]\d{1,2}[\/.\-](?:20\d\d|\d\d)$/;
  function findDays(pic, lines, m) {
    const out = []; lines.forEach((l, i) => { const c = l.cells; for (let a = 0; a < c.length; a++) for (let n = 1; n <= 3 && a + n <= c.length; n++) { const t = c.slice(a, a + n).map(q => fixNum(q.t)).join(''); if (!DATE.test(t)) continue; const z = c.slice(a, a + n), y = Math.min(...z.map(q => q.y)), h = Math.max(...z.map(q => q.h)); out.push({ line: i, at: a, n, page: t, x: z[0].x, x2: z[n - 1].x2, y, h, head: !a && c.length === n }); a += n - 1; break; } });
    // dòng ngày mà bước đọc trang bỏ sót: cụm mực ở lề trái, nơi chỉ tiêu đề ngày đứng
    const hd = out.filter(d => d.head); if (!m || !hd.length) return out;
    const dx = mid(hd.map(d => d.x)), h = mid(hd.map(d => d.h)), dw = mid(hd.map(d => d.x2 - d.x));
    lines.forEach((l, i) => { const c = l.cells; if (!c.length || out.some(d => d.line === i) || m.cells.some(q => Math.abs(l.y + l.h / 2 - (q.a + q.b) / 2) < h * .6)) return; const x = c[0].x, x2 = c[c.length - 1].x2, t = c.map(q => q.t).join('');
      if (Math.abs(x - dx) < h * .4 && Math.abs(x2 - x - dw) < dw * .12 && (t.match(/\d/g) || []).length >= 4 && (t.match(/\p{L}/gu) || []).length <= 3) out.push({ line: i, at: 0, n: c.length, page: '', x, x2, y: Math.min(...c.map(q => q.y)), h: Math.max(...c.map(q => q.h)), head: true }); });
    const nx = lines.filter(l => m.cells.some(c => Math.abs(l.y + l.h / 2 - (c.a + c.b) / 2) < h) && l.cells.length).map(l => l.cells[0].x), name = nx.length ? mid(nx) : dx; if (name - dx < h * .6) return out;
    const B = band(pic, dx - h * .3, dx + h * 9), x1 = Math.round(Math.min(name - h * .2, dx + h * 2));
    for (const [a, b] of runs(pic.H, y => B.row(B.x0, x1, y), Math.floor(h * .15), 5)) {
      if (b - a < .7 * h || b - a > 1.45 * h || a < m.cells[0].a - h * 6 || out.some(d => d.y < b && d.y + d.h > a)) continue; const t = lines.filter(l => l.y + l.h / 2 > a - 3 && l.y + l.h / 2 < b + 3).map(l => l.text).join(' '); if ((t.match(/\p{L}/gu) || []).length >= 4) continue;
      let x2 = B.x0, gap = 0; for (let x = B.x0; x < B.x1; x++) { if (B.col(x, a, b)) { x2 = x + 1; gap = 0; } else if (x2 > B.x0 && ++gap > h * .9) break; } if (x2 - dx < h * 2) continue;
      out.push({ line: -1, at: 0, n: 0, page: '', x: dx, x2, y: a, h: b - a, head: true });
    }
    return out;
  }
  // Xếp các ô vào một dải dọc, chữ cao 36, rồi đọc một lần. Ô nào không ra chữ thì đọc riêng.
  const Z = 36, WL = '0123456789.,-+/';
  function sheet(pic, bs, m) {
    const c = document.createElement('canvas'); c.width = Math.ceil(Math.max(...bs.map(b => b.w * Z / b.h))) + Z * 2; c.height = bs.length * Z * 2; const q = c.getContext('2d', { willReadFrequently: true }); q.fillStyle = m.dark ? '#000' : '#fff'; q.fillRect(0, 0, c.width, c.height); q.imageSmoothingQuality = 'high';
    bs.forEach((b, i) => q.drawImage(pic.im, b.x, b.y, b.w, b.h, Z, i * Z * 2 + Z / 2, b.w * Z / b.h, Z));
    const d = q.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { let g = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2]; if (m.dark) g = 255 - g; p[i] = p[i + 1] = p[i + 2] = Math.min(255, g * 262 / m.bg); } q.putImageData(d, 0, 0); return c;
  }
  async function numbers(x, bs, m, ok) {
    const w = await x.wait(digits()); x.calm();
    if (w) try { return await count(x, w, bs, m, ok); } catch (e) { if (e && /^(abort|timeout)$/.test(e.code)) throw e; digBad = Date.now(); kill(dig); dig = null; }
    return count(x, x.w, bs, m, ok);
  }
  async function count(x, w, bs, m, ok) {
    const res = bs.map(() => ({ t: '', conf: 0 })), eng = w !== x.w, put = (data, f) => { for (const l of flat(data)) { const i = f((l.bbox.y0 + l.bbox.y1) / 2); if (!res[i]) continue; res[i].t += l.text.replace(/\s/g, ''); const cs = (l.words || []).map(q => q.confidence); res[i].conf = Math.min(res[i].conf || 100, ...cs); } };
    for (let a = 0; a < bs.length; a += 50) { const c = sheet(x.pic, bs.slice(a, a + 50), m); put(await x.read(w, c, '6', WL, true), y => a + Math.floor(y / (Z * 2))); c.width = c.height = 0; }
    let n = 0; for (let i = 0; i < bs.length && n < 12; i++) if (!ok(res[i].t, bs[i])) { n++; const old = res[i], c = sheet(x.pic, [bs[i]], m); res[i] = { t: '', conf: 0 }; put(await x.read(w, c, '7', WL, true), () => i); c.width = c.height = 0; if (!ok(res[i].t, bs[i])) res[i] = old; }
    return { res, eng };
  }
  const MONEY = /^[+\-]?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d\d)?$/;
  async function table(x) {
    const { pic } = x; x.job.span = .7; const lines = await page(x, true), ws = lines.flatMap(l => l.cells), m = findMoney(pic, ws), out = { lines, W: pic.W, H: pic.H, eng: false, cells: null, left: !!(m && m.left), days: [] }; if (!m) return out;
    x.say(.8, 'Đang kiểm tra lại số tiền'); x.job.base = .8; x.job.span = .2; const days = findDays(pic, lines, m), p = h => Math.max(1, h * .12);
    const bs = [...m.cells.map(c => ({ x: Math.max(0, c.x - 1), y: c.a, w: c.end - c.x + 2, h: c.b - c.a, m: 1 })), ...days.map(d => ({ x: Math.max(0, d.x - p(d.h)), y: Math.max(0, d.y - p(d.h) / 2), w: d.x2 - d.x + 2 * p(d.h), h: d.h + p(d.h) }))];
    const { res, eng } = await numbers(x, bs, m, (t, b) => (b.m ? MONEY : DATE).test(t)); out.eng = eng;
    out.cells = m.cells.map((c, i) => ({ x: c.x, x2: c.x2 + 1, y: c.a, h: c.b - c.a, t: MONEY.test(res[i].t) ? res[i].t : '', raw: res[i].t, conf: res[i].conf, green: c.green, page: c.page, edge: c.edge || '' }));
    out.days = days.map((d, i) => { const q = res[m.cells.length + i]; return { ...d, t: DATE.test(q.t) ? q.t : '', conf: q.conf }; }); return out;
  }

  // Một bộ đọc dùng chung: các lần gọi xếp hàng
  const queue = (src, o, fn) => { const p = tail.then(() => run(src, o || {}, fn)); tail = p.catch(() => { }); return p; };
  async function strip(x) { const w = await x.wait(digits()) || x.w; return (await x.read(w, x.pic.im, '6', WL, false)).text.split('\n').map(l => l.trim()).filter(Boolean); }
  root.OCR = {
    available: typeof document !== 'undefined' && typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined',
    text: (s, o) => queue(s, o, x => page(x, false)), lines: (s, o) => queue(s, o, x => page(x, true)), table: (s, o) => queue(s, o, table), strip: (s, o) => queue(s, o, strip), drop, fixNum, _: { plan, prep, isDark },
  };
})(typeof window === 'undefined' ? globalThis : window);
