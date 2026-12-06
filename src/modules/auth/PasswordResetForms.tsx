"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import type { AuthUser } from "@/auth/types";
import { checkResetToken, forgotPassword, resetPassword } from "@/services/auth";

/** ฟอร์ม "ลืมรหัสผ่าน" และ "ตั้งรหัสผ่านใหม่" (จากลิงก์ในอีเมล) ในหน้าเข้าสู่ระบบ */

export const fieldBase = "w-full rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-4 py-2.5 text-sm text-[var(--foreground)] outline-none transition focus:border-[#6257ec]";
export const fieldClass = `mt-2 ${fieldBase}`;
export const submitClass = "w-full rounded-lg bg-[#4f46dd] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(79,70,221,0.35)] transition hover:bg-[#665cf2] disabled:cursor-not-allowed disabled:opacity-60";

export function ErrorBox({ children }: { children: string }) {
  return children ? <p role="alert" className="rounded-lg border border-[rgba(242,100,118,0.35)] bg-[rgba(242,100,118,0.1)] px-4 py-3 text-sm text-[#ff9aa7]">{children}</p> : null;
}

function BackLink({ onClick, label }: { onClick: () => void; label: string }) {
  return <p className="mt-3 text-center text-xs"><button type="button" onClick={onClick} className="font-semibold text-[#7e72ff] hover:underline">← {label}</button></p>;
}

export function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const t = useTranslations("login");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setError("");
    setSending(true);
    try {
      await forgotPassword(email.trim(), locale);
      setSent(true);
    } catch {
      setError(t("invalidEmail"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-4">
      <h2 className="text-center text-sm font-bold">{t("forgotTitle")}</h2>
      {sent ? (
        <p role="status" className="mt-3 rounded-lg border border-[rgba(143,227,77,0.35)] bg-[rgba(143,227,77,0.1)] px-4 py-3 text-sm text-[var(--success)]">{t("resetLinkSent")}</p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <p className="text-xs leading-5 text-[var(--muted)] font-medium">{t("forgotDescription")}</p>
          <label className="block text-xs font-semibold">{t("email")}<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} placeholder={t("emailPlaceholder")} /></label>
          <ErrorBox>{error}</ErrorBox>
          <button disabled={sending} className={submitClass}>{sending ? t("sendingResetLink") : t("sendResetLink")}</button>
        </form>
      )}
      <BackLink onClick={onBack} label={t("backToLogin")} />
    </div>
  );
}

export function ResetPasswordForm({ token, onDone, onPending, onRequestNew, onBack }: { token: string; onDone: (user: AuthUser) => void; onPending: () => void; onRequestNew: () => void; onBack: () => void }) {
  const t = useTranslations("login");
  const [status, setStatus] = useState<{ valid: boolean; email: string | null } | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    checkResetToken(token)
      .then((result) => { if (!cancelled) setStatus(result); })
      .catch(() => { if (!cancelled) setStatus({ valid: false, email: null }); });
    return () => { cancelled = true; };
  }, [token]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const validation = password.length < 6 ? t("passwordTooShort") : password !== confirm ? t("passwordMismatch") : "";
    setError(validation);
    if (validation) return;
    setSaving(true);
    try {
      const response = await resetPassword(token, password);
      // บัญชีที่ยังรออนุมัติ: บันทึกรหัสผ่านแล้วแต่ยังเข้าสู่ระบบไม่ได้
      if ("user" in response) onDone(response.user);
      else onPending();
    } catch {
      setStatus({ valid: false, email: null });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4">
      <h2 className="text-center text-sm font-bold">{t("resetTitle")}</h2>
      {status === null ? (
        <p className="mt-3 text-center text-xs text-[var(--muted)] font-medium">{t("checkingLink")}</p>
      ) : !status.valid ? (
        <div className="mt-3 space-y-3">
          <ErrorBox>{t("resetInvalid")}</ErrorBox>
          <button type="button" onClick={onRequestNew} className={submitClass}>{t("requestNewLink")}</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          {status.email && <p className="text-center text-xs text-[var(--muted)] font-medium">{t("resetFor", { email: status.email })}</p>}
          <label className="block text-xs font-semibold">{t("newPassword")}<input required type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className={fieldClass} placeholder={t("newPasswordPlaceholder")} /></label>
          <label className="block text-xs font-semibold">{t("confirmPassword")}<input required type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className={fieldClass} placeholder={t("confirmPasswordPlaceholder")} /></label>
          <ErrorBox>{error}</ErrorBox>
          <button disabled={saving} className={submitClass}>{saving ? t("resetting") : t("resetSubmit")}</button>
        </form>
      )}
      <BackLink onClick={onBack} label={t("backToLogin")} />
    </div>
  );
}
