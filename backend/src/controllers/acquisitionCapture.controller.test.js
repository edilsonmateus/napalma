import { describe, expect, it } from "vitest";
import { nextWeekendRange } from "./acquisitionCapture.controller.js";
import { acquisitionCapturePeriodSchema, acquisitionCaptureRange, isAcquisitionWeekend, splitAcquisitionRangeByMonth } from "../services/acquisitionCapturePeriod.service.js";

describe("manual garimpo period", () => {
  it("uses the current weekend on Friday through Sunday in São Paulo", () => {
    expect(nextWeekendRange(new Date("2026-11-08T15:00:00Z"))).toEqual({ fromDate: "2026-11-06", toDate: "2026-11-08" });
    expect(nextWeekendRange(new Date("2026-11-09T03:00:00Z"))).toEqual({ fromDate: "2026-11-13", toDate: "2026-11-15" });
    expect(nextWeekendRange(new Date("2026-11-13T15:00:00Z"))).toEqual({ fromDate: "2026-11-13", toDate: "2026-11-15" });
  });
});

describe("Acquisition capture periods", () => {
  it.each([
    ["7", "2027-01-01"],
    ["15", "2027-01-09"],
    ["30", "2027-01-24"]
  ])("counts today in the %s day window using São Paulo time", (preset, toDate) => {
    expect(acquisitionCaptureRange({ preset }, new Date("2026-12-27T02:59:00Z"))).toEqual({ fromDate: "2026-12-26", toDate });
  });

  it("rejects invalid, inverted or overlong custom periods", () => {
    for (const toDate of ["2027-02-29", "2026-12-25", "2027-03-26"]) {
      expect(acquisitionCapturePeriodSchema.safeParse({ preset: "custom", fromDate: "2026-12-26", toDate }).success).toBe(false);
    }
    expect(acquisitionCapturePeriodSchema.safeParse({ preset: "custom", fromDate: "2026-12-26", toDate: "2027-03-25" }).success).toBe(true);
  });

  it("splits coverage by calendar month across the end of the year", () => {
    expect(splitAcquisitionRangeByMonth({ fromDate: "2026-12-26", toDate: "2027-01-09" })).toEqual([
      { year: 2026, month: 12, fromDate: "2026-12-26", toDate: "2026-12-31" },
      { year: 2027, month: 1, fromDate: "2027-01-01", toDate: "2027-01-09" }
    ]);
  });

  it("keeps Friday through Sunday in weekend results", () => {
    expect(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"].filter(isAcquisitionWeekend))
      .toEqual(["2026-12-25", "2026-12-26", "2026-12-27"]);
  });
});
