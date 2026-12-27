"use client";

import React from "react";
import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

// Existing destinations and contact details (moved here from the page footers).
const SOCIAL_LINKS = {
  linkedin: "https://www.linkedin.com/company/gleska-private-limited/",
  instagram: "#",
  youtube: "https://www.youtube.com/channel/UC5VlGdcHwmPLMfS6IL9sp3A",
};
const PHONE_DISPLAY = "+91 7372888875";
const PHONE_HREF = "tel:+917372888875";
const EMAIL = "office@goleska.in";

type IconProps = { size?: number; className?: string };

function LinkedinIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

function InstagramIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

function YoutubeIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
      <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="currentColor" />
    </svg>
  );
}

const iconButton =
  "flex h-9 w-9 items-center justify-center rounded-full text-[#A3A3A3] transition-colors hover:bg-[#1a1a1a] hover:text-[#E5E5E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5E5E5]/60";
const groupLabel = "text-[10px] font-semibold uppercase tracking-[0.22em] text-[#A3A3A3]";

type ContactKey = "phone" | "email" | "location";

/**
 * Icon that reveals its detail on hover, keyboard focus or tap (touch screens have no hover).
 * The revealed detail is a link: call, compose an email, or open the map.
 */
function ContactReveal({
  id, label, icon, open, onToggle, href, value, external = false, align = "center",
}: {
  id: ContactKey;
  label: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: (id: ContactKey) => void;
  href: string;
  value: string;
  external?: boolean;
  /** "end" keeps a long popover (the address) inside the screen next to the right edge. */
  align?: "center" | "end";
}) {
  const popoverId = `footer-contact-${id}`;
  return (
    <div className="group relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => onToggle(id)}
        className={iconButton}
      >
        {icon}
      </button>
      <div
        id={popoverId}
        className={`absolute bottom-full z-20 mb-2 w-max max-w-[min(18rem,calc(100vw-2rem))] whitespace-normal rounded-lg ${
          align === "end" ? "right-0 text-right md:left-1/2 md:right-auto md:-translate-x-1/2 md:text-center" : "left-1/2 -translate-x-1/2 text-center"
        } border border-[#292929] bg-[#111111] px-3 py-2 text-xs font-medium text-[#E5E5E5] shadow-lg transition-opacity duration-150 ${
          open
            ? "visible opacity-100"
            : "invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
        }`}
      >
        <a
          href={href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {value}
        </a>
      </div>
    </div>
  );
}

export default function SiteFooter() {
  const { t } = useLanguage();
  const [openContact, setOpenContact] = React.useState<ContactKey | null>(null);
  const contactRef = React.useRef<HTMLDivElement>(null);
  const address = t("footer.address");

  React.useEffect(() => {
    if (!openContact) return;
    const close = (event: MouseEvent | TouchEvent) => {
      if (!contactRef.current?.contains(event.target as Node)) setOpenContact(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenContact(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [openContact]);

  const toggle = (id: ContactKey) => setOpenContact((current) => (current === id ? null : id));

  return (
    <footer className="bg-[#080808] px-4 pb-24 pt-10 text-[#E5E5E5] sm:px-8 sm:pb-24 sm:pt-12">
      <div className="mx-auto max-w-7xl">
        {/* Utility bar: follow us · contact · legal */}
        <div className="flex flex-col items-center gap-6 border-b border-[#292929] pb-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className={groupLabel}>{t("nav.followUs")}</span>
            <div className="flex items-center gap-1">
              <a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className={iconButton}>
                <LinkedinIcon size={17} />
              </a>
              <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className={iconButton}>
                <InstagramIcon size={17} />
              </a>
              <a href={SOCIAL_LINKS.youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube" className={iconButton}>
                <YoutubeIcon size={17} />
              </a>
            </div>
          </div>

          <div ref={contactRef} className="flex items-center gap-3">
            <span className={groupLabel}>{t("footer.contactInfo")}</span>
            <div className="flex items-center gap-1">
              <ContactReveal id="phone" label={`${t("shared.phone")}: ${PHONE_DISPLAY}`} icon={<Phone size={17} aria-hidden="true" />}
                open={openContact === "phone"} onToggle={toggle} href={PHONE_HREF} value={PHONE_DISPLAY} />
              <ContactReveal id="email" label={`${t("shared.email")}: ${EMAIL}`} icon={<Mail size={17} aria-hidden="true" />}
                open={openContact === "email"} onToggle={toggle} href={`mailto:${EMAIL}`} value={EMAIL} />
              <ContactReveal id="location" label={`Address: ${address}`} icon={<MapPin size={17} aria-hidden="true" />}
                open={openContact === "location"} onToggle={toggle}
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} value={address} external align="end" />
            </div>
          </div>

          <nav aria-label="Legal" className="flex items-center gap-6 text-xs font-semibold uppercase tracking-[0.18em]">
            <Link href="/terms" className="text-[#A3A3A3] transition-colors hover:text-[#E5E5E5] focus-visible:text-[#E5E5E5] focus-visible:outline-none">
              {t("footer.terms")}
            </Link>
            <Link href="/privacy" className="text-[#A3A3A3] transition-colors hover:text-[#E5E5E5] focus-visible:text-[#E5E5E5] focus-visible:outline-none">
              {t("footer.privacy")}
            </Link>
            <Link href="/delete-account" className="text-[#A3A3A3] transition-colors hover:text-[#E5E5E5] focus-visible:text-[#E5E5E5] focus-visible:outline-none">
              Delete Account
            </Link>
          </nav>
        </div>

        {/* Oversized cinematic wordmark (Archivo Expanded, black-on-black). */}
        <p
          aria-hidden="true"
          className="select-none overflow-hidden whitespace-nowrap pt-8 text-center font-display-heading text-[clamp(2rem,calc(15.6vw_-_0.62rem),12.5rem)] font-bold leading-[0.82] tracking-[-0.01em] text-[#202020] sm:pt-10"
          style={{ fontWeight: 700 }}
        >
          GOLESKA
        </p>

        <p className="mt-6 text-center text-xs font-medium text-[#A3A3A3] sm:mt-8">
          © {new Date().getFullYear()} {t("footer.companyName")}. {t("footer.allRightsReserved")}
        </p>
      </div>
    </footer>
  );
}
