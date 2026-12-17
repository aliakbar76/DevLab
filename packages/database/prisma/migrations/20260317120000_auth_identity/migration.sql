-- AlterTable
ALTER TABLE "User"
ADD COLUMN "username" TEXT,
ADD COLUMN "usernameNormalized" TEXT,
ADD COLUMN "emailNormalized" TEXT,
ADD COLUMN "mobile" TEXT,
ADD COLUMN "mobileNormalized" TEXT,
ADD COLUMN "passwordHash" TEXT,
ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Backfill normalized identity fields from existing emails.
UPDATE "User"
SET
  "emailNormalized" = lower(trim("email")),
  "username" = split_part(lower(trim("email")), '@', 1),
  "usernameNormalized" = split_part(lower(trim("email")), '@', 1);

-- Disambiguate any colliding usernames by appending a short id suffix.
WITH ranked AS (
  SELECT
    "id",
    "usernameNormalized",
    ROW_NUMBER() OVER (PARTITION BY "usernameNormalized" ORDER BY "id") AS rn
  FROM "User"
)
UPDATE "User" AS u
SET
  "username" = u."username" || '-' || right(u."id", 4),
  "usernameNormalized" = u."usernameNormalized" || '-' || right(u."id", 4)
FROM ranked AS r
WHERE u."id" = r."id"
  AND r.rn > 1;

ALTER TABLE "User" ALTER COLUMN "username" SET NOT NULL;
ALTER TABLE "User" ALTER COLUMN "usernameNormalized" SET NOT NULL;
ALTER TABLE "User" ALTER COLUMN "emailNormalized" SET NOT NULL;

DROP INDEX IF EXISTS "User_email_key";

CREATE UNIQUE INDEX "User_usernameNormalized_key" ON "User"("usernameNormalized");
CREATE UNIQUE INDEX "User_emailNormalized_key" ON "User"("emailNormalized");
CREATE UNIQUE INDEX "User_mobileNormalized_key" ON "User"("mobileNormalized");
