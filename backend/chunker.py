import hashlib


def chunk_text(text: str, chunk_size: int = 300, overlap: int = 50) -> list[dict]:
    """Split text into overlapping chunks of `chunk_size` words."""
    words = text.split()
    chunks = []
    start = 0

    while start < len(words):
        end = start + chunk_size
        segment = " ".join(words[start:end])
        chunks.append(
            {
                "content": segment,
                "hash": hashlib.sha256(segment.encode()).hexdigest(),
                "word_count": min(chunk_size, len(words) - start),
            }
        )
        start += chunk_size - overlap

    return chunks


def extract_text(content: bytes, filename: str) -> str:
    """Extract text from uploaded file bytes."""
    if filename.lower().endswith(".pdf"):
        from PyPDF2 import PdfReader
        import io

        reader = PdfReader(io.BytesIO(content))
        return "\n".join(page.extract_text() or "" for page in reader.pages)

    return content.decode("utf-8")
