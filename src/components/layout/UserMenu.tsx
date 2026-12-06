"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { KeyOutlined } from "@ant-design/icons";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/auth/useAuth";
import { PasswordDialog } from "@/components/layout/PasswordDialog";
import { DemoUpgradeDialog } from "@/components/layout/DemoUpgradeDialog";
import { localizedName } from "@/lib/display-name";

function getLoginPath(pathname: string) {
  const locale = pathname.match(/^\/(th|en)(?=\/|$)/)?.[1];
  return locale ? `/${locale}/login` : "/login";
}

export function UserMenu() {
  const { user, loading, logout } = useAuth();
  const t = useTranslations("common");
  const tUpgrade = useTranslations("demoUpgrade");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  if (!user) return null;

  async function handleLogout() {
    if (loggingOut || loading) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      const loginPath = getLoginPath(pathname);
      router.replace(loginPath);
      router.refresh();
      window.history.replaceState(null, "", loginPath);
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-xs font-semibold text-white">{localizedName(user, locale) ?? user.email}</p>
        {/* บัญชีทดลองที่ยังไม่ขอสมัครมีแค่อีเมลชั่วคราว (.invalid) ไม่ต้องแสดง */}
        {user.demoExpiresAt && !user.demoUpgradePending ? null : <p className="text-[12px] text-[var(--muted)] font-medium">{user.email}</p>}
        {/* บัญชีทดลองไม่มีเมนูรหัสผ่าน แต่บัญชีทดลองชั่วคราวสมัครเป็นนักเรียนจริงได้ */}
        {user.isDemo ? <p className="text-[12px] font-semibold text-[var(--warning)]">{t("demoAccount")}{user.demoExpiresAt ? <> · <button type="button" onClick={() => setUpgradeOpen(true)} className="text-[var(--primary-bright)] hover:underline">{tUpgrade("cta")}</button></> : null}</p> : <button type="button" onClick={() => setPasswordOpen(true)} className="text-[12px] font-semibold text-[var(--primary-bright)] hover:underline">{user.hasPassword === false ? t("setPassword") : t("changePassword")}</button>}
      </div>
      {/* จอเล็กซ่อนชื่อ/อีเมล จึงมีปุ่มไอคอนสำหรับเปิดหน้าต่างรหัสผ่านแทน */}
      {!user.isDemo && <button type="button" onClick={() => setPasswordOpen(true)} aria-label={user.hasPassword === false ? t("setPassword") : t("changePassword")} title={user.hasPassword === false ? t("setPassword") : t("changePassword")} className="grid size-9 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-white sm:hidden"><KeyOutlined /></button>}
      {passwordOpen && <PasswordDialog onClose={() => setPasswordOpen(false)} />}
      {upgradeOpen && <DemoUpgradeDialog onClose={() => setUpgradeOpen(false)} />}
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut || loading}
        className="whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold sm:px-4 text-white transition hover:border-[var(--primary-bright)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loggingOut ? t("loggingOut") : t("logout")}
      </button>
    </div>
  );
}
