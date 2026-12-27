CREATE TABLE "GarimpeiroGlobalSource" (
  "key" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "approvalNote" TEXT NOT NULL,
  "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GarimpeiroGlobalSource_pkey" PRIMARY KEY ("key")
);
