export type ExamTrack = "ADMINISTRATION" | "FORENSIC" | "OPERATIONS";

export type DashboardData = {
  user: { name: string | null; nameEn?: string | null; email: string };
  examSchedule: import("@/config/exam-schedule").ExamSchedule;
  stats: {
    completedAttempts: number;
    passedAttempts: number;
    passRate: number;
    highestScore: number;
    latestScore: number | null;
    streakDays: number;
    averageScore: number;
    totalAnswers: number;
    accuracy: number;
    completedThisWeek: number;
    weeklyGoal: number;
    weeklyProgress: number;
  };
  subjects: {
    id: number;
    name: string;
    accuracy: number;
    answered: number;
    questionCount: number;
  }[];
  recentAttempts: {
    id: number;
    examTitle: string;
    titleKind?: "daily" | "randomExam" | "subject" | null;
    titleSubject?: string | null;
    score: number | null;
    correctAnswers: number;
    completedAt: string;
    questionCount: number;
  }[];
  scoreTrend: {
    id: number;
    title: string;
    titleKind?: "daily" | "randomExam" | "subject" | null;
    titleSubject?: string | null;
    score: number;
    correctAnswers: number;
    questionCount: number;
    completedAt: string;
  }[];
  last7Days: { date: string; count: number }[];
  exams: {
    id: number;
    title: string;
    description: string | null;
    duration: number | null;
    /** สายที่ใช้ชุดนี้ ว่าง = ทุกสาย */
    tracks: ExamTrack[];
    /** รอบที่ผู้ใช้ทำจากชุดนี้แล้ว (ส่งแล้ว) และคะแนนดีที่สุด */
    myAttempts: number;
    myBestScore: number | null;
    questionCount: number;
    subjects: { id: number; name: string; questionCount: number }[];
  }[];
};
