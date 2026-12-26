# Máy chủ đồng bộ Sổ thu chi (Cloudflare Worker + D1, miễn phí)

Dùng để một người xem và ghi cùng một sổ trên nhiều máy (iPhone, iPad, Android). Sổ được **mã hóa trên máy** bằng khóa sinh từ mật khẩu, nên máy chủ chỉ giữ dữ liệu đã mã hóa: không có mật khẩu, không đọc được khoản nào. **Quên mật khẩu thì không lấy lại được dữ liệu trên mạng** (dữ liệu trên máy và bản sao lưu vẫn còn).

Gói Free của Cloudflare đủ cho một gia đình: Worker 100.000 lượt/ngày, D1 5 triệu dòng đọc và 100.000 dòng ghi/ngày, 500 MB. Cùng Worker này còn lấy giá vàng mỗi ngày 1 lần (mục Giá vàng tự động).

## Triển khai (một lần, làm trên Cloudflare dashboard)
1. Tạo cơ sở dữ liệu: dash.cloudflare.com → Storage & Databases → D1 → **Create** → tên `so-thu-chi`. Chép **Database ID**.
2. Mở D1 `so-thu-chi` → **Console** → dán toàn bộ `worker/schema.sql` → **Execute**.
3. Điền Database ID vào `worker/wrangler.toml` (dòng `database_id = ""`), commit lên repo.
4. Workers & Pages → **Create** → **Import a repository** → chọn repo, thư mục gốc (root directory) `worker` → Deploy. Worker tên `so-thu-chi-dong-bo`, địa chỉ dạng `https://so-thu-chi-dong-bo.<tên-tài-khoản>.workers.dev`.
5. Mở `https://…workers.dev/suc-khoe` → thấy `{"ok":true,…}` là chạy.
6. Trong app: Cài đặt → Đồng bộ nhiều máy → **Địa chỉ máy chủ đồng bộ** → dán địa chỉ ở bước 4.

Không cần và không được dán token, khóa API nào vào chat hay vào repo.

## Cấu hình (`wrangler.toml`, mục `[vars]`)
- `NGUON`: trang được phép gọi (mặc định `https://rad0rit.github.io`).
- `CHO_LOCALHOST`: mặc định `"0"` (chỉ trang của app). Khi cần thử app chạy ở `http://localhost` / `http://127.0.0.1`: đổi thành `"1"`, deploy, thử xong đổi lại `"0"`.

## Bảo vệ
- Mật khẩu không rời máy; máy chủ nhận `auth` (khóa dẫn xuất) và lưu SHA-256(auth ‖ muối riêng), so sánh thời gian hằng.
- Đăng nhập: đếm mọi lần thử TRƯỚC khi kiểm mật khẩu (nguyên tử, gửi song song cũng không lọt): tối đa 10 lần/giờ cho mỗi (email, IP), 100 lần/giờ cho mỗi email (mọi IP cộng lại), 30 lần/giờ cho mỗi IP. Đăng nhập đúng thì (email, IP) đó được đếm lại từ 0. Người lạ ở mạng khác chỉ khóa được email của bạn sau 100 lần/giờ. Tạo tài khoản: 10 lần/IP/giờ.
- Token 32 byte ngẫu nhiên, máy chủ chỉ lưu hash; hết hạn sau 180 ngày không dùng. Đổi mật khẩu thu hồi mọi phiên khác.
- Ghi so-và-đổi (header `If-Ver`): hai máy ghi cùng lúc thì máy sau nhận 409, tải về gộp rồi gửi lại, không mất khoản.
- Sổ gửi và nhận dạng nhị phân (`application/octet-stream`), lưu BLOB trong D1, chia hàng 1,8 MB; không base64, không đọc JSON thân lớn nên ít tốn CPU (gói Free: 10 ms/lần).
- **Giới hạn đã biết**: tạo tài khoản bằng email đã có trả 409, nên người khác biết được email đó đã dùng Sổ thu chi (có giới hạn 10 lần/IP/giờ). Đăng nhập không lộ: email không có và sai mật khẩu trả cùng một lỗi.
- Không có email xác minh (gửi email không miễn phí). Hợp đồng API: `plan/v9/sync/API.md`.

## Giá vàng tự động (cùng Worker này, miễn phí)
Worker tự lấy giá vàng **mỗi ngày 1 lần** lúc 9:30 sáng giờ Việt Nam (Cron Trigger `30 2 * * *` theo giờ UTC, khai ở `wrangler.toml` mục `[triggers]`). Cron Trigger có sẵn trong gói Free, không phải trả gì và không cần thẻ.

- Mã giá: `SJC-MIENG`, `SJC-NHAN` (sjc.com.vn), `PNJ-NHAN` (PNJ), `DOJI-NHAN` (DOJI), `BTMH-24K` (Bảo Tín Mạnh Hải, Kim Gia Bảo 24K). `HT-24K` (Huy Thanh) không có nguồn, vẫn nhập tay trong app.
- Giá lưu theo **đồng cho 1 chỉ**: `mua` = tiệm mua lại, `ban` = tiệm bán ra. Mỗi tiệm đọc riêng: tiệm nào lỗi thì giữ giá cũ của tiệm đó và ghi lý do (cột `loi`). Riêng `SJC-MIENG`: trang SJC lỗi thì lấy giá vàng miếng SJC trên bảng giá PNJ, ghi nguồn `PNJ (thay SJC)`.
- Không nhận giá bằng 0, giá ngoài khoảng 1–100 triệu/chỉ, giá mua lại cao hơn giá bán, hoặc giá đổi hơn 20% so với lần trước (trừ khi giá cũ đã quá 30 ngày).
- `GET /gia`: công khai, chỉ đọc, không cần đăng nhập, chỉ có giá, giờ lấy và tên tiệm (không có gì của người dùng). Trả `{"at": "...", "gia": {"SJC-MIENG": {"mua": 13150000, "ban": 13550000, "at": "...", "nguon": "SJC"}, …}}`. `Cache-Control: max-age=3600`. CORS chỉ cho `https://rad0rit.github.io`. Tối đa 120 lần/10 phút cho mỗi IP (đếm trong bộ nhớ của Worker, không ghi D1).
- Hạn mức dùng: 1 lần cron/ngày ghi 5 dòng D1 (gói Free cho 100.000 dòng ghi/ngày). Mỗi lần mở màn Vàng đọc 5 dòng (gói Free cho 5 triệu dòng đọc/ngày). App chỉ hỏi `/gia` vài giờ một lần.

### Bật giá tự động (làm thêm một lần, sau phần triển khai ở trên)
1. D1 `so-thu-chi` → **Console** → dán lại toàn bộ `worker/schema.sql` → **Execute** (chỉ thêm bảng `gia`, các bảng cũ không đổi).
2. Deploy lại Worker (commit `wrangler.toml` có mục `[triggers]`; Workers & Pages → Worker → **Deployments**). Kiểm ở Worker → **Settings → Trigger Events**: thấy Cron `30 2 * * *`.
3. Sáng hôm sau, sau 9:30, mở `https://…workers.dev/gia` → thấy các mã có giá. Mã nào có `loi` là tiệm đó chưa đọc được (xem dưới).

### Tiệm nào đã kiểm được (26/12/2026)
- SJC (`https://sjc.com.vn/GoldPrice/Services/PriceService.ashx`, JSON), PNJ (`https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00`, JSON), Bảo Tín Mạnh Hải (`https://baotinmanhhai.vn/gia-vang-hom-nay`, trang HTML): đọc được từ công cụ đọc web, đúng tên dòng và đơn vị. **Chưa thử từ máy chủ Cloudflare**: vài tiệm chặn IP ngoài Việt Nam. Nếu bị chặn, `/gia` sẽ ghi `loi` cho mã đó và app dùng giá tay.
- DOJI (`http://update.giavang.doji.vn/banggia/doji_92411/92411`, XML): **chưa kiểm được** (không đọc được từ đây). Sai thì chỉ mã `DOJI-NHAN` có `loi`.
- Đổi địa chỉ một tiệm hoặc tắt nó: thêm vào `[vars]` biến `GIA_SJC`, `GIA_PNJ`, `GIA_DOJI` hoặc `GIA_BTMH` (địa chỉ mới, hoặc `"0"` để tắt). Không có khóa, token nào.
- Bảo Tín Mạnh Hải đọc từ trang web nên dễ hỏng khi trang đổi giao diện; khi đó chỉ `BTMH-24K` có `loi`, nhập tay trong app.

Thư mục này không phải một phần của trang web; service worker của app không lưu nó.
