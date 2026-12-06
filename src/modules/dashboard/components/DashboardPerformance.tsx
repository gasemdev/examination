"use client";

import { useTranslations } from "next-intl";

import type { DashboardData } from "@/modules/dashboard/types/dashboard.types";
import { blueprintRank } from "@/lib/exam-blueprint";

const CENTER_X = 170;
const CENTER_Y = 128;
const RADIUS = 92;

export function DashboardPerformance({ accuracy, subjects }: { accuracy: number; subjects: DashboardData["subjects"] }) {
  const t = useTranslations("dashboard");
  const strongestSubjects = [...subjects].sort((a, b) => b.accuracy - a.accuracy).slice(0, 5);
  // ทุกวิชาเรียงตามโครงสร้างข้อสอบ ใช้วาดเรดาร์
  const radarSubjects = [...subjects].sort((a, b) => blueprintRank(a.name) - blueprintRank(b.name));
  // ตำแหน่งจุดบนแกนที่ index ที่ค่า value (0–100) เริ่มจากด้านบน ตามเข็มนาฬิกา
  const point = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / Math.max(radarSubjects.length, 1) - Math.PI / 2;
    const radius = (RADIUS * Math.min(Math.max(value, 0), 122)) / 100;
    return `${(CENTER_X + radius * Math.cos(angle)).toFixed(1)},${(CENTER_Y + radius * Math.sin(angle)).toFixed(1)}`;
  };

  return (
    <section className="app-panel p-6 md:p-7">
      <div className="mb-6 flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary-bright)]">Your performance</p><h2 className="mt-1 text-xl font-bold">{t("performance")}</h2></div></div>
      <div className="grid gap-7 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
        {/* เรดาร์ความแม่นยำรายวิชา: แต่ละแกน = 1 วิชา ปลายแกน = 100% */}
        <div className="relative mx-auto w-full max-w-[380px]">
          <svg viewBox="0 0 340 256" className="w-full" role="img" aria-label={`${t("performance")}: ${radarSubjects.map((subject) => `${subject.name} ${subject.accuracy}%`).join(", ")}`}>
            {[25, 50, 75, 100].map((ring) => (
              <polygon key={ring} points={radarSubjects.map((_, index) => point(index, ring)).join(" ")} fill="none" stroke="var(--border)" strokeWidth={1} />
            ))}
            {radarSubjects.map((_, index) => <line key={index} x1={CENTER_X} y1={CENTER_Y} x2={point(index, 100).split(",")[0]} y2={point(index, 100).split(",")[1]} stroke="var(--border)" strokeWidth={1} />)}
            {radarSubjects.length >= 3 ? <polygon points={radarSubjects.map((subject, index) => point(index, subject.accuracy)).join(" ")} fill="rgba(102,88,232,0.22)" stroke="var(--primary-bright)" strokeWidth={2} strokeLinejoin="round" /> : null}
            {radarSubjects.map((subject, index) => {
              const [x, y] = point(index, subject.accuracy).split(",").map(Number);
              const [lx, ly] = point(index, 114).split(",").map(Number);
              return (
                <g key={subject.id}>
                  <circle cx={x} cy={y} r={4} fill="var(--primary-bright)" stroke="var(--surface)" strokeWidth={2}><title>{`${subject.name} ${subject.accuracy}%`}</title></circle>
                  <text x={lx} y={ly} textAnchor={lx < CENTER_X - 4 ? "end" : lx > CENTER_X + 4 ? "start" : "middle"} dominantBaseline="middle" fontSize={10} fill="var(--muted)">{subject.name} <tspan fontWeight={700} fill="var(--foreground)">{subject.accuracy}%</tspan></text>
                </g>
              );
            })}
            {/* ป้ายวงระดับ 50% / 100% บนแกนแรก */}
            {[50, 100].map((ring) => { const [x, y] = point(0, ring).split(",").map(Number); return <text key={ring} x={x + 4} y={y} dominantBaseline="middle" fontSize={8} fill="var(--muted)">{ring}%</text>; })}
          </svg>
          <p className="mt-1 text-center text-xs text-[var(--muted)] font-medium">{t("overallAverage")} <strong className="text-base text-[var(--foreground)]">{accuracy}%</strong></p>
        </div>
        <div className="space-y-4">{strongestSubjects.map((subject) => <div key={subject.id}><div className="mb-1.5 flex justify-between text-xs"><span>{subject.name}</span><span className="text-[var(--muted)] font-medium">{subject.accuracy}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--tile-background)]"><div className={`h-full rounded-full ${subject.accuracy >= 75 ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`} style={{ width: `${subject.accuracy}%` }} /></div></div>)}</div>
      </div>
    </section>
  );
}
