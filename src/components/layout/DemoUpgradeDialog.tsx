"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useAuth } from "@/auth/useAuth";
import { useToast } from "@/components/ui/Toast";
import { GoogleIcon } from "@/components/ui/GoogleIcon";
import { HttpError } from "@/services/http";
import { googleLoginUrl, requestDemoUpgrade } from "@/services/auth";

const field = "mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--primary-bright)]";

/** วันที่แบบอ่านง่ายตามภาษา (ใช้กับวันหมดอายุบัญชีทดลอง) */
export function formatDemoDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
}

/**
 * หน้าต่างสมัครเป็นนักเรียนจริงจากบัญชีทดลอง: ใส่ชื่อ/อีเมล/รหัสผ่าน (หรือใช้ Google) ลงบัญชีทดลองเดิม
 * ผลสอบเดิมอยู่ครบ เมื่อแอดมินอนุมัติก่อนบัญชีทดลองหมดอายุจะกลายเป็นนักเรียนปกติ
 */
export function DemoUpgradeDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("demoUpgrade");
  const locale = useLocale();
  const toast = useToast();
  const { user, setUser } = useAuth();
  const pending = user?.demoUpgradePending === true;
  const [values, setValues] = useState({
    name: pending ? user?.name ?? "" : "",
    nameEn: pending ? user?.nameEn ?? "" : "",
    email: pending ? user?.email ?? "" : "",
    password: "",
    confirm: "",
  });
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
    const validation = values.password.length < 6 ? t("tooShort") : values.password !== values.confirm ? t("mismatch") : "";
    setError(validation);
    if (validation) return;
    setSaving(true);
    try {
      const response = await requestDemoUpgrade({ name: values.name, nameEn: values.nameEn, email: values.email, password: values.password });
      setUser(response.user);
      toast.success(t("sent"));
      onClose();
    } catch (reason) {
      setError(reason instanceof HttpError && reason.code === "emailTaken" ? t("emailTaken") : t("failed"));
    } finally {
      setSaving(false);
    }
  }

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const googleUrl = `${googleLoginUrl(locale)}&upgrade=1`;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form onSubmit={handleSubmit} role="dialog" aria-modal="true" aria-label={t("title")} className="app-panel max-h-[90vh] w-full max-w-sm space-y-3 overflow-y-auto p-6 text-left text-[var(--foreground)]">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{t("title")}</h2><button type="button" onClick={onClose} aria-label={t("cancel")} className="text-[var(--muted)] font-medium hover:text-[var(--foreground)]">✕</button></div>
        {user?.demoExpiresAt ? <p className="text-xs leading-5 text-[var(--muted)] font-medium">{t("hint", { date: formatDemoDate(user.demoExpiresAt, locale) })}</p> : null}
        <a href={googleUrl} className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold transition hover:border-[var(--primary-bright)]"><GoogleIcon />{t("google")}</a>
        <p className="text-center text-[12px] text-[var(--muted)] font-medium">— {t("or")} —</p>
        <label className="block text-xs font-semibold">{t("name")}<input required maxLength={100} autoComplete="name" value={values.name} onChange={set("name")} className={field} /></label>
        <label className="block text-xs font-semibold">{t("nameEn")}<input maxLength={100} value={values.nameEn} onChange={set("nameEn")} className={field} /></label>
        <label className="block text-xs font-semibold">{t("email")}<input required type="email" autoComplete="email" value={values.email} onChange={set("email")} className={field} /></label>
        <label className="block text-xs font-semibold">{t("password")}<input required type="password" autoComplete="new-password" value={values.password} onChange={set("password")} className={field} /></label>
        <label className="block text-xs font-semibold">{t("confirm")}<input required type="password" autoComplete="new-password" value={values.confirm} onChange={set("confirm")} className={field} /></label>
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)]">{t("cancel")}</button>
          <button disabled={saving} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--primary-bright)] disabled:opacity-60">{saving ? t("sending") : t("submit")}</button>
        </div>
      </form>
    </div>
  );
}
