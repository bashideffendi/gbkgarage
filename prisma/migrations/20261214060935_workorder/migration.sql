-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('QUEUED', 'INSPECTING', 'AWAITING_APPROVAL', 'IN_PROGRESS', 'WAITING_PARTS', 'QC', 'READY', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WorkOrderEventType" AS ENUM ('STATUS', 'NOTE', 'PHOTO');

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('OK', 'ATTENTION', 'URGENT', 'NOT_CHECKED');

-- CreateEnum
CREATE TYPE "EstimateStatus" AS ENUM ('DRAFT', 'SENT', 'RESPONDED');

-- CreateEnum
CREATE TYPE "EstimateItemKind" AS ENUM ('LABOR', 'PART');

-- CreateEnum
CREATE TYPE "EstimatePriority" AS ENUM ('URGENT', 'RECOMMENDED');

-- CreateEnum
CREATE TYPE "EstimateDecision" AS ENUM ('PENDING', 'APPROVED', 'DECLINED');

-- CreateEnum
CREATE TYPE "RespondedVia" AS ENUM ('PORTAL', 'PHONE', 'IN_PERSON');

-- CreateTable
CREATE TABLE "work_order" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3),
    "customerId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "odometerIn" INTEGER NOT NULL,
    "complaint" TEXT NOT NULL,
    "status" "WorkOrderStatus" NOT NULL DEFAULT 'QUEUED',
    "statusAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "promisedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "pickedUpAt" TIMESTAMP(3),
    "pickedUpUnpaid" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_mechanic" (
    "workOrderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "work_order_mechanic_pkey" PRIMARY KEY ("workOrderId","userId")
);

-- CreateTable
CREATE TABLE "work_order_event" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" "WorkOrderEventType" NOT NULL,
    "fromStatus" "WorkOrderStatus",
    "toStatus" "WorkOrderStatus",
    "note" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "actorId" TEXT,

    CONSTRAINT "work_order_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspection" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3),
    "completedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspection_item" (
    "id" TEXT NOT NULL,
    "inspectionId" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" "InspectionStatus" NOT NULL DEFAULT 'NOT_CHECKED',
    "note" TEXT,
    "measurement" TEXT,
    "mediaIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inspection_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "status" "EstimateStatus" NOT NULL DEFAULT 'DRAFT',
    "sentAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "respondedVia" "RespondedVia",
    "responderName" TEXT,
    "responderIp" TEXT,
    "responseNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "estimate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_item" (
    "id" TEXT NOT NULL,
    "estimateId" TEXT NOT NULL,
    "kind" "EstimateItemKind" NOT NULL,
    "serviceItemId" TEXT,
    "productId" TEXT,
    "description" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" INTEGER,
    "priority" "EstimatePriority" NOT NULL DEFAULT 'RECOMMENDED',
    "inspectionItemId" TEXT,
    "decision" "EstimateDecision" NOT NULL DEFAULT 'PENDING',
    "proposedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "estimate_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "work_order_code_key" ON "work_order"("code");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_token_key" ON "work_order"("token");

-- CreateIndex
CREATE INDEX "work_order_status_statusAt_idx" ON "work_order"("status", "statusAt");

-- CreateIndex
CREATE INDEX "work_order_customerId_idx" ON "work_order"("customerId");

-- CreateIndex
CREATE INDEX "work_order_vehicleId_idx" ON "work_order"("vehicleId");

-- CreateIndex
CREATE INDEX "work_order_mechanic_userId_idx" ON "work_order_mechanic"("userId");

-- CreateIndex
CREATE INDEX "work_order_event_workOrderId_at_idx" ON "work_order_event"("workOrderId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "inspection_workOrderId_key" ON "inspection"("workOrderId");

-- CreateIndex
CREATE INDEX "inspection_item_inspectionId_sortOrder_idx" ON "inspection_item"("inspectionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "estimate_workOrderId_round_key" ON "estimate"("workOrderId", "round");

-- CreateIndex
CREATE INDEX "estimate_item_estimateId_idx" ON "estimate_item"("estimateId");

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_mechanic" ADD CONSTRAINT "work_order_mechanic_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_mechanic" ADD CONSTRAINT "work_order_mechanic_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_event" ADD CONSTRAINT "work_order_event_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspection_item" ADD CONSTRAINT "inspection_item_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "inspection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_item" ADD CONSTRAINT "estimate_item_estimateId_fkey" FOREIGN KEY ("estimateId") REFERENCES "estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
