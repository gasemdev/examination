-- CreateEnum
CREATE TYPE "AttemptMode" AS ENUM ('PRACTICE', 'EXAM');

-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "mode" "AttemptMode" NOT NULL DEFAULT 'PRACTICE';
