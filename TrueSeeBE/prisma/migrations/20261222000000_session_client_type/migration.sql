-- CreateEnum
CREATE TYPE "SessionClientType" AS ENUM ('MOBILE', 'WEB');

-- AlterTable: sessions that exist already belong to the phone app.
ALTER TABLE "AuthSession" ADD COLUMN "clientType" "SessionClientType" NOT NULL DEFAULT 'MOBILE';
