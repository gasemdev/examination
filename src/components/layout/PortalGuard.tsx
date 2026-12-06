"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { useAuth } from "@/auth/useAuth";
import type { AuthUser } from "@/auth/types";
import { PageLoadingState } from "@/components/ui/PageState";

function getLoginPath(pathname: string) {
  const locale = pathname.match(/^\/(th|en)(?=\/|$)/)?.[1];
  return locale ? `/${locale}/login` : "/login";
}

export const isAdmin = (user: AuthUser | null) => !!user?.roles.includes("ADMIN");

/** หน้าแรกของผู้ใช้แต่ละ role: ผู้ดูแลไปหน้าจัดการระบบ นักเรียนไปแดชบอร์ด */
export const homePath = (user: AuthUser | null, locale: string) => (isAdmin(user) ? `/${locale}/admin` : `/${locale}`);

/**
 * adminOnly: หน้าของผู้ดูแล (นักเรียนถูกส่งกลับแดชบอร์ด)
 * ไม่ใส่: หน้าของนักเรียน (ผู้ดูแลไม่ได้ทำข้อสอบ ถูกส่งไปหน้าจัดการระบบ)
 */
export function PortalGuard({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, initialized } = useAuth();
  const t = useTranslations("common");
  const pathname = usePathname();
  const forbidden = !!user && adminOnly !== isAdmin(user);

  useEffect(() => {
    if (initialized && !user) {
      const loginPath = getLoginPath(pathname);
      // หน้าแรก (/, /th, /en) ไปหน้า landing ไม่ใส่ next (มี next หน้า login จะเปิดฟอร์มทันที)
      const target = pathname === "/" || pathname === loginPath.replace(/\/login$/, "")
        ? loginPath
        : `${loginPath}?next=${encodeURIComponent(pathname)}`;
      window.location.replace(target);
    }
  }, [initialized, pathname, user]);

  useEffect(() => {
    if (forbidden) window.location.replace(homePath(user, getLoginPath(pathname).match(/^\/(th|en)/)?.[1] ?? "th"));
  }, [forbidden, pathname, user]);

  if (!initialized || !user || forbidden) {
    return <PageLoadingState>{t("checkingSession")}</PageLoadingState>;
  }

  return children;
}
