"use client";

import React from "react";
import Navbar from "@/components/landing/Navbar";
import SiteFooter from "@/components/landing/SiteFooter";
import ContactUsSection from "@/components/landing/ContactUsSection";

export default function ContactPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-site font-sans text-slate-900 selection:bg-indigo-500 selection:text-white dark:bg-slate-950 dark:text-slate-100">
      {/* ── NAV ── */}
      <Navbar />

      {/* ── SHARED CONTACT US SECTION (Cards + Form + FAQs) ── */}
      <ContactUsSection showHeader={false} />

      {/* ── FOOTER ── */}
      <SiteFooter />
    </div>
  );
}