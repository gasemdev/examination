"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { ListPagination, usePageState } from "@/components/ui/Pagination";
import type { Paged } from "@/lib/pagination";
import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";
import {
  AdminModal, Chip, useAdminAction, useConfirmDelete, dangerButton, Field, ghostButton, inputClass, primaryButton, sendAdmin, TableState, useAdminData, useFormState, useValidator,
} from "@/modules/admin/admin-ui";

type Exam = { id: number; title: string; description: string | null; duration: number | null; tracks: ExamTrack[]; subjectIds: number[]; questionCount: number; attemptCount: number; onlyHereCount: number };
type Subject = { id: number; name: string; description: string | null; questionCount: number; examCount: number };

const TRACKS: { value: ExamTrack; key: "administrationSets" | "evidenceSets" | "operationsSets" }[] = [
  { value: "ADMINISTRATION", key: "administrationSets" },
  { value: "FORENSIC", key: "evidenceSets" },
  { value: "OPERATIONS", key: "operationsSets" },
];

/** แท็บชุดข้อสอบและวิชา */
export function AdminCatalog() {
  const t = useTranslations("admin");
  const tDashboard = useTranslations("dashboard");
  const { page: examPage, goToPage: goToExamPage, listRef: examListRef } = usePageState();
  const { page: subjectPage, goToPage: goToSubjectPage, listRef: subjectListRef } = usePageState();
  const exams = useAdminData<Paged<Exam>>(`exams?page=${examPage}`);
  const subjects = useAdminData<Paged<Subject>>(`subjects?page=${subjectPage}`);
  // วิชาทั้งหมด: ชื่อวิชาบนการ์ดชุดข้อสอบ และตัวเลือกในฟอร์มชุดข้อสอบ
  const allSubjects = useAdminData<Subject[]>("subjects");
  const reloadSubjects = () => { subjects.reload(); allSubjects.reload(); };
  const [editingExam, setEditingExam] = useState<Exam | "new" | null>(null);
  const [editingSubject, setEditingSubject] = useState<Subject | "new" | null>(null);
  const subjectName = new Map((allSubjects.data ?? []).map((subject) => [subject.id, subject.name]));

  const runAction = useAdminAction();

  const confirmDelete = useConfirmDelete();

  async function remove(path: string, name: string, reload: () => void, message = t("confirmDelete", { name })) {
    if (!(await confirmDelete(message))) return;
    void runAction(() => sendAdmin("DELETE", path), t("toast.deleted", { name }), reload);
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("exams.title")}</h2>
          {exams.data ? <span className="text-sm text-[var(--muted)] font-medium">{t("exams.total", { count: exams.data.total })}</span> : null}
          <button type="button" className={primaryButton} onClick={() => setEditingExam("new")}>+ {t("exams.add")}</button>
        </div>
        <div ref={examListRef} className="app-panel scroll-mt-4 overflow-hidden">
          {!exams.data ? <TableState error={!!exams.error}>{exams.error ?? t("loading")}</TableState> : exams.data.items.length === 0 ? <TableState>{t("empty")}</TableState> : (
            <ul className="divide-y divide-[var(--border)]">
              {exams.data.items.map((exam) => (
                <li key={exam.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{exam.title}</p>
                    <p className="mt-1 text-xs text-[var(--muted)] font-medium">
                      {t("exams.meta", { questions: exam.questionCount, attempts: exam.attemptCount })} · {exam.duration ? t("exams.minutes", { count: exam.duration }) : tDashboard("untimed")}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {exam.tracks.length === 0 ? <Chip>{t("exams.allTracks")}</Chip> : exam.tracks.map((track) => <Chip key={track} tone="primary">{tDashboard(TRACKS.find((item) => item.value === track)!.key)}</Chip>)}
                      {exam.subjectIds.map((id) => <Chip key={id}>{subjectName.get(id) ?? id}</Chip>)}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" className={ghostButton} onClick={() => setEditingExam(exam)}>{t("edit")}</button>
                    <button type="button" className={dangerButton} onClick={() => void remove(`exams/${exam.id}`, exam.title, exams.reload, exam.onlyHereCount > 0 ? t("exams.confirmDeleteOnlyHere", { name: exam.title, count: exam.onlyHereCount }) : undefined)}>{t("delete")}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {exams.data ? <ListPagination data={exams.data} onChange={goToExamPage} /> : null}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("subjects.title")}</h2>
          {subjects.data ? <span className="text-sm text-[var(--muted)] font-medium">{t("subjects.total", { count: subjects.data.total })}</span> : null}
          <button type="button" className={primaryButton} onClick={() => setEditingSubject("new")}>+ {t("subjects.add")}</button>
        </div>
        <div ref={subjectListRef} className="app-panel scroll-mt-4 overflow-hidden">
          {!subjects.data ? <TableState error={!!subjects.error}>{subjects.error ?? t("loading")}</TableState> : subjects.data.items.length === 0 ? <TableState>{t("empty")}</TableState> : (
            <ul className="divide-y divide-[var(--border)]">
              {subjects.data.items.map((subject) => (
                <li key={subject.id} className="flex items-center gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{subject.name}</p>
                    <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("subjects.meta", { questions: subject.questionCount, exams: subject.examCount })}{subject.description ? ` · ${subject.description}` : ""}</p>
                  </div>
                  <button type="button" className={ghostButton} onClick={() => setEditingSubject(subject)}>{t("edit")}</button>
                  <button type="button" className={dangerButton} onClick={() => void remove(`subjects/${subject.id}`, subject.name, reloadSubjects)}>{t("delete")}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {subjects.data ? <ListPagination data={subjects.data} onChange={goToSubjectPage} /> : null}
      </section>

      {editingExam !== null ? <ExamEditor exam={editingExam} subjects={allSubjects.data ?? []} onClose={() => setEditingExam(null)} onSaved={() => { setEditingExam(null); exams.reload(); reloadSubjects(); }} /> : null}
      {editingSubject !== null ? <SubjectEditor subject={editingSubject} onClose={() => setEditingSubject(null)} onSaved={() => { setEditingSubject(null); reloadSubjects(); exams.reload(); }} /> : null}
    </div>
  );
}

function ExamEditor({ exam, subjects, onClose, onSaved }: { exam: Exam | "new"; subjects: Subject[]; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("admin");
  const tDashboard = useTranslations("dashboard");
  const isNew = exam === "new";
  const form = useFormState({
    title: isNew ? "" : exam.title,
    description: isNew ? "" : exam.description ?? "",
    duration: isNew ? "" : exam.duration?.toString() ?? "",
    tracks: isNew ? [] as ExamTrack[] : exam.tracks,
    subjectIds: isNew ? [] as number[] : exam.subjectIds,
  });
  const { values, set } = form;
  const toggle = <T,>(list: T[], value: T, on: boolean) => (on ? [...list, value] : list.filter((item) => item !== value));

  const check = useValidator();

  function save() {
    const body = { ...values, duration: values.duration ? Number(values.duration) : null };
    const problem = check.first(check.required(values.title, t("exams.name")), check.positiveInt(values.duration, t("exams.durationField")));
    void form.submit(() => (isNew ? sendAdmin("POST", "exams", body) : sendAdmin("PATCH", `exams/${exam.id}`, body)), onSaved, t(isNew ? "toast.created" : "toast.updated", { what: t("toast.what.exam"), name: values.title.trim() }), problem);
  }

  return (
    <AdminModal
      title={isNew ? t("exams.add") : t("exams.editTitle")}
      onClose={onClose}
      footer={<><button type="button" className={ghostButton} onClick={onClose}>{t("cancel")}</button><button type="button" className={primaryButton} disabled={form.saving} onClick={save}>{form.saving ? t("saving") : t("save")}</button></>}
    >
      <Field label={t("exams.name")}><input className={inputClass} value={values.title} onChange={(event) => set("title", event.target.value)} /></Field>
      <Field label={t("description_")}><textarea className={`${inputClass} min-h-20`} value={values.description} onChange={(event) => set("description", event.target.value)} /></Field>
      <Field label={t("exams.duration")}><input type="number" min={1} className={`${inputClass} max-w-40`} value={values.duration} onChange={(event) => set("duration", event.target.value)} /></Field>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--muted)]">{t("exams.tracks")}</p>
        <div className="flex flex-wrap gap-4">
          {TRACKS.map((track) => (
            <label key={track.value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={values.tracks.includes(track.value)} onChange={(event) => set("tracks", toggle(values.tracks, track.value, event.target.checked))} />{tDashboard(track.key)}</label>
          ))}
        </div>
        <p className="text-xs text-[var(--muted)] font-medium">{t("exams.tracksHint")}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--muted)]">{t("exams.subjects")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {subjects.map((subject) => (
            <label key={subject.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={values.subjectIds.includes(subject.id)} onChange={(event) => set("subjectIds", toggle(values.subjectIds, subject.id, event.target.checked))} /><span className="truncate">{subject.name}</span></label>
          ))}
        </div>
        <p className="text-xs text-[var(--muted)] font-medium">{t("exams.questionsHint")}</p>
      </div>
    </AdminModal>
  );
}

function SubjectEditor({ subject, onClose, onSaved }: { subject: Subject | "new"; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("admin");
  const isNew = subject === "new";
  const form = useFormState({ name: isNew ? "" : subject.name, description: isNew ? "" : subject.description ?? "" });
  const { values, set } = form;

  const check = useValidator();

  function save() {
    const problem = check.required(values.name, t("subjects.name"));
    void form.submit(() => (isNew ? sendAdmin("POST", "subjects", values) : sendAdmin("PATCH", `subjects/${subject.id}`, values)), onSaved, t(isNew ? "toast.created" : "toast.updated", { what: t("toast.what.subject"), name: values.name.trim() }), problem);
  }

  return (
    <AdminModal
      title={isNew ? t("subjects.add") : t("subjects.editTitle")}
      onClose={onClose}
      footer={<><button type="button" className={ghostButton} onClick={onClose}>{t("cancel")}</button><button type="button" className={primaryButton} disabled={form.saving} onClick={save}>{form.saving ? t("saving") : t("save")}</button></>}
    >
      <Field label={t("subjects.name")}><input className={inputClass} value={values.name} onChange={(event) => set("name", event.target.value)} /></Field>
      <Field label={t("description_")}><textarea className={`${inputClass} min-h-20`} value={values.description} onChange={(event) => set("description", event.target.value)} /></Field>
    </AdminModal>
  );
}
