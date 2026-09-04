import chromadb
from embeddings import get_embeddings, get_embedding
from config import settings

client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
collection = client.get_or_create_collection(
    "research_chunks", metadata={"hnsw:space": "cosine"}
)


def add_chunks(doc_id: str, chunks: list[dict]):
    ids = [f"{doc_id}_{i}" for i in range(len(chunks))]
    docs = [c["content"] for c in chunks]
    embeds = get_embeddings(docs)
    metas = [{"doc_id": doc_id, "hash": c["hash"]} for c in chunks]
    collection.add(ids=ids, documents=docs, embeddings=embeds, metadatas=metas)


def dense_search(query: str, top_k: int = 15) -> list[dict]:
    if collection.count() == 0:
        return []
    results = collection.query(
        query_embeddings=[get_embedding(query)],
        n_results=min(top_k, collection.count()),
    )
    return [
        {"id": id_, "content": doc, "score": round(1 - dist, 4), "metadata": meta}
        for id_, doc, dist, meta in zip(
            results["ids"][0],
            results["documents"][0],
            results["distances"][0],
            results["metadatas"][0],
        )
    ]


def get_chunks_by_doc(doc_id: str) -> list[dict]:
    results = collection.get(where={"doc_id": doc_id})
    return [
        {"id": id_, "content": doc}
        for id_, doc in zip(results["ids"], results["documents"])
    ]


def delete_doc_chunks(doc_id: str):
    results = collection.get(where={"doc_id": doc_id})
    if results["ids"]:
        collection.delete(ids=results["ids"])


def get_total_chunks() -> int:
    return collection.count()
