-- Ingestion storage only. Does not publish or modify existing events.
CREATE TABLE "AcquisitionEventCandidate" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "eventDate" TEXT NOT NULL,
  "startTime" TEXT,
  "endTime" TEXT,
  "normalizedPayload" JSONB NOT NULL,
  "processingStatus" TEXT NOT NULL DEFAULT 'received',
  "firstObservedAt" TIMESTAMP(3) NOT NULL,
  "lastObservedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AcquisitionEventCandidate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AcquisitionEventCandidate_leadId_fingerprint_key" ON "AcquisitionEventCandidate"("leadId", "fingerprint");
CREATE INDEX "AcquisitionEventCandidate_leadId_eventDate_idx" ON "AcquisitionEventCandidate"("leadId", "eventDate");
CREATE INDEX "AcquisitionEventCandidate_processingStatus_createdAt_idx" ON "AcquisitionEventCandidate"("processingStatus", "createdAt");
ALTER TABLE "AcquisitionEventCandidate" ADD CONSTRAINT "AcquisitionEventCandidate_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "AcquisitionLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AcquisitionCandidateEvidence" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "sourceUrlKey" TEXT NOT NULL,
  "externalEventId" TEXT,
  "observedAt" TIMESTAMP(3) NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL,
  "excerpt" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AcquisitionCandidateEvidence_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AcquisitionCandidateEvidence_candidateId_sourceId_sourceUrlKey_key" ON "AcquisitionCandidateEvidence"("candidateId", "sourceId", "sourceUrlKey");
CREATE UNIQUE INDEX "AcquisitionCandidateEvidence_sourceId_externalEventId_key" ON "AcquisitionCandidateEvidence"("sourceId", "externalEventId");
CREATE INDEX "AcquisitionCandidateEvidence_sourceId_observedAt_idx" ON "AcquisitionCandidateEvidence"("sourceId", "observedAt");
ALTER TABLE "AcquisitionCandidateEvidence" ADD CONSTRAINT "AcquisitionCandidateEvidence_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "AcquisitionEventCandidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AcquisitionCandidateEvidence" ADD CONSTRAINT "AcquisitionCandidateEvidence_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AcquisitionEventSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
