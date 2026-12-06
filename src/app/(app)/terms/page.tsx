import { LegalPage, type LegalSection } from "@/components/legal/legal-page";
import { getTranslations } from "next-intl/server";

const sectionIds = [
  "unofficial",
  "accounts",
  "use",
  "content",
  "tournaments",
  "third_party",
  "availability",
  "liability",
  "termination",
  "law",
  "contact",
] as const;

export async function generateMetadata() {
  const t = await getTranslations("legal.terms");
  return { title: `${t("title")} | AoE2 Poland` };
}

export default async function TermsPage() {
  const t = await getTranslations("legal.terms");
  const rawSections = t.raw("sections") as Record<string, LegalSection>;
  const sections = sectionIds.flatMap((id) => {
    const section = rawSections[id];
    return section ? [section] : [];
  });

  return (
    <LegalPage
      title={t("title")}
      updated={t("updated")}
      intro={t("intro")}
      sections={sections}
    />
  );
}
