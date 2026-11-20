-- CreateTable
CREATE TABLE "ProviderSession" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vendorCode" TEXT NOT NULL,
    "gameCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "ProviderSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderTransaction" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "vendorCode" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "ledgerEntryId" TEXT,
    "roundRef" TEXT,
    "rolledBackAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProviderSession_token_key" ON "ProviderSession"("token");

-- CreateIndex
CREATE INDEX "ProviderSession_userId_createdAt_idx" ON "ProviderSession"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ProviderSession_expiresAt_idx" ON "ProviderSession"("expiresAt");

-- CreateIndex
CREATE INDEX "ProviderTransaction_sessionId_createdAt_idx" ON "ProviderTransaction"("sessionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTransaction_vendorCode_reference_key" ON "ProviderTransaction"("vendorCode", "reference");

-- AddForeignKey
ALTER TABLE "ProviderSession" ADD CONSTRAINT "ProviderSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTransaction" ADD CONSTRAINT "ProviderTransaction_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ProviderSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
