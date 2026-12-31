-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "paidOutAt" TIMESTAMP(3),
ADD COLUMN     "payoutTransferId" TEXT;

-- CreateTable
CREATE TABLE "payout_accounts" (
    "userId" UUID NOT NULL,
    "stripeAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "payout_accounts_stripeAccountId_key" ON "payout_accounts"("stripeAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_payoutTransferId_key" ON "bookings"("payoutTransferId");

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
