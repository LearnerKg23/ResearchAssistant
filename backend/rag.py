import io
import os
import tempfile
from typing import AsyncGenerator

EMBEDDING_MODEL = os.getenv(
    "HF_EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"
)
EMBEDDING_CACHE_DIR = os.getenv(
    "FASTEMBED_CACHE_PATH",
    os.path.join(tempfile.gettempdir(), "fastembed_cache"),
)
# Ensure Hugging Face / FastEmbed caches point to writable /tmp on serverless hosts
os.environ.setdefault("FASTEMBED_CACHE_PATH", EMBEDDING_CACHE_DIR)
os.environ.setdefault("HF_HOME", EMBEDDING_CACHE_DIR)
os.environ.setdefault("HF_HUB_CACHE", os.path.join(EMBEDDING_CACHE_DIR, "hub"))
os.environ.setdefault("XDG_CACHE_HOME", EMBEDDING_CACHE_DIR)

from fastembed import TextEmbedding
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq
from pypdf import PdfReader
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "250"))
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "50"))
TOP_K = int(os.getenv("RETRIEVAL_TOP_K", "4"))
MIN_RELEVANCE_SCORE = float(os.getenv("MIN_RELEVANCE_SCORE", "0.15"))

PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            "You are an AI Research Assistant. Answer using ONLY the provided context.\n"
            "Rules:\n"
            "1. Cite supporting chunks inline using [Source N] notation.\n"
            "2. If the context does not contain the answer, clearly say so.\n"
            "3. Keep answers accurate, concise, and well-structured.",
        ),
        ("human", "Context:\n{context}\n\nQuestion: {question}"),
    ]
)

# In-memory FAISS index, cached embeddings model, and document registry
_vector_store: FAISS | None = None
_embeddings: Embeddings | None = None
documents: dict[str, dict] = {}


class _HuggingFaceONNXEmbeddings(Embeddings):
    """LangChain Embeddings wrapper running Hugging Face all-MiniLM-L6-v2 via FastEmbed ONNX."""

    def __init__(self, model_name: str, cache_dir: str):
        os.makedirs(cache_dir, exist_ok=True)
        os.makedirs(os.path.join(cache_dir, "hub"), exist_ok=True)
        try:
            self.model = TextEmbedding(model_name=model_name, cache_dir=cache_dir)
        except Exception as err:
            detail = f"{err} | cause={err.__cause__!r} | context={err.__context__!r}"
            raise RuntimeError(f"Failed to load embedding model '{model_name}': {detail}") from err

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [vec.tolist() for vec in self.model.embed(texts)]

    def embed_query(self, text: str) -> list[float]:
        return next(self.model.embed([text])).tolist()


def _cosine_relevance(squared_l2_distance: float) -> float:
    """Convert squared L2 distance on unit-normalized vectors to [0, 1] similarity."""
    return max(0.0, min(1.0, 1.0 - float(squared_l2_distance) / 2.0))


def get_embeddings() -> Embeddings:
    """Load Hugging Face all-MiniLM-L6-v2 locally via ONNX (free, no billing)."""
    global _embeddings
    if _embeddings is None:
        _embeddings = _HuggingFaceONNXEmbeddings(
            model_name=EMBEDDING_MODEL,
            cache_dir=EMBEDDING_CACHE_DIR,
        )
    return _embeddings


def get_llm() -> ChatGroq:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise ValueError("Missing GROQ_API_KEY environment variable.")
    return ChatGroq(
        model=GROQ_MODEL,
        api_key=api_key,
        temperature=0.2,
        streaming=True,
    )


def extract_pages(content: bytes, filename: str) -> list[tuple[int | None, str]]:
    """Extract (page_number, text) pairs from PDF, TXT, or Markdown files."""
    if filename.lower().endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(content))
            return [
                (i + 1, (page.extract_text() or "").strip())
                for i, page in enumerate(reader.pages)
            ]
        except Exception as err:
            raise ValueError(f"Invalid or corrupted PDF file: {err}") from err
    # utf-8-sig strips leading UTF-8 BOM (\ufeff) common in Windows text files
    return [(None, content.decode("utf-8-sig", errors="ignore").strip())]


def chunk_text(
    text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP
) -> list[str]:
    """Custom overlapping word-based chunker."""
    words = text.split()
    if not words:
        return []
    step = max(1, chunk_size - overlap)
    return [
        " ".join(words[start : start + chunk_size])
        for start in range(0, len(words), step)
    ]


def index_document(doc_id: str, filename: str, content: bytes) -> dict:
    """Chunk, embed with Hugging Face, and store a document in FAISS."""
    global _vector_store

    lc_docs: list[Document] = []
    chunk_ids: list[str] = []

    for page_num, page_text in extract_pages(content, filename):
        for chunk in chunk_text(page_text):
            chunk_idx = len(lc_docs)
            chunk_id = f"{doc_id}_{chunk_idx}"
            chunk_ids.append(chunk_id)
            lc_docs.append(
                Document(
                    page_content=chunk,
                    metadata={
                        "doc_id": doc_id,
                        "filename": filename,
                        "page": page_num,
                        "chunk_index": chunk_idx + 1,
                    },
                )
            )

    if not lc_docs:
        raise ValueError("No readable text found in the uploaded file.")

    embeddings = get_embeddings()
    if _vector_store is None:
        _vector_store = FAISS.from_documents(
            lc_docs,
            embeddings,
            ids=chunk_ids,
            normalize_L2=True,
            relevance_score_fn=_cosine_relevance,
        )
    else:
        _vector_store.add_documents(lc_docs, ids=chunk_ids)

    record = {
        "id": doc_id,
        "filename": filename,
        "chunk_count": len(lc_docs),
        "chunk_ids": chunk_ids,
    }
    documents[doc_id] = record
    return {
        "id": doc_id,
        "filename": filename,
        "chunk_count": len(lc_docs),
        # Returned so serverless clients can stay stateless across cold starts / instances
        "chunks": [
            {
                "doc_id": d.metadata["doc_id"],
                "filename": d.metadata["filename"],
                "page": d.metadata["page"],
                "chunk_index": d.metadata["chunk_index"],
                "content": d.page_content,
            }
            for d in lc_docs
        ],
    }


def delete_document(doc_id: str) -> bool:
    """Remove a document's vectors from FAISS and its metadata from memory."""
    global _vector_store
    record = documents.pop(doc_id, None)
    if not record:
        return False

    if _vector_store is not None:
        if not documents:
            _vector_store = None
        else:
            _vector_store.delete(ids=record["chunk_ids"])
    return True


def retrieve_relevant(
    query: str, k: int = TOP_K, chunks: list[dict] | None = None
) -> list[dict]:
    """Run FAISS relevance-based retrieval.

    If `chunks` is provided, indexes them into a fresh FAISS store for this request
    so queries succeed reliably across stateless serverless instances.
    """
    if chunks is not None:
        if not chunks:
            return []
        lc_docs = [
            Document(
                page_content=c["content"],
                metadata={
                    "doc_id": c.get("doc_id"),
                    "filename": c.get("filename", "Document"),
                    "page": c.get("page"),
                    "chunk_index": c.get("chunk_index"),
                },
            )
            for c in chunks
            if c.get("content")
        ]
        if not lc_docs:
            return []
        store = FAISS.from_documents(
            lc_docs,
            get_embeddings(),
            normalize_L2=True,
            relevance_score_fn=_cosine_relevance,
        )
    elif _vector_store is not None:
        store = _vector_store
    else:
        return []

    raw_results = store.similarity_search_with_relevance_scores(query, k=k)
    filtered = [item for item in raw_results if item[1] >= MIN_RELEVANCE_SCORE]
    chosen = filtered if filtered else raw_results[:2]

    return [
        {
            "source": i + 1,
            "doc_id": doc.metadata.get("doc_id"),
            "filename": doc.metadata.get("filename", "Document"),
            "page": doc.metadata.get("page"),
            "chunk_index": doc.metadata.get("chunk_index"),
            "score": round(float(score), 4),
            "content": doc.page_content,
        }
        for i, (doc, score) in enumerate(chosen)
    ]


async def stream_answer(
    question: str, chunks: list[dict] | None = None
) -> AsyncGenerator[dict, None]:
    """Async Python generator yielding source citations followed by LLM tokens."""
    sources = retrieve_relevant(question, chunks=chunks)
    yield {"type": "citations", "data": sources}

    if not sources:
        yield {
            "type": "token",
            "data": "Please upload a PDF, TXT, or Markdown document first so I can answer with cited sources.",
        }
        yield {"type": "done"}
        return

    context = "\n\n".join(
        "[Source {} | {}{}]: {}".format(
            s["source"],
            s["filename"],
            f" p.{s['page']}" if s["page"] else "",
            s["content"],
        )
        for s in sources
    )

    chain = PROMPT | get_llm() | StrOutputParser()
    async for token in chain.astream({"context": context, "question": question}):
        if token:
            yield {"type": "token", "data": token}

    yield {"type": "done"}
