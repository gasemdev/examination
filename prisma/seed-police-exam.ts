// นำเข้าเฉพาะชุดข้อสอบนายสิบตำรวจ (ไม่แตะผู้ใช้ทดลอง)
// รัน: npm run db:seed:police — รันซ้ำได้ ชุดที่มีอยู่แล้วจะถูกข้าม

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

import { seedPoliceExams } from "./police-exams";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

seedPoliceExams(prisma)
  .catch((error) => {
    console.error("❌ นำเข้าข้อสอบไม่สำเร็จ:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
