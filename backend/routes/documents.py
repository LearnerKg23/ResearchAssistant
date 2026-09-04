from fastapi import APIRouter, UploadFile, File
from models import DocumentResponse
from chunker import chunk_text, extract_text
from vector_store import add_chunks, get_chunks_by_doc, delete_doc_chunks
from bm25_store import add_to_corpus, remove_doc_chunks
from config import settings
import uuid
from datetime import datetime

router = APIRouter(prefix="/api", tags=["documents"])

# In-memory document registry
documents: dict[str, dict] = {}


@router.post("/upload", response_model=DocumentResponse)
async def upload_document(file: UploadFile = File(...)):
    content = await file.read()
    text = extract_text(content, file.filename or "file.txt")
    doc_id = str(uuid.uuid4())[:8]
    chunks = chunk_text(text, settings.chunk_size, settings.chunk_overlap)

    # Dense index
    add_chunks(doc_id, chunks)

    # Sparse index
    bm25_chunks = [
        {
            "id": f"{doc_id}_{i}",
            "content": c["content"],
            "metadata": {"doc_id": doc_id, "hash": c["hash"]},
        }
        for i, c in enumerate(chunks)
    ]
    add_to_corpus(bm25_chunks)

    doc = {
        "id": doc_id,
        "filename": file.filename,
        "chunk_count": len(chunks),
        "uploaded_at": datetime.now().isoformat(),
    }
    documents[doc_id] = doc
    return doc


@router.get("/documents")
async def list_documents():
    return list(documents.values())


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str):
    delete_doc_chunks(doc_id)
    remove_doc_chunks(doc_id)
    documents.pop(doc_id, None)
    return {"status": "deleted"}


@router.get("/chunks/{doc_id}")
async def get_chunks(doc_id: str):
    return get_chunks_by_doc(doc_id)
