-- AlterTable
ALTER TABLE "GameCatalogEntry" ADD COLUMN     "gameCode" TEXT,
ADD COLUMN     "maintenance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "popular" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publishedRtp" DECIMAL(5,2),
ADD COLUMN     "section" TEXT,
ADD COLUMN     "thumbnailUrl2" TEXT,
ADD COLUMN     "vendorId" TEXT;

-- CreateTable
CREATE TABLE "GameVendor" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "logoUrl" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "maintenance" BOOLEAN NOT NULL DEFAULT false,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameVendor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GameVendor_code_key" ON "GameVendor"("code");

-- CreateIndex
CREATE INDEX "GameVendor_enabled_section_displayOrder_idx" ON "GameVendor"("enabled", "section", "displayOrder");

-- CreateIndex
CREATE INDEX "GameCatalogEntry_vendorId_idx" ON "GameCatalogEntry"("vendorId");

-- AddForeignKey
ALTER TABLE "GameCatalogEntry" ADD CONSTRAINT "GameCatalogEntry_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "GameVendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
