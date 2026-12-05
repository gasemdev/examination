import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionUser, hashPassword, toAuthUser, verifyPassword } from "@/lib/auth";

const schema = z.object({ currentPassword: z.string().optional().default(""), newPassword: z.string().min(6).max(200) });

/**
 * POST /api/auth/password: ผู้ใช้ตั้ง/เปลี่ยนรหัสผ่านของตัวเอง
 * - มีรหัสผ่านอยู่แล้ว: ต้องกรอกรหัสผ่านปัจจุบันให้ถูก
 * - บัญชีจาก Google ที่ยังไม่มีรหัสผ่าน: ตั้งได้เลย (หลังจากนั้นเข้าได้ทั้ง Google และรหัสผ่าน)
 * เปลี่ยนแล้วออกจากระบบเครื่องอื่นทั้งหมด (เครื่องนี้ยังอยู่)
 */
export async function POST(request: Request) {
  const current = await getSessionUser();
  if (!current) return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
  if (current.user.isDemo) return NextResponse.json({ code: "demo", message: "บัญชีทดลองเปลี่ยนรหัสผ่านไม่ได้" }, { status: 403 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "invalid", message: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" }, { status: 400 });

  const user = await prisma.user.findUniqueOrThrow({ where: { id: current.session.userId } });
  if (user.passwordHash !== null && !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return NextResponse.json({ code: "wrongPassword", message: "รหัสผ่านปัจจุบันไม่ถูกต้อง" }, { status: 400 });
  }

  const [updated] = await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.newPassword) } }),
    prisma.session.deleteMany({ where: { userId: user.id, id: { not: current.session.id } } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
  ]);
  return NextResponse.json({ user: toAuthUser(updated) });
}
