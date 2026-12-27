import { describe, expect, it } from "vitest";
import { normalizeAcquisitionEventTitle, publicEventTitle } from "./acquisitionEventTitle.service.js";

const venue = { name: "Van Been Tap House", neighborhood: "Vila Mariana", region: "Zona Sul", city: "São Paulo" };
const normalize = (title, overrides = {}) => normalizeAcquisitionEventTitle({
  title, venue, date: "2027-01-02", startTime: "19:00", ...overrides
});

describe("Garimpeiro timeline titles", () => {
  it.each([
    ["Saideira do Samba do Holandês na Van Been", "Saideira do Samba do Holandês"],
    ["Van Been Tap House — Saideira do Samba · Vila Mariana · São Paulo", "Saideira do Samba"],
    ["Saideira do Samba — sábado, 2 de janeiro de 2027 — 19h", "Saideira do Samba"],
    ["Saideira do Samba 2/1", "Saideira do Samba"],
    ["Saideira do Samba (02/01/27) às 19h00", "Saideira do Samba"],
    ["Saideira do Samba — Saideira do Samba", "Saideira do Samba"],
    ["Saideira do Samba — Edição de Verão", "Saideira do Samba — Edição de Verão"],
    ["Saideira do Samba — 3 de janeiro — 21h", "Saideira do Samba — 3 de janeiro — 21h"],
    ["Saideira do Samba — samba", "Saideira do Samba — samba"],
    ["Aniversário do Grupo 19", "Aniversário do Grupo 19"],
    ["Van Been Tap House", "Van Been Tap House"]
  ])("normalizes %s only when the repeated detail matches", (title, expected) => {
    expect(normalize(title)).toBe(expected);
  });

  it("keeps artists and editions, while removing the complete unit and date", () => {
    const title = "Diego Peso no Quintal do Espeto — Pompeia — 2 de janeiro";
    expect(normalize(title, { venue: { name: "Quintal do Espeto — Pompeia", neighborhood: "Pompeia" } })).toBe("Diego Peso");
    expect(normalize("Bolinha Santos e Samba do Povo no Musta Gastro Beach", { venue: { name: "Musta Gastro Beach" } }))
      .toBe("Bolinha Santos e Samba do Povo");
  });

  it("preserves the source title and uses an editorial override only for garimpados", () => {
    const event = {
      title: "Saideira do Samba do Holandês na Van Been", venue,
      startDate: new Date("2027-01-02T03:00:00Z"), startTimeKnown: false
    };
    expect(publicEventTitle({ ...event, origin: "manual" })).toBe(event.title);
    expect(publicEventTitle({ ...event, origin: "automated" })).toBe("Saideira do Samba do Holandês");
    expect(publicEventTitle({ ...event, origin: "automated", timelineTitle: "Saideira do Samba Holandês" }))
      .toBe("Saideira do Samba Holandês");
  });
});
