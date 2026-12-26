export function normalizeVenueIdentity(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(r|r\.)\b/g, "rua").replace(/\b(av|av\.)\b/g, "avenida").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function host(value) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
}

export function acquisitionAddressNumber(lead) {
  const explicit = String(lead.addressNumber || "").trim();
  if (/^\d+[A-Za-z]?$/.test(explicit)) return explicit;
  const address = String(lead.address || "");
  return address.match(/,\s*(\d+[A-Za-z]?)\b/)?.[1] || address.match(/\b(\d+[A-Za-z]?)\s*$/)?.[1] || null;
}

export function acquisitionStreetAndNumber(lead) {
  const address = String(lead.address || "");
  const number = acquisitionAddressNumber(lead)?.toLowerCase();
  if (!number) return null;
  const embedded = address.match(/^(.+?),\s*(\d+[A-Za-z]?)(?=\s*(?:[,–—-]|$))/)
    || address.match(/^(.+?)\s+(\d+[A-Za-z]?)\s*$/);
  if (embedded && embedded[2].toLowerCase() !== number) return null;
  const street = normalizeVenueIdentity(embedded ? embedded[1] : address);
  return street ? `${street} ${number}` : null;
}

function addressKey(lead) {
  const city = normalizeVenueIdentity(lead.city);
  const address = acquisitionStreetAndNumber(lead);
  return city && address ? `${city}|${address}` : null;
}

export function acquisitionLeadIdentityConflicts(lead, others = []) {
  const leadHost = host(lead.websiteUrl);
  const leadAddress = addressKey(lead);
  return others.filter((other) => other.id !== lead.id && (
    leadHost && leadHost === host(other.websiteUrl) ||
    leadAddress && leadAddress === addressKey(other)
  )).map((other) => other.id).sort();
}
