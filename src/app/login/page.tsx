"use client";

import { Suspense, useEffect, useState, type SubmitEvent } from "react";
import { EyeInvisibleOutlined, EyeOutlined, StarFilled } from "@ant-design/icons";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

import { useAuth } from "@/auth/useAuth";
import { demoLogin, googleLoginUrl, login, register } from "@/services/auth";
import { ErrorBox, ForgotPasswordForm, ResetPasswordForm, fieldBase, fieldClass, submitClass } from "@/modules/auth/PasswordResetForms";
import { DemoTrackDialog, TrackChoiceGrid } from "@/modules/auth/TrackChoice";
import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";
import type { AuthUser } from "@/auth/types";
import { HttpError } from "@/services/http";
import { useLocale, useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { BrandMark } from "@/components/ui/BrandMark";
import { GoogleIcon } from "@/components/ui/GoogleIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { homePath } from "@/components/layout/PortalGuard";
import { ExamCountdownCard } from "@/components/ui/ExamCountdownCard";
import { EXAM_SCHEDULE, groupExamSchedule, type ExamSchedule } from "@/config/exam-schedule";

/** ปีปัจจุบันตามเวลาไทย: ภาษาไทยเป็น พ.ศ. ภาษาอังกฤษเป็น ค.ศ. (ป้าย "ติวเข้มปี ..." เปลี่ยนเองทุกปี) */
function currentYear(locale: string) {
  const year = Number(new Date().toLocaleDateString("en-US", { year: "numeric", timeZone: "Asia/Bangkok" }));
  return locale === "th" ? year + 543 : year;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="app-shell min-h-screen" />}>
      <LoginContent />
    </Suspense>
  );
}

/** error จาก Google callback (?error=...) → key ข้อความใน dictionary */
const GOOGLE_ERRORS: Record<string, string> = {
  google_unavailable: "googleUnavailable",
  google_cancelled: "googleCancelled",
  google_failed: "googleFailed",
  google_account_unavailable: "googleAccountUnavailable",
  pending_approval: "pendingApproval",
  rejected: "accountRejected",
};
const USERNAME_PATTERN = /^[A-Za-z0-9._-]*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const outlineButton = "flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-xs font-semibold text-[var(--foreground)] transition hover:border-[#6257ec]";

type PublicStats = {
  users: number;
  examSets: number;
  subjects: number;
  completedRounds: number;
  submittedAnswers: number;
  questionsPerSet: number;
  subjectsPerSet: number;
  examMinutes: number;
  examSchedule: ExamSchedule;
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, initialized, setUser } = useAuth();
  const locale = useLocale();
  const t = useTranslations("login");
  const landing = useTranslations("landing");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [registration, setRegistration] = useState({ name: "", nameEn: "", email: "", username: "", confirm: "" });
  // สายที่จะสอบ (บังคับเลือกตอนสมัคร): บัญชีเห็นเฉพาะข้อสอบของสายนี้ แอดมินเพิ่ม/เปลี่ยนให้ภายหลังได้
  const [examTrack, setExamTrack] = useState<ExamTrack | null>(null);
  // ทดลองใช้งาน: เปิดหน้าต่างเลือกสายก่อนสร้างบัญชีทดลอง
  const [demoPicking, setDemoPicking] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // ตัวเลขรวมของระบบจากฐานข้อมูลจริง (ผู้ใช้ ชุดข้อสอบ รอบที่ทำ ฯลฯ)
  const [stats, setStats] = useState<PublicStats | null>(null);
  useEffect(() => {
    fetch("/api/public-stats")
      .then((response) => (response.ok ? (response.json() as Promise<PublicStats>) : null))
      .then(setStats)
      .catch(() => undefined);
  }, []);
  const countdownGroups = groupExamSchedule(stats?.examSchedule ?? EXAM_SCHEDULE);
  const formatCount = (value: number | undefined) => (value === undefined ? "–" : value.toLocaleString(locale === "th" ? "th-TH" : "en-US"));
  const formatHours = (minutes: number | undefined) => String(Math.round(((minutes ?? 180) / 60) * 10) / 10);

  // next ที่ชี้ไปหน้าแรกหรือหน้า login เองไม่มีประโยชน์ ตัดทิ้ง (ไม่งั้นจะเปิดฟอร์มแทนหน้า landing)
  const rawNext = searchParams.get("next");
  const next = rawNext && !/^\/((th|en)\/?)?$/.test(rawNext) && !/^\/((th|en)\/)?login(\/|\?|$)/.test(rawNext) ? rawNext : null;

  useEffect(() => {
    if (initialized && user) router.replace(next || homePath(user, locale));
  }, [initialized, locale, next, router, user]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      finishLogin((await login(identifier, password)).user);
    } catch (submitError) {
      // ข้อความตามภาษาที่เลือก (ไม่ใช้ข้อความจากเซิร์ฟเวอร์ที่เป็นภาษาเดียว)
      const status = submitError instanceof HttpError ? submitError.status : 0;
      setError(status === 401 ? t("invalid") : status === 403 ? (submitError instanceof HttpError && submitError.code === "rejected" ? t("accountRejected") : t("pendingApproval")) : status === 400 ? t("missingFields") : t("loginFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  // เข้าสู่ระบบสำเร็จ (ทุกวิธี): ไปหน้าที่ขอไว้ หรือหน้าแรกตามบทบาท
  function finishLogin(signedIn: AuthUser) {
    setUser(signedIn);
    router.replace(next || homePath(signedIn, locale));
  }

  function handleDemo() {
    if (submitting) return;
    setError("");
    setDemoPicking(true);
  }

  async function startDemo(track: ExamTrack) {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      finishLogin((await demoLogin(track)).user);
    } catch {
      setDemoPicking(false);
      setError(t("demoFailed"));
      if (!showLoginForm) router.push(`/${locale}/login?mode=form`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const validation =
      !EMAIL_PATTERN.test(registration.email.trim()) ? t("invalidEmail")
      : !USERNAME_PATTERN.test(registration.username.trim()) ? t("invalidUsername")
      : password.length < 6 ? t("passwordTooShort")
      : password !== registration.confirm ? t("passwordMismatch")
      : !examTrack ? t("pickTrack")
      : "";
    setError(validation);
    if (validation || !examTrack) return;
    setSubmitting(true);
    try {
      await register({ name: registration.name.trim(), nameEn: registration.nameEn.trim(), email: registration.email.trim(), username: registration.username.trim(), password, examTrack });
      // สมัครแล้วต้องรอแอดมินอนุมัติ: กลับไปหน้าเข้าสู่ระบบพร้อมข้อความแจ้ง
      setIdentifier(registration.email.trim());
      setPassword("");
      setRegistration({ name: "", nameEn: "", email: "", username: "", confirm: "" });
      setExamTrack(null);
      router.replace(`/${locale}/login?mode=form&notice=registered`);
    } catch (submitError) {
      const status = submitError instanceof HttpError ? submitError.status : 0;
      setError(status === 409 ? t("accountTaken") : status === 400 ? t("missingFields") : t("registerFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  const mode = searchParams.get("mode");
  const isRegister = mode === "register";
  const resetToken = mode === "reset" ? searchParams.get("token") : null;
  const isForgot = mode === "forgot" || (mode === "reset" && !resetToken);
  const showLoginForm = isRegister || isForgot || resetToken !== null || mode === "form" || next !== null;
  // สลับระหว่างเข้าสู่ระบบ / สมัคร โดยคง next ไว้ และล้างข้อความ error
  const switchMode = (target: "form" | "register" | "forgot") => {
    const params = new URLSearchParams({ mode: target });
    if (next) params.set("next", next);
    setError("");
    setPassword("");
    router.replace(`/${locale}/login?${params}`);
  };
  const googleError = GOOGLE_ERRORS[searchParams.get("error") ?? ""];
  const shownError = error || (googleError ? t(googleError) : "");
  const notice = searchParams.get("notice") === "registered" ? t("registeredPending") : searchParams.get("notice") === "reset" ? t("resetPending") : "";
  const googleHref = googleLoginUrl(locale, next);

  if (showLoginForm) {
    const passwordToggle = <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? t("hidePassword") : t("showPassword")} aria-pressed={showPassword} title={showPassword ? t("hidePassword") : t("showPassword")} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-base text-[var(--muted)] font-medium transition hover:text-[var(--foreground)] focus-visible:text-[var(--foreground)] focus-visible:outline-none">{showPassword ? <EyeInvisibleOutlined /> : <EyeOutlined />}</button>;
    const errorBox = <ErrorBox>{shownError}</ErrorBox>;
    const submitButton = (label: string, busy: string) => <button disabled={submitting} className={submitClass}>{submitting ? busy : label}</button>;
    const demoButton = <button type="button" onClick={handleDemo} disabled={submitting} className={`${outlineButton} mt-2 w-full disabled:opacity-60`}>{t("demoLogin")}</button>;

    return (
      <main className="app-shell flex min-h-dvh justify-center px-4 py-3 sm:px-5 sm:py-5">
        <section className={`app-panel my-auto w-full p-5 md:p-6 ${isRegister ? "max-w-md lg:max-w-2xl" : "max-w-md"}`}>
          <div className="flex items-start justify-between gap-2"><BrandMark href={`/${locale}/login`} compact /><div className="flex gap-2"><LanguageSwitcher /><ThemeToggle /></div></div>
          <div className="mt-2 text-center sm:-mt-2"><h1 className="text-lg font-extrabold text-[var(--foreground)]">{t("brand")}</h1><p className="mt-1 text-xs font-semibold text-[#7e72ff]">{t("track")}</p><p className="mt-2 text-[12px] text-[var(--muted)] font-medium">{t("subtitle", { questions: stats?.questionsPerSet ?? 150, hours: formatHours(stats?.examMinutes) })}</p><span className="mt-2 inline-block rounded-full border border-[#245a2d] bg-[#14291a] px-3 py-1 text-[12px] font-semibold text-[#9be56b]">👥 {t("users", { count: formatCount(stats?.users) })}</span></div>
          {resetToken !== null ? (
            <ResetPasswordForm key={resetToken} token={resetToken} onDone={finishLogin} onPending={() => router.replace(`/${locale}/login?mode=form&notice=reset`)} onRequestNew={() => switchMode("forgot")} onBack={() => switchMode("form")} />
          ) : isForgot ? (
            <ForgotPasswordForm onBack={() => switchMode("form")} />
          ) : isRegister ? (
            <form onSubmit={handleRegister} className="mt-4 space-y-3">
              <h2 className="text-center text-sm font-bold">{t("registerTitle")}</h2>
              {/* จอใหญ่ (lg) เรียง 2 ช่องต่อแถว: ชื่อ/ชื่ออังกฤษ อีเมล/ชื่อผู้ใช้ รหัสผ่าน/ยืนยัน แท็บเล็ตและมือถือเรียงทีละช่อง */}
              <div className="grid gap-3 lg:grid-cols-2 lg:gap-x-4">
              <label className="block text-xs font-semibold">{t("name")}<input required autoComplete="name" maxLength={100} value={registration.name} onChange={(event) => setRegistration((current) => ({ ...current, name: event.target.value }))} className={fieldClass} placeholder={t("namePlaceholder")} /></label>
              <label className="block text-xs font-semibold">{t("nameEn")}<input autoComplete="off" lang="en" maxLength={100} value={registration.nameEn} onChange={(event) => setRegistration((current) => ({ ...current, nameEn: event.target.value }))} className={fieldClass} placeholder={t("nameEnPlaceholder")} /></label>
              <label className="block text-xs font-semibold">{t("email")}<input required type="email" autoComplete="email" value={registration.email} onChange={(event) => setRegistration((current) => ({ ...current, email: event.target.value }))} className={fieldClass} placeholder={t("emailPlaceholder")} /></label>
              <label className="block text-xs font-semibold">{t("username")}<input autoComplete="username" maxLength={50} value={registration.username} onChange={(event) => setRegistration((current) => ({ ...current, username: event.target.value }))} className={fieldClass} placeholder={t("usernamePlaceholder")} /></label>
              <label className="block text-xs font-semibold">{t("newPassword")}<span className="relative mt-2 block"><input required type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className={`${fieldBase} pr-11`} placeholder={t("newPasswordPlaceholder")} />{passwordToggle}</span></label>
              <label className="block text-xs font-semibold">{t("confirmPassword")}<input required type={showPassword ? "text" : "password"} autoComplete="new-password" value={registration.confirm} onChange={(event) => setRegistration((current) => ({ ...current, confirm: event.target.value }))} className={fieldClass} placeholder={t("confirmPasswordPlaceholder")} /></label>
              </div>
              <div>
                <p className="text-xs font-semibold">{t("chooseTrack")}</p>
                <p className="mb-2 mt-0.5 text-[12px] text-[var(--muted)] font-medium">{t("chooseTrackHint")}</p>
                <TrackChoiceGrid value={examTrack} onChange={setExamTrack} />
              </div>
              {errorBox}
              {submitButton(t("registerSubmit"), t("registering"))}
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {notice && !error && <p role="status" className="rounded-lg border border-[rgba(143,227,77,0.35)] bg-[rgba(143,227,77,0.1)] px-4 py-3 text-sm text-[var(--success)]">{notice}</p>}
              <label className="block text-xs font-semibold">{t("identifier")}<input required autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} className={fieldClass} placeholder={t("identifierPlaceholder")} /></label>
              <label className="block text-xs font-semibold"><span className="flex justify-between">{t("password")}<button type="button" onClick={() => switchMode("forgot")} className="font-normal text-[#7e72ff] hover:underline">{t("forgotPassword")}</button></span><span className="relative mt-2 block"><input required type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={`${fieldBase} pr-11`} placeholder={t("passwordPlaceholder")} />{passwordToggle}</span></label>
              {errorBox}
              {submitButton(t("submit"), t("submitting"))}
            </form>
          )}
          {resetToken === null && !isForgot && <>
          <div className="my-3 flex items-center gap-3 text-[12px] text-[var(--muted)] font-medium"><span className="h-px flex-1 bg-[var(--border)]" />{t("or")}<span className="h-px flex-1 bg-[var(--border)]" /></div>
          {isRegister ? (
            <>
              <a href={googleHref} className={`${outlineButton} w-full`}><GoogleIcon /> {t("googleSignup")}</a>
              <p className="mt-2 text-center text-[12px] text-[#7167de]">{t("registerGoogleHint")}</p>
              <p className="mt-3 text-center text-xs text-[var(--muted)] font-medium">{t("haveAccount")} <button type="button" onClick={() => switchMode("form")} className="font-semibold text-[#7e72ff] hover:underline">{t("goLogin")}</button></p>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <a href={googleHref} className={outlineButton}><GoogleIcon /> {t("google")}</a>
                <button type="button" onClick={() => switchMode("register")} className={outlineButton}>📝 {t("register")}</button>
              </div>
              <p className="mt-2 whitespace-pre-line text-center text-[12px] leading-4 text-[#7167de]">{t("googleHint")}</p>
            </>
          )}
          {demoButton}
          <p className="mt-1.5 text-center text-[12px] text-[var(--muted)] font-medium">{t("demoHint")}</p>
          </>}
          <p className="mt-3 text-center text-[12px] text-[var(--muted)] font-medium">{t("pricing")}</p>
          <Link href={`/${locale}/login`} className="mt-2 block text-center text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--foreground)]">{t("backHome")}</Link>
          <LegalLinks locale={locale} privacy={t("privacyLink")} terms={t("termsLink")} />
        </section>
        {demoPicking ? <DemoTrackDialog onPick={(track) => void startDemo(track)} onClose={() => setDemoPicking(false)} busy={submitting} /> : null}
      </main>
    );
  }

  return (
    <main className="app-shell min-h-screen overflow-hidden">
      <header className="app-header">
        <div className="mx-auto flex max-w-[790px] items-center justify-between px-5 py-3.5">
          <Link href={`/${locale}/login`} className="flex items-center gap-2.5 text-sm font-bold tracking-tight text-[var(--foreground)]">
            <span className="grid size-8 place-items-center rounded-full border border-[#7e72ff] text-sm text-[#bdb8ff]"><StarFilled /></span>
            {landing("brand")}
          </Link>
          <nav className="flex items-center gap-3 text-xs font-semibold">
            <LanguageSwitcher /><ThemeToggle />
            <button className="hidden rounded-lg border border-[var(--border)] px-3 py-2 text-[var(--muted)] font-medium transition hover:border-[var(--primary-bright)] hover:text-[var(--foreground)] sm:block">{landing("shop")}</button>
            <button type="button" onClick={() => router.push(`/${locale}/login?mode=form`)} className="hidden rounded-lg border border-[var(--border)] px-3 py-2 text-[var(--foreground)] transition hover:border-[var(--primary-bright)] sm:block">{t("submit")}</button>
            <button type="button" onClick={() => router.push(`/${locale}/login?mode=register`)} className="rounded-lg bg-[var(--primary)] px-3.5 py-2 text-white transition hover:bg-[var(--primary-bright)]">{landing("freeSignup")}</button>
          </nav>
        </div>
      </header>

      <section className="relative mx-auto flex max-w-[680px] flex-col items-center px-5 pb-8 pt-10 text-center md:pt-11">
        <div className="absolute left-1/2 top-0 -z-0 h-64 w-[min(70vw,38rem)] -translate-x-1/2 rounded-full bg-[rgba(92,76,221,0.08)] blur-3xl" />
        <span className="landing-badge relative rounded-full border border-[rgba(126,114,255,0.4)] bg-[rgba(102,88,232,0.1)] px-4 py-1.5 text-[13px] font-semibold text-[#bdb8ff]">{landing("badge", { year: currentYear(locale) })}</span>
        <h1 className="relative mt-5 max-w-[600px] text-3xl font-extrabold leading-[1.18] tracking-tight text-[var(--foreground)] md:text-[38px]">{landing("headlineBefore")} <span className="text-[#6557eb]">{landing("headlineAccent")}</span><br />{landing("headlineAfter")}</h1>
        <p className="relative mt-4 max-w-[520px] whitespace-pre-line text-[13px] leading-5 text-[var(--muted)] font-medium md:text-xs">{landing("description")}</p>
        <p className="relative mt-3 text-[13px] font-semibold text-[var(--warning)]">{landing("savedNotice")}</p>

        <div className="relative mt-4 flex flex-wrap justify-center gap-2 text-[12px] font-semibold">
          <span className="rounded-md border border-[#394b42] bg-[#1d3b24] px-3 py-2 text-[#9be56b]">{landing("questions", { count: stats?.questionsPerSet ?? 150 })}</span>
          <span className="rounded-md border border-[#35485f] bg-[#1c385c] px-3 py-2 text-[#b1d6ff]">{landing("timer", { hours: formatHours(stats?.examMinutes) })}</span>
          <span className="rounded-md border border-[#513d70] bg-[#39215e] px-3 py-2 text-[#d6b8ff]">{landing("subjects", { count: stats?.subjectsPerSet ?? 6 })}</span>
          <span className="rounded-md border border-[#464082] bg-[#302b78] px-3 py-2 text-[#beb8ff]">{landing("instantResult")}</span>
        </div>
        <span className="relative mt-2 rounded-md border border-[#277a57] bg-[#137447] px-4 py-2 text-[12px] font-bold text-[#c4ffde]">{landing("submitted", { count: formatCount(stats?.submittedAnswers) })}</span>

        <div className="relative mt-3 flex w-full max-w-[546px] flex-wrap justify-center gap-2 text-[12px] font-bold">
          <span className="rounded-lg bg-[#3c9632] px-4 py-2.5 text-white">👥 {formatCount(stats?.users)}&nbsp; {landing("usersStat")}</span>
          <span className="rounded-lg bg-[#367fc7] px-4 py-2.5 text-white">📝 {formatCount(stats?.examSets)}&nbsp; {landing("setsStat")}</span>
          <span className="rounded-lg bg-[#8047c9] px-4 py-2.5 text-white">📗 {formatCount(stats?.subjects)}&nbsp; {landing("subjectsStat")}</span>
          <span className="rounded-lg bg-[#4039ae] px-4 py-2.5 text-white">🎯 {formatCount(stats?.completedRounds)}&nbsp; {landing("practiceStat")}</span>
          <span className="rounded-lg bg-[#168a59] px-4 py-2.5 text-white">✓ {formatCount(stats?.submittedAnswers)}&nbsp; {landing("answersStat")}</span>
        </div>

        {/* วันสอบจริง: สายที่สอบวันเดียวกันรวมเป็นการ์ดเดียว (ระหว่างโหลดแสดงกลุ่มตามค่าเริ่มต้น ตัวเลขเป็น --) */}
        <div className={`relative mt-6 grid w-full gap-2.5 ${countdownGroups.length >= 3 ? "max-w-[900px] sm:grid-cols-3" : countdownGroups.length === 2 ? "max-w-[660px] sm:grid-cols-2" : "max-w-[330px]"}`}>
          {countdownGroups.map((group) => (
            <ExamCountdownCard key={group.tracks.join()} tracks={group.tracks} examAt={stats ? group.examAt : null} />
          ))}
        </div>

        <div className="relative mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => router.push(`/${locale}/login?mode=register`)} className="rounded-lg bg-[var(--primary)] px-5 py-3 text-xs font-bold text-white transition hover:bg-[var(--primary-bright)]">{landing("signupFree")}</button>
          <button type="button" onClick={() => router.push(`/${locale}/login?mode=form`)} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-xs font-bold text-[var(--foreground)] transition hover:border-[var(--primary-bright)]">{landing("loginArrow")}</button>
          <a href={googleLoginUrl(locale)} className="flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-xs font-bold text-[#22232a] transition hover:bg-[#e8e8ef]"><GoogleIcon /> {landing("google")}</a>
          <button type="button" onClick={handleDemo} disabled={submitting} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-xs font-bold text-[var(--foreground)] transition hover:border-[var(--primary-bright)] disabled:opacity-60">{t("demoLogin")}</button>
        </div>
        <p className="relative mt-3 text-[12px] text-[var(--muted)] font-medium">{landing("googleNotice")}</p>
        <LegalLinks locale={locale} privacy={landing("privacyLink")} terms={landing("termsLink")} />

      </section>
      {demoPicking ? <DemoTrackDialog onPick={(track) => void startDemo(track)} onClose={() => setDemoPicking(false)} busy={submitting} /> : null}
    </main>
  );
}

/** ลิงก์นโยบายความเป็นส่วนตัวและเงื่อนไขการใช้งาน (Google ต้องใช้ตอน Publish แอป) */
function LegalLinks({ locale, privacy, terms }: { locale: string; privacy: string; terms: string }) {
  return (
    <p className="relative mt-3 flex justify-center gap-3 text-[12px] text-[var(--muted)] font-medium">
      <Link href={`/${locale}/privacy`} className="transition hover:text-[var(--foreground)] hover:underline">{privacy}</Link>
      <span aria-hidden>·</span>
      <Link href={`/${locale}/terms`} className="transition hover:text-[var(--foreground)] hover:underline">{terms}</Link>
    </p>
  );
}
