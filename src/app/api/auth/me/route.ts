import { NextResponse } from "next/server";

import { clearSession, getSessionUser } from "@/lib/auth";

export async function GET() {
  const current = await getSessionUser();
  if (!current) {
    // คุกกี้ที่ใช้ไม่ได้แล้ว (หมดอายุ/บัญชีทดลองหมดอายุ) ลบทิ้ง ไม่งั้น proxy เห็นคุกกี้แล้วปล่อยเข้าหน้าแรกแทนหน้า landing
    await clearSession();
    return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
  }
  return NextResponse.json({ user: current.user });
}
