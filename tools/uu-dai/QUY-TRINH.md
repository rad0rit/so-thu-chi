# Cập nhật danh mục ưu đãi thẻ (uu-dai.js)

## Đề xuất đưa vào repo

```
tools/uu-dai/
  SCHEMA.md          ← chép từ /home/claude/plan/v10/SCHEMA.md (định dạng, danh mục hợp lệ, quy tắc nguồn)
  kiem.js            ← kiểm dữ liệu: node tools/uu-dai/kiem.js
  ghep.js            ← gộp data/nhom<số>.json thành uu-dai.js ở gốc repo: node tools/uu-dai/ghep.js
  test/t.test.js     ← node tools/uu-dai/test/t.test.js
  data/nhom1.json    ← dữ liệu gốc theo nhóm ngân hàng (nguồn sự thật). uu-dai.js là tệp SINH RA, không sửa tay
  data/nhom2.json
  data/nhom3.json
  QUY-TRINH.md       ← tệp này
```

`tools/` không nằm trong danh sách tải của sw.js nên không làm nặng app. Không có dữ liệu cá nhân trong các tệp này: chỉ điều khoản công khai.

## Nhóm ngân hàng

- nhom1.json: VIB, Techcombank, VPBank, TPBank, MB, ACB
- nhom2.json: HSBC, UOB, Shinhan, Standard Chartered, ngân hàng số (Cake, Timo, …)
- nhom3.json: Vietcombank, BIDV, VietinBank, Sacombank, MSB, OCB, HDBank và ngân hàng khác

## Các bước mỗi lần cập nhật

1. Với từng thẻ trong `data/nhom*.json`: mở `nguon` (và `nguon_phu`), đọc lại điều khoản. Đổi số thì sửa, luôn đặt `kiem` = ngày đọc.
   Link chết: tìm bản mới trên chính trang của ngân hàng. Không tìm được: giữ thẻ, đặt `chac: false`, ghi lý do vào `ghi_chu`.
2. Tìm thẻ tín dụng có hoàn tiền/điểm mới của các ngân hàng trong nhóm (trang "thẻ tín dụng" của ngân hàng). Thêm theo SCHEMA.md.
3. `node tools/uu-dai/kiem.js` → hết LỖI. Đọc cảnh báo "khả nghi" và "domain lạ", sửa hoặc xác nhận.
4. `node tools/uu-dai/ghep.js` → đọc báo cáo khác biệt. Dòng có (GIẢM) phải ghi vào commit.
5. `node tools/uu-dai/test/t.test.js` và `node --check uu-dai.js`.
6. Có thay đổi thật trong `uu-dai.js`: tăng `const V` (dòng 4 sw.js) và mọi `?v=` trong index.html, thu.html, nhom.html lên cùng số mới; commit tiếng Việt; push main.
   Chỉ đổi `kiem` mà số không đổi vẫn là thay đổi (ngày kiểm mới) — commit gọn "kiểm lại điều khoản, không đổi số".

## Quy tắc nguồn

- Chỉ trang/PDF trên domain ngân hàng (danh sách DOMAINS trong kiem.js). Không blog, báo, trang so sánh, mạng xã hội, không Reddit.
- Khuyến mãi ngắn hạn (vài tuần) không đưa vào; chỉ tính năng hoàn tiền/điểm cố định của thẻ.
- Không suy đoán số. Thiếu thì bỏ trường, ghi vào ghi_chu, `chac: false` nếu không rõ hiệu lực.

## Ghi chú kỹ thuật

- `nhom` (chung trần) có hai cách ghi đều hợp lệ: `trannhom` > 0 (trần chung; `tran` là trần riêng từng mục, như VIB Super Card),
  hoặc không có `trannhom` thì mọi mục cùng `nhom` phải cùng `tran` > 0 (đó là trần chung, như bản hiện tại). kiem.js kiểm cả hai.
- Thẻ có trong uu-dai.js cũ mà không có trong data/: ghep.js giữ lại và cảnh báo "chưa kiểm lại".
- `window.PERKS_V` trong uu-dai.js = ngày kiểm mới nhất, app dùng để biết danh mục đã đổi.
