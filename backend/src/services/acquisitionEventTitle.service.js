import { localDateAndTime } from "./acquisitionCandidateMatching.service.js";

const months = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const weekdays = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const venueSuffix = / (?:tap house|bar e restaurante|bar restaurante|casa de shows|casa de eventos|espaco de eventos)$/;
const separator = /\s*[·•|–—]\s*|\s+-\s+|,\s+|:\s+/g;

function fold(text) {
  return String(text ?? "").normalize("NFD").replace(/\p{Mark}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function words(text) {
  return fold(text).replace(/[^a-z0-9]+/g, " ").trim();
}

function venueNames(names) {
  const aliases = new Set();
  for (const name of names) {
    if (!name) continue;
    aliases.add(words(name));
    const brand = words(name.split(/\s+[–—-]\s+/)[0]).replace(venueSuffix, "");
    if (brand.split(" ").filter((word) => !["da", "de", "do", "das", "dos", "e"].includes(word)).length >= 2) aliases.add(brand);
  }
  aliases.delete("");
  return aliases;
}

function dateLabels(date) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Set();
  const [year, month, day] = date.split("-");
  const monthName = months[Number(month) - 1];
  if (!monthName) return new Set();
  const labels = new Set([date]);
  for (const d of new Set([day, String(Number(day))])) {
    for (const m of new Set([month, String(Number(month))])) {
      labels.add(`${d}/${m}`);
      labels.add(`${d}/${m}/${year}`);
      labels.add(`${d}/${m}/${year.slice(2)}`);
    }
    labels.add(`${d} de ${monthName}`);
    labels.add(`${d} de ${monthName} de ${year}`);
  }
  return labels;
}

function isDateLabel(text, date, labels) {
  if (!labels.size) return false;
  let value = fold(text);
  const weekday = weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()];
  if (weekday) value = value.replace(new RegExp(`^${weekday}(?:-feira)?(?:,\\s*|\\s+de\\s+|\\s+)`), "");
  return labels.has(value.replace(/^dia\s+/, ""));
}

function isTimeLabel(text, times) {
  const match = fold(text).match(/^(?:as\s+)?(\d{1,2})(?::([0-5]\d)|h([0-5]\d)?)$/);
  if (!match) return false;
  return times.has(`${match[1].padStart(2, "0")}:${match[2] || match[3] || "00"}`);
}

export function normalizeAcquisitionEventTitle({ title, date, startTime, endTime, venue, venueName }) {
  const original = title.replace(/\s+/g, " ").trim();
  const venueAliases = venueNames([venueName, venue?.name]);
  const locations = new Set([venue?.neighborhood, venue?.region, venue?.city].map(words).filter(Boolean));
  const dates = dateLabels(date);
  const times = new Set([startTime, endTime].filter(Boolean));
  let result = original;

  while (true) {
    const breaks = Array.from(result.matchAll(separator));
    const prefix = breaks.findLast((part) => venueAliases.has(words(result.slice(0, part.index)))
      && result.slice(part.index + part[0].length).trim().length >= 3);
    if (prefix) {
      result = result.slice(prefix.index + prefix[0].length).trim();
      continue;
    }

    const splits = breaks.map((match) => ({ index: match.index, suffix: result.slice(match.index + match[0].length), explicit: true }));
    for (const match of result.matchAll(/\s+(?:n[oa]s?|em)\s+/gi)) {
      splits.push({ index: match.index, suffix: result.slice(match.index + match[0].length), location: true });
    }
    for (const match of result.matchAll(/\s+(?=(?:às|as|dia)\s+|\d{1,2}\/\d|[([{])/gi)) {
      splits.push({ index: match.index, suffix: result.slice(match.index).trim(), marked: true });
    }
    const match = splits.sort((a, b) => a.index - b.index).find(({ index, suffix, explicit, location, marked }) => {
      const kept = result.slice(0, index).trim();
      if (kept.length < 3) return false;
      const label = suffix.trim().replace(/^[([{](.*)[)\]}]$/, "$1").trim();
      const key = words(label);
      if (!key) return false;
      if (venueAliases.has(key) || ((explicit || location || marked) && locations.has(key))) return true;
      if ((explicit || marked) && (isDateLabel(label, date, dates) || isTimeLabel(label, times))) return true;
      return explicit && key.length >= 5 && (key === words(kept) || breaks.some((part) =>
        part.index < index && words(kept.slice(part.index + part[0].length)) === key));
    });
    if (!match) return result;
    result = result.slice(0, match.index).trim();
  }
}

export function publicEventTitle(event) {
  if (event.origin !== "automated") return event.title;
  if (event.timelineTitle) return event.timelineTitle;
  const start = localDateAndTime(event.startDate);
  return normalizeAcquisitionEventTitle({
    title: event.title, venue: event.venue, date: start.date,
    startTime: event.startTimeKnown === false ? null : start.time,
    endTime: event.endDate ? localDateAndTime(event.endDate).time : null
  });
}
