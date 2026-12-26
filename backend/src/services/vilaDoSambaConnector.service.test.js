import { describe, expect, it } from "vitest";
import { eventCandidateBatchSchema } from "./eventCandidateIngestion.service.js";
import { fetchPublicHtml } from "./publicHtmlFetch.service.js";
import { extractVilaDoSambaCandidates, supportsVilaDoSambaSource } from "./vilaDoSambaConnector.service.js";

const source = { id: "5835d97a-a3d6-48b8-b332-4212c266be1c", leadId: "3d8a4971-a179-4c1d-9b6a-ce4ddcbb6363", url: "https://www.viladosamba.com.br/agenda-novembro", type: "official_agenda" };
const lead = { id: source.leadId, venueName: "Vila do Samba", convertedVenueId: null };
const html = `<html><head><title>Agenda de Novembro 2026 - Vila do Samba</title></head><body>
  <h2>Novembro / 2026</h2>
  <a class="grupo-evento" href="https://tickets.example.org/e/1"><div class="post-date"><span class="month">Sábado</span><span class="day">14</span><span class="month">novembro</span></div><h4 class="titulo-evento">Roda de Samba<br> do Exemplo</h4></a>
  <a class="grupo-evento" href=""><div class="post-date"><span class="month">Sábado</span><span class="day">14</span><span class="month">novembro</span></div><h4 class="titulo-evento">Noite de Jazz</h4></a>
  <a class="grupo-evento" href=""><div class="post-date"><span class="month">Domingo</span><span class="day">22</span><span class="month">novembro</span></div><h4 class="titulo-evento">Pagode fora do período</h4></a>
</body></html>`;

describe("Vila do Samba pilot connector", () => {
  it("accepts only the known official agenda and matching lead", () => {
    expect(supportsVilaDoSambaSource(source, lead)).toBe(true);
    expect(supportsVilaDoSambaSource({ ...source, url: "https://outra-casa.com/agenda-novembro" }, lead)).toBe(false);
    expect(supportsVilaDoSambaSource(source, { ...lead, venueName: "Outra casa" })).toBe(false);
  });

  it("extracts facts without inventing time, artist, genre or price", () => {
    const result = extractVilaDoSambaCandidates(html, { source, lead, observedAt: "2026-11-08T18:00:00-03:00", fromDate: "2026-11-13", toDate: "2026-11-15" });
    expect(result.itemsFound).toBe(3);
    expect(result.events).toHaveLength(2);
    expect(result.events[0]).toMatchObject({ title: "Roda de Samba do Exemplo", startTime: null, endTime: null, artists: [], genres: [], price: { type: "unknown" } });
    expect(eventCandidateBatchSchema.safeParse({ events: result.events }).success).toBe(true);
  });

  it("uses the official Saturday time only when both the named act and explicit section match", () => {
    const timedHtml = html.replace("</body>", '<a class="grupo-evento"><div class="post-date"><span class="month">Sábado</span><span class="day">14</span><span class="month">novembro</span></div><h4 class="titulo-evento">Pagode dos Meninos</h4></a><h3>Sabádos na Vila do Samba</h3><p>À noite à partir das 22 horas apresentamos o grupo Pagode dos Meninos</p></body>');
    const result = extractVilaDoSambaCandidates(timedHtml, { source, lead, observedAt: "2026-11-08T18:00:00-03:00", fromDate: "2026-11-13", toDate: "2026-11-15" });
    expect(result.events.find((event) => event.title === "Pagode dos Meninos")).toMatchObject({ startTime: "22:00", missingFields: ["endTime", "artists", "price"] });
    expect(result.events.find((event) => event.title === "Roda de Samba do Exemplo").startTime).toBeNull();
    expect(eventCandidateBatchSchema.safeParse({ events: result.events }).success).toBe(true);
  });

  it("fails closed when the page structure changes or a private URL is requested", async () => {
    expect(() => extractVilaDoSambaCandidates("<html></html>", { source, lead, observedAt: new Date().toISOString(), fromDate: "2026-11-13", toDate: "2026-11-15" })).toThrow();
    await expect(fetchPublicHtml("https://127.0.0.1/agenda")).rejects.toThrow();
  });

  it("counts a closure notice as a page card but never extracts it as an event", () => {
    const holidayHtml = html.replace("</body>", '<a class="grupo-evento"><div class="post-date"><span class="month">Sexta</span><span class="day">13</span><span class="month">novembro</span></div><h4 class="titulo-evento">Estaremos <br>Fechados</h4></a></body>');
    const result = extractVilaDoSambaCandidates(holidayHtml, {
      source, lead, observedAt: "2026-11-08T18:00:00-03:00", fromDate: "2026-11-13", toDate: "2026-11-15"
    });
    expect(result.itemsFound).toBe(4);
    expect(result.events.map(({ title }) => title)).toEqual(["Roda de Samba do Exemplo", "Noite de Jazz"]);
  });
});
