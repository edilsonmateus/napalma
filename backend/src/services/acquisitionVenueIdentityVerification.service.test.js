import { describe, expect, it } from "vitest";
import { acquisitionVenueIdentityDigest, hasCurrentVenueIdentityVerification, matchVenueIdentityInHtml, sourceCanVerifyVenueIdentity } from "./acquisitionVenueIdentityVerification.service.js";

const lead = { id: "lead-1", venueName: "Casa X", address: "Rua X", addressNumber: "12", neighborhood: "Centro", city: "São Paulo", websiteUrl: "https://casax.example" };
const source = { id: "source-1", leadId: lead.id, type: "official_agenda", url: "https://www.casax.example/agenda", eligibilityStatus: "eligible", blockedByAdmin: false, reviewedAt: new Date(), eligibilityNote: "Fonte revisada" };

describe("official venue identity verification", () => {
  it("requires name and complete address together on the reviewed official page", () => {
    const html = "<html><body><h1>Casa X</h1><p>Endereço: Rua X, 12 Centro São Paulo</p></body></html>";
    expect(matchVenueIdentityInHtml(lead, html)).toMatchObject({ matched: true, reasons: [] });
    expect(matchVenueIdentityInHtml(lead, html.replace("Rua X, 12", "Rua Y, 12")).reasons).toContain("official_address_missing");
    expect(matchVenueIdentityInHtml(lead, html.replace("Rua X, 12", "Rua X, 123")).reasons).toContain("official_address_missing");
    expect(matchVenueIdentityInHtml(lead, html.replace("Centro", "Bela Vista")).reasons).toContain("official_neighborhood_missing");
  });
  it("rejects a third-party, blocked or pending source", () => {
    expect(sourceCanVerifyVenueIdentity(lead, source)).toBe(true);
    expect(sourceCanVerifyVenueIdentity(lead, { ...source, type: "aggregator" })).toBe(false);
    expect(sourceCanVerifyVenueIdentity(lead, { ...source, blockedByAdmin: true })).toBe(false);
    expect(sourceCanVerifyVenueIdentity(lead, { ...source, reviewedAt: null })).toBe(false);
    expect(sourceCanVerifyVenueIdentity(lead, { ...source, url: "https://other.example/agenda" })).toBe(false);
  });
  it("expires after seven days and invalidates on source or lead edits", () => {
    const verification = { identityDigest: acquisitionVenueIdentityDigest(lead), sourceUrl: source.url, source, verifiedAt: new Date("2026-11-08T12:00:00Z") };
    expect(hasCurrentVenueIdentityVerification({ ...lead, identityVerifications: [verification] }, new Date("2026-11-09T12:00:00Z"))).toBe(true);
    expect(hasCurrentVenueIdentityVerification({ ...lead, identityVerifications: [verification] }, new Date("2026-11-16T12:00:00Z"))).toBe(false);
    expect(hasCurrentVenueIdentityVerification({ ...lead, addressNumber: "13", identityVerifications: [verification] }, new Date("2026-11-09T12:00:00Z"))).toBe(false);
    expect(hasCurrentVenueIdentityVerification({ ...lead, identityVerifications: [{ ...verification, source: { ...source, url: "https://casax.example/new" } }] }, new Date("2026-11-09T12:00:00Z"))).toBe(false);
  });
  it("does not reuse a positive result after a newer check found a mismatch", () => {
    const verification = { sourceId: source.id, identityDigest: acquisitionVenueIdentityDigest(lead), sourceUrl: source.url, source, verifiedAt: new Date("2026-11-08T12:00:00Z"), evidenceExcerpt: "Casa X, Rua X, 12" };
    const mismatch = { ...verification, verifiedAt: new Date("2026-11-09T10:00:00Z"), evidenceExcerpt: "" };
    expect(hasCurrentVenueIdentityVerification({ ...lead, identityVerifications: [mismatch, verification] }, new Date("2026-11-09T12:00:00Z"))).toBe(false);
  });
});
