import { DiscordIcon } from "@/components/icons";
import { env } from "@/env";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

export async function Footer() {
  const t = await getTranslations("footer");
  const year = new Date().getFullYear();

  return (
    <div className="mt-auto pt-16">
      <footer className="border-primary/20 border-t bg-black/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-md">
            <p className="text-muted-foreground text-sm">{t("description")}</p>

            <p className="text-muted-foreground/70 mt-3 text-xs leading-relaxed">
              {t("disclaimer")}
            </p>
          </div>

          <nav
            aria-label={t("legal")}
            className="shrink-0"
          >
            <h2 className="text-accent mb-3 text-sm font-bold tracking-wide uppercase">
              {t("legal")}
            </h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/privacy"
                  className="text-muted-foreground hover:text-accent transition-colors"
                >
                  {t("privacy")}
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-muted-foreground hover:text-accent transition-colors"
                >
                  {t("terms")}
                </Link>
              </li>
              <li>
                {env.DISCORD_INVITE_URL ? (
                  <a
                    href={env.DISCORD_INVITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-accent inline-flex items-center gap-1.5 transition-colors"
                  >
                    <DiscordIcon className="size-4" />
                    {t("contact")}
                  </a>
                ) : (
                  <span className="text-muted-foreground/70">
                    {t("contact_fallback")}
                  </span>
                )}
              </li>
            </ul>
          </nav>
        </div>

        <div className="border-primary/10 text-muted-foreground/70 mx-auto max-w-6xl border-t px-4 py-5 text-xs">
          <p>{t("copyright", { year })}</p>
        </div>
      </footer>
    </div>
  );
}
