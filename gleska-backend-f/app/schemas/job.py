"""Schemas for employer job creation."""

from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


MAX_JOB_TITLE_LENGTH = 120
MAX_HEADCOUNT = 1_000
MAX_EXPERIENCE_YEARS = 100
MAX_DAILY_SALARY = Decimal("1000000")
MAX_WAGE_AMOUNT = Decimal("100000000")

# Wage periods (migration 116). Matching compares jobs.max_daily_salary with each worker's expected
# daily wage, so a non-daily wage is stored as entered (wage_amount + wage_period) AND converted to a
# per-day equivalent using working days: 6 per week, 26 per month, 312 per year, or the custom
# number of days the employer entered. NULL wage_period on older jobs means "per day".
WagePeriod = Literal["DAY", "WEEK", "MONTH", "YEAR", "CUSTOM"]
WAGE_PERIOD_WORKING_DAYS: dict[str, int] = {"DAY": 1, "WEEK": 6, "MONTH": 26, "YEAR": 312}


def daily_wage_equivalent(amount: Decimal, period: str, custom_days: int | None = None) -> Decimal:
    """Per-day equivalent of a wage, rounded to paise. Raises ValueError on invalid input."""
    if amount is None or amount <= 0:
        raise ValueError("wage_amount must be greater than 0")
    if period == "CUSTOM":
        if custom_days is None or custom_days < 1:
            raise ValueError("wage_period_days is required for a custom period")
        days = custom_days
    elif period in WAGE_PERIOD_WORKING_DAYS:
        days = WAGE_PERIOD_WORKING_DAYS[period]
    else:
        raise ValueError("unsupported wage_period")
    return (Decimal(amount) / Decimal(days)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class JobCreate(BaseModel):
    """Validated job fields supplied by an authenticated employer."""

    job_site_id: UUID
    title: str = Field(..., min_length=1, max_length=MAX_JOB_TITLE_LENGTH)
    headcount_required: int = Field(..., ge=1, le=MAX_HEADCOUNT)
    max_daily_salary: Decimal | None = Field(default=None, gt=0, le=MAX_DAILY_SALARY)
    min_experience: Decimal | None = Field(default=None, ge=0, le=MAX_EXPERIENCE_YEARS)
    trade_id: str | None = Field(default=None, min_length=1, max_length=120)
    required_skills: list[str] | None = None
    work_duration_days: int | None = Field(default=None, ge=1, le=365)
    work_timing: str | None = Field(default=None, max_length=120)
    # Optional (additive): wage as entered. When given, the server derives max_daily_salary from it
    # and ignores any client-sent daily figure.
    wage_amount: Decimal | None = Field(default=None, gt=0, le=MAX_WAGE_AMOUNT)
    wage_period: WagePeriod | None = None
    wage_period_days: int | None = Field(default=None, ge=1, le=366)

    @model_validator(mode="after")
    def derive_daily_wage(self) -> "JobCreate":
        if self.wage_period is None:
            if self.wage_amount is not None:
                # Amount without a period = per day (same meaning as the old field).
                self.wage_period = "DAY"
            elif self.wage_period_days is not None:
                raise ValueError("wage_period_days requires wage_period CUSTOM")
            else:
                return self  # legacy request: max_daily_salary only
        if self.wage_amount is None:
            raise ValueError("wage_amount is required when wage_period is set")
        if self.wage_period != "CUSTOM":
            if self.wage_period_days is not None:
                raise ValueError("wage_period_days is only allowed for wage_period CUSTOM")
        daily = daily_wage_equivalent(self.wage_amount, self.wage_period, self.wage_period_days)
        if daily <= 0 or daily > MAX_DAILY_SALARY:
            raise ValueError("wage converts to an invalid daily amount")
        self.max_daily_salary = daily
        return self

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if not normalized:
            raise ValueError("title must not be blank")
        return normalized

    @field_validator("work_timing")
    @classmethod
    def normalize_work_timing(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        if not normalized:
            return None
        return normalized

    @field_validator("trade_id")
    @classmethod
    def normalize_trade_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("trade_id must not be blank")
        return normalized

    @field_validator("required_skills")
    @classmethod
    def normalize_required_skills(cls, values: list[str] | None) -> list[str] | None:
        if values is None:
            return None
        if not isinstance(values, list):
            raise ValueError("required_skills must be a list of strings")
        normalized = []
        for value in values:
            if not isinstance(value, str):
                continue
            skill = value.strip()
            if skill and skill not in normalized:
                normalized.append(skill)
        return normalized


class JobResponse(BaseModel):
    """Persisted job returned by the target API."""

    id: str
    employer_id: str
    job_site_id: str
    title: str
    headcount_required: int
    max_daily_salary: Decimal | None = None
    min_experience: Decimal | None = None
    trade_id: str | None = None
    required_skills: list[str] = Field(default_factory=list)
    work_duration_days: int | None = None
    work_timing: str | None = None
    wage_amount: Decimal | None = None
    wage_period: str | None = None
    wage_period_days: int | None = None
    status: str
    created_at: datetime
    updated_at: datetime | None = None


class JobSiteDetailsResponse(BaseModel):
    id: str
    name: str
    address: str | None = None
    latitude: float
    longitude: float


class JobDetailsResponse(JobResponse):
    job_site: JobSiteDetailsResponse


class JobMatchWorkerResponse(BaseModel):
    worker_profile_id: str
    name: str | None = None
    trade_id: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience_years: int | None = None
    expected_daily_wage: Decimal | None = None
    availability_status: str | None = None
    distance_m: float | None = None
    composite_score: Decimal
    status: str
    created_at: datetime


class JobMatchesResponse(BaseModel):
    matching_status: str
    matches: list[JobMatchWorkerResponse] = Field(default_factory=list)
    selected_workers: list[JobMatchWorkerResponse] = Field(default_factory=list)
    rejected_workers: list[JobMatchWorkerResponse] = Field(default_factory=list)
    headcount_required: int = 0
    selected_count: int = 0
    remaining_count: int = 0


class JobMatchSummary(BaseModel):
    job_id: str
    current_match_count: int
    accepted_count: int = 0
    matching_status: str


class JobMatchAcceptRequest(BaseModel):
    worker_profile_id: UUID


class JobMatchAcceptResponse(BaseModel):
    match_id: str
    worker_profile_id: str
    match_status: str
    job_status: str
    accepted_count: int


class JobMatchRejectResponse(BaseModel):
    match_id: str
    worker_profile_id: str
    match_status: str
    job_status: str
    rejected_count: int


class WorkerContactResponse(BaseModel):
    """Worker contact revealed to the employer only after the worker is selected/hired."""
    worker_profile_id: str
    name: str | None = None
    mobile: str | None = None
    email: str | None = None