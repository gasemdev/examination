"use client";

import { useRef, useState } from "react";
import { DownloadOutlined, UploadOutlined } from "@ant-design/icons";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";
import { HttpError } from "@/services/http";
import { AdminModal, Chip, ghostButton, inputClass, primaryButton, sendAdmin } from "@/modules/admin/admin-ui";

/**
 * นำเข้าข้อสอบจากไฟล์ Excel (.xlsx), CSV หรือ PDF
 * 1) Excel/CSV: อ่านในเบราว์เซอร์ตามหัวคอลัมน์ของ template
 *    PDF: ส่งให้ API อ่านข้อความแล้วแยกเป็นข้อ (รูปแบบดู lib/question-pdf.ts)
 * 2) ส่งให้ API ตรวจ (dryRun) → แสดงตัวอย่างรายแถว พร้อมเหตุผลของแถวที่มีปัญหา
 * 3) กดยืนยัน → บันทึกเฉพาะแถวที่ถูกต้อง
 */

type ImportRow = { row: number; question: string; choices: string[]; answer: string; subject: string; difficulty: string; explanation: string; exams: string };
type PreviewItem = { row: number; question: string; subject: string; difficulty: "EASY" | "MEDIUM" | "HARD"; choices: { text: string; isCorrect: boolean }[]; exams: string[]; errors: string[]; notes: string[] };
type Unresolved = { name: string; count: number; suggestions: string[] };
type Preview = { valid: number; invalid: number; items: PreviewItem[]; unresolved: { subjects: Unresolved[]; exams: Unresolved[] } };
/** ชื่อในไฟล์ (ตัวพิมพ์เล็ก ตัดช่องว่างหัวท้าย) → ชื่อในระบบที่ผู้ใช้เลือกจับคู่ */
type NameMap = Record<string, string>;
const mapKey = (name: string) => name.trim().toLowerCase();
type PdfQuestion = { number: number; question: string; choices: string[]; answer: string; subject: string; explanation: string };

/** PDF → ข้อสอบ (อ่านที่เซิร์ฟเวอร์) */
async function readPdf(file: File): Promise<ImportRow[]> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/admin/questions-pdf", { method: "POST", body: form, credentials: "include" });
  const body = (await response.json().catch(() => null)) as { questions?: PdfQuestion[]; message?: string } | null;
  if (!response.ok || !body?.questions) throw new HttpError(body?.message ?? "", response.status);
  return body.questions.map((item) => ({
    row: item.number, question: item.question, choices: item.choices, answer: item.answer,
    subject: item.subject, difficulty: "", explanation: item.explanation, exams: "",
  }));
}

const CHOICE_COUNT = 6;
const TEMPLATE_HEADERS = ["โจทย์", ...Array.from({ length: CHOICE_COUNT }, (_, i) => `ตัวเลือก${i + 1}`), "คำตอบ", "วิชา", "ความยาก", "คำอธิบาย", "ชุดข้อสอบ"];

/** หัวคอลัมน์ที่รับได้ (ไทย/อังกฤษ ไม่สนช่องว่างและตัวพิมพ์) → ช่องข้อมูล */
const HEADER_ALIASES: Record<string, string> = {
  "โจทย์": "question", "คำถาม": "question", question: "question",
  "คำตอบ": "answer", "เฉลย": "answer", answer: "answer",
  "วิชา": "subject", subject: "subject",
  "ความยาก": "difficulty", difficulty: "difficulty",
  "คำอธิบาย": "explanation", "คำอธิบายเฉลย": "explanation", explanation: "explanation",
  "ชุดข้อสอบ": "exams", exams: "exams", exam: "exams",
  ...Object.fromEntries(Array.from({ length: CHOICE_COUNT }, (_, i) => [[`ตัวเลือก${i + 1}`, `choice${i + 1}`], [`choice${i + 1}`, `choice${i + 1}`]]).flat()),
};

const normalizeHeader = (value: string) => value.replace(/\s+/g, "").toLowerCase();

/** อ่าน CSV (รองรับ BOM, ช่องที่มี "..." , ขึ้นบรรทัดใหม่ในช่อง, ตัวคั่น , หรือ ;) */
function parseCsv(text: string): string[][] {
  const content = text.replace(/^﻿/, "");
  const firstLine = content.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (quoted) {
      if (char === '"' && content[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) { row.push(cell); cell = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && content[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function readRows(file: File): Promise<string[][]> {
  if (/\.csv$/i.test(file.name)) return parseCsv(await file.text());
  // โหลดตัวอ่าน Excel เฉพาะตอนใช้ ไม่ให้หน้าแอดมินโหลดช้าลง
  const { readSheet } = await import("read-excel-file/browser");
  const data = await readSheet(file);
  return data.map((row) => row.map((cell) => (cell === null ? "" : cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell))));
}

/** แปลงแถวจากไฟล์ → ข้อมูลสำหรับ API คืน missing = หัวคอลัมน์จำเป็นที่ไม่พบ */
function toImportRows(table: string[][]): { rows: ImportRow[]; missing: string[] } {
  const [header = [], ...body] = table;
  const columns = header.map((title) => HEADER_ALIASES[normalizeHeader(title)]);
  const missing = ["question", "choice1", "choice2", "answer", "subject"].filter((field) => !columns.includes(field));
  const cell = (row: string[], field: string) => {
    const index = columns.indexOf(field);
    return index >= 0 ? (row[index] ?? "").trim() : "";
  };
  const rows = body
    .map((row, index) => ({ row, line: index + 2 }))
    .filter(({ row }) => row.some((value) => value.trim()))
    .map(({ row, line }) => ({
      row: line,
      question: cell(row, "question"),
      choices: Array.from({ length: CHOICE_COUNT }, (_, i) => cell(row, `choice${i + 1}`)),
      answer: cell(row, "answer"),
      subject: cell(row, "subject"),
      difficulty: cell(row, "difficulty"),
      explanation: cell(row, "explanation"),
      exams: cell(row, "exams"),
    }));
  return { rows, missing };
}

const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** ไฟล์ตัวอย่าง (CSV มี BOM เปิดใน Excel แล้วภาษาไทยไม่เพี้ยน) ใช้ชื่อวิชาจริงในระบบ */
function downloadTemplate(subjectNames: string[]) {
  const subject = subjectNames[0] ?? "ชื่อวิชา";
  const examples = [
    ["2 + 3 เท่ากับเท่าไร", "4", "5", "6", "7", "", "", "2", subject, "ง่าย", "2 + 3 = 5", ""],
    ["ข้อใดเป็นจำนวนเฉพาะ", "4", "6", "7", "9", "", "", "3", subject, "ปานกลาง", "7 หารลงตัวด้วย 1 และตัวเองเท่านั้น", ""],
  ];
  const csv = [TEMPLATE_HEADERS, ...examples].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "question-import-template.csv" });
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportQuestions({ subjectNames, examTitles, onClose, onImported }: { subjectNames: string[]; examTitles: string[]; onClose: () => void; onImported: () => void }) {
  const t = useTranslations("admin");
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  // แถวตามไฟล์ (ยังไม่ใส่ค่าเริ่มต้น) และค่าเริ่มต้นสำหรับแถวที่ไม่ได้ระบุวิชา/ชุด
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [source, setSource] = useState<"sheet" | "pdf">("sheet");
  const [defaults, setDefaults] = useState({ subject: "", exam: "" });
  const [mapping, setMapping] = useState<{ subjects: NameMap; exams: NameMap }>({ subjects: {}, exams: {} });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [busy, setBusy] = useState(false);

  /** ใส่ค่าเริ่มต้นและชื่อที่ผู้ใช้จับคู่ไว้ ก่อนส่งให้ API */
  const withDefaults = (list: ImportRow[], values = defaults, names = mapping) =>
    list.map((row) => ({
      ...row,
      subject: names.subjects[mapKey(row.subject)] ?? (row.subject || values.subject),
      exams: (row.exams || values.exam).split(/[;,\n]/).map((name) => names.exams[mapKey(name)] ?? name.trim()).filter(Boolean).join(";"),
    }));

  async function runPreview(list: ImportRow[], values = defaults, names = mapping) {
    const result = await sendAdmin<Preview>("POST", "questions-import", { dryRun: true, rows: withDefaults(list, values, names) });
    setPreview(result);
    setOnlyProblems(result.invalid > 0 && result.valid === 0);
  }

  /** เปลี่ยนค่าเริ่มต้นหรือการจับคู่ชื่อ แล้วตรวจไฟล์เดิมใหม่ */
  async function changeDefaults(values: typeof defaults, names = mapping) {
    setDefaults(values);
    setMapping(names);
    if (!rows) return;
    setBusy(true);
    try {
      await runPreview(rows, values, names);
    } catch (reason) {
      toast.error((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setPreview(null);
    setFileName(file.name);
    try {
      const isPdf = /\.pdf$/i.test(file.name);
      let parsedRows: ImportRow[];
      if (isPdf) parsedRows = await readPdf(file);
      else {
        const parsed = toImportRows(await readRows(file));
        if (parsed.missing.length) throw new Error(t("import.missingColumns", { columns: parsed.missing.map((field) => t(`import.field.${field}`)).join(", ") }));
        parsedRows = parsed.rows;
      }
      if (parsedRows.length === 0) throw new Error(t("import.noRows"));
      setSource(isPdf ? "pdf" : "sheet");
      setRows(parsedRows);
      setMapping({ subjects: {}, exams: {} });
      await runPreview(parsedRows, defaults, { subjects: {}, exams: {} });
    } catch (reason) {
      setRows(null);
      toast.error(reason instanceof Error && reason.message ? reason.message : t("import.readError"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function confirmImport() {
    if (!rows || !preview?.valid) return;
    setBusy(true);
    try {
      const result = await sendAdmin<{ imported: number; skipped: number }>("POST", "questions-import", { dryRun: false, rows: withDefaults(rows) });
      toast.success(result.skipped ? t("import.doneWithSkipped", { count: result.imported, skipped: result.skipped }) : t("import.done", { count: result.imported }));
      onImported();
    } catch (reason) {
      toast.error((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ? (onlyProblems ? preview.items.filter((item) => item.errors.length) : preview.items) : [];

  return (
    <AdminModal
      title={t("import.title")}
      onClose={onClose}
      wide
      footer={<>
        <button type="button" className={ghostButton} onClick={onClose}>{t("cancel")}</button>
        <button type="button" className={primaryButton} disabled={busy || !preview?.valid} onClick={() => void confirmImport()}>
          {busy && preview ? t("saving") : preview?.invalid ? t("import.confirmSkip", { count: preview.valid, skipped: preview.invalid }) : t("import.confirm", { count: preview?.valid ?? 0 })}
        </button>
      </>}
    >
      <div className="space-y-2 text-sm text-[var(--muted)] font-medium">
        <p>{t("import.help")}</p>
        <ul className="list-disc space-y-1 pl-5 text-xs">
          <li>{t("import.helpAnswer")}</li>
          <li>{t("import.helpSubject")}</li>
          <li>{t("import.helpOptional")}</li>
        </ul>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span>{t("import.subjectList")}</span>
          {subjectNames.map((name) => <Chip key={name}>{name}</Chip>)}
        </div>
        <details className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs">
          <summary className="font-semibold text-[var(--foreground)]">{t("import.pdfHelpTitle")}</summary>
          <p className="mt-2">{t("import.pdfHelp")}</p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-[var(--input-background)] p-3 font-[inherit] leading-relaxed text-[var(--foreground)]">{t("import.pdfExample")}</pre>
          <p className="mt-2">{t("import.pdfNote")}</p>
        </details>
        <button type="button" className={ghostButton} onClick={() => downloadTemplate(subjectNames)}><DownloadOutlined /> {t("import.template")}</button>
      </div>

      <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-[var(--border)] p-6 text-center text-sm transition hover:border-[var(--primary-bright)] ${busy ? "pointer-events-none opacity-60" : ""}`}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); void handleFile(event.dataTransfer.files[0]); }}
      >
        <UploadOutlined className="text-2xl text-[var(--primary-bright)]" />
        <span className="font-semibold">{busy && !preview ? t("import.reading") : fileName || t("import.choose")}</span>
        <span className="text-xs text-[var(--muted)] font-medium">{t("import.accept")}</span>
        <input ref={inputRef} type="file" accept=".xlsx,.csv,.pdf" className="hidden" onChange={(event) => void handleFile(event.target.files?.[0])} />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold text-[var(--muted)]">
          <span className="block">{t("import.defaultSubject")}</span>
          <select className={inputClass} value={defaults.subject} disabled={busy} onChange={(event) => void changeDefaults({ ...defaults, subject: event.target.value })}>
            <option value="">{t("import.fromFile")}</option>
            {subjectNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-[var(--muted)]">
          <span className="block">{t("import.defaultExam")}</span>
          <select className={inputClass} value={defaults.exam} disabled={busy} onChange={(event) => void changeDefaults({ ...defaults, exam: event.target.value })}>
            <option value="">{t("import.noExam")}</option>
            {examTitles.map((title) => <option key={title} value={title}>{title}</option>)}
          </select>
        </label>
      </div>

      {preview ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Chip tone="success">{t("import.validCount", { count: preview.valid })}</Chip>
            {preview.invalid ? <Chip tone="danger">{t("import.invalidCount", { count: preview.invalid })}</Chip> : null}
            {preview.invalid ? (
              <label className="ml-auto flex items-center gap-2 text-xs text-[var(--muted)] font-medium"><input type="checkbox" checked={onlyProblems} onChange={(event) => setOnlyProblems(event.target.checked)} />{t("import.onlyProblems")}</label>
            ) : null}
          </div>
          {preview.unresolved.subjects.length || preview.unresolved.exams.length ? (
            <div className="space-y-2 rounded-xl border border-[var(--warning-tile-border)] bg-[var(--warning-tile)] p-4 text-sm">
              <p className="font-semibold text-[var(--warning-tile-text)]">{t("import.mapTitle")}</p>
              {([["subjects", preview.unresolved.subjects, subjectNames], ["exams", preview.unresolved.exams, examTitles]] as const).flatMap(([kind, list, options]) => list.map((entry) => (
                <label key={`${kind}-${entry.name}`} className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
                  <span className="truncate">“{entry.name}” <span className="text-xs text-[var(--muted)] font-medium">({t(kind === "subjects" ? "import.mapSubjectCount" : "import.mapExamCount", { count: entry.count })})</span></span>
                  <span className="hidden text-[var(--muted)] font-medium sm:block">→</span>
                  <select className={inputClass} disabled={busy} value="" onChange={(event) => void changeDefaults(defaults, { ...mapping, [kind]: { ...mapping[kind], [mapKey(entry.name)]: event.target.value } })}>
                    <option value="">{t(kind === "subjects" ? "import.mapPickSubject" : "import.mapPickExam")}</option>
                    {entry.suggestions.length ? <optgroup label={t("import.mapSuggested")}>{entry.suggestions.map((name) => <option key={name} value={name}>{name}</option>)}</optgroup> : null}
                    <optgroup label={t("import.mapAll")}>{options.filter((name) => !entry.suggestions.includes(name)).map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>
                  </select>
                </label>
              )))}
            </div>
          ) : null}
          <ul className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
            {shown.map((item, index) => (
              <li key={`${item.row}-${index}`} className={`px-4 py-3 text-sm ${item.errors.length ? "bg-[rgba(242,100,118,0.06)]" : ""}`}>
                <div className="flex items-start gap-3">
                  <span className="w-12 shrink-0 text-xs text-[var(--muted)] font-medium">{t(source === "pdf" ? "import.questionNo" : "import.row", { row: item.row })}</span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2">{item.question || "—"}</p>
                    <p className="mt-1 text-xs text-[var(--muted)] font-medium">
                      {item.subject || "—"} · {t(`difficulty.${item.difficulty}`)} · {t("import.answerIs", { answer: item.choices.find((choice) => choice.isCorrect)?.text ?? "—" })}
                      {item.exams.length ? ` · ${item.exams.join(", ")}` : ""}
                    </p>
                    {item.notes.length ? <p className="mt-1 text-xs text-[var(--chip-blue-text)]">{item.notes.map((note) => `↪ ${note}`).join("  ")}</p> : null}
                    {item.errors.length ? <ul className="mt-1 space-y-0.5 text-xs text-[var(--danger)]">{item.errors.map((error) => <li key={error}>• {error}</li>)}</ul> : null}
                  </div>
                  <span className={item.errors.length ? "text-[var(--danger)]" : "text-[var(--success)]"}>{item.errors.length ? "✕" : "✓"}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </AdminModal>
  );
}
