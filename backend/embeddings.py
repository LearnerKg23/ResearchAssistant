from sentence_transformers import SentenceTransformer

_model = SentenceTransformer("all-MiniLM-L6-v2")


def get_embeddings(texts: list[str]) -> list[list[float]]:
    return _model.encode(texts).tolist()


def get_embedding(text: str) -> list[float]:
    return _model.encode(text).tolist()
