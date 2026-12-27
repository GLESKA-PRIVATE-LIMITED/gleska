"""Hiring dashboard Recents: list / rename / archive of assistant_conversations (no schema change)."""
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException

from app.routers import jobs as jobs_router
from app.schemas.auth import UserResponse
from app.schemas.hiring_agent import HiringAgentConversationRename
from app.services import hiring_agent_service
from app.services.hiring_agent_service import AGENT_KIND, HiringAgentConversationError, HiringAgentService
from tests.test_general_work import FakeSupabase

TABLE = "assistant_conversations"
EMPLOYER_ID = "emp-1"


def _user(user_id="user-1"):
    return UserResponse.model_validate({
        "id": user_id, "name": "Acme", "role": "EMPLOYER", "is_mobile_verified": True, "is_active": True,
        "created_at": "2026-01-01T00:00:00Z", "updated_at": "2026-01-01T00:00:00Z",
    })


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    fake.tables[TABLE] = []
    monkeypatch.setattr(hiring_agent_service, "supabase", fake)
    monkeypatch.setattr(hiring_agent_service.JobService, "_employer_profile", staticmethod(lambda user: {"id": EMPLOYER_ID}))
    return fake


def _add(db, *, user_id="user-1", employer_id=EMPLOYER_ID, kind=AGENT_KIND, history=None, updated_at="2026-01-02T00:00:00Z",
         status="ACTIVE", **state_extra):
    row = {
        "id": str(uuid4()), "user_id": user_id, "employer_id": employer_id, "status": status, "revision": 3,
        "structured_state": {"agent_kind": kind, "job_id": None, **state_extra},
        "history": [{"role": "user", "content": "I need 4 welders in Pune for ten days"}, {"role": "assistant", "content": "Sure"}]
        if history is None else history,
        "updated_at": updated_at, "created_job_id": None,
    }
    db.tables[TABLE].append(row)
    return row


def test_list_returns_only_own_hiring_conversations_newest_first(db):
    older = _add(db, updated_at="2026-01-01T00:00:00Z")
    newer = _add(db, updated_at="2026-01-03T00:00:00Z", created_job_id="job-9")
    _add(db, kind="job_assistant")                      # other assistant mode on the same table
    _add(db, user_id="someone-else")                    # another user
    _add(db, employer_id="other-employer")              # another business
    _add(db, history=[])                                # empty "New Chat" — never listed
    _add(db, status="ARCHIVED")                         # deleted

    result = HiringAgentService.list_conversations(_user())

    assert [c.conversation_id for c in result.conversations] == [newer["id"], older["id"]]
    assert result.conversations[0].title == "I need 4 welders in Pune for ten days"
    assert result.conversations[0].created_job_id == "job-9"


def test_rename_persists_title_and_bumps_revision(db):
    row = _add(db)
    summary = HiringAgentService.rename_conversation(_user(), UUID(row["id"]), "Pune welders")
    assert summary.title == "Pune welders"
    assert row["structured_state"]["title"] == "Pune welders"
    assert row["structured_state"]["agent_kind"] == AGENT_KIND   # rest of the state kept
    assert row["revision"] == 4
    assert HiringAgentService.list_conversations(_user()).conversations[0].title == "Pune welders"


def test_archive_hides_conversation_and_rejects_other_users(db):
    row = _add(db)
    with pytest.raises(HiringAgentConversationError):
        HiringAgentService.archive_conversation(_user("intruder"), UUID(row["id"]))
    assert row["status"] == "ACTIVE"
    HiringAgentService.archive_conversation(_user(), UUID(row["id"]))
    assert row["status"] == "ARCHIVED"
    assert HiringAgentService.list_conversations(_user()).conversations == []


def test_rename_and_archive_refuse_non_hiring_rows(db):
    other = _add(db, kind="job_assistant")
    with pytest.raises(HiringAgentConversationError):
        HiringAgentService.rename_conversation(_user(), UUID(other["id"]), "x")
    with pytest.raises(HiringAgentConversationError):
        HiringAgentService.archive_conversation(_user(), UUID(other["id"]))


def test_rename_request_trims_and_rejects_blank():
    assert HiringAgentConversationRename(title="  Pune   welders ").title == "Pune welders"
    with pytest.raises(ValueError):
        HiringAgentConversationRename(title="   ")


@pytest.mark.asyncio
async def test_router_maps_missing_conversation_to_404(db):
    with pytest.raises(HTTPException) as info:
        await jobs_router.archive_hiring_agent_conversation(uuid4(), user=_user())
    assert info.value.status_code == 404


def test_list_route_is_declared_before_the_conversation_id_route():
    paths = [getattr(route, "path", "") for route in jobs_router.router.routes]
    assert paths.index("/jobs/assistant/agent/conversations") < paths.index("/jobs/assistant/agent/{conversation_id}")
