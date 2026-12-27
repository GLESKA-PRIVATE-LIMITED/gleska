"use client";

import React from "react";
import Link from "next/link";
import { Search, ArrowRight } from "lucide-react";
import { useAuth, type AuthUser, type NextStep } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { getRouteForAuthenticatedUser } from "@/lib/auth-routing";

interface AgentCard {
  id: string;
  title: string;
  hoverGlow: string;
}

/**
 * Each agent's existing primary colour (the shades already used for its deployment dot and its
 * card's hover glow). `onSolid` is the text colour with the better contrast on that background.
 */
const AGENT_COLORS: Record<string, { solid: string; onSolid: string }> = {
  "01": { solid: "bg-blue-600", onSolid: "text-white" }, // Hiring
  "general-work": { solid: "bg-orange-500", onSolid: "text-slate-950" },
  "02": { solid: "bg-emerald-500", onSolid: "text-slate-950" }, // Logistics
  "03": { solid: "bg-amber-500", onSolid: "text-slate-950" }, // Tender Filing
  "04": { solid: "bg-purple-500", onSolid: "text-slate-950" }, // Procurement
  "05": { solid: "bg-indigo-500", onSolid: "text-white" }, // Financials
  "06": { solid: "bg-cyan-500", onSolid: "text-slate-950" }, // Tender Tracking
  "07": { solid: "bg-rose-500", onSolid: "text-slate-950" }, // Robogent (formerly Industrial Maintenance)
};

const UNSUBSCRIBED_BADGE = "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200";

function statusBadgeClass(agentId: string, subscribed: boolean): string {
  if (!subscribed) return UNSUBSCRIBED_BADGE;
  const color = AGENT_COLORS[agentId];
  return color ? `${color.solid} ${color.onSolid}` : UNSUBSCRIBED_BADGE;
}

const DASHBOARD_PATHS: Record<string, string> = {
  "01": "/employer/dashboard",
  "02": "/logistics",
  "03": "/tender-filing",
  "04": "/procurement",
  "05": "/financial",
  "06": "/tender-tracking",
  // Company's Brain has no card; it opens from the centre of the deployment diagram.
  "08": "/company-brain",
  "general-work": "/general-work",
};

function getDashboardHref(agentId: string, user: AuthUser | null, nextStep: NextStep | null): string {
  const destination = DASHBOARD_PATHS[agentId];
  if (!destination) return "/#services";
  if (!user) return `/auth/signin?next=${encodeURIComponent(destination)}`;
  return getRouteForAuthenticatedUser(user.role, nextStep, destination);
}

function AgentCardsGrid({ agentCards }: { agentCards: AgentCard[] }) {
  const { user, nextStep } = useAuth();

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4 items-stretch">
      {agentCards.map((agent) => (
        // The whole card is the link to the agent's existing dashboard (same destination and
        // sign-in redirect the old "Dashboard" label used).
        <Link
          key={agent.id}
          href={DASHBOARD_PATHS[agent.id] ? getDashboardHref(agent.id, user, nextStep) : "/#services"}
          aria-label={agent.title}
          className={`group relative flex min-h-[84px] sm:min-h-[104px] md:min-h-[108px] cursor-pointer items-center justify-center rounded-xl sm:rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-3.5 md:p-4 text-center shadow-sm shadow-slate-900/5 transition-all duration-250 ease-out hover:-translate-y-1 active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:border-slate-800 dark:bg-slate-900 dark:focus-visible:ring-offset-slate-900 ${agent.hoverGlow}`}
        >
          <h3 className="text-base sm:text-lg md:text-xl font-bold tracking-tight leading-tight text-slate-900 text-balance dark:text-white">
            {agent.title}
          </h3>
        </Link>
      ))}
    </div>
  );
}

export default function ServicesSection() {
  const { t } = useLanguage();
  const { user, nextStep } = useAuth();
  const brainHref = getDashboardHref("08", user, nextStep);

  // Display order (all screen sizes): Hiring, Robogent, General Work, Logistics, Tender Filing,
  // Procurement, Financials, Tender Tracking. Ids and routes are unchanged.
  const agentCards: AgentCard[] = [
    {
      id: "01",
      title: t('services.agentHiring'),
      hoverGlow: "hover:border-blue-400/80 hover:shadow-[0_10px_25px_-5px_rgba(37,99,235,0.22),0_4px_10px_-3px_rgba(37,99,235,0.15)] focus-within:border-blue-400 focus-within:shadow-[0_10px_25px_-5px_rgba(37,99,235,0.22)] active:shadow-[0_4px_12px_-2px_rgba(37,99,235,0.2)]",
    },
    {
      id: "07",
      title: t('services.agentMaintenance'),
      hoverGlow: "hover:border-rose-400/80 hover:shadow-[0_10px_25px_-5px_rgba(244,63,94,0.22),0_4px_10px_-3px_rgba(244,63,94,0.15)] focus-within:border-rose-400 focus-within:shadow-[0_10px_25px_-5px_rgba(244,63,94,0.22)] active:shadow-[0_4px_12px_-2px_rgba(244,63,94,0.2)]",
    },
    {
      id: "general-work",
      title: t('services.agentGeneralWork'),
      hoverGlow: "hover:border-orange-400/80 hover:shadow-[0_10px_25px_-5px_rgba(249,115,22,0.22),0_4px_10px_-3px_rgba(249,115,22,0.15)] focus-within:border-orange-400 focus-within:shadow-[0_10px_25px_-5px_rgba(249,115,22,0.22)] active:shadow-[0_4px_12px_-2px_rgba(249,115,22,0.2)]",
    },
    {
      id: "02",
      title: t('services.agentLogistics'),
      hoverGlow: "hover:border-emerald-400/80 hover:shadow-[0_10px_25px_-5px_rgba(16,185,129,0.22),0_4px_10px_-3px_rgba(16,185,129,0.15)] focus-within:border-emerald-400 focus-within:shadow-[0_10px_25px_-5px_rgba(16,185,129,0.22)] active:shadow-[0_4px_12px_-2px_rgba(16,185,129,0.2)]",
    },
    {
      id: "03",
      title: t('services.agentTender'),
      hoverGlow: "hover:border-amber-400/80 hover:shadow-[0_10px_25px_-5px_rgba(245,158,11,0.24),0_4px_10px_-3px_rgba(245,158,11,0.16)] focus-within:border-amber-400 focus-within:shadow-[0_10px_25px_-5px_rgba(245,158,11,0.24)] active:shadow-[0_4px_12px_-2px_rgba(245,158,11,0.2)]",
    },
    {
      id: "04",
      title: t('services.agentProcurement'),
      hoverGlow: "hover:border-purple-400/80 hover:shadow-[0_10px_25px_-5px_rgba(168,85,247,0.22),0_4px_10px_-3px_rgba(168,85,247,0.15)] focus-within:border-purple-400 focus-within:shadow-[0_10px_25px_-5px_rgba(168,85,247,0.22)] active:shadow-[0_4px_12px_-2px_rgba(168,85,247,0.2)]",
    },
    {
      id: "05",
      title: t('services.agentFinancial'),
      hoverGlow: "hover:border-indigo-400/80 hover:shadow-[0_10px_25px_-5px_rgba(99,102,241,0.22),0_4px_10px_-3px_rgba(99,102,241,0.15)] focus-within:border-indigo-400 focus-within:shadow-[0_10px_25px_-5px_rgba(99,102,241,0.22)] active:shadow-[0_4px_12px_-2px_rgba(99,102,241,0.2)]",
    },
    {
      id: "06",
      title: t('services.agentTenderTracking'),
      hoverGlow: "hover:border-cyan-400/80 hover:shadow-[0_10px_25px_-5px_rgba(6,182,212,0.22),0_4px_10px_-3px_rgba(6,182,212,0.15)] focus-within:border-cyan-400 focus-within:shadow-[0_10px_25px_-5px_rgba(6,182,212,0.22)] active:shadow-[0_4px_12px_-2px_rgba(6,182,212,0.2)]",
    },
  ];

  // Same entries and subscription states as before; badge and dot colours now come from the
  // agent's colour and the entry's state instead of per-row styles.
  const deploymentAgents = [
    { id: "01", name: t('services.agentHiring'), subscribed: true },
    { id: "02", name: t('services.agentLogistics'), subscribed: false },
    { id: "03", name: t('services.agentTender'), subscribed: false },
  ];

  return (
    <section id="services" className="relative px-3 sm:px-6 py-8 sm:py-16 md:py-20">
      <div className="mx-auto max-w-7xl space-y-8 sm:space-y-12">
        
        {/* ========================================================= */}
        {/* FIRST LARGE CONTAINER: Agent Cards                        */}
        {/* ========================================================= */}
        <div className="rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-panel p-3.5 sm:p-8 md:p-10 lg:p-12 shadow-2xl shadow-slate-900/5 dark:border-slate-800/80 dark:bg-slate-900/70">
          
          {/* Section Header */}
          <div className="mb-4 sm:mb-8 md:mb-10 text-center">
            {/* HEADING: BUSINESS & INDUSTRIAL AI AGENTS */}
            <h1 className="mb-1 sm:mb-2 block font-display-heading text-[1.35rem] sm:text-4xl md:text-[2.6rem] lg:text-[2.9rem] xl:text-[3.3rem] leading-[1.1] text-balance text-[#111318] dark:text-white">
              {t('services.title')}
            </h1>

            <p className="mt-1.5 sm:mt-3 text-xs sm:text-base md:text-lg font-medium leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl mx-auto line-clamp-2 sm:line-clamp-none">
              {t('services.description')}
            </p>
          </div>

          {/* Compact Square Agent Cards Grid */}
          <AgentCardsGrid agentCards={agentCards} />

          {/* Compact Pill Search Bar */}
          <div className="mt-4 sm:mt-5 md:mt-6 flex justify-center">
            <div className="w-full max-w-xs sm:max-w-md">
              <div className="group flex items-center rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 sm:px-4 sm:py-2.5 shadow-sm shadow-slate-900/5 backdrop-blur-sm transition-all duration-200 focus-within:border-indigo-400 focus-within:shadow-md focus-within:shadow-indigo-500/10 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/95 dark:focus-within:border-indigo-500">
                <Search className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-focus-within:text-indigo-600 dark:text-slate-500 dark:group-focus-within:text-indigo-400" />
                <input
                  type="text"
                  placeholder="Search AI agents..."
                  aria-label="Search AI agents"
                  className="ml-2.5 w-full bg-transparent text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <div className="ml-2 flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors group-focus-within:bg-indigo-50 group-focus-within:text-indigo-600 dark:bg-slate-800 dark:text-slate-400 dark:group-focus-within:bg-indigo-950 dark:group-focus-within:text-indigo-400">
                  <ArrowRight size={13} />
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* ========================================================= */}
        {/* SECOND LARGE CONTAINER: Live Deployment Map & Brain Viz   */}
        {/* ========================================================= */}
        <div className="rounded-3xl border border-slate-200/80 bg-panel p-6 sm:p-10 md:p-12 shadow-2xl shadow-slate-900/5 dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            
            {/* LEFT SIDE: Deployment Text & Status List */}
            <div className="lg:col-span-7 space-y-6">
              <h2 className="block font-display-heading text-[1.6rem] sm:text-4xl lg:text-[2.1rem] xl:text-[2.4rem] leading-[1.1] text-balance text-[#111318] dark:text-white">
                {t('services.liveTitle')}
              </h2>

              <p className="text-base font-medium leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                {t('services.liveDescription')}
              </p>

              {/* Three Specialist Agent Entries */}
              <div className="pt-2 space-y-3">
                {deploymentAgents.map((agent) => (
                  <div
                    key={agent.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/90 px-4 py-3.5 shadow-sm transition hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-800/80"
                  >
                    <div className="flex items-center gap-3">
                      <span className={`h-3 w-3 rounded-full ${AGENT_COLORS[agent.id]?.solid ?? "bg-slate-400"} shadow-md`}></span>
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {agent.name}
                      </span>
                    </div>
                    <span
                      className={`rounded-md px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${statusBadgeClass(agent.id, agent.subscribed)}`}
                    >
                      {agent.subscribed ? t('services.statusSubscribed') : t('services.statusUnsubscribed')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT SIDE: Circular Digital Brain Visualization */}
            <div className="lg:col-span-5 flex justify-center py-4">
              <div className="relative flex h-72 w-72 items-center justify-center sm:h-96 sm:w-96">
                
                {/* Outer Glow effect */}
                <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-400/20 via-emerald-400/20 to-amber-400/20 blur-2xl"></div>

                {/* Rotating Ring Container */}
                <div
                  className="absolute inset-0 rounded-full animate-[spin_20s_linear_infinite]"
                  style={{
                    background:
                      "conic-gradient(from 0deg, #2563eb 0deg 120deg, #10b981 120deg 240deg, #f59e0b 240deg 360deg)",
                    padding: "12px",
                  }}
                >
                  {/* Inner masking shadow ring */}
                  <div className="h-full w-full rounded-full bg-slate-100/30 backdrop-blur-xs"></div>
                </div>

                {/* Stationary Center Core Card: opens Company's Brain (moved here from the agent cards) */}
                <Link
                  href={brainHref}
                  aria-label={`${t('services.companys')} ${t('services.digitalBrain')} – ${t('services.coreOrchestrator')}`}
                  className="relative z-10 flex h-48 w-48 sm:h-64 sm:w-64 cursor-pointer flex-col items-center justify-center rounded-full border border-slate-200/90 bg-white/95 p-4 text-center shadow-xl backdrop-blur-md transition-all duration-250 ease-out hover:scale-[1.03] hover:shadow-2xl active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:border-slate-800 dark:bg-slate-900/95 dark:focus-visible:ring-offset-slate-900"
                >
                  <span className="font-[var(--font-anton)] text-xl sm:text-2xl uppercase tracking-wider text-slate-900 dark:text-white leading-tight">
                    {t('services.companys')}
                  </span>
                  <span className="font-[var(--font-anton)] text-xl sm:text-2xl uppercase tracking-wider text-indigo-600 dark:text-indigo-400 leading-tight">
                    {t('services.digitalBrain')}
                  </span>
                  <span className="mt-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                    {t('services.coreOrchestrator')}
                  </span>
                </Link>

              </div>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
