-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "questionIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
