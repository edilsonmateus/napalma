export function acquisitionCurationView(candidate, readiness) {
  if (candidate.publishedEvent) return "automated";
  const editorial = candidate.editorialResult;
  const hasException = readiness.reasons.some((reason) => reason !== "editorial_unconfirmed")
    || editorial?.decision === "not_eligible"
    || ["conflicting_genres", "semantic_conflict"].includes(editorial?.reason);
  return hasException ? "exceptions" : "new";
}
