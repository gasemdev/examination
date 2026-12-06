import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { EXAM_TRACKS } from "@/lib/exam-tracks";

/** สมัครใช้งานแบบปกติ (อีเมล + รหัสผ่าน) ได้บัญชีนักเรียนที่รอแอดมินอนุมัติ (ยังเข้าสู่ระบบไม่ได้) */
const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  /** ชื่อภาษาอังกฤษ (ไม่บังคับ) แสดงเมื่อเลือกภาษา EN */
  nameEn: z.string().trim().max(100).optional().transform((value) => value || null),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  username: z.string().trim().max(50).regex(/^[A-Za-z0-9._-]*$/).transform((value) => value || null),
  password: z.string().min(6).max(200),
  /** สายที่จะสอบ: หน้าแรกเปิดสายนี้ก่อน */
  examTrack: z.enum(EXAM_TRACKS),
});

export async function POST(request: Request) {
  try {
    const parsed = registerSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ code: "invalid", message: "ข้อมูลไม่ครบหรือไม่ถูกต้อง" }, { status: 400 });
    const { name, nameEn, email, username, password, examTrack } = parsed.data;

    // นับรวมบัญชีที่ถูกลบแล้วด้วย (อีเมล/username ยังถูกจองอยู่ในฐานข้อมูล)
    const existing = await prisma.user.findFirst({ where: { OR: [{ email }, ...(username ? [{ username }] : [])] }, select: { email: true } });
    if (existing) {
      return NextResponse.json({ code: existing.email === email ? "emailTaken" : "usernameTaken", message: "อีเมลหรือชื่อผู้ใช้นี้ถูกใช้แล้ว" }, { status: 409 });
    }

    await prisma.user.create({ data: { name, nameEn, email, username, examTracks: [examTrack], passwordHash: await hashPassword(password) } });
    return NextResponse.json({ pending: true }, { status: 201 });
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json({ code: "failed", message: "ไม่สามารถสมัครใช้งานได้" }, { status: 500 });
  }
}
