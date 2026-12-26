import { describe, expect, it } from "vitest";
import { assessCandidateMatches, materialSourceConflicts, shouldReplaceCanonical } from "./acquisitionCandidateMatching.service.js";

const item = { title: "Roda de Samba", artists: ["Grupo Raiz"], date: "2026-11-14", startTime: "20:00", sourceType: "aggregator", sourceId: "a", observedAt: "2026-11-08T18:00:00Z" };

describe("candidate matching", () => {
  it("flags a changed hour without merging or accepting a different date", () => {
    const peer = { id: "candidate-1", title: "Róda de Samba", eventDate: item.date, startTime: "21:00", normalizedPayload: { artists: item.artists } };
    expect(assessCandidateMatches(item, [peer]).candidateIds).toEqual([peer.id]);
    expect(assessCandidateMatches(item, [{ ...peer, eventDate: "2026-11-15" }]).candidateIds).toEqual([]);
  });

  it("flags a different title at the same venue and start time for human review", () => {
    const peer = { id: "candidate-2", title: "Atração surpresa", eventDate: item.date, startTime: item.startTime, normalizedPayload: { artists: [] } };
    expect(assessCandidateMatches(item, [peer]).candidateIds).toEqual([peer.id]);
  });
  it("flags similar titles on the same day without merging distinct candidates", () => {
    const peer = { id: "candidate-3", title: "Roda de Samba na Vila", eventDate: item.date, startTime: "21:00", normalizedPayload: { artists: [] } };
    expect(assessCandidateMatches(item, [peer]).candidateIds).toEqual([peer.id]);
    expect(assessCandidateMatches({ ...item, title: "Pagode dos Meninos" }, [peer]).candidateIds).toEqual([]);
  });

  it("flags a platform event at the same São Paulo date and time", () => {
    const event = { id: "event-1", title: "Outro título", startDate: new Date("2026-11-14T23:00:00Z"), artists: [{ artist: { name: "Grupo Raiz" } }] };
    expect(assessCandidateMatches(item, [], [event]).officialEventIds).toEqual([event.id]);
    expect(assessCandidateMatches({ ...item, date: "2026-11-15" }, [], [event]).officialEventIds).toEqual([]);
  });
  it("flags a recurring occurrence on the target weekday, except an excluded date", () => {
    const event = { id: "recurring-1", title: "Roda de Samba", startDate: new Date("2026-11-07T23:00:00Z"), isRecurring: true, recurrenceDays: ["sab"], recurrenceStartTime: "20:00", recurrenceUntil: null, recurrenceExceptions: [] };
    expect(assessCandidateMatches(item, [], [event]).officialEventIds).toEqual([event.id]);
    expect(assessCandidateMatches({ ...item, title: "Outro show", startTime: "22:00" }, [], [event]).officialEventIds).toEqual([event.id]);
    expect(assessCandidateMatches(item, [], [{ ...event, recurrenceExceptions: [new Date("2026-11-14T15:00:00Z")] }]).officialEventIds).toEqual([]);
    expect(assessCandidateMatches({ ...item, date: "2026-11-15" }, [], [event]).officialEventIds).toEqual([]);
  });

  it("keeps official provenance above aggregator and ignores stale observations", () => {
    const official = { ...item, sourceType: "official_agenda" };
    expect(shouldReplaceCanonical(item, official)).toBe(true);
    expect(shouldReplaceCanonical(official, item)).toBe(false);
    expect(shouldReplaceCanonical(item, { ...item, observedAt: "2026-11-08T17:00:00Z" })).toBe(false);
  });
  it("sends conflicting prices and end times from distinct sources to review", () => {
    const first = { ...item, endTime: "23:00", price: { type: "paid", min: 20, max: 20 } };
    const second = { ...item, sourceId: "b", endTime: "23:30", price: { type: "free", min: null, max: null } };
    expect(materialSourceConflicts(first, second)).toEqual(["end_time", "price"]);
    expect(materialSourceConflicts(first, { ...second, sourceId: "a" })).toEqual([]);
  });
});
