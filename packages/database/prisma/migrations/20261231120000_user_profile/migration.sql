-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('employed', 'selfEmployed', 'freelancer', 'unemployed', 'student');

-- CreateTable
CREATE TABLE "UserProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "mobileNormalized" TEXT NOT NULL,
    "nationalId" TEXT NOT NULL,
    "birthDate" DATE NOT NULL,
    "workExperience" INTEGER NOT NULL,
    "address" TEXT,
    "website" TEXT,
    "employmentType" "EmploymentType" NOT NULL,
    "companyName" TEXT,
    "skills" TEXT[],
    "biography" TEXT,
    "profileImageStorageKey" TEXT,
    "profileImageMimeType" TEXT,
    "profileImageByteSize" INTEGER,
    "profileImageWidth" INTEGER,
    "profileImageHeight" INTEGER,
    "profileImageOriginalName" TEXT,
    "resumeStorageKey" TEXT,
    "resumeMimeType" TEXT,
    "resumeByteSize" INTEGER,
    "resumeOriginalName" TEXT,
    "termsAcceptedAt" TIMESTAMP(3) NOT NULL,
    "termsVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");
CREATE UNIQUE INDEX "UserProfile_mobileNormalized_key" ON "UserProfile"("mobileNormalized");
CREATE UNIQUE INDEX "UserProfile_nationalId_key" ON "UserProfile"("nationalId");

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_nationalId_format"
CHECK ("nationalId" ~ '^[0-9]{10}$');

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_mobile_canonical"
CHECK ("mobileNormalized" ~ '^\+989[0-9]{9}$' AND "mobile" = "mobileNormalized");

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_workExperience_range"
CHECK ("workExperience" >= 0 AND "workExperience" <= 80);

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_address_length"
CHECK ("address" IS NULL OR (char_length("address") >= 10 AND char_length("address") <= 500));

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_website_length"
CHECK ("website" IS NULL OR char_length("website") <= 2048);

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_companyName_length"
CHECK ("companyName" IS NULL OR (char_length("companyName") >= 2 AND char_length("companyName") <= 150));

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_company_employment"
CHECK (
  (
    "employmentType" IN ('employed', 'selfEmployed')
    AND "companyName" IS NOT NULL
  )
  OR (
    "employmentType" = 'freelancer'
  )
  OR (
    "employmentType" IN ('unemployed', 'student')
    AND "companyName" IS NULL
  )
);

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_skills_count"
CHECK (cardinality("skills") >= 1 AND cardinality("skills") <= 20);

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_biography_length"
CHECK ("biography" IS NULL OR char_length("biography") <= 2000);

ALTER TABLE "UserProfile"
ADD CONSTRAINT "UserProfile_terms_present"
CHECK (char_length("termsVersion") > 0);
