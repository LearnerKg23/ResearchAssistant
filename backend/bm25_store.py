from rank_bm25 import BM25Okapi
from typing import Optional

_corpus: list[dict] = []
_bm25: Optional[BM25Okapi] = None


def _rebuild():
    global _bm25
    if _corpus:
        tokenized = [c["content"].lower().split() for c in _corpus]
        _bm25 = BM25Okapi(tokenized)
    else:
        _bm25 = None


def add_to_corpus(chunks: list[dict]):
    _corpus.extend(chunks)
    _rebuild()


def sparse_search(query: str, top_k: int = 15) -> list[dict]:
    if not _bm25 or not _corpus:
        return []
    scores = _bm25.get_scores(query.lower().split())
    ranked = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:top_k]
    return [
        {
            "id": _corpus[i].get("id", str(i)),
            "content": _corpus[i]["content"],
            "score": round(float(scores[i]), 4),
            "metadata": _corpus[i].get("metadata", {}),
        }
        for i in ranked
        if scores[i] > 0
    ]


def remove_doc_chunks(doc_id: str):
    global _corpus
    _corpus = [
        c for c in _corpus if c.get("metadata", {}).get("doc_id") != doc_id
    ]
    _rebuild()


def get_corpus_size() -> int:
    return len(_corpus)
