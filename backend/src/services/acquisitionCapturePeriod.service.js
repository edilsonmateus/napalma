import { z } from "zod";
import { localDateAndTime } from "./acquisitionCandidateMatching.service.js";

const DAY_MS = 86_400_000;
const asDate = (day) => new Date(`${day}T00:00:00Z`);
const isoDay = (date) => date.toISOString().slice(0, 10);

export const acquisitionDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = asDate(value);
  return Number.isFinite(date.getTime()) && isoDay(date) === value;
}, "Informe uma data válida.");

export const acquisitionCapturePeriodSchema = z.discriminatedUnion("preset", [
  z.object({ preset: z.enum(["7", "15", "30"]) }).strict(),
  z.object({ preset: z.literal("custom"), fromDate: acquisitionDateSchema, toDate: acquisitionDateSchema }).strict()
]).refine((period) => period.preset !== "custom" || (
  period.toDate >= period.fromDate && asDate(period.toDate) - asDate(period.fromDate) < 90 * DAY_MS
), "Informe um intervalo de até 90 dias, com a data final a partir da data inicial.");

export function acquisitionCaptureRange(period, now = new Date()) {
  if (period.preset === "custom") return { fromDate: period.fromDate, toDate: period.toDate };
  const fromDate = localDateAndTime(now).date;
  return { fromDate, toDate: isoDay(new Date(asDate(fromDate).getTime() + (Number(period.preset) - 1) * DAY_MS)) };
}

export function splitAcquisitionRangeByMonth(range) {
  const periods = [];
  let fromDate = range.fromDate;
  while (fromDate <= range.toDate) {
    const start = asDate(fromDate);
    const next = new Date(start);
    next.setUTCMonth(start.getUTCMonth() + 1, 1);
    const monthEnd = isoDay(new Date(next.getTime() - DAY_MS));
    periods.push({
      year: start.getUTCFullYear(), month: start.getUTCMonth() + 1,
      fromDate, toDate: monthEnd < range.toDate ? monthEnd : range.toDate
    });
    if (monthEnd >= range.toDate) break;
    fromDate = isoDay(next);
  }
  return periods;
}

export function isAcquisitionWeekend(date) {
  return [5, 6, 0].includes(asDate(date).getUTCDay());
}
