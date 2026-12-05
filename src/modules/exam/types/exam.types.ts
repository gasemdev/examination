export type Choice = {
  id: number;
  text: string;
};

export type Question = {
  id: number;
  question: string;
  choices: Choice[];
  subject: {
    id: number;
    name: string;
  };
};

export type ExamQuestion = {
  order: number;
  question: Question;
};

export type Answer = {
  id: number;
  attemptId: number;
  questionId: number;
  choiceId: number | null;
};

export type Attempt = {
  id: number;
  examId: number;
  mode: "PRACTICE" | "EXAM";
  /** สอบจริง: ออกจากหน้าสอบนานเกินกี่นาทีจะถูกส่งอัตโนมัติ */
  awayLimitMinutes: number;
  score: number | null;
  startedAt: string;
  completedAt: string | null;

  exam: {
    id: number;
    title: string;
    titleKind?: "daily" | "randomExam" | "subject" | null;
    titleSubject?: string | null;
    description: string | null;
    duration: number | null;
    questions: ExamQuestion[];
  };

  answers: Answer[];
};
