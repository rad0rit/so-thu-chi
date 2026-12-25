# Máy chủ đồng bộ Sổ thu chi (Cloudflare Worker + D1, miễn phí)

Dùng để một người xem và ghi cùng một sổ trên nhiều máy (iPhone, iPad, Android). Sổ được **mã hóa trên máy** bằng khóa sinh từ mật khẩu, nên máy chủ chỉ giữ dữ liệu đã mã hóa: không có mật khẩu, không đọc được khoản nào. **Quên mật khẩu thì không lấy lại được dữ liệu trên mạng** (dữ liệu trên máy và bản sao lưu vẫn còn).

Gói Free của Cloudflare đủ cho một gia đình: Worker 100.000 lượt/ngày, D1 5 triệu dòng đọc và 100.000 dòng ghi/ngày, 500 MB.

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

Thư mục này không phải một phần của trang web; service worker của app không lưu nó.
