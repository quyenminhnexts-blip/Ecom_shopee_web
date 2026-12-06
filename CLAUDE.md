@AGENTS.md

# ShopOps — ghi chú cho Claude

- Chủ dự án viết tiếng Việt và không phải lập trình viên: giải thích ngắn, dễ hiểu. Chữ trên giao diện và chú thích code viết tiếng Việt.
- Phạm vi và tiến độ nằm ở tài liệu dự án "02 Kien thuc du an ShopOps.md" (mục 8). Giao diện tham chiếu: "03 Giao dien thu ShopOps.html".
- MVP chỉ đọc số. Không làm tự động chỉnh quảng cáo trước khi xác minh API Ads cho phép.
- Mọi lệnh gọi Shopee ký bằng Partner Key và chỉ chạy phía máy chủ (`server-only`).
- Nguồn dữ liệu mới phải làm theo `ShopDataSource` trong `src/lib/shopee/types.ts`.
- Tiền là số nguyên đồng; ngày giờ theo giờ Việt Nam (`src/lib/time.ts`).
- Trước khi mở PR: `npm test`, `npm run lint`, `npm run build`.
