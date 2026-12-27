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

export function hasCandidateStartPassed(date, time, now = new Date()) {
  if (!date) return false;
  const local = localDateAndTime(now);
  return time ? `${date}T${time}` <= `${local.date}T${local.time}` : date < local.date;
}

function publicHost(value) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
}

export function assessCandidateReadiness(candidate, lead, identityConflictIds = [], now = new Date()) {
  const reasons = [];
  const payload = candidate.normalizedPayload || {};
  if (candidate.editorialResult?.decision !== "eligible") reasons.push("editorial_unconfirmed");
  if (hasCandidateStartPassed(candidate.eventDate, candidate.startTime, now)) {
    reasons.push(candidate.startTime ? "event_start_passed" : "event_date_passed");
  }
  if (candidate.dedupeResult?.decision !== "no_match") reasons.push("dedupe_unconfirmed");
  if (!candidate.evidences?.length) reasons.push("source_evidence_missing");
  if (candidate.evidences?.some((evidence) => evidence.source?.blockedByAdmin || evidence.source?.eligibilityStatus !== "eligible")) reasons.push("source_ineligible");
  if (!lead?.venueName || !lead?.city || !acquisitionStreetAndNumber(lead)) reasons.push("venue_identity_incomplete");
  if (identityConflictIds.length) reasons.push("venue_identity_conflict");
  const officialHost = publicHost(lead?.websiteUrl);
  if (!lead?.discoveryKey && (!officialHost || !candidate.evidences?.some((evidence) =>
    ["official_site", "official_agenda"].includes(evidence.source?.type) &&
    evidence.source?.eligibilityStatus === "eligible" && !evidence.source?.blockedByAdmin &&
    publicHost(evidence.sourceUrl) === officialHost
  ))) reasons.push("venue_official_domain_unverified");
  if (lead?.discoveryKey ? !lead.discoveryVerifiedAt : !hasCurrentVenueIdentityVerification(lead, now)) reasons.push("venue_identity_unverified");
  if (!lead?.convertedVenueId) reasons.push("venue_profile_missing");
  else if (lead.discoveryKey ? (
    acquisitionStreetAndNumber(lead) !== acquisitionStreetAndNumber(lead.convertedVenue) ||
    normalizeVenueIdentity(lead.city) !== normalizeVenueIdentity(lead.convertedVenue?.city)
  ) : !convertedVenueMatches(lead)) reasons.push("venue_identity_mismatch");
  if (lead?.convertedVenue?.managerUserId || lead?.convertedVenue?._count?.managerAccesses) reasons.push("venue_claimed");
  if (payload.venueId && payload.venueId !== lead?.convertedVenueId) reasons.push("venue_id_mismatch");
  return { readyForPublication: reasons.length === 0, reasons };
}
