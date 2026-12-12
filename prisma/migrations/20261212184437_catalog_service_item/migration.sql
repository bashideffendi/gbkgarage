-- CreateEnum
CREATE TYPE "ServiceKind" AS ENUM ('SERVICE', 'PACKAGE');

-- CreateTable
CREATE TABLE "service_item" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "kind" "ServiceKind" NOT NULL DEFAULT 'SERVICE',
    "price" INTEGER NOT NULL,
    "priceIsFrom" BOOLEAN NOT NULL DEFAULT false,
    "durationMin" INTEGER NOT NULL,
    "description" TEXT,
    "showOnWebsite" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_item_slug_key" ON "service_item"("slug");

-- CreateIndex
CREATE INDEX "service_item_active_showOnWebsite_sortOrder_idx" ON "service_item"("active", "showOnWebsite", "sortOrder");
