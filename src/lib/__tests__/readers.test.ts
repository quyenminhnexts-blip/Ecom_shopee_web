import { describe, expect, it } from "vitest";
import { dateFromOrderSn, mapStatus, parseAds, parseCampaignAds, parseOrderDetail, parseOrders, toDate, toDong } from "../../../worker/readers";

const card = (sn: string, total: number, extra: object = {}) => ({
  order_card: {
    card_header: { order_sn: sn, buyer_info: { user_id: 7, username: "x" } },
    item_info_group: { item_info_list: [{ item_list: [{ name: "Gối", amount: 2 }, { name: "Ga", amount: 1 }] }] },
    payment_info: { total_price: total },
    status_info: { status: "completed" },
    ...extra,
  },
});

describe("đọc đơn hàng", () => {
  it("đổi tiền gốc ra đồng, chia giá theo số lượng, bỏ đơn trùng", () => {
    const r = parseOrders([
      { path: "/api/v3/order/get_order_list_card_list", body: { data: { card_list: [card("A1", 30_000_000_000, { create_time: 1_765_000_000 }), card("A1", 1)] } } },
      { path: "/api/v3/order/get_order_list_card_list", body: { data: { card_list: [card("B2", 12_900_000_000)] } } },
    ]);
    expect(r.orders.map((o) => o.orderSn)).toEqual(["A1", "B2"]);
    expect(r.orders[0].totalAmount).toBe(300_000);
    expect(r.orders[0].items.map((i) => [i.quantity, i.price])).toEqual([[2, 100_000], [1, 100_000]]);
    expect(r.orders[0].createdAt.getTime()).toBe(1_765_000_000_000);
    expect(r.withoutTime).toBe(1); // B2 không có giờ và mã đơn không có ngày hợp lệ
    expect(r.rawTotalSum).toBe(42_900_000_000);
  });

  it("đọc đơn nhiều kiện và báo trạng thái lạ", () => {
    const pkg = { order_card: undefined, package_level_order_card: { card_header: { order_sn: "C3" }, package_list: [{ payment_info: { total_price: 5_000_000_000 }, status_info: { status: "???" } }] } };
    const r = parseOrders([{ path: "/x/get_order_list_card_list", body: { data: { card_list: [pkg] } } }]);
    expect(r.orders[0].totalAmount).toBe(50_000);
    expect(r.unknownStatuses).toEqual(["???"]);
  });

  it("nhận trạng thái chữ", () => {
    expect(mapStatus("Cancelled")).toBe("CANCELLED");
    expect(mapStatus("TO_RETURN")).toBe("TO_RETURN");
    expect(mapStatus("")).toBeNull();
    expect(mapStatus("Đã nhận được hàng")).toBe("COMPLETED");
    expect(toDong(12_900_000_000)).toBe(129_000);
    expect(toDate(1_765_000_000_000)?.getTime()).toBe(1_765_000_000_000);
  });
});

describe("đọc quảng cáo", () => {
  it("gộp theo ngày giờ Việt Nam và đổi tiền", () => {
    const d = (h: number) => Date.UTC(2026, 11, 7, h) / 1000; // 07/12 theo UTC
    const r = parseAds([
      {
        path: "/api/pas/v1/report/get_time_graph/",
        body: { data: { report_by_time: [
          { key: d(1), metrics: { cost: 1_000_000_000, broad_gmv: 5_000_000_000, broad_order: 2, impression: 10, click: 1 } },
          { key: d(2), metrics: { cost: 500_000_000, broad_gmv: 0, broad_order: 0, impression: 5, click: 0 } },
        ] } },
      },
    ]);
    expect(r.ads).toHaveLength(1);
    expect(r.ads[0]).toMatchObject({ date: "2026-12-07", expense: 15_000, gmv: 50_000, orders: 2, impressions: 15, clicks: 1 });
  });
});

describe("ngày từ mã đơn", () => {
  it("lấy YYMMDD đầu mã, giờ 12:00 Việt Nam", () => {
    expect(dateFromOrderSn("261208ABCD12")?.toISOString()).toBe("2026-12-08T05:00:00.000Z");
    expect(dateFromOrderSn("A1")).toBeUndefined();
    expect(dateFromOrderSn("261340XYZ")).toBeUndefined();
  });
});

describe("mapStatus đã giao cho ĐVVC", () => {
  it("không tính là hoàn thành", () => {
    expect(mapStatus("Đã giao cho ĐVVC")).toBe("SHIPPED");
    expect(mapStatus("Đã giao")).toBe("COMPLETED");
  });
});

describe("chi tiết đơn và quảng cáo theo chiến dịch", () => {
  it("đọc giờ đặt, lý do huỷ và giá món", () => {
    const d = parseOrderDetail({ data: { order_sn: "A1", create_time: 1796662800, cancel_reason_ext: "Đổi ý", order_items: [{ amount: 2, order_price: "12900000000", product: { name: "Gối" } }] } });
    expect(d?.createdAt?.toISOString()).toBe("2026-12-07T17:00:00.000Z");
    expect(d?.cancelReason).toBe("Đổi ý");
    expect(d?.items[0]).toEqual({ name: "Gối", quantity: 2, price: 129000 });
  });
  it("chia quảng cáo theo chiến dịch cho khung đúng 1 ngày, bỏ khung nhiều ngày", () => {
    const body = { data: [{ key: "7", metrics: { cost: 5_000_000, impression: 10, click: 2, broad_order: 1, broad_gmv: 10_000_000 } }] };
    const ads = parseCampaignAds([
      { path: "/api/pas/v1/report/get/", body, req: JSON.stringify({ start_time: 1796662800, end_time: 1796749199 }) },
      { path: "/api/pas/v1/report/get/", body, req: JSON.stringify({ start_time: 1796576400, end_time: 1796749199 }) },
    ]);
    expect(ads).toHaveLength(1);
    expect(ads[0]).toMatchObject({ campaignId: "7", date: "2026-12-08", expense: 50, gmv: 100 });
  });
});
