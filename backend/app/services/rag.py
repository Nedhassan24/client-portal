# RAG chat: query ChromaDB for relevant chunks, send context + question to AI provider
# Staff/admin can query across all users' documents; clients are scoped to their own.

import logging
from typing import List, Optional

from app.config import get_settings
from app.services.ai_client import chat_completion
from app.services.embedding import collection, get_query_embedding

logger = logging.getLogger("client_portal")

CHAT_SYSTEM_PROMPT = """You are an intelligent document assistant for a US-based CPA (Certified Public Accountant) firm called Aiola CPA.
You help clients and staff understand their uploaded documents by answering questions about them.

You will be given relevant excerpts from the user's documents as context. Use ONLY the provided context to answer questions.
If the context doesn't contain enough information to answer, say so clearly.

Be professional, accurate, and helpful. When referencing financial figures, dates, or specific data, cite which document the information came from.
"""


async def query_documents(
    query: str,
    user_id: Optional[int] = None,
    document_id: Optional[int] = None,
    n_results: int = 5,
    is_staff: bool = False,
) -> List[dict]:
    """
    Query ChromaDB for relevant document chunks using local embeddings.

    - Clients: always filtered by user_id (isolation enforced)
    - Staff/admin with document_id: filtered only by document_id (can access any document)
    - Staff/admin without document_id: no user_id filter (search across all documents)
    """
    # Use local sentence-transformer embeddings (no API key needed)
    query_embedding = get_query_embedding(query)

    # Build the where filter based on role and context
    where_filter = None
    if is_staff:
        # Staff/admin: filter by document_id only (if specified), otherwise search all
        if document_id is not None:
            where_filter = {"document_id": document_id}
        # else: no filter — search across all documents
    else:
        # Client: always scoped to their own documents
        if document_id is not None:
            where_filter = {"$and": [{"user_id": user_id}, {"document_id": document_id}]}
        else:
            where_filter = {"user_id": user_id}

    try:
        query_kwargs = {
            "query_embeddings": [query_embedding],
            "n_results": n_results,
        }
        if where_filter:
            query_kwargs["where"] = where_filter

        results = collection.query(**query_kwargs)
    except Exception as e:
        logger.warning(f"ChromaDB query failed: {e}")
        return []

    contexts = []
    if results and results["documents"]:
        for i, doc_text in enumerate(results["documents"][0]):
            metadata = results["metadatas"][0][i] if results["metadatas"] else {}
            contexts.append({
                "text": doc_text,
                "document_name": metadata.get("original_name", "Unknown"),
                "document_id": metadata.get("document_id"),
                "distance": results["distances"][0][i] if results["distances"] else None,
            })

    return contexts


async def chat_with_context(message: str, contexts: List[dict]) -> str:
    """Send a message to the active AI provider with document context for RAG."""
    context_parts = []
    for i, ctx in enumerate(contexts, 1):
        context_parts.append(f"--- Document: {ctx['document_name']} (Excerpt {i}) ---\n{ctx['text']}")

    context_str = "\n\n".join(context_parts) if context_parts else "No relevant document content found."

    messages = [
        {"role": "system", "content": CHAT_SYSTEM_PROMPT},
        {"role": "user", "content": f"**Relevant Document Context:**\n\n{context_str}\n\n**User Question:** {message}"},
    ]

    settings = get_settings()
    temperature = settings.openai_temperature if settings.ai_provider == "openai" else settings.anthropic_temperature

    # Use unified AI client — routes to OpenAI or Anthropic automatically
    return await chat_completion(
        messages=messages,
        temperature=temperature,
    )
