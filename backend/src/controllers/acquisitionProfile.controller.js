import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { prepareAcquisitionVenueDraft } from "../services/acquisitionProfilePreparation.service.js";
import { verifyAcquisitionVenueIdentity } from "../services/acquisitionVenueIdentityVerification.service.js";

const paramsSchema = z.object({ id: z.string().uuid() });
const bodySchema = z.object({ state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/) }).strict();
const identityBodySchema = z.object({ sourceId: z.string().uuid() }).strict();

export async function verifyAcquisitionLeadIdentity(req, res, next) {
  try {
    const { id } = paramsSchema.parse(req.params);
    const { sourceId } = identityBodySchema.parse(req.body);
    const result = await verifyAcquisitionVenueIdentity(prisma, id, sourceId, req.user.id);
    if (![200, 201].includes(result.status)) return res.status(result.status).json({ reasons: result.reasons });
    if (!result.reused) await recordAuditEvent({ req, action: "acquisition.venue_identity_verified", subjectType: "acquisition_lead", subjectId: id, metadata: { sourceId, sourceUrl: result.item.sourceUrl, pageSha256: result.item.pageSha256, identityDigest: result.item.identityDigest } });
    res.status(result.status).json({ item: { id: result.item.id, sourceId, sourceUrl: result.item.sourceUrl, evidenceExcerpt: result.item.evidenceExcerpt, verifiedAt: result.item.verifiedAt }, reused: result.reused });
  } catch (error) { next(error); }
}

export async function createAcquisitionVenueDraft(req, res, next) {
  try {
    const { id } = paramsSchema.parse(req.params);
    const { state } = bodySchema.parse(req.body);
    const result = await prepareAcquisitionVenueDraft(prisma, id, state);
    if (result.status !== 201) return res.status(result.status).json({ reasons: result.reasons, duplicateVenueIds: result.duplicateVenueIds, conflictingLeadIds: result.conflictingLeadIds, venueId: result.venueId });
    await recordAuditEvent({ req, action: "acquisition.garimpeiro_venue_draft_created", subjectType: "acquisition_lead", subjectId: id, metadata: { venueId: result.venue.id, supportingCandidateIds: result.supportingCandidateIds } });
    res.status(201).json({ item: result.venue, publication: "disabled" });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ reasons: ["catalog_identity_conflict"] });
    next(error);
  }
}
