ALTER TABLE "AcquisitionLead" ADD COLUMN "discoveryKey" TEXT, ADD COLUMN "discoveryVerifiedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "AcquisitionLead_discoveryKey_key" ON "AcquisitionLead"("discoveryKey");
