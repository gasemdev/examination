import { extractTextItems } from "unpdf";

/**
 * อ่านข้อสอบจากไฟล์ PDF (ต้องเป็น PDF ที่มีข้อความ ไม่ใช่ภาพสแกน)
 *
 * รูปแบบที่รองรับ (ปรับได้หลากหลาย):
 *   วิชา: กฎหมาย                      ← ไม่บังคับ ใช้กับข้อถัด ๆ ไปจนกว่าจะเจอวิชาใหม่
 *   1. โจทย์ ... (ขึ้นบรรทัดใหม่ต่อได้)
 *   ก. ตัวเลือก   ข. ตัวเลือก          ← บรรทัดละข้อ หรือหลายข้อในบรรทัดเดียว
 *   ค) ตัวเลือก   (ง) ตัวเลือก          ← ก–ฉ, a–f, (1)–(6)
 *   ตอบ ข   /  เฉลย: ข  /  คำตอบ 2     ← ไม่บังคับถ้ามีตารางเฉลยท้ายไฟล์
 *   คำอธิบาย: ...                     ← ไม่บังคับ
 *   ...
 *   เฉลย                              ← ตารางเฉลยท้ายไฟล์ (ไม่บังคับ)
 *   1. ก  2. ค  3. ข ...
 */

export type PdfQuestion = { number: number; question: string; choices: string[]; answer: string; subject: string; explanation: string };

const MAX_CHOICES = 6;
const THAI_CHOICES = "กขคงจฉ";
const CHOICE_LETTER = "[กขคงจฉa-fA-F]";

/** ก/a/1 → เลขตัวเลือก 1–6 */
function choiceNumber(marker: string): number {
  const thai = THAI_CHOICES.indexOf(marker);
  if (thai >= 0) return thai + 1;
  if (/^[a-f]$/i.test(marker)) return marker.toLowerCase().charCodeAt(0) - 96;
  return Number(marker);
}

/** แก้ข้อความไทยที่ PDF มักแยกเพี้ยน: นิคหิต+สระอา → สระอำ, ตัวอักษรล่องหน, ช่องว่างซ้ำ */
function cleanText(value: string) {
  return value
    .normalize("NFC")
    .replace(/ํา/g, "ำ")
    .replace(/[​-‍﻿­]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** ต่อข้อความที่ถูกตัดขึ้นบรรทัดใหม่: ไทยต่อไทยไม่เว้นวรรค (ภาษาไทยไม่เว้นระหว่างคำ จุดตัดบรรทัดมักอยู่กลางวลี) */
function joinText(before: string, after: string) {
  if (!before) return after;
  if (!after) return before;
  const thai = /[\u0E00-\u0E7F]/;
  return cleanText(thai.test(before.at(-1)!) && thai.test(after[0]) ? before + after : `${before} ${after}`);
}

/** รวมชิ้นข้อความของแต่ละหน้าเป็นบรรทัด ตามตำแหน่ง y (บนลงล่าง) แล้ว x (ซ้ายไปขวา) */
export async function pdfLines(data: Uint8Array): Promise<string[]> {
  const { items: pages } = await extractTextItems(data);
  const lines: string[] = [];
  for (const items of pages) {
    const rows: { y: number; size: number; parts: typeof items }[] = [];
    for (const item of items.filter((entry) => entry.str.trim())) {
      const row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= Math.max(2, Math.min(candidate.size, item.fontSize) * 0.5));
      if (row) row.parts.push(item);
      else rows.push({ y: item.y, size: item.fontSize || 10, parts: [item] });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.parts.sort((a, b) => a.x - b.x);
      let text = "";
      let end = -Infinity;
      for (const part of row.parts) {
        // เว้นวรรคเมื่อชิ้นข้อความห่างกันพอสมควร (ภาษาไทยมักถูกตัดกลางคำ จึงไม่เติมช่องว่างทุกชิ้น)
        if (text && part.x - end > (part.fontSize || row.size) * 0.25) text += " ";
        text += part.str;
        end = part.x + part.width;
      }
      const line = cleanText(text);
      if (line) lines.push(line);
    }
  }
  return lines;
}

const QUESTION_START = /^(\d{1,4})\s*[.)]\s*(.*)$/;
const SUBJECT_LINE = /^(?:วิชา|subject)\s*[:：]?\s*(.+)$/i;
const EXPLANATION_LINE = /^(?:คำอธิบาย|อธิบาย|explanation)\s*[:：]?\s*(.*)$/i;
const ANSWER_LINE = new RegExp(`^(?:ตอบ|เฉลย|คำตอบ|answer)\\s*[:：.]?\\s*(?:ข้อ\\s*)?\\(?(${CHOICE_LETTER}|[1-6])\\)?(?:[.)\\s]|$)`, "i");
const KEY_HEADER = /^(?:เฉลย|คำตอบ|answer key|answers)(?:ข้อสอบ|ทั้งหมด|ประจำชุด)?\s*[:：]?\s*$/i;
const KEY_PAIR = new RegExp(`(\\d{1,4})\\s*[.)\\-:]?\\s*\\(?(${CHOICE_LETTER})\\)?(?=\\s|$|,)`, "g");
/** ตัวเลือกที่ขึ้นต้นด้วย ก. ข) (ค) a. (1) ... ต้องอยู่ต้นบรรทัดหรือหลังช่องว่าง */
const CHOICE_MARKER = new RegExp(`(?:^|\\s)(?:\\((${CHOICE_LETTER}|[1-6])\\)|(${CHOICE_LETTER})\\s*[.)])\\s*`, "g");

/** แยกข้อสอบจากบรรทัดข้อความ */
export function parseQuestions(lines: string[]): PdfQuestion[] {
  const questions: PdfQuestion[] = [];
  const answerKey = new Map<number, string>();
  let subject = "";
  let current: PdfQuestion | null = null;
  // ข้อความบรรทัดต่อไปจะต่อท้ายส่วนไหน
  let target: "question" | "choice" | "explanation" = "question";
  let lastChoice = -1;
  let inKey = false;

  const finish = () => {
    if (current) questions.push(current);
    current = null;
  };
  const append = (text: string) => {
    if (!current || !text) return;
    if (target === "explanation") current.explanation = joinText(current.explanation, text);
    else if (target === "choice" && lastChoice >= 0) current.choices[lastChoice] = joinText(current.choices[lastChoice], text);
    else current.question = joinText(current.question, text);
  };

  for (const line of lines) {
    const pairs = [...line.matchAll(KEY_PAIR)];
    // ตารางเฉลย: บรรทัดหัว "เฉลย" หรือบรรทัดที่มีคู่ "เลขข้อ-คำตอบ" ตั้งแต่ 3 คู่
    if (KEY_HEADER.test(line) || pairs.length >= 3 && line.replace(KEY_PAIR, "").trim().length <= 6) {
      inKey = true;
      finish();
    }
    if (inKey) {
      for (const pair of pairs) answerKey.set(Number(pair[1]), String(choiceNumber(pair[2])));
      continue;
    }

    const subjectMatch = line.match(SUBJECT_LINE);
    if (subjectMatch) {
      finish();
      subject = cleanText(subjectMatch[1].replace(/\(.*?ข้อ.*?\)/g, ""));
      continue;
    }

    const questionMatch = line.match(QUESTION_START);
    if (questionMatch) {
      finish();
      current = { number: Number(questionMatch[1]), question: "", choices: Array(MAX_CHOICES).fill(""), answer: "", subject, explanation: "" };
      target = "question";
      lastChoice = -1;
      splitChoices(questionMatch[2]);
      continue;
    }
    if (!current) continue;

    const answerMatch = line.match(ANSWER_LINE);
    if (answerMatch && !(current as PdfQuestion).answer) {
      (current as PdfQuestion).answer = String(choiceNumber(answerMatch[1]));
      const rest = line.slice(answerMatch[0].length).trim();
      const explanation = rest.match(EXPLANATION_LINE);
      if (explanation) { target = "explanation"; append(explanation[1]); }
      continue;
    }
    const explanationMatch = line.match(EXPLANATION_LINE);
    if (explanationMatch) {
      target = "explanation";
      append(explanationMatch[1]);
      continue;
    }
    if (target === "explanation") append(line);
    else splitChoices(line);
  }
  finish();

  function splitChoices(text: string) {
    const markers = [...text.matchAll(CHOICE_MARKER)];
    if (markers.length === 0) {
      append(text);
      return;
    }
    append(text.slice(0, markers[0].index));
    markers.forEach((marker, index) => {
      const position = choiceNumber(marker[1] ?? marker[2]) - 1;
      const end = index + 1 < markers.length ? markers[index + 1].index : text.length;
      if (!current || position < 0 || position >= MAX_CHOICES) return;
      current.choices[position] = cleanText(text.slice(marker.index! + marker[0].length, end));
      target = "choice";
      lastChoice = position;
    });
  }

  for (const question of questions) {
    if (!question.answer && answerKey.has(question.number)) question.answer = answerKey.get(question.number)!;
  }
  return questions;
}
