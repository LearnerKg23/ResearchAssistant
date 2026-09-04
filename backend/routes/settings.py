from fastapi import APIRouter
from models import ProviderRequest
from llm_providers import (
    get_active_provider,
    set_active_provider,
    get_available_providers,
)
from vector_store import get_total_chunks
from routes.documents import documents

router = APIRouter(prefix="/api", tags=["settings"])


@router.get("/providers")
async def list_providers():
    return {"active": get_active_provider(), "available": get_available_providers()}


@router.post("/provider")
async def change_provider(request: ProviderRequest):
    set_active_provider(request.provider)
    return {"active": request.provider}


@router.get("/stats")
async def get_stats():
    return {
        "total_documents": len(documents),
        "total_chunks": get_total_chunks(),
        "active_provider": get_active_provider(),
        "available_providers": get_available_providers(),
    }


@router.get("/health")
async def health_check():
    return {"status": "healthy", "version": "1.0.0"}
