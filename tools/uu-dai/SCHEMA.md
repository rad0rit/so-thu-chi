# Danh mục ưu đãi thẻ (v10) — định dạng chung

Mỗi tệp tra cứu `/home/claude/plan/v10/data/<nhom>.json` là MẢNG các thẻ:

```json
{
  "id": "vpbank-stepup",            // chữ thường, không dấu, gạch nối, duy nhất
  "bank": "VPBank",                 // tên ngân hàng như cards.js (window.CARDS) gọi
  "the": "VPBank StepUp Mastercard",// tên sản phẩm đúng như ngân hàng ghi
  "find": ["VPBank StepUp", "Step Up"], // các cách người dùng hay gọi
  "nguon": "https://...",           // link CHÍNH THỨC của ngân hàng (trang sản phẩm hoặc PDF điều khoản) — bắt buộc
  "nguon_phu": ["https://..."],     // tuỳ chọn
  "kiem": "2026-12-31",             // ngày agent đọc nguồn
  "chac": true,                     // false nếu văn bản không rõ còn hiệu lực
  "hieu_luc": { "tu": "2026-01-01", "den": "" }, // "" nếu không ghi
  "chot": 21,                       // tuỳ chọn: ngày sao kê CỐ ĐỊNH do ngân hàng quy định (bỏ nếu khách tự chọn)
  "han_sau": 15,                    // tuỳ chọn: số ngày từ sao kê tới hạn trả
  "phi_nam": 499000,
  "goi": { "nhom": "Max", "macdinh": "plus", "ds": [{ "id": "elite", "ten": "Elite", "pt": 10, "tran": 1500000 }] }, // tuỳ chọn: thẻ có gói hội viên: % và trần chung của các ưu đãi cùng nhom đổi theo gói khách chọn
  "chon": { "nhom": "Max", "so": 1, "tru": ["Max: Ngoài danh mục"] }, // tuỳ chọn: khách chỉ đăng ký `so` danh mục trong nhom (trừ các ưu đãi trong tru)                // tuỳ chọn: phí thường niên thẻ chính (đồng)
  "ghi_chu": "Câu ngắn tiếng Việt: điều kiện quan trọng, bậc chi, điều cần người dùng tự chỉnh",
  "uu": [ /* tối đa 20 ưu đãi, định dạng dưới */ ]
}
```

Ưu đãi (`uu[]`), giống ưu đãi trong sổ (app.js fU, the.js perks):

| trường | ý nghĩa |
|---|---|
| ten | tên ngắn, ví dụ "Mua online", "Siêu thị" |
| kieu | "tien" (hoàn tiền) hoặc "diem" (điểm) |
| pt | phần trăm, số (6, 0.5) |
| gia | chỉ khi kieu "diem": 1 điểm = bao nhiêu đồng |
| cats | mảng tên danh mục sổ, CHỈ dùng tên trong danh sách dưới, hoặc "Online" |
| noi | tên nơi bán, cách nhau dấu phẩy (vd "vinamilk, decathlon"); "" nếu theo danh mục |
| tran | trần hoàn mỗi kỳ của ưu đãi này (đồng hoặc điểm), 0 = không ghi |
| toi | tuỳ chọn: tối thiểu tổng chi kỳ để được hoàn |
| min1 | tuỳ chọn: tối thiểu mỗi giao dịch |
| mcc | tuỳ chọn: danh sách MCC được tính, "5411, 5499, 5811-5814" |
| trumcc | tuỳ chọn: MCC bị loại |
| nhom, trannhom | tuỳ chọn: nhiều ưu đãi chung một trần: cùng tên nhom và trannhom (hoặc cùng nhom và cùng tran > 0 — khi đó tran là trần chung) |
| ky | "sk" (theo kỳ sao kê) hoặc "thang" (theo tháng lịch) |
| het | tuỳ chọn: ngày hết hạn ưu đãi "YYYY-MM-DD" |
| ghi | câu ngắn điều kiện/loại trừ |

Danh mục sổ được phép trong `cats`: "Online", "Ăn uống", "Siêu thị, đi chợ", "Đi lại", "Du lịch", "Giải trí", "Điện tử, công nghệ", "Quần áo, làm đẹp", "Nhà cửa, hóa đơn", "Sức khỏe", "Gia đình, quà tặng", "Học tập, công việc", "Thú cưng", "Kinh doanh", "Phí, thuế, bảo hiểm", "Mua sắm khác", "Khác".

Quy tắc:
- CHỈ dùng nguồn chính thức của ngân hàng (domain ngân hàng). Không dùng blog, báo, trang so sánh. Không có nguồn chính thức thì bỏ thẻ đó.
- Nhiều bậc chi: số chính = bậc thấp nhất; bậc khác ghi vào ghi_chu.
- Ưu đãi "mọi chi tiêu khác" để cats [] và noi "".
- Không suy đoán: thiếu số thì để 0/bỏ trường và ghi vào ghi_chu, đặt chac:false nếu không rõ hiệu lực.
- Chương trình khuyến mãi ngắn hạn (vài tuần) KHÔNG đưa vào; chỉ tính năng hoàn tiền/điểm cố định của thẻ.
- Tiền là số nguyên đồng.
