import { describe, expect, it } from "vitest";
import { candidateFingerprint, eventCandidateBatchSchema, sourceMatchesEvidence } from "./eventCandidateIngestion.service.js";

const item = {
  leadId: "3d8a4971-a179-4c1d-9b6a-ce4ddcbb6363",
  venueId: null,
  sourceId: "5835d97a-a3d6-48b8-b332-4212c266be1c",
  externalEventId: null,
  title: "Roda de Samba na Vila",
  artists: ["Grupo Exemplo"],
  date: "2026-11-14",
  startTime: "20:00",
  endTime: null,
  genres: ["samba"],
  price: { type: "unknown", min: null, max: null, currency: "BRL" },
  ticketUrl: null,
  sourceUrl: "https://viladosamba.com.br/agenda-novembro",
  sourceType: "official_agenda",
  observedAt: "2026-11-08T18:00:00-03:00",
  confidence: 0.7,
  evidence: ["Agenda pública informa título e data."],
  missingFields: ["endTime"]
};

describe("candidate ingestion contract", () => {
  it("preserves unknown end time and rejects omitted missing fields", () => {
    expect(eventCandidateBatchSchema.parse({ events: [item] }).events[0].endTime).toBeNull();
    expect(eventCandidateBatchSchema.safeParse({ events: [{ ...item, missingFields: [] }] }).success).toBe(false);
    expect(eventCandidateBatchSchema.safeParse({ events: [{ ...item, date: "2026-02-30" }] }).success).toBe(false);
  });

  it("requires evidence, explicit price state and disallows extra fields", () => {
    expect(eventCandidateBatchSchema.safeParse({ events: [{ ...item, evidence: [] }] }).success).toBe(false);
    expect(eventCandidateBatchSchema.safeParse({ events: [{ ...item, price: { type: "free", min: 20, max: null, currency: "BRL" } }] }).success).toBe(false);
    expect(eventCandidateBatchSchema.safeParse({ events: [{ ...item, inventedField: "x" }] }).success).toBe(false);
  });

  it("uses a stable fingerprint and rejects a blocked or mismatched source", () => {
    expect(candidateFingerprint(item)).toBe(candidateFingerprint({ ...item, title: "Róda de  Samba na Vila", artists: ["Grupo Exemplo"] }));
    const source = { leadId: item.leadId, type: "official_agenda", url: "https://www.viladosamba.com.br/agenda-novembro", eligibilityStatus: "eligible", eligibilityNote: "Fonte pública verificada", reviewedAt: new Date(), blockedByAdmin: false };
    expect(sourceMatchesEvidence(source, item)).toBe(true);
    expect(sourceMatchesEvidence({ ...source, blockedByAdmin: true }, item)).toBe(false);
    expect(sourceMatchesEvidence(source, { ...item, sourceUrl: "https://outro-site.com/evento" })).toBe(false);
    expect(sourceMatchesEvidence(source, { ...item, sourceUrl: "https://viladosamba.com.br/agenda-janeiro" })).toBe(false);
  });
});
