-- ชื่อผู้ใช้ภาษาอังกฤษ (แสดงเมื่อเลือกภาษา EN)
ALTER TABLE "User" ADD COLUMN "nameEn" TEXT;

-- บัญชีผู้ดูแลทดลองจาก seed
UPDATE "User" SET "nameEn" = 'Administrator' WHERE "email" = 'admin@example.com' AND "nameEn" IS NULL;
