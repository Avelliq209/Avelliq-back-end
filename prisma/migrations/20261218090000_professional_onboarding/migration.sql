-- AlterTable
ALTER TABLE "professional_profiles" ALTER COLUMN "phoneNumber" DROP NOT NULL,
ALTER COLUMN "dateOfBirth" DROP NOT NULL,
ALTER COLUMN "city" DROP NOT NULL,
ALTER COLUMN "state" DROP NOT NULL,
ALTER COLUMN "homeAddress" DROP NOT NULL,
ALTER COLUMN "zipCode" DROP NOT NULL,
ALTER COLUMN "serviceCategory" DROP NOT NULL,
ALTER COLUMN "yearsOfExperience" DROP NOT NULL,
ALTER COLUMN "availability" DROP NOT NULL,
ALTER COLUMN "backgroundCheckConsentAt" DROP NOT NULL;

-- CreateTable
CREATE TABLE "professional_registrations" (
    "userId" UUID NOT NULL,
    "legalName" TEXT NOT NULL,
    "services" TEXT[],
    "hasQualifications" BOOLEAN NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "professional_registrations_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "professional_details" (
    "userId" UUID NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "professional_details_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "professional_registrations" ADD CONSTRAINT "professional_registrations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_details" ADD CONSTRAINT "professional_details_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
