from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.job import MAX_DAILY_SALARY, daily_wage_equivalent


class HiringAgentJobDraft(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str | None = Field(default=None, max_length=120)
    headcount_required: int | None = Field(default=None, ge=1, le=1000)
    max_daily_salary: float | None = Field(default=None, gt=0, le=1_000_000)
    min_experience: float | None = Field(default=None, ge=0, le=100)
    work_duration_days: int | None = Field(default=None, ge=1, le=365)
    work_timing: str | None = Field(default=None, max_length=120)
    trade_id: str | None = Field(default=None, max_length=120)
    required_skills: list[str] = Field(default_factory=list, max_length=50)
    # Wage as the employer stated it (per day / week / month / year / custom days). When present,
    # max_daily_salary is derived from it here, so the model never has to do the conversion.
    wage_amount: float | None = Field(default=None, gt=0, le=100_000_000)
    wage_period: Literal["DAY", "WEEK", "MONTH", "YEAR", "CUSTOM"] | None = None
    wage_period_days: int | None = Field(default=None, ge=1, le=366)

    @model_validator(mode="after")
    def derive_daily_wage(self) -> "HiringAgentJobDraft":
        from decimal import Decimal

        if self.wage_period is None and self.wage_amount is None:
            return self
        if self.wage_amount is None:
            # A period without an amount is incomplete; keep it so the assistant can ask.
            return self
        period = self.wage_period or "DAY"
        if period == "CUSTOM" and not self.wage_period_days:
            return self  # waiting for the number of days
        if period != "CUSTOM":
            self.wage_period_days = None
        try:
            daily = daily_wage_equivalent(Decimal(str(self.wage_amount)), period, self.wage_period_days)
        except ValueError:
            return self
        if 0 < daily <= MAX_DAILY_SALARY:
            self.wage_period = period
            self.max_daily_salary = float(daily)
        return self

    @field_validator("title", "work_timing", "trade_id")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None

    @field_validator("required_skills")
    @classmethod
    def normalize_skills(cls, values: list[str]) -> list[str]:
        normalized: list[str] = []
        for value in values:
            skill = " ".join(value.split())
            if skill and skill.casefold() not in {item.casefold() for item in normalized}:
                normalized.append(skill)
        return normalized


class HiringAgentMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: UUID | None = None
    job_id: UUID | None = None
    selected_job_site_id: UUID | None = None
    state_revision: int | None = Field(default=None, ge=0)
    confirmed_action_id: str | None = None
    cancel_action_id: str | None = None

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("message must not be blank")
        return normalized


class HiringAgentCreateRequest(BaseModel):
    conversation_id: UUID
    state_revision: int = Field(ge=0)
    confirmation_token: str = Field(min_length=1)


class HiringAgentDiscoveryRequest(BaseModel):
    job_id: UUID
    conversation_id: UUID | None = None
    state_revision: int | None = Field(default=None, ge=0)


class HiringAgentHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    created_at: str | None = None


class HiringAgentCandidate(BaseModel):
    candidate_ref: str
    worker_profile_id: UUID | None = None
    name: str | None = None
    trade: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience_years: int | None = None
    expected_daily_wage: float | None = None
    availability_status: str | None = None
    projected_distance_m: float | None = None
    verified_evidence: list[str] = Field(default_factory=list)
    unavailable_fields: list[str] = Field(default_factory=list)


class HiringAgentResponse(BaseModel):
    conversation_id: str
    job_id: str | None = None
    assistant_message: str
    state_revision: int
    history: list[HiringAgentHistoryMessage] = Field(default_factory=list)
    candidate_results: list[HiringAgentCandidate] = Field(default_factory=list)
    candidate_result_status: Literal["FOUND", "NO_MATCHES", "NOT_RETRIEVED", "FAILED"]
    candidate_result_note: str | None = None
    candidate_retrieved_at: str | None = None
    job_draft: HiringAgentJobDraft = Field(default_factory=HiringAgentJobDraft)
    job_site_id: str | None = None
    job_site_name: str | None = None
    job_confirmation_token: str | None = None
    created_job_id: str | None = None
    pending_action: dict | None = None


class HiringAgentConversationResponse(BaseModel):
    conversation_id: str
    job_id: str | None = None
    state_revision: int
    history: list[HiringAgentHistoryMessage] = Field(default_factory=list)
    candidate_results: list[HiringAgentCandidate] = Field(default_factory=list)
    candidate_result_status: Literal["FOUND", "NO_MATCHES", "NOT_RETRIEVED", "FAILED"]
    candidate_result_note: str | None = None
    candidate_retrieved_at: str | None = None
    job_draft: HiringAgentJobDraft = Field(default_factory=HiringAgentJobDraft)
    job_site_id: str | None = None
    job_site_name: str | None = None
    job_confirmation_token: str | None = None
    created_job_id: str | None = None


class HiringAgentConversationSummary(BaseModel):
    """One row of the Hiring dashboard's Recents list."""

    conversation_id: str
    title: str
    updated_at: str
    job_id: str | None = None
    created_job_id: str | None = None


class HiringAgentConversationList(BaseModel):
    conversations: list[HiringAgentConversationSummary] = Field(default_factory=list)


class HiringAgentConversationRename(BaseModel):
    title: str = Field(min_length=1, max_length=200)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("TITLE_REQUIRED")
        return value
