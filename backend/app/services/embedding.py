# Document chunking, embedding via Sentence Transformers, and ChromaDB vector storage

import logging
from typing import List, Optional

import chromadb
from sentence_transformers import SentenceTransformer

from app.config import get_settings
from app.services.text_extraction import extract_text

settings = get_settings()
logger = logging.getLogger("client_portal")

# --- ChromaDB setup (SQLite-backed persistence) ---
chroma_client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
collection = chroma_client.get_or_create_collection(
    name="document_embeddings",
    metadata={"hnsw:space": "cosine"},
)

# --- Local embedding model (Sentence Transformers) ---
_embedding_model: Optional[SentenceTransformer] = None


def get_embedding_model() -> SentenceTransformer:
    """Lazy-load the sentence transformer model."""
    global _embedding_model
    if _embedding_model is None:
        model_name = get_settings().embedding_model
        logger.info(f"Loading embedding model: {model_name}")
        _embedding_model = SentenceTransformer(model_name)
        logger.info(f"Embedding model loaded: {model_name}")
    return _embedding_model


def chunk_text(text: str) -> List[str]:
    """Split text into overlapping chunks for embedding."""
    if not text.strip():
        return []
    chunks = []
    start = 0
    while start < len(text):
        end = start + settings.chunk_size
        chunk = text[start:end]
        if chunk.strip():
            chunks.append(chunk.strip())
        start += settings.chunk_size - settings.chunk_overlap
    return chunks


def get_embeddings(texts: List[str]) -> List[List[float]]:
    """Get embeddings using local Sentence Transformers model (no API key needed)."""
    model = get_embedding_model()
    embeddings = model.encode(texts, show_progress_bar=False)
    return embeddings.tolist()


def get_query_embedding(query: str) -> List[float]:
    """Get embedding for a single query string."""
    model = get_embedding_model()
    embedding = model.encode([query], show_progress_bar=False)
    return embedding[0].tolist()


async def embed_document(
    document_id: int,
    user_id: int,
    file_path: str,
    original_name: str,
    tax_year: Optional[str] = None,
    category: Optional[str] = None,
) -> int:
    """Extract text, chunk it, embed chunks, and store in ChromaDB. Returns chunk count."""
    text = extract_text(file_path, original_name)
    if not text.strip():
        return 0

    chunks = chunk_text(text)
    if not chunks:
        return 0

    embeddings = get_embeddings(chunks)

    ids = [f"doc_{document_id}_chunk_{i}" for i in range(len(chunks))]
    metadatas = [
        {
            "document_id": document_id,
            "user_id": user_id,
            "original_name": original_name,
            "chunk_index": i,
            "tax_year": tax_year or "",
            "category": category or "",
        }
        for i in range(len(chunks))
    ]

    collection.upsert(
        ids=ids,
        embeddings=embeddings,
        documents=chunks,
        metadatas=metadatas,
    )

    return len(chunks)
