import { describe, expect, it } from "vitest";
import {
  bookingSearchFilter,
  cleanSearch,
  displayBookingStatus,
  istDayStart,
  readPage,
  readStatusFilter,
} from "@/features/admin/dashboard-model";

describe("admin dashboard helpers", () => {
  it("keeps only characters that are safe inside a database filter", () => {
    expect(cleanSearch("  SST-AB12CD34 ")).toBe("SST-AB12CD34");
    expect(cleanSearch("asha@example.com")).toBe("asha@example.com");
    expect(cleanSearch("+91 93239 23183")).toBe("+91 93239 23183");
    expect(cleanSearch("आशा पाटील")).toBe("आशा पाटील");
    // Commas, brackets, quotes and wildcards could change the filter; they are removed.
    expect(cleanSearch('a,status.eq.CONFIRMED)"*%')).toBe("a status.eq.CONFIRMED");
    expect(cleanSearch("x")).toBeNull();
    expect(cleanSearch(undefined)).toBeNull();
    expect(cleanSearch("y".repeat(200))?.length).toBe(80);
  });

  it("searches reference, name, email and phone", () => {
    expect(bookingSearchFilter("asha")).toBe(
      'booking_code.ilike."%asha%",full_name.ilike."%asha%",email.ilike."%asha%",mobile_number.ilike."%asha%"',
    );
  });

  it("counts days from midnight India time", () => {
    // 00:10 IST on 3 Dec = 18:40 UTC on 2 Dec; the day starts at 18:30 UTC.
    expect(istDayStart(new Date("2026-12-02T18:40:00.000Z")).toISOString()).toBe("2026-12-02T18:30:00.000Z");
    // 23:50 IST on 2 Dec still belongs to 2 Dec.
    expect(istDayStart(new Date("2026-12-02T18:20:00.000Z")).toISOString()).toBe("2026-12-01T18:30:00.000Z");
    expect(istDayStart(new Date("2026-12-02T18:40:00.000Z"), 6).toISOString()).toBe("2026-11-26T18:30:00.000Z");
  });

  it("shows an unpaid booking whose hold has run out as lapsed", () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    expect(displayBookingStatus("PENDING_PAYMENT", "2026-12-03T09:59:00.000Z", now)).toBe("HOLD_LAPSED");
    expect(displayBookingStatus("PENDING_PAYMENT", "2026-12-03T10:05:00.000Z", now)).toBe("PENDING_PAYMENT");
    expect(displayBookingStatus("CONFIRMED", null, now)).toBe("CONFIRMED");
  });

  it("accepts only known filters and sensible page numbers", () => {
    expect(readStatusFilter("CONFIRMED")).toBe("CONFIRMED");
    expect(readStatusFilter("confirmed); drop")).toBeNull();
    expect(readPage("3")).toBe(3);
    expect(readPage("-1")).toBe(1);
    expect(readPage("abc")).toBe(1);
    expect(readPage(undefined)).toBe(1);
  });
});
