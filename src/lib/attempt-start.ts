import type { ExamAttempt } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { choosePracticeQuestionIds, type PracticeOrder } from "@/lib/attempt-questions";
import { examAccessWhere } from "@/lib/exam-access";
import { blueprintCounts, blueprintFor, EXAM_BLUEPRINT_TOTAL } from "@/lib/exam-blueprint";

export const TRACKS = ["ADMINISTRATION", "FORENSIC", "OPERATIONS"] as const;
export type Track = (typeof TRACKS)[number];
export const MAX_SUBJECT_QUESTIONS = 100;
/** ข้อที่ออกในรอบฝึกล่าสุดกี่รอบของวิชาเดียวกัน จะไม่ให้ออกซ้ำในรอบนี้ (1 = ห้ามซ้ำกับรอบก่อนหน้าทันที) */
const AVOID_RECENT_ROUNDS = 1;

export type StartResult = { attempt: ExamAttempt } | { error: string; status: number };

export type SetAttemptOptions =
  | { mode: "exam" }
  | { mode: "practice"; subjectIds: number[]; order: PracticeOrder; count: number | null }
  | { mode: "legacy" };

/**
 * เริ่มทำข้อสอบจากชุดเดียว
 * - exam: สอบจริง ข้อครบทั้งชุด เรียงตามหมวดวิชา จับเวลา
 * - practice: ฝึกซ้อม กรองวิชา เรียงลำดับ และตัดตามจำนวนข้อ
 * - legacy: ทั้งชุดตามลำดับเดิม (ไม่บันทึก questionIds)
 */
export async function startSetAttempt(userId: number, examId: number, options: SetAttemptOptions): Promise<StartResult> {
  const exam = await prisma.exam.findUnique({ where: { id: examId, deletedAt: null }, select: { id: true } });
  if (!exam) return { error: "ไม่พบข้อสอบ", status: 404 };
  // นักเรียนที่ถูกจำกัดชุด (เช่น บัญชีทดลอง) เริ่มชุดอื่นไม่ได้
  const allowed = await prisma.exam.count({ where: { AND: [{ id: examId }, await examAccessWhere(userId)] } });
  if (!allowed) return { error: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำชุดข้อสอบนี้", status: 403 };

  let questionIds: number[] = [];
  if (options.mode !== "legacy") {
    const examQuestions = await prisma.examQuestion.findMany({
      where: { examId, question: { deletedAt: null } },
      orderBy: { order: "asc" },
      select: { questionId: true, question: { select: { subjectId: true } } },
    });
    const items = examQuestions.map((item) => ({ questionId: item.questionId, subjectId: item.question.subjectId }));
    questionIds = options.mode === "exam"
      ? choosePracticeQuestionIds(items, { subjectIds: [], order: "subject", count: null })
      : choosePracticeQuestionIds(items, { subjectIds: options.subjectIds, order: options.order, count: options.count });
    if (questionIds.length === 0) return { error: "ไม่มีข้อสอบในวิชาที่เลือก", status: 400 };
  }

  const attempt = await prisma.examAttempt.create({
    data: { userId, examId, questionIds, mode: options.mode === "exam" ? "EXAM" : "PRACTICE" },
  });
  return { attempt };
}

/** ข้อสอบเสมือนจริงแบบสุ่ม โหมดฝึกซ้อม: จำนวนข้อเริ่มต้น */
export const RANDOM_PRACTICE_COUNT = 10;

/** โจทย์ประจำวัน: จำนวนข้อ */
export const DAILY_QUESTION_COUNT = 10;

/** สุ่ม count ข้อจาก pool โดยเลือกข้อที่ไม่อยู่ใน recentIds ก่อน ถ้าไม่พอค่อยเติมจาก recentIds แล้วสลับรวมกัน */
function pickAvoidingRecent(pool: { questionId: number; subjectId: number }[], recentIds: Set<number>, count: number) {
  const fresh = choosePracticeQuestionIds(pool.filter((item) => !recentIds.has(item.questionId)), { subjectIds: [], order: "random", count });
  const refill = fresh.length < count
    ? choosePracticeQuestionIds(pool.filter((item) => recentIds.has(item.questionId)), { subjectIds: [], order: "random", count: count - fresh.length })
    : [];
  const picked = new Set([...fresh, ...refill]);
  return choosePracticeQuestionIds(pool.filter((item) => picked.has(item.questionId)), { subjectIds: [], order: "random", count: null });
}

/**
 * สายนี้ใช้ชุดไหนได้บ้าง (ชุดที่ไม่ระบุสายใช้ได้ทุกสาย) ไม่รวมชุดที่ลบแล้ว
 * และเฉพาะชุดที่นักเรียนคนนี้มีสิทธิ์ (access จาก examAccessWhere)
 */
const examInTrack = (track: Track, access: Awaited<ReturnType<typeof examAccessWhere>>) => ({ deletedAt: null, ...access, OR: [{ tracks: { has: track } }, { tracks: { isEmpty: true } }] });
/** ข้อที่สุ่มออกได้: เปิดใช้งานและยังไม่ถูกลบ */
const LIVE_QUESTION = { isActive: true, deletedAt: null };

/** เที่ยงคืนของวันนี้ตามเวลาประเทศไทย (UTC+7) */
function startOfTodayInThailand() {
  const offsetMs = 7 * 60 * 60 * 1000;
  const dayMs = 24 * 60 * 60 * 1000;
  return new Date(Math.floor((Date.now() + offsetMs) / dayMs) * dayMs - offsetMs);
}

/**
 * โจทย์ประจำวัน: สุ่ม 10 ข้อจากทุกวิชาทุกชุดในสาย (ฝึกซ้อม ไม่จับเวลา)
 * ถ้าวันนี้เริ่มไว้แล้วแต่ยังไม่ส่ง จะกลับไปทำรอบเดิม และไม่ให้ข้อซ้ำกับโจทย์ประจำวันรอบก่อน
 */
export async function startDailyChallenge(userId: number, track: Track): Promise<StartResult> {
  const unfinishedToday = await prisma.examAttempt.findFirst({
    where: { userId, isDaily: true, completedAt: null, startedAt: { gte: startOfTodayInThailand() } },
    orderBy: { startedAt: "desc" },
  });
  if (unfinishedToday) return { attempt: unfinishedToday };

  const rows = await prisma.examQuestion.findMany({
    where: { question: LIVE_QUESTION, exam: examInTrack(track, await examAccessWhere(userId)) },
    orderBy: [{ examId: "asc" }, { order: "asc" }],
    select: { examId: true, questionId: true, question: { select: { subjectId: true } } },
  });
  const sourceExamByQuestion = new Map(rows.map((row) => [row.questionId, row.examId]));
  const pool = [...new Map(rows.map((row) => [row.questionId, { questionId: row.questionId, subjectId: row.question.subjectId }])).values()];
  if (pool.length === 0) return { error: "ยังไม่มีข้อสอบในสายนี้", status: 400 };

  const lastDaily = await prisma.examAttempt.findFirst({
    where: { userId, isDaily: true },
    orderBy: { startedAt: "desc" },
    select: { questionIds: true },
  });
  const questionIds = pickAvoidingRecent(pool, new Set(lastDaily?.questionIds ?? []), DAILY_QUESTION_COUNT);

  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      examId: sourceExamByQuestion.get(questionIds[0])!,
      questionIds,
      isDaily: true,
      mode: "PRACTICE",
    },
  });
  return { attempt };
}

/**
 * ข้อสอบเสมือนจริงแบบสุ่ม: สอบจริง 150 ข้อตามโครงสร้างของสาย (blueprintFor) / ฝึกซ้อม practiceCount ข้อ (ค่าเริ่มต้น 10)
 * แบ่งตามสัดส่วนของโครงสร้าง (blueprintCounts)
 * แต่ละวิชาสุ่มจากทุกชุดในสาย และไม่ให้ข้อซ้ำกับรอบสุ่มก่อนถ้าเลี่ยงได้
 * mode: "EXAM" = สอบจริง จับเวลา / "PRACTICE" = ฝึกซ้อม ไม่จับเวลา
 */
export async function startRandomExam(
  userId: number,
  track: Track,
  mode: "EXAM" | "PRACTICE" = "EXAM",
  practiceCount: number = RANDOM_PRACTICE_COUNT
): Promise<StartResult> {
  const access = await examAccessWhere(userId);
  // ชุดแรกของสายใช้เป็นชุดอ้างอิงของ attempt (เวลาสอบ duration)
  const reference = await prisma.exam.findFirst({
    where: { ...examInTrack(track, access), questions: { some: {} } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  if (!reference) return { error: "ยังไม่มีข้อสอบในสายนี้", status: 400 };

  const blueprint = blueprintFor(track);
  const subjects = await prisma.subject.findMany({
    where: { deletedAt: null, name: { in: blueprint.map((item) => item.subject) } },
    select: { id: true, name: true },
  });
  const subjectIdByName = new Map(subjects.map((subject) => [subject.name, subject.id]));

  const rows = await prisma.examQuestion.findMany({
    where: { question: { ...LIVE_QUESTION, subjectId: { in: subjects.map((subject) => subject.id) } }, exam: examInTrack(track, access) },
    select: { questionId: true, question: { select: { subjectId: true } } },
  });
  const poolBySubject = new Map<number, { questionId: number; subjectId: number }[]>();
  for (const row of new Map(rows.map((item) => [item.questionId, item])).values()) {
    const list = poolBySubject.get(row.question.subjectId) ?? [];
    list.push({ questionId: row.questionId, subjectId: row.question.subjectId });
    poolBySubject.set(row.question.subjectId, list);
  }

  const lastRandom = await prisma.examAttempt.findFirst({
    where: { userId, isRandomExam: true },
    orderBy: { startedAt: "desc" },
    select: { questionIds: true },
  });
  const recentIds = new Set(lastRandom?.questionIds ?? []);
  // สอบจริง: 150 ข้อตามโครงสร้าง / ฝึกซ้อม: แบ่งจำนวนข้อให้แต่ละวิชาตามสัดส่วนเดียวกัน
  const counts = mode === "EXAM"
    ? blueprint
    : blueprintCounts(Math.min(Math.max(practiceCount, 1), EXAM_BLUEPRINT_TOTAL), blueprint);
  const questionIds = counts.flatMap(({ subject, count }) => {
    const subjectId = subjectIdByName.get(subject);
    return subjectId && count > 0 ? pickAvoidingRecent(poolBySubject.get(subjectId) ?? [], recentIds, count) : [];
  });
  if (questionIds.length === 0) return { error: "ยังไม่มีข้อสอบในสายนี้", status: 400 };

  const attempt = await prisma.examAttempt.create({
    data: { userId, examId: reference.id, questionIds, isRandomExam: true, mode },
  });
  return { attempt };
}

/**
 * ฝึกรายวิชา: สุ่มข้อของวิชานั้นจากทุกชุดข้อสอบในสายที่เลือก
 * ไม่ให้ข้อเดิมออกติดกันสองรอบ (ดู AVOID_RECENT_ROUNDS)
 */
export async function startSubjectPractice(
  userId: number,
  { subjectId, count, track }: { subjectId: number; count: number; track: Track }
): Promise<StartResult> {
  // ข้อของวิชานี้จากชุดที่อยู่ในสายนี้ (ชุดที่ไม่ระบุสายใช้ได้ทุกสาย) ข้อเดียวกันอยู่หลายชุดนับครั้งเดียว
  const pool = await prisma.examQuestion.findMany({
    where: {
      question: { subjectId, ...LIVE_QUESTION },
      exam: examInTrack(track, await examAccessWhere(userId)),
    },
    orderBy: [{ examId: "asc" }, { order: "asc" }],
    select: { examId: true, questionId: true },
  });
  const sourceExamByQuestion = new Map(pool.map((item) => [item.questionId, item.examId]));
  if (sourceExamByQuestion.size === 0) return { error: "ไม่มีข้อสอบของวิชานี้ในสายที่เลือก", status: 400 };

  // เลือกจากข้อที่ไม่ได้ออกในรอบล่าสุดก่อน ถ้าไม่พอค่อยเติมจากข้อของรอบล่าสุด
  const recentRounds = await prisma.examAttempt.findMany({
    where: { userId, subjectId },
    orderBy: { startedAt: "desc" },
    take: AVOID_RECENT_ROUNDS,
    select: { questionIds: true },
  });
  const recentIds = new Set(recentRounds.flatMap((round) => round.questionIds));
  const questionIds = pickAvoidingRecent(
    [...sourceExamByQuestion.keys()].map((questionId) => ({ questionId, subjectId })),
    recentIds,
    count
  );

  const attempt = await prisma.examAttempt.create({
    data: {
      userId,
      // examId ต้องมีเสมอ ใช้ชุดต้นทางของข้อแรก ข้อสอบจริงอ่านจาก questionIds
      examId: sourceExamByQuestion.get(questionIds[0])!,
      subjectId,
      questionIds,
      mode: "PRACTICE",
    },
  });
  return { attempt };
}

/** ทำข้อสอบใหม่อีกครั้ง: เริ่มรอบใหม่ประเภทเดียวกับ attempt เดิม (สุ่มข้อใหม่ถ้าเป็นการฝึก) */
export async function startRetake(userId: number, previousAttemptId: number): Promise<StartResult> {
  const previous = await prisma.examAttempt.findFirst({
    where: { id: previousAttemptId, userId },
    select: {
      examId: true,
      mode: true,
      isDaily: true,
      isRandomExam: true,
      subjectId: true,
      questionIds: true,
      exam: { select: { tracks: true } },
    },
  });
  if (!previous) return { error: "ไม่พบ Attempt", status: 404 };

  if (previous.isDaily) return startDailyChallenge(userId, previous.exam.tracks[0] ?? "ADMINISTRATION");
  if (previous.isRandomExam) {
    return startRandomExam(userId, previous.exam.tracks[0] ?? "ADMINISTRATION", previous.mode, previous.questionIds.length || RANDOM_PRACTICE_COUNT);
  }

  if (previous.subjectId) {
    return startSubjectPractice(userId, {
      subjectId: previous.subjectId,
      count: Math.min(Math.max(previous.questionIds.length, 1), MAX_SUBJECT_QUESTIONS),
      track: previous.exam.tracks[0] ?? "ADMINISTRATION",
    });
  }

  if (previous.mode === "EXAM") return startSetAttempt(userId, previous.examId, { mode: "exam" });
  if (previous.questionIds.length === 0) return startSetAttempt(userId, previous.examId, { mode: "legacy" });

  // ฝึกจากชุด: วิชาเดิม จำนวนข้อเท่าเดิม สุ่มลำดับใหม่
  const subjects = await prisma.question.findMany({
    where: { id: { in: previous.questionIds } },
    select: { subjectId: true },
    distinct: ["subjectId"],
  });
  return startSetAttempt(userId, previous.examId, {
    mode: "practice",
    subjectIds: subjects.map((item) => item.subjectId),
    order: "random",
    count: previous.questionIds.length,
  });
}
