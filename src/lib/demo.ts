import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import type { ExamTrack, Prisma } from "@prisma/client";

import { DEMO_EMAIL, hashToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** อายุบัญชีทดลอง นับจากวันที่สร้าง ครบแล้วลบบัญชีและผลสอบทั้งหมด */
export const DEMO_TTL_MS = 1000 * 60 * 60 * 24 * 7;

/** คุกกี้เก็บกุญแจบัญชีทดลอง ให้เครื่องเดิมกลับเข้าบัญชีเดิม (ผลสอบเดิม) ได้จนหมดอายุ */
const demoCookie = "examio_demo";

/**
 * บัญชีที่นับเป็นผู้ใช้จริง: ไม่นับบัญชีทดลองชั่วคราว และบัญชีแม่แบบ student@example.com
 * (แม่แบบใช้กำหนดชุดข้อสอบที่บัญชีทดลองทำได้ ไม่มีใครเข้าใช้แล้ว)
 */
export const REAL_USER = { demoExpiresAt: null, email: { not: DEMO_EMAIL } } satisfies Prisma.UserWhereInput;

/** บัญชีทดลอง (ยังไม่หมดอายุหรือรอลบ) ที่ส่งคำขอสมัครเป็นนักเรียนจริง รอแอดมินอนุมัติ */
export const DEMO_UPGRADE_REQUEST = { demoExpiresAt: { not: null }, demoUpgradeAt: { not: null } } satisfies Prisma.UserWhereInput;

/** ชื่อและอีเมลชั่วคราวของบัญชีทดลอง (อีเมลโดเมน .invalid ส่งเมลไม่ได้และไม่ชนกับบัญชีจริง) */
export function demoPlaceholderIdentity() {
  return { email: `demo-${randomBytes(8).toString("hex")}@demo.invalid`, name: "นักเรียนทดลอง", nameEn: "Demo student" };
}

/** ลบบัญชีทดลองที่หมดอายุ พร้อมผลสอบ คำตอบ บุ๊กมาร์ก และ session ทั้งหมด คืนจำนวนบัญชีที่ลบ */
export async function purgeExpiredDemoUsers() {
  const expired = await prisma.user.findMany({ where: { demoExpiresAt: { lte: new Date() } }, select: { id: true } });
  if (expired.length === 0) return 0;
  const ids = expired.map((user) => user.id);
  // ExamAttempt ไม่ลบตามผู้ใช้ (Answer ลบตาม attempt) ส่วน session/bookmark/สิทธิ์ชุดข้อสอบลบตามผู้ใช้
  await prisma.$transaction([
    prisma.examAttempt.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}

/**
 * บัญชีทดลองของผู้เข้าชมคนนี้: ใช้บัญชีเดิมถ้าคุกกี้ยังชี้ไปบัญชีที่ยังไม่หมดอายุ ไม่งั้นสร้างบัญชีใหม่
 * บัญชีใหม่ได้สิทธิ์ชุดข้อสอบเหมือนบัญชีแม่แบบ student@example.com (แอดมินตั้งได้ในแท็บนักเรียน)
 */
export async function getOrCreateDemoUser(examTrack?: ExamTrack) {
  const cookieStore = await cookies();
  const key = cookieStore.get(demoCookie)?.value;
  if (key) {
    const existing = await prisma.user.findFirst({ where: { demoKeyHash: hashToken(key), demoExpiresAt: { gt: new Date() }, deletedAt: null } });
    // เลือกสายใหม่ตอนกดทดลองอีกครั้ง = เปลี่ยนสายของบัญชีทดลองนี้
    if (existing) return examTrack && existing.examTracks.join() !== examTrack ? prisma.user.update({ where: { id: existing.id }, data: { examTracks: [examTrack] } }) : existing;
  }

  const template = await prisma.user.findFirst({
    where: { email: DEMO_EMAIL, deletedAt: null },
    select: { examAccessRestricted: true, examAccess: { select: { examId: true } } },
  });
  const newKey = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DEMO_TTL_MS);
  const user = await prisma.user.create({
    data: {
      ...demoPlaceholderIdentity(),
      role: "STUDENT",
      approvedAt: new Date(),
      demoExpiresAt: expiresAt,
      demoKeyHash: hashToken(newKey),
      examTracks: examTrack ? [examTrack] : [],
      examAccessRestricted: template?.examAccessRestricted ?? false,
      examAccess: { create: template?.examAccess.map(({ examId }) => ({ examId })) ?? [] },
    },
  });
  cookieStore.set(demoCookie, newKey, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return user;
}
