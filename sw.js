// Mở sổ khi mất mạng. Chỉ lưu tệp của app và thư viện đọc ảnh/PDF/Excel, KHÔNG BAO GIỜ lưu dữ liệu sổ (dữ liệu nằm ở localStorage/IndexedDB).
// Mỗi bản phát hành: tăng V ở đây CÙNG LÚC với ?v= trong index.html và thu.html. Bản mới tải nền vào bộ nhớ đệm riêng,
// chỉ dùng khi mọi trang cũ đã đóng hoặc người dùng chạm "Tải lại", nên trang không bao giờ chạy lẫn tệp cũ và mới.
const V = 49, APP = 'sothuchi-app-v' + V, LIB = 'sothuchi-lib-2';
const JS = ['giaodien', 'so-tien', 'parse', 'mcc', 'mcc-data', 'chia', 'nhom-bao', 'qr', 'anh-nhom', 'receipt', 'cards', 'the', 'bao', 'uu-dai', 'mau-the', 'voice', 'ocr', 'statement', 'luu', 'nhom-so', 'tom-tat', 'ts-tinh', 'ts-nhap', 'gia', 'ts-so', 'bc', 'app', 'bc-nam', 'bc-xu', 'bc-noi', 'bc-tq', 'bc-ns', 'khoa', 'vang', 'nhom', 'dong-bo-cau-hinh', 'dong-bo', 'dong-bo-ui', 'nhom-xem', 'thu'];
const FILES = ['./', 'index.html', 'thu.html', 'nhom.html', 'style.css?v=' + V, 'hoi.css?v=' + V, ...JS.map(f => f + '.js?v=' + V), 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  ...Array.from({ length: 31 }, (_, i) => 'lich/' + String(i + 1).padStart(2, '0') + '.ics'),
  'mau/anh.png', 'mau/khoa.pdf', 'mau/bang.xlsx', 'mau/vach.png', 'mau/IMG_0001.png', 'mau/IMG_0002.png', 'mau/IMG_0003.png'];
// Thư viện tải từ CDN: địa chỉ đã ghim phiên bản nên lưu một lần dùng mãi
const CDN = /^https:\/\/(cdn\.jsdelivr\.net\/npm\/(tesseract\.js@6\.0\.1|tesseract\.js@v6\.0\.1|tesseract\.js-core@[\w.]+|@tesseract\.js-data\/|pdfjs-dist@3\.11\.174|xlsx@0\.18\.5)|cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/3\.11\.174\/)/;

// DATA: bản app thấp nhất đọc-ghi đúng định dạng dữ liệu hiện tại (v16: quỹ chung gop/tu/giao; v20: khóa ts tích sản, bản sao/đồng bộ v6). Thẻ còn chạy bản cũ hơn mà sửa khoản quỹ
// sẽ làm rơi trường mới (mất tu:'quy' → Quỹ còn sai). Khi máy đang có bản cũ hơn DATA thì ÉP: cài xong bật ngay và tải lại mọi thẻ đang mở
// (dữ liệu ở localStorage không mất, chỉ mất chữ đang gõ dở). Chỉ tăng DATA khi đổi định dạng dữ liệu; bản thường vẫn chờ "Tải lại" như cũ.
const DATA = 20, verOf = k => +(/^sothuchi-app-v(\d+)$/.exec(k) || [])[1] || 0;
const stale = async () => (await caches.keys()).some(k => { const n = verOf(k); return n && n < DATA && k !== APP; });
let force = false;

self.addEventListener('install', e => e.waitUntil((async () => {
  force = await stale();
  const c = await caches.open(APP);
  // cache:'reload' bỏ qua bộ nhớ HTTP để không lẫn bản cũ; thiếu một tệp là cả bản mới không cài
  await c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })));
  if (force) await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = force || await stale();
  for (const k of await caches.keys()) if (k.startsWith('sothuchi-app-') && k !== APP || k.startsWith('sothuchi-lib-') && k !== LIB) await caches.delete(k);
  if (!old) return;
  await self.clients.claim();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => { });
})()));

self.addEventListener('message', e => { if (e.data === 'tai-lai') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (!u.pathname.startsWith(new URL('./', location).pathname) || u.pathname.endsWith('/sw.js')) return;
    if (r.mode === 'navigate') {
      const page = u.pathname.endsWith('/thu.html') ? 'thu.html' : u.pathname.endsWith('/nhom.html') ? 'nhom.html' : /\/(index\.html)?$/.test(u.pathname) ? 'index.html' : null;
      if (page) return e.respondWith(caches.open(APP).then(c => c.match(page)).then(h => h || fetch(r)));
    }
    return e.respondWith(caches.open(APP).then(c => c.match(r)).then(h => h || fetch(r)));
  }
  if (CDN.test(r.url)) e.respondWith(lib(r.url));
  // Máy chủ đồng bộ (Cloudflare Worker) và mọi miền khác: không chặn, không lưu bộ nhớ đệm. Yêu cầu đồng bộ PUT/POST còn bị bỏ qua từ dòng đầu.
});

// Chỉ lưu phản hồi lành: 200, không opaque, đúng địa chỉ đã ghim, đúng loại tệp. Trang HTML của wifi bắt đăng nhập không bao giờ vào bộ nhớ.
const OK_TYPE = /javascript|wasm|octet-stream|gzip|json|font|application\/x-font|binary/i;
const good = res => !!res && res.ok && res.type !== 'opaque' && res.status === 200 && OK_TYPE.test(res.headers.get('content-type') || '') && !/text\/html/i.test(res.headers.get('content-type') || '');
async function lib(url) {
  if (await caches.has(LIB)) {
    const c = await caches.open(LIB), h = await c.match(url);
    if (h) { if (good(h)) return h; await c.delete(url); } // tệp hỏng lỡ nằm trong bộ nhớ: xóa rồi tải lại
  }
  // Luôn tải kiểu CORS (CDN cho phép mọi nơi) để có phản hồi đọc được, kể cả khi thẻ <script> xin kiểu no-cors
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (good(res) && CDN.test(res.url || url)) caches.open(LIB).then(c => c.put(url, res.clone())).catch(() => { });
  return res;
}
