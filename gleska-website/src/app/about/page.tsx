"use client";

import React from "react";
import Navbar from "@/components/landing/Navbar";
import SiteFooter from "@/components/landing/SiteFooter";
import AboutSection from "@/components/landing/AboutSection";

export default function AboutPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-site font-sans text-slate-900 selection:bg-indigo-500 selection:text-white dark:bg-slate-950 dark:text-slate-100">
      {/* ── NAV ── */}
      <Navbar />

      {/* ── ABOUT SECTION ── */}
      <AboutSection />

      {/* ── FOOTER ── */}
      <SiteFooter />
    </div>
  );
}
