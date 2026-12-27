import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { CandidateIngestionRejectedError, eventCandidateBatchSchema, persistCandidateBatch, sourceMatchesEvidence } from "../services/eventCandidateIngestion.service.js";
import { assessCandidateReadiness, hasCandidateStartPassed } from "../services/acquisitionCandidateReadiness.service.js";
import { occurrenceOnDate } from "../services/acquisitionCandidateMatching.service.js";
import { classifyAcquisitionEvent, editorialPayloadDigest, editorialProcessingStatus, editorialWithCurrentReview, trustedEditorialSourceKeys } from "../services/acquisitionEditorial.service.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { acquisitionLeadIdentityConflicts } from "../services/acquisitionVenueIdentity.service.js";
import { acquisitionPublicationEnabled, publishAcquisitionCandidate, setAcquisitionTimelineTitle, withdrawAcquisitionCandidate } from "../services/acquisitionPublication.service.js";
import { normalizeAcquisitionEventTitle, publicEventTitle } from "../services/acquisitionEventTitle.service.js";
import { acquisitionCurationView } from "../services/acquisitionCurationView.service.js";
import { acquisitionDateSchema, isAcquisitionWeekend } from "../services/acquisitionCapturePeriod.service.js";
import { verifyDiscoveredVenue } from "../services/garimpeiroVenueDiscovery.service.js";
import { normalizePublicSourceUrl } from "../services/acquisitionSources.service.js";

const discoveryVerificationSchema = z.object({
  address: z.string().trim().min(5).max(240),
  neighborhood: z.string().trim().min(2).max(100),
  region: z.string().trim().min(2).max(100),
  evidenceUrl: z.string().max(2048).refine((url) => Boolean(normalizePublicSourceUrl(url)), "Informe uma URL pública HTTPS.")
}).strict();

export async function verifyGarimpeiroVenue(req, res, next) {
  try {
    const input = discoveryVerificationSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ message: "Informe endereço, bairro, região e a URL pública usada na conferência." });
    const id = z.string().uuid().parse(req.params.id);
    const { status, ...result } = await verifyDiscoveredVenue(prisma, id, input.data, req.user.id);
    res.status(status).json(result);
  } catch (error) { next(error); }
}

const listSchema = z.object({
  leadId: z.string().uuid().optional(),
  status: z.string().max(40).optional(),
  view: z.enum(["all", "new", "automated", "exceptions"]).default("all"),
  fromDate: acquisitionDateSchema.optional(),
  toDate: acquisitionDateSchema.optional(),
  weekendOnly: z.enum(["true", "false"]).optional().transform((value) => value === "true"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0)
}).refine(({ fromDate, toDate }) => !fromDate || !toDate || fromDate <= toDate, { message: "Período inválido.", path: ["toDate"] });
const monitorSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), offset: z.coerce.number().int().min(0).default(0) });
const existingSchema = z.object({ leadId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const editorialReviewSchema = z.object({
  decision: z.enum(["eligible", "not_eligible", "uncertain"]),
  reason: z.string().trim().min(15).max(500),
  evidenceId: z.string().uuid().nullable()
}).strict();

export async function getAcquisitionVenuesToMonitor(req, res, next) {
  try {
    const { limit, offset } = monitorSchema.parse(req.query);
    const leads = await prisma.acquisitionLead.findMany({
      orderBy: { id: "asc" }, skip: offset, take: limit,
      select: { id: true, venueName: true, address: true, addressNumber: true, neighborhood: true, city: true, instagramUrl: true, websiteUrl: true, convertedVenueId: true, convertedVenue: { select: { managerUserId: true, _count: { select: { managerAccesses: true } } } }, eventSources: { select: { id: true, type: true, url: true, eligibilityStatus: true, blockedByAdmin: true, lastCheckedAt: true, lastSuccessAt: true } } }
    });
    res.json({ items: leads.map(({ convertedVenue, ...lead }) => ({ ...lead, claimStatus: convertedVenue?.managerUserId || convertedVenue?._count.managerAccesses ? "claimed" : "unclaimed" })), nextOffset: leads.length === limit ? offset + limit : null });
  } catch (error) { next(error); }
}

export async function searchAcquisitionExistingEvents(req, res, next) {
  try {
    const { leadId, date } = existingSchema.parse(req.query);
    const lead = await prisma.acquisitionLead.findUnique({ where: { id: leadId }, select: { convertedVenueId: true } });
    if (!lead) return res.status(404).json({ message: "Oportunidade não encontrada." });
    const [candidates, events] = await Promise.all([
      prisma.acquisitionEventCandidate.findMany({ where: { leadId, eventDate: date }, select: { id: true, title: true, startTime: true, processingStatus: true, fingerprint: true }, take: 100 }),
      lead.convertedVenueId ? prisma.event.findMany({ where: { venueId: lead.convertedVenueId, OR: [
        { isRecurring: false, startDate: { gte: new Date(new Date(`${date}T00:00:00Z`).getTime() - 86_400_000), lt: new Date(new Date(`${date}T00:00:00Z`).getTime() + 172_800_000) } },
        { isRecurring: true, startDate: { lt: new Date(new Date(`${date}T00:00:00Z`).getTime() + 172_800_000) }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: new Date(new Date(`${date}T00:00:00Z`).getTime() - 86_400_000) } }] }
      ] }, select: { id: true, title: true, startDate: true, startTimeKnown: true, endDate: true, status: true, isDemo: true, isRecurring: true, recurrenceDays: true, recurrenceStartTime: true, recurrenceUntil: true, recurrenceExceptions: true }, take: 200 }) : []
    ]);
    res.json({ candidates, candidatesTruncated: candidates.length === 100, eventsTruncated: events.length === 200, events: events.flatMap((event) => {
      const occurrence = occurrenceOnDate(event, date);
      return occurrence ? [{ ...event, occurrence }] : [];
    }) });
  } catch (error) { next(error); }
}

export async function listAcquisitionEventCandidates(req, res, next) {
  try {
    const { leadId, status, view, limit, offset, fromDate, toDate, weekendOnly } = listSchema.parse(req.query);
    const where = {
      ...(leadId ? { leadId } : {}),
      ...(status ? { processingStatus: status } : {}),
      ...(fromDate || toDate ? { eventDate: { gte: fromDate, lte: toDate } } : {}),
      ...(view === "automated" ? { publishedEvent: { isNot: null } } :
        view === "all" ? {} : { publishedEvent: { is: null } })
    };
    const [identityLeads, activeGlobalSources, trustedSources] = await Promise.all([
      prisma.acquisitionLead.findMany({ select: { id: true, city: true, address: true, addressNumber: true, websiteUrl: true } }),
      prisma.garimpeiroGlobalSource.findMany({ where: { enabled: true }, select: { key: true } }),
      prisma.acquisitionEventSource.findMany({
        where: { OR: trustedEditorialSourceKeys.map((key) => ({ metadata: { path: ["globalSourceKey"], equals: key } })) },
        select: { id: true, metadata: true }
      })
    ]);
    const activeGlobalKeys = new Set(activeGlobalSources.map(({ key }) => key));
    const trustedById = new Map(trustedSources.map(({ id, metadata }) => [id, metadata.globalSourceKey]));
    const priorityWhere = { evidences: { some: { sourceId: { in: [...trustedById.keys()] } } } };
    const now = new Date();
    const publicationEnabled = acquisitionPublicationEnabled();
    const include = {
        publishedEvent: { select: { id: true, status: true, title: true, timelineTitle: true, origin: true,
          startDate: true, startTimeKnown: true, endDate: true,
          venue: { select: { name: true, neighborhood: true, city: true, region: true } } } },
        lead: { select: {
          id: true, venueName: true, city: true, address: true, addressNumber: true, neighborhood: true, region: true,
          websiteUrl: true, convertedVenueId: true, discoveryKey: true, discoveryVerifiedAt: true,
          identityVerifications: { orderBy: { verifiedAt: "desc" }, take: 3, include: { source: true } },
        convertedVenue: { select: { name: true, address: true, city: true, neighborhood: true, region: true, managerUserId: true, _count: { select: { managerAccesses: true } } } }
        } },
        evidences: { select: { id: true, sourceId: true, sourceUrl: true, observedAt: true, confidence: true, excerpt: true, source: { select: { type: true, eligibilityStatus: true, blockedByAdmin: true, metadata: true } } } }
    };
    const classify = view === "new" || view === "exceptions";
    const collected = [];
    let matched = 0;
    const batchSize = 100;
    for (const orderGroup of trustedById.size ? [priorityWhere, { NOT: priorityWhere }] : [{}]) {
      let scanned = 0;
      while (collected.length <= limit) {
      const batch = await prisma.acquisitionEventCandidate.findMany({
        where: { AND: [where, orderGroup] }, include, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: scanned, take: batchSize
      });
      scanned += batch.length;
      for (const { lead, ...item } of batch) {
        if (weekendOnly && !isAcquisitionWeekend(item.eventDate)) continue;
        const evidences = item.evidences.map(({ source: { metadata, ...source }, ...evidence }) => ({
          ...evidence,
          source: { ...source, blockedByAdmin: source.blockedByAdmin || Boolean(metadata?.globalSourceKey && !activeGlobalKeys.has(metadata.globalSourceKey)) }
        }));
        const trustedKey = trustedById.get(item.normalizedPayload?.sourceId);
        const editorialResult = trustedKey
          ? editorialWithCurrentReview(item.normalizedPayload, item.editorialResult, trustedKey)
          : item.editorialResult;
        const current = { ...item, evidences, editorialResult };
        const readiness = assessCandidateReadiness(current, lead, acquisitionLeadIdentityConflicts(lead, identityLeads), now);
        const curationView = acquisitionCurationView(current, readiness);
        if (classify && curationView !== view) continue;
        if (matched++ < offset) continue;
        const publishedEvent = current.publishedEvent;
        const suggestedTimelineTitle = normalizeAcquisitionEventTitle({
          title: item.title, date: item.eventDate, startTime: item.startTime, endTime: item.endTime,
          venueName: lead.venueName, venue: lead.convertedVenue ?? lead
        });
        collected.push({ ...current, publishedEvent: publishedEvent ? { id: publishedEvent.id, status: publishedEvent.status } : null,
          sourceTitle: publishedEvent?.title ?? item.title,
          displayTitle: publishedEvent ? publicEventTitle(publishedEvent) : item.timelineTitle ?? suggestedTimelineTitle,
          suggestedTimelineTitle: publishedEvent ? publicEventTitle({ ...publishedEvent, timelineTitle: null }) : suggestedTimelineTitle,
          venueName: lead.venueName, discoveredVenue: Boolean(lead.discoveryKey),
          discoveryVerified: Boolean(lead.discoveryVerifiedAt), publicationEnabled, readiness, curationView });
        if (collected.length > limit) break;
      }
      if (batch.length < batchSize) break;
      }
      if (collected.length > limit) break;
    }
    const items = collected.slice(0, limit);
    const eventIds = items.flatMap((item) => item.publishedEvent ? [item.publishedEvent.id] : []);
    const history = eventIds.length ? await prisma.auditLog.findMany({
      where: { subjectType: "event", subjectId: { in: eventIds }, action: { in: ["acquisition.event_published", "acquisition.event_published_locally", "acquisition.event_withdrawn", "acquisition.event_withdrawn_and_blocked"] } },
      select: { subjectId: true, action: true, createdAt: true, metadata: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["subjectId"]
    }) : [];
    const historyByEvent = new Map(history.map((entry) => [entry.subjectId, {
      action: entry.action,
      at: entry.createdAt,
      reason: typeof entry.metadata?.reason === "string" ? entry.metadata.reason : null
    }]));
    res.json({ publicationEnabled, items: items.map((item) => ({
      ...item,
      latestCuration: historyByEvent.get(item.publishedEvent?.id) || null
    })), nextOffset: collected.length > limit ? offset + limit : null });
  } catch (error) { next(error); }
}

const withdrawalSchema = z.object({ reason: z.string().trim().min(10).max(500), blockReimport: z.boolean() }).strict();

export async function publishAcquisitionPeriod(req, res, next) {
  try {
    if (!acquisitionPublicationEnabled()) return res.status(409).json({ message: "Publicação do Garimpeiro indisponível neste ambiente." });
    const period = z.object({ fromDate: acquisitionDateSchema, toDate: acquisitionDateSchema }).strict().refine(({ fromDate, toDate }) =>
      toDate >= fromDate && Date.parse(toDate) - Date.parse(fromDate) < 90 * 86_400_000);
    const { fromDate, toDate } = period.parse(req.body);
    const candidates = await prisma.acquisitionEventCandidate.findMany({
      where: { eventDate: { gte: fromDate, lte: toDate }, reimportBlockedAt: null,
        OR: [{ publishedEvent: { is: null } }, { publishedEvent: { is: { status: { not: "confirmed" } } } }] },
      select: { id: true, title: true, startTime: true, eventDate: true, lead: { select: { venueName: true } } },
      orderBy: [{ eventDate: "asc" }, { id: "asc" }]
    });
    const published = [];
    const pending = [];
    for (const { id, title, startTime, eventDate, lead } of candidates) {
      const details = { id, title, venueName: lead.venueName };
      if (hasCandidateStartPassed(eventDate, startTime)) {
        pending.push({ ...details, reasons: [startTime ? "event_start_passed" : "event_date_passed"] });
        continue;
      }
      try {
        const result = await publishAcquisitionCandidate(prisma, id, req.user.id);
        if (result.status === 200) published.push({ ...details, eventId: result.eventId });
        else pending.push({ ...details, reasons: result.reasons });
      } catch (error) {
        console.error("Falha ao publicar candidato do Garimpeiro:", error?.code || error?.name);
        pending.push({ ...details, reasons: ["publication_error"] });
      }
    }
    res.json({ published, pending });
  } catch (error) { next(error); }
}

export async function publishAcquisitionEventCandidate(req, res, next) {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const { status, ...result } = await publishAcquisitionCandidate(prisma, id, req.user.id);
    res.status(status).json(result);
  } catch (error) {
    if (["P2034", "P2002"].includes(error?.code)) return res.status(409).json({ message: "O candidato mudou durante a operação. Atualize e tente novamente." });
    next(error);
  }
}

const timelineTitleSchema = z.object({
  timelineTitle: z.string().trim().min(3).max(180).regex(/[\p{L}\p{N}]/u).regex(/^[^\r\n]+$/).nullable()
}).strict();

export async function updateAcquisitionEventTimelineTitle(req, res, next) {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const input = timelineTitleSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ message: "Informe um título de 3 a 180 caracteres." });
    const { status, ...result } = await setAcquisitionTimelineTitle(prisma, id, req.user.id, input.data.timelineTitle);
    res.status(status).json(result);
  } catch (error) {
    if (error?.code === "P2034") return res.status(409).json({ message: "O evento mudou durante a edição. Atualize e tente novamente." });
    next(error);
  }
}

export async function withdrawAcquisitionEventCandidate(req, res, next) {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const input = withdrawalSchema.parse(req.body);
    const { status, ...result } = await withdrawAcquisitionCandidate(prisma, id, req.user.id, input);
    res.status(status).json(result);
  } catch (error) {
    if (error?.code === "P2034") return res.status(409).json({ message: "O candidato mudou durante a operação. Atualize e tente novamente." });
    next(error);
  }
}

export async function submitAcquisitionEventCandidates(req, res, next) {
  try {
    const { events } = eventCandidateBatchSchema.parse(req.body);
    const leadIds = [...new Set(events.map((item) => item.leadId))];
    const sourceIds = [...new Set(events.map((item) => item.sourceId))];
    const [leads, sources] = await Promise.all([
      prisma.acquisitionLead.findMany({ where: { id: { in: leadIds } }, select: { id: true, convertedVenueId: true, convertedVenue: { select: { managerUserId: true, _count: { select: { managerAccesses: true } } } } } }),
      prisma.acquisitionEventSource.findMany({ where: { id: { in: sourceIds } } })
    ]);
    const leadMap = new Map(leads.map((lead) => [lead.id, lead]));
    const sourceMap = new Map(sources.map((source) => [source.id, source]));
    for (const item of events) {
      const lead = leadMap.get(item.leadId);
      const source = sourceMap.get(item.sourceId);
      if (!lead || !source) return res.status(404).json({ message: "Casa ou fonte não encontrada no Aquisição." });
      if (lead.convertedVenue?.managerUserId || lead.convertedVenue?._count.managerAccesses) return res.status(409).json({ message: "A casa já é gerida oficialmente; use o fluxo próprio de eventos." });
      if (item.venueId && item.venueId !== lead.convertedVenueId) return res.status(422).json({ message: "O perfil informado não pertence a esta oportunidade." });
      if (!sourceMatchesEvidence(source, item)) return res.status(422).json({ message: "Fonte indisponível, bloqueada ou divergente da evidência." });
    }
    const saved = await persistCandidateBatch(prisma, events, sourceMap);
    res.status(202).json({ items: saved, publication: "disabled" });
  } catch (error) {
    if (error instanceof CandidateIngestionRejectedError) return res.status(409).json({ message: error.message });
    if (error?.code === "P2002") return res.status(409).json({ message: "Identificador externo já associado a outro candidato. Revise a evidência." });
    next(error);
  }
}

export async function reviewAcquisitionEventCandidate(req, res, next) {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const input = editorialReviewSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const candidate = await tx.acquisitionEventCandidate.findUnique({
        where: { id },
        include: { publishedEvent: { select: { id: true } }, evidences: { include: { source: { select: { leadId: true, type: true, url: true, eligibilityStatus: true, eligibilityNote: true, reviewedAt: true, blockedByAdmin: true } } } } }
      });
      if (!candidate) return { status: 404, message: "Candidato não encontrado." };
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${candidate.leadId}), hashtext(${candidate.eventDate}))::text AS acquired`;
      const current = await tx.acquisitionEventCandidate.findUniqueOrThrow({ where: { id }, include: { publishedEvent: { select: { status: true } }, evidences: { include: { source: { select: { leadId: true, type: true, url: true, eligibilityStatus: true, eligibilityNote: true, reviewedAt: true, blockedByAdmin: true, metadata: true } } } } } });
      if (current.publishedEvent?.status === "confirmed" || current.reimportBlockedAt) {
        return { status: 409, message: "Este evento está publicado ou bloqueado. Confira as ações de curadoria." };
      }
      const evidence = current.evidences.find((item) => item.id === input.evidenceId);
      if (input.decision !== "uncertain" && !evidence) return { status: 422, message: "Selecione uma evidência registrada para a decisão." };
      if (input.decision === "eligible" && !sourceMatchesEvidence(evidence.source, { leadId: current.leadId, sourceType: evidence.source.type, sourceUrl: evidence.sourceUrl })) return { status: 409, message: "A fonte da evidência não está elegível ou a URL diverge da fonte revisada." };
      const globalKey = evidence?.source.metadata?.globalSourceKey;
      if (input.decision === "eligible" && globalKey) {
        const approval = await tx.garimpeiroGlobalSource.findUnique({ where: { key: globalKey } });
        if (!approval?.enabled) return { status: 409, message: "Ative a fonte geral antes de aprovar este candidato." };
      }
      const classified = classifyAcquisitionEvent(current.normalizedPayload);
      if (input.decision === "eligible" && (!classified.signals.title.length || classified.signals.outOfScope.length || classified.reason === "conflicting_genres" || classified.decision === "not_eligible")) {
        return { status: 422, message: "O título/gênero do evento não confirma o recorte editorial ou há conflito. Mantenha em revisão." };
      }
      const manualReview = input.decision === "uncertain" && !trustedEditorialSourceKeys.includes(current.evidences.find(
        (item) => item.sourceId === current.normalizedPayload?.sourceId
      )?.source.metadata?.globalSourceKey) ? null : {
        decision: input.decision, reason: input.reason, evidenceId: evidence?.id ?? null,
        reviewerId: req.user.id, reviewedAt: new Date().toISOString(), payloadDigest: editorialPayloadDigest(current.normalizedPayload)
      };
      const editorialResult = manualReview
        ? editorialWithCurrentReview(current.normalizedPayload, { manualReview })
        : classified;
      const processingStatus = editorialProcessingStatus(editorialResult, current.dedupeResult);
      const updated = await tx.acquisitionEventCandidate.update({ where: { id }, data: { editorialResult, processingStatus } });
      return { item: updated, leadId: current.leadId, previousDecision: current.editorialResult?.decision || "uncertain" };
    });
    if (result.status) return res.status(result.status).json({ message: result.message });
    await recordAuditEvent({ req, action: "acquisition.event_candidate_editorial_reviewed", subjectType: "acquisition_event_candidate", subjectId: id, metadata: { leadId: result.leadId, decision: input.decision, previousDecision: result.previousDecision, evidenceId: input.evidenceId } });
    res.json({ item: result.item, publication: "disabled" });
  } catch (error) { next(error); }
}
