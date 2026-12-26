ALTER TABLE "AcquisitionPosterRotation"
  ADD COLUMN "deferredPosterIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
