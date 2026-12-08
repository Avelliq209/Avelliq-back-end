-- AlterTable
ALTER TABLE "professional_profiles" ADD COLUMN     "about" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "availableDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "backgroundCheckedAt" TIMESTAMP(3),
ADD COLUMN     "careType" TEXT,
ADD COLUMN     "dislikes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "experienceYears" INTEGER,
ADD COLUMN     "headline" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "hourlyRate" INTEGER,
ADD COLUMN     "likes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "pitch" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "roleTitle" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "serviceArea" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tagline" TEXT NOT NULL DEFAULT '';

