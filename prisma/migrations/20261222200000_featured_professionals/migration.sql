-- AlterTable
ALTER TABLE "professional_profiles" ADD COLUMN "isFeatured" BOOLEAN NOT NULL DEFAULT false;

-- Members who bought Premium before this column existed
UPDATE "professional_profiles" SET "isFeatured" = true
WHERE "userId" IN (SELECT "userId" FROM "memberships" WHERE "plan" = 'PREMIUM');
