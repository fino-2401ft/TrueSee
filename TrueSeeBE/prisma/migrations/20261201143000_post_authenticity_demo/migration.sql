-- AlterTable
ALTER TABLE "User" ADD COLUMN "isVerified" BOOLEAN NOT NULL DEFAULT false;

-- CreateEnum
CREATE TYPE "AuthenticityKind" AS ENUM ('UNKNOWN', 'AUTHENTIC', 'SYNTHETIC');

-- AlterTable
ALTER TABLE "Post" ADD COLUMN "authenticityKind" "AuthenticityKind" NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE "Post" ADD COLUMN "authenticityScore" DOUBLE PRECISION;
ALTER TABLE "Post" ADD COLUMN "authenticityLabel" TEXT;
ALTER TABLE "Post" ADD COLUMN "provenanceTag" TEXT;
ALTER TABLE "Post" ADD COLUMN "engagementBoostLikes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Post" ADD COLUMN "engagementBoostComments" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Post" ADD COLUMN "engagementBoostShares" INTEGER NOT NULL DEFAULT 0;
