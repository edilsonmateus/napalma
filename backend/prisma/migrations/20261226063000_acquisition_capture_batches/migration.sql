CREATE TABLE "AcquisitionCaptureBatch" (
  "id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'running',
  "fromDate" TEXT NOT NULL,
  "toDate" TEXT NOT NULL,
  "total" INTEGER NOT NULL DEFAULT 0,
  "processed" INTEGER NOT NULL DEFAULT 0,
  "results" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AcquisitionCaptureBatch_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AcquisitionCaptureBatch_createdAt_idx" ON "AcquisitionCaptureBatch"("createdAt");
