# Backend (FastAPI) — component memory

Read the root CLAUDE.md first. Commands and baselines are in its §3.

## Layout
- `app/main.py` — app, CORS, router registration (add new routers here), global 500 handler.
- `app/core/` — `config.py` (all env settings, pydantic-settings), `supabase.py` (service-role
  client, built at import), `security.py` (auth deps), `supplier_access.py`.
- `app/routers/<domain>.py` → `app/services/<domain>_service.py` → `app/schemas/<domain>.py`.
- `app/agents/` + `app/tools/` + `app/llm/providers.py` — generic agent runtime (structured JSON,
  tool registry; in-memory state). Used by the Hiring agent; financial partly; logistics,
  procurement and tender agent folders are empty stubs.
- `app/services/connectors/` — OAuth/API connectors used as Hiring-agent tools. Read tokens
  **only** via `token_store.get_credential` (refresh, shared Google grant, encryption, `expired`
  status); never query `connector_tokens` directly. Tests: `tests/test_connector_tools.py`.
- `app/ai_gateway/` — **the only LLM entry point** (ADR 0007): `context.py` (billing scope,
  `@billed_entry`), `pricing.py` (Decimal pricing engine), `providers/gemini.py` (only module that
  knows the Gemini host/key), `backend.py` (Supabase + money SQL functions), `gateway.py` (lifecycle).
  Tests get an in-memory billing backend from `tests/conftest.py`. `embed_texts` = billed embeddings.
- `app/company_brain/` — Company Brain (docs/company-brain/): `data_access` (allowlist), `tools`
  (metrics), `planner`, `pipeline`, `answer` + `validator`, `documents` (RAG), `service`; router
  `routers/company_brain.py`. Fixtures/eval: `tests/company_brain_fixtures.py`, `tests/company_brain_eval.py`.
- `routers/logistics.py` — Logistics vehicle listings / rental requests (migration 107).
- Wage periods (migration 116): `schemas/job.py` `daily_wage_equivalent` + `JobCreate.derive_daily_wage`
  compute `max_daily_salary` server-side; `JobService._store_wage_period` records the entered wage after
  the unchanged `create_job_for_employer` RPC. Tests: `tests/test_job_wage_periods.py`.
- Hiring agent conversations live in `assistant_conversations` (shared with the older job
  assistant; Hiring rows have `structured_state.agent_kind = "hiring_agent"`). Recents list/rename/
  archive: `HiringAgentService.list_conversations|rename_conversation|archive_conversation`
  (tests: `tests/test_hiring_agent_recents.py`). Keep `{**state}` when rewriting state so `title` survives.
- `tests/` — pytest, one file per area; fakes replace the Supabase client (see `test_general_work.py`
  for a reusable in-memory `FakeSupabase` with filters, inserts, updates, storage).

## Rules
- Every endpoint declares a role dependency (`require_employer` etc.) and every query filters by
  the caller (`.eq("user_id", user.id)` or the owning profile id). The service-role client
  bypasses RLS, so these filters are the isolation boundary. Return 404 (not 403) for others' rows.
- Services raise domain exceptions; routers map them to `HTTPException(detail="CODE")`.
- Request bodies are Pydantic models (no raw `dict`); validate lengths and enums.
- Uploads: derive MIME from extension, check file signature and size server-side, store under
  `<user_id>/…` in a private bucket, hand out short-lived signed URLs only.
- External calls use `httpx.AsyncClient` with the timeout from settings; never put keys in URLs.
- Gemini settings: `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS` (shared by job
  extraction, Hiring agent, General Work).

## Gotchas
- Python 3.11 needed (pinned pydantic 2.5 / FastAPI 0.104); 3.13 install stalls.
- Tests fail at import without `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` placeholders.
- `get_current_user` only checks session revocation when `X-Goleska-Session-Key` is sent (KI-05).
- `JWT_SECRET_KEY` default is rejected only when `ENVIRONMENT=production`.
- `app/routers/admin.py` is ~2.7k lines; prefer adding new admin areas as separate routers.

Last verified: 2026-10-31, commit aabb165.
