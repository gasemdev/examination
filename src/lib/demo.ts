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
 * ชุดข้อสอบที่บัญชีทดลองทำได้: ตามบัญชีแม่แบบ student@example.com (แอดมินตั้งได้ในแท็บนักเรียน)
 * ถ้าแม่แบบจำกัดชุดไว้แต่ไม่มีชุดของสายที่เลือกเลย ให้ชุดแรกของสายนั้นเพิ่ม (ไม่งั้นเลือกสายนั้นแล้วไม่มีข้อสอบให้ทำ)
 */
async function demoExamAccess(examTrack?: ExamTrack) {
  const template = await prisma.user.findFirst({
    where: { email: DEMO_EMAIL, deletedAt: null },
    select: { examAccessRestricted: true, examAccess: { select: { examId: true } } },
  });
  if (!template?.examAccessRestricted) return { restricted: false, examIds: [] as number[] };
  const examIds = template.examAccess.map(({ examId }) => examId);
  if (examTrack) {
    const inTrack = { deletedAt: null, questions: { some: {} }, OR: [{ tracks: { has: examTrack } }, { tracks: { isEmpty: true } }] };
    const hasTrackExam = await prisma.exam.count({ where: { ...inTrack, id: { in: examIds } } });
    if (!hasTrackExam) {
      const first = await prisma.exam.findFirst({ where: inTrack, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
      if (first) examIds.push(first.id);
    }
  }
  return { restricted: true, examIds };
}

/**
 * บัญชีทดลองของผู้เข้าชมคนนี้: ใช้บัญชีเดิมถ้าคุกกี้ยังชี้ไปบัญชีที่ยังไม่หมดอายุ ไม่งั้นสร้างบัญชีใหม่
 * examTrack = สายที่เลือกตอนกดทดลอง (เลือกสายใหม่กับบัญชีเดิม = เปลี่ยนสายและสิทธิ์ชุดข้อสอบตามสายใหม่)
 */
export async function getOrCreateDemoUser(examTrack?: ExamTrack) {
  const cookieStore = await cookies();
  const key = cookieStore.get(demoCookie)?.value;
  if (key) {
    const existing = await prisma.user.findFirst({ where: { demoKeyHash: hashToken(key), demoExpiresAt: { gt: new Date() }, deletedAt: null } });
    if (existing && (!examTrack || existing.examTracks.join() === examTrack)) return existing;
    if (existing && examTrack) {
      const access = await demoExamAccess(examTrack);
      return prisma.user.update({
        where: { id: existing.id },
        data: { examTracks: [examTrack], examAccessRestricted: access.restricted, examAccess: { deleteMany: {}, create: access.examIds.map((examId) => ({ examId })) } },
      });
    }
  }

  const access = await demoExamAccess(examTrack);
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
      examAccessRestricted: access.restricted,
      examAccess: { create: access.examIds.map((examId) => ({ examId })) },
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
