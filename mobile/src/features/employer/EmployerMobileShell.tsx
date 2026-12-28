import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Briefcase,
  Clock,
  LayoutDashboard,
  PanelLeft,
  ShoppingCart,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import type { EmployerType } from "../../types/auth";
import "./employer-dashboard.css";

type EmployerNavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  isPage: boolean;
};

const employerNavigation: EmployerNavItem[] = [
  { href: "/employer/dashboard", label: "Dashboard", icon: LayoutDashboard, isPage: true },
  { href: "/employer/dashboard#create-job", label: "Post a Job & Sites", icon: Briefcase, isPage: false },
  { href: "/procurement", label: "Procurement", icon: ShoppingCart, isPage: true },
  { href: "/financial", label: "Financial Agent (web only)", icon: Wallet, isPage: true },
  { href: "/employer/workers", label: "Employee History", icon: Users, isPage: true },
  { href: "/employer/attendance", label: "Attendance", icon: Clock, isPage: true },
  // Subscription, Security & Settings and Help are reached from the company profile (as on the website).
];

const BRAND_SUBTITLE = "GLESKA PRIVATE LIMITED";

/** Two-line wordmark matching the website navbar: GOLESKA over a letter-spaced GLESKA PRIVATE LIMITED. */
function BrandWordmark({ onClick }: { onClick?: () => void }) {
  return <Link to="/employer/dashboard" onClick={onClick} className="employer-wordmark" aria-label="GOLESKA – Gleska Private Limited, dashboard">
    <span className="employer-wordmark-title">GOLESKA</span>
    <span className="employer-wordmark-subtitle" aria-hidden="true">
      {Array.from(BRAND_SUBTITLE).map((char, index) => <span key={index}>{char === " " ? "\u00A0" : char}</span>)}
    </span>
  </Link>;
}

const employerTypeLabels: Record<EmployerType, string> = {
  INDIVIDUAL: "Individual Employer",
  REGISTERED_BUSINESS: "Registered Business",
  REGISTERED_INDUSTRY: "Registered Industry",
  UNREGISTERED_BUSINESS: "Unregistered Business",
};

function formatEmployerType(employerType?: EmployerType | null): string {
  return employerType ? employerTypeLabels[employerType] : "Employer";
}

type Props = {
  children: ReactNode;
  name?: string;
  employerType?: EmployerType | null;
  profilePhotoUrl?: string | null;
  onPostJob?: () => void;
  /** Page-specific drawer section below the navigation (the dashboard's Recents). */
  sidebarSection?: (context: { closeMobile: () => void }) => ReactNode;
  /** Optional control shown at the right of the top bar (e.g. the dashboard's refresh button). */
  headerAction?: ReactNode;
};

export default function EmployerMobileShell({
  children,
  name,
  employerType,
  profilePhotoUrl,
  onPostJob,
  sidebarSection,
  headerAction,
}: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const displayName = name || user?.name || "Employer";
  const displayType = formatEmployerType(employerType ?? user?.employer_type);
  const displayPhoto = profilePhotoUrl === undefined ? user?.profile_photo_url : profilePhotoUrl;
  const identityHref = "/employer/company-profile";
  const identityActive = pathname === identityHref || pathname === "/employer/director-profile";

  useEffect(() => {
    if (!open) return;
    const oldOverflow = document.body.style.overflow;
    const trigger = triggerRef.current;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = oldOverflow;
      trigger?.focus();
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      if (accountMenuOpen) {
        setAccountMenuOpen(false);
        return;
      }
      setOpen(false);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const closeMobile = () => {
    setOpen(false);
    setAccountMenuOpen(false);
  };
  const logoutFromShell = async () => {
    closeMobile();
    await logout();
    navigate("/", { replace: true });
  };

  const linkIsActive = (href: string) => {
    if (href.includes("#")) return false;
    return pathname === href || pathname.startsWith(`${href}/`);
  };


  return <div className="employer-app-shell">
    <header className="employer-app-header">
      <button
        ref={triggerRef}
        className="employer-menu-trigger"
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
        aria-expanded={open}
      >
        <PanelLeft size={20} />
      </button>
      <BrandWordmark />
      {headerAction ?? <span className="employer-header-spacer" />}
    </header>

    <div className={`employer-menu-overlay${open ? " is-open" : ""}`} aria-hidden={!open}>
      <button
        className="employer-menu-backdrop"
        type="button"
        tabIndex={open ? 0 : -1}
        onClick={closeMobile}
        aria-label="Close navigation"
      />
      <aside
        className="employer-menu-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Employer navigation"
        aria-hidden={!open}
        inert={!open}
        onKeyDown={onKeyDown}
      >
        <div className="employer-menu-top">
          <div className="employer-menu-heading">
            <BrandWordmark onClick={closeMobile} />
            <button ref={closeRef} className="employer-menu-close" type="button" onClick={closeMobile} title="Close navigation" aria-label="Close navigation">
              <X size={20} />
            </button>
          </div>
          <nav className="employer-menu-navigation" aria-label="Employer pages">
            {employerNavigation.map(({ href, label, icon: Icon, isPage }) => {
              const active = isPage && linkIsActive(href);
              if (!isPage && pathname === "/employer/dashboard" && onPostJob) {
                return <button
                  key={label}
                  type="button"
                  onClick={() => {
                    closeMobile();
                    onPostJob();
                  }}
                  className="employer-menu-item"
                  title={label}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{label}</span>
                </button>;
              }
              return <Link
                key={label}
                to={href}
                onClick={closeMobile}
                aria-current={active ? "page" : undefined}
                className={`employer-menu-item${active ? " is-active" : ""}`}
                title={label}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{label}</span>
              </Link>;
            })}
          </nav>
        </div>
        {sidebarSection && <div className="employer-menu-section">{sidebarSection({ closeMobile })}</div>}
        <div className="employer-menu-bottom">
          {accountMenuOpen && <div className="employer-account-menu" role="menu" aria-label="Account">
            <button type="button" role="menuitem" onClick={() => { closeMobile(); navigate(identityHref); }}>Profile</button>
            <button type="button" role="menuitem" onClick={() => void logoutFromShell()}>Logout</button>
          </div>}
          <button
            type="button"
            onClick={() => setAccountMenuOpen((value) => !value)}
            aria-haspopup="menu"
            aria-expanded={accountMenuOpen}
            title={`${displayName} · ${displayType}`}
            className={`employer-profile-identity${identityActive ? " is-active" : ""}`}
          >
            <span className="employer-account-avatar">
              {displayPhoto ? <img src={displayPhoto} alt="" /> : displayName.charAt(0).toUpperCase() || <User size={20} />}
            </span>
            <span className="employer-account-copy">
              <strong>{displayName}</strong>
              <span>{displayType}</span>
            </span>
          </button>
        </div>
      </aside>
    </div>
    {children}
  </div>;
}
