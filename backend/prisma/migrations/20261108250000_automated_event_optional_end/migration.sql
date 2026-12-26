ALTER TABLE "Event" ALTER COLUMN "endDate" DROP NOT NULL;

ALTER TABLE "Event" ADD CONSTRAINT "Event_endDate_origin_check" CHECK (
  "endDate" IS NOT NULL OR ("origin" = 'automated' AND "isRecurring" = false)
);
