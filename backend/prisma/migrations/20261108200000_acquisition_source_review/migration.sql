-- Record why an administrator marked a public source eligible.
ALTER TABLE "AcquisitionEventSource"
ADD COLUMN "eligibilityNote" TEXT,
ADD COLUMN "reviewedAt" TIMESTAMP(3),
ADD COLUMN "reviewedByUserId" TEXT;
