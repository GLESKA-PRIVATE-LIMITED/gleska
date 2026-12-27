"""Job-related endpoints."""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
import logging
from uuid import UUID, uuid4

from app.ai_gateway import AIBillingError, billing_scope
from app.core.security import require_employer
from app.core.supabase import supabase
from app.schemas.auth import UserResponse
from app.schemas.job import JobCreate, JobDetailsResponse, JobMatchAcceptRequest, JobMatchAcceptResponse, JobMatchRejectResponse, JobMatchSummary, JobMatchesResponse, JobResponse, WorkerContactResponse
from app.schemas.job_extraction import JobExtractionRequest, JobExtractionResponse
from app.schemas.job_assistant import JobAssistantCreateRequest, JobAssistantMessageRequest, JobAssistantResponse, JobAssistantStateUpdateRequest, JobAssistantStateUpdateResponse
from app.schemas.hiring_agent import HiringAgentConversationList, HiringAgentConversationRename, HiringAgentConversationResponse, HiringAgentConversationSummary, HiringAgentCreateRequest, HiringAgentDiscoveryRequest, HiringAgentMessageRequest, HiringAgentResponse
from app.services.job_assistant_service import JobAssistantService
from app.services.hiring_agent_service import HiringAgentConversationError, HiringAgentService
from app.services.job_service import JobLifecycleError, JobNotFound, JobPaymentRequired, JobService
from app.services.job_match_service import JobMatchService
from app.services.matching_service import MatchingError
from app.services.entitlements import INDIVIDUAL_COMMISSION_AMOUNT
from app.services.gemini_service import (
    GeminiConfigurationError,
    GeminiProviderError,
    GeminiService,
)

router = APIRouter(prefix="/jobs", tags=["jobs"])
logger = logging.getLogger(__name__)


ASSISTANT_UPLOAD_BUCKET = "assistant-uploads"
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB per file
ALLOWED_UPLOAD_EXTENSIONS = {
    "pdf", "png", "jpg", "jpeg", "gif", "webp",
    "doc", "docx", "txt", "csv",
    "xlsx", "xls", "pptx", "ppt",
    "mp4", "mov", "webm",
}


@router.post("/assistant/agent/message", response_model=HiringAgentResponse)
async def process_hiring_agent_message(
    request: HiringAgentMessageRequest,
    user: UserResponse = Depends(require_employer),
):
    try:
        return await HiringAgentService.process_message(user, request)
    except HiringAgentConversationError as exc:
        code = str(exc)
        error_status = (
            status.HTTP_404_NOT_FOUND
            if code == "CONVERSATION_NOT_FOUND"
            else status.HTTP_409_CONFLICT
        )
        raise HTTPException(status_code=error_status, detail=code) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Hiring agent message processing failed: user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="HIRING_AGENT_FAILED") from exc


@router.post("/assistant/agent/upload")
async def upload_assistant_file(
    file: UploadFile = File(...),
    user: UserResponse = Depends(require_employer),
):
    """Upload a file for the AI Assistant to analyze. Returns a file_key the agent can reference."""
    filename = (file.filename or "upload").strip()
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="UNSUPPORTED_FILE_TYPE")

    try:
        content = await file.read()
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="FILE_READ_FAILED") from exc

    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="FILE_EMPTY")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="FILE_TOO_LARGE")

    safe_name = "".join(c for c in filename if c.isalnum() or c in ("-", "_", ".")).strip(".") or f"upload.{ext}"
    file_key = f"{user.id}/{uuid4()}_{safe_name}"

    try:
        supabase.storage.from_(ASSISTANT_UPLOAD_BUCKET).upload(
            path=file_key,
            file=content,
            file_options={"content-type": file.content_type or "application/octet-stream"},
        )
    except Exception as exc:
        logger.exception("Assistant file upload failed for user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="UPLOAD_FAILED") from exc

    return {
        "file_key": file_key,
        "filename": safe_name,
        "size_bytes": len(content),
        "content_type": file.content_type or "application/octet-stream",
    }


@router.post(
    "/assistant/agent/discover",
    response_model=HiringAgentConversationResponse,
)
async def discover_hiring_agent_candidates(
    request: HiringAgentDiscoveryRequest,
    user: UserResponse = Depends(require_employer),
):
    try:
        return HiringAgentService.discover_candidates(user, request)
    except HiringAgentConversationError as exc:
        code = str(exc)
        error_status = (
            status.HTTP_404_NOT_FOUND
            if code == "CONVERSATION_NOT_FOUND"
            else status.HTTP_409_CONFLICT
        )
        raise HTTPException(status_code=error_status, detail=code) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Hiring agent candidate discovery failed: user_id=%s", user.id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="HIRING_AGENT_DISCOVERY_FAILED",
        ) from exc


# Recents for the Hiring dashboard. Declared before "/assistant/agent/{conversation_id}" so the
# literal path is not captured as a conversation id.
@router.get("/assistant/agent/conversations", response_model=HiringAgentConversationList)
async def list_hiring_agent_conversations(user: UserResponse = Depends(require_employer)):
    try:
        return HiringAgentService.list_conversations(user)
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.patch("/assistant/agent/{conversation_id}", response_model=HiringAgentConversationSummary)
async def rename_hiring_agent_conversation(
    conversation_id: UUID,
    payload: HiringAgentConversationRename,
    user: UserResponse = Depends(require_employer),
):
    try:
        return HiringAgentService.rename_conversation(user, conversation_id, payload.title)
    except HiringAgentConversationError as exc:
        code = str(exc)
        error_status = status.HTTP_404_NOT_FOUND if code == "CONVERSATION_NOT_FOUND" else status.HTTP_409_CONFLICT
        raise HTTPException(status_code=error_status, detail=code) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.delete("/assistant/agent/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def archive_hiring_agent_conversation(
    conversation_id: UUID,
    user: UserResponse = Depends(require_employer),
):
    try:
        HiringAgentService.archive_conversation(user, conversation_id)
    except HiringAgentConversationError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.get(
    "/assistant/agent/{conversation_id}",
    response_model=HiringAgentConversationResponse,
)
async def get_hiring_agent_conversation(
    conversation_id: str,
    user: UserResponse = Depends(require_employer),
):
    try:
        return HiringAgentService.get_conversation(user, UUID(conversation_id))
    except ValueError as exc:
        code = str(exc)
        error_status = status.HTTP_404_NOT_FOUND if code == "CONVERSATION_NOT_FOUND" else status.HTTP_422_UNPROCESSABLE_ENTITY
        raise HTTPException(status_code=error_status, detail=code) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.post(
    "/assistant/agent/create",
    response_model=HiringAgentConversationResponse,
)
async def create_hiring_agent_job(
    request: HiringAgentCreateRequest,
    user: UserResponse = Depends(require_employer),
):
    try:
        return HiringAgentService.create_confirmed_job(user, request)
    except HiringAgentConversationError as exc:
        code = str(exc)
        error_status = (
            status.HTTP_404_NOT_FOUND
            if code == "CONVERSATION_NOT_FOUND"
            else status.HTTP_409_CONFLICT
        )
        raise HTTPException(status_code=error_status, detail=code) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except JobPaymentRequired as exc:
        raise HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Hiring agent job creation failed: user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="HIRING_AGENT_JOB_CREATE_FAILED") from exc


@router.get("", response_model=list[JobResponse])
async def get_my_jobs(user: UserResponse = Depends(require_employer)):
    """Return jobs owned by the authenticated employer."""
    try:
        return JobService.list_for_user(user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except JobPaymentRequired as exc:
        raise HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail=str(exc)) from exc


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_job(
    request: JobCreate,
    user: UserResponse = Depends(require_employer),
):
    """Create a job for an owned site without invoking matching yet."""
    try:
        return JobService.create(user, request)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except MatchingError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except JobPaymentRequired as exc:
        raise HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Job creation failed: exception_type=%s message=%s", type(exc).__name__, str(exc))
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="JOB_CREATE_FAILED") from exc


@router.get("/match-summary", response_model=list[JobMatchSummary])
async def get_job_match_summaries(user: UserResponse = Depends(require_employer)):
    try:
        return JobMatchService.summaries_for_user(user)
    except MatchingError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/{job_id}", response_model=JobDetailsResponse)
async def get_job(job_id: str, user: UserResponse = Depends(require_employer)):
    try:
        return JobService.get_for_user(user, job_id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{job_id}/cancel", response_model=JobResponse)
async def cancel_job(job_id: str, user: UserResponse = Depends(require_employer)):
    try:
        return JobService.cancel_for_user(user, job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except JobLifecycleError as exc:
        error_status = status.HTTP_404_NOT_FOUND if str(exc) == "JOB_NOT_FOUND" else status.HTTP_409_CONFLICT
        raise HTTPException(status_code=error_status, detail=str(exc)) from exc


@router.post("/{job_id}/complete", response_model=JobResponse)
async def complete_job(job_id: str, user: UserResponse = Depends(require_employer)):
    try:
        return JobService.complete_for_user(user, job_id)
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except JobLifecycleError as exc:
        error_status = status.HTTP_404_NOT_FOUND if str(exc) == "JOB_NOT_FOUND" else status.HTTP_409_CONFLICT
        raise HTTPException(status_code=error_status, detail=str(exc)) from exc


@router.get("/{job_id}/matches", response_model=JobMatchesResponse)
async def get_job_matches(job_id: str, user: UserResponse = Depends(require_employer)):
    try:
        return JobMatchService.list_for_user(user, job_id)
    except MatchingError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{job_id}/matches/accept", response_model=JobMatchAcceptResponse)
async def accept_job_match(
    job_id: str,
    request: JobMatchAcceptRequest,
    user: UserResponse = Depends(require_employer),
):
    try:
        return JobMatchService.accept_for_user(user, job_id, str(request.worker_profile_id))
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        error_code = str(exc)
        if error_code in {"JOB_NOT_FOUND", "MATCH_NOT_FOUND", "WORKER_NOT_ELIGIBLE"}:
            error_status = status.HTTP_404_NOT_FOUND
        elif error_code in {"JOB_NOT_OPEN_FOR_HIRING", "MATCH_NOT_PENDING", "MATCH_EXPIRED", "HEADCOUNT_FILLED"}:
            error_status = status.HTTP_409_CONFLICT
        elif "SUBSCRIPTION_REQUIRED" in error_code:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="SUBSCRIPTION_REQUIRED",
            ) from exc
        elif "COMMISSION_REQUIRED" in error_code:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail={
                    "code": "COMMISSION_REQUIRED",
                    "amount": INDIVIDUAL_COMMISSION_AMOUNT,
                    "currency": "INR",
                    "job_id": job_id,
                    "worker_profile_id": str(request.worker_profile_id),
                },
            ) from exc
        else:
            error_status = status.HTTP_422_UNPROCESSABLE_ENTITY
        raise HTTPException(status_code=error_status, detail=error_code) from exc


@router.get("/{job_id}/workers/{worker_profile_id}/contact", response_model=WorkerContactResponse)
async def get_hired_worker_contact(
    job_id: str,
    worker_profile_id: str,
    user: UserResponse = Depends(require_employer),
):
    """Reveal a worker's phone/email — only after that worker is selected/hired on this job."""
    try:
        contact = JobMatchService.get_worker_contact_for_user(user, job_id, worker_profile_id)
        return WorkerContactResponse(worker_profile_id=worker_profile_id, **contact)
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        code = str(exc)
        http_status = status.HTTP_403_FORBIDDEN if code == "WORKER_NOT_HIRED" else status.HTTP_404_NOT_FOUND
        raise HTTPException(status_code=http_status, detail=code) from exc


@router.post("/{job_id}/matches/reject", response_model=JobMatchRejectResponse)
async def reject_job_match(
    job_id: str,
    request: JobMatchAcceptRequest,
    user: UserResponse = Depends(require_employer),
):
    try:
        return JobMatchService.reject_for_user(user, job_id, str(request.worker_profile_id))
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        error_code = str(exc)
        if error_code in {"JOB_NOT_FOUND", "MATCH_NOT_FOUND", "WORKER_NOT_ELIGIBLE"}:
            error_status = status.HTTP_404_NOT_FOUND
        elif error_code in {"JOB_NOT_OPEN_FOR_HIRING", "MATCH_NOT_PENDING", "MATCH_EXPIRED"}:
            error_status = status.HTTP_409_CONFLICT
        else:
            error_status = status.HTTP_422_UNPROCESSABLE_ENTITY
        raise HTTPException(status_code=error_status, detail=error_code) from exc


@router.post("/nlp", response_model=JobExtractionResponse)
async def extract_job_requirements(
    request: JobExtractionRequest,
    user: UserResponse = Depends(require_employer),
):
    """Extract job requirements without persisting or dispatching a job yet."""
    try:
        with billing_scope(agent="hiring", user_id=user.id):
            extraction = await GeminiService.extract_job_requirements(request.prompt)
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GeminiProviderError as exc:
        error_status = {
            "GEMINI_AUTHENTICATION_FAILED": status.HTTP_502_BAD_GATEWAY,
            "GEMINI_RATE_LIMITED": status.HTTP_503_SERVICE_UNAVAILABLE,
            "GEMINI_TIMEOUT": status.HTTP_504_GATEWAY_TIMEOUT,
            "GEMINI_INVALID_RESPONSE": status.HTTP_502_BAD_GATEWAY,
            "GEMINI_SERVICE_UNAVAILABLE": status.HTTP_503_SERVICE_UNAVAILABLE,
            "GEMINI_PROVIDER_ERROR": status.HTTP_502_BAD_GATEWAY,
        }.get(str(exc), status.HTTP_502_BAD_GATEWAY)
        raise HTTPException(status_code=error_status, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    return JobExtractionResponse(parsed_data=extraction)


@router.post("/assistant/message", response_model=JobAssistantResponse)
async def process_assistant_message(
    request: JobAssistantMessageRequest,
    user: UserResponse = Depends(require_employer),
):
    """Conversational endpoint to extract, validate, and refine job creation requirements."""
    try:
        return await JobAssistantService.process_message(user, request)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except AIBillingError:
        raise
    except Exception as exc:
        logger.exception("Assistant message processing failed: user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="ASSISTANT_PROCESSING_FAILED") from exc


@router.post("/assistant/create", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_confirmed_assistant_job(
    request: JobAssistantCreateRequest,
    user: UserResponse = Depends(require_employer),
):
    """Create only the exact state the backend issued after the employer reviewed it."""
    try:
        return JobAssistantService.create_confirmed_job(user, request)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except JobNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except JobPaymentRequired as exc:
        raise HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Confirmed assistant job creation failed: user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="JOB_CREATE_FAILED") from exc


@router.post("/assistant/state", response_model=JobAssistantStateUpdateResponse)
async def update_assistant_state(
    request: JobAssistantStateUpdateRequest,
    user: UserResponse = Depends(require_employer),
):
    try:
        state, missing_fields, invalid_fields, validation_errors, ready_to_create, token, revision = JobAssistantService.update_manual_state(user, request)
        return JobAssistantStateUpdateResponse(
            structured_state=state,
            missing_fields=missing_fields,
            invalid_fields=invalid_fields,
            validation_errors=validation_errors,
            ready_to_create=ready_to_create,
            confirmation_token=token,
            state_revision=revision,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
