import { NextResponse } from "next/server";

import { createSession, toAuthUser } from "@/lib/auth";
import { getOrCreateDemoUser, purgeExpiredDemoUsers } from "@/lib/demo";

/**
 * POST /api/auth/demo: เข้าใช้ด้วยบัญชีนักเรียนทดลองโดยไม่ต้องกรอกรหัสผ่าน
 * แต่ละเครื่องได้บัญชีทดลองของตัวเอง (เห็นแค่ผลสอบของตัวเอง) อายุ 7 วัน ครบแล้วลบทั้งบัญชีและผลสอบ
 * ปิดได้ด้วย DEMO_LOGIN=off
 */
export async function POST() {
  if (process.env.DEMO_LOGIN === "off") return NextResponse.json({ message: "ปิดการทดลองใช้งานอยู่" }, { status: 404 });
  // ล้างบัญชีทดลองที่หมดอายุไปด้วย (ไม่ให้การล้างที่ล้มเหลวทำให้เข้าใช้ไม่ได้)
  await purgeExpiredDemoUsers().catch((error) => console.error("purgeExpiredDemoUsers error:", error));
  const user = await getOrCreateDemoUser();
  await createSession(user.id);
  return NextResponse.json({ user: toAuthUser(user) });
}
