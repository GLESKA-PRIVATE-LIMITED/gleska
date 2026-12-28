# Project status

Last verified: 2026-11-02, commit 401e135+. Update at the end of every task.

## Done (verified in code)
- Worker/employer accounts: Supabase + MSG91 OTP auth, onboarding, verification (Cashfree), terms.
- Registered business/industry CIN and Aadhaar checks are optional during onboarding; verification
  remains available afterward. Completed employers default to the Hiring dashboard.
- Jobs, job sites, PostGIS matching, attendance, subscriptions/payments (Cashfree), notifications.
- Hiring agent with connector tools and OAuth connectors page.
  - Open worker-pool search (2026-11-05): `hiring.search_workers` lets the agent answer
    free-form requirements ("I want 5 electricians") by searching the whole worker pool via the
    `list_employer_workers` RPC (trade/skill/experience/wage, optional city for location-aware
    results) with no job required, then offers to create a job. Service
    `EmployerWorkerService.search_available_workers`; tool `app/agents/hiring/tools.py`; tests
    `tests/test_employer_worker_directory.py`. (Job-tied `discover_candidates` is unchanged.)
  - Interview invites + hire-gated worker contact (2026-11-05): `hiring.send_interview_invite`
    lets the agent invite a worker by `worker_profile_id` — the backend resolves the worker's
    phone/email via `get_worker_contact_secure` (migration 113, revoked from anon/authenticated)
    and sends by WhatsApp (approved template) and/or email without exposing the raw contact.
    The employer sees a worker's phone/email only AFTER selecting/hiring them, via
    `GET /jobs/{job_id}/workers/{worker_profile_id}/contact` (`JobMatchService.get_worker_contact_for_user`,
    ACCEPTED-gated) and the "Show contact" button on selected-worker cards. The manual job form
    also now captures a Required Trade (falls back to the title) so matching filters by trade.
    Service `app/services/interview_invite_service.py`; tests `tests/test_interview_invite.py`.
    `hiring.list_my_workers` (2026-11-05) lists the workers the employer already selected/completed
    (ACCEPTED/COMPLETED; no phone/email) so the agent can answer "my workers" questions and pick a
    `worker_profile_id` for an invite. `EmployerWorkerService.list_selected_workers`.
  - 16 connector tools (incl. Gmail list/read) wired in
    `gleska-backend-f/app/agents/hiring/connector_tools.py`
    and registered per-request in `_build_tooling` of `hiring_agent_service.py`.
  - OAuth flow (`init` + `callback`) implemented for Google, Slack, Zoom, LinkedIn,
    Facebook/Instagram, Microsoft, GitHub in
    `gleska-backend-f/app/services/connectors/oauth_service.py`.
  - OAuth client credentials configured so far: **Google** (production, External).
    Gmail read requires `gmail.readonly` scope (added 2026-11-02); existing users
    must re-authorize to grant it. Slack, Zoom, LinkedIn, Facebook, Microsoft
    still require provider-side client registration by the owner.
  - WhatsApp (via MSG91), OCR (via Gemini), GitHub (public API) marked always-on
    so employers do not need to connect them. WhatsApp sends from the GO LESKA
    business number (`MSG91_WHATSAPP_NUMBER`), never a personal account.
  - Branch `fix/connector-agent-tools` (2026-11-03, not merged/deployed): token refresh,
    shared Google grant, email from the employer's Gmail/Outlook, Teams from the saved
    webhook, Facebook Page posting, tool errors returned to the model, tokens encrypted
    at rest, migration 108 (connector_tokens backend-only). See KI-30. Deploy needs
    `MSG91_WHATSAPP_NUMBER` + `CONNECTOR_TOKEN_ENCRYPTION_KEY` on Render, then migration 108.
  - Chat composer supports file upload (25 MB, extension allowlist) and voice
    (Web Speech API) for Hiring; General Work uses the backend `/transcribe` route.
- Procurement (buyer + supplier, RFQ/quotes/POs) and Financial agent (invoices, scans, audits).
- Account deletion feature (backend fallback path; DB function broken — KI-03; profile-photo cleanup fixed — KI-19).
- Android release signing from env/untracked file (3c21127).
- General Work workspace (aabb165): chat, attachments, camera, voice, library, projects, plugins.
  Tests: backend `tests/test_general_work.py`, web `gleska-website/src/components/agents/general-work/generalWork.test.tsx`.
- Aadhaar OTP verification sends Cashfree's `ref_id` back exactly as issued (a string), keeps it
  after failures/timeouts, logs sanitized provider errors (KI-20); tests in
  `gleska-backend-f/tests/test_cashfree_verification.py`. Needs a production check after deploy.

- AI billing increment 1 (ADR 0007), **pushed to `main` 2026-10-31 (4e2be7f) at the owner's request**; migration
  104 **applied to production Supabase 2026-10-31** (verified: 9 tables with RLS, 6 functions, money
  functions service_role-only, settings v1 seeded). AI requests fail closed until a price + FX rate
  are entered and credits granted in `/admin/billing`. Central AI gateway, versioned
  pricing, credit wallet + append-only ledger (migration 104), all 7 Gemini call sites metered,
  billing APIs, admin page `/admin/billing` ("AI Billing": readiness, prices, FX, credit rules,
  employer wallets + credit adjustments, usage by agent, audit log). Tests: `tests/test_ai_gateway.py`, `tests/test_billing_api.py`,
  `gleska-website/supabase/tests/`.
- AI billing increment 3: employer page `/employer/billing` ("AI Credits" in the employer sidebar) —
  balance, usage by agent, recent requests, credit history; provider cost/markup hidden from employers.
  Test `gleska-website/src/app/employer/billing/page.test.tsx`.
- AI billing increment 2 (migration 105 **applied to production 2026-10-31**): online credit purchase via
  Cashfree (custom 5–2,500 credits), purchase history, printable receipts, admin purchases table.
  Tests: `tests/test_credit_purchases.py`, `supabase/tests/105_credit_purchases_test.sql`,
  `src/app/employer/billing/**/page.test.tsx`.

- Company Brain (ADR 0008, docs/company-brain/) **built 2026-10-31, not deployed**: `/company-brain`
  chat with evidence-validated answers over hiring, attendance, financial, procurement, payments,
  AI usage and logistics data; document RAG (uploads, General Work files, scanned bills; FTS +
  pgvector); executive summaries; conversation history; admin health endpoint. Needs migrations
  106 + 107: **both applied to production 2026-10-31** (107 = the DROP-free version from d68f866,
  verified: tables, indexes, FKs, RLS, per-role privileges, existing row counts unchanged). Logistics agent now stores vehicles/rental requests server-side (migration 107).
  Tests: `tests/test_company_brain_*.py`, `tests/test_logistics_api.py`, eval suite (44/44),
  `supabase/tests/106_company_brain_test.sql`, `src/components/agents/company-brain/companyBrain.test.tsx`.

- Landing page (2026-12-27): 8 agent cards (Company's Brain card removed; its entry point is now the
  clickable "Company's Digital Brain / Core Orchestrator" centre of the deployment diagram), whole
  cards are links (no Dashboard label, no icons, centred names), "Live deployed agents" badge
  removed, navbar wordmark GOLESKA / GLESKA PRIVATE LIMITED (`components/landing/`).
  The subtitle line is letter-spread to exactly GOLESKA's width; the "Ready to experience the
  future" heading was removed.
  Public pages (home, about, contact, terms, privacy, get-hired) use `bg-site` (#C9CBCF); the two
  home panels use `bg-panel` (#E4E5E7) — tokens in `globals.css`. Navbar is attached to the top
  with rounded bottom corners. Section headings use Archivo Expanded SemiBold (`next/font`,
  `.font-display-heading`). Deployment status badges take the agent's colour when subscribed.
  Public brand is "GOLESKA" everywhere on the website (no "GO LESKA AI"; internal `goleska_*`
  keys, headers and domains unchanged; the Android app still shows the old name). Public pages
  share one studio-black footer (`components/landing/SiteFooter.tsx`): utility bar (social,
  phone/email/location links with hover/focus tooltips, Terms/Privacy/Delete Account), oversized
  GOLESKA wordmark, copyright. Contact details live in `lib/contact-info.ts` (footer + contact section).
- Hiring dashboard (website, 2026-12-27): no welcome banner; summary cards Subscription / Active
  Employees (`active_count` from `/employers/me/available-worker-count` = distinct hired workers on
  SEARCHING/FILLED jobs) / Available Matches, no icons or price line. Employer sidebar
  (`AccountManagementShell`, kind="employer" only): Home first, GOLESKA wordmark
  (`components/brand/GoleskaWordmark`, shared with the navbar), company block opens a Profile/Logout
  menu. Employer sidebar = Home, Dashboard, Post a Job & Sites, Workers, Attendance; Subscription,
  AI Credits, Security & Settings and Help are an "Account" card on /employer/company-profile.
  Create Job: centred AI Assistant / Manual Form control; the AI Assistant is one full-width chat
  (no Job Draft Preview panel — review + Confirm & Create Job appear in the conversation; candidate
  matches render below the messages; "Candidates for a job…" picker replaces "Draft a new job";
  worksite + Connectors sit in the composer). Summary cards stay 3-up and compact on phones;
  subscription status is green (active/trial), red (payment required) or neutral.
  Recents (2026-12-27): the employer dashboard sidebar lists saved Hiring AI conversations
  (`components/hiring/HiringRecentChats.tsx`, General Work's RenameDialog/ConfirmDialog/groupByDate).
  Backend: `GET/PATCH/DELETE /api/v1/jobs/assistant/agent/{conversations|id}` on the existing
  `assistant_conversations` table (own user + employer, `agent_kind=hiring_agent`, ACTIVE, has
  messages); title = `structured_state.title` or General Work `make_title(first message)`; delete =
  status ARCHIVED. No schema change. Homepage: "Industrial Maintenance" card is now "Robogent"
  (id 07, route /industrial-maintenance unchanged), placed second after Hiring.
  FAQ robot (2026-12-27): the floating FAQs pill is now a procedural three.js robot
  (`components/landing/faq-robot/`: `robotScene.ts` lazy-loaded after idle, `FaqRobot.tsx` button +
  static SVG fallback for no-WebGL / while loading). It opens the same FAQ drawer
  (`ContactUsSection`). Paused when the tab is hidden; still frame for prefers-reduced-motion.
  Find Workers (2026-12-27): "Create Job" is now "Find Workers"; Manual Form has no Job Title —
  Worker Type (`trade_id`, required) is also sent as `title`; submit = "Search Workers" (ref guard
  against double submit); one worksite selector per mode; AI chat header shows only New Chat;
  composer = worksite · "+" menu (photos/videos/files = existing upload types, Connectors) ·
  message · mic · send. Wages stay per-day until the wage-period backend change is approved.
  Sidebar "Workers" is labelled "Employee History" (route /employer/workers); Attendance opens
  with Present/Late/Absent cards, "Search Employees", Mark attendance beside Filter.
  Employer-facing wording on the Hiring dashboard, Manual Form, AI Assistant, Employee History and
  Attendance says "employees" (internal names unchanged). Wage periods: migration 116 adds
  jobs.wage_amount / wage_period / wage_period_days; the API derives max_daily_salary (matching)
  as amount ÷ 1 / 6 / 26 / 312 working days or ÷ custom days (`schemas/job.py`); the Hiring AI draft
  carries the same fields. Migration 116: tested locally; NOT yet applied to production (awaiting
  backup confirmation).
  Worker sidebar unchanged. Mobile Employer app (2026-12-28): same employee wording, Find Employees
  card with Employee type + Wages period selector + Search, Employee History / Attendance text. Then
  dashboard parity: drawer (two-line wordmark, Subscription/Security/Help moved to an Account card on
  the company profile, company block opens Profile/Logout, Recents with rename/delete via the same
  backend endpoints), no welcome banner (refresh in the top bar), Subscription/Active Employees/
  Available Matches cards, always-visible Find Employees with a black AI Assistant / Manual Form switch,
  AI composer with worksite, "+" menu (photos, videos, files → `/jobs/assistant/agent/upload`;
  Connectors opens the website), mic (records in the WebView → `/general-work/transcribe`; the
  employer flavour's manifest adds RECORD_AUDIO). Mic/upload verified in Chromium only — needs a
  check on a real Android device (Gradle can't run in the cloud container).
- Mobile app (2026-12-27): rebranded to GOLESKA (app names "GOLESKA Worker/Employer"), blue accents
  replaced with black/charcoal, contact details shared in `mobile/src/config/contact.ts`,
  versionCode 4 / 1.0.3. Not yet built as AAB or published.
  The About section (`components/landing/AboutSection.tsx`, on `/` and `/about`) is two cards,
  About Us and Our Vision, one paragraph each; English only (`about.usText`, `about.ourVision*`).
  Contact, Terms and Privacy have no hero banner (Privacy: one light-grey panel + footer); the contact section is a "Contact Us" heading, details,
  three monochrome call/email/map shortcuts and the form (no info cards); Terms opens with its heading. Sign In / Login / Logout / Send Message / Join use the
  `.btn-mono` style (solid black, `globals.css`).

## Waiting on the owner
- Add a verified price for `gemini-embedding-001` in /admin/billing for semantic document search.
- To switch AI back on: in `/admin/billing` enter the verified Gemini price for `GEMINI_MODEL`, a
  USD→INR rate, and grant credits to employers (done by the owner 2026-10-31). Still to build:
  increment 4 (reconciliation, spending limits).
  Owner: make one small real purchase (5 credits) to confirm the live Cashfree flow.
- Apply migration `103_general_work_workspace.sql`; confirm `assistant-uploads` bucket.
- `GEMINI_API_KEY` and `GEMINI_MODEL` set in Render; `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and `OAUTH_CALLBACK_BASE_URL` also set.
- Apply migration `109_lock_postgis_spatial_ref_sys.sql` to production Supabase (SQL editor) to
  clear the `rls_disabled_in_public` advisor on `public.spatial_ref_sys`; read its NOTICE/WARNING
  output (WARNING = ask Supabase support to `ENABLE ROW LEVEL SECURITY` as the owner). See KI-31.
- Rotate the exposed signing password / upload key (KI-01).
- Optionally remove orphaned profile photos of accounts deleted before the KI-19 fix.
- Create production OAuth apps under the Gleska-owned account (not a developer's
  personal account) for Google, Slack, Zoom, LinkedIn, Facebook/Instagram and
  Microsoft, then populate `*_OAUTH_CLIENT_ID` / `*_OAUTH_CLIENT_SECRET` on the
  hosted backend (`gleska.onrender.com`) and register each production redirect
  URI (`https://.../api/v1/connectors/oauth/{provider}/callback`) in the
  provider console. Current Google client is a developer-owned testing app and
  cannot be moved to production as-is.
- Submit Google OAuth app for verification once business account owns it;
  Gmail/Drive/Calendar scopes are "sensitive" so Google requires a CASA-tier
  security assessment (external audit, 4–8 weeks).

## In progress / partial
- Logistics agent: listings/rental requests persist server-side (migration 107, applied); the fleet
  search pool is still a hard-coded demo list.
- Hiring chat UI: compacted toolbar, increased chat area height and width ratio (7:5 vs 6:6),
  shortened status banners — more space for messages and input (2026-11-07).
- Hiring agent prompt: clarified job creation flow so the LLM collects missing draft fields
  instead of looping on "review step" language. The server auto-generates a confirmation button
  once all required fields are filled; the LLM now tells the employer which fields are missing
  and directs them to the button when the draft is complete (2026-11-07).

## Planned / not started
- Tender filing & tracking backends (UI placeholders only).
- Security hardening KI-02…KI-08; CI pipeline; dependency upgrades (KI-15).

## Unknown
- Which migrations are applied in production; Play Store release status (docs/open-questions.md).
