import json
import os
import uuid
from typing import AsyncGenerator

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

import rag

load_dotenv()

ALLOWED_EXTENSIONS = (".pdf", ".txt", ".md")
MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # 4 MB (serverless payload limit)

app = FastAPI(title="AI Research Assistant API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class QueryRequest(BaseModel):
    question: str
    chunks: list[dict] | None = None


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "llm_model": rag.GROQ_MODEL,
        "embedding_model": rag.EMBEDDING_MODEL,
        "embedding_runtime": "fastembed-onnx (local, free)",
        "groq_configured": bool(os.getenv("GROQ_API_KEY")),
        "document_count": len(rag.documents),
    }


@app.get("/api/documents")
def list_documents():
    return [
        {k: v for k, v in doc.items() if k != "chunk_ids"}
        for doc in rag.documents.values()
    ]


@app.post("/api/upload")
async def upload_document(file: UploadFile = File(...)):
    filename = file.filename or "document.txt"
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(
            status_code=400, detail="Only .pdf, .txt, and .md files are supported."
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413, detail="File too large (max 4 MB per upload)."
        )

    try:
        doc_id = uuid.uuid4().hex[:8]
        return rag.index_document(doc_id, filename, content)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Indexing failed: {err}")


@app.delete("/api/documents/{doc_id}")
def remove_document(doc_id: str):
    if not rag.delete_document(doc_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"status": "deleted", "id": doc_id}


@app.post("/api/query")
async def query_documents(request: QueryRequest):
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    async def event_stream() -> AsyncGenerator[str, None]:
        try:
            async for event in rag.stream_answer(question, chunks=request.chunks):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as err:
            yield f"data: {json.dumps({'type': 'error', 'data': str(err)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
