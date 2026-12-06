import { Suspense } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BrandMark } from "@/components/ui/BrandMark";

export type LegalKind = "privacy" | "terms";

type LegalSection = { heading: string; items: string[] };

/** อีเมลติดต่อเรื่องข้อมูลส่วนบุคคล ตั้งใน .env (CONTACT_EMAIL) ไม่ตั้ง = ให้ติดต่อผู้ดูแลระบบ */
function contactEmail() {
  return process.env.CONTACT_EMAIL?.trim() || null;
}

export async function legalTitle(locale: string, kind: LegalKind) {
  const t = await getTranslations({ locale, namespace: "legal" });
  return t(kind === "privacy" ? "privacyTitle" : "termsTitle");
}

/** หน้านโยบายความเป็นส่วนตัว / เงื่อนไขการใช้งาน (เปิดได้โดยไม่ต้องเข้าสู่ระบบ ใช้เป็นลิงก์ในหน้า Branding ของ Google) */
export async function LegalPage({ locale, kind }: { locale: string; kind: LegalKind }) {
  const t = await getTranslations({ locale, namespace: "legal" });
  const sections = t.raw(kind === "privacy" ? "privacySections" : "termsSections") as LegalSection[];
  const email = contactEmail();
  const other: LegalKind = kind === "privacy" ? "terms" : "privacy";

  return (
    <main className="app-shell min-h-screen px-5 py-6 md:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between gap-3">
          <BrandMark href={`/${locale}/login`} />
          <div className="flex items-center gap-2">
            {/* LanguageSwitcher อ่าน query string จึงต้องอยู่ใน Suspense */}
            <Suspense fallback={null}><LanguageSwitcher /></Suspense>
            <ThemeToggle />
          </div>
        </header>

        <article className="app-panel mt-6 p-6 md:p-10">
          <h1 className="text-2xl font-bold text-[var(--foreground)] md:text-3xl">{t(kind === "privacy" ? "privacyTitle" : "termsTitle")}</h1>
          <p className="mt-2 text-xs text-[var(--muted)] font-medium">{t("updated")}</p>
          <p className="mt-6 text-sm leading-7 text-[var(--foreground)]">{t(kind === "privacy" ? "privacyIntro" : "termsIntro")}</p>

          {sections.map((section, index) => (
            <section key={section.heading} className="mt-8">
              <h2 className="text-base font-bold text-[var(--foreground)]">{index + 1}. {section.heading}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-[var(--muted)] font-medium">
                {section.items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          ))}

          <section className="mt-8 border-t border-[var(--border)] pt-6">
            <h2 className="text-base font-bold text-[var(--foreground)]">{t("contactTitle")}</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--muted)] font-medium">
              {email ? t.rich("contactEmail", { email, link: (chunks) => <a href={`mailto:${email}`} className="text-[var(--primary-bright)] hover:underline">{chunks}</a> }) : t("contactFallback")}
            </p>
          </section>
        </article>

        <nav className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-[var(--muted)]">
          <Link href={`/${locale}/login`} className="transition hover:text-[var(--foreground)]">{t("back")}</Link>
          <Link href={`/${locale}/${other}`} className="transition hover:text-[var(--foreground)]">{t(other === "privacy" ? "privacyTitle" : "termsTitle")}</Link>
        </nav>
      </div>
    </main>
  );
}
