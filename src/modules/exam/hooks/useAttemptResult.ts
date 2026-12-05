"use client";

import { useEffect, useState } from "react";

export type ResultAnswer = {
  order: number;
  questionId: number;
  question: string;
  explanation: string | null;
  subject: string | null;
  isCorrect: boolean | null;
  selectedChoice: { text: string } | null;
  correctChoice: { text: string } | null;
};

export type ResultData = {
  exam: { title: string; titleKind?: "daily" | "randomExam" | "subject" | null; titleSubject?: string | null; description: string | null; tracks: string[] };
  result: {
    score: number | null;
    submitReason: "MANUAL" | "TIME_UP" | "AWAY" | null;
    totalQuestions: number;
    answeredQuestions: number;
    unansweredQuestions: number;
    correctAnswers: number;
    incorrectAnswers: number;
    startedAt: string;
    completedAt: string | null;
  };
  subjectStats: Record<string, { subjectId: number; correct: number; total: number }>;
  answers: ResultAnswer[];
};

/** โหลดผลสอบของ attempt (ใช้ทั้งหน้าผลสอบและหน้าเฉลย) */
export function useAttemptResult(attemptId: string) {
  const [data, setData] = useState<ResultData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`/api/attempts/${attemptId}/result`, { credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error("result");
        return response.json() as Promise<ResultData>;
      })
      .then(setData)
      .catch(() => setError(true));
  }, [attemptId]);

  return { data, error };
}
