import { MOCK_RETURNS } from "@/lib/mock/returns";
import { ReturnsBoard } from "./returns-board";

export const metadata = { title: "Hàng hoàn — ShopOps" };

export default function HangHoanPage() {
  return (
    <>
      <div className="note">Màn này đang dùng dữ liệu mẫu. Bấm thử: lọc, tick kiện, xác nhận. Thay đổi chưa được lưu.</div>
      <div className="top">
        <div>
          <h1>Hàng hoàn</h1>
          <div className="mut sm">Kiện giao không thành công, huỷ khi đang giao và hàng khách trả trong 30 ngày · đọc lại mỗi đêm lúc 1h</div>
        </div>
      </div>
      {/* data-island: chỗ gắn phần bấm được trong bản dùng thử (scripts/preview) */}
      <div data-island="returns">
        <ReturnsBoard initial={MOCK_RETURNS} />
      </div>
    </>
  );
}
