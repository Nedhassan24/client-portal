# AI document summarization using the unified AI client (OpenAI or Anthropic)

import os
import base64
import logging

from app.config import get_settings
from app.schemas.document import DocumentSummaryData
from app.services.ai_client import chat_completion_parsed
from app.services.text_extraction import extract_text

logger = logging.getLogger("client_portal")

SUMMARIZATION_SYSTEM_PROMPT = """
You are an intelligent document analysis assistant for a US-based CPA (Certified Public Accountant) firm.
Your task is to analyze documents uploaded by clients and produce a structured summary.

These documents may include (but are not limited to):
- Tax forms (W-2, 1099, 1040, K-1, etc.)
- Financial statements (Balance Sheets, Income Statements, P&L)
- Bank statements
- Invoices and receipts
- Contracts and legal agreements
- Corporate filings
- Payroll records
- Any other accounting/financial/business documents

**CRITICAL RULES:**
1. Identify the document type accurately.
2. Provide a clear, concise summary paragraph describing what the document contains.
3. Extract all key information as label-value pairs.
4. List all people, companies, and organizations mentioned.
5. List all important dates found.
6. List all financial figures (dollar amounts, totals, balances, etc.).
7. If applicable, suggest action items a CPA might need to take.
8. Note any uncertainties or areas where the document was unclear.
"""


async def summarize_with_llm(file_path: str, original_name: str) -> DocumentSummaryData:
    """Send a file to the active AI provider for structured summarization."""
    settings = get_settings()

    with open(file_path, "rb") as f:
        file_bytes = f.read()

    file_base64 = base64.b64encode(file_bytes).decode("utf-8")
    ext = os.path.splitext(original_name)[1].lower()

    mime_map = {
        ".pdf": "application/pdf",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
    }

    messages = [
        {"role": "system", "content": SUMMARIZATION_SYSTEM_PROMPT},
    ]

    if ext == ".pdf":
        messages.append({
            "role": "user",
            "content": [
                {
                    "type": "file",
                    "file": {
                        "filename": original_name,
                        "file_data": f"data:{mime_map.get(ext, 'application/octet-stream')};base64,{file_base64}",
                    },
                },
                {
                    "type": "text",
                    "text": f"Please analyze and summarize this document: {original_name}",
                },
            ],
        })
    elif ext in (".png", ".jpg", ".jpeg"):
        messages.append({
            "role": "user",
            "content": [
                {
                    "type": "image_url",
                    "image_url": {
                        "url": f"data:{mime_map[ext]};base64,{file_base64}",
                    },
                },
                {
                    "type": "text",
                    "text": f"Please analyze and summarize this document: {original_name}",
                },
            ],
        })
    else:
        text = extract_text(file_path, original_name)
        messages.append({
            "role": "user",
            "content": f"Please analyze and summarize this document ({original_name}):\n\n{text}",
        })

    # Use the unified AI client — routes to OpenAI or Anthropic automatically
    data = await chat_completion_parsed(
        messages=messages,
        temperature=0.0,
        response_format=DocumentSummaryData,
    )

    return data
