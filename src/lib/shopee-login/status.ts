/**
 * Trạng thái kết nối Shopee bằng tài khoản, dùng chung cho app, API và robot.
 * Không chứa gì bí mật, nên dùng được cả ở giao diện.
 */
export type LoginStatus =
  | "chua_ket_noi" // chưa nhập tài khoản
  | "cho_robot" // đã lưu tài khoản, chờ robot đăng nhập
  | "dang_dang_nhap" // robot đang đăng nhập
  | "cho_ma" // Shopee gửi mã xác minh, chờ chủ shop nhập
  | "da_nhap_ma" // chủ shop đã nhập mã, robot đang điền
  | "cho_email" // Shopee bắt bấm link xác nhận trong email/Zalo
  | "da_ket_noi"
  | "mat_ket_noi";

export interface LoginView {
  status: LoginStatus;
  username: string | null;
  note: string | null;
  otpHint: string | null;
  shopName: string | null;
  lastSyncAt: string | null;
  /** Robot có ghé trong 3 phút gần đây không. */
  robotOnline: boolean;
  syncRequested: boolean;
}

export const STATUS_LABEL: Record<LoginStatus, string> = {
  chua_ket_noi: "Chưa kết nối",
  cho_robot: "Đang chờ robot",
  dang_dang_nhap: "Đang đăng nhập",
  cho_ma: "Cần nhập mã xác minh",
  da_nhap_ma: "Đang xác minh",
  cho_email: "Cần xác nhận trên điện thoại",
  da_ket_noi: "Đã kết nối",
  mat_ket_noi: "Mất kết nối",
};

/** Màu nhãn: xanh khi ổn, vàng khi đang chờ, đỏ khi cần chủ shop xử lý. */
export function statusTone(s: LoginStatus): "t-ok" | "t-warn" | "t-bad" {
  if (s === "da_ket_noi") return "t-ok";
  if (s === "mat_ket_noi" || s === "cho_ma" || s === "cho_email") return "t-bad";
  return "t-warn";
}

/** Những trạng thái mà robot đang làm việc, màn hình nên tự làm mới. */
export const BUSY: LoginStatus[] = ["cho_robot", "dang_dang_nhap", "da_nhap_ma", "cho_ma", "cho_email"];

export const ROBOT_ONLINE_MS = 3 * 60_000;
/** Mã xác minh của Shopee thường hết hạn sau vài phút. */
export const OTP_TIMEOUT_MS = 10 * 60_000;

export function isOtp(s: unknown): s is string {
  return typeof s === "string" && /^\d{4,8}$/.test(s.trim());
}
