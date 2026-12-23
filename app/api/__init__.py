"""FastAPI routing and streaming package for xgScout."""

from app.api.deps import AppRuntime, get_runtime
from app.api.routes import api_v1_router

__all__ = ["AppRuntime", "api_v1_router", "get_runtime"]
