"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/auth/useAuth";
import { PortalGuard } from "@/components/layout/PortalGuard";
import { PageErrorState, PageLoadingState } from "@/components/ui/PageState";
import { useLocale, useTranslations } from "next-intl";
import { localizedName } from "@/lib/display-name";
import { DashboardHeader } from "@/modules/dashboard/components/DashboardHeader";
import { DashboardHero } from "@/modules/dashboard/components/DashboardHero";
import { DashboardMetrics, PassRate } from "@/modules/dashboard/components/DashboardMetrics";
import { DashboardPerformance } from "@/modules/dashboard/components/DashboardPerformance";
import { ScoreTrendCard } from "@/modules/dashboard/components/ScoreTrendCard";
import { LatestResultCard } from "@/modules/dashboard/components/LatestResultCard";
import type { DashboardData, ExamTrack } from "@/modules/dashboard/types/dashboard.types";
import { EXAM_BLUEPRINT_TOTAL } from "@/lib/exam-blueprint";
import { useLocationHash } from "@/modules/dashboard/hooks/useLocationHash";
import { DemoBanner } from "@/modules/dashboard/components/DemoBanner";
import { ActivityBoard } from "@/modules/dashboard/components/ActivityBoard";

/** id สมมติของ "ข้อสอบเสมือนจริง · สุ่มจากทุกชุด" ใน modal (ไม่ใช่ชุดในฐานข้อมูล) */
const RANDOM_EXAM_ID = -1;
/** ฝึกซ้อมแบบสุ่มจากทุกชุด: ตัวเลือกจำนวนข้อ 10, 20, … 150 */
const RANDOM_PRACTICE_COUNTS = Array.from({ length: 15 }, (_, index) => (index + 1) * 10);

const TRACK_OPTIONS: { value: ExamTrack; icon: string; labelKey: "administrationSets" | "evidenceSets" | "operationsSets" }[] = [
	{ value: "ADMINISTRATION", icon: "🛡️", labelKey: "administrationSets" },
	{ value: "FORENSIC", icon: "🔬", labelKey: "evidenceSets" },
	{ value: "OPERATIONS", icon: "⚔️", labelKey: "operationsSets" },
];

/** สายที่นักเรียนเลือกล่าสุด (จำไว้ในเครื่องนี้) เปิดหน้าครั้งต่อไปได้สายเดิมและวันสอบของสายนั้น */
const TRACK_STORAGE_KEY = "examio-track";

export default function Home() {
	const { user } = useAuth();
	const locale = useLocale();
	const router = useRouter();
	const t = useTranslations("dashboard");
	const [dashboard, setDashboard] = useState<DashboardData | null>(null);
	// เมนู "ชุดข้อสอบ" (#exams) แสดงเฉพาะรายการชุดข้อสอบ ไม่มี hash = ภาพรวมทั้งหน้า
	const hash = useLocationHash();
	const examsView = hash === "exams";
	// เมนู "กิจกรรม" (#activity) แสดงอันดับ ภารกิจ เหรียญ และยศ
	const activityView = hash === "activity";
	const overviewView = !examsView && !activityView;
	const dashboardLoaded = dashboard !== null;
	// สลับเมนูแล้วกลับขึ้นบนสุดของหน้า
	useEffect(() => {
		if (!dashboardLoaded) return;
		window.scrollTo({ top: 0 });
	}, [hash, dashboardLoaded]);
	const [dashboardError, setDashboardError] = useState(false);
	const [examFilter, setExamFilter] = useState("all");
	// สายที่บัญชีเห็นได้ (เลือกตอนสมัคร/เริ่มทดลอง แอดมินเพิ่ม/เปลี่ยนได้) ว่าง = ทุกสาย
	// มีสายเดียว = ล็อกไว้สายนั้น / หลายสาย = สลับได้เฉพาะสายที่มีสิทธิ์ (จำสายล่าสุดไว้ในเครื่อง)
	const allowedTracks = TRACK_OPTIONS.filter((option) => !user?.examTracks?.length || user.examTracks.includes(option.value));
	const lockedTrack = allowedTracks.length === 1 ? allowedTracks[0].value : null;
	const [trackFilterState, setTrackFilterState] = useState<ExamTrack>(() => {
		if (typeof window === "undefined") return "ADMINISTRATION";
		const saved = window.localStorage.getItem(TRACK_STORAGE_KEY);
		return TRACK_OPTIONS.find((option) => option.value === saved)?.value ?? "ADMINISTRATION";
	});
	const trackFilter: ExamTrack = allowedTracks.some((option) => option.value === trackFilterState) ? trackFilterState : allowedTracks[0].value;
	const trackOptions = allowedTracks;
	function setTrackFilter(track: ExamTrack) {
		setTrackFilterState(track);
		window.localStorage.setItem(TRACK_STORAGE_KEY, track);
	}
	const [selectedExam, setSelectedExam] = useState<DashboardData["exams"][number] | null>(null);
	const [practiceMode, setPracticeMode] = useState(false);
	const [examOrder, setExamOrder] = useState<"random" | "subject">("random");
	const [practiceQuestionCount, setPracticeQuestionCount] = useState<number | "all">(10);
	const [practiceReveal, setPracticeReveal] = useState<"immediate" | "end">("immediate");
	const [selectedSubjects, setSelectedSubjects] = useState<number[]>([]);
	const [startingPractice, setStartingPractice] = useState(false);
	const [startingExam, setStartingExam] = useState(false);
	const [startingDaily, setStartingDaily] = useState(false);
	const [randomTrack, setRandomTrack] = useState<ExamTrack>("ADMINISTRATION");
	const [randomMode, setRandomMode] = useState<"exam" | "practice">("exam");
	const [randomPracticeCount, setRandomPracticeCount] = useState(10);
	const [subjectPicker, setSubjectPicker] = useState<{ id: number; name: string; available: number } | null>(null);
	const [subjectCount, setSubjectCount] = useState(10);
	const [startingSubject, setStartingSubject] = useState(false);
	const [pausedExam, setPausedExam] = useState<{ attemptId: number; title: string } | null>(() => {
		if (typeof window === "undefined") return null;
		const saved = window.localStorage.getItem("pausedExam");
		if (!saved) return null;
		try {
			return JSON.parse(saved) as { attemptId: number; title: string };
		} catch {
			window.localStorage.removeItem("pausedExam");
			return null;
		}
	});

	// ทิ้งการฝึกที่หยุดพักไว้: ลบรอบนั้นด้วย จะได้ไม่ค้างอยู่ (ส่งแล้วลบไม่ได้ ซึ่งไม่เป็นไร)
	function discardPausedExam() {
		if (pausedExam) void fetch(`/api/attempts/${pausedExam.attemptId}`, { method: "DELETE", credentials: "include" }).catch(() => undefined);
		window.localStorage.removeItem("pausedExam");
		setPausedExam(null);
	}

	function continuePausedExam() {
		if (!pausedExam) return;
		router.push(`/${locale}/exam/${pausedExam.attemptId}`);
	}

	function practiceCount(exam: DashboardData["exams"][number]) {
		const available = exam.subjects
			.filter((subject) => selectedSubjects.length === 0 || selectedSubjects.includes(subject.id))
			.reduce((total, subject) => total + subject.questionCount, 0);
		return practiceQuestionCount === "all" ? available : Math.min(practiceQuestionCount, available);
	}

	// โจทย์ประจำวัน: สุ่ม 10 ข้อจากทุกวิชาในสายที่เลือกอยู่ (วันนี้เริ่มไว้แล้วจะกลับไปทำต่อ)
	async function startDaily() {
		if (!user || startingDaily) return;
		setStartingDaily(true);
		try {
			const response = await fetch("/api/attempts", {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mode: "daily", track: trackFilter }),
			});
			if (!response.ok) throw new Error("Could not start the daily challenge");
			const attempt = (await response.json()) as { id: number };
			router.push(`/${locale}/exam/${attempt.id}`);
		} catch (error) {
			console.error(error);
			setStartingDaily(false);
		}
	}

	// ปุ่ม "เริ่มทำข้อสอบ" ในศูนย์การเรียนรู้: ใช้ชุดแรกของสายเป็นแบบ (จำนวนข้อต่อวิชา/เวลา) แล้วสุ่มข้อจากทุกชุด
	// ชุดแรกที่มีข้อสอบในสายนั้น (ใช้เป็นข้อมูลเวลาสอบ) ถ้าไม่มี = สายนั้นยังไม่มีข้อสอบ
	function referenceExamFor(track: ExamTrack) {
		return dashboard?.exams.find((exam) => (exam.tracks.length === 0 || exam.tracks.includes(track)) && exam.subjects.length > 0);
	}

	function openRandomExam() {
		if (!dashboard) return;
		setRandomTrack(referenceExamFor(trackFilter) ? trackFilter : trackOptions.find((option) => referenceExamFor(option.value))?.value ?? trackFilter);
		setRandomMode("exam");
		setRandomPracticeCount(10);
		setPracticeMode(false);
		setSelectedExam({ id: RANDOM_EXAM_ID, title: t("randomExamTitle"), description: null, duration: 180, tracks: [], questionCount: EXAM_BLUEPRINT_TOTAL, subjects: [], myAttempts: 0, myBestScore: null });
	}

	async function startExam() {
		if (!selectedExam || !user || startingExam) return;
		setStartingExam(true);
		try {
			const response = await fetch("/api/attempts", {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(selectedExam.id === RANDOM_EXAM_ID ? { mode: "random-exam", track: randomTrack, practice: randomMode === "practice", count: randomPracticeCount } : { examId: selectedExam.id, mode: "exam" }),
			});
			if (!response.ok) throw new Error("Could not start the exam");
			const attempt = (await response.json()) as { id: number };
			router.push(`/${locale}/exam/${attempt.id}`);
		} catch (error) {
			console.error(error);
			setStartingExam(false);
		}
	}

	function openSubjectPicker(subject: { id: number; name: string; available: number }) {
		setSubjectCount(Math.min(10, subject.available));
		setSubjectPicker(subject);
	}

	async function startSubjectPractice() {
		if (!subjectPicker || !user || startingSubject) return;
		setStartingSubject(true);
		try {
			const response = await fetch("/api/attempts", {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mode: "subject", subjectId: subjectPicker.id, count: subjectCount, track: trackFilter }),
			});
			if (!response.ok) throw new Error("Could not start subject practice");
			const attempt = (await response.json()) as { id: number };
			router.push(`/${locale}/exam/${attempt.id}`);
		} catch (error) {
			console.error(error);
			setStartingSubject(false);
		}
	}

	async function startPractice() {
		if (!selectedExam || !user || startingPractice) return;
		setStartingPractice(true);
		try {
			const response = await fetch("/api/attempts", {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					examId: selectedExam.id,
					subjectIds: selectedSubjects,
					order: examOrder,
					...(practiceQuestionCount === "all" ? {} : { count: practiceQuestionCount }),
				}),
			});
			if (!response.ok) throw new Error("Could not start practice");
			const attempt = (await response.json()) as { id: number };
			router.push(`/${locale}/exam/${attempt.id}`);
		} catch (error) {
			console.error(error);
			setStartingPractice(false);
		}
	}

	useEffect(() => {
		if (!user) return;

		let cancelled = false;
		async function loadDashboard() {
			for (let attempt = 0; attempt < 3; attempt += 1) {
				try {
					const response = await fetch("/api/dashboard", { credentials: "include" });
					if (!response.ok) throw new Error(t("loadError"));
					const data = (await response.json()) as DashboardData;
					if (!cancelled) {
						setDashboard(data);
					}
					return;
				} catch (error) {
					if (attempt === 2) {
						console.error(error);
						if (!cancelled) setDashboardError(true);
					}
					else await new Promise((resolve) => setTimeout(resolve, 500));
				}
			}
		}

		void loadDashboard();
		return () => { cancelled = true; };
	}, [t, user]);

	if (!user || !dashboard) {
		if (dashboardError) {
			return <PortalGuard><PageErrorState>{t("loadError")}</PageErrorState></PortalGuard>;
		}
		return <PortalGuard><PageLoadingState>{t("loading")}</PageLoadingState></PortalGuard>;
	}

	// ชุดข้อสอบของสายที่เลือก (ชุดเดียวอยู่ได้หลายสาย เช่น อำนวยการ + พิสูจน์หลักฐาน / ไม่ระบุสาย = ทุกสาย)
	const trackExams = dashboard.exams.filter((exam) => exam.tracks.length === 0 || exam.tracks.includes(trackFilter));
	const trackSubjects = [...trackExams
		.flatMap((exam) => exam.subjects)
		.reduce((acc, subject) => {
			const entry = acc.get(subject.id) ?? { id: subject.id, name: subject.name, available: 0 };
			entry.available += subject.questionCount;
			return acc.set(subject.id, entry);
		}, new Map<number, { id: number; name: string; available: number }>())
		.values()];
	// วิชาที่ควรฝึก: ความแม่นยำต่ำสุดในวิชาที่เคยตอบแล้ว (และมีข้อสอบในสายที่เลือก)
	const weakestSubject = dashboard.subjects
		.filter((subject) => subject.answered > 0)
		.map((subject) => ({ ...subject, pool: trackSubjects.find((item) => item.id === subject.id) }))
		.filter((subject): subject is typeof subject & { pool: NonNullable<typeof subject.pool> } => Boolean(subject.pool))
		.sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered)[0];
	const subjectCountOptions = subjectPicker
		? (subjectPicker.available >= 10 ? [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] : [subjectPicker.available])
		: [];
	// ป้าย "แนะนำ": ชุดในสายนี้ที่ทำน้อยที่สุด (ยังไม่เคยทำมาก่อน)
	const recommendedExamId = [...trackExams].filter((exam) => exam.subjects.length > 0).sort((a, b) => a.myAttempts - b.myAttempts)[0]?.id;
	const filteredExams = examFilter === "all" ? trackExams : trackExams.filter((exam) => exam.title.toLowerCase().includes(examFilter));

	return (
		<PortalGuard>
			<div className="app-shell">
				<DashboardHeader />
				<main className="mx-auto w-full max-w-[1225px] space-y-6 px-5 py-8 md:px-8 md:py-10">
					<DemoBanner />
					{overviewView ? <>
					<DashboardHero name={localizedName(dashboard.user, locale)} onStartExam={openRandomExam} examTrack={trackFilter} examSchedule={dashboard.examSchedule} latestScore={dashboard.stats.latestScore} streakDays={dashboard.stats.streakDays} />
					<section className="grid gap-4 lg:grid-cols-[1.55fr_0.85fr]">
						<div className="space-y-4">{pausedExam ? <section className="flex flex-col gap-4 rounded-[18px] border-2 border-[var(--paused-tile-border)] bg-[var(--paused-tile)] p-6 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-base font-bold">🏫 {t("pausedExamTitle", { title: pausedExam.title })}</p><p className="mt-2 text-sm text-[var(--muted)] font-medium">{t("pausedExamDescription")}</p></div><div className="flex shrink-0 gap-2"><button type="button" onClick={discardPausedExam} className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold">{t("discardPausedExam")}</button><button type="button" onClick={continuePausedExam} className="rounded-xl bg-[#f28a18] px-5 py-3 text-sm font-bold text-[#241a0a]">{t("continuePausedExam")} →</button></div></section> : null}<section className="app-panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary-bright)]">Daily challenge</p><h2 className="mt-1 font-bold">{t("dailyChallenge")}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("dailyDescription")}</p></div><button type="button" onClick={() => void startDaily()} disabled={startingDaily} className="shrink-0 rounded-lg bg-[var(--primary)] px-5 py-2.5 text-center text-xs font-semibold text-white transition hover:bg-[var(--primary-bright)] disabled:cursor-wait disabled:opacity-60">{startingDaily ? t("startingPractice") : `${t("startChallenge")} →`}</button></section><DashboardMetrics stats={dashboard.stats} /></div>
						<PassRate stats={dashboard.stats} />
					</section>
					<section className="app-panel flex flex-col gap-4 border-[rgba(126,114,255,0.55)]! bg-[linear-gradient(100deg,rgba(102,88,232,0.16),var(--surface))]! p-5 sm:flex-row sm:items-center sm:justify-between">
						{weakestSubject ? <>
							<div><p className="text-xs font-semibold text-[var(--warning)]">💡 {t("recommendSubjectTitle", { subject: weakestSubject.name })}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)] font-medium">{t("recommendSubjectDescription", { accuracy: weakestSubject.accuracy, answered: weakestSubject.answered })}</p></div>
							<button type="button" onClick={() => openSubjectPicker(weakestSubject.pool)} className="shrink-0 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-bright)]">{t("practiceThisSubject")} →</button>
						</> : <>
							<div><p className="text-xs font-semibold text-[var(--warning)]">💡 {t("recommendStartTitle")}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)] font-medium">{t("recommendStartDescription")}</p></div>
							<button type="button" onClick={() => void startDaily()} disabled={startingDaily} className="shrink-0 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--primary-bright)] disabled:opacity-60">{t("startChallenge")} →</button>
						</>}
					</section>
					<DashboardPerformance accuracy={dashboard.stats.accuracy} subjects={dashboard.subjects} />
					<section className="grid gap-4 lg:grid-cols-2">
						<LatestResultCard attempt={dashboard.recentAttempts[0]} />
						<div className="app-panel p-6"><div className="mb-5 flex items-start justify-between"><div><h2 className="font-bold">{t("improvement")}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("orderedBy")}</p></div></div><div className="space-y-4">{[...dashboard.subjects].sort((a, b) => a.accuracy - b.accuracy).slice(0, 3).map((subject) => <div key={subject.id}><div className="mb-1.5 flex justify-between text-xs"><span>{subject.name}</span><span className="text-[var(--warning)]">{subject.accuracy}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--tile-background)]"><div className="h-full rounded-full bg-[var(--warning)]" style={{ width: `${subject.accuracy}%` }} /></div></div>)}</div></div>
					</section>
					<section className="grid gap-4 lg:grid-cols-2">
						<ScoreTrendCard points={dashboard.scoreTrend} />
						<div className="app-panel p-6"><div className="flex items-start justify-between"><div><h2 className="font-bold">{t("nextGoal")}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("weeklyTarget")}</p></div><span className="text-xs text-[var(--muted)] font-medium">{dashboard.stats.completedThisWeek}/{dashboard.stats.weeklyGoal}</span></div><p className="mt-6 text-sm font-semibold">{t("nextGoalText", { count: dashboard.stats.weeklyGoal })}</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--tile-background)]"><div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${dashboard.stats.weeklyProgress}%` }} /></div><div className="mt-2 flex justify-between text-[12px] text-[var(--muted)] font-medium"><span>{t("done", { count: dashboard.stats.completedThisWeek })}</span><span>{t("target", { count: dashboard.stats.weeklyGoal })}</span></div></div>
					</section>
					<section id="activity" className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]"><div className="app-panel p-6"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold">{t("sevenDays")}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("sevenDaysSubtitle")}</p></div><span className="text-sm font-semibold text-[var(--success)]">{t("sevenDaysTotal", { count: dashboard.last7Days.reduce((sum, day) => sum + day.count, 0) })}</span></div><div className="flex h-40 items-end gap-3 border-b border-[var(--border)]">{dashboard.last7Days.map((day) => { const max = Math.max(...dashboard.last7Days.map((item) => item.count), 1); return <div key={day.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-2"><span className="text-[12px] tabular-nums text-[var(--muted)] font-medium">{day.count || ""}</span><div title={`${day.count}`} className="w-full max-w-10 rounded-t-md bg-[var(--primary)] opacity-80 transition group-hover:opacity-100" style={{ height: day.count ? `${(day.count / max) * 80}%` : "2px" }} /><span className="text-[12px] text-[var(--muted)] font-medium">{new Date(`${day.date}T12:00:00+07:00`).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", { weekday: "short", timeZone: "Asia/Bangkok" })}</span></div>; })}</div></div><div className="app-panel p-6"><h2 className="font-bold">{t("nextGoal")}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("weeklyTarget")}</p><div className="mt-6 flex items-center gap-4"><div className="grid size-14 place-items-center rounded-full border-4 border-[var(--success)] text-xs font-bold">{dashboard.stats.completedThisWeek}/{dashboard.stats.weeklyGoal}</div><div><p className="font-semibold">{t("nextGoalText", { count: dashboard.stats.weeklyGoal })}</p><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("remaining", { count: Math.max(dashboard.stats.weeklyGoal - dashboard.stats.completedThisWeek, 0) })}</p></div></div></div></section>
					</> : null}
					{activityView ? <ActivityBoard /> : null}
					{examsView || overviewView ? <>
					<section id="exams" className="space-y-4">
						<div><h2 className="text-2xl font-bold">📘 {t("questionBank")}</h2><p className="mt-1 text-sm text-[var(--muted)] font-medium">{t("questionBankDescription")}</p></div>
						{lockedTrack ? (
							// สายถูกกำหนดไว้กับบัญชี: แสดงสายเดียว สลับเองไม่ได้ (แอดมินเปลี่ยนให้ได้)
							<div className="flex flex-wrap items-center gap-3">{trackOptions.map((option) => <span key={option.value} className="rounded-2xl border border-transparent bg-[var(--primary)] px-6 py-4 text-sm font-semibold text-white">{option.icon} {t(option.labelKey)}</span>)}<span className="text-xs text-[var(--muted)] font-medium">{t("trackLockedHint")}</span></div>
						) : (
							<div className="flex flex-wrap gap-3">{trackOptions.map((option) => <button type="button" key={option.value} onClick={() => setTrackFilter(option.value)} aria-pressed={trackFilter === option.value} className={`rounded-2xl border px-6 py-4 text-sm font-semibold transition ${trackFilter === option.value ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>{option.icon} {t(option.labelKey)}</button>)}</div>
						)}
						<div className="flex flex-wrap gap-3"><button type="button" onClick={() => setExamFilter("all")} className={`rounded-xl border px-5 py-3 text-sm font-semibold transition ${examFilter === "all" ? "border-transparent bg-white text-[#202127]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>📗 {t("fullSets")}</button><button type="button" onClick={() => setExamFilter("รายวิชา")} className={`rounded-xl border px-5 py-3 text-sm font-semibold transition ${examFilter === "รายวิชา" ? "border-transparent bg-white text-[#202127]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>📘 {t("subjectSets")}</button><button type="button" onClick={() => setExamFilter("หัวข้อ")} className={`rounded-xl border px-5 py-3 text-sm font-semibold transition ${examFilter === "หัวข้อ" ? "border-transparent bg-white text-[#202127]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>🏷️ {t("topicSets")}</button><button type="button" onClick={() => setExamFilter("ชื่อ")} className={`rounded-xl border px-5 py-3 text-sm font-semibold transition ${examFilter === "ชื่อ" ? "border-transparent bg-white text-[#202127]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>🔤 {t("nameSets")}</button></div>
						{examFilter === "รายวิชา" ? <div>
							{trackSubjects.length === 0 ? <p className="app-panel p-6 text-center text-sm text-[var(--muted)] font-medium">{t("noSubjectSets")}</p> : <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
								{trackSubjects.map((subject) => { const accuracy = dashboard.subjects.find((item) => item.id === subject.id)?.accuracy ?? 0; return <article key={subject.id} className="app-panel flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-[var(--primary)]!">
									<div className="flex items-start justify-between gap-2"><h3 className="font-bold">📘 {subject.name}</h3><span className={`shrink-0 rounded-md px-2 py-1 text-[12px] font-bold ${accuracy < 60 ? "bg-[rgba(242,100,118,0.2)] text-[var(--danger)]" : "bg-[rgba(143,227,77,0.18)] text-[var(--success)]"}`}>{accuracy}%</span></div>
									<p className="mt-2 flex-1 text-xs leading-5 text-[var(--muted)] font-medium">{t("subjectPoolMeta", { count: subject.available })}</p>
									<button type="button" onClick={() => openSubjectPicker(subject)} className="mt-4 block w-full rounded-lg bg-(--warning) py-2.5 text-center text-xs font-bold text-[#241a0a]">{t("startSubjectSet")}</button>
								</article>; })}
							</div>}
						</div> : filteredExams.length === 0 ? <p className="app-panel p-6 text-center text-sm text-[var(--muted)] font-medium">{t("noExamSets")}</p> : <div className="grid gap-3 md:grid-cols-3">
							{filteredExams.map((exam, index) => (
								<article key={exam.id} className="app-panel group p-5 transition hover:-translate-y-0.5 hover:border-[var(--primary)]!"><div className="flex items-start justify-between"><span className="rounded-md bg-[rgba(245,170,58,0.14)] px-2 py-1 text-[12px] font-semibold text-[var(--warning)]">{exam.id === recommendedExamId ? t("recommended") : t("examSet")}</span><span className="text-2xl font-bold text-[#626373]">{String(index + 1).padStart(2, "0")}</span></div>
									<h3 className="mt-4 font-bold">{exam.title}</h3>
									  <p className="mt-2 text-xs leading-5 text-(--muted)">{t("questionCount", { count: exam.questionCount })}{exam.duration ? ` | ${t("minutes", { count: exam.duration })}` : ""}</p>
									  <p className="mt-1 text-xs font-semibold text-[var(--muted)]">{exam.myAttempts ? t("setHistory", { count: exam.myAttempts, best: Math.round(exam.myBestScore ?? 0) }) : t("notStartedYet")}</p>
									  <button type="button" onClick={() => setSelectedExam(exam)} className="mt-5 block w-full rounded-lg bg-(--warning) py-2.5 text-center text-xs font-bold text-[#241a0a]">{t("selectSet")}</button>
								</article>
							))}
						</div>}
					</section>
					</> : null}
					{overviewView ? <>
					<section className="space-y-4 pb-8">
						<div><h2 className="text-xl font-bold">🧠 {t("studyNotes")}</h2><p className="mt-1 text-sm text-[var(--muted)] font-medium">{t("studyDescription")}</p></div>
						<div className="grid gap-4 md:grid-cols-3">
							{[["abc", t("studyTitleOne"), t("studyDescriptionOne")], ["📊", t("studyTitleTwo"), t("studyDescriptionTwo")], ["📖", t("studyTitleThree"), t("studyDescriptionThree")]].map(([icon, title, description]) => (
								<article key={title} className="app-panel flex items-center gap-4 p-5 transition hover:border-[var(--primary)]!"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[rgba(102,88,232,0.22)] text-sm font-bold text-[#bdb8ff]">{icon}</span><div><h3 className="text-base font-semibold">{title}</h3><p className="mt-1 text-sm text-[var(--muted)] font-medium">{description}</p></div></article>
							))}
						</div>
					</section>
					</> : null}
				</main>
				{subjectPicker ? <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !startingSubject) setSubjectPicker(null); }} className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-[4px]">
					<div role="dialog" aria-modal="true" aria-labelledby="subject-picker-title" className="w-full max-w-[440px] rounded-[22px] border border-[var(--border)] bg-[var(--surface-raised)] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.5)] sm:p-6">
						<div className="flex items-start justify-between gap-3"><div><h2 id="subject-picker-title" className="text-base font-bold">📘 {subjectPicker.name}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("subjectPickerDescription", { count: subjectPicker.available })}</p></div><button type="button" aria-label={t("closeModal")} onClick={() => setSubjectPicker(null)} disabled={startingSubject} className="grid size-8 shrink-0 place-items-center rounded-lg text-lg text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]">×</button></div>
						<p className="mb-2 mt-5 text-xs font-semibold">{t("practiceQuestionCount")}</p>
						<div className="grid grid-cols-5 gap-2">{subjectCountOptions.map((count) => { const disabled = count > subjectPicker.available; return <button type="button" key={count} onClick={() => setSubjectCount(count)} disabled={disabled} aria-pressed={subjectCount === count} className={`rounded-lg px-2 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-30 ${subjectCount === count ? "bg-[var(--primary)] text-white" : "bg-[var(--surface)] text-[var(--muted)] font-medium hover:text-[var(--foreground)]"}`}>{count}</button>; })}</div>
						<p className="mt-3 text-[13px] text-[var(--muted)] font-medium">{t("subjectPickerNote")}</p>
						<div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4"><button type="button" onClick={() => setSubjectPicker(null)} disabled={startingSubject} className="rounded-lg px-3 py-2 text-xs text-[var(--muted)] font-medium">{t("cancel")}</button><button type="button" onClick={() => void startSubjectPractice()} disabled={startingSubject} className="rounded-lg bg-[var(--warning)] px-4 py-2.5 text-xs font-bold text-[#241a0a] disabled:cursor-wait disabled:opacity-60">{startingSubject ? t("startingPractice") : t("startPractice", { count: subjectCount })}</button></div>
					</div>
				</div> : null}
				{selectedExam ? <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedExam(null); setPracticeMode(false); } }} className="fixed inset-0 z-50 grid items-start overflow-y-auto bg-black/75 px-3 py-3 backdrop-blur-[5px] sm:place-items-center sm:px-4 sm:py-6">
					<div role="dialog" aria-modal="true" aria-labelledby="exam-modal-title" className="my-auto w-full max-w-[600px] overflow-y-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface-raised)] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.5)] sm:max-h-[calc(100dvh-3rem)] sm:p-8">
						{practiceMode ? <>
							<div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 id="exam-modal-title" className="break-words text-base font-bold leading-tight">🎯 {t("practiceMode")} – {selectedExam.title}</h2><p className="mt-2 text-xs text-[var(--muted)] font-medium">{t("practiceSubtitle")}</p></div><button type="button" aria-label={t("closeModal")} onClick={() => { setSelectedExam(null); setPracticeMode(false); }} className="grid size-8 shrink-0 place-items-center rounded-lg text-lg text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]">×</button></div>
							<div className="mt-4 space-y-1.5">{selectedExam.subjects.map((subject) => { const checked = selectedSubjects.length === 0 || selectedSubjects.includes(subject.id); const accuracy = dashboard.subjects.find((item) => item.id === subject.id)?.accuracy ?? 0; return <button type="button" key={subject.id} aria-pressed={checked} onClick={() => setSelectedSubjects((current) => current.length === 0 ? selectedExam.subjects.filter((item) => item.id !== subject.id).map((item) => item.id) : current.includes(subject.id) ? current.filter((id) => id !== subject.id) : [...current, subject.id])} className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-left text-[12px]"><span className={`grid size-4 shrink-0 place-items-center rounded-sm text-[11px] ${checked ? "bg-[var(--primary)] text-white" : "border border-[var(--border)] text-transparent"}`}>✓</span><span className="min-w-0 flex-1 truncate">{subject.name}</span><span className="text-[var(--muted)] font-medium">{subject.questionCount} {t("questionsUnit")}</span><span className={`rounded-md px-2 py-1 text-[11px] font-bold ${accuracy < 60 ? "bg-[rgba(242,100,118,0.2)] text-[var(--danger)]" : "bg-[rgba(143,227,77,0.18)] text-[var(--success)]"}`}>{accuracy}%</span></button>; })}</div>
							<div className="mt-4"><p className="mb-2 text-xs font-semibold">{t("practiceQuestionCount")}</p><div className="flex flex-wrap gap-2">{[10, 20, 30, 50, "all"].map((count) => <button type="button" key={count} onClick={() => setPracticeQuestionCount(count as number | "all")} className={`rounded-md px-3 py-2 text-[12px] font-bold ${practiceQuestionCount === count ? "bg-[var(--primary)] text-white" : "bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>{count === "all" ? t("allQuestions") : count}</button>)}</div></div>
							<div className="mt-4"><p className="mb-2 text-xs font-semibold">{t("questionOrder")}</p><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setExamOrder("random")} className={`rounded-lg border px-3 py-2 text-[12px] font-semibold ${examOrder === "random" ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>{t("randomOrder")}</button><button type="button" onClick={() => setExamOrder("subject")} className={`rounded-lg border px-3 py-2 text-[12px] font-semibold ${examOrder === "subject" ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>{t("subjectOrder")}</button></div></div>
							<div className="mt-4"><p className="mb-2 text-xs font-semibold">{t("revealAnswers")}</p><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setPracticeReveal("immediate")} className={`rounded-lg border px-3 py-2 text-[12px] font-semibold ${practiceReveal === "immediate" ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>⚡ {t("immediateReveal")}</button><button type="button" onClick={() => setPracticeReveal("end")} className={`rounded-lg border px-3 py-2 text-[12px] font-semibold ${practiceReveal === "end" ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium"}`}>📋 {t("endReveal")}</button></div></div>
							<div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4"><button type="button" onClick={() => setPracticeMode(false)} className="rounded-lg px-3 py-2 text-[12px] text-[var(--muted)] font-medium">{t("cancel")}</button><button type="button" onClick={() => void startPractice()} disabled={startingPractice} className="rounded-lg bg-[var(--warning)] px-4 py-2.5 text-[12px] font-bold text-[#241a0a] disabled:cursor-wait disabled:opacity-60">{startingPractice ? t("startingPractice") : t("startPractice", { count: practiceCount(selectedExam) })}</button></div>
			</> : <>
							{selectedExam.id === RANDOM_EXAM_ID ? (() => { const reference = referenceExamFor(randomTrack); const isPracticeChoice = randomMode === "practice"; return <>
								<div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 id="exam-modal-title" className="break-words text-xl font-bold leading-tight">{selectedExam.title}</h2><div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--muted)] font-medium"><span>📝 {isPracticeChoice ? randomPracticeCount : EXAM_BLUEPRINT_TOTAL} {t("questionsUnit")}</span><span>⏱️ {isPracticeChoice ? t("untimed") : `${reference?.duration ?? 180} ${t("minutesUnitLong")}`}</span><span>📚 {t("subjectOrderedNote")}</span></div><p className="mt-2 text-xs text-[var(--muted)] font-medium">{t("randomExamNote")}</p></div><button type="button" aria-label={t("closeModal")} onClick={() => setSelectedExam(null)} className="grid size-8 shrink-0 place-items-center rounded-lg text-lg text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]">×</button></div>
								<p className="mb-2 mt-6 text-sm font-semibold">{t("chooseTrack")}</p>
								<div className={`grid gap-2 ${trackOptions.length > 1 ? "sm:grid-cols-3" : ""}`}>{trackOptions.map((option) => { const available = Boolean(referenceExamFor(option.value)); const active = randomTrack === option.value; return <button type="button" key={option.value} onClick={() => setRandomTrack(option.value)} disabled={!available} aria-pressed={active} className={`rounded-xl border px-3 py-3 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${active ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)]"}`}>{option.icon} {t(option.labelKey)}{available ? null : <span className="mt-0.5 block text-[12px] font-normal">{t("noExamYet")}</span>}</button>; })}</div>
								<p className="mb-2 mt-5 text-sm font-semibold">{t("chooseMode")}</p>
								<div className="grid gap-2 sm:grid-cols-2">
									<button type="button" onClick={() => setRandomMode("exam")} aria-pressed={!isPracticeChoice} className={`rounded-xl border p-4 text-left transition ${!isPracticeChoice ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)]"}`}><strong className="block text-sm">🚀 {t("modeRealExam")}</strong><span className="mt-1 block text-xs leading-5">{t("modeRealExamDescription", { minutes: reference?.duration ?? 180 })}</span></button>
									<button type="button" onClick={() => setRandomMode("practice")} aria-pressed={isPracticeChoice} className={`rounded-xl border p-4 text-left transition ${isPracticeChoice ? "border-transparent bg-[var(--warning)] text-[#241a0a]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)]"}`}><strong className="block text-sm">🎯 {t("practice")}</strong><span className="mt-1 block text-xs leading-5">{t("modePracticeDescription")}</span></button>
								</div>
								{isPracticeChoice ? <><p className="mb-2 mt-5 text-sm font-semibold">{t("practiceQuestionCount")}</p><div className="grid grid-cols-5 gap-2">{RANDOM_PRACTICE_COUNTS.map((count) => <button type="button" key={count} onClick={() => setRandomPracticeCount(count)} aria-pressed={randomPracticeCount === count} className={`rounded-lg px-2 py-2 text-xs font-bold transition ${randomPracticeCount === count ? "bg-[var(--warning)] text-[#241a0a]" : "bg-[var(--surface)] text-[var(--muted)] font-medium hover:text-[var(--foreground)]"}`}>{count}</button>)}</div></> : null}
								<div className="mt-7 flex flex-col gap-2 sm:flex-row sm:gap-3"><button type="button" onClick={() => void startExam()} disabled={startingExam || !reference} className={`flex-1 rounded-xl px-3 py-3 text-center text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${isPracticeChoice ? "bg-[var(--warning)] text-[#241a0a] hover:brightness-110" : "bg-[var(--primary)] text-white hover:bg-[var(--primary-bright)]"}`}>{startingExam ? t("startingExam") : isPracticeChoice ? `🎯 ${t("startPractice", { count: randomPracticeCount })}` : `🚀 ${t("startForReal")}`}</button><button type="button" onClick={() => setSelectedExam(null)} className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)]">{t("cancel")}</button></div>
							</>; })() : <>
							<div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 id="exam-modal-title" className="break-words text-xl font-bold leading-tight">{selectedExam.title}</h2><div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--muted)] font-medium"><span>📝 {selectedExam.questionCount} {t("questionsUnit")}</span><span>⏱️ {selectedExam.duration ?? 180} {t("minutesUnitLong")}</span><span>📚 {t("subjectOrderedNote")}</span><span>🎯 {t("passingScore")}</span></div><p className="mt-2 text-xs text-[var(--muted)] font-medium">{selectedExam.myAttempts ? t("setHistory", { count: selectedExam.myAttempts, best: Math.round(selectedExam.myBestScore ?? 0) }) : t("notStartedYet")}</p></div><button type="button" aria-label={t("closeModal")} onClick={() => setSelectedExam(null)} className="grid size-8 shrink-0 place-items-center rounded-lg text-lg text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]">×</button></div>
							<div className="mt-7 flex flex-col gap-2 sm:flex-row sm:gap-3"><button type="button" onClick={() => void startExam()} disabled={startingExam} className="flex-1 rounded-xl bg-[var(--primary)] px-3 py-3 text-center text-sm font-bold text-white transition hover:bg-[var(--primary-bright)] disabled:cursor-wait disabled:opacity-60">🚀 {startingExam ? t("startingExam") : t("startForReal")}</button><button type="button" onClick={() => { setSelectedSubjects([]); setPracticeMode(true); }} className="flex-1 rounded-xl bg-[var(--warning)] px-3 py-3 text-sm font-bold text-[#241a0a] transition hover:brightness-110">🎯 {t("practice")}</button><button type="button" onClick={() => setSelectedExam(null)} className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)]">{t("cancel")}</button></div>
							</>}
			</>}
					</div>
				</div> : null}
			</div>
		</PortalGuard>
	);
}
