// รูปแบบข้อมูลชุดข้อสอบสำหรับนำเข้าฐานข้อมูล
// แต่ละข้อ: [คำถาม, คำตอบที่ถูก, ตัวลวง 1, ตัวลวง 2, ตัวลวง 3, คำอธิบาย]
// ตัวเลือกจะถูกสลับตำแหน่งตอน seed (สลับแบบคงที่ตามข้อความคำถาม)

export type QuestionRow = [
  question: string,
  correct: string,
  wrong1: string,
  wrong2: string,
  wrong3: string,
  explanation: string,
];

export type SubjectSet = {
  name: string;
  description: string;
  questions: QuestionRow[];
};

export type ExamTrack = "ADMINISTRATION" | "FORENSIC" | "OPERATIONS";

export type ExamSetData = {
  examInfo: {
    title: string;
    description: string;
    duration: number;
    tracks: ExamTrack[];
  };
  subjectSets: SubjectSet[];
};
