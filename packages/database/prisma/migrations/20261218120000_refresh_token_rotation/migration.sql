-- Refresh-token rotation requires lineage that legacy AuthSession rows do not have.
-- Invalidate existing sessions so clients re-authenticate. Users, passwords, and app data stay intact.
DELETE FROM "AuthSession";

-- CreateEnum
CREATE TYPE "AuthClientApp" AS ENUM ('WEB', 'ADMIN');

-- AlterTable
ALTER TABLE "AuthSession" DROP COLUMN "refreshTokenHash";
ALTER TABLE "AuthSession" DROP COLUMN "csrfTokenHash";
ALTER TABLE "AuthSession" ADD COLUMN "clientApp" "AuthClientApp" NOT NULL DEFAULT 'WEB';
ALTER TABLE "AuthSession" ADD COLUMN "currentGeneration" INTEGER NOT NULL DEFAULT 1;

-- DropIndex leftover unique hashes are removed with the columns; keep session indexes.

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "generation" INTEGER NOT NULL,
    "parentTokenId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revocationReason" TEXT,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_parentTokenId_key" ON "RefreshToken"("parentTokenId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_sessionId_generation_key" ON "RefreshToken"("sessionId", "generation");

-- CreateIndex
CREATE INDEX "RefreshToken_sessionId_consumedAt_idx" ON "RefreshToken"("sessionId", "consumedAt");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE INDEX "AuthSession_clientApp_idx" ON "AuthSession"("clientApp");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AuthSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_parentTokenId_fkey" FOREIGN KEY ("parentTokenId") REFERENCES "RefreshToken"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- At most one usable refresh token per session family.
CREATE UNIQUE INDEX "RefreshToken_one_active_per_session"
ON "RefreshToken" ("sessionId")
WHERE "consumedAt" IS NULL AND "revokedAt" IS NULL;

-- Drop the temporary default after backfill; new sessions must set clientApp explicitly.
ALTER TABLE "AuthSession" ALTER COLUMN "clientApp" DROP DEFAULT;
