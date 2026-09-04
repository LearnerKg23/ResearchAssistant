from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from models import QueryRequest
from hybrid_retriever import hybrid_search
from llm_providers import stream_response
import json

router = APIRouter(prefix="/api", tags=["query"])


@router.post("/query")
async def query_documents(request: QueryRequest):
    results = hybrid_search(request.question)
    context = "\n\n".join(
        f"[Source {i + 1}]: {r['content']}" for i, r in enumerate(results)
    )

    async def event_stream():
        # Send citations first
        citations = [
            {"id": r["id"], "content": r["content"][:200], "score": r["score"]}
            for r in results
        ]
        yield f"data: {json.dumps({'type': 'citations', 'data': citations})}\n\n"

        # Stream LLM tokens
        async for token in stream_response(request.question, context):
            yield f"data: {json.dumps({'type': 'token', 'data': token})}\n\n"

        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
