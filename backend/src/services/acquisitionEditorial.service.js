import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const taxonomy = JSON.parse(readFileSync(new URL("../config/acquisitionEditorialTaxonomy.json", import.meta.url), "utf8"));

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function containsTerm(text, term) {
  const candidate = ` ${normalize(text)} `;
  return candidate.includes(` ${normalize(term)} `);
}

export function classifyAcquisitionEvent(item) {
  const titleAndGenres = [item.title, ...(item.genres || [])].join(" ");
  const context = [titleAndGenres, ...(item.evidence || [])].join(" ");
  const titleSignals = Object.entries(taxonomy.genres).flatMap(([genre, terms]) => terms.filter((term) => containsTerm(titleAndGenres, term)).map((term) => ({ genre, term })));
  // A venue name in an evidence excerpt (e.g. "Vila do Samba") is not a genre signal for the event.
  const positive = titleSignals;
  const negative = taxonomy.outOfScope.filter((term) => containsTerm(context, term));
  const semantic = item.semanticAssessment || null;
  const semanticStrong = semantic?.confidence >= taxonomy.semanticMinConfidence && semantic.evidenceIndexes?.length > 0;

  let decision = "uncertain";
  let reason = "insufficient_context";
  if (positive.length && negative.length) reason = "conflicting_genres";
  else if (negative.length && semantic?.decision === "eligible") reason = "semantic_conflict";
  else if (negative.length) { decision = "not_eligible"; reason = "out_of_scope_genre"; }
  else if (positive.length && semanticStrong && semantic.decision === "eligible") { decision = "eligible"; reason = "explicit_and_semantic_match"; }
  else if (!positive.length && semanticStrong && semantic.decision === "eligible") { decision = "eligible"; reason = "semantic_match"; }
  else if (semanticStrong && semantic.decision === "not_eligible") { decision = "not_eligible"; reason = "semantic_out_of_scope"; }
  else if (positive.length) reason = "semantic_confirmation_missing";

  return {
    decision, reason,
    genres: [...new Set(positive.map((signal) => signal.genre))],
    signals: { title: titleSignals, explicit: positive, outOfScope: negative, semantic: semantic ? { decision: semantic.decision, confidence: semantic.confidence, provider: semantic.provider, evidenceIndexes: semantic.evidenceIndexes } : null },
    confidence: semanticStrong ? Math.min(item.confidence, semantic.confidence) : item.confidence,
    taxonomyVersion: taxonomy.version
  };
}

export function editorialPayloadDigest(item) {
  const fields = ["sourceId", "sourceUrl", "sourceType", "title", "artists", "date", "startTime", "endTime", "genres", "price", "ticketUrl", "evidence"];
  const canonicalize = (value) => Array.isArray(value) ? value.map(canonicalize) : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])])) : value;
  return createHash("sha256").update(JSON.stringify(canonicalize(Object.fromEntries(fields.map((field) => [field, item?.[field] ?? null]))))).digest("hex");
}

export const trustedEditorialSourceKeys = ["onde-tem-pagode", "samba-cidade"];

export function editorialWithCurrentReview(item, previousResult, trustedSourceKey) {
  const classified = classifyAcquisitionEvent(item);
  const review = previousResult?.manualReview;
  if (review?.payloadDigest === editorialPayloadDigest(item) &&
    (review.decision !== "eligible" || (classified.signals.title.length && classified.decision !== "not_eligible" && classified.reason !== "conflicting_genres"))) {
    return { ...classified, decision: review.decision, reason: `admin_${review.decision}`, manualReview: review };
  }
  if (trustedEditorialSourceKeys.includes(trustedSourceKey) && !classified.signals.outOfScope.length && classified.decision !== "not_eligible") {
    return { ...classified, decision: "eligible", reason: "trusted_editorial_source", trustedSourceKey };
  }
  return classified;
}

export function editorialProcessingStatus(result, dedupeResult) {
  if (result.decision === "not_eligible") return "not_eligible";
  if (dedupeResult?.decision === "needs_review") return "needs_review";
  return result.decision === "eligible" ? "eligible_unvalidated" : "needs_review";
}
