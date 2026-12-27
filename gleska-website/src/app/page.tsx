"use client";

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/landing/Navbar';
import SiteFooter from '@/components/landing/SiteFooter';
import GetHiredSection from '@/components/landing/GetHiredSection';
import ServicesSection from '@/components/landing/ServicesSection';
import AboutSection from '@/components/landing/AboutSection';
import ContactUsSection from '@/components/landing/ContactUsSection';
import { useAuth } from '@/context/AuthContext';

export default function LandingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const isEmployer = user?.role === "EMPLOYER";

  return (
    <div className="relative min-h-screen overflow-x-clip bg-site font-sans text-slate-900 selection:bg-indigo-500 selection:text-white dark:bg-slate-950 dark:text-slate-100">

      {/* FLOATING PILL NAV */}
      <Navbar />

      {/* 1. SERVICES SECTION (Business & Industrial AI Agents + Company Deployment) */}
      <ServicesSection />

      {/* Remaining sections shown to logged-out visitors and non-employers */}
      {!isEmployer && (
        <>
          {/* 2. GET HIRED / JOIN AS WORKING PARTNER SECTION */}
          <GetHiredSection />

          {/* 3. CONTACT US SECTION */}
          <ContactUsSection />

          {/* 4. ABOUT SECTION */}
          <AboutSection />

          {/* FOOTER */}
          <SiteFooter />
        </>
      )}
    </div>
  );
}
