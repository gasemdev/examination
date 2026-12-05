import { NextResponse } from "next/server";
import { z } from "zod";

import { getSessionUser, hashPassword, toAuthUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** ข้อมูลบัญชีจริงที่ผู้ทดลองกรอก (เหมือนสมัครปกติ) */
const upgradeSchema = z.object({
  name: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().max(100).optional().transform((value) => value || null),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(6).max(200),
});

/**
 * POST /api/auth/demo/upgrade: บัญชีทดลองขอสมัครเป็นนักเรียนจริง
 * ใส่ชื่อ/อีเมล/รหัสผ่านลงบัญชีทดลองเดิม (ผลสอบอยู่ครบ) แล้วรอแอดมินอนุมัติ
 * ระหว่างรอยังใช้เป็นบัญชีทดลองได้ตามเดิมและยังไม่นับเป็นผู้ใช้ ถ้าไม่อนุมัติก่อนหมดอายุ บัญชีจะถูกลบตามปกติ
 * ส่งซ้ำได้ (แก้ข้อมูลคำขอ)
 */
export async function POST(request: Request) {
  const current = await getSessionUser();
  if (!current?.user.demoExpiresAt) return NextResponse.json({ code: "notDemo", message: "ใช้ได้เฉพาะบัญชีทดลอง" }, { status: 403 });

  const parsed = upgradeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "invalid", message: "ข้อมูลไม่ครบหรือไม่ถูกต้อง" }, { status: 400 });
  const { name, nameEn, email, password } = parsed.data;

  try {
    // นับรวมบัญชีที่ถูกลบแล้ว (อีเมลยังถูกจองอยู่) ยกเว้นบัญชีทดลองนี้เอง
    const taken = await prisma.user.findFirst({ where: { email, id: { not: current.user.id } }, select: { id: true } });
    if (taken) return NextResponse.json({ code: "emailTaken", message: "อีเมลนี้ถูกใช้แล้ว" }, { status: 409 });

    const user = await prisma.user.update({
      where: { id: current.user.id },
      data: { name, nameEn, email, passwordHash: await hashPassword(password), demoUpgradeAt: new Date() },
    });
    return NextResponse.json({ user: toAuthUser(user) });
  } catch (error) {
    console.error("POST /api/auth/demo/upgrade error:", error);
    return NextResponse.json({ code: "failed", message: "ส่งคำขอไม่สำเร็จ" }, { status: 500 });
  }
}
