"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EXAM_TRACKS } from "@/lib/exam-tracks";
import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";

import { useAuth } from "@/auth/useAuth";
import { ListPagination, usePageState } from "@/components/ui/Pagination";
import type { Paged } from "@/lib/pagination";
import { localizedName } from "@/lib/display-name";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { StudentActivity } from "@/modules/admin/AdminActivity";
import {
  AdminModal, Chip, dangerButton, smallSolidButton, useAdminAction, useConfirmDelete, Field, formatDate, ghostButton, inputClass, primaryButton, sendAdmin, TableState, useAdminData, useFormState, useValidator,
} from "@/modules/admin/admin-ui";

type User = {
  id: number; name: string | null; nameEn: string | null; email: string; username: string | null; createdAt: string; attemptCount: number; averageScore: number | null; lastActiveAt: string | null;
  /** สมัครเองและยังรออนุมัติ */
  pending: boolean;
  /** แอดมินกดไม่อนุมัติ: ยังแสดงในรายการ เข้าสู่ระบบไม่ได้ (เปลี่ยนเป็นอนุมัติ หรือลบได้) */
  rejected: boolean;
  viaGoogle: boolean; hasPassword: boolean; isDemo: boolean;
  /** บัญชีทดลองที่ขอสมัครเป็นนักเรียนจริง ต้องอนุมัติก่อน demoExpiresAt */
  demoUpgrade: boolean; demoExpiresAt: string | null;
  /** จำกัดชุดข้อสอบ: ทำได้เฉพาะ examIds */
  examAccessRestricted: boolean; examIds: number[];
  /** สายที่นักเรียนเห็นได้ ว่าง = ทุกสาย */
  examTracks: ExamTrack[];
};

const TRACK_LABEL_KEYS: Record<ExamTrack, string> = { ADMINISTRATION: "trackAdministration", FORENSIC: "trackForensic", OPERATIONS: "trackOperations" };

type ExamOption = { id: number; title: string };

type Role = "STUDENT" | "ADMIN";

/** รายการบัญชีตาม role: แท็บนักเรียน (มีสถิติการสอบ) และแท็บผู้ดูแล (ลบบัญชีตัวเองไม่ได้) */
export function AdminUsers({ role }: { role: Role }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const currentUserId = useAuth().user?.id;
  const isAdminList = role === "ADMIN";
  const text = isAdminList ? "admins" : "users";
  // แท็บผู้ดูแลไม่มีคอลัมน์สถิติการสอบ
  const columns = isAdminList ? "lg:grid-cols-[minmax(0,1fr)_160px_150px]" : "lg:grid-cols-[minmax(0,1fr)_100px_100px_120px_150px]";
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [pendingOnly, setPendingOnly] = useState(false);
  // เปลี่ยนคำค้น/ตัวกรองรออนุมัติแล้วกลับไปหน้า 1
  const { page, goToPage, listRef } = usePageState(`${query}|${pendingOnly}`);
  // เซิร์ฟเวอร์เรียงบัญชีรออนุมัติขึ้นก่อน แล้วตามด้วยแก้ไขล่าสุดก่อน
  const { data, error, reload } = useAdminData<Paged<User> & { pendingCount: number }>(`users?${new URLSearchParams({ role, page: String(page), ...(query ? { q: query } : {}), ...(pendingOnly ? { pending: "1" } : {}) })}`);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const runAction = useAdminAction();

  const confirmDelete = useConfirmDelete();
  const confirm = useConfirm();

  const pendingCount = data?.pendingCount ?? 0;
  const rows = data?.items ?? null;

  function approve(user: User) {
    void runAction(() => sendAdmin("POST", `users/${user.id}`, { approve: true }), t("users.approved", { name: localizedName(user, locale) ?? user.email }), reload);
  }

  async function reject(user: User) {
    const name = localizedName(user, locale) ?? user.email;
    if (!(await confirm({ title: t("users.rejectTitle"), message: t("users.confirmReject", { name }), confirmText: t("users.reject"), tone: "danger" }))) return;
    void runAction(() => sendAdmin("POST", `users/${user.id}`, { approve: false }), t("users.rejected", { name }), reload);
  }

  async function remove(user: User) {
    const name = localizedName(user, locale) ?? user.email;
    if (!(await confirmDelete(t(`${text}.confirmDelete`, { name, count: user.attemptCount })))) return;
    void runAction(() => sendAdmin("DELETE", `users/${user.id}`), t("toast.deleted", { name }), reload);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input className={`${inputClass} max-w-xs`} placeholder={t("users.search")} value={search} onChange={(event) => setSearch(event.target.value)} />
        {isAdminList ? null : (
          <label className="flex items-center gap-2 text-sm text-[var(--muted)] font-medium">
            <input type="checkbox" checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)} className="size-4 accent-[var(--primary)]" />
            {t("users.pendingOnly")}{pendingCount > 0 ? <Chip tone="warning">{pendingCount}</Chip> : null}
          </label>
        )}
        <button type="button" className={`${primaryButton} ml-auto`} onClick={() => setEditing("new")}>+ {t(`${text}.add`)}</button>
      </div>

      {data ? <p className="text-sm text-[var(--muted)] font-medium">{t("users.total", { count: data.total })}</p> : null}
      <div ref={listRef} className="app-panel scroll-mt-4 overflow-hidden">
        <div className={`hidden gap-4 border-b border-[var(--border)] px-6 py-4 text-xs font-semibold text-[var(--muted)] lg:grid ${columns}`}>
          <span>{t("users.name")}</span>
          {isAdminList ? <span>{t("users.createdAt")}</span> : <><span className="text-right">{t("users.attempts")}</span><span className="text-right">{t("users.average")}</span><span>{t("users.lastActive")}</span></>}
          <span />
        </div>
        {!rows ? <TableState error={!!error}>{error ?? t("loading")}</TableState> : rows.length === 0 ? <TableState>{t("empty")}</TableState> : (
          <ul className="divide-y divide-[var(--border)]">
            {rows.map((user) => (
              <li key={user.id} className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-sm lg:px-6 ${columns}`}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{isAdminList ? localizedName(user, locale) ?? "—" : <button type="button" className="truncate text-left hover:text-[var(--primary-bright)] hover:underline" onClick={() => setViewing(user.id)}>{localizedName(user, locale) ?? "—"}</button>}{user.id === currentUserId ? <span className="ml-2 text-xs font-medium text-[var(--muted)]">({t("users.you")})</span> : null}</p>
                  <p className="truncate text-xs text-[var(--muted)] font-medium">{user.email}{user.username ? ` · @${user.username}` : ""}</p>
                  {isAdminList ? null : (
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {user.pending ? <Chip tone="warning">{t("users.pending")}</Chip> : null}
                      {user.rejected ? <Chip tone="danger">✕ {t("users.rejectedStatus")}</Chip> : null}
                      {user.isDemo ? <Chip tone="primary">{t("users.demo")}</Chip> : null}
                      {user.demoUpgrade && user.demoExpiresAt ? <Chip tone="primary">{t("users.demoUpgrade", { date: formatDate(user.demoExpiresAt, locale) })}</Chip> : null}
                      {user.viaGoogle ? <Chip>Google{user.hasPassword ? "" : ` · ${t("users.noPassword")}`}</Chip> : null}
                      {user.examTracks.map((track) => <Chip key={track}>{t(`users.${TRACK_LABEL_KEYS[track]}`)}</Chip>)}
                      {user.examAccessRestricted ? <Chip tone="danger">{t("users.restrictedSets", { count: user.examIds.length })}</Chip> : null}
                    </div>
                  )}
                </div>
                {isAdminList ? <span className="hidden text-xs text-[var(--muted)] font-medium lg:block">{formatDate(user.createdAt, locale)}</span> : <>
                  <span className="hidden text-right lg:block">{user.attemptCount}</span>
                  <span className="hidden text-right lg:block">{user.averageScore === null ? "—" : `${user.averageScore}%`}</span>
                  <span className="hidden text-xs text-[var(--muted)] font-medium lg:block">{formatDate(user.lastActiveAt, locale)}</span>
                </>}
                <div className="col-span-2 flex justify-end gap-1.5 sm:col-span-1">
                  {user.rejected ? <>
                    {/* ไม่อนุมัติแล้ว: เปลี่ยนใจเป็นอนุมัติได้ หรือลบออกจากรายการ */}
                    <button type="button" className="whitespace-nowrap rounded-xl border border-[#3c9632] px-3 py-1.5 text-xs font-semibold text-[#46ad3a] transition hover:bg-[#3c9632] hover:text-white" onClick={() => approve(user)}>↺ {t("users.changeToApprove")}</button>
                    <button type="button" className={dangerButton} onClick={() => void remove(user)}>{t("delete")}</button>
                  </> : user.pending ? <>
                    {/* รออนุมัติ: มีแค่อนุมัติ/ไม่อนุมัติ แก้ไขได้หลังอนุมัติแล้ว */}
                    <button type="button" className={`${smallSolidButton} bg-[#3c9632] hover:bg-[#46ad3a]`} onClick={() => approve(user)}>✓ {t("users.approve")}</button>
                    <button type="button" className={`${smallSolidButton} bg-[var(--danger)] hover:opacity-90`} onClick={() => void reject(user)}>✕ {t("users.reject")}</button>
                  </> : <>
                    {isAdminList ? null : <button type="button" className={ghostButton} onClick={() => setViewing(user.id)}>{t("activity.open")}</button>}
                    <button type="button" className={ghostButton} onClick={() => setEditing(user)}>{t("edit")}</button>
                    <button type="button" className={dangerButton} disabled={user.id === currentUserId} onClick={() => void remove(user)}>{t("delete")}</button>
                  </>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {data ? <ListPagination data={data} onChange={goToPage} /> : null}

      {viewing !== null ? <StudentActivity userId={viewing} onClose={() => setViewing(null)} /> : null}
      {editing !== null ? <UserEditor user={editing} role={role} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} /> : null}
    </section>
  );
}

function UserEditor({ user, role, onClose, onSaved }: { user: User | "new"; role: Role; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("admin");
  const isNew = user === "new";
  const text = role === "ADMIN" ? "admins" : "users";
  const form = useFormState({
    name: isNew ? "" : user.name ?? "",
    nameEn: isNew ? "" : user.nameEn ?? "",
    email: isNew ? "" : user.email,
    username: isNew ? "" : user.username ?? "",
    password: "",
    examAccessRestricted: isNew ? false : user.examAccessRestricted,
    examIds: isNew ? [] : user.examIds,
    examTracks: isNew ? [] : user.examTracks,
  });
  const isStudent = role === "STUDENT";
  const exams = useAdminData<ExamOption[]>(isStudent ? "exams" : null).data;
  const toggleExam = (examId: number) => set("examIds", values.examIds.includes(examId) ? values.examIds.filter((id) => id !== examId) : [...values.examIds, examId]);
  const { values, set } = form;

  const check = useValidator();

  function save() {
    const problem = check.first(
      check.required(values.email, t("users.email")),
      check.email(values.email, t("users.email")),
      isNew ? check.required(values.password, t("users.password")) : null,
      values.password ? check.minLength(values.password, 6, t("users.password")) : null,
      isStudent && values.examAccessRestricted && values.examIds.length === 0 ? t("users.pickSet") : null,
    );
    // แจ้งให้ชัดว่าบันทึกบัญชีไหน และนักเรียนเห็นข้อสอบสายไหน
    const name = values.name.trim() || values.email.trim();
    const tracks = values.examTracks.length ? values.examTracks.map((track) => t(`users.${TRACK_LABEL_KEYS[track]}`)).join(", ") : t("users.trackAll");
    const message = t(isNew ? "toast.created" : "toast.updated", { what: t(isStudent ? "toast.what.student" : "toast.what.admin"), name }) + (isStudent ? ` · ${t("toast.tracks", { tracks })}` : "");
    void form.submit(() => (isNew ? sendAdmin("POST", "users", { ...values, role }) : sendAdmin("PATCH", `users/${user.id}`, values)), onSaved, message, problem);
  }

  return (
    <AdminModal
      title={isNew ? t(`${text}.add`) : t(`${text}.editTitle`)}
      onClose={onClose}
      footer={<><button type="button" className={ghostButton} onClick={onClose}>{t("cancel")}</button><button type="button" className={primaryButton} disabled={form.saving} onClick={save}>{form.saving ? t("saving") : t("save")}</button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("users.name")}><input className={inputClass} value={values.name} onChange={(event) => set("name", event.target.value)} /></Field>
        <Field label={t("users.nameEn")}><input className={inputClass} value={values.nameEn} onChange={(event) => set("nameEn", event.target.value)} placeholder={t("users.nameEnHint")} /></Field>
        <Field label={t("users.username")}><input className={inputClass} value={values.username} onChange={(event) => set("username", event.target.value)} /></Field>
        <Field label={t("users.email")}><input type="email" className={inputClass} value={values.email} onChange={(event) => set("email", event.target.value)} /></Field>
        <Field label={isNew ? t("users.password") : t("users.newPassword")}><input type="password" autoComplete="new-password" className={inputClass} value={values.password} onChange={(event) => set("password", event.target.value)} /></Field>
      </div>
      <p className="text-xs text-[var(--muted)] font-medium">{isNew ? t("users.passwordHint") : t("users.resetHint")}</p>
      {isStudent ? (
        <div className="space-y-2 rounded-xl border border-[var(--border)] p-4">
          {/* สายที่นักเรียนเห็นได้: นักเรียนเลือกเอง 1 สายตอนสมัคร แอดมินเพิ่ม/เปลี่ยนได้ (ไม่ติ๊กเลย = ทุกสาย) */}
          <p className="text-sm font-semibold">{t("users.examTracks")}</p>
          <div className="flex flex-wrap gap-2">
            {EXAM_TRACKS.map((track) => (
              <label key={track} className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
                <input type="checkbox" checked={values.examTracks.includes(track)} onChange={() => set("examTracks", values.examTracks.includes(track) ? values.examTracks.filter((item) => item !== track) : EXAM_TRACKS.filter((item) => item === track || values.examTracks.includes(item)))} className="size-4 shrink-0 accent-[var(--primary)]" />
                {t(`users.${TRACK_LABEL_KEYS[track]}`)}
              </label>
            ))}
          </div>
          <p className="text-xs text-[var(--muted)] font-medium">{values.examTracks.length === 0 ? t("users.trackAllHint") : t("users.examTracksHint")}</p>
        </div>
      ) : null}
      {isStudent ? (
        <div className="space-y-3 rounded-xl border border-[var(--border)] p-4">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={values.examAccessRestricted} onChange={(event) => set("examAccessRestricted", event.target.checked)} className="size-4 accent-[var(--primary)]" />
            {t("users.restrictSets")}
          </label>
          <p className="text-xs text-[var(--muted)] font-medium">{values.examAccessRestricted ? t("users.restrictHint") : t("users.allSetsHint")}</p>
          {values.examAccessRestricted ? (
            !exams ? <p className="text-xs text-[var(--muted)] font-medium">{t("loading")}</p> : (
              <div className="grid gap-2">
                {[...exams].sort((a, b) => a.id - b.id).map((exam) => (
                  <label key={exam.id} className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
                    <input type="checkbox" checked={values.examIds.includes(exam.id)} onChange={() => toggleExam(exam.id)} className="size-4 shrink-0 accent-[var(--primary)]" />
                    <span>{exam.title}</span>
                  </label>
                ))}
              </div>
            )
          ) : null}
        </div>
      ) : null}
    </AdminModal>
  );
}
