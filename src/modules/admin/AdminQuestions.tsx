"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { UploadOutlined } from "@ant-design/icons";

import { Pagination } from "@/components/ui/Pagination";
import { ImportQuestions } from "@/modules/admin/ImportQuestions";
import {
  AdminModal, adminApi, Chip, useAdminAction, useConfirmDelete, dangerButton, Field, ghostButton, inputClass, primaryButton, sendAdmin, TableState, useAdminData, useFormState, useValidator,
} from "@/modules/admin/admin-ui";

type Difficulty = "EASY" | "MEDIUM" | "HARD";
type QuestionRow = { id: number; question: string; difficulty: Difficulty; isActive: boolean; subject: string; exams: string[]; choiceCount: number; answerCount: number };
type QuestionPage = { total: number; page: number; pageSize: number; items: QuestionRow[] };
type QuestionForm = { question: string; explanation: string; difficulty: Difficulty; isActive: boolean; subjectId: number; examIds: number[]; choices: { id?: number; text: string; isCorrect: boolean }[] };
type Option = { id: number; name?: string; title?: string };

const DIFFICULTIES: Difficulty[] = ["EASY", "MEDIUM", "HARD"];
const difficultyTone = { EASY: "success", MEDIUM: "warning", HARD: "danger" } as const;

export function AdminQuestions() {
  const t = useTranslations("admin");
  const [filters, setFilters] = useState({ q: "", subjectId: "", examId: "", difficulty: "", status: "", page: 1 });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const subjects = useAdminData<Option[]>("subjects").data ?? [];
  const exams = useAdminData<Option[]>("exams").data ?? [];

  // พิมพ์ค้นหาแล้วรอ 300ms ค่อยยิง API
  useEffect(() => {
    const timer = setTimeout(() => setFilters((current) => (current.q === search ? current : { ...current, q: search, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== "").map(([key, value]) => [key, String(value)]));
  const { data, error, reload } = useAdminData<QuestionPage>(`questions?${query}`);
  const setFilter = (key: keyof typeof filters, value: string) => setFilters((current) => ({ ...current, [key]: value, page: 1 }));
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const listRef = useRef<HTMLDivElement>(null);

  function goToPage(page: number) {
    setFilters((current) => ({ ...current, page }));
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const runAction = useAdminAction();

  function toggleActive(row: QuestionRow) {
    void runAction(async () => {
      const detail = await adminApi<QuestionForm>(`questions/${row.id}`);
      await sendAdmin("PATCH", `questions/${row.id}`, { ...detail, isActive: !row.isActive });
    }, t(row.isActive ? "toast.deactivated" : "toast.activated", { name: `#${row.id}` }), reload);
  }

  const confirmDelete = useConfirmDelete();

  async function remove(row: QuestionRow) {
    if (!(await confirmDelete(t("confirmDelete", { name: `#${row.id}` })))) return;
    void runAction(() => sendAdmin("DELETE", `questions/${row.id}`), t("toast.deleted", { name: `#${row.id}` }), reload);
  }

  return (
    <section className="space-y-4">
      <div className="flex justify-end gap-2">
        <button type="button" className={ghostButton} onClick={() => setImporting(true)}><UploadOutlined /> {t("import.open")}</button>
        <button type="button" className={primaryButton} onClick={() => setEditing("new")}>+ {t("questions.add")}</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input className={inputClass} placeholder={t("questions.search")} value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className={inputClass} value={filters.subjectId} onChange={(event) => setFilter("subjectId", event.target.value)}>
          <option value="">{t("questions.allSubjects")}</option>
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
        <select className={inputClass} value={filters.examId} onChange={(event) => setFilter("examId", event.target.value)}>
          <option value="">{t("questions.allExams")}</option>
          <option value="none">{t("questions.noExam")}</option>
          {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
        </select>
        <select className={inputClass} value={filters.difficulty} onChange={(event) => setFilter("difficulty", event.target.value)}>
          <option value="">{t("questions.allDifficulties")}</option>
          {DIFFICULTIES.map((value) => <option key={value} value={value}>{t(`difficulty.${value}`)}</option>)}
        </select>
        <select className={inputClass} value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
          <option value="">{t("questions.allStatus")}</option>
          <option value="active">{t("questions.active")}</option>
          <option value="inactive">{t("questions.inactive")}</option>
        </select>
      </div>

      <div ref={listRef} className="app-panel scroll-mt-4 overflow-hidden">
        {!data ? <TableState error={!!error}>{error ?? t("loading")}</TableState> : data.items.length === 0 ? <TableState>{t("empty")}</TableState> : (
          <ul className="divide-y divide-[var(--border)]">
            {data.items.map((row) => (
              <li key={row.id} className={`flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center ${row.isActive ? "" : "opacity-60"}`}>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm"><span className="text-[var(--muted)]">#{row.id}</span> {row.question}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Chip>{row.subject}</Chip>
                    <Chip tone={difficultyTone[row.difficulty]}>{t(`difficulty.${row.difficulty}`)}</Chip>
                    {!row.isActive ? <Chip tone="danger">{t("questions.inactive")}</Chip> : null}
                    {row.exams.map((title) => <Chip key={title} tone="primary">{title}</Chip>)}
                    {row.exams.length === 0 ? <span title={t("questions.noExamHint")}><Chip tone="warning">{t("questions.noExam")}</Chip></span> : null}
                    <span className="text-xs text-[var(--muted)]">{t("questions.answered", { count: row.answerCount })}</span>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" className={ghostButton} onClick={() => setEditing(row.id)}>{t("edit")}</button>
                  <button type="button" className={ghostButton} onClick={() => toggleActive(row)}>{row.isActive ? t("questions.deactivate") : t("questions.activate")}</button>
                  <button type="button" className={dangerButton} onClick={() => void remove(row)}>{t("delete")}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--muted)]">
          <span>{data.total === 0 ? t("questions.total", { count: 0 }) : t("questions.range", { from: (data.page - 1) * data.pageSize + 1, to: Math.min(data.page * data.pageSize, data.total), total: data.total })}</span>
          {/* ใช้หน้าที่เซิร์ฟเวอร์ตอบกลับ (อาจถูกปรับลงถ้าหน้าที่ขอเกินหน้าสุดท้าย) */}
          <Pagination page={data.page} pageCount={pageCount} onChange={goToPage} />
        </div>
      ) : null}

      {importing ? <ImportQuestions subjectNames={subjects.map((subject) => subject.name ?? "")} examTitles={exams.map((exam) => exam.title ?? "")} onClose={() => setImporting(false)} onImported={() => { setImporting(false); reload(); }} /> : null}
      {editing !== null ? <QuestionEditor id={editing} subjects={subjects} exams={exams} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} /> : null}
    </section>
  );
}

const emptyQuestion = (subjectId: number): QuestionForm => ({
  question: "", explanation: "", difficulty: "MEDIUM", isActive: true, subjectId, examIds: [],
  choices: [{ text: "", isCorrect: true }, { text: "", isCorrect: false }, { text: "", isCorrect: false }, { text: "", isCorrect: false }],
});

function QuestionEditor({ id, subjects, exams, onClose, onSaved }: { id: number | "new"; subjects: Option[]; exams: Option[]; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("admin");
  const form = useFormState<QuestionForm>(emptyQuestion(subjects[0]?.id ?? 0));
  const [loaded, setLoaded] = useState(id === "new");
  const { values, set, setValues } = form;

  useEffect(() => {
    if (id === "new") return;
    adminApi<QuestionForm>(`questions/${id}`).then((detail) => { setValues({ ...detail, explanation: detail.explanation ?? "" }); setLoaded(true); });
  }, [id, setValues]);

  const updateChoice = (index: number, patch: Partial<QuestionForm["choices"][number]>) =>
    set("choices", values.choices.map((choice, i) => (i === index ? { ...choice, ...patch } : patch.isCorrect ? { ...choice, isCorrect: false } : choice)));

  const check = useValidator();

  function save() {
    const emptyChoice = values.choices.findIndex((choice) => !choice.text.trim());
    const correctCount = values.choices.filter((choice) => choice.isCorrect).length;
    const problem = check.first(
      check.required(values.question, t("questions.question")),
      check.required(values.subjectId || null, t("questions.subject")),
      emptyChoice >= 0 ? check.message("choiceEmpty", { index: emptyChoice + 1 }) : null,
      values.choices.length < 2 || values.choices.length > 6 ? check.message("choiceCount") : null,
      correctCount !== 1 ? check.message("oneCorrect") : null,
    );
    void form.submit(() => (id === "new" ? sendAdmin("POST", "questions", values) : sendAdmin("PATCH", `questions/${id}`, values)), onSaved, t(id === "new" ? "toast.created" : "toast.updated"), problem);
  }

  return (
    <AdminModal
      title={id === "new" ? t("questions.add") : t("questions.editTitle", { id })}
      onClose={onClose}
      footer={<><button type="button" className={ghostButton} onClick={onClose}>{t("cancel")}</button><button type="button" className={primaryButton} disabled={!loaded || form.saving} onClick={save}>{form.saving ? t("saving") : t("save")}</button></>}
    >
      {!loaded ? <TableState>{t("loading")}</TableState> : (
        <>
          <Field label={t("questions.question")}><textarea className={`${inputClass} min-h-24`} value={values.question} onChange={(event) => set("question", event.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("questions.subject")}>
              <select className={inputClass} value={values.subjectId} onChange={(event) => set("subjectId", Number(event.target.value))}>
                {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </Field>
            <Field label={t("questions.difficulty")}>
              <select className={inputClass} value={values.difficulty} onChange={(event) => set("difficulty", event.target.value as Difficulty)}>
                {DIFFICULTIES.map((value) => <option key={value} value={value}>{t(`difficulty.${value}`)}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={values.isActive} onChange={(event) => set("isActive", event.target.checked)} />{t("questions.active")}</label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--muted)]">{t("questions.choices")}</p>
            {values.choices.map((choice, index) => (
              <div key={choice.id ?? `new-${index}`} className="flex items-center gap-2">
                <input type="radio" name="correct" checked={choice.isCorrect} onChange={() => updateChoice(index, { isCorrect: true })} aria-label={t("questions.correct")} title={t("questions.correct")} />
                <input className={inputClass} value={choice.text} placeholder={`${t("questions.choice")} ${index + 1}`} onChange={(event) => updateChoice(index, { text: event.target.value })} />
                <button type="button" className={dangerButton} disabled={values.choices.length <= 2} onClick={() => set("choices", values.choices.filter((_, i) => i !== index))}>✕</button>
              </div>
            ))}
            {values.choices.length < 6 ? <button type="button" className={ghostButton} onClick={() => set("choices", [...values.choices, { text: "", isCorrect: false }])}>+ {t("questions.addChoice")}</button> : null}
            <p className="text-xs text-[var(--muted)]">{t("questions.choiceHint")}</p>
          </div>

          <Field label={t("questions.explanation")}><textarea className={`${inputClass} min-h-20`} value={values.explanation} onChange={(event) => set("explanation", event.target.value)} /></Field>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--muted)]">{t("questions.inExams")}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {exams.map((exam) => (
                <label key={exam.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={values.examIds.includes(exam.id)} onChange={(event) => set("examIds", event.target.checked ? [...values.examIds, exam.id] : values.examIds.filter((value) => value !== exam.id))} />
                  <span className="truncate">{exam.title}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}
    </AdminModal>
  );
}
