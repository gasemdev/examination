import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { examAccessWhere } from "@/lib/exam-access";

/** รายการโจทย์ (ไม่มีเฉลย) ต้องเข้าสู่ระบบ และเห็นเฉพาะข้อในชุดที่ตัวเองมีสิทธิ์ */

export async function GET(request: NextRequest) {
  try {
    const current = await getSessionUser();
    if (!current) return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
    const access = await examAccessWhere(current.user.id);
    const { searchParams } = new URL(request.url);

    const subjectIdParam = searchParams.get("subjectId");

    const subjectId = subjectIdParam
      ? Number(subjectIdParam)
      : undefined;

    if (subjectIdParam && Number.isNaN(subjectId)) {
      return NextResponse.json(
        { message: "subjectId ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const questions = await prisma.question.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        exams: { some: { exam: { deletedAt: null, ...access } } },
        ...(subjectId !== undefined ? { subjectId } : {}),
      },
      orderBy: {
        id: "asc",
      },
      select: {
        id: true,
        question: true,
        difficulty: true,
        subjectId: true,
        choices: {
          select: {
            id: true,
            text: true,
          },
          orderBy: {
            id: "asc",
          },
        },
        subject: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return NextResponse.json(questions);
  } catch (error) {
    console.error("GET /api/questions error:", error);

    return NextResponse.json(
      { message: "ไม่สามารถโหลดข้อสอบได้" },
      { status: 500 }
    );
  }
}
