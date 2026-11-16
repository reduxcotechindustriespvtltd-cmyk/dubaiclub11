-- AlterTable
ALTER TABLE "CrashChain" ADD COLUMN     "checkpointInterval" INTEGER NOT NULL DEFAULT 1000;

-- AlterTable
ALTER TABLE "CrashRound" ADD COLUMN     "chainId" TEXT;

-- CreateTable
CREATE TABLE "CrashChainCheckpoint" (
    "chainId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "CrashChainCheckpoint_pkey" PRIMARY KEY ("chainId","index")
);

-- AddForeignKey
ALTER TABLE "CrashChainCheckpoint" ADD CONSTRAINT "CrashChainCheckpoint_chainId_fkey" FOREIGN KEY ("chainId") REFERENCES "CrashChain"("id") ON DELETE CASCADE ON UPDATE CASCADE;
