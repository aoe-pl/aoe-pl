import type { ReactNode } from "react";

export interface LegalSection {
  title: string;
  body: string;
}

interface LegalPageProps {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
  children?: ReactNode;
}

export function LegalPage({
  title,
  updated,
  intro,
  sections,
  children,
}: LegalPageProps) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-28 pb-16">
      <article className="panel">
        <h1 className="text-foreground text-3xl font-bold text-balance drop-shadow-lg sm:text-4xl">
          {title}
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">{updated}</p>
        <p className="text-foreground/80 mt-6 text-sm leading-relaxed whitespace-pre-line">
          {intro}
        </p>

        <div className="mt-8 space-y-6">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-accent mb-2 text-lg font-bold">
                {section.title}
              </h2>
              <p className="text-foreground/80 text-sm leading-relaxed whitespace-pre-line">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        {children}
      </article>
    </div>
  );
}
