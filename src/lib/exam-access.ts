import { prisma } from "@/lib/prisma";

/**
 * ชุดข้อสอบที่นักเรียนทำได้ (แอดมินจำกัดได้รายคน: User.examAccessRestricted + UserExamAccess)
 * คืนเงื่อนไขสำหรับ where ของ Exam: {} = ทุกชุด
 */
export async function examAccessWhere(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { examAccessRestricted: true, examAccess: { select: { examId: true } } },
  });
  if (!user?.examAccessRestricted) return {};
  return { id: { in: user.examAccess.map((row) => row.examId) } };
}
