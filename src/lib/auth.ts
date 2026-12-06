import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";
import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";

const scryptAsync = promisify(scrypt);
const sessionCookie = "examio_session";
const sessionDurationMs = 1000 * 60 * 60 * 24 * 7;

export const authCookieName = sessionCookie;

export type AuthUser = {
  id: number;
  email: string;
  username: string | null;
  name: string;
  /** ชื่อภาษาอังกฤษ (null = ใช้ name) */
  nameEn: string | null;
  roles: string[];
  /** false = บัญชีจาก Google ที่ยังไม่ตั้งรหัสผ่าน */
  hasPassword: boolean;
  /** บัญชีนักเรียนทดลอง (ชั่วคราว หรือบัญชีแม่แบบ) เปลี่ยนรหัสผ่านไม่ได้ */
  isDemo: boolean;
  /** บัญชีทดลองชั่วคราว: วันหมดอายุ (ISO) null = ไม่ใช่บัญชีทดลองชั่วคราว */
  demoExpiresAt: string | null;
  /** บัญชีทดลองที่ส่งคำขอสมัครเป็นนักเรียนจริงแล้ว รอแอดมินอนุมัติ */
  demoUpgradePending: boolean;
  /** สายที่เห็นได้ (เลือกตอนสมัคร/เริ่มทดลอง แอดมินเพิ่ม/เปลี่ยนได้) ว่าง = ทุกสาย */
  examTracks: ExamTrack[];
};

/** บัญชีแม่แบบของบัญชีทดลองจาก prisma/seed.ts: บัญชีทดลองที่สร้างใหม่ได้สิทธิ์ชุดข้อสอบตามบัญชีนี้ */
export const DEMO_EMAIL = "student@example.com";

export function toAuthUser(user: {
  id: number;
  email: string;
  username: string | null;
  name: string | null;
  nameEn?: string | null;
  role: string;
  passwordHash: string | null;
  demoExpiresAt?: Date | null;
  demoUpgradeAt?: Date | null;
  examTracks?: ExamTrack[];
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name ?? user.username ?? user.email,
    nameEn: user.nameEn ?? null,
    roles: [user.role],
    hasPassword: user.passwordHash !== null,
    isDemo: user.email === DEMO_EMAIL || Boolean(user.demoExpiresAt),
    demoExpiresAt: user.demoExpiresAt?.toISOString() ?? null,
    demoUpgradePending: Boolean(user.demoExpiresAt && user.demoUpgradeAt),
    examTracks: user.examTracks ?? [],
  };
}

export async function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string | null) {
  if (!storedHash) return false;
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;

  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  const storedKey = Buffer.from(key, "hex");
  return storedKey.length === derivedKey.length && timingSafeEqual(storedKey, derivedKey);
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: {
      id: randomBytes(16).toString("hex"),
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + sessionDurationMs),
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionDurationMs / 1000,
  });
}

export async function getSessionUser() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  // หมดอายุ บัญชีถูกลบแล้ว (soft delete) ยังไม่ได้รับอนุมัติ หรือบัญชีทดลองหมดอายุ (รอลบ)
  const now = new Date();
  if (session.expiresAt <= now || session.user.deletedAt || !session.user.approvedAt || (session.user.demoExpiresAt && session.user.demoExpiresAt <= now)) {
    await prisma.session.delete({ where: { id: session.id } });
    return null;
  }

  return { session, user: toAuthUser(session.user) };
}

export async function clearSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookie)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  cookieStore.set(sessionCookie, "", { httpOnly: true, expires: new Date(0), path: "/" });
}

export async function refreshSession() {
  const current = await getSessionUser();
  if (!current) return null;
  await clearSession();
  await createSession(current.user.id);
  return current.user;
}

/** ใช้ใน API ของแอดมิน: คืน user ถ้าเป็น ADMIN ไม่งั้นคืน status ที่ควรตอบ (401/403) */
export async function getAdminUser(): Promise<{ user: AuthUser } | { status: 401 | 403 }> {
  const current = await getSessionUser();
  if (!current) return { status: 401 };
  if (!current.user.roles.includes("ADMIN")) return { status: 403 };
  return { user: current.user };
}
