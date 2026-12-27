import { assessCandidateReadiness } from "./acquisitionCandidateReadiness.service.js";
import { acquisitionLeadIdentityConflicts } from "./acquisitionVenueIdentity.service.js";
import { editorialWithCurrentReview } from "./acquisitionEditorial.service.js";
import { assessCandidateMatches, localDateAndTime } from "./acquisitionCandidateMatching.service.js";
import { eventCandidateSchema, findEventsOnCandidateDate, sourceMatchesEvidence } from "./eventCandidateIngestion.service.js";
import { GARIMPEIRO_PROFILE_ORIGIN } from "./acquisitionProfilePreparation.service.js";
import { assignAcquisitionDefaultPoster } from "./acquisitionDefaultPoster.service.js";

export function acquisitionPublicationEnabled() {
  if (process.env.NODE_ENV === "production") return process.env.GARIMPEIRO_PUBLICATION_ENABLED === "true";
  return process.env.GARIMPEIRO_LOCAL_PUBLICATION_ENABLED === "true";
}

const includes = {
  lead: { include: {
    identityVerifications: { orderBy: { verifiedAt: "desc" }, take: 3, include: { source: true } },
    convertedVenue: { include: { _count: { select: { managerAccesses: true } } } }
  } },
  evidences: { include: { source: true } },
  publishedEvent: { select: { id: true, status: true, origin: true, posterImageUrl: true, imageUrl: true } }
};

async function withCandidate(prisma, id, action) {
  return prisma.$transaction(async (tx) => {
    const location = await tx.acquisitionEventCandidate.findUnique({ where: { id }, select: { leadId: true, eventDate: true } });
    if (!location) return { status: 404, reasons: ["candidate_not_found"] };
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${location.leadId}), hashtext(${location.eventDate}))::text AS acquired`;
    const candidate = await tx.acquisitionEventCandidate.findUniqueOrThrow({ where: { id }, include: includes });
    return action(tx, candidate);
  }, { isolationLevel: "Serializable" });
}

function saoPauloInstant(date, time) {
  const instant = new Date(`${date}T${time}:00-03:00`);
  const local = localDateAndTime(instant);
  return local.date === date && local.time === time ? instant : null;
}

export async function publishAcquisitionCandidate(prisma, id, actorUserId) {
  if (!acquisitionPublicationEnabled()) return { status: 409, reasons: ["publication_disabled"] };
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await publishCandidate(prisma, id, actorUserId);
    } catch (error) {
      if (error?.code !== "P2034" || attempt >= 4) throw error;
    }
  }
}

export async function setAcquisitionTimelineTitle(prisma, id, actorUserId, timelineTitle) {
  return withCandidate(prisma, id, async (tx, candidate) => {
    const event = candidate.publishedEvent;
    if (event && event.origin !== "automated") return { status: 409, reasons: ["invalid_event_origin"] };
    if (timelineTitle !== candidate.timelineTitle) {
      await tx.acquisitionEventCandidate.update({ where: { id }, data: { timelineTitle } });
      if (event) await tx.event.update({ where: { id: event.id }, data: { timelineTitle } });
      await tx.auditLog.create({ data: {
        actorUserId, action: "acquisition.timeline_title_updated",
        subjectType: event ? "event" : "acquisition_event_candidate", subjectId: event?.id ?? id,
        metadata: { candidateId: id, previousTitle: candidate.timelineTitle, timelineTitle }
      } });
    }
    return { status: 200, timelineTitle };
  });
}

function publishCandidate(prisma, id, actorUserId) {
  return withCandidate(prisma, id, async (tx, candidate) => {
    if (candidate.reimportBlockedAt) return { status: 409, reasons: ["reimport_blocked"] };
    if (candidate.publishedEvent?.status === "confirmed") return { status: 200, eventId: candidate.publishedEvent.id };
    if (candidate.withdrawnAt && candidate.lastObservedAt <= candidate.withdrawnAt) {
      return { status: 409, reasons: ["new_observation_required"] };
    }
    const parsed = eventCandidateSchema.safeParse(candidate.normalizedPayload);
    if (!parsed.success) return { status: 422, reasons: ["invalid_candidate"] };
    const payload = parsed.data;
    const { lead } = candidate;
    const venue = lead.convertedVenue;
    const evidence = candidate.evidences.find((item) => item.sourceId === payload.sourceId &&
      sourceMatchesEvidence(item.source, payload) && sourceMatchesEvidence(item.source, { ...payload, sourceUrl: item.sourceUrl }));
    const globalKey = evidence?.source.metadata?.globalSourceKey;
    const globalApproval = globalKey ? await tx.garimpeiroGlobalSource.findUnique({ where: { key: globalKey } }) : null;
    const editorial = editorialWithCurrentReview(payload, candidate.editorialResult, globalApproval?.enabled ? globalKey : undefined);
    const automaticallyApproved = editorial.reason === "trusted_editorial_source";
    const type = { samba: "roda_samba", pagode: "pagode", "samba-rock": "samba_rock" }[editorial.genres[0]]
      || (automaticallyApproved ? "roda_samba" : null);
    const leads = await tx.acquisitionLead.findMany({ select: { id: true, city: true, address: true, addressNumber: true, websiteUrl: true } });
    const readiness = assessCandidateReadiness({ ...candidate, editorialResult: editorial }, lead, acquisitionLeadIdentityConflicts(lead, leads));
    const reasons = [...readiness.reasons];
    if (!type || (!automaticallyApproved && editorial.manualReview?.evidenceId !== evidence?.id) ||
      (!automaticallyApproved && !editorial.manualReview)) reasons.push("editorial_unconfirmed");
    if (!evidence || (!["official_site", "official_agenda"].includes(payload.sourceType) &&
      !(payload.sourceType === "aggregator" && globalApproval?.enabled))) reasons.push("source_ineligible");
    if (venue?.visibilityStatus === "paused" || (venue?.visibilityStatus === "draft" && venue.creationOrigin !== GARIMPEIRO_PROFILE_ORIGIN)) {
      reasons.push("venue_visibility_restricted");
    }
    if (reasons.length) return { status: 422, reasons: [...new Set(reasons)] };
    const [peers, events] = await Promise.all([
      tx.acquisitionEventCandidate.findMany({ where: { leadId: lead.id, eventDate: payload.date, id: { not: id } } }),
      findEventsOnCandidateDate(tx, venue.id, payload.date, id)
    ]);
    if (assessCandidateMatches(payload, peers, events).decision !== "no_match") {
      return { status: 409, reasons: ["dedupe_unconfirmed"] };
    }
    const startTimeKnown = Boolean(payload.startTime);
    // Date-only events use local midnight as a calendar and sorting anchor.
    const startDate = saoPauloInstant(payload.date, payload.startTime ?? "00:00");
    if (!startDate) return { status: 422, reasons: ["invalid_candidate_time"] };
    const reportedEnd = startTimeKnown && payload.endTime ? saoPauloInstant(payload.date, payload.endTime) : null;
    const endDate = reportedEnd > startDate ? reportedEnd : null;
    const data = {
      title: payload.title, timelineTitle: candidate.timelineTitle, type, tags: editorial.genres, startDate, startTimeKnown, endDate,
      ticketType: payload.price.type, priceMin: payload.price.min, priceMax: payload.price.max, ticketUrl: payload.ticketUrl,
      status: "confirmed", acquisitionSourceUrl: evidence.sourceUrl, acquisitionObservedAt: evidence.observedAt
    };
    if (!candidate.publishedEvent?.posterImageUrl && !candidate.publishedEvent?.imageUrl) {
      const poster = await assignAcquisitionDefaultPoster(tx);
      if (poster) data.posterImageUrl = poster.imageUrl;
    }
    const event = candidate.publishedEvent
      ? await tx.event.update({ where: { id: candidate.publishedEvent.id, origin: "automated" }, data })
      : await tx.event.create({ data: { ...data, venueId: venue.id, origin: "automated", acquisitionCandidateId: id } });
    if (venue.visibilityStatus === "draft") {
      await tx.venue.update({ where: { id: venue.id }, data: { visibilityStatus: "published", visibilityChangedAt: new Date() } });
    }
    await tx.acquisitionEventCandidate.update({ where: { id }, data: { withdrawnAt: null } });
    await tx.auditLog.create({ data: {
      actorUserId, action: "acquisition.event_published", subjectType: "event", subjectId: event.id,
      metadata: { candidateId: id, sourceId: evidence.sourceId, environment: process.env.NODE_ENV === "production" ? "production" : "development" }
    } });
    return { status: 200, eventId: event.id };
  });
}

export async function withdrawAcquisitionCandidate(prisma, id, actorUserId, { reason, blockReimport }) {
  return withCandidate(prisma, id, async (tx, candidate) => {
    const event = candidate.publishedEvent;
    if (event?.origin !== "automated") return { status: 409, reasons: ["published_event_missing"] };
    const now = new Date();
    if (candidate.withdrawnAt && (!blockReimport || candidate.reimportBlockedAt)) return { status: 200, eventId: event.id };
    await tx.event.update({ where: { id: event.id, origin: "automated" }, data: { status: "draft" } });
    await tx.eventReminder.updateMany({
      where: { eventId: event.id, status: { in: ["PENDING", "PROCESSING"] } },
      data: { status: "CANCELLED", cancelledAt: now, failureReason: "acquisition_event_withdrawn" }
    });
    await tx.acquisitionEventCandidate.update({ where: { id }, data: {
      withdrawnAt: candidate.withdrawnAt ?? now,
      ...(blockReimport ? { reimportBlockedAt: now } : {})
    } });
    await tx.auditLog.create({ data: {
      actorUserId, action: blockReimport ? "acquisition.event_withdrawn_and_blocked" : "acquisition.event_withdrawn",
      subjectType: "event", subjectId: event.id, metadata: { candidateId: id, reason }
    } });
    return { status: 200, eventId: event.id };
  });
}
