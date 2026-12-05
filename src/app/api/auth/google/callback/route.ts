import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { createSession, getSessionUser } from "@/lib/auth";
import { GOOGLE_STATE_COOKIE, appOrigin, fetchGoogleProfile, googleConfigured, type GoogleState } from "@/lib/google-oauth";

/**
 * Google ส่งกลับมาที่นี่หลังผู้ใช้เลือกบัญชี
 * - เคยผูก Google แล้ว → เข้าสู่ระบบ
 * - อีเมลนี้มีบัญชีอยู่แล้ว (สมัครแบบปกติ) → ผูก Google กับบัญชีเดิม แล้วเข้าสู่ระบบ
 * - ยังไม่มีบัญชี → สมัครเป็นนักเรียนให้อัตโนมัติ รอแอดมินอนุมัติก่อนจึงเข้าได้; ยังไม่มีรหัสผ่าน (ตั้งเองได้ที่เมนูบัญชี หรือผ่าน "ลืมรหัสผ่าน")
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cookieStore = await cookies();
  const stored = parseState(cookieStore.get(GOOGLE_STATE_COOKIE)?.value);
  cookieStore.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/auth/google" });

  const locale = stored?.locale ?? "th";
  const fail = (error: string) => NextResponse.redirect(`${appOrigin(request)}/${locale}/login?mode=form&error=${error}`);

  if (!googleConfigured()) return fail("google_unavailable");
  // ผู้ใช้กดยกเลิกที่หน้า Google
  if (url.searchParams.get("error")) return fail("google_cancelled");
  const code = url.searchParams.get("code");
  if (!stored || !code || url.searchParams.get("state") !== stored.state) return fail("google_failed");

  try {
    const profile = await fetchGoogleProfile(request, code);
    if (!profile.emailVerified) return fail("google_failed");
    if (stored.upgrade) return upgradeDemo(request, locale, profile);

    let user = await prisma.user.findUnique({ where: { googleId: profile.sub } });
    if (!user) {
      const byEmail = await prisma.user.findUnique({ where: { email: profile.email } });
      if (byEmail) {
        user = byEmail.googleId ? byEmail : await prisma.user.update({ where: { id: byEmail.id }, data: { googleId: profile.sub } });
      } else {
        user = await prisma.user.create({
          data: { email: profile.email, name: profile.name, googleId: profile.sub },
        });
      }
    }
    // บัญชีที่ถูกลบ (soft delete) เข้าไม่ได้ หรือ Google คนละบัญชีกับที่ผูกไว้
    if (user.deletedAt || user.googleId !== profile.sub) return fail("google_account_unavailable");
    if (!user.approvedAt) return fail(user.rejectedAt ? "rejected" : "pending_approval");

    await createSession(user.id);
    const home = user.role === "ADMIN" ? `/${locale}/admin` : `/${locale}`;
    return NextResponse.redirect(`${appOrigin(request)}${stored.next ?? home}`);
  } catch (error) {
    console.error("GET /api/auth/google/callback error:", error);
    return fail("google_failed");
  }
}

/**
 * บัญชีทดลองที่เข้าอยู่ขอสมัครเป็นนักเรียนจริงด้วย Google: ผูกบัญชี Google กับบัญชีทดลองเดิม (ผลสอบอยู่ครบ)
 * แล้วรอแอดมินอนุมัติ ระหว่างรอยังใช้เป็นบัญชีทดลองได้ตามเดิม
 */
async function upgradeDemo(request: Request, locale: string, profile: { sub: string; email: string; name: string | null }) {
  const home = `${appOrigin(request)}/${locale}`;
  const current = await getSessionUser();
  if (!current?.user.demoExpiresAt) return NextResponse.redirect(`${appOrigin(request)}/${locale}/login?mode=form&error=google_failed`);
  const taken = await prisma.user.findFirst({ where: { id: { not: current.user.id }, OR: [{ googleId: profile.sub }, { email: profile.email }] }, select: { id: true } });
  if (taken) return NextResponse.redirect(`${home}?upgrade=emailTaken`);
  await prisma.user.update({
    where: { id: current.user.id },
    data: { email: profile.email, googleId: profile.sub, ...(profile.name ? { name: profile.name, nameEn: null } : {}), demoUpgradeAt: new Date() },
  });
  return NextResponse.redirect(`${home}?upgrade=sent`);
}

function parseState(value: string | undefined): GoogleState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as GoogleState;
    return typeof parsed.state === "string" ? { state: parsed.state, locale: parsed.locale === "en" ? "en" : "th", next: parsed.next ?? null, upgrade: parsed.upgrade === true } : null;
  } catch {
    return null;
  }
}
