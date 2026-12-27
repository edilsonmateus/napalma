import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { CandidateIngestionRejectedError, eventCandidateSchema, persistCandidateBatch, sourceMatchesEvidence } from "../services/eventCandidateIngestion.service.js";
import { localDateAndTime } from "../services/acquisitionCandidateMatching.service.js";
import { fetchPublicHtml } from "../services/publicHtmlFetch.service.js";
import { extractVilaDoSambaCandidates, supportsVilaDoSambaSource, vilaDoSambaSourceMonth } from "../services/vilaDoSambaConnector.service.js";
import { acquisitionCapturePeriodSchema, acquisitionCaptureRange, splitAcquisitionRangeByMonth } from "../services/acquisitionCapturePeriod.service.js";
import { collectGlobalSource, globalSources } from "../services/garimpeiroGlobalSources.service.js";

const paramsSchema = z.object({ sourceId: z.string().uuid() });
const leadParamsSchema = z.object({ id: z.string().uuid() });
const monitoredLead = {
  id: true, venueName: true, convertedVenueId: true, discoveryKey: true,
  convertedVenue: { select: { managerUserId: true, _count: { select: { managerAccesses: true } } } }
};
const batchStaleMs = 5 * 60_000;
const withSources = { ...monitoredLead, eventSources: { orderBy: [{ reviewedAt: "desc" }, { id: "asc" }] } };
const sourceApproval = z.object({ enabled: z.boolean(), approvalNote: z.string().trim().min(15).max(500) }).strict();

export async function listGarimpeiroGlobalSources(_req, res, next) {
  try {
    const approvals = await prisma.garimpeiroGlobalSource.findMany();
    res.json({ items: globalSources.map((source) => {
      const approval = approvals.find(({ key }) => key === source.key);
      return { ...source, enabled: approval?.enabled ?? false, approvalNote: approval?.approvalNote ?? "" };
    }) });
  } catch (error) {
    next(error);
  }
}

export async function updateGarimpeiroGlobalSource(req, res, next) {
  try {
    const source = globalSources.find(({ key, state }) => key === req.params.key && state === "review");
    if (!source) return res.status(422).json({ message: "Esta fonte ainda não está disponível para ativação." });
    const data = { ...sourceApproval.parse(req.body), reviewedAt: new Date() };
    const item = await prisma.garimpeiroGlobalSource.upsert({ where: { key: source.key }, create: { key: source.key, ...data }, update: data });
    await recordAuditEvent({ req, action: "acquisition.global_source_reviewed", subjectType: "garimpeiro_global_source", subjectId: source.key, metadata: { enabled: data.enabled } });
    res.json({ item });
  } catch (error) {
    next(error);
  }
}

function isClaimed(lead) {
  return lead.convertedVenue?.managerUserId || lead.convertedVenue?._count.managerAccesses;
}

function isReviewed(source) {
  return sourceMatchesEvidence(source, { leadId: source.leadId, sourceType: source.type, sourceUrl: source.url });
}

export function nextWeekendRange(now = new Date()) {
  const today = new Date(localDateAndTime(now).date + "T00:00:00Z");
  const weekday = today.getUTCDay();
  const daysUntilFriday = weekday === 6 ? -1 : weekday === 0 ? -2 : (5 - weekday + 7) % 7;
  const friday = new Date(today.getTime() + daysUntilFriday * 86_400_000);
  const sunday = new Date(friday.getTime() + 2 * 86_400_000);
  return { fromDate: friday.toISOString().slice(0, 10), toDate: sunday.toISOString().slice(0, 10) };
}

async function collectSource(req, source, lead, range, expectedMonth) {
  const sourceId = source.id;
  const run = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('acquisition-source-capture'), hashtext(${sourceId}))::text AS acquired`;
    const current = await tx.acquisitionEventSource.findUnique({ where: { id: sourceId }, include: { lead: { select: monitoredLead } } });
    if (!current || current.url !== source.url || !isReviewed(current) || isClaimed(current.lead) || !supportsVilaDoSambaSource(current, current.lead)) {
      throw new CandidateIngestionRejectedError("A fonte ou a gestão da casa mudou. Confira a elegibilidade antes de consultar novamente.");
    }
    const latest = await tx.acquisitionCaptureRun.findFirst({ where: { sourceId }, orderBy: { startedAt: "desc" }, select: { startedAt: true } });
    if (latest && Date.now() - latest.startedAt.getTime() < 10 * 60_000) return null;
    return tx.acquisitionCaptureRun.create({ data: { sourceId, trigger: "manual" } });
  });
  if (!run) return { status: "cooldown", message: "Aguarde dez minutos antes de consultar esta fonte novamente." };

  try {
    const html = await fetchPublicHtml(source.url);
    const extracted = extractVilaDoSambaCandidates(html, { source, lead, observedAt: new Date().toISOString(), ...range });
    if (expectedMonth && (extracted.month !== expectedMonth.month || extracted.year !== expectedMonth.year)) {
      throw new Error("O mês ou o ano da agenda publicada não corresponde ao período solicitado.");
    }
    const events = extracted.events.map((event) => eventCandidateSchema.parse(event));
    let outcomes = [];
    if (events.length) {
      outcomes = await persistCandidateBatch(prisma, events, new Map([[source.id, source]]));
    } else {
      await prisma.acquisitionEventSource.update({ where: { id: sourceId }, data: { lastCheckedAt: new Date(), lastSuccessAt: new Date(), lastErrorAt: null, lastError: null } });
    }
    const candidateIds = [...new Set(outcomes.flatMap((item) => item.id ? [item.id] : []))];
    const counts = {
      itemsFound: extracted.itemsFound, itemsSaved: candidateIds.length, candidatesExtracted: events.length,
      reimportsBlocked: outcomes.filter((item) => item.reason === "reimport_blocked").length
    };
    await prisma.acquisitionCaptureRun.update({ where: { id: run.id }, data: { status: "succeeded", finishedAt: new Date(), ...counts } });
    await recordAuditEvent({ req, action: "acquisition.source_manual_run", subjectType: "acquisition_event_source", subjectId: sourceId, metadata: { runId: run.id, ...counts, range } });
    return { status: "checked", runId: run.id, counts, candidateIds, lastListedDate: extracted.lastListedDate };
  } catch (error) {
    const message = String(error?.message || "Falha na consulta").slice(0, 300);
    await Promise.allSettled([
      prisma.acquisitionCaptureRun.update({ where: { id: run.id }, data: { status: "failed", finishedAt: new Date(), error: message } }),
      prisma.acquisitionEventSource.update({ where: { id: sourceId }, data: { lastCheckedAt: new Date(), lastErrorAt: new Date(), lastError: message } })
    ]);
    throw error;
  }
}

export async function runAcquisitionSourceManual(req, res, next) {
  try {
    const { sourceId } = paramsSchema.parse(req.params);
    const source = await prisma.acquisitionEventSource.findUnique({ where: { id: sourceId }, include: { lead: { select: monitoredLead } } });
    if (!source) return res.status(404).json({ message: "Fonte não encontrada." });
    if (isClaimed(source.lead)) return res.status(409).json({ message: "Casa já gerida oficialmente." });
    if (!isReviewed(source)) return res.status(409).json({ message: "Fonte precisa de revisão registrada e não pode estar bloqueada." });
    if (!supportsVilaDoSambaSource(source, source.lead)) return res.status(422).json({ message: "Ainda não existe conector aprovado para esta fonte." });
    const range = nextWeekendRange();
    const result = await collectSource(req, source, source.lead, range);
    if (result.status === "cooldown") return res.status(429).json({ message: result.message });
    res.json({ runId: result.runId, range, ...result.counts, candidatesSaved: result.counts.itemsSaved, publication: "disabled" });
  } catch (error) {
    if (error instanceof CandidateIngestionRejectedError) return res.status(409).json({ message: error.message });
    next(error);
  }
}

export async function runAcquisitionLeadCapture(req, res, next) {
  try {
    const { id } = leadParamsSchema.parse(req.params);
    const period = acquisitionCapturePeriodSchema.safeParse(req.body ?? { preset: "7" });
    if (!period.success) return res.status(400).json({ message: "Escolha 7, 15 ou 30 dias ou informe um intervalo válido de até 90 dias." });
    const range = acquisitionCaptureRange(period.data);
    const lead = await prisma.acquisitionLead.findUnique({
      where: { id },
      select: withSources
    });
    if (!lead) return res.status(404).json({ message: "Oportunidade não encontrada." });
    if (isClaimed(lead)) return res.status(409).json({ message: "Casa já gerida oficialmente." });

    res.json(await collectLead(req, lead, range));
  } catch (error) {
    next(error);
  }
}

async function expireInterruptedBatches(db) {
  await db.acquisitionCaptureBatch.updateMany({
    where: { status: "running", updatedAt: { lt: new Date(Date.now() - batchStaleMs) } },
    data: { status: "interrupted" }
  });
}

export async function latestAcquisitionBatch(_req, res, next) {
  try {
    await expireInterruptedBatches(prisma);
    const item = await prisma.acquisitionCaptureBatch.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    res.json({ item });
  } catch (error) {
    next(error);
  }
}

export async function startAcquisitionBatch(req, res, next) {
  try {
    const period = acquisitionCapturePeriodSchema.safeParse(req.body ?? { preset: "7" });
    if (!period.success) return res.status(400).json({ message: "Escolha 7, 15 ou 30 dias ou informe um intervalo válido de até 90 dias." });
    const range = acquisitionCaptureRange(period.data);
    const [leads, approvals] = await Promise.all([
      prisma.acquisitionLead.findMany({ orderBy: [{ venueName: "asc" }, { id: "asc" }], select: { ...withSources, city: true, neighborhood: true, discoveryVerifiedAt: true } }),
      prisma.garimpeiroGlobalSource.findMany({ where: { enabled: true }, select: { key: true } })
    ]);
    const jobs = [
      ...leads.filter((lead) => !isClaimed(lead) && lead.eventSources.some((source) => supportsVilaDoSambaSource(source, lead)))
        .map((lead) => async () => ({ leadId: lead.id, venueName: lead.venueName, ...await collectLead(req, lead, range) })),
      ...globalSources.filter((source) => source.state === "review" && approvals.some(({ key }) => key === source.key))
        .map((source) => async () => {
          try {
            return await collectGlobalSource(prisma, source, range, leads);
          } catch (error) {
            return { sourceKey: source.key, venueName: source.name, candidatesSaved: 0, coverage: [{
              ...range, sourceUrl: source.url, status: "failed", message: String(error?.message || "Falha na consulta").slice(0, 300)
            }] };
          }
        })
    ];
    const { item, started } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('acquisition-capture-batch'), 0)::text AS acquired`;
      await expireInterruptedBatches(tx);
      const running = await tx.acquisitionCaptureBatch.findFirst({ where: { status: "running" } });
      if (running) return { item: running, started: false };
      const item = await tx.acquisitionCaptureBatch.create({
        data: { ...range, total: jobs.length, status: jobs.length ? "running" : "partial" }
      });
      return { item, started: Boolean(jobs.length) };
    });
    if (started) void runBatch(item.id, jobs);
    res.status(202).json({ item });
  } catch (error) {
    next(error);
  }
}

async function runBatch(id, jobs) {
  const results = [];
  const where = { id, status: "running" };
  try {
    for (const job of jobs) {
      results.push(await job());
      const updated = await prisma.acquisitionCaptureBatch.updateMany({ where, data: { processed: results.length, results } });
      if (!updated.count) return;
    }
    const complete = results.every(({ coverage }) => coverage.every(({ status }) => status === "checked"));
    await prisma.acquisitionCaptureBatch.updateMany({ where, data: { status: complete ? "completed" : "partial" } });
  } catch (error) {
    console.error("Falha ao executar coleta em lote do Garimpeiro:", error?.code || error?.name);
    await prisma.acquisitionCaptureBatch.updateMany({ where, data: { status: "interrupted" } }).catch(() => {});
  }
}

async function collectLead(req, lead, range) {
  const byMonth = new Map();
  for (const source of lead.eventSources) {
    const month = vilaDoSambaSourceMonth(source, lead);
    if (month && isReviewed(source) && !byMonth.has(month)) byMonth.set(month, source);
  }
  const coverage = [];
  const candidateIds = new Set();
  let reimportsBlocked = 0;
  for (const month of splitAcquisitionRangeByMonth(range)) {
    const source = byMonth.get(month.month);
    const entry = { fromDate: month.fromDate, toDate: month.toDate };
    if (!source) {
      coverage.push({ ...entry, status: "missing_source", message: "Nenhuma agenda do mês está cadastrada e elegível." });
      continue;
    }
    try {
      const result = await collectSource(req, source, lead, entry, month);
      coverage.push({ ...entry, sourceUrl: source.url, status: result.status, message: result.message, lastListedDate: result.lastListedDate, ...result.counts });
      result.candidateIds?.forEach((candidateId) => candidateIds.add(candidateId));
      reimportsBlocked += result.counts?.reimportsBlocked ?? 0;
    } catch (error) {
      coverage.push({ ...entry, sourceUrl: source.url, status: "failed", message: String(error?.message || "Falha na consulta").slice(0, 300) });
    }
  }
  return { range, coverage, candidatesSaved: candidateIds.size, reimportsBlocked, publication: "disabled" };
}
