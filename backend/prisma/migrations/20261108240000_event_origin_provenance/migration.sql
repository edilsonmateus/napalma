ALTER TABLE "Event"
  ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN "acquisitionCandidateId" TEXT,
  ADD COLUMN "acquisitionSourceUrl" TEXT,
  ADD COLUMN "acquisitionObservedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Event_acquisitionCandidateId_key" ON "Event"("acquisitionCandidateId");

ALTER TABLE "Event" ADD CONSTRAINT "Event_acquisitionCandidateId_fkey"
  FOREIGN KEY ("acquisitionCandidateId") REFERENCES "AcquisitionEventCandidate"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Event" ADD CONSTRAINT "Event_origin_provenance_check" CHECK (
  ("origin" = 'manual' AND "acquisitionCandidateId" IS NULL AND "acquisitionSourceUrl" IS NULL AND "acquisitionObservedAt" IS NULL)
  OR
  ("origin" = 'automated' AND "isDemo" = false AND "acquisitionCandidateId" IS NOT NULL AND "acquisitionSourceUrl" IS NOT NULL AND "acquisitionObservedAt" IS NOT NULL)
);
