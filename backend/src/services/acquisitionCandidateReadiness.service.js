import { acquisitionStreetAndNumber, normalizeVenueIdentity } from "./acquisitionVenueIdentity.service.js";
import { hasCurrentVenueIdentityVerification } from "./acquisitionVenueIdentityVerification.service.js";
import { localDateAndTime } from "./acquisitionCandidateMatching.service.js";

function convertedVenueMatches(lead) {
  if (!lead?.convertedVenueId || !lead.convertedVenue) return false;
  const venue = lead.convertedVenue;
  const address = acquisitionStreetAndNumber(lead);
  return Boolean(
    address && address === acquisitionStreetAndNumber(venue) &&
    normalizeVenueIdentity(lead.venueName) === normalizeVenueIdentity(venue.name) &&
    normalizeVenueIdentity(lead.city) === normalizeVenueIdentity(venue.city)
  );
}

function publicHost(value) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
}

export function assessCandidateReadiness(candidate, lead, identityConflictIds = [], now = new Date()) {
  const reasons = [];
  const payload = candidate.normalizedPayload || {};
  const local = localDateAndTime(now);
  if (candidate.editorialResult?.decision !== "eligible") reasons.push("editorial_unconfirmed");
  if (!candidate.startTime) reasons.push("start_time_missing");
  if (candidate.eventDate && candidate.startTime &&
    `${candidate.eventDate}T${candidate.startTime}` <= `${local.date}T${local.time}`) reasons.push("event_start_passed");
  if (candidate.endTime && candidate.startTime && candidate.endTime <= candidate.startTime) reasons.push("end_date_ambiguous");
  if (candidate.dedupeResult?.decision !== "no_match") reasons.push("dedupe_unconfirmed");
  if (!candidate.evidences?.length) reasons.push("source_evidence_missing");
  if (candidate.evidences?.some((evidence) => evidence.source?.blockedByAdmin || evidence.source?.eligibilityStatus !== "eligible")) reasons.push("source_ineligible");
  if (!lead?.venueName || !lead?.city || !acquisitionStreetAndNumber(lead)) reasons.push("venue_identity_incomplete");
  if (identityConflictIds.length) reasons.push("venue_identity_conflict");
  const officialHost = publicHost(lead?.websiteUrl);
  if (!officialHost || !candidate.evidences?.some((evidence) =>
    ["official_site", "official_agenda"].includes(evidence.source?.type) &&
    evidence.source?.eligibilityStatus === "eligible" && !evidence.source?.blockedByAdmin &&
    publicHost(evidence.sourceUrl) === officialHost
  )) reasons.push("venue_official_domain_unverified");
  if (!hasCurrentVenueIdentityVerification(lead, now)) reasons.push("venue_identity_unverified");
  if (!lead?.convertedVenueId) reasons.push("venue_profile_missing");
  else if (!convertedVenueMatches(lead)) reasons.push("venue_identity_mismatch");
  if (lead?.convertedVenue?.managerUserId || lead?.convertedVenue?._count?.managerAccesses) reasons.push("venue_claimed");
  if (payload.venueId && payload.venueId !== lead?.convertedVenueId) reasons.push("venue_id_mismatch");
  return { readyForPublication: reasons.length === 0, reasons };
}
