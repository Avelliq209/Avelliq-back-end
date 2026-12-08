-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'AWAITING_PAYMENT' BEFORE 'PENDING';

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "careAmountCents" INTEGER NOT NULL,
ADD COLUMN     "careDetails" TEXT NOT NULL,
ADD COLUMN     "hourlyRate" INTEGER NOT NULL,
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paymentIntentId" TEXT,
ADD COLUMN     "paymentMethodLabel" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "reference" TEXT NOT NULL,
ADD COLUMN     "serviceFeeCents" INTEGER NOT NULL,
ADD COLUMN     "timeZone" TEXT NOT NULL,
ADD COLUMN     "totalCents" INTEGER NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "bookings_reference_key" ON "bookings"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_paymentIntentId_key" ON "bookings"("paymentIntentId");

