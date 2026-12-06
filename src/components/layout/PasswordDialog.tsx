"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/auth/useAuth";
import { useToast } from "@/components/ui/Toast";
import { HttpError } from "@/services/http";
import { changePassword } from "@/services/auth";

const field = "mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--primary-bright)]";

/** หน้าต่างตั้ง/เปลี่ยนรหัสผ่านของตัวเอง (เปิดจากเมนูผู้ใช้) บัญชีจาก Google ที่ยังไม่มีรหัสผ่านไม่ต้องกรอกรหัสปัจจุบัน */
export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("common");
  const toast = useToast();
  const { user, setUser } = useAuth();
  const hasPassword = user?.hasPassword !== false;
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const validation = values.next.length < 6 ? t("passwordTooShort") : values.next !== values.confirm ? t("passwordMismatch") : "";
    setError(validation);
    if (validation) return;
    setSaving(true);
    try {
      const response = await changePassword(values.current, values.next);
      setUser(response.user);
      toast.success(t("passwordSaved"));
      onClose();
    } catch (reason) {
      setError(reason instanceof HttpError && reason.status === 400 ? t("wrongPassword") : t("passwordFailed"));
    } finally {
      setSaving(false);
    }
  }

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const title = hasPassword ? t("changePassword") : t("setPassword");

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form onSubmit={handleSubmit} role="dialog" aria-modal="true" aria-label={title} className="app-panel w-full max-w-sm space-y-3 p-6 text-left text-[var(--foreground)]">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="close" className="text-[var(--muted)] font-medium hover:text-[var(--foreground)]">✕</button></div>
        {!hasPassword && <p className="text-xs leading-5 text-[var(--muted)] font-medium">{t("setPasswordHint")}</p>}
        {hasPassword && <label className="block text-xs font-semibold">{t("currentPassword")}<input required type="password" autoComplete="current-password" value={values.current} onChange={set("current")} className={field} /></label>}
        <label className="block text-xs font-semibold">{t("newPassword")}<input required type="password" autoComplete="new-password" value={values.next} onChange={set("next")} className={field} /></label>
        <label className="block text-xs font-semibold">{t("confirmNewPassword")}<input required type="password" autoComplete="new-password" value={values.confirm} onChange={set("confirm")} className={field} /></label>
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)]">{t("cancel")}</button>
          <button disabled={saving} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--primary-bright)] disabled:opacity-60">{saving ? t("saving") : t("save")}</button>
        </div>
      </form>
    </div>
  );
}
