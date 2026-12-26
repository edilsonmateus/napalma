import { describe, expect, it } from "vitest";
import { classifyAcquisitionEvent, editorialPayloadDigest, editorialProcessingStatus, editorialWithCurrentReview } from "./acquisitionEditorial.service.js";

const base = { title: "Roda de Samba", genres: [], evidence: ["Agenda oficial anuncia Roda de Samba neste sábado."], confidence: 0.9 };

describe("acquisition editorial classifier", () => {
  it("holds an explicit samba signal for semantic confirmation", () => {
    expect(classifyAcquisitionEvent(base)).toMatchObject({ decision: "uncertain", reason: "semantic_confirmation_missing" });
    expect(classifyAcquisitionEvent({ ...base, semanticAssessment: { decision: "eligible", confidence: 0.94, provider: "fixture", evidenceIndexes: [0] } })).toMatchObject({ decision: "eligible", reason: "explicit_and_semantic_match" });
  });

  it("rejects clear out-of-scope events and holds genre conflicts", () => {
    expect(classifyAcquisitionEvent({ ...base, title: "Noite de Jazz", evidence: ["Agenda oficial anuncia jazz."], semanticAssessment: null }).decision).toBe("not_eligible");
    expect(classifyAcquisitionEvent({ ...base, title: "Samba e Jazz", evidence: ["Festival de samba e jazz."], semanticAssessment: { decision: "eligible", confidence: 0.99, provider: "fixture", evidenceIndexes: [0] } }).decision).toBe("uncertain");
  });

  it("does not classify by venue identity", () => {
    const generic = classifyAcquisitionEvent({ ...base, title: "Encontro Musical", evidence: ["Vila do Samba apresenta Encontro Musical."], genres: [] });
    expect(generic.decision).toBe("uncertain");
    expect(generic.signals.explicit).toEqual([]);
    const jazz = classifyAcquisitionEvent({ ...base, title: "Noite de Jazz", evidence: ["Vila do Samba apresenta Noite de Jazz."], genres: [] });
    expect(jazz.decision).toBe("not_eligible");
    expect(jazz.signals.explicit).toEqual([]);
  });

  it.each(["Samba de raiz", "Pagode dos Meninos", "Samba-rock na praça"])("recognizes an event-level signal in %s", (title) => {
    const result = classifyAcquisitionEvent({ ...base, title, evidence: [`Agenda: ${title}.`] });
    expect(result.signals.title.length).toBeGreaterThan(0);
    expect(result.decision).toBe("uncertain");
  });

  it("does not let a manual review survive changed canonical evidence or an explicit jazz conflict", () => {
    const item = { ...base, sourceId: "source-1", sourceUrl: "https://example.com/agenda", sourceType: "official_agenda", date: "2026-11-14", startTime: "20:00" };
    const manualReview = { decision: "eligible", reason: "Fonte oficial confirma samba.", payloadDigest: editorialPayloadDigest(item) };
    expect(editorialWithCurrentReview(item, { manualReview })).toMatchObject({ decision: "eligible", reason: "admin_eligible" });
    expect(editorialWithCurrentReview({ ...item, startTime: "21:00" }, { manualReview }).decision).toBe("uncertain");
    expect(editorialWithCurrentReview({ ...item, evidence: ["Agenda oficial anuncia jazz."], title: "Noite de Jazz" }, { manualReview }).decision).toBe("not_eligible");
    expect(editorialProcessingStatus({ decision: "eligible" }, { decision: "needs_review" })).toBe("needs_review");
    expect(editorialProcessingStatus({ decision: "not_eligible" })).toBe("not_eligible");
  });

  it("keeps the same editorial digest after JSON storage reorders nested price keys", () => {
    const item = { ...base, price: { type: "unknown", min: null, max: null, currency: "BRL" } };
    const fromDatabase = { ...item, price: { max: null, min: null, type: "unknown", currency: "BRL" } };
    expect(editorialPayloadDigest(fromDatabase)).toBe(editorialPayloadDigest(item));
  });
});
