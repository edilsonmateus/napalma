import { describe, expect, it } from "vitest";
import { acquisitionAddressNumber, acquisitionLeadIdentityConflicts } from "./acquisitionVenueIdentity.service.js";

const lead = { id: "a", city: "São Paulo", address: "Rua João Rudge, 340 - Casa Verde", addressNumber: "340", websiteUrl: "https://www.viladosamba.com.br/" };

describe("acquisition lead identity conflicts", () => {
  it("flags duplicate domain or address across distinct leads before publication", () => {
    const others = [
      lead,
      { id: "b", city: "São Paulo", address: "Outro endereço, 9", websiteUrl: "https://viladosamba.com.br/agenda" },
      { id: "c", city: "São Paulo", address: "R. João Rudge, 340", addressNumber: "340" },
      { id: "d", city: "São Paulo", address: "Rua João Rudge, 341", addressNumber: "341" }
    ];
    expect(acquisitionLeadIdentityConflicts(lead, others)).toEqual(["b", "c"]);
  });
  it("keeps numbers that are part of a street name", () => {
    const numberedStreet = { id: "x", city: "São Paulo", address: "Rua 25 de Março, 340", addressNumber: "340" };
    expect(acquisitionLeadIdentityConflicts(numberedStreet, [
      { id: "y", city: "São Paulo", address: "R. 25 de Março, 340", addressNumber: "340" },
      { id: "z", city: "São Paulo", address: "Rua 26 de Março, 340", addressNumber: "340" }
    ])).toEqual(["y"]);
    expect(acquisitionAddressNumber({ address: "Rua 25 de Março" })).toBeNull();
    expect(acquisitionAddressNumber({ address: "Rua 25 de Março, 340 - Centro" })).toBe("340");
  });
});
