import { createHash } from "node:crypto";
import { z } from "zod";
import { normalizePublicSourceUrl } from "./acquisitionSources.service.js";
import { editorialProcessingStatus, editorialWithCurrentReview } from "./acquisitionEditorial.service.js";
import { assessCandidateMatches, materialSourceConflicts, shouldReplaceCanonical } from "./acquisitionCandidateMatching.service.js";

const urlSchema = z.string().max(2048).refine((value) => Boolean(normalizePublicSourceUrl(value)), "Informe uma URL pública HTTPS válida.");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Data inválida.");
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const optionalTimeSchema = timeSchema.nullable();
const optionalUrlSchema = urlSchema.nullable();

export class CandidateIngestionRejectedError extends Error {
  constructor(message) {
    super(message);
    this.name = "CandidateIngestionRejectedError";
  }
}

export const eventCandidateSchema = z.object({
  leadId: z.string().uuid(),
  venueId: z.string().uuid().nullable(),
  sourceId: z.string().uuid(),
  externalEventId: z.string().trim().min(1).max(180).nullable(),
  title: z.string().trim().min(3).max(180),
  artists: z.array(z.string().trim().min(2).max(120)).max(20),
  date: dateSchema,
  startTime: optionalTimeSchema,
  endTime: optionalTimeSchema,
  genres: z.array(z.string().trim().min(2).max(80)).max(12),
  price: z.object({ type: z.enum(["free", "paid", "unknown"]), min: z.number().nonnegative().nullable(), max: z.number().nonnegative().nullable(), currency: z.literal("BRL") }).strict(),
  ticketUrl: optionalUrlSchema,
  sourceUrl: urlSchema,
  sourceType: z.enum(["official_site", "official_agenda", "public_event_page", "ticket_page", "aggregator", "other"]),
  observedAt: z.string().datetime({ offset: true }),
  confidence: z.number().min(0).max(1),
  evidence: z.array(z.string().trim().min(2).max(300)).min(1).max(8),
  semanticAssessment: z.object({ decision: z.enum(["eligible", "not_eligible", "uncertain"]), confidence: z.number().min(0).max(1), provider: z.string().trim().min(2).max(80), reason: z.string().trim().min(5).max(500), evidenceIndexes: z.array(z.number().int().min(0).max(7)).min(1).max(8) }).strict().nullable().optional(),
  missingFields: z.array(z.string().trim().min(2).max(60)).max(20)
}).strict().superRefine((item, ctx) => {
  if (item.price.type === "free" && (item.price.min !== null || item.price.max !== null)) ctx.addIssue({ code: "custom", path: ["price"], message: "Evento gratuito não pode ter preço." });
  if (item.price.min !== null && item.price.max !== null && item.price.max < item.price.min) ctx.addIssue({ code: "custom", path: ["price"], message: "Preço máximo abaixo do mínimo." });
  if (item.startTime === null && !item.missingFields.includes("startTime")) ctx.addIssue({ code: "custom", path: ["missingFields"], message: "Registre a ausência do horário de início." });
  if (item.endTime === null && !item.missingFields.includes("endTime")) ctx.addIssue({ code: "custom", path: ["missingFields"], message: "Registre a ausência do horário de término." });
  const observed = new Date(item.observedAt).getTime();
  if (observed > Date.now() + 5 * 60_000) ctx.addIssue({ code: "custom", path: ["observedAt"], message: "Observação no futuro." });
  if (item.semanticAssessment?.evidenceIndexes.some((index) => index >= item.evidence.length)) ctx.addIssue({ code: "custom", path: ["semanticAssessment", "evidenceIndexes"], message: "Referência de evidência inexistente." });
});

export const eventCandidateBatchSchema = z.object({ events: z.array(eventCandidateSchema).min(1).max(30) }).strict();

function normalizeText(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

export function candidateFingerprint(item) {
  const identity = [item.leadId, item.date, item.startTime || "?", normalizeText(item.title), [...item.artists].map(normalizeText).sort().join("|")].join("|");
  return createHash("sha256").update(identity).digest("hex");
}

export function sourceMatchesEvidence(source, item) {
  if (source.leadId !== item.leadId || source.type !== item.sourceType || source.blockedByAdmin || source.eligibilityStatus !== "eligible" || !source.eligibilityNote || !source.reviewedAt) return false;
  const registered = normalizePublicSourceUrl(source.url);
  const observed = normalizePublicSourceUrl(item.sourceUrl);
  if (!registered || !observed) return false;
  const registeredUrl = new URL(registered);
  const observedUrl = new URL(observed);
  return registeredUrl.hostname.replace(/^www\./, "") === observedUrl.hostname.replace(/^www\./, "")
    && registeredUrl.pathname === observedUrl.pathname && registeredUrl.search === observedUrl.search;
}

export function findEventsOnCandidateDate(tx, venueId, date, candidateId) {
  const day = new Date(`${date}T00:00:00Z`).getTime();
  return tx.event.findMany({
    where: { venueId, isDemo: false, AND: [
      { OR: [{ status: "confirmed" }, { origin: "manual" }] },
      { OR: [{ acquisitionCandidateId: null }, { acquisitionCandidateId: { not: candidateId } }] },
      { OR: [
        { isRecurring: false, startDate: { gte: new Date(day - 86_400_000), lt: new Date(day + 172_800_000) } },
        { isRecurring: true, startDate: { lt: new Date(day + 172_800_000) }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: new Date(day - 86_400_000) } }] }
      ] }
    ] },
    select: { id: true, title: true, startDate: true, startTimeKnown: true, isRecurring: true, recurrenceDays: true, recurrenceStartTime: true, recurrenceUntil: true, recurrenceExceptions: true }
  });
}

export async function persistEventCandidate(tx, item, source) {
  const currentSource = await tx.acquisitionEventSource.findUniqueOrThrow({ where: { id: source.id } });
  if (!sourceMatchesEvidence(currentSource, item)) throw new CandidateIngestionRejectedError("Fonte bloqueada, sem revisão válida ou divergente da evidência.");
  if (currentSource.metadata?.globalSourceKey) {
    const approval = await tx.garimpeiroGlobalSource.findUnique({ where: { key: currentSource.metadata.globalSourceKey } });
    if (!approval?.enabled) throw new CandidateIngestionRejectedError("Fonte geral desativada.");
  }
  const lead = await tx.acquisitionLead.findUniqueOrThrow({
    where: { id: item.leadId },
    select: { convertedVenueId: true, convertedVenue: { select: { managerUserId: true, _count: { select: { managerAccesses: true } } } } }
  });
  if (lead.convertedVenue?.managerUserId || lead.convertedVenue?._count.managerAccesses) throw new CandidateIngestionRejectedError("Casa reivindicada; use o fluxo oficial de eventos.");
  if (item.venueId && item.venueId !== lead.convertedVenueId) throw new CandidateIngestionRejectedError("Perfil vinculado divergente da oportunidade.");
  const sourceUrl = normalizePublicSourceUrl(item.sourceUrl);
  const fingerprint = candidateFingerprint(item);
  const trustedSourceKey = currentSource.metadata?.globalSourceKey;
  const editorialResult = editorialWithCurrentReview(item, null, trustedSourceKey);
  const processingStatus = editorialProcessingStatus(editorialResult);
  const existingEvidence = item.externalEventId ? await tx.acquisitionCandidateEvidence.findUnique({
    where: { sourceId_externalEventId: { sourceId: source.id, externalEventId: item.externalEventId } },
    select: { id: true, candidateId: true }
  }) : null;
  const blocked = await tx.acquisitionEventCandidate.findMany({
    where: {
      leadId: item.leadId,
      reimportBlockedAt: { not: null },
      OR: [{ eventDate: item.date }, ...(existingEvidence ? [{ id: existingEvidence.candidateId }] : [])]
    },
    select: { id: true, fingerprint: true, title: true, eventDate: true, startTime: true, normalizedPayload: true }
  });
  if (blocked.some((candidate) => candidate.fingerprint === fingerprint || candidate.id === existingEvidence?.candidateId)
    || assessCandidateMatches(item, blocked).candidateIds.length) {
    return { skipped: true, reason: "reimport_blocked" };
  }
  let candidate;
  if (existingEvidence) {
    candidate = await tx.acquisitionEventCandidate.findUniqueOrThrow({ where: { id: existingEvidence.candidateId } });
  } else {
    candidate = await tx.acquisitionEventCandidate.upsert({
      where: { leadId_fingerprint: { leadId: item.leadId, fingerprint } },
      create: { leadId: item.leadId, fingerprint, title: item.title, eventDate: item.date, startTime: item.startTime, endTime: item.endTime, normalizedPayload: item, editorialResult, processingStatus, firstObservedAt: new Date(item.observedAt), lastObservedAt: new Date(item.observedAt) },
      update: {}
    });
  }
  const peers = await tx.acquisitionEventCandidate.findMany({
    where: { leadId: item.leadId, eventDate: item.date, id: { not: candidate.id } },
    select: { id: true, title: true, eventDate: true, startTime: true, normalizedPayload: true, dedupeResult: true, processingStatus: true }
  });
  const officialEvents = lead.convertedVenueId ? await findEventsOnCandidateDate(tx, lead.convertedVenueId, item.date, candidate.id) : [];
  const dedupeResult = assessCandidateMatches(item, peers, officialEvents);
  const conflicts = materialSourceConflicts(candidate.normalizedPayload, item);
  if (conflicts.length) {
    dedupeResult.decision = "needs_review";
    dedupeResult.reason = "source_data_conflict";
    dedupeResult.conflicts = conflicts;
  } else if (candidate.dedupeResult?.reason === "source_data_conflict") {
    // Evidence snapshots do not retain every field. An earlier conflict needs human resolution.
    dedupeResult.decision = "needs_review";
    dedupeResult.reason = "source_data_conflict";
    dedupeResult.conflicts = candidate.dedupeResult.conflicts || [];
  }
  const replaceCanonical = shouldReplaceCanonical(candidate.normalizedPayload, item);
  const sameSource = candidate.normalizedPayload?.sourceId === item.sourceId;
  const refreshEditorial = replaceCanonical || sameSource;
  const nextEditorialResult = refreshEditorial
    ? editorialWithCurrentReview(replaceCanonical ? item : candidate.normalizedPayload, candidate.editorialResult, trustedSourceKey)
    : candidate.editorialResult;
  const nextStatus = editorialProcessingStatus(nextEditorialResult, dedupeResult);
  candidate = await tx.acquisitionEventCandidate.update({
    where: { id: candidate.id },
    data: {
      dedupeResult,
      ...(replaceCanonical ? { title: item.title, eventDate: item.date, startTime: item.startTime, endTime: item.endTime, normalizedPayload: item, editorialResult: nextEditorialResult, processingStatus: nextStatus } :
        refreshEditorial ? { editorialResult: nextEditorialResult, processingStatus: nextStatus } :
        dedupeResult.decision === "needs_review" && candidate.processingStatus !== "not_eligible" ? { processingStatus: "needs_review" } : {})
    }
  });
  for (const peer of peers.filter((other) => dedupeResult.candidateIds.includes(other.id))) {
    const previous = peer.dedupeResult || {};
    await tx.acquisitionEventCandidate.update({
      where: { id: peer.id },
      data: {
        dedupeResult: { decision: "needs_review", reason: "possible_candidate_duplicate", candidateIds: [...new Set([...(previous.candidateIds || []), candidate.id])].sort(), officialEventIds: previous.officialEventIds || [] },
        ...(peer.processingStatus !== "not_eligible" ? { processingStatus: "needs_review" } : {})
      }
    });
  }
  const observedAt = new Date(item.observedAt);
  await tx.acquisitionEventCandidate.updateMany({ where: { id: candidate.id, lastObservedAt: { lt: observedAt } }, data: { lastObservedAt: observedAt } });
  const evidenceData = { sourceUrl, sourceUrlKey: sourceUrl, externalEventId: item.externalEventId, observedAt, confidence: item.confidence, excerpt: item.evidence.join(" | ") };
  const evidence = existingEvidence
    ? await tx.acquisitionCandidateEvidence.update({ where: { id: existingEvidence.id }, data: evidenceData })
    : await tx.acquisitionCandidateEvidence.upsert({
        where: { candidateId_sourceId_sourceUrlKey: { candidateId: candidate.id, sourceId: source.id, sourceUrlKey: sourceUrl } },
        create: { candidateId: candidate.id, sourceId: source.id, ...evidenceData },
        update: evidenceData
      });
  await tx.acquisitionEventSource.update({ where: { id: source.id }, data: { lastCheckedAt: observedAt, lastSuccessAt: observedAt, lastErrorAt: null, lastError: null } });
  return { candidate, evidence };
}

export async function persistCandidateBatch(prisma, events, sourceMap) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const results = [];
        for (const item of [...events].sort((a, b) => `${a.leadId}|${a.date}`.localeCompare(`${b.leadId}|${b.date}`))) {
          // Serialize same-house/day ingestion, including runs with different source URLs.
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${item.leadId}), hashtext(${item.date}))::text AS acquired`;
          const { candidate, skipped, reason } = await persistEventCandidate(tx, item, sourceMap.get(item.sourceId));
          results.push(skipped ? { leadId: item.leadId, skipped, reason }
            : { id: candidate.id, leadId: candidate.leadId, processingStatus: candidate.processingStatus });
        }
        return results;
      }, { timeout: 20_000 });
    } catch (error) {
      if (error?.code !== "P2002" || attempt > 0) throw error;
      // A concurrent run may have inserted the same fingerprint or external ID.
      // Retry after that transaction commits and reuse its unique record.
    }
  }
  return [];
}
