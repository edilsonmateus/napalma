import { describe, expect, it } from "vitest";
import { assessCandidateReadiness, hasCandidateStartPassed } from "./acquisitionCandidateReadiness.service.js";
import { acquisitionVenueIdentityDigest } from "./acquisitionVenueIdentityVerification.service.js";

const baseLead = { id: "lead-1", venueName: "Casa X", city: "São Paulo", address: "Rua X, 12", neighborhood: "Centro", websiteUrl: "https://casax.example/", convertedVenueId: "venue-1", convertedVenue: { name: "Casa X", city: "São Paulo", address: "R. X, 12 - Centro", managerUserId: null, _count: { managerAccesses: 0 } } };
const lead = { ...baseLead, identityVerifications: [{ identityDigest: acquisitionVenueIdentityDigest(baseLead), sourceUrl: "https://casax.example/agenda", verifiedAt: new Date(), source: { leadId: "lead-1", type: "official_agenda", url: "https://casax.example/agenda", eligibilityStatus: "eligible", blockedByAdmin: false, reviewedAt: new Date(), eligibilityNote: "Fonte revisada" } }] };
const candidate = { startTime: "20:00", endTime: "23:00", editorialResult: { decision: "eligible" }, dedupeResult: { decision: "no_match" }, normalizedPayload: { venueId: "venue-1" }, evidences: [{ sourceUrl: "https://www.casax.example/agenda", source: { type: "official_agenda", eligibilityStatus: "eligible", blockedByAdmin: false } }] };

describe("candidate publication readiness", () => {
  it("accepts only a fully supported candidate", () => {
    expect(assessCandidateReadiness(candidate, lead)).toEqual({ readyForPublication: true, reasons: [] });
  });
  it("blocks ambiguous editorial, duplicate and incomplete venue even without a start time", () => {
    const result = assessCandidateReadiness({ ...candidate, startTime: null, endTime: null, editorialResult: { decision: "uncertain" }, dedupeResult: { decision: "needs_review" } }, { ...lead, address: null, convertedVenueId: null });
    expect(result.readyForPublication).toBe(false);
    expect(result.reasons).toEqual(expect.arrayContaining(["editorial_unconfirmed", "dedupe_unconfirmed", "venue_identity_incomplete", "venue_profile_missing", "venue_id_mismatch"]));
  });
  it("accepts a date-only candidate until the end of its São Paulo day", () => {
    const dateOnly = { ...candidate, eventDate: "2026-11-14", startTime: null, endTime: null };
    const observedAt = new Date("2026-11-15T02:59:59Z");
    const verifiedLead = { ...lead, identityVerifications: [{ ...lead.identityVerifications[0], verifiedAt: observedAt }] };
    expect(assessCandidateReadiness(dateOnly, verifiedLead, [], observedAt)).toEqual({ readyForPublication: true, reasons: [] });
    expect(hasCandidateStartPassed(dateOnly.eventDate, null, new Date("2026-11-15T03:00:00Z"))).toBe(true);
  });
  it("allows publication when the end is unknown or its date is ambiguous", () => {
    expect(assessCandidateReadiness({ ...candidate, endTime: null }, lead).readyForPublication).toBe(true);
    expect(assessCandidateReadiness({ ...candidate, endTime: "02:00" }, lead).readyForPublication).toBe(true);
  });
  it("blocks claimed houses and a source that became ineligible", () => {
    const result = assessCandidateReadiness({ ...candidate, evidences: [{ source: { eligibilityStatus: "ineligible", blockedByAdmin: true } }] }, { ...lead, convertedVenue: { ...lead.convertedVenue, managerUserId: "owner", _count: { managerAccesses: 1 } } });
    expect(result.reasons).toEqual(expect.arrayContaining(["venue_claimed", "source_ineligible"]));
  });
  it("blocks a linked profile with a different name or address", () => {
    const result = assessCandidateReadiness(candidate, { ...lead, convertedVenue: { ...lead.convertedVenue, address: "Rua Y, 12" } });
    expect(result.reasons).toContain("venue_identity_mismatch");
  });
  it("does not trust a ticketing or unrelated domain as proof of the house identity", () => {
    expect(assessCandidateReadiness({ ...candidate, evidences: [{ sourceUrl: "https://tickets.example/evento", source: { type: "ticket_page", eligibilityStatus: "eligible", blockedByAdmin: false } }] }, lead).reasons).toContain("venue_official_domain_unverified");
    expect(assessCandidateReadiness(candidate, { ...lead, websiteUrl: "https://outracasa.example" }).reasons).toContain("venue_official_domain_unverified");
  });
  it("blocks a candidate when another acquisition lead shares its identity", () => {
    expect(assessCandidateReadiness(candidate, lead, ["duplicate-lead"]).reasons).toContain("venue_identity_conflict");
  });
  it("blocks a missing or stale venue identity verification", () => {
    expect(assessCandidateReadiness(candidate, { ...lead, identityVerifications: [] }).reasons).toContain("venue_identity_unverified");
    expect(assessCandidateReadiness(candidate, { ...lead, address: "Rua Y, 12" }).reasons).toContain("venue_identity_unverified");
  });
  it("does not treat missing deduplication as a clean result", () => {
    expect(assessCandidateReadiness({ ...candidate, dedupeResult: null }, lead).reasons).toContain("dedupe_unconfirmed");
  });
  it("routes a past event to review using São Paulo time", () => {
    const result = assessCandidateReadiness({ ...candidate, eventDate: "2026-11-14", startTime: "22:00", endTime: null }, lead, [], new Date("2026-11-15T01:01:00Z"));
    expect(result.reasons).toContain("event_start_passed");
  });
  it("matches a linked venue on a street whose name contains a number", () => {
    const numbered = { ...lead, address: "Rua 25 de Março, 340", addressNumber: "340", convertedVenue: { ...lead.convertedVenue, address: "R. 25 de Março, 340 - Centro" } };
    expect(assessCandidateReadiness(candidate, numbered).reasons).not.toContain("venue_identity_mismatch");
  });
  it("matches a lead whose street and number are stored separately", () => {
    const splitAddress = { ...lead, address: "Rua X", addressNumber: "12" };
    const verified = { ...splitAddress, identityVerifications: [{ ...lead.identityVerifications[0], identityDigest: acquisitionVenueIdentityDigest(splitAddress) }] };
    expect(assessCandidateReadiness(candidate, verified)).toEqual({ readyForPublication: true, reasons: [] });
  });
});
