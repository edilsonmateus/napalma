import { describe, expect, it } from "vitest";
import { acquisitionCurationView } from "./acquisitionCurationView.service.js";

describe("acquisition curation filters", () => {
  it("keeps withdrawn and blocked events in their publication history", () => {
    const candidate = { publishedEvent: { status: "draft" }, withdrawnAt: new Date(), reimportBlockedAt: new Date() };
    expect(acquisitionCurationView(candidate, { reasons: ["event_start_passed"] })).toBe("automated");
  });

  it("distinguishes a routine editorial review from a source or editorial conflict", () => {
    const pending = { editorialResult: { decision: "uncertain", reason: "semantic_confirmation_missing" } };
    expect(acquisitionCurationView(pending, { reasons: ["editorial_unconfirmed"] })).toBe("new");
    expect(acquisitionCurationView(pending, { reasons: ["editorial_unconfirmed", "source_ineligible"] })).toBe("exceptions");
    const conflicting = { editorialResult: { decision: "uncertain", reason: "conflicting_genres" } };
    expect(acquisitionCurationView(conflicting, { reasons: ["editorial_unconfirmed"] })).toBe("exceptions");
  });
});
