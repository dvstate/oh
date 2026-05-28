"""
Odyssey Server - High-performance sensor data ingestion and streaming server.

This is the main entry point for the application.
All business logic is in modular components.
"""

from fastapi import FastAPI
import uvicorn

from app.core.config import settings
from app.core.lifespan import lifespan
from app.core.middleware import setup_middleware
from app.api.router import api_router


# Create FastAPI application
app = FastAPI(
    title=settings.api_title,
    description=settings.api_description,
    version=settings.api_version,
    lifespan=lifespan,
    redoc_url=None,
)

# Setup middleware
setup_middleware(app)

# Include all API routes
app.include_router(api_router)


if __name__ == "__main__":
    # Run the server
    uvicorn.run(
        "main:app",
        host=settings.server_host,
        port=settings.server_port,
        log_level=settings.log_level.lower(),
        access_log=True
    )
