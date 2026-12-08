import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seal } from "./secret-box";
import { ROBOT_ONLINE_MS, type LoginStatus, type LoginView } from "./status";

/**
 * Đọc/ghi bảng shopee_logins. Dùng chung cho app (Vercel) và robot.
 * Hàm nào trả ra ngoài cho giao diện thì không bao giờ có mật khẩu, mã hay phiên.
 */

const TABLE = "shopee_logins";
export const LOGIN_ID = "main";

type Row = {
  username: string;
  password_enc: string;
  session_enc: string | null;
  status: LoginStatus;
  status_note: string | null;
  otp_hint: string | null;
  otp_enc: string | null;
  otp_requested_at: string | null;
  shop_id: string | null;
  shop_name: string | null;
  last_sync_at: string | null;
  robot_seen_at: string | null;
  sync_requested_at: string | null;
};

async function getRow(db: SupabaseClient, id = LOGIN_ID): Promise<Row | null> {
  const { data, error } = await db.from(TABLE).select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Row | null;
}

async function update(db: SupabaseClient, patch: Partial<Row>, id = LOGIN_ID) {
  const { error } = await db.from(TABLE).update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

// ───────────── Phía app (màn Kết nối) ─────────────

export function toView(row: Row | null, now = new Date()): LoginView {
  if (!row) return { status: "chua_ket_noi", username: null, note: null, otpHint: null, shopName: null, lastSyncAt: null, robotOnline: false, syncRequested: false };
  return {
    status: row.status,
    username: maskUsername(row.username),
    note: row.status_note,
    otpHint: row.otp_hint,
    shopName: row.shop_name,
    lastSyncAt: row.last_sync_at,
    robotOnline: !!row.robot_seen_at && now.getTime() - new Date(row.robot_seen_at).getTime() < ROBOT_ONLINE_MS,
    syncRequested: !!row.sync_requested_at,
  };
}

export async function getLoginView(db: SupabaseClient, now = new Date()): Promise<LoginView> {
  return toView(await getRow(db), now);
}

/** Che bớt tên đăng nhập khi hiện lên màn hình: "landtex.store" → "lan•••ore". */
export function maskUsername(u: string): string {
  if (u.length <= 4) return `${u[0] ?? ""}•••`;
  return `${u.slice(0, 3)}•••${u.slice(-3)}`;
}

/** Lưu (hoặc thay) tài khoản. Xoá phiên cũ để robot đăng nhập lại bằng mật khẩu mới. */
export async function saveCredentials(db: SupabaseClient, key: Buffer, username: string, password: string) {
  const { error } = await db.from(TABLE).upsert({
    id: LOGIN_ID,
    username: username.trim(),
    password_enc: seal(key, password),
    session_enc: null,
    status: "cho_robot",
    status_note: null,
    otp_hint: null,
    otp_enc: null,
    otp_requested_at: null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** Chủ shop nhập mã xác minh Shopee vừa gửi. Chỉ nhận khi robot đang chờ mã. */
export async function submitOtp(db: SupabaseClient, key: Buffer, code: string): Promise<boolean> {
  const row = await getRow(db);
  if (!row || row.status !== "cho_ma") return false;
  await update(db, { otp_enc: seal(key, code.trim()), status: "da_nhap_ma", status_note: null });
  return true;
}

export async function requestSync(db: SupabaseClient, now = new Date()) {
  await update(db, { sync_requested_at: now.toISOString() });
}

/** Ngắt kết nối: xoá hẳn tài khoản, mật khẩu và phiên. */
export async function disconnect(db: SupabaseClient) {
  const { error } = await db.from(TABLE).delete().eq("id", LOGIN_ID);
  if (error) throw error;
}

// ───────────── Phía robot ─────────────

export interface RobotJob {
  status: LoginStatus;
  username: string;
  password: string;
  session: string | null;
  otp: string | null;
  otpRequestedAt: Date | null;
  lastSyncAt: Date | null;
  syncRequested: boolean;
}

/** Robot ghé: báo còn sống và đọc việc cần làm (đã mở khoá). Null nếu chủ shop chưa nhập tài khoản. */
export async function robotCheckIn(db: SupabaseClient, key: Buffer, now = new Date()): Promise<RobotJob | null> {
  const row = await getRow(db);
  if (!row) return null;
  await update(db, { robot_seen_at: now.toISOString() });
  return {
    status: row.status,
    username: row.username,
    password: open(key, row.password_enc),
    session: row.session_enc ? open(key, row.session_enc) : null,
    otp: row.otp_enc ? open(key, row.otp_enc) : null,
    otpRequestedAt: row.otp_requested_at ? new Date(row.otp_requested_at) : null,
    lastSyncAt: row.last_sync_at ? new Date(row.last_sync_at) : null,
    syncRequested: !!row.sync_requested_at,
  };
}

export async function robotSetStatus(db: SupabaseClient, status: LoginStatus, note: string | null = null) {
  await update(db, { status, status_note: note });
}

export async function robotAskOtp(db: SupabaseClient, hint: string | null, now = new Date()) {
  await update(db, { status: "cho_ma", status_note: null, otp_hint: hint, otp_enc: null, otp_requested_at: now.toISOString() });
}

/** Mã đã dùng (đúng hay sai) thì xoá ngay. */
export async function robotClearOtp(db: SupabaseClient) {
  await update(db, { otp_enc: null, otp_requested_at: null, otp_hint: null });
}

export async function robotSaveSession(db: SupabaseClient, key: Buffer, session: string, shop?: { id: string; name: string }) {
  await update(db, {
    session_enc: seal(key, session),
    status: "da_ket_noi",
    status_note: null,
    ...(shop ? { shop_id: shop.id, shop_name: shop.name } : {}),
  });
}

/** Phiên hết hạn hoặc mật khẩu sai: xoá phiên, báo chủ shop. */
export async function robotLostConnection(db: SupabaseClient, note: string) {
  await update(db, { status: "mat_ket_noi", status_note: note, session_enc: null, otp_enc: null });
}

export async function robotSynced(db: SupabaseClient, now = new Date()) {
  await update(db, { last_sync_at: now.toISOString(), sync_requested_at: null });
}

/** Mã và tên shop robot đã đọc được khi đăng nhập; null nếu chưa có. */
export async function robotGetShop(db: SupabaseClient): Promise<{ id: string; name: string } | null> {
  const row = await getRow(db);
  return row?.shop_id ? { id: row.shop_id, name: row.shop_name ?? `Shop ${row.shop_id}` } : null;
}
