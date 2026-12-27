import { createHash } from "node:crypto";
import { load } from "cheerio";
import { acquisitionDateSchema } from "./acquisitionCapturePeriod.service.js";
import { normalizeVenueIdentity } from "./acquisitionVenueIdentity.service.js";
import { eventCandidateSchema, persistCandidateBatch } from "./eventCandidateIngestion.service.js";
import { fetchPublicHtml } from "./publicHtmlFetch.service.js";

export const globalSources = [
  { key: "onde-tem-pagode", name: "Onde Tem Pagode", url: "https://ondetempagode.com.br/cidade/sao-paulo", state: "review", note: "Página de São Paulo com data, local e horário do show quando informado." },
  { key: "bar-ao-vivo", name: "Bar ao Vivo", url: "https://baraovivo.com.br/agenda/sp/", state: "access_pending",
    note: "O robots.txt redireciona para a página inicial. A coleta aguarda um feed, uma API ou uma rota autorizada pelo Bar ao Vivo.",
    contactUrl: "https://baraovivo.com.br/contato/" },
  { key: "vaidancar", name: "VaiDançar", url: "https://www.vaidancar.com.br/sobre", state: "reference", note: "Aguardando validação de acesso e de uma página de agenda estável." },
  { key: "evento-on", name: "Evento ON", url: "https://www.eventoon.com.br/", state: "reference", note: "Páginas individuais encontradas. Falta validar descoberta em lote e a origem dos horários." },
  { key: "samba-cidade", name: "Samba Cidade", state: "reference", note: "Amostra editorial para comparar a cobertura." },
  { key: "tocaonde", name: "TocaOnde", url: "https://tocaonde.com.br/terms", state: "restricted" },
  { key: "radar", name: "Radar de Rolês", url: "https://radarderoles.com.br/termos", state: "restricted" },
  { key: "sympla", name: "Sympla", state: "out_of_scope" },
  { key: "zig", name: "Zig", state: "out_of_scope" }
];

function clean(value) {
  return value.replace(/\s+/g, " ").trim();
}

export function extractOndeTemPagode(html, range) {
  const $ = load(html);
  const cards = $("article").filter((_, card) => $(card).find('h3 a[href^="/evento/"]').length > 0);
  if (!cards.length) throw new Error("Estrutura da agenda de São Paulo não reconhecida.");
  const events = new Map();
  cards.each((_, card) => {
    const node = $(card);
    const link = node.find('h3 a[href^="/evento/"]').first();
    const date = node.find("time[datetime]").first().attr("datetime") ?? "";
    if (!acquisitionDateSchema.safeParse(date).success || date < range.fromDate || date > range.toDate) return;
    const [venue, neighborhood] = clean(link.closest("h3").next("p").text()).split(/\s+·\s+/);
    const title = clean(link.text());
    const city = clean(link.closest("h3").prev("p").text());
    const show = clean(node.find("dt").filter((_, dt) => clean($(dt).text()) === "Show:").first().next("dd").text());
    const startTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(show) ? show : null;
    if (title.length < 3 || !venue || normalizeVenueIdentity(city) !== "sao paulo sp") return;
    const href = link.attr("href");
    if (!/^\/evento\/[a-z0-9-]+$/.test(href)) return;
    events.set(href, { title, venue, neighborhood, date, startTime, detailUrl: new URL(href, globalSources[0].url).href });
  });
  return { itemsFound: cards.length, events: [...events.values()] };
}

export function matchGlobalVenue(event, leads) {
  const name = normalizeVenueIdentity(event.venue);
  const neighborhood = normalizeVenueIdentity(event.neighborhood);
  const hasExplicitUnit = /\s[—–-]\s\S/.test(event.venue);
  const candidates = leads.filter((lead) => (!lead.discoveryKey ||
    (lead.discoveryVerifiedAt && lead.convertedVenueId && (neighborhood || hasExplicitUnit))) &&
    normalizeVenueIdentity(lead.city) === "sao paulo" &&
    normalizeVenueIdentity(lead.venueName) === name &&
    (!neighborhood || !lead.neighborhood || normalizeVenueIdentity(lead.neighborhood) === neighborhood));
  return candidates.length === 1 ? candidates[0] : null;
}

export async function collectGlobalSource(prisma, source, range, leads, fetchHtml = fetchPublicHtml) {
  // The registry only exposes adapters with a reviewed, bounded public endpoint.
  if (source.key !== "onde-tem-pagode") throw new Error("Conector geral indisponível.");
  const current = await prisma.garimpeiroGlobalSource.findUnique({ where: { key: source.key } });
  if (!current?.enabled) throw new Error("Fonte geral desativada.");
  const extracted = extractOndeTemPagode(await fetchHtml(source.url, { maxBytes: 6_000_000 }), range);
  const observedAt = new Date().toISOString();
  const matched = new Map();
  const unmatched = [];
  let linkedToClaimed = 0;
  for (const event of extracted.events) {
    let lead = matchGlobalVenue(event, leads);
    if (!lead) {
      const name = normalizeVenueIdentity(event.venue);
      if (!name || event.venue.length > 180) { unmatched.push(event); continue; }
      const discoveryKey = JSON.stringify(["sao paulo", name, normalizeVenueIdentity(event.neighborhood) || event.detailUrl]);
      lead = await prisma.acquisitionLead.upsert({
        where: { discoveryKey },
        create: { discoveryKey, venueName: event.venue, city: "São Paulo", neighborhood: event.neighborhood || null },
        update: {},
        include: { convertedVenue: { select: { managerUserId: true, _count: { select: { managerAccesses: true } } } } }
      });
    }
    if (lead.convertedVenue?.managerUserId || lead.convertedVenue?._count.managerAccesses) {
      linkedToClaimed += 1;
      continue;
    }
    if (!matched.has(lead.id)) matched.set(lead.id, { lead, events: [] });
    matched.get(lead.id).events.push(event);
  }
  const candidateIds = new Set();
  const failures = [];
  let reimportsBlocked = 0;
  for (const { lead, events } of matched.values()) {
    try {
      const relation = await prisma.$transaction(async (tx) => {
        const approval = await tx.garimpeiroGlobalSource.findUnique({ where: { key: source.key } });
        if (!approval?.enabled) throw new Error("Fonte geral desativada.");
        return tx.acquisitionEventSource.upsert({
          where: { leadId_urlKey: { leadId: lead.id, urlKey: source.url } },
          create: {
            leadId: lead.id, url: source.url, urlKey: source.url, type: "aggregator",
            eligibilityStatus: "eligible", eligibilityNote: approval.approvalNote, reviewedAt: approval.reviewedAt,
            metadata: { globalSourceKey: source.key }
          },
          update: {}
        });
      });
      if (relation.type !== "aggregator") throw new Error("Já existe uma fonte cadastrada com outro tipo para esta casa.");
      const payloads = events.map((event) => eventCandidateSchema.parse({
        leadId: lead.id, venueId: lead.convertedVenueId, sourceId: relation.id, sourceType: relation.type,
        externalEventId: createHash("sha256").update(event.detailUrl).digest("hex"),
        sourceUrl: source.url, observedAt, title: event.title.slice(0, 180), artists: [],
        date: event.date, startTime: event.startTime, endTime: null, genres: [],
        price: { type: "unknown", min: null, max: null, currency: "BRL" }, ticketUrl: null,
        confidence: 0.7, evidence: [`${event.venue} · ${event.date} · ${event.startTime || "horário ausente"} · ${event.detailUrl}`.slice(0, 300)],
        missingFields: [...(event.startTime ? [] : ["startTime"]), "endTime", "artists", "price"]
      }));
      for (let index = 0; index < payloads.length; index += 30) {
        const outcomes = await persistCandidateBatch(prisma, payloads.slice(index, index + 30), new Map([[relation.id, relation]]));
        for (const outcome of outcomes) {
          if (outcome.id) candidateIds.add(outcome.id);
          if (outcome.reason === "reimport_blocked") reimportsBlocked += 1;
        }
      }
    } catch (error) {
      failures.push({ venueName: lead.venueName, message: error.name === "CandidateIngestionRejectedError" ? error.message : "Falha ao confirmar a fonte ou registrar a evidência." });
    }
  }
  return {
    sourceKey: source.key, venueName: source.name, candidatesSaved: candidateIds.size, reimportsBlocked,
    unmatchedCount: unmatched.length, unmatched: unmatched.slice(0, 50), linkedToClaimed, failures,
    coverage: [{ ...range, sourceUrl: source.url, status: failures.length ? "partial" : "checked", lastListedDate: extracted.events.reduce((latest, item) => !latest || item.date > latest ? item.date : latest, null),
      candidatesExtracted: extracted.events.length, message: failures.length ? "Algumas casas precisam de revisão." : undefined }]
  };
}
