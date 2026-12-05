import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * ตรวจว่าผู้ที่ล็อกอินอยู่เป็นเจ้าของ attempt นี้
 * คืน NextResponse (401/404) เมื่อไม่ผ่าน หรือ null เมื่อเข้าถึงได้
 * ไม่ใช่เจ้าของจะได้ 404 เหมือนไม่มี attempt เพื่อไม่บอกว่ามี id นี้อยู่
 */
export async function denyUnlessAttemptOwner(attemptId: number): Promise<NextResponse | null> {
  const current = await getSessionUser();
  if (!current) {
    return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
  }

  const owned = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId: current.user.id },
    select: { id: true },
  });
  if (!owned) {
    return NextResponse.json({ message: "ไม่พบ Attempt" }, { status: 404 });
  }

  return null;
}
