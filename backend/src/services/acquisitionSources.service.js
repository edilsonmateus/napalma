import { isIP } from "node:net";

const RESERVED_HOSTS = /(^localhost$|\.localhost$|\.local$|\.internal$|\.test$|\.invalid$|\.example$)/i;

export function normalizePublicSourceUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.port || url.username || url.password || !host.includes(".") || isIP(host) || RESERVED_HOSTS.test(host)) return null;
    url.hash = "";
    url.hostname = host;
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    url.searchParams.sort();
    return url.toString();
  } catch {
    return null;
  }
}

export function sourceUrlKey(value) {
  return normalizePublicSourceUrl(value);
}

export function leadMonitoringStatus(lead) {
  const sources = lead.eventSources || [];
  if (!sources.length) return "source_discovery_needed";
  if (sources.some((item) => item.eligibilityStatus === "eligible" && !item.blockedByAdmin)) return "sources_ready";
  if (sources.some((item) => item.eligibilityStatus === "pending_review" && !item.blockedByAdmin)) return "sources_pending_review";
  return "no_eligible_source";
}

export async function syncLeadWebsiteSource(tx, leadId, websiteUrl) {
  const current = await tx.acquisitionEventSource.findFirst({ where: { leadId, isWebsite: true }, include: { _count: { select: { evidences: true, captureRuns: true, identityVerifications: true } } } });
  const hasHistory = Boolean(current?._count?.evidences || current?._count?.captureRuns || current?._count?.identityVerifications);
  if (!websiteUrl) {
    if (current) {
      if (hasHistory) await tx.acquisitionEventSource.update({ where: { id: current.id }, data: { isWebsite: false, blockedByAdmin: true } });
      else await tx.acquisitionEventSource.delete({ where: { id: current.id } });
    }
    return;
  }
  const urlKey = sourceUrlKey(websiteUrl);
  if (current?.urlKey === urlKey) return;
  const sameUrl = await tx.acquisitionEventSource.findUnique({ where: { leadId_urlKey: { leadId, urlKey } } });
  if (sameUrl && sameUrl.id !== current?.id) {
    // Promote the already registered source instead of duplicating a URL.
    if (current) {
      if (hasHistory) await tx.acquisitionEventSource.update({ where: { id: current.id }, data: { isWebsite: false, blockedByAdmin: true } });
      else await tx.acquisitionEventSource.delete({ where: { id: current.id } });
    }
    await tx.acquisitionEventSource.update({ where: { id: sameUrl.id }, data: { isWebsite: true, type: "official_site", eligibilityStatus: "pending_review", eligibilityNote: null, reviewedAt: null, reviewedByUserId: null, blockedByAdmin: false } });
    return;
  }
  if (current) {
    if (hasHistory) {
      await tx.acquisitionEventSource.update({ where: { id: current.id }, data: { isWebsite: false, blockedByAdmin: true } });
      await tx.acquisitionEventSource.create({ data: { leadId, type: "official_site", url: websiteUrl, urlKey, isWebsite: true } });
      return;
    }
    await tx.acquisitionEventSource.update({
      where: { id: current.id },
      data: { url: websiteUrl, urlKey, type: "official_site", eligibilityStatus: "pending_review", eligibilityNote: null, reviewedAt: null, reviewedByUserId: null, blockedByAdmin: false, lastCheckedAt: null, lastSuccessAt: null, lastErrorAt: null, lastError: null }
    });
  } else {
    await tx.acquisitionEventSource.create({ data: { leadId, type: "official_site", url: websiteUrl, urlKey, isWebsite: true } });
  }
}
