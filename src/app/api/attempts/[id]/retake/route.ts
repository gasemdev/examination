import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { startRetake } from "@/lib/attempt-start";

/** ทำข้อสอบใหม่อีกครั้ง: เริ่มรอบใหม่ประเภทเดียวกับ attempt นี้ */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const attemptId = Number(id);
    if (Number.isNaN(attemptId)) {
      return NextResponse.json({ message: "attemptId ไม่ถูกต้อง" }, { status: 400 });
    }

    const current = await getSessionUser();
    if (!current) {
      return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
    }

    // startRetake ค้นเฉพาะ attempt ของผู้ใช้คนนี้ ของคนอื่นจะได้ 404
    const result = await startRetake(current.user.id, attemptId);
    return "error" in result
      ? NextResponse.json({ message: result.error }, { status: result.status })
      : NextResponse.json(result.attempt, { status: 201 });
  } catch (error) {
    console.error("POST /api/attempts/:id/retake error:", error);
    return NextResponse.json({ message: "ไม่สามารถเริ่มทำข้อสอบใหม่ได้" }, { status: 500 });
  }
}
