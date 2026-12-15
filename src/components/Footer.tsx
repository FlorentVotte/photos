"use client";

import Link from "next/link";
import { useLocale } from "@/lib/LocaleContext";
import s from "./revue/Collection.module.css";

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const { t } = useLocale();

  return (
    <footer className={`${s.siteFooter} border-t border-surface-border`}>
      <div className="flex w-full flex-col items-start justify-between gap-4 px-[var(--edge)] py-6 md:flex-row md:items-center">
        <p className="inline-flex min-h-11 items-center font-sans text-label uppercase text-text-muted">
          © {currentYear} Florent Votte · {t("footer", "allRightsReserved")}
        </p>
        <nav
          className="flex items-center gap-8"
          aria-label={t("footer", "legalNav")}
        >
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center font-sans text-label uppercase text-text-muted hover:text-foreground transition-colors"
          >
            {t("footer", "privacyPolicy")}
          </Link>
          <Link
            href="/legal"
            className="inline-flex min-h-11 items-center font-sans text-label uppercase text-text-muted hover:text-foreground transition-colors"
          >
            {t("footer", "legalNotice")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
