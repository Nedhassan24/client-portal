from typing import List, Optional
from pydantic import BaseModel


class ChatRequest(BaseModel):
    message: str
    document_id: Optional[int] = None


class KeyInfoItem(BaseModel):
    """A single key-value pair of extracted information."""
    label: str
    value: str


class DocumentSummaryData(BaseModel):
    """Structured summary returned by the LLM for any CPA document."""
    document_type: str
    summary: str
    key_information: List[KeyInfoItem]
    entities_mentioned: List[str]
    important_dates: List[str]
    financial_figures: List[str]
    action_items: Optional[List[str]] = None
    confidence_notes: Optional[str] = None
