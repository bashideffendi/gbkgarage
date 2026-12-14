-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('AWAITING', 'PENDING', 'PUBLISHED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "ReminderKind" AS ENUM ('PERIODIC', 'FOLLOW_UP', 'DECLINED_WORK');

-- CreateEnum
CREATE TYPE "ReminderStatus" AS ENUM ('QUEUED', 'SENT', 'BOOKED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "RecipientStatus" AS ENUM ('QUEUED', 'SENT', 'SKIPPED');

-- CreateTable
CREATE TABLE "review" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "workOrderId" TEXT,
    "orderId" TEXT,
    "customerId" TEXT NOT NULL,
    "rating" INTEGER,
    "comment" TEXT,
    "allowPublish" BOOLEAN NOT NULL DEFAULT false,
    "status" "ReviewStatus" NOT NULL DEFAULT 'AWAITING',
    "publishedName" TEXT,
    "submittedAt" TIMESTAMP(3),
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_reminder" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" "ReminderKind" NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" "ReminderStatus" NOT NULL DEFAULT 'QUEUED',
    "workOrderId" TEXT,
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_reminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "filter" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_recipient" (
    "campaignId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "status" "RecipientStatus" NOT NULL DEFAULT 'QUEUED',
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "campaign_recipient_pkey" PRIMARY KEY ("campaignId","customerId")
);

-- CreateIndex
CREATE UNIQUE INDEX "review_token_key" ON "review"("token");

-- CreateIndex
CREATE UNIQUE INDEX "review_workOrderId_key" ON "review"("workOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "review_orderId_key" ON "review"("orderId");

-- CreateIndex
CREATE INDEX "review_status_submittedAt_idx" ON "review"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "review_customerId_idx" ON "review"("customerId");

-- CreateIndex
CREATE INDEX "service_reminder_status_dueDate_idx" ON "service_reminder"("status", "dueDate");

-- CreateIndex
CREATE INDEX "service_reminder_customerId_idx" ON "service_reminder"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "service_reminder_vehicleId_kind_dueDate_key" ON "service_reminder"("vehicleId", "kind", "dueDate");

-- CreateIndex
CREATE INDEX "campaign_recipient_customerId_idx" ON "campaign_recipient"("customerId");

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_reminder" ADD CONSTRAINT "service_reminder_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_reminder" ADD CONSTRAINT "service_reminder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
