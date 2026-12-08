# Robot WellNex (kết nối Shopee bằng tài khoản)

Robot chạy liên tục trên một máy chủ thuê ở Việt Nam (Ubuntu 22.04/24.04, 2 GB RAM là đủ).
Nó đọc việc cần làm từ Supabase, đăng nhập Kênh Người Bán bằng trình duyệt tự động và chỉ đọc số.

## Biến môi trường (file `.env` ở thư mục gốc repo trên máy chủ)

```
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
WELLNEX_SECRET_KEY=...   # giống hệt giá trị đặt ở Vercel
```

Ở Vercel cần thêm `WELLNEX_SECRET_KEY` (và `SHOPEE_MODE=robot` khi robot đã lấy được số thật).
Tạo chìa khoá: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
Trước đó chạy `supabase/migrations/0005_shopee_login.sql` trong Supabase.

## Cài trên máy chủ

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs git
git clone https://github.com/quyenminhnexts-blip/ecom_shopee_web.git wellnex && cd wellnex
npm ci && npx playwright install --with-deps chromium
nano .env          # dán 3 biến ở trên
npm run robot      # chạy thử, thấy "Robot WellNex bắt đầu chạy" là được (Ctrl+C để dừng)
```

Cho robot tự chạy lại khi máy khởi động (systemd):

```bash
sudo tee /etc/systemd/system/wellnex-robot.service >/dev/null <<UNIT
[Unit]
Description=Robot WellNex
After=network-online.target
[Service]
WorkingDirectory=$PWD
ExecStart=$(which npm) run robot
Restart=always
RestartSec=30
User=$USER
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl enable --now wellnex-robot
journalctl -u wellnex-robot -f   # xem robot đang làm gì
```

## Trạng thái hiện tại

- Xong: lưu tài khoản (khoá mã), đăng nhập, hỏi mã xác minh qua app, xác nhận qua email/app, giữ phiên, báo "Mất kết nối", nghỉ 5 phút khi lỗi.
- Đang hiệu chỉnh: phần đọc đơn hàng và quảng cáo. Sau lần đăng nhập thật đầu tiên, robot ghi hình dạng dữ liệu
  (không có giá trị thật) vào `worker/may-hoc/`. Dựa vào đó viết bộ đọc số rồi ghi vào Supabase bằng `syncShop()`.
- Các ô nhập trên trang đăng nhập Shopee (`worker/seller-centre.ts`) đoán theo cấu trúc thường gặp, cần kiểm tra ở lần chạy thật.
