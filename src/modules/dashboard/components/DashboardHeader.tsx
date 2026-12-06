"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { MenuOutlined, CloseOutlined } from "@ant-design/icons";
import { useLocale, useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { UserMenu } from "@/components/layout/UserMenu";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/auth/useAuth";
import { homePath, isAdmin as isAdminUser } from "@/components/layout/PortalGuard";
import { pushLocationHash, useLocationHash } from "@/modules/dashboard/hooks/useLocationHash";

/** header ติดด้านบนเสมอตอนเลื่อนหน้า (ทั้งหน้านักเรียนและแอดมิน) */
export function DashboardHeader() {
  const locale = useLocale();
  const t = useTranslations("dashboard");
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const onHistory = pathname.startsWith(`/${locale}/history`);
  const onDashboard = pathname === `/${locale}`;
  const onAdmin = pathname.startsWith(`/${locale}/admin`);
  const { user } = useAuth();
  const isAdmin = isAdminUser(user);
  const home = homePath(user, locale);
  const hash = useLocationHash();

  // กดโลโก้/ลิงก์หน้าแรกขณะอยู่หน้าแรกอยู่แล้ว (เช่น /th/admin#questions หรือ /th#exams):
  // ลิงก์ปกติไม่ทำอะไร จึงล้าง hash แจ้งหน้า (แอดมินกลับแท็บภาพรวม) แล้วเลื่อนขึ้นบนสุด
  function goHome(event: MouseEvent<HTMLAnchorElement>) {
    setMenuOpen(false);
    if (pathname !== home) return;
    event.preventDefault();
    window.history.pushState(null, "", home);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // เมนูที่เป็น hash (#exams, #activity) ขณะอยู่หน้าแรก: เปลี่ยน hash เองให้หน้าสลับมุมมอง/เลื่อนไปส่วนนั้น
  // (Link ของ Next.js เปลี่ยน hash บนหน้าเดิมโดยไม่แจ้งหน้า) จากหน้าอื่นให้ Link พาไปตามปกติ
  function goSection(event: MouseEvent<HTMLAnchorElement>, section: string) {
    setMenuOpen(false);
    if (!onDashboard) return;
    event.preventDefault();
    pushLocationHash(section);
  }

  function linkClick(href: string) {
    if (href === home) return goHome;
    const section = href.split("#")[1];
    return section ? (event: MouseEvent<HTMLAnchorElement>) => goSection(event, section) : () => setMenuOpen(false);
  }

  // ลิงก์ใช้ path เต็ม จึงกดได้จากทุกหน้า (ผลสอบ เฉลย ประวัติ) ไม่ใช่แค่หน้าหลัก
  // ผู้ดูแลไม่ได้ทำข้อสอบ จึงเห็นแค่เมนูจัดการระบบ
  const links = isAdmin ? [{ href: `/${locale}/admin`, label: t("admin"), active: onAdmin }] : [
    { href: `/${locale}`, label: t("overview"), active: onDashboard && hash !== "exams" && hash !== "activity" },
    { href: `/${locale}#exams`, label: t("exams"), active: onDashboard && hash === "exams" },
    { href: `/${locale}#activity`, label: t("activity"), active: onDashboard && hash === "activity" },
    { href: `/${locale}/history`, label: t("history"), active: onHistory },
  ];

  // header ติดด้านบน: บอกความสูงผ่าน --app-header-h ให้ส่วนอื่นที่ติดด้านบน (เช่น แท็บแอดมิน) ต่อใต้ header ได้พอดี
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const update = () => document.documentElement.style.setProperty("--app-header-h", `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  // เมนูมือถือ: ปิดเมื่อกดนอกเมนูหรือกด Esc
  useEffect(() => {
    if (!menuOpen) return;
    function handlePointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  // z-40: header มี backdrop-filter ซึ่งสร้าง stacking context ของตัวเอง ต้องอยู่เหนือเนื้อหาหน้า เมนูมือถือจึงไม่ถูกบัง
  return (
    <header ref={headerRef} className="app-header sticky top-0 z-40">
      <div className="mx-auto flex w-full max-w-[1225px] items-center justify-between gap-3 px-5 py-4 md:px-8">
        <BrandMark href={home} onClick={goHome} />
        <nav className="hidden items-center gap-7 whitespace-nowrap text-sm text-[var(--muted)] font-medium lg:flex">
          {links.map((link) => <Link key={link.href} href={link.href} onClick={linkClick(link.href)} aria-current={link.active ? "page" : undefined} className={link.active ? "text-white" : "transition-colors hover:text-[var(--foreground)]"}>{link.label}</Link>)}
        </nav>
        <div className="flex items-center gap-2 lg:gap-3">
          {/* จอเล็ก: ภาษาและธีมย้ายไปอยู่ในเมนู เพื่อไม่ให้ header ล้นจอ */}
          <div className="hidden items-center gap-3 lg:flex"><LanguageSwitcher /><ThemeToggle /></div>
          <UserMenu />
          {/* ปุ่มเปิดเมนูหัวข้อ (จอเล็กกว่า 1024px) */}
          <div ref={menuRef} className="lg:hidden">
            <button type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-controls="mobile-nav" aria-label={menuOpen ? t("closeMenu") : t("openMenu")} className="grid size-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-white">
              {menuOpen ? <CloseOutlined /> : <MenuOutlined />}
            </button>
            {menuOpen ? <nav id="mobile-nav" className="absolute inset-x-0 top-full z-40 border-b border-[var(--border)] bg-[var(--surface-raised)] px-5 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
              <div className="flex items-center justify-end gap-3 border-b border-[var(--border)] px-3 pb-3 pt-2"><LanguageSwitcher /><ThemeToggle /></div>
              {links.map((link) => <Link key={link.href} href={link.href} onClick={linkClick(link.href)} aria-current={link.active ? "page" : undefined} className={`block rounded-lg px-3 py-3 text-sm font-semibold ${link.active ? "bg-[rgba(102,88,232,0.18)] text-white" : "text-[var(--muted)] font-medium hover:bg-[var(--surface)] hover:text-[var(--foreground)]"}`}>{link.label}</Link>)}
            </nav> : null}
          </div>
        </div>
      </div>
    </header>
  );
}
