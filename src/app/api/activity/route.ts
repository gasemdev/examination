import { NextResponse, type NextRequest } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { localizedName } from "@/lib/display-name";
import { playerSummary, shortName, thaiWeekStart, weekSummary } from "@/lib/gamification";
import { RANKED_STUDENT, getGamificationConfig, groupByUser, scoredAttemptSelect, withPositions } from "@/lib/gamification-data";
import { prisma } from "@/lib/prisma";

/** จำนวนอันดับที่แสดง (นักเรียนทุกคนเห็น 7 อันดับแรกเหมือนกัน) */
const LEADERBOARD_SIZE = 7;

/**
 * GET /api/activity?locale=th: ตารางอันดับแต้มสัปดาห์นี้ ภารกิจ เหรียญตรา และยศของผู้ใช้
 * อันดับนับเฉพาะนักเรียนจริงที่อนุมัติแล้ว (ไม่นับบัญชีทดลอง) ชื่อคนอื่นแสดงแค่ชื่อ + อักษรแรกนามสกุล
 */
export async function GET(request: NextRequest) {
  const current = await getSessionUser();
  if (!current) return NextResponse.json({ message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  const locale = request.nextUrl.searchParams.get("locale") === "en" ? "en" : "th";
  const me = current.user;

  try {
    const now = new Date();
    const weekStart = thaiWeekStart(now);
    const config = await getGamificationConfig();

    // แต้มสัปดาห์นี้ของทุกคนที่ส่งข้อสอบในสัปดาห์นี้
    const weekAttempts = await prisma.examAttempt.findMany({ where: { completedAt: { gte: weekStart }, user: RANKED_STUDENT }, select: scoredAttemptSelect });
    const standings = [...groupByUser(weekAttempts)]
      .map(([userId, attempts]) => ({ userId, points: weekSummary(attempts, config).points }))
      .sort((a, b) => b.points - a.points || a.userId - b.userId);
    const positioned = withPositions(standings);
    const top = positioned.slice(0, LEADERBOARD_SIZE);
    // บอกอันดับของตัวเองเฉพาะเมื่ออยู่ในตาราง (ไม่บอกอันดับนอกตาราง/จำนวนผู้เข้าร่วม)
    const myTopPosition = top.find((row) => row.userId === me.id)?.position ?? null;

    // ยศต้องใช้แต้มสะสมทั้งหมด: ดึงประวัติของคนในตาราง + ตัวเอง
    const ids = [...new Set([...top.map((row) => row.userId), me.id])];
    const [allAttempts, users] = await Promise.all([
      prisma.examAttempt.findMany({ where: { userId: { in: ids }, completedAt: { not: null } }, select: scoredAttemptSelect }),
      prisma.user.findMany({ where: { id: { in: top.map((row) => row.userId) } }, select: { id: true, name: true, nameEn: true, email: true } }),
    ]);
    const history = groupByUser(allAttempts);
    const summaries = new Map(ids.map((id) => [id, playerSummary(history.get(id) ?? [], config, now)]));
    const names = new Map(users.map((user) => [user.id, shortName(localizedName(user, locale) ?? user.email.split("@")[0])]));
    const mine = summaries.get(me.id)!;

    return NextResponse.json({
      weekStart: weekStart.toISOString(),
      weekEnd: new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1).toISOString(),
      leaderboard: top.map((row) => ({
        position: row.position,
        name: names.get(row.userId) ?? "—",
        points: row.points,
        rank: summaries.get(row.userId)!.rank.key,
        isMe: row.userId === me.id,
      })),
      me: {
        /** อันดับในตาราง null = ไม่ติดอันดับที่แสดง (หรือเป็นบัญชีทดลอง) */
        position: myTopPosition,
        weekPoints: mine.weekPoints,
        totalPoints: mine.totalPoints,
        rank: mine.rank,
        missions: mine.missions,
        badges: mine.badges,
      },
      // ตัวเลขที่ใช้อธิบายวิธีได้แต้ม (แอดมินปรับได้)
      rules: { minQuestions: config.minQuestions, passPercent: config.passPercent, passBonus: config.passBonus, excellentPercent: config.excellentPercent, excellentBonus: config.excellentBonus },
    });
  } catch (error) {
    console.error("GET /api/activity error:", error);
    return NextResponse.json({ message: "ไม่สามารถโหลดกิจกรรมได้" }, { status: 500 });
  }
}
