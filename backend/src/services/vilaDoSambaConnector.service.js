import { load } from "cheerio";
import { normalizePublicSourceUrl } from "./acquisitionSources.service.js";

const MONTHS = new Map(["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"].map((name, index) => [name, index + 1]));

function plain(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function isVenueClosureNotice(title) {
  const label = plain(title).replace(/[.!]+$/, "").trim();
  return /^(?:(?:estamos|estaremos|casa) )?fechad[oa]s?(?: para o natal)?$/.test(label);
}

export function vilaDoSambaSourceMonth(source, lead) {
  try {
    const url = new URL(source.url);
    if (source.type === "official_agenda"
      && url.hostname.replace(/^www\./, "") === "viladosamba.com.br"
      && plain(lead.venueName) === "vila do samba") {
      return MONTHS.get(url.pathname.match(/^\/agenda-([a-z]+)(?:\.html)?\/?$/)?.[1]) ?? null;
    }
  } catch { /* Ignore malformed source URLs. */ }
  return null;
}

export function supportsVilaDoSambaSource(source, lead) {
  return vilaDoSambaSourceMonth(source, lead) !== null;
}

export function extractVilaDoSambaCandidates(html, { source, lead, observedAt, fromDate, toDate }) {
  const $ = load(html);
  const heading = cleanText($("h1,h2,h3").map((_, element) => $(element).text()).get().find((text) => /\/\s*20\d{2}/.test(text)));
  const match = heading.match(/([A-Za-zÀ-ÿ]+)\s*\/\s*(20\d{2})/);
  const month = MONTHS.get(plain(match?.[1]));
  const year = Number(match?.[2]);
  if (!month || !year || !/Vila do Samba/i.test($("title").text())) throw new Error("Formato da agenda oficial não reconhecido.");
  const cards = $(".grupo-evento").toArray();
  if (!cards.length) throw new Error("Nenhum cartão de evento encontrado; confira a estrutura da fonte.");
  const pageText = plain(cleanText($("body").text()));
  const saturdayPagodeTimeIsExplicit = pageText.includes("sabados na vila do samba")
    && /a noite a partir das 22 horas apresentamos o grupo\s*pagode dos meninos/.test(pageText);
  const events = [];
  let lastListedDate = null;
  for (const card of cards) {
    const element = $(card);
    const titleHtml = element.find(".titulo-evento").first().html()?.replace(/<br\s*\/?\s*>/gi, " ") || "";
    const title = cleanText(load(`<div>${titleHtml}</div>`)("div").text());
    const day = Number(cleanText(element.find(".post-date .day").first().text()));
    const monthLabel = plain(element.find(".post-date .month").last().text());
    if (!title || title.length < 3 || !Number.isInteger(day) || day < 1 || day > 31 || MONTHS.get(monthLabel) !== month) continue;
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) continue;
    if (date < fromDate || date > toDate) continue;
    if (!lastListedDate || date > lastListedDate) lastListedDate = date;
    // Keep business closures out of event ingestion. This does not cancel existing events.
    if (isVenueClosureNotice(title)) continue;
    const saturdayPagode = saturdayPagodeTimeIsExplicit && plain(title) === "pagode dos meninos" && new Date(`${date}T12:00:00Z`).getUTCDay() === 6;
    const href = element.attr("href") || "";
    let ticketUrl = null;
    if (href && !href.startsWith("#")) {
      try { ticketUrl = normalizePublicSourceUrl(new URL(href, source.url).toString()); } catch { /* Ignore malformed outbound links. */ }
    }
    events.push({
      leadId: lead.id, venueId: lead.convertedVenueId || null, sourceId: source.id, externalEventId: null,
      title, artists: [], date, startTime: saturdayPagode ? "22:00" : null, endTime: null, genres: [],
      price: { type: "unknown", min: null, max: null, currency: "BRL" }, ticketUrl,
      sourceUrl: source.url, sourceType: source.type, observedAt, confidence: 0.7,
      evidence: [`Agenda oficial: ${title} em ${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}.`, ...(saturdayPagode ? ["A seção 'Sábados na Vila do Samba' informa Pagode dos Meninos a partir das 22 horas."] : [])],
      missingFields: [...(saturdayPagode ? [] : ["startTime"]), "endTime", "artists", "price"]
    });
  }
  return { itemsFound: cards.length, events, year, month, lastListedDate };
}
