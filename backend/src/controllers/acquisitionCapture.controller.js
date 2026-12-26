import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { CandidateIngestionRejectedError, eventCandidateBatchSchema, persistCandidateBatch, sourceMatchesEvidence } from "../services/eventCandidateIngestion.service.js";
import { fetchPublicHtml } from "../services/publicHtmlFetch.service.js";
import { extractVilaDoSambaCandidates, supportsVilaDoSambaSource } from "../services/vilaDoSambaConnector.service.js";

const paramsSchema = z.object({ sourceId: z.string().uuid() });
const saoPauloDay = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

export function nextWeekendRange(now = new Date()) {
  const parts = Object.fromEntries(saoPauloDay.formatToParts(now).filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
  const today = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const weekday = today.getUTCDay();
  const daysUntilFriday = weekday === 6 ? -1 : weekday === 0 ? -2 : (5 - weekday + 7) % 7;
  const friday = new Date(today.getTime() + daysUntilFriday * 86_400_000);
  const sunday = new Date(friday.getTime() + 2 * 86_400_000);
  return { fromDate: friday.toISOString().slice(0, 10), toDate: sunday.toISOString().slice(0, 10) };
}

export async function runAcquisitionSourceManual(req, res, next) {
  let run = null;
  let source = null;
  try {
    const { sourceId } = paramsSchema.parse(req.params);
    source = await prisma.acquisitionEventSource.findUnique({ where: { id: sourceId }, include: { lead: { select: { id: true, venueName: true, convertedVenueId: true, convertedVenue: { select: { managerUserId: true, _count: { select: { managerAccesses: true } } } } } } } });
    if (!source) return res.status(404).json({ message: "Fonte não encontrada." });
    if (source.lead.convertedVenue?.managerUserId || source.lead.convertedVenue?._count.managerAccesses) return res.status(409).json({ message: "Casa já gerida oficialmente." });
    if (!sourceMatchesEvidence(source, { leadId: source.leadId, sourceType: source.type, sourceUrl: source.url })) return res.status(409).json({ message: "Fonte precisa de revisão registrada e não pode estar bloqueada." });
    if (!supportsVilaDoSambaSource(source, source.lead)) return res.status(422).json({ message: "Ainda não existe conector aprovado para esta fonte." });
    const latest = await prisma.acquisitionCaptureRun.findFirst({ where: { sourceId }, orderBy: { startedAt: "desc" }, select: { startedAt: true } });
    if (latest && Date.now() - latest.startedAt.getTime() < 10 * 60_000) return res.status(429).json({ message: "Aguarde dez minutos antes de consultar esta fonte novamente." });
    run = await prisma.acquisitionCaptureRun.create({ data: { sourceId, trigger: "manual" } });
    const range = nextWeekendRange();
    const html = await fetchPublicHtml(source.url);
    const extracted = extractVilaDoSambaCandidates(html, { source, lead: source.lead, observedAt: new Date().toISOString(), ...range });
    const events = extracted.events.length ? eventCandidateBatchSchema.parse({ events: extracted.events }).events : [];
    let outcomes = [];
    if (events.length) {
      outcomes = await persistCandidateBatch(prisma, events, new Map([[source.id, source]]));
    } else {
      await prisma.acquisitionEventSource.update({ where: { id: sourceId }, data: { lastCheckedAt: new Date(), lastSuccessAt: new Date(), lastErrorAt: null, lastError: null } });
    }
    const itemsSaved = new Set(outcomes.filter((item) => !item.skipped).map((item) => item.id)).size;
    const reimportsBlocked = outcomes.filter((item) => item.reason === "reimport_blocked").length;
    const counts = { itemsFound: extracted.itemsFound, itemsSaved, candidatesExtracted: events.length, reimportsBlocked };
    await prisma.acquisitionCaptureRun.update({ where: { id: run.id }, data: { status: "succeeded", finishedAt: new Date(), ...counts } });
    await recordAuditEvent({ req, action: "acquisition.source_manual_run", subjectType: "acquisition_event_source", subjectId: sourceId, metadata: { runId: run.id, ...counts, range } });
    res.json({ runId: run.id, range, ...counts, candidatesSaved: itemsSaved, publication: "disabled" });
  } catch (error) {
    if (run && source) {
      const message = String(error?.message || "Falha na consulta").slice(0, 300);
      await Promise.allSettled([
        prisma.acquisitionCaptureRun.update({ where: { id: run.id }, data: { status: "failed", finishedAt: new Date(), error: message } }),
        prisma.acquisitionEventSource.update({ where: { id: source.id }, data: { lastCheckedAt: new Date(), lastErrorAt: new Date(), lastError: message } })
      ]);
    }
    if (error instanceof CandidateIngestionRejectedError) return res.status(409).json({ message: error.message });
    next(error);
  }
}
