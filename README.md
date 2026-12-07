# WellNex

Web app vận hành shop Shopee: xem doanh thu thuần, chi phí quảng cáo, % chi phí quảng cáo và ROAS của shop, lấy số qua **Shopee Open Platform** (API chính thức).

Hiện đang chạy bằng **dữ liệu mẫu** vì chưa có Partner ID/Key của Shopee.

## Chạy thử trên máy

Cần cài [Node.js](https://nodejs.org) bản 22 trở lên.

```bash
npm install
npm run dev
```

Mở http://localhost:3000.

## Có gì trong bản này

| Màn hình | Nội dung |
|---|---|
| Tổng quan (`/`) | 6 chỉ số: doanh số, doanh thu thuần, chi phí QC, % chi phí QC, ROAS theo GMV Shopee, ROAS theo doanh thu thuần, so với kỳ trước. Chọn Hôm nay / Hôm qua / 7 ngày / 30 ngày / tự chọn ngày. Biểu đồ, bảng chiến dịch, doanh thu mất do huỷ và hoàn. |
| Phân tích (`/phan-tich`) | 7 / 30 ngày; tab Tổng quan (việc nên làm, phễu quảng cáo, đơn theo giờ, lý do huỷ), Sản phẩm (nhóm 80% doanh thu), Đơn huỷ, Quảng cáo. |
| Hàng hoàn (`/hang-hoan`) | Dữ liệu mẫu. Lọc, tick kiện đã kiểm rồi xác nhận, báo có vấn đề, cảnh báo hạn khiếu nại. |
| Quảng cáo tự động (`/quang-cao-tu-dong`) | Giao diện cài đặt, chưa chỉnh quảng cáo thật: kiểu chạy, ROAS mục tiêu, luật, bật/tắt từng chiến dịch, duyệt đề nghị tăng ngân sách, nhật ký. |
| Flash Sale (`/flash-sale`) | Dữ liệu mẫu. 4 bước: khung giờ → sản phẩm → giá, số suất → kiểm tra và tạo. |
| Kết nối shop (`/ket-noi`) | Tình trạng cấu hình và các bước nối Shopee. |
| `/api/sync` | Tác vụ nền: kéo số và lưu vào Supabase. |

## Cách tính

- **Doanh thu thuần** = doanh số trừ đơn huỷ và đơn hoàn.
- **% chi phí QC** = chi phí quảng cáo ÷ doanh thu thuần.
- **ROAS theo GMV Shopee** = doanh số quảng cáo Shopee ghi nhận ÷ chi phí quảng cáo.
- **ROAS theo doanh thu thuần** = doanh thu thuần cả shop ÷ chi phí quảng cáo.
- Ngày giờ tính theo giờ Việt Nam.

Công thức nằm ở `src/lib/metrics.ts`, có kiểm thử ở `src/lib/__tests__/`.

## Cấu trúc thư mục

```
src/
  app/                  các trang (Next.js App Router)
    page.tsx            Tổng quan
    ket-noi/page.tsx    Kết nối shop
    api/sync/route.ts   tác vụ đồng bộ
  components/           menu, biểu đồ
  lib/
    shopee/types.ts     kiểu dữ liệu chung + giao diện ShopDataSource
    shopee/mock-source.ts   dữ liệu mẫu
    shopee/open-platform.ts nối Shopee Open Platform (ký HMAC, gọi API)
    shopee/index.ts     chọn nguồn dữ liệu theo SHOPEE_MODE
    metrics.ts          công thức chỉ số
    sync.ts             ghi số vào Supabase
supabase/migrations/    tạo bảng trong Supabase
```

Mọi nguồn dữ liệu đều làm theo một giao diện chung (`ShopDataSource`). Đổi từ dữ liệu mẫu sang Shopee thật, hay thêm TikTok Shop sau này, chỉ cần viết thêm một nguồn mới; giao diện và công thức giữ nguyên.

## Khi có tài khoản Shopee Open Platform

1. Sao chép `.env.example` thành `.env.local`, điền `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`.
2. Viết phần lấy đơn và quảng cáo trong `src/lib/shopee/open-platform.ts` (đang để trống, ghi rõ việc cần làm).
3. Đặt `SHOPEE_MODE=sandbox` để thử, chạy ổn rồi đổi `live`.

Partner Key chỉ nằm trên máy chủ, không bao giờ gửi xuống trình duyệt.

## Nối Supabase

1. Tạo project ở [supabase.com](https://supabase.com).
2. Mở SQL Editor, chạy file `supabase/migrations/0001_init.sql`.
3. Điền `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` và `CRON_SECRET` vào `.env.local`.
4. Thử đồng bộ: `curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/sync`

Bộ hẹn giờ gọi `/api/sync` 15–30 phút một lần, và mỗi đêm 1h gọi `/api/sync?days=7` để đối soát. Chọn nơi chạy hẹn giờ khi chọn nơi đưa web lên mạng.

## Bản dùng thử (artifact)

Gói toàn bộ giao diện thành một file HTML để bấm thử mà không cần chạy máy chủ:

```bash
npm run build && npm start          # app ở http://localhost:3000
npm run preview:build               # tạo preview/index.html (cần Playwright)
```

## Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | chạy thử trên máy |
| `npm test` | chạy kiểm thử công thức |
| `npm run lint` | kiểm tra lỗi code |
| `npm run build` | đóng gói bản chạy thật |
