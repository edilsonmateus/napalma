-- Additive source catalog; existing acquisition and event rows are unchanged.
ALTER TABLE "AcquisitionLead" ADD COLUMN "websiteUrl" TEXT;

CREATE TABLE "AcquisitionEventSource" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "urlKey" TEXT NOT NULL,
  "isWebsite" BOOLEAN NOT NULL DEFAULT false,
  "eligibilityStatus" TEXT NOT NULL DEFAULT 'pending_review',
  "blockedByAdmin" BOOLEAN NOT NULL DEFAULT false,
  "lastCheckedAt" TIMESTAMP(3),
  "lastSuccessAt" TIMESTAMP(3),
  "lastErrorAt" TIMESTAMP(3),
  "lastError" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AcquisitionEventSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AcquisitionEventSource_leadId_urlKey_key" ON "AcquisitionEventSource"("leadId", "urlKey");
CREATE INDEX "AcquisitionEventSource_leadId_eligibilityStatus_idx" ON "AcquisitionEventSource"("leadId", "eligibilityStatus");
CREATE UNIQUE INDEX "AcquisitionEventSource_one_website_per_lead" ON "AcquisitionEventSource"("leadId") WHERE "isWebsite" = true;
ALTER TABLE "AcquisitionEventSource" ADD CONSTRAINT "AcquisitionEventSource_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "AcquisitionLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
