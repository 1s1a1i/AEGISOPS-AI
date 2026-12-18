"""FastAPI entrypoint for AEGISOPS AI cybersecurity incident response backend."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import ConfigError, Settings, get_settings
from hindsight_memory import (
    HindsightAuthError,
    HindsightConfigError,
    HindsightConnectionError,
    HindsightMemoryError,
    HindsightTimeoutError,
)
from incident_analyzer import (
    AnalyzerAuthError,
    AnalyzerConnectionError,
    AnalyzerOutputError,
    AnalyzerRateLimitError,
    AnalyzerTimeoutError,
    IncidentAnalyzerError,
)
from response_engine import ResponseEngine
from schemas import (
    HealthResponse,
    IncidentAnalyzeRequest,
    IncidentAnalyzeResponse,
    IncidentFeedbackRequest,
    IncidentFeedbackResponse,
    IncidentHistoryResponse,
    IncidentRetainRequest,
    IncidentRetainResponse,
    IncidentStatus,
    MemoryRecallRequest,
    MemoryRecallResponse,
    MemoryReflectRequest,
    MemoryReflectResponse,
    SeverityLevel,
)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the AEGISOPS AI FastAPI application."""
    app_settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = ResponseEngine(app_settings)
        engine.initialize()
        app.state.engine = engine
        try:
            yield
        finally:
            await engine.aclose()

    app = FastAPI(
        title=app_settings.app_name,
        version=app_settings.app_version,
        description="Memory-driven cybersecurity incident response API powered by Hindsight and Groq.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(ConfigError)
    @app.exception_handler(HindsightConfigError)
    async def _config_error_handler(_: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": str(exc)},
        )

    @app.exception_handler(HindsightAuthError)
    @app.exception_handler(AnalyzerAuthError)
    async def _auth_error_handler(_: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_502_BAD_GATEWAY,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AnalyzerRateLimitError)
    async def _rate_limit_handler(_: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": str(exc)},
        )

    @app.exception_handler(HindsightTimeoutError)
    @app.exception_handler(AnalyzerTimeoutError)
    async def _timeout_handler(_: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            content={"detail": str(exc)},
        )

    @app.exception_handler(HindsightConnectionError)
    @app.exception_handler(AnalyzerConnectionError)
    @app.exception_handler(HindsightMemoryError)
    @app.exception_handler(AnalyzerOutputError)
    @app.exception_handler(IncidentAnalyzerError)
    async def _upstream_error_handler(_: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_502_BAD_GATEWAY,
            content={"detail": str(exc)},
        )

    @app.exception_handler(ValueError)
    async def _value_error_handler(_: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": str(exc)},
        )

    def get_engine(request: Request) -> ResponseEngine:
        return request.app.state.engine

    router = APIRouter()

    @router.post(
        "/incidents/analyze",
        response_model=IncidentAnalyzeResponse,
        status_code=status.HTTP_200_OK,
        tags=["incidents"],
    )
    async def analyze_incident(
        payload: IncidentAnalyzeRequest,
        engine: ResponseEngine = Depends(get_engine),
    ) -> IncidentAnalyzeResponse:
        """Analyze an incident using Hindsight historical memory and Groq AI reasoning."""
        return await engine.analyze_incident(payload)

    @router.post(
        "/incidents/retain",
        response_model=IncidentRetainResponse,
        status_code=status.HTTP_201_CREATED,
        tags=["incidents"],
    )
    async def retain_incident(
        payload: IncidentRetainRequest,
        engine: ResponseEngine = Depends(get_engine),
    ) -> IncidentRetainResponse:
        """Save a confirmed incident investigation and outcome in Hindsight and SQLite."""
        return await engine.retain_incident_outcome(payload)

    @router.post(
        "/memory/recall",
        response_model=MemoryRecallResponse,
        status_code=status.HTTP_200_OK,
        tags=["memory"],
    )
    async def recall_memory(
        payload: MemoryRecallRequest,
        engine: ResponseEngine = Depends(get_engine),
    ) -> MemoryRecallResponse:
        """Retrieve relevant previous incidents from Hindsight."""
        return await engine.recall_memory(payload)

    @router.post(
        "/memory/reflect",
        response_model=MemoryReflectResponse,
        status_code=status.HTTP_200_OK,
        tags=["memory"],
    )
    async def reflect_memory(
        payload: MemoryReflectRequest,
        engine: ResponseEngine = Depends(get_engine),
    ) -> MemoryReflectResponse:
        """Synthesize patterns and remediation guidance across Hindsight memories."""
        return await engine.reflect_memory(payload)

    @router.post(
        "/incidents/feedback",
        response_model=IncidentFeedbackResponse,
        status_code=status.HTTP_200_OK,
        tags=["incidents"],
    )
    async def submit_feedback(
        payload: IncidentFeedbackRequest,
        engine: ResponseEngine = Depends(get_engine),
    ) -> IncidentFeedbackResponse:
        """Accept analyst feedback and retain confirmed findings and outcomes."""
        result = await engine.submit_feedback(payload)
        if result is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Incident '{payload.incident_id}' not found.",
            )
        return result

    @router.get(
        "/incidents/history",
        response_model=IncidentHistoryResponse,
        status_code=status.HTTP_200_OK,
        tags=["incidents"],
    )
    async def get_incidents_history(
        status_filter: IncidentStatus | None = Query(default=None, alias="status"),
        severity: SeverityLevel | None = Query(default=None),
        limit: int = Query(default=100, ge=1, le=500),
        engine: ResponseEngine = Depends(get_engine),
    ) -> IncidentHistoryResponse:
        """Return application incident records and aggregate counts from SQLite."""
        return engine.get_history(status=status_filter, severity=severity, limit=limit)

    @router.get(
        "/health",
        response_model=HealthResponse,
        status_code=status.HTTP_200_OK,
        tags=["system"],
    )
    async def health(engine: ResponseEngine = Depends(get_engine)) -> HealthResponse:
        """Check backend, SQLite, Groq config, and Hindsight dependency status."""
        return await engine.health_check()

    # Mount routes both at root (local uvicorn) and under /api (Vercel rewrite prefix).
    app.include_router(router)
    app.include_router(router, prefix="/api")

    return app


app = create_app()
