from pydantic import BaseModel


class QueryRequest(BaseModel):
    question: str
    provider: str = ""


class DocumentResponse(BaseModel):
    id: str
    filename: str
    chunk_count: int
    uploaded_at: str


class ChunkResponse(BaseModel):
    id: str
    content: str
    doc_id: str
    score: float = 0.0


class ProviderRequest(BaseModel):
    provider: str


class StatsResponse(BaseModel):
    total_documents: int
    total_chunks: int
    active_provider: str
    available_providers: list[str]
