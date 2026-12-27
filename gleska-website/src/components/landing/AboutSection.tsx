"use client";

import React from "react";
import { Building2, Eye } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

const cardClass =
  "rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-panel p-6 sm:p-10 md:p-12 shadow-lg shadow-slate-900/5 dark:border-slate-800/80 dark:bg-slate-900/70";
const headingClass =
  "flex items-center gap-3 font-display-heading text-[1.6rem] sm:text-4xl lg:text-[2.4rem] leading-[1.1] text-[#111318] dark:text-white";
const bodyClass =
  "mt-6 sm:mt-8 max-w-4xl space-y-5 text-left text-base sm:text-[1.0625rem] leading-[1.8] text-[#2b2e34] dark:text-slate-300";

export default function AboutSection() {
  const { t } = useLanguage();

  return (
    <section id="about" className="relative px-3 py-8 sm:px-6 sm:py-16 md:py-20">
      <div className="mx-auto max-w-7xl space-y-8 sm:space-y-12">
        <article className={cardClass} aria-labelledby="about-us-heading">
          <h2 id="about-us-heading" className={headingClass}>
            <Building2 aria-hidden="true" className="h-6 w-6 shrink-0 sm:h-8 sm:w-8" strokeWidth={1.75} />
            {t("about.usTitle")}
          </h2>
          <div className={bodyClass}>
            <p>{t("about.usP1")}</p>
            <p>{t("about.usP2")}</p>
            <p>{t("about.usP3")}</p>
            <p>{t("about.usP4")}</p>
          </div>
        </article>

        <article className={cardClass} aria-labelledby="our-vision-heading">
          <h2 id="our-vision-heading" className={headingClass}>
            <Eye aria-hidden="true" className="h-6 w-6 shrink-0 sm:h-8 sm:w-8" strokeWidth={1.75} />
            {t("about.ourVisionTitle")}
          </h2>
          <div className={bodyClass}>
            <p>{t("about.ourVisionText")}</p>
          </div>
        </article>
      </div>
    </section>
  );
}
