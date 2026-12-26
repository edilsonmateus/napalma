CREATE TABLE "AcquisitionDefaultPoster" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "imageUrl" TEXT NOT NULL,
  "checksum" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastUsedRound" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AcquisitionDefaultPoster_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AcquisitionDefaultPoster_checksum_key" ON "AcquisitionDefaultPoster"("checksum");

CREATE TABLE "AcquisitionPosterRotation" (
  "id" INTEGER NOT NULL,
  "round" INTEGER NOT NULL DEFAULT 1,
  "recentPosterIds" TEXT[] DEFAULT ARRAY[]::TEXT[],

  CONSTRAINT "AcquisitionPosterRotation_pkey" PRIMARY KEY ("id")
);

INSERT INTO "AcquisitionPosterRotation" ("id") VALUES (1);
