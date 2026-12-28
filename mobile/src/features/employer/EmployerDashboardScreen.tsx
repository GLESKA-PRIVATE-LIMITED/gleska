import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowUp, BriefcaseBusiness, CheckCircle2, Eye, LoaderCircle, MapPin, Plus, RefreshCw, RotateCcw, Users, Mic, MicOff, Paperclip, Image as ImageIcon, Video, Plug, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiDelete, apiGet, apiPost, apiPatch } from "../../lib/api";
import { useRefreshOnFocus } from "../../lib/useRefreshOnFocus";
import type { EmployerType } from "../../types/auth";
import { useAuth } from "../auth/AuthProvider";
import EmployerMobileShell from "./EmployerMobileShell";
import HiringRecents, { type HiringConversationSummary } from "./HiringRecents";
import { Browser } from "@capacitor/browser";
import { useSpeechInput } from "../../lib/useSpeechInput";

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => {
      checkout: (options: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<void> | void;
    };
  }
}

type EmployerProfile = {
  employer_type?: EmployerType | null;
  contact_person_name: string;
  trial_active: boolean;
  subscription_active: boolean;
  payment_required: boolean;
  trial_ends_at?: string | null;
  subscription_valid_until?: string | null;
  free_worker_limit: number;
  free_workers_used: number;
  free_workers_remaining: number;
  commission_required_for_next_worker: boolean;
  commission_amount: number;
};
type Job = {
  id: string;
  job_site_id: string;
  title: string;
  headcount_required: number;
  max_daily_salary?: number | string | null;
  wage_amount?: number | string | null;
  wage_period?: WagePeriod | null;
  wage_period_days?: number | null;
  min_experience?: number | string | null;
  work_duration_days?: number | null;
  work_timing?: string | null;
  required_skills: string[];
  status: string;
  created_at: string;
};
type JobSite = {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  latitude: number;
  longitude: number;
};
type JobMatchSummary = { job_id: string; current_match_count: number; accepted_count: number; matching_status: string };
type WorkerMatch = {
  worker_profile_id: string;
  name?: string | null;
  trade_id?: string | null;
  skills: string[];
  experience_years?: number | null;
  expected_daily_wage?: number | string | null;
  availability_status?: string | null;
  distance_m?: number | null;
  status: string;
};
type JobMatches = { matching_status: string; matches: WorkerMatch[]; selected_workers: WorkerMatch[]; rejected_workers?: WorkerMatch[]; headcount_required: number; selected_count: number; remaining_count: number };
type JobDetails = Job & { job_site: Pick<JobSite, "id" | "name" | "address" | "latitude" | "longitude"> };
type LocationResult = { address: string; city?: string | null; state?: string | null; pincode?: string | null; latitude: number; longitude: number };
type PendingCommission = { orderId: string; jobId: string; workerProfileId: string };
type HiringAgentConversation = {
  conversation_id: string;
  job_id: string | null;
  state_revision: number;
  history: { role: "user" | "assistant"; content: string }[];
  candidate_results: { candidate_ref: string; worker_profile_id?: string | null; name?: string | null; trade?: string | null; skills: string[]; experience_years?: number | null; expected_daily_wage?: number | null; availability_status?: string | null; projected_distance_m?: number | null; verified_evidence: string[]; unavailable_fields: string[] }[];
  candidate_result_status: "FOUND" | "NO_MATCHES" | "NOT_RETRIEVED" | "FAILED";
  candidate_result_note?: string | null;
  candidate_retrieved_at?: string | null;
  job_draft: { title?: string | null; headcount_required?: number | null; max_daily_salary?: number | null; wage_amount?: number | null; wage_period?: WagePeriod | null; wage_period_days?: number | null; min_experience?: number | null; work_duration_days?: number | null; work_timing?: string | null; trade_id?: string | null; required_skills: string[] };
  job_site_id?: string | null;
  job_site_name?: string | null;
  job_confirmation_token?: string | null;
  created_job_id?: string | null;
};

const PENDING_COMMISSION_KEY = "gleska_pending_commission";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function assistantErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.detail === "STALE_ASSISTANT_STATE") return "This conversation changed elsewhere. Reload the latest saved conversation, then review and resend your message.";
    if (error.detail === "JOB_NOT_SEARCHING") return "This job is no longer searching for workers. Your job selection and message are preserved; choose an eligible searching job in a new chat.";
    if (error.detail === "CONVERSATION_JOB_MISMATCH") return "This conversation is linked to a different job. Your job selection and message are preserved; start a new chat to use another job.";
    if (error.detail === "JOB_CREATION_IN_PROGRESS") return "Job creation is still being finalized. Reload the saved conversation before trying another action.";
    if (error.status === 403) return "You are not authorized to use this conversation. Your job selection and message are preserved.";
    if (error.status === 404) return "The selected job or conversation is no longer available. Your job selection and message are preserved; refresh jobs or start a new chat.";
    if (error.status >= 500) return "Candidate discovery is temporarily unavailable. Your selected job and chat input are preserved; retry.";
  }
  return errorText(error);
}

async function loadCashfree() {
  if (window.Cashfree) return window.Cashfree;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Unable to load secure Cashfree checkout."));
    document.head.appendChild(script);
  });
  if (!window.Cashfree) throw new Error("Cashfree checkout is unavailable.");
  return window.Cashfree;
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// "+" menu uploads: subsets of the types the assistant upload endpoint accepts (same as the website).
const ASSISTANT_ALL_FILE_TYPES = ".pdf,.png,.jpg,.jpeg,.gif,.webp,.mp4,.mov,.webm,.xlsx,.xls,.csv,.pptx,.ppt,.doc,.docx,.txt";
const ASSISTANT_UPLOAD_OPTIONS = [
  { key: "photos", label: "Upload photos", accept: ".png,.jpg,.jpeg,.gif,.webp", icon: ImageIcon },
  { key: "videos", label: "Upload videos", accept: ".mp4,.mov,.webm", icon: Video },
  { key: "files", label: "Attach files", accept: ASSISTANT_ALL_FILE_TYPES, icon: Paperclip },
];
const WEBSITE_CONNECTORS_URL = "https://www.goleska.in/employer/connectors";

// Wage periods — same rules as the website and backend (gleska-backend-f/app/schemas/job.py):
// the API stores the wage as entered and derives the per-day figure used for matching.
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

/** Wage as entered, e.g. "₹25,000 / month"; older jobs fall back to per day. */
function enteredWage(source: { wage_amount?: number | string | null; wage_period?: WagePeriod | null; wage_period_days?: number | null; max_daily_salary?: number | string | null }) {
  const amount = source.wage_amount ?? source.max_daily_salary;
  if (amount == null || !Number.isFinite(Number(amount))) return "Not specified";
  const period = source.wage_amount != null ? source.wage_period || "DAY" : "DAY";
  const unit = period === "CUSTOM" ? `${source.wage_period_days} days` : { DAY: "day", WEEK: "week", MONTH: "month", YEAR: "year" }[period];
  return `${money(amount)} / ${unit}`;
}

function money(value?: number | string | null) {
  if (value == null) return "Not specified";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value));
}

function distanceLabel(value?: number | null) {
  if (value == null) return null;
  return value < 1000 ? `${Math.round(value)} m away` : `${(value / 1000).toFixed(1)} km away`;
}

export default function EmployerDashboardScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isLoading: authLoading, nextStep } = useAuth();
  const [profile, setProfile] = useState<EmployerProfile | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [summaries, setSummaries] = useState<Record<string, JobMatchSummary>>({});
  const [workerCount, setWorkerCount] = useState<number | null>(null);
  const [activeEmployeeCount, setActiveEmployeeCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [jobsLoadError, setJobsLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [jobCreationMode, setJobCreationMode] = useState<"manual" | "assistant">("assistant");
  const [showSiteForm, setShowSiteForm] = useState(false);
  const [jobTitle, setJobTitle] = useState("");
  const [headcount, setHeadcount] = useState("1");
  const [dailyWage, setDailyWage] = useState("");
  const [wagePeriod, setWagePeriod] = useState<WagePeriod>("DAY");
  const [wagePeriodDays, setWagePeriodDays] = useState("");
  const [duration, setDuration] = useState("");
  const [experience, setExperience] = useState("0");
  const [workTiming, setWorkTiming] = useState("");
  const [siteId, setSiteId] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [siteName, setSiteName] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState<LocationResult[]>([]);
  const [chosenLocation, setChosenLocation] = useState<LocationResult | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobDetails | null>(null);
  const [jobMatches, setJobMatches] = useState<JobMatches | null>(null);
  const [jobViewMode, setJobViewMode] = useState<"details" | "matches">("details");
  const [jobMatchesError, setJobMatchesError] = useState("");
  const [jobMatchesLoading, setJobMatchesLoading] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [recovery, setRecovery] = useState<PendingCommission | null>(null);
  const [paymentStatus, setPaymentStatus] = useState("");
  const [assistantConversation, setAssistantConversation] = useState<HiringAgentConversation | null>(null);
  // Recents: saved Hiring AI conversations (server-side, per user + business), newest first.
  const [recents, setRecents] = useState<HiringConversationSummary[]>([]);
  const [recentsLoading, setRecentsLoading] = useState(true);
  const [recentsError, setRecentsError] = useState("");
  const [recentsReload, setRecentsReload] = useState(0);
  // Attachments + voice for the AI assistant (same backend endpoints as the website).
  const [assistantFiles, setAssistantFiles] = useState<File[]>([]);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const voice = useSpeechInput({
    onTranscript: (text) => setAssistantInput((current) => (current.trim() ? `${current.trim()} ${text}` : text)),
    transcribe: async (audio) => {
      const form = new FormData();
      const extension = audio.type.includes("ogg") ? "ogg" : audio.type.includes("mp4") ? "m4a" : "webm";
      form.append("audio", audio, `voice.${extension}`);
      const data = await apiPost<{ text: string }>("/api/v1/general-work/transcribe", form, { timeoutMs: 120_000 });
      return data.text;
    },
  });
  const [assistantSelectedJobId, setAssistantSelectedJobId] = useState("");
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [assistantCandidateDecisionStatuses, setAssistantCandidateDecisionStatuses] = useState<Record<string, string>>({});
  const [assistantCandidateDecisionStatusLoading, setAssistantCandidateDecisionStatusLoading] = useState(false);
  const [assistantCandidateDecisionWorkerId, setAssistantCandidateDecisionWorkerId] = useState<string | null>(null);
  const [assistantCandidateDecisionError, setAssistantCandidateDecisionError] = useState("");
  const searchTimer = useRef<number | undefined>(undefined);
  const locationSearchSequence = useRef(0);
  const submitting = useRef(false);
  const scrollToJobAfterLoad = useRef(location.hash === "#create-job");

  const refreshAssistantCandidateDecisionStatuses = useCallback(async (jobId: string) => {
    const data = await apiGet<JobMatches>(`/api/v1/jobs/${encodeURIComponent(jobId)}/matches`);
    return Object.fromEntries(
      [...data.matches, ...data.selected_workers, ...(data.rejected_workers || [])]
        .map((match) => [match.worker_profile_id, match.status]),
    );
  }, []);

  useEffect(() => {
    const jobId = assistantConversation?.job_id;
    const candidates = assistantConversation?.candidate_results || [];
    if (!jobId || candidates.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAssistantCandidateDecisionStatuses({});
      setAssistantCandidateDecisionStatusLoading(false);
      return;
    }
    let active = true;
    setAssistantCandidateDecisionStatusLoading(true);
    setAssistantCandidateDecisionError("");
    void refreshAssistantCandidateDecisionStatuses(jobId)
      .then((statuses) => { if (active) setAssistantCandidateDecisionStatuses(statuses); })
      .catch(() => {
        if (active) setAssistantCandidateDecisionError("Candidate statuses could not be refreshed. The backend will validate any decision before applying it.");
      })
      .finally(() => { if (active) setAssistantCandidateDecisionStatusLoading(false); });
    return () => { active = false; };
  }, [assistantConversation?.candidate_results, assistantConversation?.job_id, refreshAssistantCandidateDecisionStatuses]);

  const refresh = useCallback(async (): Promise<Job[] | undefined> => {
    if (!user || user.role !== "EMPLOYER") return undefined;
    setLoading(true);
    setLoadError("");
    const results = await Promise.allSettled([
      apiGet<EmployerProfile>("/api/v1/employers/me"),
      apiGet<Job[]>("/api/v1/jobs"),
      apiGet<JobSite[]>("/api/v1/job-sites/me"),
      apiGet<JobMatchSummary[]>("/api/v1/jobs/match-summary"),
      apiGet<{ count: number; active_count?: number }>("/api/v1/employers/me/available-worker-count"),
    ]);
    const failures: string[] = [];
    if (results[0].status === "fulfilled") setProfile(results[0].value);
    else failures.push(`Employer profile: ${errorText(results[0].reason)}`);
    if (results[1].status === "fulfilled") {
      setJobs(results[1].value);
      setJobsLoadError("");
    } else {
      setJobsLoadError(errorText(results[1].reason));
      failures.push(`Jobs: ${errorText(results[1].reason)}`);
    }
    if (results[2].status === "fulfilled") setSites(results[2].value);
    else failures.push(`Work sites: ${errorText(results[2].reason)}`);
    if (results[3].status === "fulfilled") setSummaries(Object.fromEntries(results[3].value.map((item) => [item.job_id, item])));
    else failures.push(`Worker matches: ${errorText(results[3].reason)}`);
    if (results[4].status === "fulfilled") {
      setWorkerCount(results[4].value.count);
      setActiveEmployeeCount(results[4].value.active_count ?? null);
    }
    else failures.push(`Available workers: ${errorText(results[4].reason)}`);
    setLoadError(failures.join(" "));
    setLoading(false);
    return results[1].status === "fulfilled" ? results[1].value : undefined;
  }, [user]);

  useRefreshOnFocus(async () => {
    await refresh();
  }, !authLoading && user?.role === "EMPLOYER" && nextStep === "DASHBOARD");

  useEffect(() => {
    if (authLoading) return;
    if (!user) navigate("/auth/signin?role=EMPLOYER", { replace: true });
    else if (user.role !== "EMPLOYER") navigate(user.role === "WORKER" ? "/worker/dashboard" : "/", { replace: true });
    else if (nextStep !== "DASHBOARD") navigate("/employer/onboarding", { replace: true });
    else void Promise.resolve().then(() => refresh());
  }, [authLoading, navigate, nextStep, refresh, user]);

  useEffect(() => () => window.clearTimeout(searchTimer.current), []);

  useEffect(() => {
    if (location.pathname !== "/employer/dashboard" || location.hash !== "#create-job") return;
    navigate("/employer/dashboard", { replace: true });
  }, [location.hash, location.pathname, navigate]);

  useEffect(() => {
    if (loading || !scrollToJobAfterLoad.current) return;
    scrollToJobAfterLoad.current = false;
    window.setTimeout(() => document.getElementById("create-job")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }, [loading]);

  useEffect(() => {
    if (authLoading || user?.role !== "EMPLOYER" || !user.id) return;
    const savedId = localStorage.getItem(`gleska_hiring_agent_conversation:${user.id}`);
    if (!savedId) return;
    let active = true;
    void apiGet<HiringAgentConversation>(`/api/v1/jobs/assistant/agent/${encodeURIComponent(savedId)}`)
      .then((conversation) => {
        if (active) {
          setAssistantConversation(conversation);
          setAssistantSelectedJobId(conversation.job_id || "");
        }
      })
      .catch((loadError) => {
        if (!active) return;
        setAssistantError(`Couldn't reload the saved AI assistant conversation: ${errorText(loadError)}`);
      });
    return () => { active = false; };
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading || user?.role !== "EMPLOYER") return;
    let active = true;
    // Re-fetch after each saved exchange so titles and order stay current.
    apiGet<{ conversations: HiringConversationSummary[] }>("/api/v1/jobs/assistant/agent/conversations")
      .then((data) => { if (active) { setRecents(data.conversations || []); setRecentsError(""); } })
      .catch(() => { if (active) setRecentsError("Couldn't load recent chats."); })
      .finally(() => { if (active) setRecentsLoading(false); });
    return () => { active = false; };
  }, [authLoading, user, assistantConversation?.conversation_id, assistantConversation?.state_revision, recentsReload]);

  const openRecent = async (conversationId: string) => {
    if (assistantLoading || conversationId === assistantConversation?.conversation_id) {
      setJobCreationMode("assistant");
      return;
    }
    setJobCreationMode("assistant");
    setAssistantLoading(true);
    setAssistantError("");
    try {
      // Restores history, draft, worksite and job status; a created job is never re-submitted.
      const conversation = await apiGet<HiringAgentConversation>(`/api/v1/jobs/assistant/agent/${encodeURIComponent(conversationId)}`);
      setAssistantConversation(conversation);
      setAssistantSelectedJobId(conversation.job_id || "");
      if (user?.id) localStorage.setItem(`gleska_hiring_agent_conversation:${user.id}`, conversation.conversation_id);
      window.setTimeout(() => document.getElementById("create-job")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    } catch (openError) {
      setAssistantError(`Couldn't open that conversation: ${errorText(openError)}`);
    } finally {
      setAssistantLoading(false);
    }
  };

  const renameRecent = async (conversationId: string, title: string) => {
    const updated = await apiPatch<HiringConversationSummary>(`/api/v1/jobs/assistant/agent/${encodeURIComponent(conversationId)}`, { title });
    setRecents((current) => current.map((item) => item.conversation_id === conversationId ? { ...item, title: updated.title } : item));
    // Rename bumps the revision; reload the open conversation so the next message isn't stale.
    if (conversationId === assistantConversation?.conversation_id) {
      const latest = await apiGet<HiringAgentConversation>(`/api/v1/jobs/assistant/agent/${encodeURIComponent(conversationId)}`);
      setAssistantConversation(latest);
    }
  };

  const deleteRecent = async (conversationId: string) => {
    await apiDelete(`/api/v1/jobs/assistant/agent/${encodeURIComponent(conversationId)}`);
    setRecents((current) => current.filter((item) => item.conversation_id !== conversationId));
    if (conversationId === assistantConversation?.conversation_id) resetAssistantConversation();
  };

  const resetAssistantConversation = () => {
    if (assistantLoading) return;
    if (user?.id) localStorage.removeItem(`gleska_hiring_agent_conversation:${user.id}`);
    setAssistantConversation(null);
    setAssistantSelectedJobId("");
    setAssistantInput("");
    setAssistantError("");
  };

  const reloadAssistantConversation = async () => {
    if (!assistantConversation?.conversation_id || assistantLoading) return;
    setAssistantLoading(true);
    setAssistantError("");
    try {
      const conversation = await apiGet<HiringAgentConversation>(
        `/api/v1/jobs/assistant/agent/${encodeURIComponent(assistantConversation.conversation_id)}`,
      );
      setAssistantConversation(conversation);
      setAssistantSelectedJobId(conversation.job_id || assistantSelectedJobId);
    } catch (loadError) {
      setAssistantError(`Couldn't reload the saved conversation: ${assistantErrorText(loadError)} Your message and job selection are preserved.`);
    } finally {
      setAssistantLoading(false);
    }
  };

  const sendAssistantMessage = async (messageText = assistantInput) => {
    const typed = messageText.trim();
    const files = assistantFiles;
    if ((!typed && !files.length) || assistantLoading) return;
    const consumesInput = typed === assistantInput.trim();
    setAssistantLoading(true);
    setAssistantError("");
    if (consumesInput) setAssistantInput("");
    const selectedJobId = assistantSelectedJobId;
    const uploaded: { file_key: string; filename: string }[] = [];
    try {
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        uploaded.push(await apiPost<{ file_key: string; filename: string }>("/api/v1/jobs/assistant/agent/upload", form, { timeoutMs: 120_000 }));
      }
    } catch (uploadError) {
      if (consumesInput) setAssistantInput(typed);
      setAssistantError(`Couldn't upload the attachment(s): ${errorText(uploadError)}`);
      setAssistantLoading(false);
      return;
    }
    const fileContext = uploaded.length
      ? `\n\n[Attached files for analysis: ${uploaded.map((f) => `${f.filename} (file_key: ${f.file_key})`).join(", ")}]`
      : "";
    const message = (typed || "Please analyze the attached file(s).") + fileContext;
    try {
      const conversation = await apiPost<HiringAgentConversation>("/api/v1/jobs/assistant/agent/message", {
        message,
        conversation_id: assistantConversation?.conversation_id,
        job_id: selectedJobId || undefined,
        selected_job_site_id: siteId || undefined,
        state_revision: assistantConversation?.state_revision,
      });
      setAssistantConversation(conversation);
      setAssistantSelectedJobId(conversation.job_id || selectedJobId);
      if (user?.id) localStorage.setItem(`gleska_hiring_agent_conversation:${user.id}`, conversation.conversation_id);
      setAssistantFiles([]);
    } catch (requestError) {
      if (consumesInput) setAssistantInput(typed);
      setAssistantError(assistantErrorText(requestError));
    } finally {
      setAssistantLoading(false);
    }
  };

  const discoverAssistantCandidates = async () => {
    const selectedJobId = assistantSelectedJobId;
    if (
      !selectedJobId
      || !assistantEligibleJobs.some((job) => job.id === selectedJobId)
      || assistantLoading
      || jobsLoadError
    ) return;

    setAssistantLoading(true);
    setAssistantError("");
    try {
      const conversation = await apiPost<HiringAgentConversation>("/api/v1/jobs/assistant/agent/discover", {
        job_id: selectedJobId,
        conversation_id: assistantConversation?.conversation_id,
        state_revision: assistantConversation?.state_revision,
      });
      setAssistantConversation(conversation);
      setAssistantSelectedJobId(conversation.job_id || selectedJobId);
      if (user?.id) localStorage.setItem(`gleska_hiring_agent_conversation:${user.id}`, conversation.conversation_id);
    } catch (discoveryError) {
      if (assistantConversation?.conversation_id) {
        try {
          const latest = await apiGet<HiringAgentConversation>(
            `/api/v1/jobs/assistant/agent/${encodeURIComponent(assistantConversation.conversation_id)}`,
          );
          setAssistantConversation(latest);
          setAssistantSelectedJobId(latest.job_id || selectedJobId);
        } catch {
          setAssistantSelectedJobId(selectedJobId);
        }
      }
      setAssistantError(`${assistantErrorText(discoveryError)} Your selected job and chat input are preserved.`);
    } finally {
      setAssistantLoading(false);
    }
  };

  const decideAssistantCandidate = async (
    candidate: HiringAgentConversation["candidate_results"][number],
    decision: "accept" | "reject",
  ) => {
    const jobId = assistantConversation?.job_id || assistantSelectedJobId;
    const workerProfileId = candidate.worker_profile_id;
    if (!workerProfileId || !jobId || !assistantSelectedJobIsEligible || assistantCandidateDecisionWorkerId) return;
    setAssistantCandidateDecisionWorkerId(workerProfileId);
    setAssistantCandidateDecisionError("");
    try {
      if (decision === "accept") {
        const result = await apiPost<{ match_status: string; job_status: string }>(
          `/api/v1/jobs/${encodeURIComponent(jobId)}/matches/accept`,
          { worker_profile_id: workerProfileId },
        );
        setAssistantCandidateDecisionStatuses((current) => ({
          ...current,
          [workerProfileId]: result.match_status,
        }));
        setJobs((current) => current.map((job) => job.id === jobId ? { ...job, status: result.job_status } : job));
        setNotice("Worker selected successfully.");
      } else {
        const result = await apiPost<{ match_status: string }>(
          `/api/v1/jobs/${encodeURIComponent(jobId)}/matches/reject`,
          { worker_profile_id: workerProfileId },
        );
        setAssistantCandidateDecisionStatuses((current) => ({
          ...current,
          [workerProfileId]: result.match_status,
        }));
        setNotice("Candidate declined for this job.");
      }
    } catch (decisionError) {
      if (decision === "accept" && decisionError instanceof ApiError && decisionError.status === 402
        && typeof decisionError.detail === "object" && decisionError.detail !== null
        && "code" in decisionError.detail && decisionError.detail.code === "COMMISSION_REQUIRED") {
        await startCommissionPayment(jobId, workerProfileId);
        setAssistantCandidateDecisionError("Commission payment is required to select this worker. Check the payment status below and verify it to finish.");
      } else if (decisionError instanceof ApiError
        && ["MATCH_NOT_FOUND", "MATCH_NOT_PENDING", "MATCH_EXPIRED", "WORKER_NOT_ELIGIBLE", "JOB_NOT_OPEN_FOR_HIRING", "HEADCOUNT_FILLED"].includes(String(decisionError.detail))) {
        setAssistantCandidateDecisionError("This candidate or job is no longer available for that action. Refresh candidate discovery before deciding.");
        void refreshAssistantCandidateDecisionStatuses(jobId)
          .then(setAssistantCandidateDecisionStatuses)
          .catch(() => setAssistantCandidateDecisionError("Candidate statuses could not be refreshed. Retry discovery."));
      } else {
        setAssistantCandidateDecisionError(errorText(decisionError));
      }
    } finally {
      setAssistantCandidateDecisionWorkerId(null);
    }
  };

  const confirmAssistantJob = async () => {
    if (!assistantConversation?.job_confirmation_token || assistantLoading) return;
    setAssistantLoading(true);
    setAssistantError("");
    try {
      const conversation = await apiPost<HiringAgentConversation>("/api/v1/jobs/assistant/agent/create", {
        conversation_id: assistantConversation.conversation_id,
        state_revision: assistantConversation.state_revision,
        confirmation_token: assistantConversation.job_confirmation_token,
      });
      setAssistantConversation(conversation);
      setNotice("AI-assisted job created successfully.");
      const refreshedJobs = await refresh();
      const createdJob = refreshedJobs?.find((job) => job.id === conversation.created_job_id);
      if (createdJob?.status === "SEARCHING") setAssistantSelectedJobId(createdJob.id);
      else if (conversation.created_job_id) setAssistantError("The job was created, but it is not currently eligible for candidate discovery.");
    } catch (requestError) {
      setAssistantError(assistantErrorText(requestError));
    } finally {
      setAssistantLoading(false);
    }
  };

  const reloadSummaries = async () => {
    const [summaryList, jobList] = await Promise.all([
      apiGet<JobMatchSummary[]>("/api/v1/jobs/match-summary"),
      apiGet<Job[]>("/api/v1/jobs"),
    ]);
    setSummaries(Object.fromEntries(summaryList.map((item) => [item.job_id, item])));
    setJobs(jobList);
  };

  const submitJob = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (submitting.current) return;
    const customDays = Number(wagePeriodDays);
    const customDaysValid = wagePeriod !== "CUSTOM" || (Number.isInteger(customDays) && customDays >= 1 && customDays <= 366);
    if (!jobTitle.trim() || jobTitle.trim().length > 120 || !siteId || Number(headcount) < 1 || Number(headcount) > 1000
      || Number(dailyWage) <= 0 || Number(dailyWage) > 100000000 || !customDaysValid || Number(duration) < 1 || Number(duration) > 365
      || Number(experience) < 0 || Number(experience) > 100 || !workTiming.trim()) {
      setError("Check each required field. Employee type, site, employees needed (1–1,000), wages (custom days 1–366), duration (1–365 days), experience (0–100 years), and working hours are required.");
      return;
    }
    submitting.current = true;
    setBusy("job");
    try {
      const created = await apiPost<Job>("/api/v1/jobs", {
        job_site_id: siteId,
        // Employee type is both the job title and the trade used for matching.
        title: jobTitle.trim(),
        trade_id: jobTitle.trim(),
        headcount_required: Number(headcount),
        wage_amount: Number(dailyWage),
        wage_period: wagePeriod,
        ...(wagePeriod === "CUSTOM" ? { wage_period_days: customDays } : {}),
        // Also sent for older backends; the current API recomputes it from the wage period.
        max_daily_salary: dailyWageEquivalent(Number(dailyWage), wagePeriod, customDays),
        work_duration_days: Number(duration),
        work_timing: workTiming.trim(),
        min_experience: Number(experience),
        required_skills: skills,
      });
      setJobs((current) => [created, ...current]);
      setJobTitle("");
      setHeadcount("1");
      setDailyWage("");
      setWagePeriod("DAY");
      setWagePeriodDays("");
      setDuration("");
      setExperience("0");
      setWorkTiming("");
      setSkills([]);
      setSkillInput("");
      setNotice("Search started. Matching employees will appear under your jobs.");
      try { await reloadSummaries(); } catch (refreshError) { setError(`Job was created, but dashboard refresh failed: ${errorText(refreshError)}`); }
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy("");
      submitting.current = false;
    }
  };

  const searchLocations = (query: string) => {
    window.clearTimeout(searchTimer.current);
    const requestSequence = ++locationSearchSequence.current;
    setLocationQuery(query);
    setChosenLocation(null);
    setLocationResults([]);
    if (query.trim().length < 2) {
      setLocationLoading(false);
      return;
    }
    searchTimer.current = window.setTimeout(async () => {
      setLocationLoading(true);
      setError("");
      try {
        const result = await apiGet<{ locations: LocationResult[] }>(`/api/v1/locations/search?q=${encodeURIComponent(query.trim())}`);
        if (requestSequence === locationSearchSequence.current) setLocationResults(result.locations);
      } catch (requestError) {
        if (requestSequence === locationSearchSequence.current) setError(errorText(requestError));
      } finally {
        if (requestSequence === locationSearchSequence.current) setLocationLoading(false);
      }
    }, 350);
  };

  const submitSite = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (submitting.current) return;
    if (!siteName.trim() || !chosenLocation) {
      setError("Enter a work-site name and select a location from the search results.");
      return;
    }
    submitting.current = true;
    setBusy("site");
    try {
      const created = await apiPost<JobSite>("/api/v1/job-sites/", {
        name: siteName.trim(),
        address: chosenLocation.address,
        city: chosenLocation.city || null,
        state: chosenLocation.state || null,
        pincode: chosenLocation.pincode || null,
        latitude: chosenLocation.latitude,
        longitude: chosenLocation.longitude,
        location_source: "SEARCH",
      });
      setSites((current) => [created, ...current]);
      setSiteId(created.id);
      setSiteName("");
      setLocationQuery("");
      setLocationResults([]);
      setChosenLocation(null);
      setShowSiteForm(false);
      setNotice("Work site added.");
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy("");
      submitting.current = false;
    }
  };

  const deleteSite = async (id: string) => {
    if (!window.confirm("Remove this work site? Sites linked to jobs cannot be removed.")) return;
    setError("");
    setBusy(`delete-site-${id}`);
    try {
      await apiDelete<void>(`/api/v1/job-sites/${id}`);
      setSites((current) => current.filter((site) => site.id !== id));
      if (siteId === id) setSiteId("");
      setNotice("Work site removed.");
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy("");
    }
  };

  const loadJobMatches = async (jobId: string) => {
    setJobMatches(null);
    setJobMatchesError("");
    setJobMatchesLoading(true);
    try {
      setJobMatches(await apiGet<JobMatches>(`/api/v1/jobs/${encodeURIComponent(jobId)}/matches`));
    } catch (requestError) {
      setJobMatchesError(errorText(requestError));
    } finally {
      setJobMatchesLoading(false);
    }
  };

  const openJob = async (job: Job, mode: "details" | "matches") => {
    setSelectedJob(null);
    setJobMatches(null);
    setJobMatchesError("");
    setJobViewMode(mode);
    setError("");
    setModalLoading(true);
    try {
      const details = await apiGet<JobDetails>(`/api/v1/jobs/${job.id}`);
      setSelectedJob(details);
      if (mode === "matches") await loadJobMatches(job.id);
    } catch (requestError) {
      setError(errorText(requestError));
      if (mode === "matches") setJobMatchesError(errorText(requestError));
      setSelectedJob(job as JobDetails);
    } finally {
      setModalLoading(false);
    }
  };

  const closeJob = () => {
    setSelectedJob(null);
    setJobMatches(null);
    setJobMatchesError("");
    setJobViewMode("details");
    setPaymentStatus("");
  };

  const acceptWorker = async (jobId: string, workerProfileId: string) => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(`accept-${workerProfileId}`);
    setError("");
    try {
      await apiPost(`/api/v1/jobs/${jobId}/matches/accept`, { worker_profile_id: workerProfileId });
      setNotice("Worker selected successfully.");
      await refresh();
      const job = jobs.find(({ id }) => id === jobId);
      if (job) await openJob(job, "matches");
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 402
        && typeof requestError.detail === "object" && requestError.detail !== null
        && "code" in requestError.detail && requestError.detail.code === "COMMISSION_REQUIRED") {
        await startCommissionPayment(jobId, workerProfileId);
      } else if (requestError instanceof ApiError && requestError.status === 402 && requestError.message.includes("SUBSCRIPTION_REQUIRED")) {
        setError("An active business subscription is required to select this worker.");
      } else {
        setError(errorText(requestError));
      }
    } finally {
      setBusy("");
      submitting.current = false;
    }
  };

  const startCommissionPayment = async (jobId: string, workerProfileId: string) => {
    try {
      setPaymentStatus("Creating secure commission payment...");
      const order = await apiPost<{ order_id: string; payment_session_id: string }>("/api/v1/payments/employer/create-commission-order", {
        job_id: jobId,
        worker_profile_id: workerProfileId,
      });
      const pending = { orderId: order.order_id, jobId, workerProfileId };
      localStorage.setItem(PENDING_COMMISSION_KEY, JSON.stringify(pending));
      setRecovery(pending);
      const cashfree = await loadCashfree();
      const mode = import.meta.env.VITE_CASHFREE_ENV === "production" ? "production" : "sandbox";
      await cashfree({ mode }).checkout({ paymentSessionId: order.payment_session_id, redirectTarget: "_self" });
      setRecovery(pending);
      setPaymentStatus("Payment is processing. Use Verify payment below when checkout returns.");
    } catch (paymentError) {
      setError(errorText(paymentError));
      setPaymentStatus("");
    }
  };

  const verifyCommission = useCallback(async (pending: PendingCommission) => {
    setBusy("payment");
    setError("");
    setPaymentStatus("Verifying commission payment...");
    try {
      const verification = await apiPost<{ status: string }>(`/api/v1/payments/verify/${encodeURIComponent(pending.orderId)}`, {});
      if (verification.status !== "SUCCESS") {
        setPaymentStatus(`Payment status: ${statusLabel(verification.status)}. Verify again when payment completes.`);
        return;
      }
      await apiPost(`/api/v1/jobs/${pending.jobId}/matches/accept`, { worker_profile_id: pending.workerProfileId });
      setAssistantCandidateDecisionStatuses((current) => ({
        ...current,
        [pending.workerProfileId]: "ACCEPTED",
      }));
      localStorage.removeItem(PENDING_COMMISSION_KEY);
      setRecovery(null);
      setPaymentStatus("Payment verified and worker selected.");
      setNotice("Payment verified and worker selected.");
      await refresh();
    } catch (verificationError) {
      setError(errorText(verificationError));
      setPaymentStatus("Payment or dispatch needs attention. Retry verification; do not pay again until the order status is checked.");
    } finally {
      setBusy("");
    }
  }, [refresh]);

  useEffect(() => {
    if (authLoading || user?.role !== "EMPLOYER") return;
    const stored = localStorage.getItem(PENDING_COMMISSION_KEY);
    if (!stored) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      let pending: PendingCommission;
      try {
        pending = JSON.parse(stored) as PendingCommission;
        if (!pending.orderId || !pending.jobId || !pending.workerProfileId) throw new Error("Invalid pending payment record.");
      } catch (parseError) {
        setError(errorText(parseError));
        return;
      }
      setRecovery(pending);
      const returnedOrderId = new URLSearchParams(window.location.search).get("order_id");
      if (returnedOrderId && returnedOrderId === pending.orderId) {
        window.history.replaceState({}, document.title, window.location.pathname);
        void verifyCommission(pending);
      }
    });
    return () => { active = false; };
  }, [authLoading, user, verifyCommission]);

  const cancelJob = async (job: Job) => {
    if (job.status !== "SEARCHING" || !window.confirm("Stop searching for workers and cancel this job?")) return;
    setBusy(`cancel-${job.id}`);
    setError("");
    try {
      await apiPost(`/api/v1/jobs/${job.id}/cancel`, {});
      setNotice("Job search cancelled.");
      await refresh();
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setBusy("");
    }
  };

  if (authLoading || loading) return <EmployerMobileShell><main className="employer-dashboard"><div className="employer-dashboard-state"><LoaderCircle className="spin" size={24} /><span>Loading employer dashboard…</span></div></main></EmployerMobileShell>;
  if (!user || user.role !== "EMPLOYER" || nextStep !== "DASHBOARD") return null;

  const assistantEligibleJobs = jobs.filter((job) => job.status === "SEARCHING");
  const assistantSelectedJob = jobs.find((job) => job.id === assistantSelectedJobId);
  const assistantSelectedJobIsEligible = assistantEligibleJobs.some((job) => job.id === assistantSelectedJobId);
  const selectAssistantJob = (jobId: string) => {
    if (assistantConversation?.job_id && jobId !== assistantConversation.job_id) {
      setAssistantError("This conversation is already linked to another job. Start a new chat before selecting a different job.");
      return;
    }
    setAssistantSelectedJobId(jobId);
    setAssistantError("");
  };
  const employerName = profile?.contact_person_name || user.name || "Employer";
  const scrollToCreateJob = () => {
    setJobCreationMode("manual");
    window.setTimeout(() => document.getElementById("create-job")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  return <EmployerMobileShell
    name={employerName}
    employerType={profile?.employer_type}
    profilePhotoUrl={user.profile_photo_url}
    onPostJob={scrollToCreateJob}
    headerAction={<button className="employer-icon-button" type="button" onClick={() => void refresh()} disabled={loading} aria-label="Refresh dashboard" title="Refresh"><RefreshCw size={17} className={loading ? "spin" : ""} /></button>}
    sidebarSection={({ closeMobile }) => <HiringRecents
      conversations={recents}
      loading={recentsLoading}
      error={recentsError}
      activeConversationId={assistantConversation?.conversation_id || null}
      onSelect={(conversationId) => { closeMobile(); void openRecent(conversationId); }}
      onRename={renameRecent}
      onDelete={deleteRecent}
      onRetry={() => { setRecentsLoading(true); setRecentsReload((value) => value + 1); }}
    />}
  >
    <main className="employer-dashboard">

      {loadError && <div className="employer-alert is-error" role="alert"><AlertCircle size={18} /><span>{loadError}</span><button type="button" onClick={() => void refresh()}>Retry</button></div>}
      {error && <div className="employer-alert is-error" role="alert"><AlertCircle size={18} /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={18} /></button></div>}
      {notice && <div className="employer-alert is-success" role="status"><CheckCircle2 size={18} /><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={18} /></button></div>}

      {recovery && <section className="employer-payment-recovery">
        <div><strong>Commission payment needs verification</strong><p>Worker selection is not confirmed until payment is verified and the backend accepts the dispatch.</p>{paymentStatus && <small>{paymentStatus}</small>}</div>
        <button type="button" disabled={busy === "payment"} onClick={() => void verifyCommission(recovery)}>{busy === "payment" ? "Checking…" : "Verify payment"}</button>
      </section>}

      <section className="employer-summary-grid" aria-label="Employer summary">
        <article className="employer-summary-card"><h2>{profile?.employer_type === "INDIVIDUAL" ? "Entitlement" : "Subscription"}</h2>
          {(() => {
            // Status colour follows the real state; the icon + label carry it too.
            if (profile?.employer_type === "INDIVIDUAL") {
              const due = profile.commission_required_for_next_worker;
              return <strong className={due ? "is-warning" : "is-good"}>{due ? <AlertCircle size={15} aria-hidden="true" /> : <CheckCircle2 size={15} aria-hidden="true" />}{due ? "Commission due" : "Free employees left"}</strong>;
            }
            const active = Boolean(profile?.trial_active || profile?.subscription_active);
            const label = profile?.trial_active ? "Free trial" : profile?.subscription_active ? "Active" : profile?.payment_required ? "Payment Required" : "Not Active";
            const tone = active ? "is-good" : profile?.payment_required ? "is-bad" : "is-neutral";
            return <strong className={tone}>{active ? <CheckCircle2 size={15} aria-hidden="true" /> : <AlertCircle size={15} aria-hidden="true" />}{label}</strong>;
          })()}
        </article>
        <article className="employer-summary-card"><h2>Active Employees</h2><strong>{activeEmployeeCount ?? "—"}</strong></article>
        <article className="employer-summary-card"><h2>Available Matches</h2><strong>{workerCount ?? "—"}</strong></article>
      </section>

      <section className="employer-section-card" id="create-job">
        <h2 className="employer-find-heading">Find Employees</h2>
        <>
          <div className="employer-mode-tabs" role="tablist" aria-label="Find employees with">
            <button type="button" role="tab" aria-selected={jobCreationMode === "assistant"} className={jobCreationMode === "assistant" ? "is-active" : ""} onClick={() => setJobCreationMode("assistant")}>AI Assistant</button>
            <button type="button" role="tab" aria-selected={jobCreationMode === "manual"} className={jobCreationMode === "manual" ? "is-active" : ""} onClick={() => setJobCreationMode("manual")}>Manual Form</button>
          </div>
          {jobCreationMode === "assistant" ? <div className="employer-assistant">
            <div className="employer-assistant-heading">
              {(assistantEligibleJobs.length > 0 || assistantSelectedJobId) ? <select
                className="employer-assistant-job-picker"
                aria-label="Discuss candidates for a searching job"
                value={assistantSelectedJobId}
                disabled={assistantLoading || Boolean(jobsLoadError)}
                onChange={(event) => selectAssistantJob(event.target.value)}
              >
                <option value="">Candidates for a job…</option>
                {assistantEligibleJobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
                {assistantSelectedJobId && !assistantSelectedJobIsEligible && (
                  <option value={assistantSelectedJobId} disabled>{assistantSelectedJob?.title || "Selected job"} — no longer searching</option>
                )}
              </select> : <span />}
              <button className="employer-primary-button employer-new-chat" type="button" disabled={assistantLoading} onClick={resetAssistantConversation}><RotateCcw size={15} />New Chat</button>
            </div>
            {jobsLoadError
              ? <p className="employer-inline-note" role="alert">Unable to load your jobs. Retry before discovering candidates. <button type="button" onClick={() => void refresh()}>Retry</button></p>
              : assistantSelectedJobId
                ? <div className="employer-alert" role="status">
                    <span>{assistantSelectedJobIsEligible
                      ? `Candidate discovery is scoped to “${assistantSelectedJob?.title}”. Discovery does not create a job.`
                      : "The selected job is not currently eligible for candidate discovery."}</span>
                    <button
                      className="employer-primary-button"
                      type="button"
                      disabled={!assistantSelectedJobIsEligible || assistantLoading || Boolean(jobsLoadError)}
                      onClick={() => void discoverAssistantCandidates()}
                    >
                      Find matching candidates
                    </button>
                  </div>
                : null}
            {!sites.length && <p className="employer-inline-note">Add a work site before confirming a job.</p>}
            {assistantError && <div className="employer-alert is-error" role="alert"><AlertCircle size={17} /><span>{assistantError}</span>{assistantConversation?.conversation_id && <button type="button" onClick={() => void reloadAssistantConversation()} disabled={assistantLoading}>Reload saved conversation</button>}<button type="button" onClick={() => setAssistantError("")} aria-label="Dismiss assistant error"><X size={17} /></button></div>}
            <div className="employer-assistant-messages" aria-live="polite">
              {(assistantConversation?.history?.length ? assistantConversation.history : [{ role: "assistant" as const, content: "Tell me which employees you need, or ask about one of your existing jobs. I can prepare the requirement and show matching candidates." }]).map((message, index) =>
                <div key={`${index}-${message.role}`} className={`employer-chat-message ${message.role}`}><span>{message.content}</span></div>)}
              {assistantLoading && <p className="employer-inline-note"><LoaderCircle size={15} className="spin" />Assistant is working…</p>}
            </div>
            {assistantFiles.length > 0 && <div className="employer-attachment-chips">
              {assistantFiles.map((file, index) => <span key={`${file.name}-${index}`}><Paperclip size={12} aria-hidden="true" />{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAssistantFiles((current) => current.filter((_, i) => i !== index))}><X size={12} /></button></span>)}
            </div>}
            {voice.error && <p className="employer-inline-note" role="alert">{voice.error} <button type="button" onClick={voice.clearError}>Dismiss</button></p>}
            <form className="employer-assistant-compose" onSubmit={(event) => { event.preventDefault(); void sendAssistantMessage(); }}>
              <span className="employer-compose-site" title={sites.find((site) => site.id === siteId)?.name || "Select worksite"}>
                <MapPin size={15} aria-hidden="true" />
                <select aria-label="Select Work Site" value={siteId} onChange={(event) => setSiteId(event.target.value)}><option value="">Select worksite</option>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select>
              </span>
              <span className="employer-plus">
                <button type="button" className="employer-plus-button" aria-label="Add attachments or connectors" aria-haspopup="menu" aria-expanded={plusMenuOpen} disabled={assistantLoading} onClick={() => setPlusMenuOpen((value) => !value)}><Plus size={18} /></button>
                {plusMenuOpen && <>
                  <button type="button" className="employer-plus-backdrop" aria-label="Close menu" onClick={() => setPlusMenuOpen(false)} />
                  <span className="employer-plus-menu" role="menu" aria-label="Add to message">
                    {ASSISTANT_UPLOAD_OPTIONS.map((option) => <label key={option.key} role="menuitem" tabIndex={0}>
                      <input type="file" multiple accept={option.accept} className="employer-visually-hidden" tabIndex={-1} onChange={(event) => {
                        const picked = Array.from(event.target.files ?? []);
                        event.target.value = "";
                        setPlusMenuOpen(false);
                        if (picked.length) setAssistantFiles((current) => [...current, ...picked]);
                      }} />
                      <option.icon size={16} aria-hidden="true" />{option.label}
                    </label>)}
                    <button type="button" role="menuitem" onClick={() => { setPlusMenuOpen(false); void Browser.open({ url: WEBSITE_CONNECTORS_URL }); }}><Plug size={16} aria-hidden="true" />Connectors</button>
                  </span>
                </>}
              </span>
              <input maxLength={4000} value={assistantInput} onChange={(event) => setAssistantInput(event.target.value)} placeholder="Describe the employees you need…" disabled={assistantLoading} />
              {voice.isSupported && <button type="button" className={`employer-mic-button${voice.isListening ? " is-listening" : ""}`} disabled={assistantLoading || voice.status === "transcribing"} aria-label={voice.isListening ? "Stop voice input" : "Start voice input"} onClick={() => (voice.isListening ? voice.stop() : voice.start())}>{voice.status === "transcribing" ? <LoaderCircle size={17} className="spin" /> : voice.isListening ? <MicOff size={17} /> : <Mic size={17} />}</button>}
              <button className="employer-primary-button employer-send-button" type="submit" disabled={assistantLoading || (!assistantInput.trim() && assistantFiles.length === 0)} aria-label="Send message"><ArrowUp size={17} /></button>
            </form>
            {assistantConversation && (assistantConversation.job_confirmation_token || assistantConversation.created_job_id) && !assistantSelectedJobId && <div className="employer-assistant-draft">
              <div><h3>{assistantConversation.created_job_id ? "Job created" : "Review job details"}</h3><p>{assistantConversation.job_draft.title || ""}</p></div>
              <dl>
                <div><dt>Employees</dt><dd>{assistantConversation.job_draft.headcount_required ?? "Not specified"}</dd></div>
                <div><dt>Wages</dt><dd>{enteredWage(assistantConversation.job_draft)}</dd></div>
                <div><dt>Duration</dt><dd>{assistantConversation.job_draft.work_duration_days == null ? "Not specified" : `${assistantConversation.job_draft.work_duration_days} days`}</dd></div>
                <div><dt>Experience</dt><dd>{assistantConversation.job_draft.min_experience == null ? "Not specified" : `${assistantConversation.job_draft.min_experience} years`}</dd></div>
                <div><dt>Working hours</dt><dd>{assistantConversation.job_draft.work_timing || "Not specified"}</dd></div>
                <div><dt>Work site</dt><dd>{sites.find((site) => site.id === (assistantConversation.job_site_id || siteId))?.name || assistantConversation.job_site_name || "Select a work site"}</dd></div>
              </dl>
              {!!assistantConversation.job_draft.required_skills.length && <p><strong>Skills:</strong> {assistantConversation.job_draft.required_skills.join(", ")}</p>}
              {assistantConversation.created_job_id ? <p className="employer-inline-note"><CheckCircle2 size={16} />Job created.</p>
                : assistantConversation.job_confirmation_token && !assistantSelectedJobId && <button className="employer-primary-button" type="button" disabled={assistantLoading || !siteId} onClick={() => void confirmAssistantJob()}>{assistantLoading ? "Creating…" : <><CheckCircle2 size={17} />Confirm &amp; Create Job</>}</button>}
            </div>}
            {assistantSelectedJobId && assistantConversation?.candidate_result_status === "NOT_RETRIEVED" && <p className="employer-inline-note">Candidate matches have not been requested for this conversation yet.</p>}
            {assistantConversation?.candidate_result_status === "NO_MATCHES" && <div className="employer-alert" role="status"><span>{assistantConversation.candidate_result_note || "No eligible matching workers were found for this job."}</span></div>}
            {assistantConversation?.candidate_result_status === "FAILED" && <div className="employer-alert is-error" role="alert"><span>{assistantConversation.candidate_result_note || "Candidate discovery failed. Your job selection is preserved; retry the request."}</span></div>}
            {assistantConversation?.candidate_result_status === "FOUND" && <div className="employer-assistant-candidates">
              <h3>{assistantSelectedJobIsEligible ? "Eligible matches returned by the backend" : "Previously retrieved matches — job no longer searching"}</h3>
              {assistantConversation.candidate_retrieved_at && <p>Retrieved {new Date(assistantConversation.candidate_retrieved_at).toLocaleString()}</p>}
              {assistantConversation.candidate_result_note && <p>{assistantConversation.candidate_result_note}</p>}
              {assistantConversation.candidate_results.map((candidate) => {
                const decisionStatus = candidate.worker_profile_id
                  ? assistantCandidateDecisionStatuses[candidate.worker_profile_id]
                  : undefined;
                return <article key={candidate.candidate_ref}>
                  <strong>{candidate.name || candidate.candidate_ref}</strong>
                  <p>{[candidate.trade || "Trade unavailable", candidate.experience_years != null ? `${candidate.experience_years} years` : "Experience unavailable"].join(" · ")}</p>
                  <p>{candidate.skills.length ? candidate.skills.join(", ") : "Skills unavailable"} · {money(candidate.expected_daily_wage)} / day</p>
                  <p>{candidate.availability_status || "Availability unavailable"}{candidate.projected_distance_m != null ? ` · Projected: ${distanceLabel(candidate.projected_distance_m)}` : ""}</p>
                  {candidate.verified_evidence.length > 0 && <div><strong>Match evidence returned by the backend</strong><ul>{candidate.verified_evidence.map((item) => <li key={item}>{item}</li>)}</ul></div>}
                  {candidate.unavailable_fields.length > 0 && <p>Not available: {candidate.unavailable_fields.join(", ")}</p>}
                  <div className="employer-candidate-actions">
                    {!candidate.worker_profile_id ? <span>Refresh candidate discovery to enable decisions for this saved result.</span>
                      : decisionStatus === "ACCEPTED" ? <strong>Selected for this job</strong>
                      : decisionStatus === "REJECTED" ? <strong>Declined for this job</strong>
                        : <>
                          <button className="employer-primary-button" type="button" disabled={!assistantSelectedJobIsEligible || assistantCandidateDecisionStatusLoading || assistantCandidateDecisionWorkerId !== null} onClick={() => void decideAssistantCandidate(candidate, "accept")}>
                            {assistantCandidateDecisionWorkerId === candidate.worker_profile_id ? "Updating…" : "Select worker"}
                          </button>
                          <button className="employer-subtle-button" type="button" disabled={!assistantSelectedJobIsEligible || assistantCandidateDecisionStatusLoading || assistantCandidateDecisionWorkerId !== null} onClick={() => void decideAssistantCandidate(candidate, "reject")}>Decline</button>
                        </>}
                  </div>
                </article>;
              })}
              {assistantCandidateDecisionError && <p className="employer-alert is-error" role="alert">{assistantCandidateDecisionError}</p>}
            </div>}
          </div> : <form className="employer-form-grid" onSubmit={(event) => void submitJob(event)}>
          <label className="employer-field employer-field-wide">Employee type<input required maxLength={120} list="employer-employee-types" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="e.g. Electrician, CNC Operator, Welder, Helper" /></label>
          <datalist id="employer-employee-types">{["Electrician", "Plumber", "Carpenter", "Mason", "Painter", "Welder", "Fitter", "CNC Operator", "Helper", "Driver", "Cook", "AC Technician", "Housekeeping", "Security Guard", "Labourer"].map((type) => <option key={type} value={type} />)}</datalist>
          <label className="employer-field">Work site<select required value={siteId} onChange={(event) => setSiteId(event.target.value)}><option value="">Select a work site</option>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
          <button className="employer-subtle-button" type="button" onClick={() => { setShowSiteForm(true); document.getElementById("employer-sites")?.scrollIntoView({ behavior: "smooth" }); }}>Add work site</button>
          <label className="employer-field">Employees needed<input required type="number" min="1" max="1000" value={headcount} onChange={(event) => setHeadcount(event.target.value)} placeholder="Number of employees needed" /></label>
          <div className="employer-field">
            <label htmlFor="employer-wage-amount">Wages (₹)</label>
            <div className="employer-wage-row">
              <input id="employer-wage-amount" required type="number" min="1" max="100000000" inputMode="decimal" value={dailyWage} onChange={(event) => setDailyWage(event.target.value)} placeholder="Amount" />
              <select aria-label="Wage period" value={wagePeriod} onChange={(event) => { const period = event.target.value as WagePeriod; setWagePeriod(period); if (period !== "CUSTOM") setWagePeriodDays(""); }}>
                {WAGE_PERIOD_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            {wagePeriod === "CUSTOM" && <label className="employer-wage-days">Covers<input required type="number" inputMode="numeric" min="1" max="366" step="1" value={wagePeriodDays} onChange={(event) => setWagePeriodDays(event.target.value)} placeholder="Days" aria-label="Number of days the wage covers" />days</label>}
          </div>
          <label className="employer-field">Duration (days)<input required type="number" min="1" max="365" value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
          <label className="employer-field">Minimum experience (years)<input required type="number" min="0" max="100" step="0.1" value={experience} onChange={(event) => setExperience(event.target.value)} /></label>
          <label className="employer-field employer-field-wide">Working hours<input required maxLength={120} value={workTiming} onChange={(event) => setWorkTiming(event.target.value)} placeholder="e.g. 9 AM to 6 PM" /></label>
          <div className="employer-field employer-field-wide"><label htmlFor="employer-skills">Required skills (optional)</label><div className="employer-skill-input"><input id="employer-skills" value={skillInput} onChange={(event) => setSkillInput(event.target.value)} placeholder="Add a skill" onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); const value = skillInput.trim(); if (value && !skills.includes(value)) setSkills((current) => [...current, value]); setSkillInput(""); } }} /><button type="button" onClick={() => { const value = skillInput.trim(); if (value && !skills.includes(value)) setSkills((current) => [...current, value]); setSkillInput(""); }}>Add</button></div><div className="employer-skill-list">{skills.map((skill) => <button key={skill} type="button" onClick={() => setSkills((current) => current.filter((value) => value !== skill))}>{skill} ×</button>)}</div></div>
          <button className="employer-primary-button employer-field-wide" type="submit" disabled={busy === "job"}>{busy === "job" ? <><LoaderCircle className="spin" size={17} />Searching…</> : "Search"}</button>
          </form>}
        </>
      </section>

      <section className="employer-section-card" id="employer-jobs">
        <div className="employer-section-heading"><div><p className="employer-eyebrow">Your hiring activity</p><h2>Created jobs <span className="employer-count">{jobs.length}</span></h2></div></div>
        {jobs.length === 0 ? <div className="employer-empty-state"><BriefcaseBusiness size={25} /><strong>No jobs yet</strong><p>Create a job to find eligible workers.</p><button className="employer-primary-button" type="button" onClick={scrollToCreateJob}><Plus size={17} />Create your first job</button></div>
          : <div className="employer-job-list">{jobs.map((job) => {
            const summary = summaries[job.id];
            return <article className="employer-job-item" key={job.id}>
              <div className="employer-job-copy"><div className="employer-job-title-row"><h3>{job.title}</h3><span className={`employer-status-badge status-${job.status.toLowerCase()}`}>{statusLabel(job.status)}</span></div>
                <p>{job.headcount_required} employee{job.headcount_required === 1 ? "" : "s"} needed · {enteredWage(job)}</p>
                <p>{summary ? `${summary.accepted_count} selected · ${summary.current_match_count} suitable matches` : "Match count unavailable"}</p>
              </div>
              <div className="employer-job-actions">
                {job.status !== "CANCELLED" && job.status !== "COMPLETED" && <button className="employer-secondary-button" type="button" onClick={() => void openJob(job, "matches")}><Users size={16} />Workers</button>}
                <button className="employer-secondary-button" type="button" onClick={() => void openJob(job, "details")}><Eye size={16} />Details</button>
                {job.status === "SEARCHING" && <button className="employer-danger-button" type="button" disabled={busy === `cancel-${job.id}`} onClick={() => void cancelJob(job)}><X size={16} />Stop search</button>}
              </div>
            </article>;
          })}</div>}
      </section>

      <section className="employer-section-card" id="employer-sites">
        <div className="employer-section-heading"><div><p className="employer-eyebrow">Locations</p><h2>Work sites <span className="employer-count">{sites.length}</span></h2></div><button className="employer-primary-button" type="button" onClick={() => setShowSiteForm((value) => !value)}><Plus size={17} />{showSiteForm ? "Close" : "Add site"}</button></div>
        {showSiteForm && <form className="employer-form-grid" onSubmit={(event) => void submitSite(event)}>
          <label className="employer-field employer-field-wide">Site name<input required maxLength={160} value={siteName} onChange={(event) => setSiteName(event.target.value)} placeholder="Enter work site name" /></label>
          <label className="employer-field employer-field-wide">Search location<input value={locationQuery} onChange={(event) => searchLocations(event.target.value)} placeholder="Search an address (at least 3 characters)" /></label>
          {locationLoading && <p className="employer-inline-note employer-field-wide">Searching locations…</p>}
          {locationResults.length > 0 && <div className="employer-location-results employer-field-wide" role="listbox" aria-label="Location results">{locationResults.map((location) => <button key={`${location.latitude}-${location.longitude}`} type="button" onClick={() => { setChosenLocation(location); setLocationQuery(location.address); setLocationResults([]); }}><MapPin size={16} /><span>{location.address}{location.city ? `, ${location.city}` : ""}{location.state ? `, ${location.state}` : ""}</span></button>)}</div>}
          {chosenLocation && <p className="employer-location-selected employer-field-wide"><CheckCircle2 size={16} />Selected: {chosenLocation.address}</p>}
          <button className="employer-primary-button employer-field-wide" type="submit" disabled={busy === "site"}>{busy === "site" ? <><LoaderCircle className="spin" size={17} />Saving…</> : "Save work site"}</button>
        </form>}
        {sites.length === 0 ? <div className="employer-empty-state"><MapPin size={25} /><strong>No work sites yet</strong><p>Add a verified location before creating a job.</p></div>
          : <div className="employer-site-list">{sites.map((site) => <article key={site.id} className="employer-site-item"><MapPin size={19} /><div><strong>{site.name}</strong><p>{[site.address, site.city, site.state].filter(Boolean).join(", ")}</p></div><button className="employer-danger-button" type="button" disabled={busy === `delete-site-${site.id}`} onClick={() => void deleteSite(site.id)} aria-label={`Remove ${site.name}`}><X size={16} />Remove</button></article>)}</div>}
      </section>

      {selectedJob && <div className="employer-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeJob(); }}>
        <section className="employer-job-modal" role="dialog" aria-modal="true" aria-labelledby="employer-modal-title">
        <header><div><p className="employer-eyebrow">{jobViewMode === "matches" ? "Suitable workers" : "Job details"}</p><h2 id="employer-modal-title">{selectedJob.title}</h2></div><button type="button" onClick={closeJob} aria-label="Close job details"><X size={22} /></button></header>
          {modalLoading ? <div className="employer-dashboard-state"><LoaderCircle className="spin" size={22} />Loading job details…</div> : <>
          {jobViewMode !== "matches" ? <div className="employer-detail-grid"><p><strong>Status</strong>{statusLabel(selectedJob.status)}</p><p><strong>Work site</strong>{selectedJob.job_site?.name || "Unknown"}</p><p><strong>Address</strong>{selectedJob.job_site?.address || "Not provided"}</p><p><strong>Employees</strong>{selectedJob.headcount_required}</p><p><strong>Wages</strong>{enteredWage(selectedJob)}</p><p><strong>Duration</strong>{selectedJob.work_duration_days ?? "Not specified"} days</p><p><strong>Experience</strong>{selectedJob.min_experience ?? "Not specified"} years</p><p><strong>Working hours</strong>{selectedJob.work_timing || "Not specified"}</p></div>
            : jobMatchesLoading ? <div className="employer-dashboard-state"><LoaderCircle className="spin" size={22} />Refreshing matching workers…</div>
            : jobMatchesError ? <div className="employer-alert is-error" role="alert"><p>{jobMatchesError}</p><button type="button" className="employer-secondary-button" onClick={() => void loadJobMatches(selectedJob.id)}><RefreshCw size={16} />Try again</button></div>
            : jobMatches ? <><div className="employer-match-summary"><strong>{jobMatches.matching_status.replaceAll("_", " ")}</strong><span>{jobMatches.selected_count} selected · {jobMatches.remaining_count} slots remaining</span></div>
              {jobMatches.matches.length === 0 ? <div className="employer-empty-state"><Users size={24} /><strong>No suitable workers right now</strong><p>Check back later for refreshed matches.</p></div> : <div className="employer-worker-list">{jobMatches.matches.map((worker) => <article key={worker.worker_profile_id} className="employer-worker-item"><div className="employer-worker-avatar">{worker.name?.charAt(0).toUpperCase() || "W"}</div><div className="employer-worker-copy"><strong>{worker.name || "Worker"}</strong><p>{[worker.trade_id, worker.experience_years != null ? `${worker.experience_years} years experience` : null, distanceLabel(worker.distance_m)].filter(Boolean).join(" · ")}</p><p>{worker.skills.join(", ") || "No skills listed"} · {money(worker.expected_daily_wage)} / day</p><small>{statusLabel(worker.status)}{worker.availability_status ? ` · ${statusLabel(worker.availability_status)}` : ""}</small></div>{worker.status === "PENDING" && <button type="button" className="employer-primary-button" disabled={busy === `accept-${worker.worker_profile_id}`} onClick={() => void acceptWorker(selectedJob.id, worker.worker_profile_id)}>{busy === `accept-${worker.worker_profile_id}` ? "Selecting…" : "Select worker"}</button>}</article>)}</div>}
              {jobMatches.selected_workers.length > 0 && <section className="employer-selected-workers"><h3>Selected workers</h3>{jobMatches.selected_workers.map((worker) => <p key={worker.worker_profile_id}><CheckCircle2 size={16} />{worker.name || "Worker"} · {statusLabel(worker.status)}</p>)}</section>}
            </> : null}
          </>}
        </section>
      </div>}
    </main>
  </EmployerMobileShell>;
}
