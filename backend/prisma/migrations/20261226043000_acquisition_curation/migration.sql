ALTER TABLE "AcquisitionEventCandidate"
  ADD COLUMN "withdrawnAt" TIMESTAMP(3),
  ADD COLUMN "reimportBlockedAt" TIMESTAMP(3);
