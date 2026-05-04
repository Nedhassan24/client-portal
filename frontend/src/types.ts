export interface User {
  id: number;
  email: string;
  name: string;
  role: 'client' | 'staff' | 'admin';
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: 'client' | 'staff' | 'admin';
  is_active: boolean;
}

export interface DocumentSummary {
  document_type: string;
  summary: string;
  key_information: { label: string; value: string }[];
  entities_mentioned: string[];
  important_dates: string[];
  financial_figures: string[];
  action_items?: string[];
  confidence_notes?: string;
}

export interface Document {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  upload_date: string;
  user_id: number;
  status: 'uploaded' | 'processing' | 'summarized' | 'indexed' | 'error';
  summary?: DocumentSummary | null;
  client_name?: string;
  client_email?: string;
  // Intake form fields
  tax_year?: string | null;
  category?: string | null;
  notes?: string | null;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: { document_id: number; document_name: string }[];
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  user_id: number | null;
  user_email: string | null;
  action: string;
  resource_type: string | null;
  resource_id: number | null;
  ip_address: string | null;
  details: Record<string, any> | null;
}

export interface AuditLogResponse {
  total: number;
  page: number;
  per_page: number;
  entries: AuditLogEntry[];
}

export interface AppFeatures {
  ai_summarization: boolean;
  rag_chat: boolean;
  document_embedding: boolean;
  encryption_at_rest: boolean;
}

export interface AISettings {
  ai_provider: 'openai' | 'anthropic';
  openai_configured: boolean;
  openai_key_masked: string;
  openai_model: string;
  anthropic_configured: boolean;
  anthropic_key_masked: string;
  anthropic_model: string;
  embedding_model: string;
}

// Document categories for intake form (includes real-estate-specific categories)
export const DOCUMENT_CATEGORIES = [
  'Tax Return',
  'W-2',
  '1099',
  'K-1',
  'Bank Statement',
  'Financial Statement',
  'HUD-1 / Closing Statement',
  'Depreciation Schedule',
  'Rental Income Statement',
  'Property Tax Bill',
  '1031 Exchange Docs',
  'Mortgage Statement',
  'Invoice / Receipt',
  'Contract / Agreement',
  'Corporate Filing',
  'Entity Structure / Operating Agreement',
  'Payroll Record',
  'Other',
] as const;

export type DocumentCategory = typeof DOCUMENT_CATEGORIES[number];

// Tax year options — CPA clients often need historical years for amended returns,
// carryforwards, and multi-year engagements
export function getTaxYearOptions(): string[] {
  const current = new Date().getFullYear();
  const years: number[] = [];
  for (let y = current + 1; y >= 2018; y--) {
    years.push(y);
  }
  return years.map(String);
}

// Role hierarchy helper
export function isStaffOrAdmin(user: User): boolean {
  return user.role === 'staff' || user.role === 'admin';
}

export function isAdmin(user: User): boolean {
  return user.role === 'admin';
}
