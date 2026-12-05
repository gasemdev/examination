-- บัญชีนักเรียนทดลองชั่วคราว (แยกคนละบัญชี หมดอายุแล้วลบ)
ALTER TABLE "User" ADD COLUMN "demoExpiresAt" TIMESTAMP(3),
ADD COLUMN "demoKeyHash" TEXT;

CREATE UNIQUE INDEX "User_demoKeyHash_key" ON "User"("demoKeyHash");

CREATE INDEX "User_demoExpiresAt_idx" ON "User"("demoExpiresAt");
