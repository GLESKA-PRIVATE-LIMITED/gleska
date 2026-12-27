"""Wage periods (migration 116): conversion, request validation, storage on create, AI draft."""
from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.schemas.auth import UserResponse
from app.schemas.hiring_agent import HiringAgentJobDraft
from app.schemas.job import JobCreate, daily_wage_equivalent
from app.services import job_service
from app.services.hiring_agent_service import HiringAgentService
from app.services.job_service import JobService

SITE_ID = "11111111-1111-1111-1111-111111111111"
USER = UserResponse(
    id="user-id", name="Employer", mobile="919876543210", role="EMPLOYER",
    is_mobile_verified=True, is_active=True, created_at=datetime.now(timezone.utc),
    updated_at=datetime.now(timezone.utc),
)


@pytest.mark.parametrize("amount,period,days,expected", [
    ("700", "DAY", None, "700.00"),
    ("4500", "WEEK", None, "750.00"),        # 6 working days
    ("25000", "MONTH", None, "961.54"),      # 26 working days
    ("360000", "YEAR", None, "1153.85"),     # 312 working days
    ("15000", "CUSTOM", 20, "750.00"),
])
def test_daily_wage_equivalent(amount, period, days, expected):
    assert daily_wage_equivalent(Decimal(amount), period, days) == Decimal(expected)


def test_request_derives_daily_wage_and_ignores_client_daily_figure():
    job = JobCreate(job_site_id=SITE_ID, title="Welder", headcount_required=1,
                    max_daily_salary=Decimal("25000"), wage_amount=Decimal("25000"), wage_period="MONTH")
    assert job.max_daily_salary == Decimal("961.54")   # a monthly wage is never treated as daily


def test_legacy_daily_only_request_is_unchanged():
    job = JobCreate(job_site_id=SITE_ID, title="Welder", headcount_required=1, max_daily_salary=Decimal("800"))
    assert job.max_daily_salary == Decimal("800") and job.wage_period is None and job.wage_amount is None


def test_amount_without_period_means_per_day():
    job = JobCreate(job_site_id=SITE_ID, title="Welder", headcount_required=1, wage_amount=Decimal("650"))
    assert job.wage_period == "DAY" and job.max_daily_salary == Decimal("650.00")


@pytest.mark.parametrize("extra", [
    {"wage_period": "CUSTOM", "wage_amount": "15000"},                          # custom without days
    {"wage_period": "CUSTOM", "wage_amount": "15000", "wage_period_days": 0},    # non-positive days
    {"wage_period": "CUSTOM", "wage_amount": "15000", "wage_period_days": -3},
    {"wage_period": "MONTH", "wage_amount": "25000", "wage_period_days": 20},    # days on a fixed period
    {"wage_period": "MONTH"},                                                   # period without amount
    {"wage_period": "HOUR", "wage_amount": "100"},                              # unknown period
    {"wage_period": "DAY", "wage_amount": "0"},
    {"wage_period_days": 5},
])
def test_invalid_wage_requests_are_rejected(extra):
    with pytest.raises(ValidationError):
        JobCreate(job_site_id=SITE_ID, title="Welder", headcount_required=1, **extra)


class _Query:
    def __init__(self, db, table):
        self.db, self.table, self.filters, self.payload, self.op = db, table, [], None, "select"

    def select(self, *_a, **_k): return self
    def eq(self, field, value): self.filters.append((field, str(value))); return self
    def single(self): return self
    def order(self, *_a, **_k): return self
    def update(self, payload): self.op, self.payload = "update", payload; return self
    def insert(self, payload): self.op, self.payload = "insert", payload; return self

    def execute(self):
        if self.table == "employer_profiles":
            return SimpleNamespace(data={"id": "profile-id", "employer_type": "INDIVIDUAL", "onboarding_status": "COMPLETED"})
        if self.table == "job_sites":
            return SimpleNamespace(data={"id": SITE_ID})
        if self.table == "jobs" and self.op == "update":
            self.db.updates.append((dict(self.filters), self.payload))
            row = self.db.job
            if all(str(row.get(k)) == v for k, v in self.filters):
                row.update(self.payload)
                return SimpleNamespace(data=[dict(row)])
            return SimpleNamespace(data=[])
        return SimpleNamespace(data=[])


class _DB:
    def __init__(self):
        self.job, self.updates, self.rpc_params = {}, [], None

    def table(self, name): return _Query(self, name)

    def rpc(self, name, params):
        assert name == "create_job_for_employer"
        self.rpc_params = params
        now = datetime.now(timezone.utc)
        self.job = {"id": "22222222-2222-2222-2222-222222222222", "employer_id": params["p_employer_id"],
                    "job_site_id": params["p_job_site_id"], "title": params["p_title"],
                    "headcount_required": params["p_headcount_required"], "max_daily_salary": params["p_max_daily_salary"],
                    "trade_id": params["p_trade_id"], "required_skills": params["p_required_skills"],
                    "status": "SEARCHING", "created_at": now, "updated_at": now}
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=[dict(self.job)]))


@pytest.fixture
def db(monkeypatch):
    fake = _DB()
    monkeypatch.setattr(job_service, "supabase", fake)
    monkeypatch.setattr(job_service.MatchingService, "create_matches", lambda job_id: [])
    return fake


def test_create_stores_entered_wage_and_matches_on_daily_equivalent(db):
    request = JobCreate(job_site_id=SITE_ID, title="CNC Operator", headcount_required=2,
                        wage_amount=Decimal("15000"), wage_period="CUSTOM", wage_period_days=20)
    result = JobService.create(USER, request)
    assert db.rpc_params["p_max_daily_salary"] == 750.0                      # matching input
    assert db.updates == [({"id": "22222222-2222-2222-2222-222222222222", "employer_id": "profile-id"},
                           {"wage_amount": 15000.0, "wage_period": "CUSTOM", "wage_period_days": 20})]
    assert (result.wage_amount, result.wage_period, result.wage_period_days) == (Decimal("15000"), "CUSTOM", 20)


def test_legacy_create_does_not_touch_wage_columns(db):
    JobService.create(USER, JobCreate(job_site_id=SITE_ID, title="Helper", headcount_required=1, max_daily_salary=Decimal("600")))
    assert db.rpc_params["p_max_daily_salary"] == 600.0
    assert db.updates == []


def test_ai_draft_converts_period_wage_and_carries_it_into_the_job():
    draft = HiringAgentJobDraft(title="Welder", headcount_required=4, wage_amount=25000, wage_period="MONTH",
                                min_experience=1, work_duration_days=30, work_timing="9 AM - 6 PM")
    assert draft.max_daily_salary == pytest.approx(961.54)
    request = HiringAgentService._job_create_request(SITE_ID, draft)
    assert request.wage_period == "MONTH" and request.wage_amount == Decimal("25000")
    assert request.max_daily_salary == Decimal("961.54")


def test_ai_draft_waits_for_custom_days_and_keeps_daily_wages():
    waiting = HiringAgentJobDraft(wage_amount=15000, wage_period="CUSTOM")
    assert waiting.max_daily_salary is None                     # incomplete: assistant should ask for days
    daily = HiringAgentJobDraft(max_daily_salary=800)
    assert daily.max_daily_salary == 800 and daily.wage_period is None   # old-style draft unchanged
