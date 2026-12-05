import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { createSession, hashPassword, hashToken, toAuthUser } from "@/lib/auth";

const schema = z.object({ token: z.string().min(10), password: z.string().min(6).max(200) });

/** โทเคนจากลิงก์ในอีเมลที่ยังใช้ได้ (ไม่หมดอายุ ไม่เคยใช้ บัญชียังไม่ถูกลบ) */
async function findValidToken(token: string) {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!record || record.usedAt || record.expiresAt <= new Date() || record.user.deletedAt) return null;
  return record;
}

/** GET ?token= → ตรวจว่าลิงก์ยังใช้ได้ไหม (หน้าเว็บแจ้งก่อนให้กรอกรหัสผ่าน) */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const record = token ? await findValidToken(token) : null;
  return NextResponse.json({ valid: record !== null, email: record?.user.email ?? null });
}

/** POST { token, password } → ตั้งรหัสผ่านใหม่ ออกจากระบบทุกเครื่อง แล้วเข้าสู่ระบบให้ที่เครื่องนี้ */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });

  try {
    const record = await findValidToken(parsed.data.token);
    if (!record) return NextResponse.json({ message: "ลิงก์หมดอายุหรือถูกใช้ไปแล้ว" }, { status: 410 });

    const passwordHash = await hashPassword(parsed.data.password);
    const [user] = await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.passwordResetToken.deleteMany({ where: { userId: record.userId, usedAt: null } }),
      prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);
    // ยังรออนุมัติ: ตั้งรหัสผ่านได้ แต่ยังเข้าสู่ระบบไม่ได้
    if (!user.approvedAt) return NextResponse.json({ pending: true });
    await createSession(user.id);
    return NextResponse.json({ user: toAuthUser(user) });
  } catch (error) {
    console.error("POST /api/auth/reset-password error:", error);
    return NextResponse.json({ message: "ไม่สามารถตั้งรหัสผ่านใหม่ได้" }, { status: 500 });
  }
}
