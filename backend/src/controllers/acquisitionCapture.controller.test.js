import { describe, expect, it } from "vitest";
import { nextWeekendRange } from "./acquisitionCapture.controller.js";

describe("manual garimpo period", () => {
  it("uses the current weekend on Friday through Sunday in São Paulo", () => {
    expect(nextWeekendRange(new Date("2026-11-08T15:00:00Z"))).toEqual({ fromDate: "2026-11-06", toDate: "2026-11-08" });
    expect(nextWeekendRange(new Date("2026-11-09T03:00:00Z"))).toEqual({ fromDate: "2026-11-13", toDate: "2026-11-15" });
    expect(nextWeekendRange(new Date("2026-11-13T15:00:00Z"))).toEqual({ fromDate: "2026-11-13", toDate: "2026-11-15" });
  });
});
