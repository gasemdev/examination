-- CreateEnum
CREATE TYPE "ExamTrack" AS ENUM ('ADMINISTRATION', 'FORENSIC', 'OPERATIONS');

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "tracks" "ExamTrack"[] DEFAULT ARRAY[]::"ExamTrack"[];
