"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";
import { DEFAULT_GAMIFICATION, MISSION_KEYS, missionRounds, PERCENT_MISSIONS, RANK_KEYS, type GamificationConfig, type MissionKey } from "@/lib/gamification-config";
import { ghostButton, inputClass, primaryButton, sendAdmin, useAdminData } from "@/modules/admin/admin-ui";

type RoundField = "minQuestions" | "passPercent" | "passBonus" | "excellentPercent" | "excellentBonus";
const ROUND_FIELDS: RoundField[] = ["minQuestions", "passPercent", "passBonus", "excellentPercent", "excellentBonus"];

const missionUnit = (key: MissionKey) => (PERCENT_MISSIONS.includes(key) ? "unitPercent" : key === "daily" ? "unitDays" : key === "frequent" ? "unitRounds" : "unitQuestions");
/** ช่องตัวเลข: ว่างไว้ระหว่างพิมพ์ได้ (เก็บเป็น NaN) ตอนบันทึกเซิร์ฟเวอร์ตรวจอีกรอบ */
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
const show = (value: number) => (Number.isNaN(value) ? "" : String(value));

/** ตั้งค่าแต้มต่อรอบ ภารกิจประจำสัปดาห์ (เปิด/ปิด เป้า โบนัส) และแต้มขั้นต่ำของแต่ละยศ */
export function GamificationSettings({ onSaved }: { onSaved?: () => void }) {
  const t = useTranslations("admin.activity");
  const tAdmin = useTranslations("admin");
  const ta = useTranslations("activity");
  const toast = useToast();
  const { data, reload } = useAdminData<GamificationConfig>("gamification");
  const [draft, setDraft] = useState<GamificationConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const config = draft ?? data;

  const edit = (change: (current: GamificationConfig) => GamificationConfig) => setDraft((current) => change(current ?? data!));
  const setMission = (key: MissionKey, patch: Partial<GamificationConfig["missions"][MissionKey]>) =>
    edit((current) => ({ ...current, missions: { ...current.missions, [key]: { ...current.missions[key], ...patch } } }));

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      await sendAdmin("PATCH", "gamification", draft);
      toast.success(t("gameSaved"));
      setDraft(null);
      reload();
      onSaved?.();
    } catch (reason) {
      toast.error((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    if (window.confirm(t("gameResetConfirm"))) setDraft(structuredClone(DEFAULT_GAMIFICATION));
  }

  // no-spin: ซ่อนลูกศรขึ้นลงของช่องตัวเลข ไม่งั้นกินที่จนเห็นตัวเลขไม่ครบ (เช่น 1000)
  const numberInput = "no-spin w-full min-w-0 text-center tabular-nums";

  return (
    <section className="app-panel space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">⚙️ {t("gameTitle")}</h2>
          <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("gameHint")}</p>
        </div>
        <div className="flex items-center gap-2">
          {draft ? <span className="text-xs text-[var(--warning)]">{t("gameDirty")}</span> : null}
          <button type="button" className={ghostButton} disabled={!config || saving} onClick={reset}>{t("gameReset")}</button>
          {draft ? <button type="button" className={ghostButton} disabled={saving} onClick={() => setDraft(null)}>{tAdmin("cancel")}</button> : null}
          <button type="button" className={primaryButton} disabled={!draft || saving} onClick={() => void save()}>{saving ? tAdmin("saving") : tAdmin("save")}</button>
        </div>
      </div>

      {!config ? <p className="text-sm text-[var(--muted)] font-medium">{tAdmin("loading")}</p> : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr_1fr]">
          <div>
            <h3 className="mb-3 text-sm font-bold">🎯 {t("roundTitle")}</h3>
            <div className="space-y-2.5">
              {ROUND_FIELDS.map((field) => (
                <label key={field} className="grid grid-cols-[1fr_5.5rem] items-center gap-3 text-xs">
                  <span>{t(field)}</span>
                  <input type="number" min={0} className={`${inputClass} ${numberInput}`} value={show(config[field])} onChange={(event) => edit((current) => ({ ...current, [field]: toNumber(event.target.value) }))} />
                </label>
              ))}
              <p className="text-[13px] text-[var(--muted)] font-medium">💡 {t("roundNote")}</p>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold">🏅 {t("missionTitle")}</h3>
            <div className="space-y-2">
              <div className="grid grid-cols-[2rem_1fr_4rem_6rem_5rem] gap-2 text-[13px] font-semibold text-[var(--muted)]">
                <span>{t("missionEnabled")}</span><span /><span className="text-center" title={t("missionRoundsHint")}>{t("missionRounds")}</span><span className="text-center">{t("missionTarget")}</span><span className="text-center">{t("missionBonus")}</span>
              </div>
              {MISSION_KEYS.map((key) => {
                const mission = config.missions[key];
                return (
                  <div key={key} className={`grid grid-cols-[2rem_1fr_4rem_6rem_5rem] items-center gap-2 text-xs ${mission.enabled ? "" : "opacity-50"}`}>
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" aria-label={`${t("missionEnabled")} ${ta(`missionNames.${key}`)}`} checked={mission.enabled} onChange={(event) => setMission(key, { enabled: event.target.checked })} />
                    <span className="min-w-0 truncate">{ta(`missionIcons.${key}`)} {ta(`missionNames.${key}`)}</span>
                    {PERCENT_MISSIONS.includes(key) ? (
                      <input type="number" min={1} aria-label={`${t("missionRounds")} ${ta(`missionNames.${key}`)}`} title={t("missionRoundsHint")} className={`${inputClass} ${numberInput}`} value={show(mission.rounds ?? missionRounds(config, key))} disabled={!mission.enabled} onChange={(event) => setMission(key, { rounds: toNumber(event.target.value) })} />
                    ) : <span className="text-center text-[var(--muted)] font-medium">—</span>}
                    <div className="relative">
                      <input type="number" min={1} aria-label={`${t("missionTarget")} ${ta(`missionNames.${key}`)}`} className={`${inputClass} ${numberInput} pl-2 pr-9`} value={show(mission.target)} disabled={!mission.enabled} onChange={(event) => setMission(key, { target: toNumber(event.target.value) })} />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[var(--muted)] font-medium">{t(missionUnit(key))}</span>
                    </div>
                    <input type="number" min={0} aria-label={`${t("missionBonus")} ${ta(`missionNames.${key}`)}`} className={`${inputClass} ${numberInput}`} value={show(mission.bonus)} disabled={!mission.enabled} onChange={(event) => setMission(key, { bonus: toNumber(event.target.value) })} />
                  </div>
                );
              })}
              <p className="pt-1 text-[13px] text-[var(--muted)] font-medium">💡 {t("missionRoundsHint")}</p>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold">🎖️ {t("rankTitle")}</h3>
            <div className="space-y-1.5">
              {RANK_KEYS.map((key, index) => (
                <label key={key} className="grid grid-cols-[1fr_6.5rem] items-center gap-3 text-xs">
                  <span className="truncate"><span className="text-[var(--muted)] font-medium">Lv.{index + 1}</span> {ta(`ranks.${key}`)}</span>
                  <input
                    type="number" min={0} aria-label={`${t("rankMin")} ${ta(`ranks.${key}`)}`} className={`${inputClass} ${numberInput}`}
                    value={show(config.rankPoints[index])} disabled={index === 0}
                    onChange={(event) => edit((current) => ({ ...current, rankPoints: current.rankPoints.map((points, i) => (i === index ? toNumber(event.target.value) : points)) }))}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
