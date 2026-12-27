import { createHash } from "node:crypto";
import { acquisitionStreetAndNumber, normalizeVenueIdentity } from "./acquisitionVenueIdentity.service.js";
import { GARIMPEIRO_PROFILE_ORIGIN } from "./acquisitionProfilePreparation.service.js";

export async function verifyDiscoveredVenue(prisma, id, input, actorUserId) {
  const address = acquisitionStreetAndNumber(input);
  if (!address) return { status: 422, message: "Informe a rua e o número do local." };
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('garimpeiro-venue-verification'), 0)::text AS acquired`;
    const lead = await tx.acquisitionLead.findUnique({ where: { id } });
    if (!lead?.discoveryKey) return { status: 404, message: "Local descoberto não encontrado." };
    if (lead.discoveryVerifiedAt) return { status: 409, message: "Este local já foi verificado." };
    if (lead.neighborhood && normalizeVenueIdentity(lead.neighborhood) !== normalizeVenueIdentity(input.neighborhood)) {
      return { status: 422, message: "O bairro informado diverge do anúncio. Confirme qual unidade recebeu o evento." };
    }
    const name = normalizeVenueIdentity(lead.venueName);
    const city = normalizeVenueIdentity(lead.city);
    const venues = (await tx.venue.findMany({
      where: { city: { equals: lead.city, mode: "insensitive" } },
      include: { _count: { select: { managerAccesses: true } } }
    })).filter((venue) => normalizeVenueIdentity(venue.city) === city);
    const sameAddress = venues.filter((venue) => acquisitionStreetAndNumber(venue) === address);
    const sameVenue = sameAddress.find((venue) => normalizeVenueIdentity(venue.name) === name);
    if (sameAddress.length > 1 || (sameAddress.length && !sameVenue) ||
      (!sameVenue && venues.some((venue) => normalizeVenueIdentity(venue.name) === name &&
        normalizeVenueIdentity(venue.neighborhood) === normalizeVenueIdentity(input.neighborhood)))) {
      return { status: 409, message: "Já há um cadastro possivelmente correspondente. Resolva a duplicidade antes de verificar." };
    }
    if (sameVenue && (sameVenue.managerUserId || sameVenue._count.managerAccesses || sameVenue.visibilityStatus === "paused" ||
      await tx.acquisitionLead.findUnique({ where: { convertedVenueId: sameVenue.id }, select: { id: true } }))) {
      return { status: 409, message: "O local já tem um cadastro vinculado, pausado ou com gestão oficial." };
    }
    const venue = sameVenue || await tx.venue.create({ data: {
      name: lead.venueName, slug: `local-${createHash("sha256").update(lead.discoveryKey).digest("hex").slice(0, 24)}`,
      address: input.address, neighborhood: input.neighborhood, region: input.region, city: lead.city,
      state: "SP", openDays: [], visibilityStatus: "draft", creationOrigin: GARIMPEIRO_PROFILE_ORIGIN
    } });
    await tx.acquisitionLead.update({ where: { id }, data: {
      address: input.address, neighborhood: input.neighborhood, region: input.region,
      convertedVenueId: venue.id, discoveryVerifiedAt: new Date()
    } });
    await tx.auditLog.create({ data: { actorUserId, action: "acquisition.discovered_venue_verified",
      subjectType: "acquisition_lead", subjectId: id, metadata: { venueId: venue.id, evidenceUrl: input.evidenceUrl } } });
    return { status: 200, venueId: venue.id };
  });
}
