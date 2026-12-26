import { describe, expect, it } from "vitest";
import { assessAcquisitionProfilePreparation } from "./acquisitionProfilePreparation.service.js";
import { acquisitionVenueIdentityDigest } from "./acquisitionVenueIdentityVerification.service.js";

const baseLead = {
  id: "lead-1", venueName: "Casa X", city: "São Paulo", address: "Rua X, 12", addressNumber: "12",
  neighborhood: "Centro", region: "Centro", websiteUrl: "https://casax.example/", convertedVenueId: null,
  eventCandidates: [{
    id: "candidate-1", startTime: "20:00", endTime: null,
    editorialResult: { decision: "eligible", manualReview: { decision: "eligible" } },
    dedupeResult: { decision: "no_match" }, normalizedPayload: { venueId: null },
    evidences: [{ sourceUrl: "https://casax.example/agenda", source: { type: "official_agenda", eligibilityStatus: "eligible", blockedByAdmin: false } }]
  }]
};
const lead = { ...baseLead, identityVerifications: [{ identityDigest: acquisitionVenueIdentityDigest(baseLead), sourceUrl: "https://casax.example/agenda", verifiedAt: new Date(), source: { leadId: "lead-1", type: "official_agenda", url: "https://casax.example/agenda", eligibilityStatus: "eligible", blockedByAdmin: false, reviewedAt: new Date(), eligibilityNote: "Fonte revisada" } }] };

describe("garimpeiro draft profile preparation", () => {
  it("accepts a reviewed candidate, complete identity and no catalog match", () => {
    const result = assessAcquisitionProfilePreparation(lead, [lead], []);
    expect(result).toMatchObject({ ready: true, reasons: [], slug: "casa-x", address: "Rua X, 12", supportingCandidateIds: ["candidate-1"] });
  });
  it("never links over an existing official venue", () => {
    const result = assessAcquisitionProfilePreparation(lead, [lead], [{ id: "venue-1", slug: "casa-x", name: "Casa X", city: "São Paulo", address: "Rua X, 12" }]);
    expect(result.reasons).toContain("catalog_identity_conflict");
  });
  it("blocks a duplicate lead and an unreviewed candidate", () => {
    const other = { id: "lead-2", city: "São Paulo", address: "Rua X, 12", addressNumber: "12", websiteUrl: "https://casax.example" };
    const unreviewed = { ...lead, eventCandidates: [{ ...lead.eventCandidates[0], editorialResult: { decision: "eligible" } }] };
    expect(assessAcquisitionProfilePreparation(unreviewed, [lead, other], []).reasons).toEqual(expect.arrayContaining(["acquisition_identity_conflict", "no_reviewed_candidate_with_official_evidence"]));
  });
  it("blocks incomplete venue address even with a reviewed event", () => {
    expect(assessAcquisitionProfilePreparation({ ...lead, addressNumber: null, address: "Rua X" }, [lead], []).reasons).toContain("venue_identity_incomplete");
  });
});
