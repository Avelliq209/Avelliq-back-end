-- AlterTable
ALTER TABLE "client_profiles" ALTER COLUMN "phoneNumber" DROP NOT NULL,
ALTER COLUMN "city" DROP NOT NULL,
ALTER COLUMN "homeAddress" DROP NOT NULL;

-- CreateTable
CREATE TABLE "client_questionnaires" (
    "userId" UUID NOT NULL,
    "supportRecipients" TEXT[],
    "supportAreas" TEXT[],
    "supportFrequency" TEXT NOT NULL,
    "involvement" TEXT NOT NULL,
    "priorities" TEXT[],
    "lifeSeasons" TEXT[],
    "startTimeline" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_questionnaires_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "client_questionnaires" ADD CONSTRAINT "client_questionnaires_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
