import { describe, expect, it, vi } from "vitest";
import { leadMonitoringStatus, normalizePublicSourceUrl, syncLeadWebsiteSource } from "./acquisitionSources.service.js";

describe("acquisition source catalog", () => {
  it("accepts only public HTTPS addresses as catalog entries", () => {
    expect(normalizePublicSourceUrl("https://WWW.Example.com/agenda/#shows")).toBe("https://www.example.com/agenda");
    for (const value of ["http://venue.com/agenda", "https://localhost/", "https://127.0.0.1/", "https://[::1]/", "https://intranet.local/", "https://user:pass@venue.com/", "file:///etc/passwd"]) {
      expect(normalizePublicSourceUrl(value)).toBeNull();
    }
  });

  it("treats every acquisition lead as a discovery candidate without a manual opt in", () => {
    expect(leadMonitoringStatus({ eventSources: [] })).toBe("source_discovery_needed");
    expect(leadMonitoringStatus({ eventSources: [{ eligibilityStatus: "pending_review", blockedByAdmin: false }] })).toBe("sources_pending_review");
    expect(leadMonitoringStatus({ eventSources: [{ eligibilityStatus: "eligible", blockedByAdmin: false }] })).toBe("sources_ready");
    expect(leadMonitoringStatus({ eventSources: [{ eligibilityStatus: "eligible", blockedByAdmin: true }] })).toBe("no_eligible_source");
  });

  it("resets eligibility when the official site changes", async () => {
    const current = { id: "source-1", urlKey: "https://venue.com/", eligibilityStatus: "eligible", lastCheckedAt: new Date() };
    const tx = { acquisitionEventSource: { findFirst: vi.fn().mockResolvedValue(current), findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() } };
    await syncLeadWebsiteSource(tx, "lead-1", "https://venue.com/agenda");
    expect(tx.acquisitionEventSource.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ eligibilityStatus: "pending_review", lastCheckedAt: null })
    }));
  });

  it("keeps an old site as blocked evidence when it already has capture history", async () => {
    const current = { id: "source-old", urlKey: "https://venue.com/", _count: { evidences: 1, captureRuns: 0 } };
    const tx = { acquisitionEventSource: { findFirst: vi.fn().mockResolvedValue(current), findUnique: vi.fn().mockResolvedValue(null), update: vi.fn(), create: vi.fn() } };
    await syncLeadWebsiteSource(tx, "lead-1", "https://new-venue.com/");
    expect(tx.acquisitionEventSource.update).toHaveBeenCalledWith({ where: { id: "source-old" }, data: { isWebsite: false, blockedByAdmin: true } });
    expect(tx.acquisitionEventSource.create).toHaveBeenCalledWith({ data: expect.objectContaining({ url: "https://new-venue.com/", isWebsite: true }) });
  });
});
