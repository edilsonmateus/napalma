import { createHash } from "node:crypto";
import { load } from "cheerio";
import { acquisitionStreetAndNumber, normalizeVenueIdentity as normalize } from "./acquisitionVenueIdentity.service.js";
import { fetchPublicHtml } from "./publicHtmlFetch.service.js";

const IDENTITY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const OFFICIAL_TYPES = new Set(["official_site", "official_agenda"]);

function host(value) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
}

export function acquisitionVenueIdentityDigest(lead) {
  const identity = [normalize(lead.venueName), acquisitionStreetAndNumber(lead), normalize(lead.neighborhood), normalize(lead.city), host(lead.websiteUrl)];
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

export function sourceCanVerifyVenueIdentity(lead, source) {
  return Boolean(source?.leadId === lead?.id && OFFICIAL_TYPES.has(source.type) && source.eligibilityStatus === "eligible" &&
    source.reviewedAt && source.eligibilityNote && !source.blockedByAdmin && host(lead.websiteUrl) &&
    host(source.url) === host(lead.websiteUrl));
}

export function matchVenueIdentityInHtml(lead, html) {
  const $ = load(html);
  $("script, style, noscript, template, [hidden], [aria-hidden=true]").remove();
  $("br, p, div, h1, h2, h3, li").append(" ");
  const body = ` ${normalize($("body").text())} `;
  const address = acquisitionStreetAndNumber(lead);
  const name = normalize(lead.venueName);
  const neighborhood = normalize(lead.neighborhood);
  const city = normalize(lead.city);
  const addressWindows = address ? body.split(` ${address} `).slice(1).map((part) => ` ${part.slice(0, 100)}`) : [];
  const matchesNeighborhood = addressWindows.filter((part) => neighborhood && part.includes(` ${neighborhood} `));
  const matchesCity = matchesNeighborhood.some((part) => city && part.includes(` ${city} `));
  const reasons = [];
  if (!name || !body.includes(` ${name} `)) reasons.push("official_name_missing");
  if (!addressWindows.length) reasons.push("official_address_missing");
  if (!matchesNeighborhood.length) reasons.push("official_neighborhood_missing");
  if (!matchesCity) reasons.push("official_city_missing");
  return {
    matched: reasons.length === 0,
    reasons,
    pageSha256: createHash("sha256").update(html).digest("hex"),
    evidenceExcerpt: reasons.length ? "" : `${name} · ${address} · ${neighborhood} · ${city}`
  };
}

export function currentVenueIdentityVerification(lead, now = new Date()) {
  if (!lead) return null;
  const digest = acquisitionVenueIdentityDigest(lead);
  const checkedSources = new Set();
  for (const item of lead.identityVerifications || []) {
    if (checkedSources.has(item.sourceId)) continue;
    checkedSources.add(item.sourceId);
    const age = now.getTime() - new Date(item.verifiedAt).getTime();
    if (age >= 0 && age <= IDENTITY_MAX_AGE_MS && item.evidenceExcerpt !== "" && item.identityDigest === digest &&
      item.sourceUrl === item.source?.url && sourceCanVerifyVenueIdentity(lead, item.source)) return item;
  }
  return null;
}

export function hasCurrentVenueIdentityVerification(lead, now) {
  return Boolean(currentVenueIdentityVerification(lead, now));
}

export async function verifyAcquisitionVenueIdentity(prisma, leadId, sourceId, actorUserId) {
  const [lead, source] = await Promise.all([
    prisma.acquisitionLead.findUnique({ where: { id: leadId } }),
    prisma.acquisitionEventSource.findUnique({ where: { id: sourceId } })
  ]);
  if (!lead) return { status: 404, reasons: ["lead_not_found"] };
  if (!sourceCanVerifyVenueIdentity(lead, source)) return { status: 422, reasons: ["official_source_not_eligible"] };
  const identityDigest = acquisitionVenueIdentityDigest(lead);
  const sourceUrl = source.url;
  let html;
  try { html = await fetchPublicHtml(sourceUrl); }
  catch { return { status: 502, reasons: ["official_source_unavailable"] }; }
  const match = matchVenueIdentityInHtml(lead, html);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}), 7734)::text AS acquired`;
    const [currentLead, currentSource] = await Promise.all([
      tx.acquisitionLead.findUnique({ where: { id: leadId } }),
      tx.acquisitionEventSource.findUnique({ where: { id: sourceId } })
    ]);
    if (!currentLead || acquisitionVenueIdentityDigest(currentLead) !== identityDigest || currentSource?.url !== sourceUrl ||
      !sourceCanVerifyVenueIdentity(currentLead, currentSource)) return { status: 409, reasons: ["identity_changed_during_verification"] };
    const existing = await tx.acquisitionVenueIdentityVerification.findFirst({
      where: { leadId, sourceId },
      orderBy: { verifiedAt: "desc" }
    });
    const reused = existing?.sourceUrl === sourceUrl && existing.identityDigest === identityDigest &&
      existing.pageSha256 === match.pageSha256 && Boolean(existing.evidenceExcerpt) === match.matched &&
      existing.verifiedAt.getTime() >= Date.now() - IDENTITY_MAX_AGE_MS;
    const item = reused ? existing : await tx.acquisitionVenueIdentityVerification.create({
      data: { leadId, sourceId, sourceUrl, identityDigest, pageSha256: match.pageSha256, evidenceExcerpt: match.evidenceExcerpt, verifiedByUserId: actorUserId || null }
    });
    if (!match.matched) return { status: 422, reasons: match.reasons };
    return { status: reused ? 200 : 201, item, reused };
  });
}
