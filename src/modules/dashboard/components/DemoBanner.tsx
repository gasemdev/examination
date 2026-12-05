"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useAuth } from "@/auth/useAuth";
import { DemoUpgradeDialog, formatDemoDate } from "@/components/layout/DemoUpgradeDialog";
import { useToast } from "@/components/ui/Toast";

/**
 * แถบแจ้งบนหน้าแรกของบัญชีทดลองชั่วคราว: วันที่จะถูกลบ และปุ่มสมัครเป็นนักเรียนจริง (เก็บผลสอบไว้)
 * กลับมาจากสมัครด้วย Google จะมี ?upgrade=sent|emailTaken แจ้งผลแล้วลบออกจาก URL
 */
export function DemoBanner() {
  const t = useTranslations("demoUpgrade");
  const locale = useLocale();
  const toast = useToast();
  const { user, fetchMe } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("upgrade");
    if (!result) return;
    if (result === "sent") {
      toast.success(t("sent"));
      void fetchMe();
    } else {
      toast.error(result === "emailTaken" ? t("emailTaken") : t("failed"));
    }
    params.delete("upgrade");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [toast, t, fetchMe]);

  if (!user?.demoExpiresAt) return null;
  const date = formatDemoDate(user.demoExpiresAt, locale);
  const pending = user.demoUpgradePending === true;

  return (
    <section className="app-panel flex flex-col gap-3 border-[var(--warning)]! p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm leading-6">🎯 {pending ? t("bannerPending", { email: user.email, date }) : t("banner", { date })}</p>
      <button type="button" onClick={() => setOpen(true)} className={`shrink-0 rounded-lg px-4 py-2.5 text-xs font-bold ${pending ? "border border-[var(--border)] text-[var(--foreground)]" : "bg-[var(--warning)] text-[#241a0a]"}`}>{pending ? t("edit") : `${t("cta")} →`}</button>
      {open && <DemoUpgradeDialog onClose={() => setOpen(false)} />}
    </section>
  );
}
