import hashlib
from vector_store import dense_search
from bm25_store import sparse_search
from config import settings


def hybrid_search(query: str) -> list[dict]:
    """Merge dense + sparse results, SHA-256 dedup, return top-k."""
    dense = dense_search(query, top_k=settings.dense_top_k)
    sparse = sparse_search(query, top_k=settings.sparse_top_k)

    seen: set[str] = set()
    merged: list[dict] = []

    for result in dense + sparse:
        h = hashlib.sha256(result["content"].encode()).hexdigest()
        if h not in seen:
            seen.add(h)
            merged.append(result)

    merged.sort(key=lambda x: x["score"], reverse=True)
    return merged[: settings.final_top_k]
