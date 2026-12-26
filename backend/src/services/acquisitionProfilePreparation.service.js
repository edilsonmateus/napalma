import { assessCandidateReadiness } from "./acquisitionCandidateReadiness.service.js";
import { acquisitionAddressNumber, acquisitionLeadIdentityConflicts, acquisitionStreetAndNumber } from "./acquisitionVenueIdentity.service.js";
import { VENUE_CREATION_ORIGIN, initialVenueVisibilityFor } from "./venueVisibility.service.js";

export const GARIMPEIRO_PROFILE_ORIGIN = "garimpeiro";

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(r|r\.)\b/g, "rua").replace(/\b(av|av\.)\b/g, "avenida").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function slugify(value) {
  return normalize(value).replace(/ /g, "-");
}

function fullAddress(lead) {
  const street = String(lead.address || "").trim();
  const number = acquisitionAddressNumber(lead);
  if (!number) return null;
  const address = new RegExp(`(?:^|\\D)${number}(?:\\D|$)`, "i").test(street)
    ? street : `${street}, ${number}`;
  return [address, lead.addressComplement].filter(Boolean).join(", ");
}

export function assessAcquisitionProfilePreparation(lead, otherLeads = [], venues = []) {
  const reasons = [];
  if (lead.convertedVenueId) return { ready: false, reasons: ["venue_already_linked"], supportingCandidateIds: [], duplicateVenueIds: [], conflictingLeadIds: [], slug: null, address: null };
  if (!lead.venueName || !acquisitionStreetAndNumber(lead) || !lead.city || !lead.neighborhood || !lead.region) reasons.push("venue_identity_incomplete");
  const conflicts = acquisitionLeadIdentityConflicts(lead, otherLeads);
  if (conflicts.length) reasons.push("acquisition_identity_conflict");
  const slug = slugify(lead.venueName);
  if (!slug) reasons.push("venue_name_invalid");
  const address = fullAddress(lead);
  const duplicateVenues = venues.filter((venue) =>
    venue.slug === slug ||
    normalize(venue.name) === normalize(lead.venueName) ||
    normalize(venue.city) === normalize(lead.city) && address && acquisitionStreetAndNumber(venue) === acquisitionStreetAndNumber(lead)
  );
  if (duplicateVenues.length) reasons.push("catalog_identity_conflict");
  const supportingCandidates = (lead.eventCandidates || []).filter((candidate) => {
    const readiness = assessCandidateReadiness(candidate, lead, conflicts);
    return candidate.editorialResult?.manualReview?.decision === "eligible" &&
      readiness.reasons.length === 1 && readiness.reasons[0] === "venue_profile_missing";
  });
  if (!supportingCandidates.length) reasons.push("no_reviewed_candidate_with_official_evidence");
  return { ready: reasons.length === 0, reasons, supportingCandidateIds: supportingCandidates.map((item) => item.id), duplicateVenueIds: duplicateVenues.map((item) => item.id), conflictingLeadIds: conflicts, slug, address };
}

const leadInclude = {
  eventCandidates: { include: { evidences: { include: { source: true } } } },
  identityVerifications: { orderBy: { verifiedAt: "desc" }, take: 3, include: { source: true } }
};

export async function prepareAcquisitionVenueDraft(prisma, leadId, state) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}), 7733)::text AS acquired`;
    const lead = await tx.acquisitionLead.findUnique({ where: { id: leadId }, include: leadInclude });
    if (!lead) return { status: 404, reasons: ["lead_not_found"] };
    if (lead.convertedVenueId) return { status: 409, reasons: ["venue_already_linked"], venueId: lead.convertedVenueId };
    const [otherLeads, venues] = await Promise.all([
      tx.acquisitionLead.findMany({ select: { id: true, city: true, address: true, addressNumber: true, websiteUrl: true } }),
      tx.venue.findMany({ where: { OR: [{ city: { equals: lead.city, mode: "insensitive" } }, { name: { equals: lead.venueName, mode: "insensitive" } }, { slug: slugify(lead.venueName) }] }, select: { id: true, slug: true, name: true, address: true, city: true } })
    ]);
    const assessment = assessAcquisitionProfilePreparation(lead, otherLeads, venues);
    if (!assessment.ready) return { status: 422, ...assessment };
    const venue = await tx.venue.create({
      data: {
        name: lead.venueName,
        slug: assessment.slug,
        address: assessment.address,
        neighborhood: lead.neighborhood,
        region: lead.region,
        city: lead.city,
        state,
        latitude: lead.latitude,
        longitude: lead.longitude,
        instagramUrl: lead.instagramUrl,
        openDays: [],
        visibilityStatus: initialVenueVisibilityFor(VENUE_CREATION_ORIGIN.ACQUISITION),
        creationOrigin: GARIMPEIRO_PROFILE_ORIGIN,
        // No owner, manager, producer or creator account is inferred from a public source.
        managerUserId: null,
        createdByUserId: null
      },
      select: { id: true, name: true, visibilityStatus: true, creationOrigin: true }
    });
    await tx.acquisitionLead.update({ where: { id: leadId }, data: { convertedVenueId: venue.id, convertedAt: new Date(), convertedByUserId: null } });
    return { status: 201, venue, supportingCandidateIds: assessment.supportingCandidateIds };
  });
}
