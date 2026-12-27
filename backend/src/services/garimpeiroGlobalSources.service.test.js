import { describe, expect, it } from "vitest";
import { extractOndeTemPagode, matchGlobalVenue } from "./garimpeiroGlobalSources.service.js";

const range = { fromDate: "2027-01-01", toDate: "2027-01-07" };

function card({ date = "2027-01-03", show = "", open = "14:00" } = {}) {
  return `<article><time datetime="${date}"></time><div>
    <p>São Paulo, SP</p><h3><a href="/evento/roda-da-vila">Roda de samba</a></h3>
    <p>Vila do Samba · Casa Verde</p>
    </div><dl><dt>Abre:</dt><dd>${open}</dd><dt>Show:</dt><dd>${show}</dd></dl></article>`;
}

describe("Onde Tem Pagode", () => {
  it("uses only the show time, with an explicit date within the requested period", () => {
    const result = extractOndeTemPagode(card({ show: "21:00" }) + card({ date: "2027-01-08" }), range);
    expect(result.events).toEqual([{
      title: "Roda de samba", venue: "Vila do Samba", neighborhood: "Casa Verde",
      date: "2027-01-03", startTime: "21:00", detailUrl: "https://ondetempagode.com.br/evento/roda-da-vila"
    }]);
    expect(extractOndeTemPagode(card(), range).events[0].startTime).toBeNull();
  });

  it("does not assign ambiguous venues or venues in a different city", () => {
    const event = { venue: "Vila do Samba", neighborhood: "Casa Verde" };
    const lead = { id: "1", venueName: "Vila do Samba", city: "São Paulo", neighborhood: "Casa Verde" };
    expect(matchGlobalVenue(event, [lead, { ...lead, city: "Osasco" }])).toBe(lead);
    expect(matchGlobalVenue(event, [lead, { ...lead, id: "2" }])).toBeNull();
  });

  it("reuses a confirmed location for an explicit unit without a neighborhood", () => {
    const event = { venue: "Casa — Paulista" };
    const lead = { id: "1", venueName: event.venue, city: "São Paulo", neighborhood: "Consolação",
      discoveryKey: "local", convertedVenueId: "venue", discoveryVerifiedAt: new Date() };
    expect(matchGlobalVenue(event, [lead, { ...lead, id: "2", discoveryVerifiedAt: null }])).toBe(lead);
    expect(matchGlobalVenue({ ...event, neighborhood: "Santana" }, [lead])).toBeNull();
    expect(matchGlobalVenue({ venue: "Casa" }, [{ ...lead, venueName: "Casa" }])).toBeNull();
  });
});
