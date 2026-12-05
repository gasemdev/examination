import { LegalPage, legalTitle } from "@/modules/legal/LegalPage";

type Props = { params: Promise<{ lang: string }> };

export default async function PrivacyPage({ params }: Props) {
  const { lang } = await params;
  return <LegalPage locale={lang} kind="privacy" />;
}

export async function generateMetadata({ params }: Props) {
  const { lang } = await params;
  return { title: `${await legalTitle(lang, "privacy")} | Examio` };
}
