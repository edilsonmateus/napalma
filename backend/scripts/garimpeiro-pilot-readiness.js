import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";
import { leadMonitoringStatus } from "../src/services/acquisitionSources.service.js";
import { assessCandidateReadiness } from "../src/services/acquisitionCandidateReadiness.service.js";
import { acquisitionAddressNumber, acquisitionLeadIdentityConflicts } from "../src/services/acquisitionVenueIdentity.service.js";
import { acquisitionCurationView } from "../src/services/acquisitionCurationView.service.js";

function missingIdentityFields(lead) {
  const missing = [];
  if (!lead.venueName?.trim()) missing.push("venueName");
  if (!lead.city?.trim()) missing.push("city");
  if (!lead.address?.trim()) missing.push("address");
  if (!acquisitionAddressNumber(lead)) missing.push("addressNumber");
  return missing;
}

async function main() {
  const leads = [];
  let cursor;
  do {
    const page = await prisma.acquisitionLead.findMany({
      take: 100,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      include: {
        convertedVenue: { select: { id: true, name: true, address: true, city: true, managerUserId: true, _count: { select: { managerAccesses: true } } } },
        eventSources: { select: {
          id: true, type: true, url: true, eligibilityStatus: true, eligibilityNote: true, reviewedAt: true, blockedByAdmin: true,
          captureRuns: { take: 1, orderBy: [{ startedAt: "desc" }, { id: "desc" }] }
        } },
        identityVerifications: { orderBy: { verifiedAt: "desc" }, take: 3, include: { source: true } },
        eventCandidates: { include: {
          publishedEvent: { select: { status: true, venue: { select: { visibilityStatus: true } } } },
          evidences: { select: { sourceUrl: true, source: { select: { type: true, eligibilityStatus: true, blockedByAdmin: true } } } }
        } }
      }
    });
    leads.push(...page);
    cursor = page.length === 100 ? page.at(-1).id : undefined;
  } while (cursor);

  const houses = leads.map((lead) => {
    const claimed = Boolean(lead.convertedVenue?.managerUserId || lead.convertedVenue?._count.managerAccesses);
    const identityConflicts = acquisitionLeadIdentityConflicts(lead, leads);
    const candidates = lead.eventCandidates.map((candidate) => {
      const readiness = assessCandidateReadiness(candidate, lead, identityConflicts);
      return { candidate, readiness, view: acquisitionCurationView(candidate, readiness) };
    });
    return {
      leadId: lead.id,
      name: lead.venueName,
      claimed,
      convertedVenueId: lead.convertedVenueId,
      missingIdentityFields: missingIdentityFields(lead),
      identityConflictIds: identityConflicts,
      monitoringStatus: leadMonitoringStatus(lead),
      sources: lead.eventSources.map((source) => ({
        id: source.id,
        type: source.type,
        url: source.url,
        eligibilityStatus: source.eligibilityStatus,
        reviewRecorded: Boolean(source.eligibilityNote && source.reviewedAt),
        blockedByAdmin: source.blockedByAdmin,
        lastRun: source.captureRuns[0] ?? null
      })),
      candidates: {
        total: candidates.length,
        ready: candidates.filter(({ candidate, readiness }) => !candidate.publishedEvent && readiness.readyForPublication).length,
        new: candidates.filter(({ view }) => view === "new").length,
        exceptions: candidates.filter(({ view }) => view === "exceptions").length,
        published: candidates.filter(({ candidate }) => candidate.publishedEvent?.status === "confirmed" && candidate.publishedEvent.venue.visibilityStatus === "published").length,
        withdrawn: candidates.filter(({ candidate }) => candidate.withdrawnAt).length,
        reimportBlocked: candidates.filter(({ candidate }) => candidate.reimportBlockedAt).length,
        possibleDuplicates: candidates.filter(({ candidate }) => candidate.dedupeResult?.decision === "needs_review").length,
        blockedReasons: [...new Set(candidates.filter(({ view }) => view === "exceptions").flatMap(({ readiness }) => readiness.reasons))].sort()
      }
    };
  });
  const [demoEvents, automatedEvents, otherEvents] = await Promise.all([
    prisma.event.count({ where: { isDemo: true } }),
    prisma.event.count({ where: { origin: "automated" } }),
    prisma.event.count({ where: { isDemo: false, origin: "manual" } })
  ]);
  const report = {
    generatedAt: new Date().toISOString(),
    summary: {
      houses: houses.length,
      unclaimed: houses.filter((house) => !house.claimed).length,
      identityComplete: houses.filter((house) => !house.missingIdentityFields.length).length,
      sourcesEligibleAndReviewed: houses.flatMap((house) => house.sources).filter((source) => source.eligibilityStatus === "eligible" && source.reviewRecorded && !source.blockedByAdmin).length,
      candidates: houses.reduce((sum, house) => sum + house.candidates.total, 0),
      candidatesReady: houses.reduce((sum, house) => sum + house.candidates.ready, 0),
      housesWithCandidates: houses.filter((house) => house.candidates.total > 0).length,
      sourcesIneligible: houses.flatMap((house) => house.sources).filter((source) => source.eligibilityStatus === "ineligible" || source.blockedByAdmin).length,
      exceptions: houses.reduce((sum, house) => sum + house.candidates.exceptions, 0),
      published: houses.reduce((sum, house) => sum + house.candidates.published, 0),
      withdrawn: houses.reduce((sum, house) => sum + house.candidates.withdrawn, 0),
      reimportBlocked: houses.reduce((sum, house) => sum + house.candidates.reimportBlocked, 0),
      possibleDuplicates: houses.reduce((sum, house) => sum + house.candidates.possibleDuplicates, 0),
      demoEvents,
      automatedEvents,
      otherEvents
    },
    houses
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`Falha na leitura da prontidão do piloto: ${error.message}\n`);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
