import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { DEMO_EMAIL, createSession, toAuthUser } from "@/lib/auth";

/**
 * POST /api/auth/demo: เข้าใช้ด้วยบัญชีนักเรียนทดลองโดยไม่ต้องกรอกรหัสผ่าน
 * ใช้ได้เมื่อมีบัญชี student@example.com (จาก prisma/seed.ts) และยังไม่ถูกลบ ปิดได้ด้วย DEMO_LOGIN=off
 */
export async function POST() {
  if (process.env.DEMO_LOGIN === "off") return NextResponse.json({ message: "ปิดการทดลองใช้งานอยู่" }, { status: 404 });
  const user = await prisma.user.findFirst({ where: { email: DEMO_EMAIL, role: "STUDENT", deletedAt: null } });
  if (!user) return NextResponse.json({ message: "ไม่พบบัญชีทดลอง" }, { status: 404 });
  await createSession(user.id);
  return NextResponse.json({ user: toAuthUser(user) });
}
