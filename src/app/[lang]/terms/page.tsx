import { LegalPage, legalTitle } from "@/modules/legal/LegalPage";

type Props = { params: Promise<{ lang: string }> };

export default async function TermsPage({ params }: Props) {
  const { lang } = await params;
  return <LegalPage locale={lang} kind="terms" />;
}

export async function generateMetadata({ params }: Props) {
  const { lang } = await params;
  return { title: `${await legalTitle(lang, "terms")} | Examio` };
}
