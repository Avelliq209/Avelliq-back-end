-- CreateTable
CREATE TABLE "blocked_times" (
    "id" UUID NOT NULL,
    "professionalId" UUID NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isFullDay" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_times_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "blocked_times_range_check" CHECK ("endsAt" > "startsAt")
);

-- CreateIndex
CREATE INDEX "blocked_times_professionalId_startsAt_idx" ON "blocked_times"("professionalId", "startsAt");

-- AddForeignKey
ALTER TABLE "blocked_times" ADD CONSTRAINT "blocked_times_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
