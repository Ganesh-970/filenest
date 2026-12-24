from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import ai, batch, document, image, pdf, system, utilities
from app.core.config import get_settings
from app.core.database import init_db
from app.services.artifact_service import cleanup_expired_artifacts


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
    init_db()
    cleanup_expired_artifacts()
    yield
    cleanup_expired_artifacts()


settings = get_settings()
app = FastAPI(
    title="FileNest API",
    description="All-in-one file processing backend for PDF, Image, Document, Batch, and AI tools.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": f"An unexpected processing error occurred: {type(exc).__name__}"},
    )


app.include_router(system.router)
app.include_router(pdf.router)
app.include_router(image.router)
app.include_router(document.router)
app.include_router(ai.router)
app.include_router(batch.router)
app.include_router(utilities.router)
