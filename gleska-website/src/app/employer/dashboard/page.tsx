"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { isAxiosError } from "axios";
import {
  Check,
  Users,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
  ArrowRight,
  ChevronDown,
  RotateCcw,
  Eye,
  Sparkles,
  CheckCircle2,
  Paperclip,
  Phone,
  Mail,
  Mic,
  MicOff,
  Plug,
  ArrowUp,
  Image as ImageIcon,
  Video,
  AlertCircle,
  MinusCircle,
} from "lucide-react";
import { toast } from "sonner";
import apiClient from "@/lib/api";
import { formatSubscriptionExpiry, isSubscriptionActive } from "@/lib/subscription";
import { getLocationErrorMessage, watchBrowserLocation } from "@/lib/location";

import LocationPicker, { LocationSelection } from "@/components/LocationPicker";
import AccountManagementShell, { formatEmployerType } from "@/components/AccountManagementShell";
import HiringRecentChats from "@/components/hiring/HiringRecentChats";
import { hiringAgentApi, type HiringConversationSummary } from "@/lib/hiring-agent-api";

const JOB_FORM_COPY = {
  titleRequired: "Employee Type is required.", titleTooLong: "Employee Type cannot exceed 120 characters.",
  workersRequired: "Employees Needed is required.", workersMin: "Employees Needed must be at least 1.", workersMax: "Employees Needed cannot exceed 1,000.",
  wageRequired: "Wages are required.", wageValid: "Please enter a valid wage amount.", wageDaysRequired: "Enter the number of days the wage covers (1–366).",
  durationRequired: "Work Duration is required.", durationRange: "Work duration must be between 1 and 365 days.",
  timingRequired: "Daily Timing is required.",
  experienceRequiredErr: "Min Experience is required.", experienceRange: "Minimum experience must be 0 (no experience) or at least 1 year.",
  siteRequired: "Work Site is required.", skillAlreadyAdded: "Skill already added.",
  createJobTitle: "Find Employees", ready: "Ready to search", incomplete: "Incomplete",
  jobDetailsTitle: "Employee Requirements", role: "Employee Type", rolePlaceholder: "e.g. Electrician, CNC Operator, Welder, Helper",
  workers: "Employees Needed", workersPlaceholder: "Number of employees needed",
  wage: "Wages", wagePlaceholder: "Amount", perDay: "/ day",
  workDetailsTitle: "Work Details", duration: "Work Duration", durationPlaceholder: "Duration",
  unitDays: "Days", unitMonths: "Months", unitYears: "Years",
  timing: "Working Hours", timingPlaceholder: "e.g. 9 AM – 6 PM",
  experience: "Min Experience", noExperience: "No experience required (Fresher)", experiencePlaceholder: "Experience",
  site: "Work Site", notSelected: "Not selected", selectSite: "Select site", changeSite: "Change site",
  skills: "Required Skills", optional: "Optional", removeSkill: "Remove skill", noSkillsAdded: "No skills added",
  skillsPlaceholder: "Add a skill", addSkill: "+ Add",
  creating: "Searching...", createJobBtn: "Search", pleaseComplete: "Please complete:", complete: "Complete all requirements to search",
} as const;

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => {
      checkout: (options: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<void> | void;
    };
  }
}

async function loadCashfree() {
  if (window.Cashfree) return window.Cashfree;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Unable to load Cashfree checkout"));
    document.head.appendChild(script);
  });
  if (!window.Cashfree) throw new Error("Cashfree checkout is unavailable");
  return window.Cashfree;
}

interface EmployerProfile {
  employer_type?: string | null;
  onboarding_status?: string;
  verification_status?: string;
  contact_person_name?: string;
  created_at?: string;
  subscription_valid_until?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  trial_active?: boolean;
  trial_days_remaining?: number;
  subscription_active?: boolean;
  payment_required?: boolean;
  free_worker_limit: number;
  free_workers_used: number;
  free_workers_remaining: number;
  commission_required_for_next_worker: boolean;
  commission_amount: number;
  has_availed_free_dispatch?: boolean;
  profile_photo_url?: string | null;
}

interface JobSite {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}

interface Job {
  id: string;
  job_site_id: string;
  title: string;
  headcount_required: number;
  max_daily_salary?: number | string | null;
  wage_amount?: number | string | null;
  wage_period?: WagePeriod | null;
  wage_period_days?: number | null;
  min_experience?: number | null;
  trade_id?: string | null;
  required_skills?: string[];
  work_duration_days?: number | null;
  work_timing?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
}

interface HiringAgentMessage {
  role: "user" | "assistant";
  content: string;
  created_at?: string | null;
}

interface HiringAgentCandidate {
  candidate_ref: string;
  worker_profile_id?: string | null;
  name?: string | null;
  trade?: string | null;
  skills: string[];
  experience_years?: number | null;
  expected_daily_wage?: number | null;
  availability_status?: string | null;
  projected_distance_m?: number | null;
  verified_evidence: string[];
  unavailable_fields: string[];
}

interface HiringAgentJobDraft {
  title?: string | null;
  headcount_required?: number | null;
  max_daily_salary?: number | null;
  wage_amount?: number | string | null;
  wage_period?: WagePeriod | null;
  wage_period_days?: number | null;

  min_experience?: number | null;
  work_duration_days?: number | null;
  work_timing?: string | null;
  trade_id?: string | null;
  required_skills: string[];
}

interface HiringPendingAction {
  action_id: string;
  action_name: string;
  input: Record<string, unknown>;
  reason: string;
  expires_at: string | null;
}

interface HiringAgentConversation {
  conversation_id: string;
  job_id: string | null;
  state_revision: number;
  assistant_message?: string;
  history: HiringAgentMessage[];
  candidate_results: HiringAgentCandidate[];
  candidate_result_status: "FOUND" | "NO_MATCHES" | "NOT_RETRIEVED" | "FAILED";
  candidate_result_note?: string | null;
  candidate_retrieved_at?: string | null;
  job_draft: HiringAgentJobDraft;
  job_site_id?: string | null;
  job_site_name?: string | null;
  job_confirmation_token?: string | null;
  created_job_id?: string | null;
  pending_action?: HiringPendingAction | null;
}

interface ManualJobFormState {
  title?: string | null;
  trade_id?: string | null;
  headcount_required?: number | null;
  /** Wage amount as entered, for wage_period (the API derives the per-day figure for matching). */
  max_daily_salary?: number | null;
  wage_period?: WagePeriod;
  wage_period_days?: number | null;
  min_experience?: number | null;
  work_duration_days?: number | null;
  work_duration_months?: number | null;
  work_timing?: string | null;
  required_skills: string[];
  job_site_id?: string | null;
  job_site_name?: string | null;
}

interface JobDetails extends Job {
  job_site: {
    id: string;
    name: string;
    address: string | null;
    latitude: number;
    longitude: number;
  };
}

interface JobMatchWorker {
  worker_profile_id: string;
  name?: string | null;
  trade_id?: string | null;
  skills: string[];
  experience_years?: number | null;
  expected_daily_wage?: number | string | null;
  availability_status?: string | null;
  distance_m?: number | null;
  composite_score: number | string;
  status: string;
  created_at: string;
}

interface JobMatches {
  matching_status: string;
  matches: JobMatchWorker[];
  selected_workers: JobMatchWorker[];
  rejected_workers?: JobMatchWorker[];
  headcount_required: number;
  selected_count: number;
  remaining_count: number;
}

function formatExperience(value?: number | null): string {
  if (value == null) return "Experience not specified";
  return `${value} ${value === 1 ? "year" : "years"} experience`;
}

// Wage periods (migration 116). Working days used to derive the per-day figure for matching —
// keep in sync with gleska-backend-f/app/schemas/job.py (the API recomputes it server-side).
type WagePeriod = "DAY" | "WEEK" | "MONTH" | "YEAR" | "CUSTOM";
const WAGE_PERIOD_OPTIONS: { value: WagePeriod; label: string }[] = [
  { value: "DAY", label: "Per day" },
  { value: "WEEK", label: "Per week" },
  { value: "MONTH", label: "Per month" },
  { value: "YEAR", label: "Per year" },
  { value: "CUSTOM", label: "Custom days" },
];
const WAGE_PERIOD_WORKING_DAYS: Record<Exclude<WagePeriod, "CUSTOM">, number> = { DAY: 1, WEEK: 6, MONTH: 26, YEAR: 312 };

function dailyWageEquivalent(amount: number, period: WagePeriod, customDays?: number | null): number | null {
  const days = period === "CUSTOM" ? Number(customDays) : WAGE_PERIOD_WORKING_DAYS[period];
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(days) || days < 1) return null;
  return Math.round((amount / days) * 100) / 100;
}

function formatRupees(value: number | string): string {
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Wage as the employer entered it, e.g. "₹25,000 / month"; older jobs fall back to per day. */
function formatEnteredWage(source: { wage_amount?: number | string | null; wage_period?: WagePeriod | null; wage_period_days?: number | null; max_daily_salary?: number | string | null }): string | null {
  const amount = source.wage_amount ?? source.max_daily_salary;
  if (amount == null || !Number.isFinite(Number(amount))) return null;
  const period = source.wage_amount != null ? source.wage_period || "DAY" : "DAY";
  const unit = period === "CUSTOM" ? `${source.wage_period_days} days` : { DAY: "day", WEEK: "week", MONTH: "month", YEAR: "year" }[period];
  return `${formatRupees(amount)} / ${unit}`;
}

function formatWage(value?: number | string | null): string {
  if (value == null || !Number.isFinite(Number(value))) return "Wage not specified";
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}/day`;
}

function jobStatusLabel(status: string): string {
  return {
    SEARCHING: "Searching for workers",
    FILLED: "Workers filled",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
  }[status] || status;
}

type MatchSummaryState = "LOADING" | "FOUND" | "NO_MATCHES" | "ERROR";
type JobViewMode = "details" | "workers" | null;
type WorkSiteModalMode = "site" | "create" | null;
interface JobMatchSummary {
  job_id: string;
  current_match_count: number;
  accepted_count: number;
  matching_status: "FOUND" | "NO_MATCHES";
}

export default function EmployerDashboard() {
  const router = useRouter();
  const { user, isLoading, nextStep, logout } = useAuth();
  const [employerProfile, setEmployerProfile] = React.useState<EmployerProfile | null>(null);
  const displayedProfilePhotoUrl =
    employerProfile?.profile_photo_url ?? user?.profile_photo_url ?? null;
  const [jobSites, setJobSites] = React.useState<JobSite[]>([]);
  const [isHiringJobsLoading, setIsHiringJobsLoading] = React.useState(true);
  const [hiringJobsError, setHiringJobsError] = React.useState("");
  const [siteForm, setSiteForm] = React.useState({ name: "", address: "", city: "", state: "", pincode: "", latitude: "", longitude: "" });
  const [siteError, setSiteError] = React.useState("");
  const [siteLocationNotice, setSiteLocationNotice] = React.useState("");
  const [isSiteLoading, setIsSiteLoading] = React.useState(false);
  const [isSiteSaving, setIsSiteSaving] = React.useState(false);
  const siteLocationAcquisitionRef = React.useRef<AbortController | null>(null);
  const [jobs, setJobs] = React.useState<Job[]>([]);
  const [dashboardReloadToken, setDashboardReloadToken] = React.useState(0);
  const [availableWorkerCount, setAvailableWorkerCount] = React.useState(0);
  const [activeWorkerCount, setActiveWorkerCount] = React.useState(0);
  const [manualJobState, setManualJobState] = React.useState<ManualJobFormState>({ required_skills: [], wage_period: "DAY" });
  const [isHiringAgentSending, setIsHiringAgentSending] = React.useState(false);
  const [hiringAgentInput, setHiringAgentInput] = React.useState("");
  const [hiringAttachedFiles, setHiringAttachedFiles] = React.useState<File[]>([]);
  const [isVoiceRecording, setIsVoiceRecording] = React.useState(false);
  // Set while the attach-file dialog is open. Opening it blurs the window and closing it
  // refocuses it, which would otherwise fire the focus refresh below and remount the composer
  // just as the file is chosen — dropping the input's change event (no file ever attaches).
  const fileDialogOpenRef = React.useRef(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecognitionRef = React.useRef<any>(null);
  const [isJobSaving, setIsJobSaving] = React.useState(false);
  const manualSubmitInFlightRef = React.useRef(false);
  const [isHiringPlusMenuOpen, setIsHiringPlusMenuOpen] = React.useState(false);
  const hiringPlusMenuRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!isHiringPlusMenuOpen) return;
    const first = hiringPlusMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (!hiringPlusMenuRef.current?.contains(event.target as Node)) setIsHiringPlusMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsHiringPlusMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isHiringPlusMenuOpen]);
  const onHiringPlusMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index = items.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const [isWorkSiteModalOpen, setIsWorkSiteModalOpen] = React.useState(false);
  const [workSiteModalMode, setWorkSiteModalMode] = React.useState<WorkSiteModalMode>(null);
  const [selectedJobSiteId, setSelectedJobSiteId] = React.useState("");
  const [selectedJobSite, setSelectedJobSite] = React.useState<JobSite | null>(null);
  const [selectedSiteLocation, setSelectedSiteLocation] = React.useState<LocationSelection | null>(null);
  const [selectedJob, setSelectedJob] = React.useState<JobDetails | null>(null);
  const [selectedJobId, setSelectedJobId] = React.useState<string | null>(null);
  const [isJobDetailsLoading, setIsJobDetailsLoading] = React.useState(false);
  const [jobDetailsError, setJobDetailsError] = React.useState("");
  const [jobMatches, setJobMatches] = React.useState<JobMatches | null>(null);
  const [isJobMatchesLoading, setIsJobMatchesLoading] = React.useState(false);
  const [jobMatchesError, setJobMatchesError] = React.useState("");
  const [acceptingWorkerId, setAcceptingWorkerId] = React.useState<string | null>(null);
  const [revealedContacts, setRevealedContacts] = React.useState<Record<string, { name?: string | null; mobile?: string | null; email?: string | null }>>({});
  const [revealingContactId, setRevealingContactId] = React.useState<string | null>(null);
  const [contactErrors, setContactErrors] = React.useState<Record<string, string>>({});
  const [jobMatchSummaries, setJobMatchSummaries] = React.useState<Record<string, JobMatchSummary>>({});
  const [jobMatchSummaryState, setJobMatchSummaryState] = React.useState<MatchSummaryState>("LOADING");
  const [lifecycleUpdatingJobId, setLifecycleUpdatingJobId] = React.useState<string | null>(null);
  const [jobViewMode, setJobViewMode] = React.useState<JobViewMode>(null);
  const selectedJobRequestRef = React.useRef(0);
  const commissionOrderInFlightRef = React.useRef(false);
  const [commissionRecovery, setCommissionRecovery] = React.useState<{
    orderId: string;
    jobId: string;
    workerProfileId: string;
    status: "PENDING" | "FAILED" | "CANCELLED" | "EXPIRED";
  } | null>(null);

  // Manual Job Creation Form State & Unit Selectors
  const [durationUnit, setDurationUnit] = React.useState<"days" | "months" | "years">("days");
  const [durationInputValue, setDurationInputValue] = React.useState<string>("");
  const [experienceUnit, setExperienceUnit] = React.useState<"years" | "months">("years");
  const [experienceInputValue, setExperienceInputValue] = React.useState<string>("");
  const [newSkillInput, setNewSkillInput] = React.useState<string>("");
  const [formErrors, setFormErrors] = React.useState<Record<string, string>>({});
  const [touchedFields, setTouchedFields] = React.useState<Record<string, boolean>>({});

  const [createJobTab, setCreateJobTab] = React.useState<"ai" | "manual">("ai");
  const [hiringConversationId, setHiringConversationId] = React.useState<string | null>(null);
  const [hiringStateRevision, setHiringStateRevision] = React.useState(0);
  const [hiringRecents, setHiringRecents] = React.useState<HiringConversationSummary[]>([]);
  const [hiringRecentsLoading, setHiringRecentsLoading] = React.useState(true);
  const [hiringRecentsError, setHiringRecentsError] = React.useState("");
  const [hiringRecentsReloadToken, setHiringRecentsReloadToken] = React.useState(0);

  React.useEffect(() => {
    if (!user?.id || user.role !== "EMPLOYER") return;
    let active = true;
    // Refreshes after every saved exchange (revision / conversation change) so titles and order stay current.
    hiringAgentApi.listConversations()
      .then((items) => {
        if (!active) return;
        setHiringRecents(items);
        setHiringRecentsError("");
      })
      .catch(() => {
        if (active) setHiringRecentsError("Couldn't load recent chats.");
      })
      .finally(() => {
        if (active) setHiringRecentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.role, hiringConversationId, hiringStateRevision, hiringRecentsReloadToken]);

  const [hiringJobId, setHiringJobId] = React.useState("");
  const [hiringSelectedJobSiteId, setHiringSelectedJobSiteId] = React.useState("");
  const [hiringHistory, setHiringHistory] = React.useState<HiringAgentMessage[]>([
    {
      role: "assistant",
        content: "Tell me which employees you need. I can prepare the requirement or discuss candidates for one of your jobs.",
    },
  ]);
  const [hiringCandidates, setHiringCandidates] = React.useState<HiringAgentCandidate[]>([]);
  const [hiringCandidateDecisionStatuses, setHiringCandidateDecisionStatuses] = React.useState<Record<string, string>>({});
  const [isHiringCandidateDecisionStatusLoading, setIsHiringCandidateDecisionStatusLoading] = React.useState(false);
  const [hiringCandidateDecisionWorkerId, setHiringCandidateDecisionWorkerId] = React.useState<string | null>(null);
  const [hiringCandidateDecisionError, setHiringCandidateDecisionError] = React.useState("");
  const [hiringCandidateStatus, setHiringCandidateStatus] = React.useState<HiringAgentConversation["candidate_result_status"]>("NOT_RETRIEVED");
  const [hiringCandidateNote, setHiringCandidateNote] = React.useState<string | null>(null);
  const [hiringCandidateRetrievedAt, setHiringCandidateRetrievedAt] = React.useState<string | null>(null);
  const [hiringJobDraft, setHiringJobDraft] = React.useState<HiringAgentJobDraft>({ required_skills: [] });
  const [hiringJobSiteName, setHiringJobSiteName] = React.useState<string | null>(null);
  const [hiringConfirmationToken, setHiringConfirmationToken] = React.useState<string | null>(null);
  const [hiringCreatedJobId, setHiringCreatedJobId] = React.useState<string | null>(null);
  const [hiringPendingAction, setHiringPendingAction] = React.useState<HiringPendingAction | null>(null);
  const [hiringLastUserMessage, setHiringLastUserMessage] = React.useState<string>("");
  const [hiringConversationError, setHiringConversationError] = React.useState("");
  const [isHiringConversationLoading, setIsHiringConversationLoading] = React.useState(true);
  const hiringSendInFlightRef = React.useRef(false);
  const hiringMessagesRef = React.useRef<HTMLDivElement | null>(null);

  const jobFormCopy = JOB_FORM_COPY;

  const applyHiringConversation = React.useCallback((data: HiringAgentConversation) => {
    setHiringConversationId(data.conversation_id);
    setHiringJobId(data.job_id || "");
    setHiringStateRevision(data.state_revision);
    setHiringHistory(data.history.length ? data.history : [{
      role: "assistant",
      content: "Tell me which employees you need. I can prepare the requirement or discuss candidates for one of your jobs.",
    }]);
    setHiringCandidates(data.candidate_results || []);
    setHiringCandidateStatus(data.candidate_result_status);
    setHiringCandidateNote(data.candidate_result_note || null);
    setHiringCandidateRetrievedAt(data.candidate_retrieved_at || null);
    setHiringJobDraft(data.job_draft || { required_skills: [] });
    setHiringSelectedJobSiteId(data.job_site_id || "");
    setHiringJobSiteName(data.job_site_name || null);
    setHiringConfirmationToken(data.job_confirmation_token || null);
    setHiringCreatedJobId(data.created_job_id || null);
    setHiringPendingAction(data.pending_action || null);
  }, []);

  const refreshHiringCandidateDecisionStatuses = React.useCallback(async (jobId: string) => {
    const { data } = await apiClient.get<JobMatches>(
      `/api/v1/jobs/${encodeURIComponent(jobId)}/matches`,
      { withCredentials: true },
    );
    return Object.fromEntries(
      [...data.matches, ...data.selected_workers, ...(data.rejected_workers || [])]
        .map((match) => [match.worker_profile_id, match.status]),
    );
  }, []);

  React.useEffect(() => {
    if (!hiringJobId || !hiringCandidates.length) {
      setHiringCandidateDecisionStatuses({});
      setIsHiringCandidateDecisionStatusLoading(false);
      return;
    }
    let active = true;
    setIsHiringCandidateDecisionStatusLoading(true);
    setHiringCandidateDecisionError("");
    void refreshHiringCandidateDecisionStatuses(hiringJobId)
      .then((statuses) => { if (active) setHiringCandidateDecisionStatuses(statuses); })
      .catch(() => {
        if (active) setHiringCandidateDecisionError("Candidate statuses could not be refreshed. The backend will validate any decision before applying it.");
      })
      .finally(() => { if (active) setIsHiringCandidateDecisionStatusLoading(false); });
    return () => { active = false; };
  }, [hiringCandidates, hiringJobId, refreshHiringCandidateDecisionStatuses]);

  React.useEffect(() => {
    const messageList = hiringMessagesRef.current;
    if (messageList) {
      messageList.scrollTop = messageList.scrollHeight;
    }
  }, [hiringHistory, isHiringAgentSending]);

  const loadHiringConversation = React.useCallback(async (savedConversationId: string, preserveJobId = "") => {
    setIsHiringConversationLoading(true);
    setHiringConversationError("");
    try {
      const { data } = await apiClient.get<HiringAgentConversation>(
        `/api/v1/jobs/assistant/agent/${encodeURIComponent(savedConversationId)}`,
        { withCredentials: true },
      );
      applyHiringConversation(data);
      setHiringJobId(data.job_id || preserveJobId);
    } catch (error: unknown) {
      if (isAxiosError(error) && error.response?.status === 404 && user?.id) {
        window.localStorage.removeItem(`gleska_hiring_agent_conversation:${user.id}`);
      }
      setHiringConversationError("Couldn't reload the saved AI Assistant conversation. Your draft is unchanged; retry or start a new conversation.");
    } finally {
      setIsHiringConversationLoading(false);
    }
  }, [applyHiringConversation, user?.id]);

  const restoreHiringConversation = () => {
    const savedConversationId = hiringConversationId || (user?.id
      ? window.localStorage.getItem(`gleska_hiring_agent_conversation:${user.id}`)
      : null);
    if (!savedConversationId) {
      setHiringConversationError("There is no saved conversation to reload.");
      return;
    }
    void loadHiringConversation(savedConversationId, hiringJobId);
  };

  React.useEffect(() => {
    if (!user?.id) {
      setIsHiringConversationLoading(false);
      return;
    }
    const savedConversationId = window.localStorage.getItem(`gleska_hiring_agent_conversation:${user.id}`);
    if (!savedConversationId) {
      setIsHiringConversationLoading(false);
      return;
    }
    void loadHiringConversation(savedConversationId);
  }, [user?.id, loadHiringConversation]);

  // Validate manual job form against backend JobCreate rules
  const validateManualJobForm = React.useCallback((
    state: ManualJobFormState,
    dUnit: "days" | "months" | "years",
    eUnit: "years" | "months",
    dRaw: string,
    eRaw: string,
  ): Record<string, string> => {
    const errors: Record<string, string> = {};

    // 1. Worker Type (required, 1..120 chars). The job title sent to the API is derived from it.
    const trimmedType = state.trade_id?.trim();
    if (!trimmedType) {
      errors.trade_id = jobFormCopy.titleRequired;
    } else if (trimmedType.length > 120) {
      errors.trade_id = jobFormCopy.titleTooLong;
    }

    // 2. Workers Needed (1..1000)
    if (state.headcount_required === null || state.headcount_required === undefined || isNaN(state.headcount_required)) {
      errors.headcount_required = jobFormCopy.workersRequired;
    } else if (state.headcount_required < 1) {
      errors.headcount_required = jobFormCopy.workersMin;
    } else if (state.headcount_required > 1000) {
      errors.headcount_required = jobFormCopy.workersMax;
    }

    // 3. Daily Wage (> 0, <= 1000000)
    if (state.max_daily_salary === null || state.max_daily_salary === undefined || isNaN(state.max_daily_salary)) {
      errors.max_daily_salary = jobFormCopy.wageRequired;
    } else if (state.max_daily_salary <= 0 || state.max_daily_salary > 100000000) {
      errors.max_daily_salary = jobFormCopy.wageValid;
    }
    if (state.wage_period === "CUSTOM") {
      const days = state.wage_period_days;
      if (days == null || !Number.isInteger(days) || days < 1 || days > 366) {
        errors.wage_period_days = jobFormCopy.wageDaysRequired;
      }
    }

    // 4. Work Duration (1..365 days)
    if (!dRaw.trim() || state.work_duration_days === null || state.work_duration_days === undefined || isNaN(state.work_duration_days)) {
      errors.work_duration_days = jobFormCopy.durationRequired;
    } else if (state.work_duration_days < 1 || state.work_duration_days > 365) {
      errors.work_duration_days = jobFormCopy.durationRange;
    }

    // 5. Daily Timing (1..120 chars)
    const trimmedTiming = state.work_timing?.trim();
    if (!trimmedTiming) {
      errors.work_timing = jobFormCopy.timingRequired;
    }

    // 6. Minimum Experience (0 for fresher, or >= 1 year, <= 50)
    if (!eRaw.trim() || state.min_experience === null || state.min_experience === undefined || isNaN(state.min_experience)) {
      errors.min_experience = jobFormCopy.experienceRequiredErr;
    } else if (state.min_experience < 0 || (state.min_experience > 0 && state.min_experience < 1) || state.min_experience > 50) {
      errors.min_experience = jobFormCopy.experienceRange;
    }

    // 7. Work Site (required UUID)
    if (!state.job_site_id) {
      errors.job_site_id = jobFormCopy.siteRequired;
    }

    return errors;
  }, [jobFormCopy]);

  const currentFormErrors = validateManualJobForm(manualJobState, durationUnit, experienceUnit, durationInputValue, experienceInputValue);
  const isFormReady = Object.keys(currentFormErrors).length === 0;

  // Sync Duration from manualJobState if updated externally
  React.useEffect(() => {
    if (manualJobState.work_duration_days != null) {
      if (manualJobState.work_duration_months != null) {
        setDurationUnit("months");
        setDurationInputValue(String(manualJobState.work_duration_months));
      } else if (manualJobState.work_duration_days >= 365 && manualJobState.work_duration_days % 365 === 0) {
        setDurationUnit("years");
        setDurationInputValue(String(manualJobState.work_duration_days / 365));
      } else if (manualJobState.work_duration_days >= 30 && manualJobState.work_duration_days % 30 === 0) {
        setDurationUnit("months");
        setDurationInputValue(String(manualJobState.work_duration_days / 30));
      } else {
        setDurationUnit("days");
        setDurationInputValue(String(manualJobState.work_duration_days));
      }
    }
  }, [manualJobState.work_duration_days, manualJobState.work_duration_months]);

  // Sync Experience from manualJobState if updated externally
  React.useEffect(() => {
    if (manualJobState.min_experience != null) {
      setExperienceInputValue(String(manualJobState.min_experience));
      setExperienceUnit("years");
    }
  }, [manualJobState.min_experience]);

  const handleDurationChange = (rawVal: string, unit: "days" | "months" | "years") => {
    setDurationInputValue(rawVal);
    const num = parseFloat(rawVal);
    let days: number | null = null;
    let months: number | null = null;

    if (!isNaN(num) && num > 0) {
      if (unit === "days") {
        days = Math.round(num);
      } else if (unit === "months") {
        months = num;
        days = Math.round(num * 30);
      } else if (unit === "years") {
        days = Math.round(num * 365);
      }
    }

    setManualJobState((curr) => ({
      ...curr,
      work_duration_days: days,
      work_duration_months: months,
    }));
  };

  const handleExperienceChange = (rawVal: string, unit: "years" | "months") => {
    setExperienceInputValue(rawVal);
    const num = parseFloat(rawVal);
    let expYears: number | null = null;

    if (!isNaN(num) && num >= 0) {
      if (unit === "years") {
        expYears = num;
      } else if (unit === "months") {
        expYears = num === 0 ? 0 : num / 12;
      }
    }

    setManualJobState((curr) => ({
      ...curr,
      min_experience: expYears,
    }));
  };

  const handleSetFresher = () => {
    setExperienceInputValue("0");
    setExperienceUnit("years");
    setManualJobState((curr) => ({
      ...curr,
      min_experience: 0,
    }));
  };

  const handleAddSkill = (customSkill?: string) => {
    const raw = (customSkill ?? newSkillInput).trim();
    if (!raw) return;
    const currentSkills = manualJobState.required_skills || [];
    if (currentSkills.some((s) => s.toLowerCase() === raw.toLowerCase())) {
      toast.error(jobFormCopy.skillAlreadyAdded);
      return;
    }
    const updatedSkills = [...currentSkills, raw];
    setManualJobState((curr) => ({ ...curr, required_skills: updatedSkills }));
    setNewSkillInput("");
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    const updatedSkills = (manualJobState.required_skills || []).filter((s) => s !== skillToRemove);
    setManualJobState((curr) => ({ ...curr, required_skills: updatedSkills }));
  };

  const handleFieldBlur = (fieldName: string) => {
    setTouchedFields((prev) => ({ ...prev, [fieldName]: true }));
  };

  // Direct manual job creation handler
  const handleCreateJobManual = async () => {
    const errors = validateManualJobForm(manualJobState, durationUnit, experienceUnit, durationInputValue, experienceInputValue);
    setFormErrors(errors);
    setTouchedFields({
      trade_id: true,
      headcount_required: true,
      max_daily_salary: true,
      wage_period_days: true,
      work_duration_days: true,
      work_timing: true,
      min_experience: true,
      job_site_id: true,
    });

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstKey = errorKeys[0];
      const errorMsg = errors[firstKey];
      toast.error(errorMsg);

      const fieldElement = document.getElementById(`field-${firstKey}`);
      if (fieldElement) {
        fieldElement.scrollIntoView({ behavior: "smooth", block: "center" });
        if (fieldElement instanceof HTMLInputElement || fieldElement instanceof HTMLSelectElement) {
          fieldElement.focus();
        }
      }
      return;
    }

    // Ref guard: state updates are async, so a fast double click could otherwise submit twice.
    if (isJobSaving || manualSubmitInFlightRef.current) return;
    manualSubmitInFlightRef.current = true;
    setIsJobSaving(true);

    try {
      const payload = {
        job_site_id: manualJobState.job_site_id!,
        // The API still requires a title; it is the Worker Type (single input for the employer).
        title: manualJobState.trade_id!.trim(),
        trade_id: manualJobState.trade_id!.trim(),
        headcount_required: Number(manualJobState.headcount_required),
        // The API stores the wage as entered and derives max_daily_salary itself; the daily
        // equivalent is also sent so a not-yet-updated backend still records a correct figure.
        wage_amount: Number(manualJobState.max_daily_salary),
        wage_period: manualJobState.wage_period || "DAY",
        ...(manualJobState.wage_period === "CUSTOM" ? { wage_period_days: Number(manualJobState.wage_period_days) } : {}),
        max_daily_salary: dailyWageEquivalent(
          Number(manualJobState.max_daily_salary),
          manualJobState.wage_period || "DAY",
          manualJobState.wage_period_days,
        ),
        work_duration_days: Number(manualJobState.work_duration_days),
        work_timing: manualJobState.work_timing!.trim(),
        min_experience: Number(manualJobState.min_experience),
        required_skills: manualJobState.required_skills || [],
      };

      const response = await apiClient.post<Job>("/api/v1/jobs", payload, { withCredentials: true });
      setJobs((current) => [response.data, ...current.filter((job) => job.id !== response.data.id)]);

      try {
        const summaryResponse = await apiClient.get<JobMatchSummary[]>('/api/v1/jobs/match-summary', { withCredentials: true });
        setJobMatchSummaries(Object.fromEntries(summaryResponse.data.map((summary) => [summary.job_id, summary])));
        setJobMatchSummaryState("FOUND");
      } catch {
        setJobMatchSummaryState("ERROR");
      }
      void loadAvailableWorkerCount();

      toast.success("Job created successfully!");

      // Reset form state cleanly
      setManualJobState({ required_skills: [], wage_period: "DAY" });
      setDurationInputValue("");
      setExperienceInputValue("");
      setNewSkillInput("");
      setTouchedFields({});
      setFormErrors({});
    } catch (err: any) {
      const message = err.response?.data?.detail || "Unable to create job";
      toast.error(message);
    } finally {
      manualSubmitInFlightRef.current = false;
      setIsJobSaving(false);
    }
  };

  const scrollToAssistant = () => {
    setIsWorkSiteModalOpen(false);
    setWorkSiteModalMode(null);
    document.getElementById("job-assistant")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openWorkSiteModal = (mode: Exclude<WorkSiteModalMode, null>) => {
    setSiteError("");
    setSiteLocationNotice("");
    setWorkSiteModalMode(mode);
    setIsWorkSiteModalOpen(true);
  };

  const resetWorkSiteForm = () => {
    siteLocationAcquisitionRef.current?.abort();
    siteLocationAcquisitionRef.current = null;
    setSiteForm({ name: "", address: "", city: "", state: "", pincode: "", latitude: "", longitude: "" });
    setSelectedSiteLocation(null);
    setSiteError("");
    setSiteLocationNotice("");
  };

  const closeWorkSiteModal = () => {
    if (isSiteSaving) return;
    if (workSiteModalMode === "create") resetWorkSiteForm();
    setIsWorkSiteModalOpen(false);
    setWorkSiteModalMode(null);
  };

  const startCreateWorkSite = () => {
    resetWorkSiteForm();
    setWorkSiteModalMode("create");
  };

  const handleOpenJobSiteSelector = () => openWorkSiteModal("site");

  const loadEmployerProfile = React.useCallback(async () => {
    if (!user || user.role !== "EMPLOYER") return;
    try {
      const response = await apiClient.get<EmployerProfile>("/api/v1/employers/me", { withCredentials: true });
      setEmployerProfile(response.data);
    } catch {
      // Existing dashboard loaders remain authoritative for their own errors.
    }
  }, [user]);

  const loadAvailableWorkerCount = React.useCallback(async () => {
    try {
      const response = await apiClient.get<{ count: number; active_count: number }>("/api/v1/employers/me/available-worker-count", { withCredentials: true });
      setAvailableWorkerCount(response.data.count);
      setActiveWorkerCount(response.data.active_count);
    } catch {
      setAvailableWorkerCount(0);
      setActiveWorkerCount(0);
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/employer/auth");
    }

    if (!isLoading && user && user.role !== "EMPLOYER") {
      router.replace("/");
    }

    // If onboarding is not complete, redirect to onboarding
    if (!isLoading && user && nextStep !== "DASHBOARD") {
      router.replace("/employer/onboarding");
    }
  }, [user, isLoading, nextStep, router]);

  useEffect(() => {
    if (isLoading || !user || user.role !== "EMPLOYER") return;

    void Promise.resolve().then(loadEmployerProfile);

    void loadAvailableWorkerCount();

    const loadJobSites = async () => {
      setIsSiteLoading(true);
      try {
        const response = await apiClient.get<JobSite[]>("/api/v1/job-sites/me", {
          withCredentials: true,
        });
        setJobSites(response.data);
        setSiteError("");
      } catch (err: any) {
        setSiteError(err.response?.data?.detail || "Unable to load work sites");
      } finally {
        setIsSiteLoading(false);
      }
    };

    loadJobSites();

    const loadJobs = async () => {
      setIsHiringJobsLoading(true);
      setHiringJobsError("");
      try {
        const response = await apiClient.get<Job[]>("/api/v1/jobs", {
          withCredentials: true,
        });
        setJobs(response.data);
        try {
          const summaryResponse = await apiClient.get<JobMatchSummary[]>('/api/v1/jobs/match-summary', { withCredentials: true });
          setJobMatchSummaries(Object.fromEntries(summaryResponse.data.map((summary) => [summary.job_id, summary])));
          setJobMatchSummaryState("FOUND");
        } catch {
          setJobMatchSummaries({});
          setJobMatchSummaryState("ERROR");
        }
      } catch {
        setHiringJobsError("Unable to load your jobs. Retry before discovering candidates.");
      } finally {
        setIsHiringJobsLoading(false);
      }
    };

    loadJobs();
  }, [dashboardReloadToken, isLoading, loadAvailableWorkerCount, loadEmployerProfile, user]);

  useEffect(() => {
    if (isLoading || !user || user.role !== "EMPLOYER") return;
    let lastRefreshAt = 0;
    const refreshDashboard = () => {
      // Skip the refresh caused by closing the attach-file dialog (see fileDialogOpenRef).
      if (fileDialogOpenRef.current) {
        fileDialogOpenRef.current = false;
        return;
      }
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastRefreshAt < 1000) return;
      lastRefreshAt = now;
      setDashboardReloadToken((current) => current + 1);
    };
    window.addEventListener("focus", refreshDashboard);
    document.addEventListener("visibilitychange", refreshDashboard);
    return () => {
      window.removeEventListener("focus", refreshDashboard);
      document.removeEventListener("visibilitychange", refreshDashboard);
    };
  }, [isLoading, user]);

  // Handle return from Cashfree checkout for Individual Commission
  React.useEffect(() => {
    if (isLoading || !user || user.role !== "EMPLOYER") return;
    const urlParams = new URLSearchParams(window.location.search);
    const orderId = urlParams.get("order_id");
    const storedPending = sessionStorage.getItem("gleska_pending_commission");
    if (!storedPending) return;

    let pendingData: { jobId: string; workerProfileId: string; orderId?: string } | null = null;
    try {
      pendingData = JSON.parse(storedPending);
    } catch {
      return;
    }

    if (!pendingData || !pendingData.jobId || !pendingData.workerProfileId || !pendingData.orderId) {
      return;
    }

    if (!orderId) {
      window.setTimeout(() => {
        setCommissionRecovery({
          orderId: pendingData.orderId!,
          jobId: pendingData.jobId!,
          workerProfileId: pendingData.workerProfileId!,
          status: "PENDING",
        });
        setJobViewMode("workers");
        setSelectedJobId(pendingData.jobId!);
      }, 0);
      return;
    }

    if (pendingData.orderId !== orderId) {
      toast.error("Payment return did not match the pending worker selection.", { id: "commission-verify" });
      window.setTimeout(() => {
        setJobMatchesError("Payment return did not match the pending worker selection. The worker was not dispatched.");
      }, 0);
      return;
    }

    const { jobId, workerProfileId } = pendingData;

    const resumeDispatch = async () => {
      // Keep the recovery record until verification and dispatch reach a terminal success.
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);

      toast.loading("Verifying commission payment...", { id: "commission-verify" });
      try {
        const verifyRes = await apiClient.post<{ status: string }>(
          `/api/v1/payments/verify/${encodeURIComponent(orderId)}`,
          {},
          { withCredentials: true }
        );

        if (verifyRes.data.status === "SUCCESS") {
          toast.loading("Payment verified! Dispatching worker...", { id: "commission-verify" });
          await dispatchPaidCommission(jobId, workerProfileId);
          sessionStorage.removeItem("gleska_pending_commission");
          setCommissionRecovery(null);
          toast.success("Payment verified and worker dispatched.", { id: "commission-verify" });
        } else if (verifyRes.data.status === "PENDING") {
          setCommissionRecovery({ orderId, jobId, workerProfileId, status: "PENDING" });
          toast.info("Payment is pending confirmation. Return here to retry verification once it completes.", { id: "commission-verify" });
        } else {
          setCommissionRecovery({ orderId, jobId, workerProfileId, status: verifyRes.data.status as "FAILED" | "CANCELLED" | "EXPIRED" });
          toast.error(`Payment ${verifyRes.data.status.toLowerCase()}. Worker was not dispatched.`, { id: "commission-verify" });
        }
      } catch (err: any) {
        const detail = err?.response?.data?.detail;
        setCommissionRecovery({ orderId, jobId, workerProfileId, status: "FAILED" });
        toast.error(typeof detail === "string" ? `${detail}. Retry from this dashboard.` : "Payment verification or dispatch failed. Retry from this dashboard.", { id: "commission-verify" });
      }
    };

    void resumeDispatch();
  }, [isLoading, user]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#eef1fb] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={40} className="animate-spin text-blue-600" />
          <p className="text-slate-600 dark:text-slate-400">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const isSiteCoordinatesValid = Boolean(
    selectedSiteLocation
    && selectedSiteLocation.address.trim().length > 0
    && Number.isFinite(selectedSiteLocation.latitude)
    && Number.isFinite(selectedSiteLocation.longitude)
    && selectedSiteLocation.latitude >= -90
    && selectedSiteLocation.latitude <= 90
    && selectedSiteLocation.longitude >= -180
    && selectedSiteLocation.longitude <= 180
    && !(selectedSiteLocation.latitude === 0 && selectedSiteLocation.longitude === 0),
  );
  const canSubmitSite = siteForm.name.trim().length > 0 && isSiteCoordinatesValid;

  const handleSiteSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!siteForm.name.trim() || !selectedSiteLocation || !isSiteCoordinatesValid) {
      const message = !siteForm.name.trim()
        ? "Enter a site name before adding a work site."
        : "Select a valid location before adding a work site.";
      setSiteError(message);
      toast.error(message);
      return;
    }
    const { latitude, longitude } = selectedSiteLocation;

    setIsSiteSaving(true);
    setSiteError("");
    try {
      const response = await apiClient.post<JobSite>("/api/v1/job-sites/", {
        name: siteForm.name.trim(),
        address: siteForm.address,
        city: siteForm.city || null,
        state: siteForm.state || null,
        pincode: siteForm.pincode || null,
        latitude,
        longitude,
        location_source: selectedSiteLocation.location_source,
      }, { withCredentials: true });
      setJobSites((current) => [response.data, ...current]);
      setSelectedJobSiteId(response.data.id);
      setSelectedJobSite(response.data);
      setManualJobState((current) => ({ ...current, job_site_id: response.data.id, job_site_name: response.data.name }));
      setSiteForm({ name: "", address: "", city: "", state: "", pincode: "", latitude: "", longitude: "" });
      setSelectedSiteLocation(null);
      setSiteLocationNotice("");
      setIsWorkSiteModalOpen(false);
      setWorkSiteModalMode(null);
      toast.success("Work site added");
    } catch (err: any) {
      const message = err.response?.data?.detail || "Unable to add work site";
      setSiteError(message);
      toast.error(message);
    } finally {
      setIsSiteSaving(false);
    }
  };

  const selectSiteLocation = (location: LocationSelection) => {
    setSelectedSiteLocation(location);
    setSiteError("");
    setSiteLocationNotice("");
    setSiteForm((current) => ({
      ...current,
      address: location.address,
      city: location.city || "",
      state: location.state || "",
      pincode: location.pincode || "",
      latitude: String(location.latitude),
      longitude: String(location.longitude),
    }));
  };

  const selectJobSite = (site: JobSite) => {
    setSelectedJobSiteId(site.id);
    setSelectedJobSite(site);
    setHiringSelectedJobSiteId(site.id);
    setManualJobState((current) => ({
      ...current,
      job_site_id: site.id,
      job_site_name: site.name,
    }));
    setIsWorkSiteModalOpen(false);
    setWorkSiteModalMode(null);
  };

  const useCurrentSiteLocation = async (): Promise<LocationSelection> => {
    const controller = new AbortController();
    siteLocationAcquisitionRef.current?.abort();
    siteLocationAcquisitionRef.current = controller;
    try {
      const coordinates = await watchBrowserLocation({ policy: "ADDRESS", signal: controller.signal });
      let reverseGeocodeFailed = false;
      let location: LocationSelection = {
        address: "",
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        accuracy_m: coordinates.accuracy,
        location_source: "GPS",
      };
      try {
        const response = await apiClient.get<{
          address: string;
          locality?: string | null;
          city?: string | null;
          state?: string | null;
          pincode?: string | null;
        }>("/api/v1/locations/reverse", {
          params: { latitude: coordinates.latitude, longitude: coordinates.longitude },
          signal: controller.signal,
        });
        if (controller.signal.aborted) throw new DOMException("Location request cancelled", "AbortError");
        if (!response.data.address?.trim()) throw new Error("Reverse geocoding returned no address.");
        location = {
          ...location,
          address: response.data.address.trim(),
          locality: response.data.locality || null,
          city: response.data.city || null,
          state: response.data.state || null,
          pincode: response.data.pincode || null,
        };
      } catch (error) {
        if (controller.signal.aborted) throw error;
        reverseGeocodeFailed = true;
      }
      if (controller.signal.aborted) throw new DOMException("Location request cancelled", "AbortError");
      selectSiteLocation(location);
      if (reverseGeocodeFailed) {
        setSiteLocationNotice("Coordinates were obtained, but the address could not be looked up. Enter the site address below.");
      }
      setSiteError("");
      return location;
    } finally {
      if (siteLocationAcquisitionRef.current === controller) siteLocationAcquisitionRef.current = null;
    }
  };

  const invalidateSiteLocation = () => {
    setSelectedSiteLocation(null);
    setSiteLocationNotice("");
    setSiteForm((current) => ({ ...current, city: "", state: "", pincode: "", latitude: "", longitude: "" }));
  };

  const handleSiteLocationQueryChange = (query: string) => {
    invalidateSiteLocation();
    setSiteError("");
    setSiteForm((current) => ({ ...current, address: query }));
  };

  const handleSiteDelete = async (siteId: string) => {
    try {
      await apiClient.delete(`/api/v1/job-sites/${siteId}`, { withCredentials: true });
      setJobSites((current) => current.filter((site) => site.id !== siteId));
      if (selectedJobSiteId === siteId) {
        setSelectedJobSiteId("");
        setSelectedJobSite(null);
        setManualJobState((current) => ({ ...current, job_site_id: null, job_site_name: null }));
      }
      toast.success("Work site removed");
    } catch (err: any) {
      const message = err.response?.data?.detail || "Unable to remove work site";
      setSiteError(message);
      toast.error(message);
    }
  };

  const closeJobDetails = () => {
    selectedJobRequestRef.current += 1;
    setJobViewMode(null);
    setSelectedJobId(null);
    setSelectedJob(null);
    setIsJobDetailsLoading(false);
    setJobDetailsError("");
    setJobMatches(null);
    setIsJobMatchesLoading(false);
    setJobMatchesError("");
  };

  const handleViewJobDetails = async (jobId: string) => {
    const requestId = selectedJobRequestRef.current + 1;
    selectedJobRequestRef.current = requestId;
    setJobViewMode("details");
    setSelectedJobId(jobId);
    setSelectedJob(null);
    setJobDetailsError("");
    setJobMatches(null);
    setJobMatchesError("");
    setIsJobMatchesLoading(false);
    setIsJobDetailsLoading(true);
    try {
      const response = await apiClient.get<JobDetails>(`/api/v1/jobs/${jobId}`, { withCredentials: true });
      if (selectedJobRequestRef.current !== requestId) return;
      setSelectedJob(response.data);
    } catch (err: any) {
      if (selectedJobRequestRef.current !== requestId) return;
      setJobDetailsError(err.response?.data?.detail || "Unable to load job details");
    } finally {
      if (selectedJobRequestRef.current === requestId) setIsJobDetailsLoading(false);
    }
  };

  const handleViewJobWorkers = async (jobId: string) => {
    const requestId = selectedJobRequestRef.current + 1;
    selectedJobRequestRef.current = requestId;
    setJobViewMode("workers");
    setSelectedJobId(jobId);
    setSelectedJob(null);
    setJobDetailsError("");
    setJobMatches(null);
    setJobMatchesError("");
    setIsJobDetailsLoading(false);
    setIsJobMatchesLoading(true);
    try {
      const matchesResponse = await apiClient.get<JobMatches>(`/api/v1/jobs/${jobId}/matches`, { withCredentials: true });
      if (selectedJobRequestRef.current !== requestId) return;
      setJobMatches(matchesResponse.data);
    } catch (error: unknown) {
      if (selectedJobRequestRef.current !== requestId) return;
      const detail = isAxiosError<{ detail?: unknown }>(error)
        ? error.response?.data?.detail
        : null;
      setJobMatchesError(typeof detail === "string"
        ? `Matching workers could not be refreshed (${detail}). Try again.`
        : "Matching workers could not be loaded. Check your connection and retry.");
    } finally {
      if (selectedJobRequestRef.current === requestId) setIsJobMatchesLoading(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (!window.confirm("Stop searching for workers and cancel this job? Existing matches will no longer be active.")) return;
    setLifecycleUpdatingJobId(jobId);
    try {
      const response = await apiClient.post<Job>(`/api/v1/jobs/${jobId}/cancel`, {}, { withCredentials: true });
      setJobs((current) => current.map((job) => job.id === jobId ? response.data : job));
      if (selectedJob?.id === jobId) setSelectedJob((current) => current ? { ...current, ...response.data } : current);
      const [summaryResponse, jobsResponse] = await Promise.all([
        apiClient.get<JobMatchSummary[]>("/api/v1/jobs/match-summary", { withCredentials: true }),
        apiClient.get<Job[]>("/api/v1/jobs", { withCredentials: true }),
      ]);
      setJobMatchSummaries(Object.fromEntries(summaryResponse.data.map((summary) => [summary.job_id, summary])));
      setJobs(jobsResponse.data);
      toast.success("Job cancelled");
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Unable to cancel this job.");
    } finally {
      setLifecycleUpdatingJobId(null);
    }
  };

  async function handleRevealContact(jobId: string, workerProfileId: string) {
    const contactKey = `${jobId}:${workerProfileId}`;
    setRevealingContactId(contactKey);
    setContactErrors((prev) => ({ ...prev, [contactKey]: "" }));
    try {
      const { data } = await apiClient.get<{ worker_profile_id: string; name?: string | null; mobile?: string | null; email?: string | null }>(
        `/api/v1/jobs/${jobId}/workers/${workerProfileId}/contact`,
        { withCredentials: true },
      );
      setRevealedContacts((prev) => ({ ...prev, [contactKey]: { name: data.name, mobile: data.mobile, email: data.email } }));
    } catch (error) {
      const message = isAxiosError(error) && error.response
        ? "Could not load contact. Only selected workers have contact details."
        : "Could not load contact. Please check your connection and try again.";
      setContactErrors((prev) => ({ ...prev, [contactKey]: message }));
    } finally {
      setRevealingContactId(null);
    }
  }

  async function dispatchPaidCommission(jobId: string, workerProfileId: string) {
    const response = await apiClient.post<{ match_id: string; worker_profile_id: string; match_status: string; job_status: string; accepted_count: number }>(
      `/api/v1/jobs/${jobId}/matches/accept`,
      { worker_profile_id: workerProfileId },
      { withCredentials: true },
    );
    setHiringCandidateDecisionStatuses((current) => ({
      ...current,
      [workerProfileId]: response.data.match_status,
    }));

    const requestId = selectedJobRequestRef.current + 1;
    selectedJobRequestRef.current = requestId;
    setJobViewMode("workers");
    setSelectedJobId(jobId);
    setJobMatchesError("");
    setSelectedJob((current) => current && current.id === jobId
      ? { ...current, status: response.data.job_status }
      : current);
    setJobs((current) => current.map((job) => job.id === jobId
      ? { ...job, status: response.data.job_status }
      : job));

    const [jobResult, matchesResult, summaryResult, jobsResult] = await Promise.allSettled([
      apiClient.get<JobDetails>(`/api/v1/jobs/${jobId}`, { withCredentials: true }),
      apiClient.get<JobMatches>(`/api/v1/jobs/${jobId}/matches`, { withCredentials: true }),
      apiClient.get<JobMatchSummary[]>("/api/v1/jobs/match-summary", { withCredentials: true }),
      apiClient.get<Job[]>("/api/v1/jobs", { withCredentials: true }),
    ]);

    if (selectedJobRequestRef.current !== requestId) return;
    if (jobResult.status === "fulfilled") setSelectedJob(jobResult.value.data);
    if (matchesResult.status === "fulfilled") setJobMatches(matchesResult.value.data);
    if (summaryResult.status === "fulfilled") {
      setJobMatchSummaries(Object.fromEntries(summaryResult.value.data.map((summary) => [summary.job_id, summary])));
      setJobMatchSummaryState("FOUND");
    }
    if (jobsResult.status === "fulfilled") setJobs(jobsResult.value.data);
  }

  async function startCommissionPayment(jobId: string, workerProfileId: string) {
    if (commissionOrderInFlightRef.current) return;
    commissionOrderInFlightRef.current = true;
    try {
      const orderRes = await apiClient.post<{ payment_session_id: string; order_id: string }>(
        "/api/v1/payments/employer/create-commission-order",
        { job_id: jobId, worker_profile_id: workerProfileId },
        { withCredentials: true },
      );
      const cashfree = await loadCashfree();
      const mode = process.env.NEXT_PUBLIC_CASHFREE_ENV === "production" ? "production" : "sandbox";
      sessionStorage.setItem("gleska_pending_commission", JSON.stringify({ jobId, workerProfileId, orderId: orderRes.data.order_id }));
      await cashfree({ mode }).checkout({ paymentSessionId: orderRes.data.payment_session_id, redirectTarget: "_self" });
    } finally {
      commissionOrderInFlightRef.current = false;
    }
  }

  // ---- Recents: saved Hiring conversations (server-side, per user + business) ----------------------
  const openHiringRecent = (conversationId: string) => {
    if (hiringSendInFlightRef.current || isHiringConversationLoading) return;
    if (conversationId !== hiringConversationId) {
      if (user?.id) window.localStorage.setItem(`gleska_hiring_agent_conversation:${user.id}`, conversationId);
      // Restores history, draft, worksite, job scope and submission state. Nothing is re-submitted:
      // a created job's conversation comes back without a confirmation token.
      void loadHiringConversation(conversationId);
    }
    setCreateJobTab("ai");
  };

  const renameHiringRecent = async (conversationId: string, title: string) => {
    const updated = await hiringAgentApi.renameConversation(conversationId, title);
    setHiringRecents((current) => current.map((item) => item.conversation_id === conversationId ? { ...item, title: updated.title } : item));
    // Rename bumps the conversation revision; reload the open one so the next message isn't rejected as stale.
    if (conversationId === hiringConversationId) void loadHiringConversation(conversationId, hiringJobId);
  };

  const deleteHiringRecent = async (conversationId: string) => {
    await hiringAgentApi.deleteConversation(conversationId);
    setHiringRecents((current) => current.filter((item) => item.conversation_id !== conversationId));
    if (conversationId === hiringConversationId) startNewHiringConversation();
  };

  const startNewHiringConversation = () => {
    if (hiringSendInFlightRef.current || isHiringConversationLoading) return;
    if (user?.id) {
      window.localStorage.removeItem(`gleska_hiring_agent_conversation:${user.id}`);
    }
    setHiringConversationId(null);
    setHiringStateRevision(0);
    setHiringJobId("");
    setHiringSelectedJobSiteId("");
    setHiringCandidates([]);
    setHiringCandidateStatus("NOT_RETRIEVED");
    setHiringCandidateNote(null);
    setHiringCandidateRetrievedAt(null);
    setHiringJobDraft({ required_skills: [] });
    setHiringJobSiteName(null);
    setHiringConfirmationToken(null);
    setHiringCreatedJobId(null);
    setHiringPendingAction(null);
    setHiringLastUserMessage("");
    setHiringConversationError("");
    setHiringHistory([{
      role: "assistant",
      content: "Tell me which employees you need, or ask about one of your existing jobs. I can prepare the requirement and show matching candidates.",
    }]);
    setHiringAgentInput("");
  };

  const handleHiringJobSelection = (jobId: string) => {
    if (hiringConversationId && hiringJobId && jobId !== hiringJobId) {
      setHiringConversationError("This conversation is already linked to another job. Start a new chat before selecting a different job.");
      return;
    }
    setHiringJobId(jobId);
    setHiringCandidates([]);
    setHiringCandidateStatus("NOT_RETRIEVED");
    setHiringCandidateNote(null);
    setHiringCandidateRetrievedAt(null);
    setHiringConversationError("");
  };

  const handleEditExtractedDataInManualForm = () => {
    setManualJobState((prev) => ({
      ...prev,
      title: hiringJobDraft.title || prev.title,
      trade_id: hiringJobDraft.trade_id || prev.trade_id || hiringJobDraft.title || null,
      headcount_required: hiringJobDraft.headcount_required ?? prev.headcount_required,
      max_daily_salary: hiringJobDraft.wage_amount != null ? Number(hiringJobDraft.wage_amount) : hiringJobDraft.max_daily_salary ?? prev.max_daily_salary,
      wage_period: hiringJobDraft.wage_amount != null ? hiringJobDraft.wage_period || "DAY" : hiringJobDraft.max_daily_salary != null ? "DAY" : prev.wage_period,
      wage_period_days: hiringJobDraft.wage_amount != null ? hiringJobDraft.wage_period_days ?? null : prev.wage_period_days,
      work_duration_days: hiringJobDraft.work_duration_days ?? prev.work_duration_days,
      work_timing: hiringJobDraft.work_timing || prev.work_timing,
      min_experience: hiringJobDraft.min_experience ?? prev.min_experience,
      job_site_id: hiringSelectedJobSiteId || prev.job_site_id,
      job_site_name: hiringJobSiteName || (jobSites.find((site) => site.id === hiringSelectedJobSiteId)?.name) || prev.job_site_name,
      required_skills: (hiringJobDraft.required_skills && hiringJobDraft.required_skills.length > 0)
        ? hiringJobDraft.required_skills
        : prev.required_skills,
    }));
    if (hiringJobDraft.work_duration_days != null) {
      setDurationInputValue(String(hiringJobDraft.work_duration_days));
      setDurationUnit("days");
    }
    if (hiringJobDraft.min_experience != null) {
      setExperienceInputValue(String(hiringJobDraft.min_experience));
      setExperienceUnit("years");
    }
    if (hiringSelectedJobSiteId) {
      setSelectedJobSiteId(hiringSelectedJobSiteId);
      const site = jobSites.find((s) => s.id === hiringSelectedJobSiteId);
      if (site) setSelectedJobSite(site);
    }
    setCreateJobTab("manual");
  };

  const handleSendHiringAgentMessage = async (
    messageText = hiringAgentInput,
    options?: { confirmed_action_id?: string; cancel_action_id?: string }
  ) => {
    const text = messageText.trim();
    const hasAttachments = hiringAttachedFiles.length > 0;
    if ((!text && !hasAttachments) || hiringSendInFlightRef.current || isHiringConversationLoading) return;
    const consumesInput = text === hiringAgentInput.trim();
    const selectedJobId = hiringJobId;
    hiringSendInFlightRef.current = true;
    if (consumesInput) setHiringAgentInput("");
    setHiringConversationError("");

    const uploadedFileKeys: { file_key: string; filename: string }[] = [];
    if (hasAttachments) {
      try {
        for (const file of hiringAttachedFiles) {
          const formData = new FormData();
          formData.append("file", file);
          const uploadResp = await apiClient.post<{ file_key: string; filename: string }>(
            "/api/v1/jobs/assistant/agent/upload",
            formData,
            { withCredentials: true, headers: { "Content-Type": "multipart/form-data" } },
          );
          uploadedFileKeys.push({
            file_key: uploadResp.data.file_key,
            filename: uploadResp.data.filename,
          });
        }
      } catch {
        setHiringConversationError("Failed to upload one or more attachments. Please try again.");
        hiringSendInFlightRef.current = false;
        return;
      }
    }

    const fileContext = uploadedFileKeys.length
      ? "\n\n[Attached files for analysis: " +
        uploadedFileKeys.map((f) => `${f.filename} (file_key: ${f.file_key})`).join(", ") +
        "]"
      : "";
    const finalMessage = (text || "Please analyze the attached file(s).") + fileContext;

    const displayText = text + (uploadedFileKeys.length ? ` (${uploadedFileKeys.length} file${uploadedFileKeys.length === 1 ? "" : "s"} attached)` : "");
    setHiringLastUserMessage(text);
    setHiringHistory((current) => [...current, { role: "user", content: displayText }]);
    setIsHiringAgentSending(true);
    try {
      const response = await apiClient.post<HiringAgentConversation>(
        "/api/v1/jobs/assistant/agent/message",
        {
          message: finalMessage,
          conversation_id: hiringConversationId,
          job_id: hiringJobId || undefined,
          selected_job_site_id: hiringSelectedJobSiteId || undefined,
          state_revision: hiringConversationId ? hiringStateRevision : undefined,
          confirmed_action_id: options?.confirmed_action_id ?? undefined,
          cancel_action_id: options?.cancel_action_id ?? undefined,
        },
        { withCredentials: true },
      );
      const data = response.data;
      const isErrorResponse = data.assistant_message === "I couldn't complete that request just now. Please try again."
        || (data.assistant_message?.includes("temporarily at its usage limit") ?? false);
      if (!isErrorResponse) setHiringLastUserMessage("");
      applyHiringConversation(data);
      if (user?.id) {
        window.localStorage.setItem(
          `gleska_hiring_agent_conversation:${user.id}`,
          data.conversation_id,
        );
      }
    } catch (error: unknown) {
      const detail = isAxiosError<{ detail?: unknown }>(error)
        ? error.response?.data?.detail
        : undefined;
      const stale = detail === "STALE_ASSISTANT_STATE";
      let savedHistory = hiringHistory;
      let conversationReloaded = false;
      if (hiringConversationId) {
        try {
          const { data } = await apiClient.get<HiringAgentConversation>(
            `/api/v1/jobs/assistant/agent/${encodeURIComponent(hiringConversationId)}`,
            { withCredentials: true },
          );
          applyHiringConversation(data);
          setHiringJobId(data.job_id || selectedJobId);
          savedHistory = data.history;
          conversationReloaded = true;
        } catch {
          // Keep the last known history and selected job if refresh is unavailable.
        }
      }
      if (consumesInput) setHiringAgentInput(text);
      let recoverableError = "Couldn't reach the AI Assistant. Your message is preserved in the input; retry when the connection is available.";
      if (stale) {
        recoverableError = conversationReloaded
          ? "This conversation changed elsewhere. The latest saved state has been loaded; review your message and resend it."
          : "This conversation changed elsewhere, but the latest saved state couldn't be reloaded. Your message and job selection are preserved; retry loading the conversation before resending.";
      } else if (detail === "JOB_NOT_SEARCHING") {
        recoverableError = "This job is no longer searching for workers. Your job selection and message are preserved; choose an eligible searching job in a new chat.";
      } else if (detail === "CONVERSATION_JOB_MISMATCH") {
        recoverableError = "This conversation is linked to a different job. Your job selection and message are preserved; start a new chat to use another job.";
      } else if (isAxiosError(error) && error.response?.status === 404) {
        recoverableError = "The selected job or conversation is no longer available. Your job selection and message are preserved; refresh jobs or start a new chat.";
      } else if (isAxiosError(error) && error.response?.status === 402) {
        recoverableError = "Your account needs an active subscription to continue. Your message is preserved in the input.";
      } else if (isAxiosError(error) && error.response?.status === 403) {
        recoverableError = "You aren't authorized to use this conversation. Your message is preserved in the input.";
      } else if (isAxiosError(error) && error.response?.status === 429) {
        recoverableError = "The AI Assistant is temporarily at its usage limit. Your message is preserved in the input; try again later.";
      }
      setHiringConversationError(recoverableError);
      setHiringHistory([
        ...savedHistory,
        {
          role: "assistant",
          content: recoverableError,
        },
      ]);
    } finally {
      setIsHiringAgentSending(false);
      hiringSendInFlightRef.current = false;
    }
  };

  const handleApproveAction = async () => {
    if (!hiringPendingAction) return;
    const actionId = hiringPendingAction.action_id;
    setHiringPendingAction(null);
    await handleSendHiringAgentMessage("Approve", { confirmed_action_id: actionId });
  };

  const handleCancelAction = async () => {
    if (!hiringPendingAction) return;
    const actionId = hiringPendingAction.action_id;
    setHiringPendingAction(null);
    await handleSendHiringAgentMessage("Cancel", { cancel_action_id: actionId });
  };

  const HIRING_ACCEPTED_FILE_TYPES = ".pdf,.png,.jpg,.jpeg,.gif,.webp,.mp4,.mov,.webm,.xlsx,.xls,.csv,.pptx,.ppt,.doc,.docx,.txt";
  // "+" menu entries — subsets of the types the assistant upload already accepts.
  const HIRING_UPLOAD_OPTIONS = [
    { key: "photos", label: "Upload photos", accept: ".png,.jpg,.jpeg,.gif,.webp", icon: ImageIcon },
    { key: "videos", label: "Upload videos", accept: ".mp4,.mov,.webm", icon: Video },
    { key: "files", label: "Attach files", accept: HIRING_ACCEPTED_FILE_TYPES, icon: Paperclip },
  ];

  const handleHiringFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    fileDialogOpenRef.current = false;
    // Snapshot the FileList into a real array NOW. Clearing the input below empties the
    // live FileList, and the state updater runs afterwards — reading it then yields nothing.
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;
    setHiringAttachedFiles((prev) => [...prev, ...selected]);
    event.target.value = "";
  };

  const removeHiringAttachedFile = (index: number) => {
    setHiringAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleVoiceRecording = () => {
    if (isVoiceRecording) {
      speechRecognitionRef.current?.stop();
      setIsVoiceRecording(false);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }
    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript as string | undefined;
      if (transcript) {
        setHiringAgentInput((prev) => (prev ? prev + " " + transcript : transcript));
      }
    };
    recognition.onerror = () => {
      setIsVoiceRecording(false);
      toast.error("Could not capture voice. Please check microphone permissions.");
    };
    recognition.onend = () => setIsVoiceRecording(false);
    speechRecognitionRef.current = recognition;
    recognition.start();
    setIsVoiceRecording(true);
  };

  const handleFindHiringCandidates = async () => {
    const selectedJobId = hiringJobId;
    if (
      !selectedJobId
      || !hiringEligibleJobs.some((job) => job.id === selectedJobId)
      || hiringSendInFlightRef.current
      || isHiringConversationLoading
    ) return;

    hiringSendInFlightRef.current = true;
    setHiringConversationError("");
    setIsHiringAgentSending(true);
    try {
      const { data } = await apiClient.post<HiringAgentConversation>(
        "/api/v1/jobs/assistant/agent/discover",
        {
          job_id: selectedJobId,
          conversation_id: hiringConversationId || undefined,
          state_revision: hiringConversationId ? hiringStateRevision : undefined,
        },
        { withCredentials: true },
      );
      applyHiringConversation(data);
      setHiringJobId(data.job_id || selectedJobId);
      if (user?.id) {
        window.localStorage.setItem(
          `gleska_hiring_agent_conversation:${user.id}`,
          data.conversation_id,
        );
      }
    } catch (error: unknown) {
      const detail = isAxiosError<{ detail?: unknown }>(error)
        ? error.response?.data?.detail
        : undefined;
      if (hiringConversationId) {
        try {
          const { data } = await apiClient.get<HiringAgentConversation>(
            `/api/v1/jobs/assistant/agent/${encodeURIComponent(hiringConversationId)}`,
            { withCredentials: true },
          );
          applyHiringConversation(data);
          setHiringJobId(data.job_id || selectedJobId);
        } catch {
          setHiringJobId(selectedJobId);
        }
      }
      if (detail === "STALE_ASSISTANT_STATE") {
        setHiringConversationError("This conversation changed elsewhere. The latest saved state has been loaded; review it and retry candidate discovery.");
      } else if (detail === "JOB_NOT_SEARCHING") {
        setHiringConversationError("This job is no longer searching for workers. Refresh your jobs and select an eligible searching job.");
      } else if (detail === "CONVERSATION_JOB_MISMATCH") {
        setHiringConversationError("This conversation is linked to another job. Start a new chat to discover candidates for this selection.");
      } else if (isAxiosError(error) && error.response?.status === 403) {
        setHiringConversationError("You are not authorized to access this job or conversation. Refresh your jobs and select one you own.");
      } else if (isAxiosError(error) && error.response?.status === 404) {
        setHiringConversationError("The selected job or conversation is no longer available. Refresh jobs and retry.");
      } else {
        setHiringConversationError("Candidate discovery could not complete. Your selected job and chat input are preserved; retry the discovery action.");
      }
    } finally {
      setIsHiringAgentSending(false);
      hiringSendInFlightRef.current = false;
    }
  };

  const handleHiringCandidateDecision = async (
    candidate: HiringAgentCandidate,
    decision: "accept" | "reject",
  ) => {
    const jobId = hiringJobId;
    const workerProfileId = candidate.worker_profile_id;
    if (!workerProfileId || !jobId || !hiringSelectedJobIsEligible || hiringCandidateDecisionWorkerId) return;
    setHiringCandidateDecisionWorkerId(workerProfileId);
    setHiringCandidateDecisionError("");
    try {
      if (decision === "accept") {
        const { data } = await apiClient.post<{ match_status: string; job_status: string }>(
          `/api/v1/jobs/${encodeURIComponent(jobId)}/matches/accept`,
          { worker_profile_id: workerProfileId },
          { withCredentials: true },
        );
        setHiringCandidateDecisionStatuses((current) => ({
          ...current,
          [workerProfileId]: data.match_status,
        }));
        setJobs((current) => current.map((job) => job.id === jobId ? { ...job, status: data.job_status } : job));
        toast.success("Worker selected");
      } else {
        const { data } = await apiClient.post<{ match_status: string }>(
          `/api/v1/jobs/${encodeURIComponent(jobId)}/matches/reject`,
          { worker_profile_id: workerProfileId },
          { withCredentials: true },
        );
        setHiringCandidateDecisionStatuses((current) => ({
          ...current,
          [workerProfileId]: data.match_status,
        }));
        toast.success("Candidate declined for this job");
      }
    } catch (error: unknown) {
      const detail = isAxiosError<{ detail?: unknown }>(error) ? error.response?.data?.detail : undefined;
      if (decision === "accept" && isAxiosError(error) && error.response?.status === 402
        && typeof detail === "object" && detail !== null && "code" in detail
        && detail.code === "COMMISSION_REQUIRED") {
        try {
          await startCommissionPayment(jobId, workerProfileId);
          setHiringCandidateDecisionError("Commission payment is required. Complete checkout and verify payment to finish selecting this worker.");
        } catch {
          setHiringCandidateDecisionError("Unable to start commission payment. Retry the selection from the job's worker matches.");
        }
      } else if (detail === "MATCH_NOT_FOUND" || detail === "MATCH_NOT_PENDING" || detail === "MATCH_EXPIRED" || detail === "WORKER_NOT_ELIGIBLE" || detail === "JOB_NOT_OPEN_FOR_HIRING" || detail === "HEADCOUNT_FILLED") {
        setHiringCandidateDecisionError("This candidate or job is no longer available for that action. Refresh candidate discovery before deciding.");
        void refreshHiringCandidateDecisionStatuses(jobId)
          .then(setHiringCandidateDecisionStatuses)
          .catch(() => setHiringCandidateDecisionError("Candidate statuses could not be refreshed. Retry discovery."));
      } else if (isAxiosError(error) && error.response?.status === 402) {
        setHiringCandidateDecisionError("An active business subscription is required to select this worker.");
      } else {
        setHiringCandidateDecisionError(typeof detail === "string" ? detail : "Unable to update this candidate. Retry after refreshing candidate discovery.");
      }
    } finally {
      setHiringCandidateDecisionWorkerId(null);
    }
  };

  const handleConfirmHiringJob = async () => {
    if (
      !hiringConversationId
      || !hiringConfirmationToken
      || isJobSaving
      || hiringCreatedJobId
    ) return;

    setIsJobSaving(true);
    setHiringConversationError("");
    try {
      const { data } = await apiClient.post<HiringAgentConversation>(
        "/api/v1/jobs/assistant/agent/create",
        {
          conversation_id: hiringConversationId,
          state_revision: hiringStateRevision,
          confirmation_token: hiringConfirmationToken,
        },
        { withCredentials: true },
      );
      applyHiringConversation(data);
      const [jobsResult, summariesResult] = await Promise.allSettled([
        apiClient.get<Job[]>("/api/v1/jobs", { withCredentials: true }),
        apiClient.get<JobMatchSummary[]>("/api/v1/jobs/match-summary", { withCredentials: true }),
      ]);
      if (jobsResult.status === "fulfilled") {
        setJobs(jobsResult.value.data);
        const createdJob = jobsResult.value.data.find((job) => job.id === data.created_job_id);
        if (createdJob?.status === "SEARCHING") {
          setHiringJobId(createdJob.id);
        } else if (data.created_job_id) {
          setHiringConversationError("The job was created, but it is not currently eligible for candidate discovery.");
        }
      }
      if (summariesResult.status === "fulfilled") {
        setJobMatchSummaries(Object.fromEntries(summariesResult.value.data.map((summary) => [summary.job_id, summary])));
        setJobMatchSummaryState("FOUND");
      } else {
        setJobMatchSummaryState("ERROR");
      }
      void loadAvailableWorkerCount();
      toast.success("Job created successfully.");
      if (jobsResult.status === "rejected" || summariesResult.status === "rejected") {
        toast.error("The job was created, but some dashboard details could not be refreshed. Reload the dashboard.");
      }
    } catch (error: unknown) {
      const detail = isAxiosError<{ detail?: unknown }>(error)
        ? error.response?.data?.detail
        : undefined;
      setHiringConversationError(
        detail === "STALE_ASSISTANT_STATE"
          ? "The conversation changed before confirmation. Reload the saved conversation and review the draft before trying again."
          : detail === "JOB_CREATED_CONVERSATION_UPDATE_FAILED"
            ? "The job may have been created, but the conversation couldn't be updated. Check your jobs before trying again."
            : isAxiosError(error) && error.response?.status === 402
              ? "Your account needs an active subscription to create this job. The draft is preserved."
              : "Couldn't complete job creation. Reload the saved conversation and check your jobs before trying again.",
      );
      if (hiringConversationId) {
        void loadHiringConversation(hiringConversationId);
      }
    } finally {
      setIsJobSaving(false);
    }
  };

  const handleSelectWorker = async (jobId: string, workerProfileId: string) => {
    const requestId = selectedJobRequestRef.current;
    setAcceptingWorkerId(workerProfileId);
    setJobMatchesError("");
    try {
      const response = await apiClient.post<{ match_id: string; worker_profile_id: string; match_status: string; job_status: string; accepted_count: number }>(
        `/api/v1/jobs/${jobId}/matches/accept`,
        { worker_profile_id: workerProfileId },
        { withCredentials: true },
      );
      if (selectedJobRequestRef.current !== requestId || selectedJobId !== jobId) return;
      setJobs((current) => current.map((job) => job.id === jobId
        ? { ...job, status: response.data.job_status }
        : job));
      setJobMatchSummaries((current) => {
        const summary = current[jobId];
        if (!summary) return current;
        return {
          ...current,
          [jobId]: {
            ...summary,
            current_match_count: response.data.job_status === "FILLED" ? 0 : summary.current_match_count,
            matching_status: response.data.job_status === "FILLED" ? "NO_MATCHES" : summary.matching_status,
          },
        };
      });
      setJobMatches((current) => current ? {
        ...current,
        matches: current.matches.map((match) => match.worker_profile_id === workerProfileId
          ? { ...match, status: response.data.match_status }
          : match),
      } : current);
      setSelectedJob((current) => current ? { ...current, status: response.data.job_status } : current);
      void loadAvailableWorkerCount();
      void loadEmployerProfile();
      toast.success("Worker selected");
    } catch (err: any) {
      if (selectedJobRequestRef.current !== requestId || selectedJobId !== jobId) return;
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;

      // Individual employer commission required — launch Cashfree checkout
      if (status === 402 && typeof detail === "object" && detail?.code === "COMMISSION_REQUIRED") {
        const { job_id: commissionJobId, worker_profile_id: commissionWorkerId } = detail;
        try {
          await startCommissionPayment(commissionJobId ?? jobId, commissionWorkerId ?? workerProfileId);
        } catch (commErr: any) {
          const commMsg = commErr?.response?.data?.detail;
          setJobMatchesError(typeof commMsg === "string" ? commMsg : "Unable to start commission payment.");
          toast.error(typeof commMsg === "string" ? commMsg : "Unable to start commission payment.");
        }
        return;
      }

      // Business employer subscription required
      if (status === 402 && (typeof detail === "string" && detail.includes("SUBSCRIPTION_REQUIRED"))) {
        toast.error("Active subscription required. Please renew your subscription.");
        setJobMatchesError("Active subscription required. Please renew your subscription.");
        return;
      }

      setJobMatchesError(typeof detail === "string" ? detail : "Unable to select worker right now.");
    } finally {
      setAcceptingWorkerId(null);
    }
  };

  const retryCommissionRecovery = async () => {
    if (!commissionRecovery) return;
    const { orderId, jobId, workerProfileId } = commissionRecovery;
    if (commissionRecovery.status !== "PENDING") {
      try {
        await startCommissionPayment(jobId, workerProfileId);
        setCommissionRecovery(null);
      } catch (err: any) {
        const detail = err?.response?.data?.detail;
        toast.error(typeof detail === "string" ? detail : "Unable to start commission payment.", { id: "commission-verify" });
      }
      return;
    }
    toast.loading("Checking commission payment...", { id: "commission-verify" });
    try {
      const verifyRes = await apiClient.post<{ status: string }>(
        `/api/v1/payments/verify/${encodeURIComponent(orderId)}`,
        {},
        { withCredentials: true },
      );
      if (verifyRes.data.status !== "SUCCESS") {
        setCommissionRecovery({
          orderId,
          jobId,
          workerProfileId,
          status: verifyRes.data.status === "PENDING" ? "PENDING" : verifyRes.data.status as "FAILED" | "CANCELLED" | "EXPIRED",
        });
        toast.info(`Payment is ${verifyRes.data.status.toLowerCase()}.`, { id: "commission-verify" });
        return;
      }

      toast.loading("Payment verified! Dispatching worker...", { id: "commission-verify" });
      await dispatchPaidCommission(jobId, workerProfileId);
      sessionStorage.removeItem("gleska_pending_commission");
      setCommissionRecovery(null);
      toast.success("Payment verified and worker dispatched.", { id: "commission-verify" });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setCommissionRecovery({ orderId, jobId, workerProfileId, status: "FAILED" });
      toast.error(typeof detail === "string" ? detail : "Payment verification or dispatch failed. Retry again.", { id: "commission-verify" });
    }
  }

  const hiringEligibleJobs = jobs.filter((job) => job.status === "SEARCHING");
  // How many of the 8 job details the AI draft has (same rule as the former preview counter).
  const hiringDraftDetailCount = [
    Boolean(hiringJobDraft.title),
    hiringJobDraft.headcount_required != null,
    hiringJobDraft.max_daily_salary != null,
    hiringJobDraft.work_duration_days != null,
    Boolean(hiringJobDraft.work_timing),
    hiringJobDraft.min_experience != null,
    Boolean(hiringJobSiteName || hiringSelectedJobSiteId),
    Boolean(hiringJobDraft.required_skills && hiringJobDraft.required_skills.length > 0),
  ].filter(Boolean).length;
  const hiringSelectedJob = jobs.find((job) => job.id === hiringJobId);
  const hiringSelectedJobIsEligible = hiringEligibleJobs.some((job) => job.id === hiringJobId);

  return (
    <AccountManagementShell
      kind="employer"
      name={employerProfile?.contact_person_name || user.name}
      accountLabel={formatEmployerType(employerProfile?.employer_type)}
      employerType={employerProfile?.employer_type}
      profileHref="/employer/company-profile"
      profilePhotoUrl={displayedProfilePhotoUrl}
      onPostJob={scrollToAssistant}
      onLogout={() => void logout()}
      sidebarSection={({ collapsed, closeMobile, expandSidebar }) => (
        <HiringRecentChats
          conversations={hiringRecents}
          loading={hiringRecentsLoading}
          error={hiringRecentsError}
          activeConversationId={hiringConversationId}
          collapsed={collapsed}
          onExpand={expandSidebar}
          onSelect={(conversationId) => {
            closeMobile();
            openHiringRecent(conversationId);
          }}
          onRename={renameHiringRecent}
          onDelete={deleteHiringRecent}
          onRetry={() => {
            setHiringRecentsLoading(true);
            setHiringRecentsReloadToken((current) => current + 1);
          }}
        />
      )}
    >
      <div className="flex-1 min-w-0">
        <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-12">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-6">
            {/* Subscription */}
            <section className="min-w-0 rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-xs sm:text-base font-semibold sm:font-bold leading-tight">Subscription</h2>
              {employerProfile?.employer_type === "INDIVIDUAL" ? (
                <>
                  <p className={`mt-1.5 sm:mt-5 flex items-start gap-1.5 text-xs sm:text-xl font-bold ${employerProfile.commission_required_for_next_worker ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                    {employerProfile.commission_required_for_next_worker
                      ? <AlertCircle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:h-5 sm:w-5" />
                      : <CheckCircle2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:h-5 sm:w-5" />}
                    <span>{employerProfile.commission_required_for_next_worker ? "Commission required for next worker" : "Free-worker entitlement available"}</span>
                  </p>
                  <p className="mt-1 hidden text-sm text-slate-500 sm:block">
                    {employerProfile.free_workers_used} of {employerProfile.free_worker_limit} free unique workers used
                  </p>
                  <p className="mt-1 hidden text-sm text-slate-500 sm:block">
                    {employerProfile.free_workers_remaining > 0
                      ? `${employerProfile.free_workers_remaining} free workers remaining`
                      : `₹${employerProfile.commission_amount} per additional unique worker`}
                  </p>
                </>
              ) : (
                <>
                  {(() => {
                    // Colour follows the real state; the label (and icon) carry the meaning too.
                    const label = employerProfile?.trial_active ? "FREE TRIAL ACTIVE" : employerProfile?.subscription_active ? "Active" : employerProfile?.payment_required ? "Payment Required" : "Not Active";
                    const tone = employerProfile?.trial_active || employerProfile?.subscription_active
                      ? "text-emerald-700 dark:text-emerald-400"
                      : employerProfile?.payment_required ? "text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-300";
                    const Icon = employerProfile?.trial_active || employerProfile?.subscription_active ? CheckCircle2 : employerProfile?.payment_required ? AlertCircle : MinusCircle;
                    return (
                      <p className={`mt-1.5 sm:mt-5 flex items-start gap-1.5 text-sm sm:text-2xl font-bold leading-tight ${tone}`}>
                        <Icon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:mt-1 sm:h-5 sm:w-5" />
                        <span>{label}</span>
                      </p>
                    );
                  })()}
                  {formatSubscriptionExpiry(employerProfile?.subscription_valid_until) || formatSubscriptionExpiry(employerProfile?.trial_ends_at) ? (
                    <p className="mt-1 hidden text-sm text-slate-500 sm:block">Active until {formatSubscriptionExpiry(employerProfile?.subscription_valid_until) || formatSubscriptionExpiry(employerProfile?.trial_ends_at)}</p>
                  ) : null}
                  <p className="mt-1 hidden text-sm text-slate-500 sm:block">Business Subscription</p>
                </>
              )}
            </section>

            {/* Active Employees: distinct workers hired (accepted) on this business's live jobs —
                active_count from /api/v1/employers/me/available-worker-count. */}
            <section className="min-w-0 rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-xs sm:text-base font-semibold sm:font-bold leading-tight">Active Employees</h2>
              <p className="mt-1.5 sm:mt-5 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
                {activeWorkerCount}
              </p>
            </section>

            {/* Available Matches Card */}
            <section className="min-w-0 rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-xs sm:text-base font-semibold sm:font-bold leading-tight">Available Matches</h2>
              <p className="mt-1.5 sm:mt-5 text-lg sm:text-2xl font-bold text-slate-900 dark:text-white">
                {availableWorkerCount}
              </p>
            </section>
          </div>


          {/* CREATE JOB — UNIFIED TABBED CARD */}
          <div id="job-assistant" className="my-4 sm:my-10 w-full">
            <div className="rounded-3xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">

              {/* ── Card Header: heading (left) · segmented control (centre) · manual-form pills (right) ── */}
              <div className="grid grid-cols-1 items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5 md:grid-cols-[1fr_auto_1fr] dark:border-slate-800">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">{jobFormCopy.createJobTitle}</h2>

                <div role="tablist" aria-label="Create job mode" className="justify-self-center inline-flex rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    role="tab"
                    type="button"
                    aria-selected={createJobTab === "ai"}
                    onClick={() => setCreateJobTab("ai")}
                    className={`rounded-full px-5 py-2 text-sm sm:px-6 sm:text-[15px] font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
                      createJobTab === "ai"
                        ? "bg-[#080808] text-white shadow-sm dark:bg-white dark:text-slate-900"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    AI Assistant
                  </button>
                  <button
                    role="tab"
                    type="button"
                    aria-selected={createJobTab === "manual"}
                    onClick={() => setCreateJobTab("manual")}
                    className={`rounded-full px-5 py-2 text-sm sm:px-6 sm:text-[15px] font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
                      createJobTab === "manual"
                        ? "bg-[#080808] text-white shadow-sm dark:bg-white dark:text-slate-900"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    Manual Form
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 md:justify-self-end">
                  {/* Status badge — shown only on manual tab */}
                  {createJobTab === "manual" && (
                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                      isFormReady
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                    }`}>
                      {isFormReady ? jobFormCopy.ready : `${jobFormCopy.incomplete} (${Object.keys(currentFormErrors).length})`}
                    </span>
                  )}


                </div>
              </div>

              {/* ── Tab Panels ────────────────────────────────────────────── */}

              {/* Conversational Hiring Agent used for AI-assisted job drafting and candidate discovery. */}
              <div
                role="tabpanel"
                hidden={createJobTab !== "ai"}
                className="p-3 sm:p-6"
              >
                {/* Full-width AI Assistant workspace. The job draft is reviewed and confirmed inside the
                    conversation (review card below the messages), so no separate preview panel is needed. */}
                <section className="flex h-[480px] sm:h-[560px] lg:h-[620px] min-h-0 flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  {/* Header: title + status on the left; job scope (only when there are searching jobs) and New Chat on the right */}
                  <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-b border-slate-100 px-3 py-2 sm:px-4 dark:border-slate-800">
                    <div className="flex min-w-0 items-center gap-2">
                      {(hiringEligibleJobs.length > 0 || hiringJobId) && (
                        <select
                          value={hiringJobId}
                          disabled={isHiringAgentSending || isHiringConversationLoading || isHiringJobsLoading || Boolean(hiringJobsError)}
                          onChange={(event) => handleHiringJobSelection(event.target.value)}
                          aria-label="Discuss candidates for a searching job"
                          className="h-8 min-w-0 max-w-[180px] sm:max-w-[220px] truncate rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <option value="">Candidates for a job…</option>
                          {hiringEligibleJobs.map((job) => (
                            <option key={job.id} value={job.id}>{job.title}</option>
                          ))}
                          {hiringJobId && !hiringSelectedJobIsEligible && (
                            <option value={hiringJobId} disabled>
                              {hiringSelectedJob?.title || "Selected job"} — no longer searching
                            </option>
                          )}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={startNewHiringConversation}
                        disabled={isHiringAgentSending || isHiringConversationLoading}
                        className="btn-mono inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                        title="Start new conversation"
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        <span>New Chat</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-none px-4 sm:px-5">
                    {hiringJobsError && (
                      <div role="alert" className="mt-2 flex-none rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                        <p>{hiringJobsError}</p>
                        <button type="button" onClick={() => setDashboardReloadToken((current) => current + 1)} className="mt-1 font-semibold underline">
                          Retry loading jobs
                        </button>
                      </div>
                    )}
                    {isHiringJobsLoading && !hiringJobsError ? (
                      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">Loading your searching jobs…</p>
                    ) : hiringJobId ? (
                      <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex-1 min-w-0">
                            {hiringSelectedJobIsEligible
                              ? `Scoped to "${hiringSelectedJob?.title}". Ask about available candidates.`
                              : "Job not eligible for discovery. Select a searching job."}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleFindHiringCandidates()}
                            disabled={!hiringSelectedJobIsEligible || isHiringJobsLoading || Boolean(hiringJobsError) || isHiringAgentSending || isHiringConversationLoading}
                            className="btn-mono shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Find candidates
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {hiringConversationError && (
                      <div role="alert" className="mt-2 flex-none rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                        <p>{hiringConversationError}</p>
                        <button
                          type="button"
                          onClick={() => void restoreHiringConversation()}
                          disabled={isHiringConversationLoading || !hiringConversationId}
                          className="mt-1 font-semibold underline disabled:opacity-50 cursor-pointer"
                        >
                          Reload saved conversation
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Messages: full width scroll area, readable centred column */}
                  <div
                    ref={hiringMessagesRef}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 custom-scrollbar"
                    aria-live="polite"
                  >
                    <div className="mx-auto w-full max-w-4xl space-y-3">
                        {hiringHistory.map((message, index) => (
                          <div
                            key={`${index}-${message.role}`}
                            className={`flex ${message.role === "user" ? "justify-end" : "justify-start items-start gap-2.5"}`}
                          >
                            {message.role === "assistant" && (
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 mt-0.5">
                                <Sparkles size={13} />
                              </div>
                            )}
                            <div
                              className={`max-w-[85%] sm:max-w-[75%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed ${
                                message.role === "user"
                                  ? "rounded-br-xs bg-[#080808] text-white shadow-2xs"
                                  : "rounded-bl-xs border border-slate-200/90 bg-slate-50/90 text-slate-800 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 shadow-2xs"
                              }`}
                            >
                              {message.content}
                            </div>
                          </div>
                        ))}

                        {hiringPendingAction && !isHiringAgentSending && (
                          <div className="ml-9 flex flex-col gap-2 mt-1">
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Waiting for your approval to proceed:
                            </p>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleApproveAction()}
                                disabled={hiringSendInFlightRef.current || isHiringConversationLoading}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 transition cursor-pointer"
                              >
                                <CheckCircle2 size={13} /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCancelAction()}
                                disabled={hiringSendInFlightRef.current || isHiringConversationLoading}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 transition dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30 cursor-pointer"
                              >
                                <X size={13} /> Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {(() => {
                          const last = hiringHistory[hiringHistory.length - 1];
                          const isRetryable = !isHiringAgentSending
                            && last?.role === "assistant"
                            && hiringLastUserMessage
                            && (last.content.includes("Please try again") || last.content.includes("try again later") || last.content.includes("Couldn't reach the AI Assistant"));
                          return isRetryable ? (
                            <div className="ml-9 mt-1">
                              <button
                                type="button"
                                onClick={() => void handleSendHiringAgentMessage(hiringLastUserMessage)}
                                disabled={hiringSendInFlightRef.current || isHiringConversationLoading}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 transition dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-900/40 cursor-pointer"
                              >
                                <RotateCcw size={12} /> Try again
                              </button>
                            </div>
                          ) : null;
                        })()}

                        {isHiringAgentSending && (
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl w-fit">
                            <Loader2 size={14} className="animate-spin text-blue-600" />
                            <span>AI is analyzing requirements...</span>
                          </div>
                        )}

                      {/* Review & confirm step (replaces the former Job Draft Preview panel) */}
                      {(hiringConfirmationToken || hiringCreatedJobId) && !hiringJobId && (
                        <div className="ml-0 sm:ml-9 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {hiringCreatedJobId ? "Job created" : "Review job details"}
                          </h4>
                          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4 sm:text-sm">
                            {[
                              ["Job title", hiringJobDraft.title],
                              ["Employees needed", hiringJobDraft.headcount_required != null ? `${hiringJobDraft.headcount_required} ${hiringJobDraft.headcount_required === 1 ? "employee" : "employees"}` : null],
                              ["Wages", formatEnteredWage(hiringJobDraft)],
                              ["Work duration", hiringJobDraft.work_duration_days != null ? `${hiringJobDraft.work_duration_days} days` : null],
                              ["Daily working hours", hiringJobDraft.work_timing],
                              ["Minimum experience", hiringJobDraft.min_experience != null ? (hiringJobDraft.min_experience === 0 ? "Fresher (0 yrs)" : `${hiringJobDraft.min_experience} yrs`) : null],
                              ["Work site", hiringJobSiteName || jobSites.find((site) => site.id === hiringSelectedJobSiteId)?.name],
                              ["Required skills", hiringJobDraft.required_skills && hiringJobDraft.required_skills.length > 0 ? hiringJobDraft.required_skills.join(", ") : null],
                            ].map(([label, value]) => (
                              <div key={label as string} className="min-w-0">
                                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
                                <dd className={`truncate ${value ? "font-semibold text-slate-900 dark:text-white" : "italic text-slate-400"}`}>{value || "Not specified"}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            {hiringCreatedJobId ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 size={15} aria-hidden="true" /> Job successfully created! (ID: {hiringCreatedJobId})
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleConfirmHiringJob()}
                                disabled={isJobSaving || isHiringAgentSending || isHiringConversationLoading}
                                className="btn-mono inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                              >
                                {isJobSaving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                                Confirm &amp; Create Job
                              </button>
                            )}
                            {!hiringCreatedJobId && (
                              <button
                                type="button"
                                onClick={handleEditExtractedDataInManualForm}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Edit in Manual Form <ArrowRight size={14} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Candidate Matches Section (if any retrieved) */}
                      {hiringCandidateStatus !== "NOT_RETRIEVED" && (
                        <section className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {hiringSelectedJobIsEligible
                                ? "Eligible matches returned by the backend"
                                : "Previously retrieved matches — job no longer searching"}
                            </h3>
                            {hiringCandidateStatus === "FOUND" && (
                              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                Matches found
                              </span>
                            )}
                          </div>
                          {hiringCandidateRetrievedAt && (
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              Updated {new Date(hiringCandidateRetrievedAt).toLocaleTimeString()}
                            </p>
                          )}
                          {hiringCandidateStatus === "NO_MATCHES" && (
                            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                              No matching workers were found for this job yet.
                            </p>
                          )}
                          {hiringCandidateStatus === "FAILED" && (
                            <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-200">
                              Couldn't retrieve worker matches. Please try again.
                            </p>
                          )}
                          {hiringCandidateNote && (
                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{hiringCandidateNote}</p>
                          )}
                          {hiringCandidates.length > 0 && (
                            <div className="mt-3 space-y-2.5">
                              {hiringCandidates.map((candidate) => (
                                <article key={candidate.candidate_ref} className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 shadow-2xs">
                                  <div className="flex items-start justify-between gap-3">
                                    <div>
                                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{candidate.name || candidate.candidate_ref}</h4>
                                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                        {candidate.trade || "Trade unavailable"} · {candidate.experience_years == null ? "Experience unavailable" : `${candidate.experience_years} yrs exp`}
                                      </p>
                                    </div>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                      {candidate.availability_status || "Availability unavailable"}
                                    </span>
                                  </div>
                                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                    {candidate.expected_daily_wage != null && (
                                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800 font-medium">
                                        ₹{candidate.expected_daily_wage}/day
                                      </span>
                                    )}
                                    {candidate.projected_distance_m != null && (
                                      <span className="flex items-center gap-1">
                                        <MapPin size={11} />
                                        Projected: {(candidate.projected_distance_m / 1000).toFixed(1)} km
                                      </span>
                                    )}
                                  </div>
                                  {candidate.skills.length > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1">
                                      {candidate.skills.map((skill) => (
                                        <span key={skill} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                          {skill}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {candidate.verified_evidence.length > 0 && (
                                    <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                                      <p className="font-semibold">Match evidence returned by the backend</p>
                                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                        {candidate.verified_evidence.map((evidence) => <li key={evidence}>{evidence}</li>)}
                                      </ul>
                                    </div>
                                  )}
                                  {candidate.unavailable_fields.length > 0 && (
                                    <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                                      Not available: {candidate.unavailable_fields.join(", ")}
                                    </p>
                                  )}
                                  <div className="mt-3 flex flex-wrap items-center gap-2">
                                    {!candidate.worker_profile_id ? (
                                      <span className="text-xs text-slate-500">Refresh candidate discovery to enable decisions for this saved result.</span>
                                    ) : hiringCandidateDecisionStatuses[candidate.worker_profile_id] === "ACCEPTED" ? (
                                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Selected for this job</span>
                                    ) : hiringCandidateDecisionStatuses[candidate.worker_profile_id] === "REJECTED" ? (
                                      <span className="text-xs font-semibold text-slate-500">Declined for this job</span>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          disabled={!hiringSelectedJobIsEligible || isHiringCandidateDecisionStatusLoading || hiringCandidateDecisionWorkerId !== null}
                                          onClick={() => void handleHiringCandidateDecision(candidate, "accept")}
                                          className="btn-mono rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                          {hiringCandidateDecisionWorkerId === candidate.worker_profile_id ? "Updating…" : "Select worker"}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!hiringSelectedJobIsEligible || isHiringCandidateDecisionStatusLoading || hiringCandidateDecisionWorkerId !== null}
                                          onClick={() => void handleHiringCandidateDecision(candidate, "reject")}
                                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
                                        >
                                          Decline
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </article>
                              ))}
                            </div>
                          )}
                          {hiringCandidateDecisionError && (
                            <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-200" role="alert">
                              {hiringCandidateDecisionError}
                            </p>
                          )}
                        </section>
                      )}
                    </div>
                  </div>

                  {/* Composer: work site + connectors on the left, then attach, message, voice and send */}
                  <div className="flex-none border-t border-slate-100 px-3 py-3 sm:px-5 dark:border-slate-800">
                    <div className="mx-auto w-full max-w-5xl">
                      {!hiringJobId && !hiringConfirmationToken && !hiringCreatedJobId && hiringDraftDetailCount > 0 && (
                        <p className="mb-2 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>Draft in progress · {hiringDraftDetailCount}/8 details</span>
                          <button type="button" onClick={handleEditExtractedDataInManualForm} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-white cursor-pointer">
                            Continue in Manual Form →
                          </button>
                        </p>
                      )}
                          {hiringAttachedFiles.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5">
                              {hiringAttachedFiles.map((file, idx) => (
                                <span
                                  key={`${file.name}-${idx}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  <Paperclip size={10} className="shrink-0" />
                                  <span className="max-w-[120px] truncate">{file.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => removeHiringAttachedFile(idx)}
                                    className="ml-0.5 text-slate-400 hover:text-red-500 cursor-pointer"
                                    aria-label={`Remove ${file.name}`}
                                  >
                                    <X size={10} />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                      <form
                        className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void handleSendHiringAgentMessage();
                          setHiringAttachedFiles([]);
                        }}
                      >
                        {/* Worksite: outside the message box. Icon-only on phones (native picker still opens). */}
                        <div className="relative flex shrink-0 items-center" title={jobSites.find((site) => site.id === hiringSelectedJobSiteId)?.name || "Select worksite"}>
                          <MapPin size={15} aria-hidden="true" className="pointer-events-none absolute left-2.5 text-white sm:left-2.5" />
                          <select
                            value={hiringSelectedJobSiteId}
                            disabled={isHiringAgentSending || isHiringConversationLoading}
                            onChange={(event) => {
                              const siteId = event.target.value;
                              setHiringSelectedJobSiteId(siteId);
                              const site = jobSites.find((s) => s.id === siteId);
                              if (site) {
                                setSelectedJobSiteId(site.id);
                                setSelectedJobSite(site);
                                setManualJobState((prev) => ({
                                  ...prev,
                                  job_site_id: site.id,
                                  job_site_name: site.name,
                                }));
                              }
                            }}
                            aria-label="Select Work Site"
                            className="btn-mono h-10 w-10 appearance-none truncate rounded-xl border pl-9 text-transparent transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50 cursor-pointer sm:w-[150px] sm:pl-8 sm:pr-7 sm:text-[13px] sm:font-semibold sm:text-white md:w-[170px]"
                          >
                            <option value="">Select worksite</option>
                            {jobSites.map((site) => (
                              <option key={site.id} value={site.id}>{site.name}</option>
                            ))}
                          </select>
                          <ChevronDown size={13} aria-hidden="true" className="pointer-events-none absolute right-2.5 hidden text-white sm:block" />
                        </div>

                        {/* "+" menu: photos, videos, files (existing upload) and Connectors */}
                        <div className="relative shrink-0" ref={hiringPlusMenuRef}>
                          <button
                            type="button"
                            onClick={() => setIsHiringPlusMenuOpen((open) => !open)}
                            disabled={isHiringAgentSending || isHiringConversationLoading}
                            aria-haspopup="menu"
                            aria-expanded={isHiringPlusMenuOpen}
                            aria-label="Add attachments or connectors"
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Plus size={18} />
                          </button>
                          {isHiringPlusMenuOpen && (
                            <div
                              role="menu"
                              aria-label="Add to message"
                              onKeyDown={onHiringPlusMenuKeyDown}
                              className="absolute bottom-full left-0 z-30 mb-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                            >
                              {HIRING_UPLOAD_OPTIONS.map((option) => (
                                <label
                                  key={option.key}
                                  role="menuitem"
                                  tabIndex={0}
                                  onClick={() => { fileDialogOpenRef.current = true; }}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter" || event.key === " ") {
                                      event.preventDefault();
                                      fileDialogOpenRef.current = true;
                                      event.currentTarget.querySelector("input")?.click();
                                    }
                                  }}
                                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-100 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800"
                                >
                                  <input
                                    type="file"
                                    multiple
                                    accept={option.accept}
                                    onChange={(event) => {
                                      handleHiringFileSelect(event);
                                      setIsHiringPlusMenuOpen(false);
                                    }}
                                    className="sr-only"
                                    tabIndex={-1}
                                  />
                                  <option.icon size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
                                  {option.label}
                                </label>
                              ))}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setIsHiringPlusMenuOpen(false);
                                  router.push("/employer/connectors");
                                }}
                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-100 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800"
                              >
                                <Plug size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
                                Connectors
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Independent message box + voice + send. The group drops onto its own row when
                            fewer than ~16rem would be left for typing. */}
                        <div className="flex min-w-[min(100%,16rem)] flex-1 items-center gap-1.5 sm:gap-2">
                        <input
                          value={hiringAgentInput}
                          disabled={isHiringAgentSending || isHiringConversationLoading}
                          onChange={(event) => setHiringAgentInput(event.target.value)}
                          placeholder="Describe the employees you need..."
                          aria-label="Message the AI Assistant"
                          className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                        />

                          {/* Voice input button */}
                            <button
                              type="button"
                              onClick={toggleVoiceRecording}
                              disabled={isHiringAgentSending || isHiringConversationLoading}
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition cursor-pointer disabled:opacity-40 ${
                                isVoiceRecording
                                  ? "bg-red-100 text-red-600 animate-pulse dark:bg-red-950/40 dark:text-red-400"
                                  : "text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-950/40"
                              }`}
                              title={isVoiceRecording ? "Stop recording" : "Voice input"}
                              aria-label={isVoiceRecording ? "Stop voice recording" : "Start voice input"}
                            >
                              {isVoiceRecording ? <MicOff size={15} /> : <Mic size={15} />}
                            </button>

                        {/* Send (chat only; never submits a job) */}
                        <button
                          type="submit"
                          disabled={isHiringAgentSending || isHiringConversationLoading || (!hiringAgentInput.trim() && hiringAttachedFiles.length === 0)}
                          className="btn-mono flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                          aria-label="Send message to AI Assistant"
                        >
                          {isHiringAgentSending ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={16} />}
                        </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </section>
              </div>

              {/* Manual Form tab */}
              <div
                role="tabpanel"
                hidden={createJobTab !== "manual"}
                className="px-4 pb-5 pt-4 sm:px-6"
              >
                <form onSubmit={(e) => { e.preventDefault(); void handleCreateJobManual(); }} className="space-y-5">

                  {/* SECTION 1: JOB DETAILS */}
                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 pb-2 dark:border-slate-800">
                      {jobFormCopy.jobDetailsTitle}
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-x-4">

                      {/* Worker Type (also used as the job title) */}
                      <div className="sm:col-span-2 space-y-1">
                        <label htmlFor="field-trade_id" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.role} <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="field-trade_id"
                          type="text"
                          list="trade-options"
                          value={manualJobState.trade_id || ""}
                          required
                          aria-required="true"
                          onChange={(e) => {
                            const val = e.target.value;
                            setManualJobState((curr) => ({ ...curr, trade_id: val }));
                          }}
                          onBlur={() => handleFieldBlur("trade_id")}
                          placeholder={jobFormCopy.rolePlaceholder}
                          className={`w-full rounded-xl border bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800 ${
                            touchedFields.trade_id && currentFormErrors.trade_id
                              ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        />
                        <datalist id="trade-options">
                          <option value="Electrician" />
                          <option value="Plumber" />
                          <option value="Carpenter" />
                          <option value="Mason" />
                          <option value="Painter" />
                          <option value="Welder" />
                          <option value="Driver" />
                          <option value="Cook" />
                          <option value="AC Technician" />
                          <option value="Housekeeping" />
                          <option value="Gardener" />
                          <option value="Security Guard" />
                          <option value="Labourer" />
                          <option value="CNC Operator" />
                          <option value="Fitter" />
                          <option value="Helper" />
                        </datalist>
                        {touchedFields.trade_id && currentFormErrors.trade_id && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.trade_id}</p>
                        )}
                      </div>

                      {/* Workers Needed */}
                      <div className="space-y-1">
                        <label htmlFor="field-headcount_required" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.workers} <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="field-headcount_required"
                          type="number"
                          min="1"
                          max="1000"
                          value={manualJobState.headcount_required ?? ""}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            setManualJobState((curr) => ({ ...curr, headcount_required: val }));
                            if (touchedFields.headcount_required) {
                              const errs = validateManualJobForm({ ...manualJobState, headcount_required: val }, durationUnit, experienceUnit, durationInputValue, experienceInputValue);
                              setFormErrors((prev) => ({ ...prev, headcount_required: errs.headcount_required || "" }));
                            }
                          }}
                          onBlur={() => handleFieldBlur("headcount_required")}
                          placeholder={jobFormCopy.workersPlaceholder}
                          className={`w-full rounded-xl border bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800 ${
                            touchedFields.headcount_required && currentFormErrors.headcount_required
                              ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        />
                        {touchedFields.headcount_required && currentFormErrors.headcount_required && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.headcount_required}</p>
                        )}
                      </div>

                      {/* Wages: amount + payment period (+ number of days for a custom period) */}
                      <div className="space-y-1">
                        <label htmlFor="field-max_daily_salary" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.wage} <span className="text-rose-500">*</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex min-w-0 flex-1 items-center">
                            <span className="absolute left-3 text-sm font-semibold text-slate-500">₹</span>
                            <input
                              id="field-max_daily_salary"
                              aria-label="Wage amount"
                              type="number"
                              min="1"
                              max="100000000"
                              value={manualJobState.max_daily_salary ?? ""}
                              onChange={(e) => {
                                const val = e.target.value ? Number(e.target.value) : null;
                                setManualJobState((curr) => ({ ...curr, max_daily_salary: val }));
                                if (touchedFields.max_daily_salary) {
                                  const errs = validateManualJobForm({ ...manualJobState, max_daily_salary: val }, durationUnit, experienceUnit, durationInputValue, experienceInputValue);
                                  setFormErrors((prev) => ({ ...prev, max_daily_salary: errs.max_daily_salary || "" }));
                                }
                              }}
                              onBlur={() => handleFieldBlur("max_daily_salary")}
                              placeholder={jobFormCopy.wagePlaceholder}
                              className={`w-full rounded-xl border bg-slate-50/50 pl-7 pr-3 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800 ${
                                touchedFields.max_daily_salary && currentFormErrors.max_daily_salary
                                  ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                                  : "border-slate-200 dark:border-slate-700"
                              }`}
                            />
                          </div>
                          <select
                            id="field-wage_period"
                            aria-label="Wage period"
                            value={manualJobState.wage_period || "DAY"}
                            onChange={(e) => {
                              const period = e.target.value as WagePeriod;
                              setManualJobState((curr) => ({
                                ...curr,
                                wage_period: period,
                                wage_period_days: period === "CUSTOM" ? curr.wage_period_days ?? null : null,
                              }));
                            }}
                            className="w-[8.75rem] shrink-0 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {WAGE_PERIOD_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </select>
                        </div>
                        {manualJobState.wage_period === "CUSTOM" && (
                          <div className="flex items-center gap-2 pt-1">
                            <label htmlFor="field-wage_period_days" className="text-xs font-medium text-slate-600 dark:text-slate-300">Covers</label>
                            <input
                              id="field-wage_period_days"
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="366"
                              step="1"
                              value={manualJobState.wage_period_days ?? ""}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const val = raw === "" ? null : Number(raw);
                                setManualJobState((curr) => ({ ...curr, wage_period_days: val }));
                              }}
                              onBlur={() => handleFieldBlur("wage_period_days")}
                              placeholder="Days"
                              className={`w-24 rounded-xl border bg-slate-50/50 px-3 py-1.5 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white ${
                                touchedFields.wage_period_days && currentFormErrors.wage_period_days
                                  ? "border-rose-300 bg-rose-50/30 dark:border-rose-800"
                                  : "border-slate-200 dark:border-slate-700"
                              }`}
                            />
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">days</span>
                          </div>
                        )}
                        {touchedFields.max_daily_salary && currentFormErrors.max_daily_salary && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.max_daily_salary}</p>
                        )}
                        {touchedFields.wage_period_days && currentFormErrors.wage_period_days && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.wage_period_days}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* SECTION 2: WORK DETAILS */}
                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 pb-2 dark:border-slate-800">
                      {jobFormCopy.workDetailsTitle}
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-x-4">

                      {/* Work Duration */}
                      <div className="space-y-1">
                        <label htmlFor="field-work_duration_days" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.duration} <span className="text-rose-500">*</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="field-work_duration_days"
                            type="number"
                            min="1"
                            value={durationInputValue}
                            onChange={(e) => handleDurationChange(e.target.value, durationUnit)}
                            onBlur={() => handleFieldBlur("work_duration_days")}
                            placeholder={jobFormCopy.durationPlaceholder}
                            className={`min-w-0 flex-1 rounded-xl border bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800 ${
                              touchedFields.work_duration_days && currentFormErrors.work_duration_days
                                ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                                : "border-slate-200 dark:border-slate-700"
                            }`}
                          />
                          <select
                            value={durationUnit}
                            onChange={(e) => {
                              const nextUnit = e.target.value as "days" | "months" | "years";
                              setDurationUnit(nextUnit);
                              handleDurationChange(durationInputValue, nextUnit);
                            }}
                            className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                          >
                            <option value="days">{jobFormCopy.unitDays}</option>
                            <option value="months">{jobFormCopy.unitMonths}</option>
                            <option value="years">{jobFormCopy.unitYears}</option>
                          </select>
                        </div>
                        {touchedFields.work_duration_days && currentFormErrors.work_duration_days && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.work_duration_days}</p>
                        )}
                      </div>

                      {/* Daily Timing */}
                      <div className="space-y-1">
                        <label htmlFor="field-work_timing" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.timing} <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="field-work_timing"
                          type="text"
                          value={manualJobState.work_timing || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setManualJobState((curr) => ({ ...curr, work_timing: val }));
                            if (touchedFields.work_timing) {
                              const errs = validateManualJobForm({ ...manualJobState, work_timing: val }, durationUnit, experienceUnit, durationInputValue, experienceInputValue);
                              setFormErrors((prev) => ({ ...prev, work_timing: errs.work_timing || "" }));
                            }
                          }}
                          onBlur={() => handleFieldBlur("work_timing")}
                          placeholder={jobFormCopy.timingPlaceholder}
                          className={`w-full rounded-xl border bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800 ${
                            touchedFields.work_timing && currentFormErrors.work_timing
                              ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        />
                        {touchedFields.work_timing && currentFormErrors.work_timing && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.work_timing}</p>
                        )}
                      </div>

                      {/* Min Experience */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label htmlFor="field-min_experience" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {jobFormCopy.experience} <span className="text-rose-500">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={handleSetFresher}
                            className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer dark:text-blue-400"
                          >
                            {jobFormCopy.noExperience}
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            id="field-min_experience"
                            type="number"
                            min="0"
                            step="0.5"
                            value={experienceInputValue}
                            onChange={(e) => handleExperienceChange(e.target.value, experienceUnit)}
                            onBlur={() => handleFieldBlur("min_experience")}
                            placeholder={jobFormCopy.experiencePlaceholder}
                            className={`min-w-0 flex-1 rounded-xl border bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800 ${
                              touchedFields.min_experience && currentFormErrors.min_experience
                                ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                                : "border-slate-200 dark:border-slate-700"
                            }`}
                          />
                          <select
                            value={experienceUnit}
                            onChange={(e) => {
                              const nextUnit = e.target.value as "years" | "months";
                              setExperienceUnit(nextUnit);
                              handleExperienceChange(experienceInputValue, nextUnit);
                            }}
                            className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                          >
                            <option value="years">{jobFormCopy.unitYears}</option>
                            <option value="months">{jobFormCopy.unitMonths}</option>
                          </select>
                        </div>
                        {touchedFields.min_experience && currentFormErrors.min_experience && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.min_experience}</p>
                        )}
                      </div>

                      {/* Work Site */}
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.site} <span className="text-rose-500">*</span>
                        </label>
                        <div
                          id="field-job_site_id"
                          className={`flex items-center justify-between rounded-xl border p-2.5 transition ${
                            manualJobState.job_site_id
                              ? "border-emerald-200 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                              : touchedFields.job_site_id && currentFormErrors.job_site_id
                                ? "border-rose-300 bg-rose-50/30 dark:border-rose-800 dark:bg-rose-950/20"
                                : "border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/50"
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            {manualJobState.job_site_id && (manualJobState.job_site_name || selectedJobSite?.name) ? (
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {manualJobState.job_site_name || selectedJobSite?.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {selectedJobSite?.address || "Saved location"}
                                </p>
                              </div>
                            ) : (
                              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                                {jobFormCopy.notSelected}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={handleOpenJobSiteSelector}
                            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                              manualJobState.job_site_id
                                ? "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                                : "bg-blue-600 text-white hover:bg-blue-700 shadow-xs"
                            }`}
                          >
                            {manualJobState.job_site_id ? jobFormCopy.changeSite : jobFormCopy.selectSite}
                          </button>
                        </div>
                        {touchedFields.job_site_id && currentFormErrors.job_site_id && (
                          <p className="text-xs font-medium text-rose-500">{currentFormErrors.job_site_id}</p>
                        )}
                      </div>

                      {/* Required Skills */}
                      <div className="sm:col-span-2 space-y-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {jobFormCopy.skills} <span className="text-xs font-normal text-slate-400">({jobFormCopy.optional})</span>
                        </label>
                        <div className="flex flex-wrap gap-1.5 min-h-[36px] rounded-xl border border-slate-200 bg-slate-50/50 p-2 dark:border-slate-700 dark:bg-slate-800/50">
                          {(manualJobState.required_skills && manualJobState.required_skills.length > 0) ? (
                            manualJobState.required_skills.map((skill) => (
                              <span
                                key={skill}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                              >
                                {skill}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSkill(skill)}
                                  className="cursor-pointer font-bold leading-none text-blue-400 hover:text-rose-600"
                                  title={jobFormCopy.removeSkill}
                                >
                                  ×
                                </button>
                              </span>
                            ))
                          ) : (
                            <span className="py-0.5 text-xs italic text-slate-400">{jobFormCopy.noSkillsAdded}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newSkillInput}
                            onChange={(e) => setNewSkillInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddSkill();
                              }
                            }}
                            placeholder={jobFormCopy.skillsPlaceholder}
                            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800/50 dark:text-white dark:focus:bg-slate-800"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddSkill()}
                            className="shrink-0 cursor-pointer rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            {jobFormCopy.addSkill}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Submit */}
                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <button
                      type="submit"
                      disabled={isJobSaving}
                      className="btn-mono w-full inline-flex items-center justify-center gap-2 rounded-xl border px-6 py-3 text-sm font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      {isJobSaving ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>{jobFormCopy.creating}</span>
                        </>
                      ) : (
                        <span>{jobFormCopy.createJobBtn}</span>
                      )}
                    </button>
                    {!isFormReady && (
                      <p className="mt-2 text-center text-xs font-medium text-amber-600 dark:text-amber-400">
                        {Object.keys(currentFormErrors).length > 0
                          ? `${jobFormCopy.pleaseComplete} ${Object.values(currentFormErrors)[0]}`
                          : jobFormCopy.complete}
                      </p>
                    )}
                  </div>
                </form>
              </div>

            </div>
          </div>

          <section className="mt-12 scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Created Jobs</h2>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{jobs.length}</span>
            </div>
            {jobs.length > 0 && <div className="mt-6 divide-y divide-slate-100 dark:divide-slate-800">
              {jobs.map((job) => {
                const summary = jobMatchSummaries[job.id];
                const matchCount = summary?.current_match_count || 0;
                const acceptedCount = summary?.accepted_count || 0;
                const remainingCount = Math.max(job.headcount_required - acceptedCount, 0);
                const summaryText = job.status === "COMPLETED" || job.status === "CANCELLED"
                  ? jobStatusLabel(job.status)
                  : job.status === "FILLED"
                  ? `${jobStatusLabel(job.status)} · ${acceptedCount} / ${job.headcount_required} selected · ${remainingCount} remaining`
                  : jobMatchSummaryState === "LOADING"
                  ? "Checking suitable workers..."
                  : jobMatchSummaryState === "ERROR"
                    ? "Unable to load match results"
                    : `${jobStatusLabel(job.status)} · ${acceptedCount} / ${job.headcount_required} selected · ${remainingCount} remaining · ${matchCount === 0
                      ? acceptedCount > 0 ? "No additional suitable workers found" : "No suitable workers found yet"
                      : `${matchCount} suitable worker${matchCount === 1 ? "" : "s"} found`}`;
                return (
                  <div key={job.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-white">{job.title}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">{job.headcount_required} worker{job.headcount_required === 1 ? "" : "s"} needed · {jobStatusLabel(job.status)}</p>
                      <p className={`mt-1 text-sm font-semibold ${jobMatchSummaryState === "ERROR" ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-300"}`}>{summaryText}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {job.status !== "COMPLETED" && job.status !== "CANCELLED" && (
                        <button type="button" onClick={() => void handleViewJobWorkers(job.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-blue-600 hover:border-blue-300 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-400 dark:hover:bg-slate-800 cursor-pointer">
                          <Users size={15} /> {job.status === "SEARCHING" && matchCount === 0 ? "Check Workers" : "View Workers"}
                        </button>
                      )}
                      {job.status === "SEARCHING" && (
                        <button type="button" onClick={() => void handleCancelJob(job.id)} disabled={lifecycleUpdatingJobId === job.id} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30 cursor-pointer">
                          {lifecycleUpdatingJobId === job.id ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />} Stop Searching
                        </button>
                      )}
                      <button type="button" onClick={() => void handleViewJobDetails(job.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-blue-600 hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-slate-800 cursor-pointer">
                        <Eye size={15} /> View Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>}
          </section>

        </main>

      {/* Floating Work Sites Popover/Modal */}
      {isWorkSiteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={closeWorkSiteModal}
          />
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 z-10">
            <div className="mb-4 flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MapPin size={22} className="text-blue-600 dark:text-blue-400" />
                <span className="font-(--font-anton) text-xl uppercase tracking-wide text-slate-900 dark:text-white">
                  {workSiteModalMode === "site" ? "Select Job Site" : "Add Work Site"}
                </span>
              </div>
              <button
                type="button"
                onClick={closeWorkSiteModal}
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            {workSiteModalMode === "create" && <form onSubmit={handleSiteSubmit} className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="work-site-name" className="block text-sm font-bold text-slate-800 dark:text-slate-100">Site Name <span className="text-rose-600">*</span></label>
                <input id="work-site-name" required maxLength={160} value={siteForm.name} onChange={(event) => setSiteForm((current) => ({ ...current, name: event.target.value }))} placeholder="Enter work site name" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <section className="space-y-3" aria-labelledby="work-site-location-label">
                <h3 id="work-site-location-label" className="text-sm font-bold text-slate-800 dark:text-slate-100">Work Site Location <span className="text-rose-600">*</span></h3>
                <LocationPicker
                  label="Search location"
                  value={siteForm.address}
                  onSelect={selectSiteLocation}
                  onQueryChange={handleSiteLocationQueryChange}
                  onUseCurrentLocation={useCurrentSiteLocation}
                  getCurrentLocationErrorMessage={getLocationErrorMessage}
                  currentLocationLoadingLabel="Getting your current location..."
                  showCurrentLocationSeparator
                  clearQueryOnSelect
                  placeholder="Search for an address..."
                />
                {selectedSiteLocation && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">Selected location</p>
                    {selectedSiteLocation.address
                      ? <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">{selectedSiteLocation.address}</p>
                      : <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Address not available</p>}
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{[selectedSiteLocation.city, selectedSiteLocation.state, selectedSiteLocation.pincode].filter(Boolean).join(", ")}</p>
                    {!selectedSiteLocation.address && (
                      <div className="mt-3">
                        <label htmlFor="work-site-address" className="block text-xs font-bold text-slate-700 dark:text-slate-300">Site address</label>
                        <input
                          id="work-site-address"
                          value={siteForm.address}
                          onChange={(event) => {
                            const address = event.target.value;
                            setSiteForm((current) => ({ ...current, address }));
                            setSelectedSiteLocation((current) => current ? { ...current, address } : current);
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                          placeholder="Enter the site address"
                        />
                      </div>
                    )}
                  </div>
                )}
                {siteLocationNotice && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{siteLocationNotice}</p>}
              </section>
              {siteError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{siteError}</p>}
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button type="button" onClick={closeWorkSiteModal} disabled={isSiteSaving} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>
                <button type="submit" disabled={isSiteSaving || !canSubmitSite} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {isSiteSaving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                  Add site
                </button>
              </div>
            </form>}

            {workSiteModalMode === "site" && siteError && <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{siteError}</p>}

            {/* In create mode: display created sites below form with clear section heading */}
            {workSiteModalMode === "create" && jobSites.length > 0 && (
              <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Your Created Sites
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {jobSites.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto pr-1">
                  {jobSites.map((site) => (
                    <div key={site.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white">{site.name}</p>
                        <p className="truncate text-sm text-slate-500 dark:text-slate-400">{site.address || "Location selected"}</p>
                      </div>
                      <button
                        type="button"
                        title={`Remove ${site.name}`}
                        aria-label={`Remove ${site.name}`}
                        onClick={() => handleSiteDelete(site.id)}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-rose-200 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:text-rose-400"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* In site select mode: display list of created sites with heading and select action */}
            {workSiteModalMode === "site" && (
              <div className="mt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Your Created Sites
                  </h3>
                  {jobSites.length > 0 && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {jobSites.length}
                    </span>
                  )}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto pr-1">
                  {isSiteLoading ? (
                    <div className="flex items-center gap-2 py-4 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading sites...</div>
                  ) : jobSites.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500 dark:text-slate-400">No work sites saved yet.</p>
                  ) : (
                    jobSites.map((site) => (
                      <div key={site.id} className="flex items-center justify-between gap-4 py-3.5">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white">{site.name}</p>
                          <p className="truncate text-sm text-slate-500 dark:text-slate-400">{site.address || "Location selected"}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectJobSite(site)}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700 transition"
                        >
                          <Check size={16} /> Select
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={startCreateWorkSite}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-bold text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/40"
                >
                  <Plus size={16} /> Create New Work Site
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {(jobViewMode || isJobDetailsLoading || selectedJob || jobDetailsError) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/60" onClick={closeJobDetails} />
          <section className={`relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 ${jobViewMode === "workers" ? "max-w-2xl" : "max-w-xl"}`}>
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{jobViewMode === "workers" ? "Matched Workers" : "Job Details"}</h2>
              <button type="button" onClick={closeJobDetails} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close job details"><X size={20} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5">
            {isJobDetailsLoading && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading job details...</div>}
            {jobDetailsError && <p className="text-sm text-rose-600">{jobDetailsError}</p>}
            {selectedJob && <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2"><p className="text-xs font-semibold uppercase text-slate-400">Job Title</p><p className="mt-1 text-lg font-bold">{selectedJob.title}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Status</p><p className="mt-1 font-semibold">{selectedJob.status}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Work Site</p><p className="mt-1 font-semibold">{selectedJob.job_site.name}</p></div>
              <div className="sm:col-span-2"><p className="text-xs font-semibold uppercase text-slate-400">Site Address</p><p className="mt-1">{selectedJob.job_site.address || "No address recorded"}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Required Trade</p><p className="mt-1">{selectedJob.trade_id || "Not specified"}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Workers Needed</p><p className="mt-1">{selectedJob.headcount_required}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Required Skills</p><p className="mt-1">{selectedJob.required_skills?.length ? selectedJob.required_skills.join(", ") : "No skills specified"}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Wages</p><p className="mt-1">{formatEnteredWage(selectedJob) || "Not specified"}{selectedJob.wage_period && selectedJob.wage_period !== "DAY" && selectedJob.max_daily_salary != null ? <span className="block text-xs text-slate-500">≈ {formatRupees(selectedJob.max_daily_salary)} / day for matching</span> : null}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Min Experience</p><p className="mt-1">{selectedJob.min_experience != null ? `${selectedJob.min_experience} years` : "Not specified"}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Work Duration</p><p className="mt-1 font-semibold">{selectedJob.work_duration_days != null ? `${selectedJob.work_duration_days} days` : "Not specified"}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Daily Timing</p><p className="mt-1 font-semibold">{selectedJob.work_timing || "Not specified"}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Created</p><p className="mt-1">{new Date(selectedJob.created_at).toLocaleString()}</p></div>
            </div>}
            {jobViewMode === "workers" && <div>
              {(() => {
                const selectedWorkers = jobMatches?.selected_workers || [];
                return <>
              <div className="mb-5 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <p className="text-xs font-semibold uppercase text-slate-400">Worker progress</p>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{jobMatches?.selected_count || 0} / {jobMatches?.headcount_required || selectedJob?.headcount_required || 0} selected</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{jobMatches?.remaining_count || 0} remaining</p>
              </div>
              {selectedWorkers.length > 0 && <div className="mb-6">
                <h3 className="text-sm font-bold uppercase text-slate-600 dark:text-slate-300">Selected Workers</h3>
                <div className="mt-3 space-y-3">{selectedWorkers.map((match) => (
                  <div key={match.worker_profile_id} className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{match.name || "Selected worker"}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{match.trade_id || "Trade not specified"} · {formatWage(match.expected_daily_wage)}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{formatExperience(match.experience_years)}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">Selected</span>
                    </div>
                    {(() => {
                      const contactKey = `${selectedJobId ?? ""}:${match.worker_profile_id}`;
                      const contact = revealedContacts[contactKey];
                      return contact ? (
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-emerald-200/70 pt-2.5 text-sm dark:border-emerald-900/70">
                          {contact.mobile && (
                            <a href={`tel:${contact.mobile}`} className="inline-flex items-center gap-1.5 font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                              <Phone size={14} /> {contact.mobile}
                            </a>
                          )}
                          {contact.email ? (
                            <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-1.5 font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                              <Mail size={14} /> {contact.email}
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">No email on file</span>
                          )}
                        </div>
                      ) : (
                        <div className="mt-3">
                          <button
                            type="button"
                            disabled={revealingContactId === contactKey}
                            onClick={() => selectedJobId && void handleRevealContact(selectedJobId, match.worker_profile_id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                          >
                            {revealingContactId === contactKey ? <Loader2 size={13} className="animate-spin" /> : <Phone size={13} />}
                            Show contact
                          </button>
                          {contactErrors[contactKey] && (
                            <p className="mt-1 text-xs text-rose-500">{contactErrors[contactKey]}</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}</div>
              </div>}
              <h3 className="text-sm font-bold uppercase text-slate-600 dark:text-slate-300">Matching Workers</h3>
              {commissionRecovery && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <span>{commissionRecovery.status === "PENDING" ? "Commission payment is still pending." : "The commission payment was not completed."}</span>
                  <button type="button" onClick={() => void retryCommissionRecovery()} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700">
                    {commissionRecovery.status === "PENDING" ? "Check payment" : "Pay ₹30 again"}
                  </button>
                </div>
              )}
              {isJobMatchesLoading && <div className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Matching workers...</div>}
              {!isJobMatchesLoading && jobMatchesError && <>
                <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{jobMatchesError}</p>
                <button type="button" onClick={() => selectedJobId && void handleViewJobWorkers(selectedJobId)} className="mt-2 text-sm font-semibold text-blue-600 underline dark:text-blue-400">Retry matching workers</button>
              </>}
              {!isJobMatchesLoading && !jobMatchesError && jobMatches?.matches.length === 0 && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{jobMatches.selected_count > 0 ? "No additional suitable workers found." : "No suitable workers found yet."}</p>}
              {!isJobMatchesLoading && !jobMatchesError && jobMatches?.matches.length ? <div className="mt-3 space-y-3">{jobMatches.matches.map((match) => {
                const isAccepted = match.status === "ACCEPTED";
                const isBusy = acceptingWorkerId === match.worker_profile_id;
                const disabled = selectedJob?.status === "FILLED" || match.status !== "PENDING" || isBusy;
                const initial = (match.name || "W").trim().charAt(0).toUpperCase();
                return (
                <div key={match.worker_profile_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-slate-600">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">{initial}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">{match.name || "Matched worker"}</p>
                        <span className="shrink-0 text-sm font-bold text-slate-900 dark:text-white">{formatWage(match.expected_daily_wage)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {match.trade_id && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold capitalize text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">{match.trade_id}</span>}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">{formatExperience(match.experience_years)}</span>
                        {match.availability_status && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${match.availability_status === "AVAILABLE" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>{match.availability_status}</span>}
                        {match.distance_m != null && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">{(match.distance_m / 1000).toFixed(1)} km away</span>}
                      </div>
                      {match.skills.length > 0 && <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{match.skills.join(" · ")}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => selectedJobId && void handleSelectWorker(selectedJobId, match.worker_profile_id)}
                      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${isAccepted ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300" : "bg-blue-600 text-white hover:bg-blue-700"}`}
                    >
                      {isBusy ? <Loader2 size={15} className="animate-spin" /> : null}
                      {isAccepted ? "Selected" : "Select Worker"}
                    </button>
                  </div>
                </div>
                );
              })}</div> : null}
                </>;
              })()}
            </div>}
            </div>
          </section>
        </div>
      )}
      </div>
    </AccountManagementShell>
  );
}
