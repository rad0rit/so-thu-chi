// Đọc chữ trong ảnh, chạy ngay trên máy (tesseract.js, gói tiếng Việt). Ảnh không gửi đi đâu.
// OCR.text(ảnh, { mode, signal, onProgress }) -> chữ
// OCR.lines(ảnh, ...) -> [{ text, y, h, cells: [{ t, x, x2, y, h, conf }] }]  (toạ độ theo điểm ảnh gốc, cho bảng sao kê)
// ảnh: File | Blob | URL | canvas. zoom: phóng thêm, để đọc lần hai ở cỡ khác. Lỗi: { code: 'net' | 'image' | 'timeout' | 'abort' }
(function (root) {
  const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js', STALL = 60;
  const PART = 2000, LAP = 160; // ảnh dài: cắt thành đoạn cao 2000 điểm, chồng mép 160
  let eng = null, job = null, tail = Promise.resolve();
  const err = (code, e) => Object.assign(new Error(code), { code, cause: e });

  function drop() { const o = eng; eng = null; o && o.then(w => w.terminate && w.terminate()).catch(() => { }); }
  function engine() {
    return eng = eng || (async () => {
      if (!root.Tesseract) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = LIB; e.onload = ok; e.onerror = () => { e.remove(); no(err('net')); }; document.head.append(e); });
      return root.Tesseract.createWorker('vie', 1, { logger: m => job && job.log(m), errorHandler: () => { } });
    })().catch(e => { eng = null; throw e && e.code ? e : err('net', e); });
  }

  // ---------- chuẩn bị ảnh ----------
  async function open(src) {
    if (src && src.getContext) return { im: src, W: src.width, H: src.height, close() { } };
    const url = typeof src === 'string' ? src : URL.createObjectURL(src), im = new Image();
    const close = () => { if (url !== src) URL.revokeObjectURL(url); };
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
  async function run(src, o, geo) {
    const sig = o.signal; if (sig && sig.aborted) throw err('abort');
    let stop, quiet = 0, part = 0, parts = 1, last = -1;
    const stopped = new Promise((_, no) => stop = no); stopped.catch(() => { });
    const wait = p => { p.catch(() => { }); return Promise.race([p, stopped]); }, say = (p, t) => { try { o.onProgress && o.onProgress(Math.max(0, Math.min(1, p)), t); } catch (e) { } };
    const onAbort = () => stop(err('abort')); sig && sig.addEventListener('abort', onAbort);
    // Đếm theo nhịp thay vì theo giờ, để lúc máy ngủ không bị tính là treo
    const tick = setInterval(() => { quiet += 5; if (quiet >= STALL) stop(err('timeout')); }, 5000);
    job = { log(m) { if (m.progress !== last) { last = m.progress; quiet = 0; }
      m.status === 'recognizing text' ? say(.1 + .9 * (part + m.progress) / parts, 'Đang đọc chữ trong ảnh') : say(.1 * (m.progress || 0), 'Đang tải bộ đọc chữ, chỉ lần đầu mới lâu'); } };
    let pic = null;
    try {
      say(0, 'Đang mở ảnh'); pic = await wait(open(src));
      const w = await wait(engine()), { k, parts: ps } = plan(pic.W, pic.H, o.zoom), out = []; parts = ps.length;
      await wait(w.setParameters({ tessedit_pageseg_mode: o.mode || '6' }));
      for (part = 0; part < parts; part++) {
        const a = ps[part], c = prep(pic.im, pic.W, a, k); quiet = 0;
        const { data } = await wait(w.recognize(c, {}, { text: true, blocks: geo || parts > 1 })); quiet = 0; c.width = c.height = 0;
        if (!geo && parts === 1) return data.text || '';
        for (const b of data.blocks || []) for (const g of b.paragraphs || []) for (const l of g.lines || []) {
          const y = a.y + l.bbox.y0 / k, h = (l.bbox.y1 - l.bbox.y0) / k, m = y + h / 2;
          if (m < a.from || m >= a.to) continue; // phần chồng mép: mỗi dòng chỉ lấy từ một đoạn
          out.push({ text: l.text.trim(), y, h, cells: (l.words || []).map(q => ({ t: q.text, x: q.bbox.x0 / k, x2: q.bbox.x1 / k, y: a.y + q.bbox.y0 / k, h: (q.bbox.y1 - q.bbox.y0) / k, conf: q.confidence })) });
        }
      }
      return geo ? out : out.map(l => l.text).join('\n');
    } catch (e) { const c = e && e.code; if (c === 'abort' || c === 'timeout') drop(); throw ['abort', 'timeout', 'net', 'image'].includes(c) ? e : err('image', e); }
    finally { clearInterval(tick); sig && sig.removeEventListener('abort', onAbort); pic && pic.close(); job = null; }
  }
  // Một bộ đọc dùng chung: các lần gọi xếp hàng
  const queue = (src, o, geo) => { const p = tail.then(() => run(src, o || {}, geo)); tail = p.catch(() => { }); return p; };
  root.OCR = {
    available: typeof document !== 'undefined' && typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined',
    text: (s, o) => queue(s, o, false), lines: (s, o) => queue(s, o, true), drop, _: { plan, prep, isDark },
  };
})(typeof window === 'undefined' ? globalThis : window);
