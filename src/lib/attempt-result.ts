import { prisma } from "@/lib/prisma";
import { attemptTitle, loadAttemptQuestions } from "@/lib/attempt-questions";

/**
 * ผลของ attempt พร้อมเฉลยรายข้อ ใช้ร่วมกันระหว่างหน้าผลสอบของนักเรียน และหน้าแอดมิน (ดูกิจกรรมนักเรียน)
 * คืน null ถ้าไม่พบ attempt ผู้เรียกต้องตรวจสิทธิ์และสถานะการส่งเอง (completed)
 */
export async function loadAttemptResult(attemptId: number) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      exam: { select: { id: true, title: true, description: true, duration: true, tracks: true } },
      subject: { select: { name: true } },
      answers: { include: { choice: { select: { id: true, text: true } } } },
    },
  });
  if (!attempt) return null;

  const attemptQuestions = await loadAttemptQuestions(attempt, { withAnswerKey: true });
  const totalQuestions = attemptQuestions.length;
  const answeredQuestions = attempt.answers.length;
  const correctAnswers = attempt.answers.filter((answer) => answer.isCorrect === true).length;
  const incorrectAnswers = attempt.answers.filter((answer) => answer.isCorrect === false).length;

  const subjectStats = attemptQuestions.reduce<Record<string, { subjectId: number; correct: number; total: number }>>((stats, examQuestion) => {
    const subject = examQuestion.question.subject.name;
    stats[subject] ??= { subjectId: examQuestion.question.subject.id, correct: 0, total: 0 };
    stats[subject].total += 1;
    const answer = attempt.answers.find((item) => item.questionId === examQuestion.questionId);
    if (answer?.isCorrect) stats[subject].correct += 1;
    return stats;
  }, {});

  return {
    user: attempt.user,
    completed: attempt.completedAt !== null,
    body: {
      attemptId: attempt.id,
      exam: {
        id: attempt.exam.id,
        ...attemptTitle(attempt),
        description: attempt.exam.description,
        tracks: attempt.exam.tracks,
        duration: attempt.exam.duration,
      },
      result: {
        score: attempt.score,
        submitReason: attempt.submitReason,
        mode: attempt.mode,
        totalQuestions,
        answeredQuestions,
        unansweredQuestions: totalQuestions - answeredQuestions,
        correctAnswers,
        incorrectAnswers,
        startedAt: attempt.startedAt,
        completedAt: attempt.completedAt,
      },
      subjectStats,
      // เฉลยครบทุกข้อตามลำดับข้อสอบ (ข้อที่ไม่ได้ตอบ selectedChoice = null)
      answers: attemptQuestions.map((examQuestion) => {
        const answer = attempt.answers.find((item) => item.questionId === examQuestion.questionId);
        const correctChoice = examQuestion.question.choices.find((choice) => choice.isCorrect);
        return {
          order: examQuestion.order,
          questionId: examQuestion.questionId,
          question: examQuestion.question.question,
          explanation: examQuestion.question.explanation,
          subject: examQuestion.question.subject.name,
          selectedChoice: answer?.choice ? { id: answer.choice.id, text: answer.choice.text } : null,
          correctChoice: correctChoice ? { id: correctChoice.id, text: correctChoice.text } : null,
          isCorrect: answer?.isCorrect ?? null,
          answeredAt: answer?.answeredAt ?? null,
        };
      }),
    },
  };
}
