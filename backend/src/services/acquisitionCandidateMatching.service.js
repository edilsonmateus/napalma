const saoPauloParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function artistOverlap(first = [], second = []) {
  const names = new Set(first.map(normalize).filter(Boolean));
  return second.some((name) => names.has(normalize(name)));
}

function similarEventTitle(first, second) {
  const ignored = new Set(["a", "as", "o", "os", "de", "da", "do", "das", "dos", "em", "na", "no", "nas", "nos", "e"]);
  const tokens = (value) => new Set(normalize(value).split(" ").filter((part) => part.length > 1 && !ignored.has(part)));
  const left = tokens(first);
  const right = tokens(second);
  if (Math.min(left.size, right.size) < 2) return false;
  const shared = [...left].filter((part) => right.has(part)).length;
  return shared >= 2 && shared / Math.min(left.size, right.size) >= 0.8;
}

export function localDateAndTime(value) {
  const parts = Object.fromEntries(saoPauloParts.formatToParts(value).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function occurrenceOnDate(event, date) {
  if (!event.isRecurring) {
    const local = localDateAndTime(event.startDate);
    return local.date === date ? { ...local, time: event.startTimeKnown === false ? null : local.time } : null;
  }
  const weekday = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"][new Date(`${date}T12:00:00Z`).getUTCDay()];
  if (!event.recurrenceDays?.includes(weekday)) return null;
  if (localDateAndTime(event.startDate).date > date) return null;
  if (event.recurrenceUntil && localDateAndTime(event.recurrenceUntil).date < date) return null;
  if (event.recurrenceExceptions?.some((exception) => localDateAndTime(exception).date === date)) return null;
  return { date, time: event.recurrenceStartTime || localDateAndTime(event.startDate).time };
}

export function sourcePriority(type) {
  return { official_site: 5, official_agenda: 5, public_event_page: 3, ticket_page: 2, aggregator: 1, other: 0 }[type] ?? 0;
}

export function shouldReplaceCanonical(existing, incoming) {
  if (!existing) return true;
  const priorPriority = sourcePriority(existing.sourceType);
  const nextPriority = sourcePriority(incoming.sourceType);
  if (nextPriority !== priorPriority) return nextPriority > priorPriority;
  return existing.sourceId === incoming.sourceId && new Date(incoming.observedAt).getTime() > new Date(existing.observedAt).getTime();
}

export function materialSourceConflicts(existing, incoming) {
  if (!existing || existing.sourceId === incoming.sourceId) return [];
  const conflicts = [];
  if (existing.endTime && incoming.endTime && existing.endTime !== incoming.endTime) conflicts.push("end_time");
  const first = existing.price || {};
  const second = incoming.price || {};
  if (first.type && second.type && first.type !== "unknown" && second.type !== "unknown") {
    if (first.type !== second.type || (first.type === "paid" && (first.min !== null && second.min !== null && first.min !== second.min || first.max !== null && second.max !== null && first.max !== second.max))) conflicts.push("price");
  }
  return conflicts;
}

// Approximate matches are warnings only. They must never merge two events or authorize publication.
export function assessCandidateMatches(item, candidates = [], events = []) {
  const candidateIds = [];
  const officialEventIds = [];
  const title = normalize(item.title);
  for (const candidate of candidates) {
    if (candidate.eventDate !== item.date) continue;
    const payload = candidate.normalizedPayload || {};
    const sameTitle = title && (title === normalize(candidate.title) || similarEventTitle(item.title, candidate.title));
    const sameArtist = artistOverlap(item.artists, payload.artists);
    const sameStart = Boolean(item.startTime && candidate.startTime && item.startTime === candidate.startTime);
    if (!sameTitle && !sameArtist && !sameStart) continue;
    // A different start time is a material conflict even if other details match.
    if (sameTitle || sameStart) candidateIds.push(candidate.id);
  }
  for (const event of events) {
    const local = occurrenceOnDate(event, item.date);
    if (!local) continue;
    const sameTitle = title && (title === normalize(event.title) || similarEventTitle(item.title, event.title));
    // Existing recurrence expansion uses the server timezone; until that is unified,
    // any occurrence on this venue/day requires review before an automatic publication.
    if (event.isRecurring || sameTitle || (item.startTime && item.startTime === local.time)) officialEventIds.push(event.id);
  }
  return {
    decision: candidateIds.length || officialEventIds.length ? "needs_review" : "no_match",
    candidateIds: [...new Set(candidateIds)].sort(),
    officialEventIds: [...new Set(officialEventIds)].sort(),
    reason: officialEventIds.length ? "existing_platform_event" : candidateIds.length ? "possible_candidate_duplicate" : null
  };
}
