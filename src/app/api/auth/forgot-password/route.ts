import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { DEMO_EMAIL, hashToken } from "@/lib/auth";
import { appOrigin } from "@/lib/google-oauth";
import { escapeHtml, sendMail } from "@/lib/mail";

const TOKEN_MINUTES = 30;
const RESEND_SECONDS = 60;

const schema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email()), locale: z.enum(["th", "en"]).catch("th") });

const copy = {
  th: {
    subject: "ตั้งรหัสผ่านใหม่ | Examio",
    body: (name: string, link: string) => `สวัสดี ${name}\n\nกดลิงก์นี้เพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ ${TOKEN_MINUTES} นาที และใช้ได้ครั้งเดียว):\n${link}\n\nถ้าคุณไม่ได้ขอตั้งรหัสผ่านใหม่ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ตามปกติ`,
    button: "ตั้งรหัสผ่านใหม่",
  },
  en: {
    subject: "Reset your password | Examio",
    body: (name: string, link: string) => `Hi ${name},\n\nOpen this link to set a new password (valid for ${TOKEN_MINUTES} minutes, single use):\n${link}\n\nIf you didn't request this, you can ignore this email. Your current password still works.`,
    button: "Set a new password",
  },
};

/**
 * POST /api/auth/forgot-password { email, locale } → ส่งลิงก์ตั้งรหัสผ่านใหม่ทางอีเมล
 * ตอบเหมือนกันเสมอไม่ว่าจะมีบัญชีหรือไม่ (ไม่ให้ใช้ตรวจว่าอีเมลไหนสมัครไว้)
 * ใช้ได้ทั้งบัญชีปกติ และบัญชีจาก Google ที่ยังไม่มีรหัสผ่าน (ตั้งรหัสผ่านครั้งแรก)
 */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "กรุณากรอกอีเมลให้ถูกต้อง" }, { status: 400 });
  const { email, locale } = parsed.data;

  try {
    const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (user && user.email !== DEMO_EMAIL && !user.demoExpiresAt) {
      // กดซ้ำถี่ ๆ ไม่ส่งอีเมลใหม่
      const recent = await prisma.passwordResetToken.findFirst({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_SECONDS * 1000) } } });
      if (!recent) {
        const token = randomBytes(32).toString("base64url");
        await prisma.$transaction([
          prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
          prisma.passwordResetToken.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + TOKEN_MINUTES * 60 * 1000) } }),
        ]);
        const link = `${appOrigin(request)}/${locale}/login?mode=reset&token=${token}`;
        const text = copy[locale];
        const name = user.name ?? user.username ?? user.email;
        await sendMail({
          to: user.email,
          subject: text.subject,
          text: text.body(name, link),
          html: `<p>${escapeHtml(text.body(name, link)).replace(/\n/g, "<br>")}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#5146d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold">${text.button}</a></p>`,
        });
      }
    }
  } catch (error) {
    // ส่งอีเมลไม่สำเร็จ: บันทึกไว้ดูฝั่งเซิร์ฟเวอร์ ผู้ใช้เห็นข้อความเดิม
    console.error("POST /api/auth/forgot-password error:", error);
  }
  return NextResponse.json({ success: true });
}
