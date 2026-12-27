"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User, LogOut, ArrowLeft, Menu, X } from "lucide-react";
import LanguageSelector from "@/components/landing/LanguageSelector";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

const BRAND_SUBTITLE = "GLESKA PRIVATE LIMITED";

export default function Navbar({
  rightAction,
}: {
  rightAction?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, logout, isLoggingOut } = useAuth();
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [currentQuery, setCurrentQuery] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Track client search params safely
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentQuery(window.location.search);
    }
  }, [pathname]);

  // Auto-close mobile menu on route change
  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Handle Escape key and outside clicks to close mobile menu
  React.useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [mobileMenuOpen]);

  // Unified single source of truth for navigation links across public and auth, desktop and mobile
  const navLinks = [
    { href: "/", label: t('nav.home') || "Home", active: pathname === "/" },
    { href: "/about", label: t('nav.about') || "About", active: pathname === "/about" },
    { href: "/#services", label: t('nav.services') || "Services", active: false },
    { href: "/get-hired", label: t('nav.getHired') || "Get Hired", active: pathname === "/get-hired" },
    { href: "/contact", label: t('nav.contact') || "Contact", active: pathname === "/contact" },
    { href: "/terms", label: t('nav.terms') || "Terms", active: pathname === "/terms" },
  ];

  const contextualActionClass = (isMobile: boolean, tone: "default" | "danger" = "default") =>
    `inline-flex ${isMobile ? "min-h-10 w-full" : "min-h-9"} items-center justify-center gap-1.5 rounded-full border ${
      tone === "danger"
        ? "border-slate-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 dark:hover:border-rose-500 dark:hover:bg-rose-950/30"
        : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-400"
    } px-3.5 py-1.5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900`;

  // Unified contextual right-side action rendering
  const renderContextualAction = (isMobile = false) => {
    // 1. Explicit rightAction (e.g. Admin Login "Back to home")
    if (rightAction) {
      return rightAction;
    }

    // 2. Authenticated user (Public or Auth page): Logout
    if (user) {
      if (isMobile) {
        return (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              void logout();
            }}
            disabled={isLoggingOut}
            className={contextualActionClass(true, "danger")}
          >
            <LogOut size={15} />
            <span>{t('nav.logout') || "Logout"}</span>
          </button>
        );
      }

      return (
        <button
          type="button"
          onClick={() => void logout()}
          disabled={isLoggingOut}
          className={contextualActionClass(false, "danger")}
          title={t('nav.logout') || "Logout"}
        >
          <LogOut size={15} />
          <span className="whitespace-nowrap">{t('nav.logout') || "Logout"}</span>
        </button>
      );
    }

    // 3. Unauthenticated on Password Reset / Forgot Password
    if (pathname === "/auth/forgot-password" || pathname === "/auth/reset-password") {
      return (
        <Link
          href="/auth/signin"
          onClick={() => {
            setCurrentQuery("");
            if (isMobile) setMobileMenuOpen(false);
          }}
          className={contextualActionClass(isMobile)}
        >
          <ArrowLeft size={14} />
          <span>{t('shared.returnToSignIn') || "Back to Sign In"}</span>
        </Link>
      );
    }

    // Account switching stays in the auth page content, not in the navbar.
    if (pathname === "/auth/signin") {
      const isSignupSelection = currentQuery.includes("mode=signup");
      if (isSignupSelection) {
        return (
          <Link
            href="/auth/signin"
            onClick={() => {
              setCurrentQuery("");
              if (isMobile) setMobileMenuOpen(false);
            }}
            className={`${contextualActionClass(isMobile)} ${!isMobile ? "h-9 w-9 p-0 sm:w-auto sm:px-3.5 sm:py-1.5" : ""}`}
            aria-label={t('nav.signIn') || "Sign In"}
            title={t('nav.signIn') || "Sign In"}
          >
            <User className="h-5 w-5 sm:h-3.5 sm:w-3.5 shrink-0" size={20} />
            <span className={isMobile ? "" : "hidden sm:inline"}>{t('nav.signIn') || "Sign In"}</span>
          </Link>
        );
      }
      return null;
    }

    // Worker and Employer signup actions stay in their auth forms.
    if (pathname === "/worker/auth" || pathname === "/employer/auth") {
      const isSignup = currentQuery.includes("mode=signup");
      if (isSignup) {
        return (
          <Link
            href="/auth/signin"
            onClick={() => isMobile && setMobileMenuOpen(false)}
            className={`${contextualActionClass(isMobile)} ${!isMobile ? "h-9 w-9 p-0 sm:w-auto sm:px-3.5 sm:py-1.5" : ""}`}
            aria-label={t('nav.signIn') || "Sign In"}
            title={t('nav.signIn') || "Sign In"}
          >
            <User className="h-5 w-5 sm:h-3.5 sm:w-3.5 shrink-0" size={20} />
            <span className={isMobile ? "" : "hidden sm:inline"}>{t('nav.signIn') || "Sign In"}</span>
          </Link>
        );
      }
      return null;
    }

    // 6. Default (Public pages: /, /about, /contact, /get-hired, /terms) -> "Sign In"
    return (
      <Link
        href="/auth/signin"
        onClick={() => isMobile && setMobileMenuOpen(false)}
        className={`${contextualActionClass(isMobile)} ${
          pathname === "/auth/signin" ? "border-indigo-500 text-indigo-600 dark:border-indigo-500 dark:text-indigo-400" : ""
        } ${!isMobile ? "h-9 w-9 p-0 sm:w-auto sm:px-3.5 sm:py-1.5" : ""}`}
        aria-label={t('nav.signIn') || "Sign In"}
        title={t('nav.signIn') || "Sign In"}
      >
        <User className="h-5 w-5 sm:h-3.5 sm:w-3.5 shrink-0" size={20} />
        <span className={isMobile ? "" : "hidden sm:inline"}>{t('nav.signIn') || "Sign In"}</span>
      </Link>
    );
  };

  // Shared desktop navigation links
  const desktopNavLinksMarkup = (
    <div className="hidden items-center gap-6 lg:gap-8 text-sm lg:text-base font-bold tracking-wide text-slate-700 md:flex dark:text-slate-200">
      {navLinks.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={`transition-all hover:text-indigo-600 dark:hover:text-indigo-400 ${
            link.active ? "text-indigo-600 dark:text-indigo-400" : ""
          }`}
        >
          {link.label}
        </Link>
      ))}
    </div>
  );

  const mobileContextualAction = renderContextualAction(true);

  // Shared mobile menu drawer
  const mobileDrawerMarkup = mobileMenuOpen && (
    <div className="mx-auto mt-2 max-w-[1360px] overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-2xl backdrop-blur-xl md:hidden dark:border-slate-800/90 dark:bg-slate-900/95">
      <div className="flex flex-col space-y-1">
        {navLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
              link.active
                ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            {link.label}
          </Link>
        ))}

        {/* Language Option below Terms */}
        <LanguageSelector variant="menuItem" onSelectLanguage={() => setMobileMenuOpen(false)} />
      </div>

      {mobileContextualAction && (
        <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
          {mobileContextualAction}
        </div>
      )}
    </div>
  );

  // Public and auth pages share the same floating pill navigation.
  return (
    <div ref={containerRef} className="sticky top-0 z-50 px-1.5 sm:px-4">
      {/* Attached to the top edge, large rounded bottom corners, a little wider than the page panels. */}
      <nav className="mx-auto flex max-w-[1360px] items-center justify-between rounded-b-[1.75rem] sm:rounded-b-[2.5rem] bg-white px-5 py-3 sm:px-10 sm:py-4 shadow-[0_14px_32px_-14px_rgba(15,23,42,0.28)] dark:bg-slate-900 dark:shadow-black/40">
        <Link href="/" aria-label="GOLESKA – Gleska Private Limited, home" className="inline-flex flex-col justify-center leading-none select-none">
          {/* Two-line typographic wordmark (ROBOGENT-style). The negative right margin cancels the
              letter-spacing after the final "A", so the box ends exactly at the A's edge. */}
          <span className="mr-[-0.06em] whitespace-nowrap text-xl sm:text-[1.7rem] font-black uppercase tracking-[0.06em] text-slate-900 dark:text-white">
            GOLESKA
          </span>
          {/* Letters are spread evenly across GOLESKA's width, so "G" and "D" line up with its
              first and last letters on every font and screen size, without stretching glyphs. */}
          <span
            aria-hidden="true"
            className="mt-1 flex justify-between whitespace-nowrap text-[0.45rem] sm:text-[0.55rem] font-semibold uppercase text-slate-500 dark:text-slate-400"
          >
            {Array.from(BRAND_SUBTITLE).map((char, index) => (
              <span key={index}>{char === " " ? "\u00A0" : char}</span>
            ))}
          </span>
        </Link>

        {desktopNavLinksMarkup}

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden md:block">
            <LanguageSelector />
          </div>
          {renderContextualAction()}

          {/* Mobile hamburger toggle button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600 md:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-400"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </nav>

      {mobileDrawerMarkup}
    </div>
  );
}
