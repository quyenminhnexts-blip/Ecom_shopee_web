/** Thông báo mẫu cho chuông. Bản thật sinh từ số liệu đồng bộ (mất kết nối, ví quảng cáo, đề nghị, hàng hoàn…). */
export interface Notice {
  id: string;
  level: "Gấp" | "Nên xem";
  title: string;
  body: string;
  href: string;
  action: boolean;
}

export const NOTICES: Notice[] = [
  { id: "n1", level: "Gấp", title: "Đề nghị tăng ngân sách chờ duyệt", body: "“Tự động chọn sản phẩm (cấp shop)” sắp hết ngân sách mà ROAS chưa đạt.", href: "/quang-cao-tu-dong", action: true },
  { id: "n2", level: "Gấp", title: "Kiện hoàn sắp hết hạn khiếu nại", body: "Kiện 261127KQ2BC7XA còn 2 ngày. Quá hạn Shopee coi như shop đã nhận đủ.", href: "/hang-hoan", action: true },
  { id: "n3", level: "Nên xem", title: "Tài khoản quảng cáo sắp hết tiền", body: "Còn 350.000đ, đủ chạy khoảng 1 ngày với mức tiêu hiện tại.", href: "/", action: true },
  { id: "n4", level: "Nên xem", title: "Flash Sale 19:00 – 21:00 có phân loại sai giá", body: "6/7 phân loại đặt đúng giá. Mở Flash Sale để xem phân loại bị từ chối.", href: "/flash-sale", action: false },
  { id: "n5", level: "Nên xem", title: "Đồng bộ đêm qua đã xong", body: "Hàng hoàn, hiệu quả hoạt động và số 30 ngày đã cập nhật lúc 01:14.", href: "/phan-tich", action: false },
];
