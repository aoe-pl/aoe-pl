import { LegalPage, type LegalSection } from "@/components/legal/legal-page";
import { env } from "@/env";
import { getTranslations } from "next-intl/server";

const sectionIds = [
  "controller",
  "data",
  "purposes",
  "legal_basis",
  "public_information",
  "third_parties",
  "access",
  "cookies",
  "retention",
  "rights",
  "deletion",
  "changes",
  "contact",
] as const;

export async function generateMetadata() {
  const t = await getTranslations("legal.privacy");
  return { title: `${t("title")} | AoE2 Poland` };
}

export default async function PrivacyPage() {
  const t = await getTranslations("legal.privacy");
  const rawSections = t.raw("sections") as Record<string, LegalSection>;
  const contact = env.PRIVACY_CONTACT_EMAIL ?? t("contact_fallback");
  const sections = sectionIds.flatMap((id) => {
    const section = rawSections[id];
    if (!section) return [];
    return [
      {
        ...section,
        body: section.body.replaceAll("{contact}", contact),
      },
    ];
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
