-- CreateEnum
CREATE TYPE "SubmitReason" AS ENUM ('MANUAL', 'TIME_UP', 'AWAY');

-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "submitReason" "SubmitReason";
