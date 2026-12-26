CREATE TABLE "AcquisitionCaptureRun" (
  "id" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "trigger" TEXT NOT NULL DEFAULT 'manual',
  "status" TEXT NOT NULL DEFAULT 'started',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "itemsFound" INTEGER NOT NULL DEFAULT 0,
  "itemsSaved" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT,
  CONSTRAINT "AcquisitionCaptureRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AcquisitionCaptureRun_sourceId_startedAt_idx" ON "AcquisitionCaptureRun"("sourceId", "startedAt");
CREATE INDEX "AcquisitionCaptureRun_status_startedAt_idx" ON "AcquisitionCaptureRun"("status", "startedAt");
ALTER TABLE "AcquisitionCaptureRun" ADD CONSTRAINT "AcquisitionCaptureRun_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AcquisitionEventSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
