-- Máy chủ đồng bộ Sổ thu chi (Cloudflare D1). Chạy một lần khi tạo cơ sở dữ liệu:
--   Cloudflare dashboard → Storage & Databases → D1 → so-thu-chi → Console → dán toàn bộ tệp này → Execute.
-- Máy chủ chỉ giữ bản MÃ HÓA (mã hóa trên máy bằng mật khẩu); không có mật khẩu, không có khóa giải mã.

-- Tài khoản: hash = SHA-256(authKey ‖ muoi), muoi ngẫu nhiên 16 byte của từng tài khoản (hex)
CREATE TABLE IF NOT EXISTS tai_khoan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  muoi TEXT NOT NULL,
  hash TEXT NOT NULL,
  tao INTEGER NOT NULL
);

-- Phiên đăng nhập: chỉ lưu SHA-256 của token (token thật chỉ nằm trên máy người dùng). het = hết hạn (ms)
CREATE TABLE IF NOT EXISTS phien (
  hash TEXT PRIMARY KEY,
  tk INTEGER NOT NULL,
  het INTEGER NOT NULL,
  tao INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS phien_tk ON phien (tk);

-- Sổ của từng tài khoản: ver tăng mỗi lần ghi (so-và-đổi), so_phan = số hàng của bản mã hóa, ghi = mã lần ghi (để các hàng chỉ thuộc đúng lần ghi thắng)
CREATE TABLE IF NOT EXISTS so (
  tk INTEGER PRIMARY KEY,
  ver INTEGER NOT NULL,
  cap_nhat INTEGER NOT NULL,
  so_phan INTEGER NOT NULL,
  ghi TEXT NOT NULL
);

-- Bản mã hóa (nhị phân) chia thành nhiều hàng ≤ 1,8 MB (D1 giới hạn một ô 2 MB), ghép lại theo i
CREATE TABLE IF NOT EXISTS so_phan (
  tk INTEGER NOT NULL,
  i INTEGER NOT NULL,
  du_lieu BLOB NOT NULL,
  PRIMARY KEY (tk, i)
);

-- Đếm lần thử theo giờ (đăng nhập, đăng ký): khoa = 'ei:<email>|<ip>' | 'e:<email>' | 'ip:<ip>' | 'dk:<ip>'; cua = số giờ (ms / 3.600.000)
CREATE TABLE IF NOT EXISTS dem (
  khoa TEXT PRIMARY KEY,
  cua INTEGER NOT NULL,
  n INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS dem_cua ON dem (cua);
DROP TABLE IF EXISTS sai;

-- Giá vàng công khai (Cron Trigger cào mỗi ngày một lần, GET /gia đọc). Một dòng mỗi mã giá, không có dữ liệu người dùng.
-- mua = tiệm mua lại, ban = tiệm bán ra, đồng nguyên cho 1 chỉ. at = lúc lấy được giá (ms). nguon = tiệm đã lấy.
-- loi = lý do lần cào gần nhất không lấy được giá (NULL khi lấy được); khi lỗi, mua/ban/at giữ nguyên giá cũ.
-- Chạy lại cả tệp này trên D1 đã có cũng được: các bảng cũ không bị đổi.
CREATE TABLE IF NOT EXISTS gia (
  ma TEXT PRIMARY KEY,
  mua INTEGER,
  ban INTEGER,
  at INTEGER,
  nguon TEXT,
  loi TEXT
);
