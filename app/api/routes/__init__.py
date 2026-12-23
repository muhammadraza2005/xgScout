"""Aggregated v1 API router combining system, players, knowledge, and scouting routes."""

from fastapi import APIRouter

from app.api.routes.knowledge import router as knowledge_router
from app.api.routes.players import router as players_router
from app.api.routes.scouting import router as scouting_router
from app.api.routes.system import router as system_router
from app.api.routes.tactical import router as tactical_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(system_router)
api_v1_router.include_router(players_router)
api_v1_router.include_router(knowledge_router)
api_v1_router.include_router(scouting_router)
api_v1_router.include_router(tactical_router)

__all__ = ["api_v1_router"]
