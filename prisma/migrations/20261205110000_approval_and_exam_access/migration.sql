-- AlterTable
ALTER TABLE "User" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "examAccessRestricted" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "UserExamAccess" (
    "userId" INTEGER NOT NULL,
    "examId" INTEGER NOT NULL,

    CONSTRAINT "UserExamAccess_pkey" PRIMARY KEY ("userId","examId")
);

-- CreateIndex
CREATE INDEX "UserExamAccess_examId_idx" ON "UserExamAccess"("examId");

-- AddForeignKey
ALTER TABLE "UserExamAccess" ADD CONSTRAINT "UserExamAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserExamAccess" ADD CONSTRAINT "UserExamAccess_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- บัญชีที่มีอยู่ก่อนแล้วถือว่าอนุมัติแล้ว
UPDATE "User" SET "approvedAt" = "createdAt" WHERE "approvedAt" IS NULL;
