import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { examAccessWhere } from "@/lib/exam-access";
import { enforceExamRules } from "@/lib/attempt-submit";
import { attemptTitle } from "@/lib/attempt-questions";
import { getExamSchedule, getWeeklyGoal, last7Days as countLast7Days, thaiDayKey, weeklyProgress } from "@/lib/activity";

export async function GET() {
  try {
    const current = await getSessionUser();
    if (!current) {
      return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
    }
    const userId = current.user.id;

    // ปิดสอบจริงที่ค้างไว้แต่เลยกำหนดแล้ว (หมดเวลา/ออกนานเกิน) ให้มีผลในสถิติ
    const openExamAttempts = await prisma.examAttempt.findMany({
      where: { userId, mode: "EXAM", completedAt: null },
      select: { id: true },
    });
    for (const openAttempt of openExamAttempts) await enforceExamRules(openAttempt.id);

    // ชุดที่นักเรียนคนนี้ทำได้ (แอดมินจำกัดได้ เช่น บัญชีทดลองได้ชุดเดียว)
    const access = await examAccessWhere(userId);
    const [subjects, exams, attempts] = await Promise.all([
      prisma.subject.findMany({
        where: { deletedAt: null },
        orderBy: { name: "asc" },
        // นับเฉพาะข้อที่ฝึกได้จริง: เปิดใช้ ไม่ถูกลบ และอยู่ในชุดที่ยังไม่ถูกลบอย่างน้อย 1 ชุด
        include: { questions: { where: { isActive: true, deletedAt: null, exams: { some: { exam: { deletedAt: null, ...access } } } }, select: { id: true } } },
      }),
      // เรียงตามลำดับที่เพิ่มชุด (ชุดที่ 1, 2, 3, …)
      prisma.exam.findMany({
        where: { deletedAt: null, ...access },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          _count: { select: { questions: { where: { question: { deletedAt: null } } } } },
          questions: {
            where: { question: { deletedAt: null } },
            orderBy: { order: "asc" },
            select: { question: { select: { subject: { select: { id: true, name: true } } } } },
          },
        },
      }),
      prisma.examAttempt.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        include: {
          exam: { select: { title: true, _count: { select: { questions: true } } } },
          subject: { select: { name: true } },
          answers: {
            include: { question: { include: { subject: true } } },
          },
        },
      }),
    ]);

    const completedAttempts = attempts.filter((attempt) => attempt.completedAt);
    const scores = completedAttempts
      .map((attempt) => attempt.score)
      .filter((score): score is number => score !== null);
    const answeredAnswers = attempts.flatMap((attempt) => attempt.answers);
    const correctAnswers = answeredAnswers.filter(
      (answer) => answer.isCorrect === true
    ).length;
    const averageScore = scores.length
      ? Number((scores.reduce((total, score) => total + score, 0) / scores.length).toFixed(2))
      : 0;
    const attemptQuestionCount = (attempt: (typeof attempts)[number]) =>
      attempt.questionIds.length || attempt.exam._count.questions;
    const totalQuestionCount = attempts.reduce(
      (total, attempt) => total + attemptQuestionCount(attempt),
      0
    );
    // ---- สถิติจริงจากรอบที่ส่งแล้ว (เกณฑ์ผ่านเดียวกับหน้าผลสอบ) ----
    const PASS_PERCENT = 60;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const byCompleted = [...completedAttempts].sort((a, b) => b.completedAt!.getTime() - a.completedAt!.getTime());
    const passedAttempts = scores.filter((score) => score >= PASS_PERCENT).length;
    const highestScore = scores.length ? Math.max(...scores) : 0;
    const latestScore = byCompleted[0]?.score ?? null;
    const countByDay = byCompleted.reduce<Map<string, number>>((map, attempt) => {
      const key = thaiDayKey(attempt.completedAt!);
      return map.set(key, (map.get(key) ?? 0) + 1);
    }, new Map());
    // ทำต่อเนื่องกี่วัน: นับย้อนจากวันนี้ (ถ้าวันนี้ยังไม่ได้ทำ เริ่มนับจากเมื่อวาน)
    let streakCursor = Date.now();
    if (!countByDay.has(thaiDayKey(new Date(streakCursor)))) streakCursor -= DAY_MS;
    let streakDays = 0;
    while (countByDay.has(thaiDayKey(new Date(streakCursor)))) {
      streakDays += 1;
      streakCursor -= DAY_MS;
    }
    const completedDates = completedAttempts.map((attempt) => attempt.completedAt!);
    const last7Days = countLast7Days(completedDates);
    // เป้าหมายประจำสัปดาห์: แอดมินตั้งได้ (ค่าเริ่มต้น 5 รอบ)
    const weekly = weeklyProgress(completedDates, await getWeeklyGoal());

    const subjectStats = subjects.map((subject) => {
      const subjectAnswers = answeredAnswers.filter(
        (answer) => answer.question.subjectId === subject.id
      );
      const correct = subjectAnswers.filter(
        (answer) => answer.isCorrect === true
      ).length;

      return {
        id: subject.id,
        name: subject.name,
        accuracy: subjectAnswers.length
          ? Math.round((correct / subjectAnswers.length) * 100)
          : 0,
        answered: subjectAnswers.length,
        questionCount: subject.questions.length,
      };
    });

    return NextResponse.json({
      user: { id: current.user.id, name: current.user.name, nameEn: current.user.nameEn ?? null, email: current.user.email },
      // วันสอบจริงของแต่ละสาย (แอดมินตั้งได้) ใช้กับตัวนับถอยหลัง
      examSchedule: await getExamSchedule(),
      stats: {
        completedAttempts: completedAttempts.length,
        passedAttempts,
        passRate: completedAttempts.length ? Math.round((passedAttempts / completedAttempts.length) * 100) : 0,
        highestScore,
        latestScore,
        streakDays,
        averageScore,
        totalAnswers: answeredAnswers.length,
        accuracy: answeredAnswers.length
          ? Math.round((correctAnswers / answeredAnswers.length) * 100)
          : 0,
        ...weekly,
        totalQuestionCount,
      },
      subjects: subjectStats,
      // ล่าสุดตามเวลาที่ส่ง
      recentAttempts: byCompleted.slice(0, 5).map((attempt) => ({
        id: attempt.id,
        ...(({ title, ...rest }) => ({ examTitle: title, ...rest }))(attemptTitle(attempt)),
        score: attempt.score,
        correctAnswers: attempt.answers.filter((answer) => answer.isCorrect === true).length,
        completedAt: attempt.completedAt,
        questionCount: attemptQuestionCount(attempt),
      })),
      last7Days,
      // คะแนน 7 รอบล่าสุด เรียงเก่า → ใหม่
      scoreTrend: byCompleted
        .slice(0, 7)
        .reverse()
        .map((attempt) => ({
          id: attempt.id,
          ...attemptTitle(attempt),
          score: attempt.score ?? 0,
          correctAnswers: attempt.answers.filter((answer) => answer.isCorrect === true).length,
          questionCount: attemptQuestionCount(attempt),
          completedAt: attempt.completedAt,
        })),
      exams: exams.map((exam) => {
        // รอบที่ทำจากชุดนี้โดยตรง (ไม่นับฝึกรายวิชา/โจทย์ประจำวัน/สุ่มจากทุกชุด ที่แค่อ้างชุดนี้)
        const setRounds = completedAttempts.filter((attempt) => attempt.examId === exam.id && !attempt.subjectId && !attempt.isDaily && !attempt.isRandomExam);
        const setScores = setRounds.map((attempt) => attempt.score ?? 0);
        return {
        id: exam.id,
        title: exam.title,
        description: exam.description,
        duration: exam.duration,
        tracks: exam.tracks,
        myAttempts: setRounds.length,
        myBestScore: setScores.length ? Math.max(...setScores) : null,
        questionCount: exam._count.questions,
        // ใช้ Map เพื่อคงลำดับวิชาตามที่ปรากฏในชุดข้อสอบ
        subjects: [
          ...exam.questions
            .reduce((acc, { question: { subject } }) => {
              const entry = acc.get(subject.id) ?? { id: subject.id, name: subject.name, questionCount: 0 };
              entry.questionCount += 1;
              return acc.set(subject.id, entry);
            }, new Map<number, { id: number; name: string; questionCount: number }>())
            .values(),
        ],
      };
      }),
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);

    return NextResponse.json(
      { message: "ไม่สามารถโหลดข้อมูลแดชบอร์ดได้" },
      { status: 500 }
    );
  }
}
