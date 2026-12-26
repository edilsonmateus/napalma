import { prisma } from "../src/lib/prisma.js";
import { assessAcquisitionProfilePreparation } from "../src/services/acquisitionProfilePreparation.service.js";

try {
  const [leads, venues] = await Promise.all([
    prisma.acquisitionLead.findMany({
      include: {
        eventCandidates: { include: { evidences: { include: { source: true } } } },
        identityVerifications: { orderBy: { verifiedAt: "desc" }, take: 3, include: { source: true } }
      },
      orderBy: { venueName: "asc" }
    }),
    prisma.venue.findMany({ select: { id: true, slug: true, name: true, address: true, city: true } })
  ]);
  for (const lead of leads) {
    const assessment = assessAcquisitionProfilePreparation(lead, leads, venues);
    console.log(JSON.stringify({ leadId: lead.id, venueName: lead.venueName, ready: assessment.ready, reasons: assessment.reasons, supportingCandidates: assessment.supportingCandidateIds.length, linkedVenueId: lead.convertedVenueId }));
  }
} finally {
  await prisma.$disconnect();
}
