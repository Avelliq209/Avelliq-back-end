-- AlterTable
ALTER TABLE "care_requests" ADD COLUMN     "details" TEXT NOT NULL,
ADD COLUMN     "location" TEXT NOT NULL,
ADD COLUMN     "startDate" DATE NOT NULL;

-- AlterTable
ALTER TABLE "care_request_applications" ADD COLUMN     "message" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "care_requests_serviceCategory_status_startDate_idx" ON "care_requests"("serviceCategory", "status", "startDate");

-- CreateIndex
CREATE INDEX "care_request_applications_professionalId_idx" ON "care_request_applications"("professionalId");
