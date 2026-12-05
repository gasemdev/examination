import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

import { seedPoliceExams } from "./police-exams";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({
  adapter,
});

const demoSalt = randomBytes(16).toString("hex");
const demoPasswordHash = `${demoSalt}:${scryptSync(
  "password123",
  demoSalt,
  64
).toString("hex")}`;

async function main() {
  console.log("🌱 Starting seed...");
const user = await prisma.user.upsert({
  where: {
    email: "student@example.com",
  },
  update: {
    name: "นักเรียนทดลอง",
    username: "demo",
    passwordHash: demoPasswordHash,
    role: "STUDENT",
    approvedAt: new Date(),
  },
  create: {
    name: "นักเรียนทดลอง",
    email: "student@example.com",
    username: "demo",
    passwordHash: demoPasswordHash,
    role: "STUDENT",
    approvedAt: new Date(),
  },
});

console.log(`✅ Demo user created: ${user.email}`);

  // บัญชีผู้ดูแลสำหรับทดลองหน้า /admin (รหัสผ่านเดียวกับบัญชีนักเรียนทดลอง)
  const admin = await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: { role: "ADMIN", approvedAt: new Date(), nameEn: "Administrator" },
    create: {
      name: "ผู้ดูแลระบบ",
      nameEn: "Administrator",
      email: "admin@example.com",
      username: "admin",
      passwordHash: demoPasswordHash,
      role: "ADMIN",
      approvedAt: new Date(),
    },
  });
  console.log(`✅ Admin user created: ${admin.email}`);
  // ชุดข้อสอบนายสิบตำรวจ (รันซ้ำได้ ชุดที่มีอยู่แล้วจะถูกข้าม)
  await seedPoliceExams(prisma);

  // บัญชีทดลอง (ปุ่ม "ทดลองใช้งาน") ทำได้เฉพาะชุดแรก แอดมินเปลี่ยนได้ในแท็บนักเรียน
  const firstExam = await prisma.exam.findFirst({ where: { deletedAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, title: true } });
  if (firstExam) {
    await prisma.user.update({ where: { id: user.id }, data: { examAccessRestricted: true } });
    await prisma.userExamAccess.deleteMany({ where: { userId: user.id } });
    await prisma.userExamAccess.create({ data: { userId: user.id, examId: firstExam.id } });
    console.log(`✅ Demo user limited to: ${firstExam.title}`);
  }

  console.log("🎉 Seed completed!");
}

main()
  .catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
