CREATE TABLE "AcquisitionVenueIdentityVerification" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "identityDigest" VARCHAR(64) NOT NULL,
    "pageSha256" VARCHAR(64) NOT NULL,
    "evidenceExcerpt" TEXT NOT NULL,
    "verifiedByUserId" TEXT,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AcquisitionVenueIdentityVerification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AcquisitionVenueIdentityVerification_leadId_verifiedAt_idx" ON "AcquisitionVenueIdentityVerification"("leadId", "verifiedAt");
ALTER TABLE "AcquisitionVenueIdentityVerification" ADD CONSTRAINT "AcquisitionVenueIdentityVerification_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "AcquisitionLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AcquisitionVenueIdentityVerification" ADD CONSTRAINT "AcquisitionVenueIdentityVerification_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AcquisitionEventSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
