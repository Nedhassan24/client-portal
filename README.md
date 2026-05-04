# Client Portal

A full-stack document management portal for CPA firms with AI-powered document summarization, per-document RAG chatbot, comprehensive security, and audit logging.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Security Features](#security-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Setup and Installation](#setup-and-installation)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [How It Works](#how-it-works)
- [Assumptions](#assumptions)

---

## Overview

The Client Portal allows clients to securely upload financial documents (tax forms, bank statements, financial statements, etc.) with structured intake metadata (tax year, category, notes) and interact with them through AI. Staff members can view all client documents, generate structured summaries, use the chatbot to query document contents, and review a complete audit trail.

---

## Features

- **User Authentication** — JWT-based login and registration with 3-tier role-based access control (client / staff / admin). Password strength enforcement, rate-limited auth endpoints.
- **Admin User Management** — Admin-only panel to manage all users: change roles (client ↔ staff ↔ admin), activate/deactivate accounts. Self-registration is client-only; role elevation requires admin approval.
- **Admin AI Configuration** — Admin panel includes an AI Configuration tab to set the active provider (OpenAI or Anthropic), enter API keys, and select models — all at runtime without restarting the server. Changes persist to `.env` and take effect immediately.
- **Client Intake Form** — Modal with drag-and-drop file upload, tax year selector, document category (W-2, 1099, K-1, Bank Statement, etc.), and notes field.
- **Automatic Indexing** — On upload, documents are text-extracted, chunked, and embedded using a local Sentence Transformers model (`all-MiniLM-L6-v2`) — no API key needed. Chunks are stored in ChromaDB for retrieval.
- **AI Document Summarization (Staff Only)** — Staff can generate structured summaries using OpenAI or Anthropic (document type, key information, financial figures, dates, entities, action items). Clients can view summaries once generated.
- **Per-Document RAG Chatbot** — Users click "Chat" on a specific document to open an isolated Q&A panel. The chatbot queries ChromaDB for relevant chunks scoped to that document, then sends context to the configured AI provider for an answer with source citations.
- **Multi-Provider AI** — Supports both OpenAI and Anthropic models. Switch providers and models at runtime via Admin Panel — no server restart needed.
- **Staff/Admin Dashboard** — Staff and admins see all documents across all clients with client attribution.
- **Client Dashboard** — Clients see only their own documents (user isolation enforced at DB and vector store level).
- **Audit Trail** — Staff/admin-only view of all system activity (logins, uploads, downloads, chat, summarization, admin actions) with filtering and pagination.
- **Category Filtering** — Filter documents by category with pill-style filter buttons.

---

## Security Features

These security measures are **implemented in the code**, not just described:

| Feature | Implementation |
|---------|---------------|
| **Encryption at rest** | Files encrypted with Fernet (AES-128-CBC + HMAC-SHA256) before storage. Decrypted on-the-fly for download/summarization. |
| **Password strength** | Pydantic validator enforces: 8+ chars, 1 uppercase, 1 digit, 1 special character |
| **Rate limiting** | `slowapi` limits on auth (5/min) and upload (20/min) endpoints |
| **Security headers** | Middleware adds X-Content-Type-Options, X-Frame-Options, HSTS, Referrer-Policy, Permissions-Policy, Cache-Control: no-store |
| **File validation** | Extension allowlist, MIME type checking, filename sanitization, 50 MB max size |
| **Audit logging** | Immutable `audit_log` table recording every sensitive action with user, IP, timestamp, and details |
| **CORS lockdown** | Restricted to specific frontend origins (not `*`) |
| **Input sanitization** | Path traversal prevention on filenames via regex sanitization |
| **JWT with expiry** | Tokens expire after 24 hours; invalid/expired tokens rejected |
| **bcrypt passwords** | Passwords hashed with bcrypt; plaintext never stored |

---

## Architecture

```
Frontend (React + Vite)
    |
    |-- REST API calls (proxied via Vite dev server)
    v
Backend (FastAPI + Python)
    |
    |-- SQLAlchemy ORM          --> SQLite (users, documents, audit_log)
    |-- ChromaDB                --> SQLite-backed vector store (document embeddings)
    |-- Sentence Transformers   --> Local embeddings (all-MiniLM-L6-v2, no API key)
    |-- OpenAI / Anthropic API  --> Summarization, Chat completions (configurable)
    |-- Fernet                  --> AES encryption at rest for uploaded files
```

---

## Tech Stack

### Backend

| Component         | Technology                          |
|-------------------|-------------------------------------|
| Framework         | FastAPI                             |
| Database          | SQLite via SQLAlchemy               |
| Vector Store      | ChromaDB (SQLite-backed persistence)|
| LLM               | OpenAI GPT-4.1 or Anthropic Claude (configurable) |
| Embeddings        | Sentence Transformers all-MiniLM-L6-v2 (local)    |
| Authentication    | JWT (python-jose) + bcrypt          |
| Encryption        | Fernet (cryptography library)       |
| Rate Limiting     | slowapi                             |
| Configuration     | Pydantic Settings (.env)            |

### Frontend

| Component         | Technology                          |
|-------------------|-------------------------------------|
| Framework         | React 19 + TypeScript               |
| Build Tool        | Vite                                |
| Styling           | Tailwind CSS v4                     |
| Animations        | Motion (Framer Motion)              |
| Icons             | Lucide React                        |
| Date Formatting   | date-fns                            |

---

## Project Structure

```
client-portal/
│
├── backend/
│   ├── main.py                     # Thin entry point (creates app via factory)
│   ├── requirements.txt            # Python dependencies
│   ├── Dockerfile                  # Python 3.11 + CPU-only PyTorch
│   ├── .env.example                # Environment variable template
│   ├── .dockerignore               # Excludes runtime data from Docker builds
│   ├── .gitignore                  # Python-specific ignores
│   │
│   └── app/                        # Application package
│       ├── __init__.py             # App factory (FastAPI creation, middleware, routes)
│       ├── config.py               # Pydantic Settings configuration
│       ├── database.py             # SQLAlchemy engine, session, Base, auto-migration
│       │
│       ├── models/                 # SQLAlchemy ORM models
│       │   ├── __init__.py
│       │   ├── firm.py             # Firm model (multi-tenancy: id, name, slug)
│       │   ├── user.py             # User model (id, email, password, role, name, is_active, firm_id)
│       │   ├── document.py         # Document model (metadata, intake fields, encryption flag, firm_id)
│       │   └── audit_log.py        # AuditLog model (immutable compliance trail, firm_id)
│       │
│       ├── schemas/                # Pydantic request/response schemas
│       │   ├── __init__.py
│       │   ├── auth.py             # UserLogin, UserRegister (with validators)
│       │   ├── document.py         # ChatRequest, DocumentSummaryData, KeyInfoItem
│       │   └── admin.py            # UserRoleUpdate, UserStatusUpdate, UserOut
│       │
│       ├── services/               # Business logic (reusable, testable)
│       │   ├── __init__.py
│       │   ├── auth.py             # Password hashing, JWT, get_current_user, require_role() RBAC
│       │   ├── encryption.py       # Fernet encrypt/decrypt at rest
│       │   ├── file_validation.py  # Extension allowlist, MIME check, sanitization
│       │   ├── text_extraction.py  # PDF, DOCX, TXT/CSV text extraction
│       │   ├── ai_client.py        # Unified AI client (OpenAI + Anthropic routing)
│       │   ├── embedding.py        # Chunking, local Sentence Transformer embeddings, ChromaDB
│       │   ├── summarization.py    # AI structured output summarization (multi-provider)
│       │   ├── rag.py              # RAG: query ChromaDB + chat with context
│       │   └── audit.py            # Audit log writer
│       │
│       ├── routes/                 # API endpoint handlers (thin controllers)
│       │   ├── __init__.py         # Router aggregation
│       │   ├── auth.py             # POST /api/auth/register, /api/auth/login
│       │   ├── documents.py        # GET/POST /api/documents/*, summarize, download
│       │   ├── chat.py             # POST /api/chat (RAG chatbot)
│       │   ├── audit.py            # GET /api/audit-log (staff/admin only)
│       │   └── admin.py            # GET/PATCH /api/admin/users/* (admin only)
│       │
│       └── middleware/             # Custom middleware
│           ├── __init__.py
│           └── security.py         # Security headers (HSTS, X-Frame-Options, etc.)
│
├── frontend/
│   ├── index.html                  # HTML entry point
│   ├── package.json                # Node.js dependencies
│   ├── vite.config.ts              # Vite configuration with API proxy
│   ├── tsconfig.json               # TypeScript configuration
│   ├── Dockerfile                  # Node 20 dev server
│   ├── .dockerignore               # Excludes node_modules from Docker builds
│   ├── .gitignore                  # Node-specific ignores
│   ├── public/
│   │   └── favicon.svg             # App icon
│   └── src/
│       ├── main.tsx                # React entry point
│       ├── App.tsx                 # Root component with auth routing
│       ├── types.ts                # TypeScript interfaces + constants
│       ├── index.css               # Global styles (Tailwind)
│       ├── components/
│       │   ├── AuthForm.tsx        # Login and registration form (client-only signup)
│       │   ├── Dashboard.tsx       # Main dashboard with document table + filters
│       │   ├── UploadModal.tsx     # Client intake form (file + metadata)
│       │   ├── ChatPanel.tsx       # Per-document RAG chat panel
│       │   ├── AuditLog.tsx        # Staff/admin audit trail viewer
│       │   └── AdminPanel.tsx      # Admin-only user management panel
│       └── lib/
│           └── api.ts              # API client (fetch wrapper)
│
├── samples/                        # Sample PDFs for testing
├── docker-compose.yml              # Docker Compose for backend + frontend
├── SUBMISSION.md                   # Written deliverable (architecture, security, rollout)
├── README.md                       # This file — setup instructions + documentation
└── .gitignore                      # Root-level ignores
```

---

## Setup and Installation

### Prerequisites

- Python 3.11 or later
- Node.js 18 or later
- An OpenAI or Anthropic API key (optional — can be configured later via Admin Panel; the portal runs without it, but AI features will be disabled)

### Backend

1. Navigate to the backend directory:

   ```bash
   cd backend
   ```

2. Create a virtual environment and install dependencies:

   ```bash
   python -m venv venv
   source venv/bin/activate    # macOS/Linux
   # venv\Scripts\activate     # Windows
   pip install -r requirements.txt
   ```

   Or, if using **uv**:
   ```bash
   uv sync
   ```

3. Copy the environment template and configure:

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and set at minimum:
   - `SECRET_KEY` — a random secret for JWT signing
   - `ENCRYPTION_KEY` — generate with: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
   - `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` — for AI features (optional; can also be configured later via Admin Panel → AI Configuration)

4. Start the backend server:

   ```bash
   uvicorn main:app --reload --port 8000
   ```

   The API will be available at `http://localhost:8000`. The SQLite database, ChromaDB store, and audit_log table are created automatically on first run.

### Frontend

1. Navigate to the frontend directory and install dependencies:

   ```bash
   cd frontend
   npm install
   ```

2. Start the development server:

   ```bash
   npm run dev
   ```

   The frontend will be available at `http://localhost:3000` and proxies API requests to the backend on port 8000.

### Quick Start (Both)

In two terminal windows:

```bash
# Terminal 1 — Backend
cd backend && source venv/bin/activate && uvicorn main:app --reload --port 8000

# Terminal 2 — Frontend
cd frontend && npm run dev
```

Then open `http://localhost:3000` in your browser.

## Configuration

All backend configuration is managed through environment variables or a `.env` file in the `backend/` directory. See `.env.example` for the full list.

| Variable               | Default                                  | Description                                  |
|------------------------|------------------------------------------|----------------------------------------------|
| AI_PROVIDER            | openai                                   | Active AI provider: `openai` or `anthropic` (changeable via Admin Panel) |
| OPENAI_API_KEY         | (none)                                   | Your OpenAI API key (optional, configurable via Admin Panel) |
| OPENAI_MODEL           | gpt-4.1                                  | OpenAI model for summarization and chat      |
| ANTHROPIC_API_KEY      | (none)                                   | Your Anthropic API key (optional, configurable via Admin Panel) |
| ANTHROPIC_MODEL        | claude-sonnet-4-20250514                 | Anthropic model for summarization and chat   |
| EMBEDDING_MODEL        | all-MiniLM-L6-v2                         | Local Sentence Transformers model for embeddings (no API key needed) |
| SECRET_KEY             | (default, change in prod)                | JWT signing secret                           |
| ENCRYPTION_KEY         | (auto-generated if empty)                | Fernet key for file encryption at rest       |
| DATABASE_URL           | sqlite:///./database.sqlite              | SQLAlchemy database URL                      |
| CHROMA_PERSIST_DIR     | ./chroma_db                              | ChromaDB SQLite persistence directory        |
| CHUNK_SIZE             | 1000                                     | Characters per text chunk for embedding      |
| CHUNK_OVERLAP          | 200                                      | Overlap between consecutive chunks           |
| CORS_ORIGINS           | ["http://localhost:3000", ...]           | Allowed frontend origins                     |
| MAX_FILE_SIZE_MB       | 50                                       | Maximum upload file size                     |
| RATE_LIMIT_AUTH        | 5/minute                                 | Rate limit for login/register                |
| RATE_LIMIT_UPLOAD      | 20/minute                                | Rate limit for file uploads                  |
| ADMIN_EMAIL            | (empty)                                  | Auto-create admin user on first run          |
| ADMIN_PASSWORD         | (empty)                                  | Password for the seeded admin account        |
| ADMIN_NAME             | System Admin                             | Display name for the seeded admin            |

> **Note:** AI provider settings (`AI_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, models) can also be configured at runtime through the **Admin Panel → AI Configuration** tab — no need to edit `.env` manually or restart the server.

---

## API Reference

### Authentication

| Method | Endpoint              | Description                        |
|--------|-----------------------|------------------------------------|
| POST   | /api/auth/register    | Register a new user (rate-limited) |
| POST   | /api/auth/login       | Login and receive a JWT token (rate-limited) |

### Documents

| Method | Endpoint                              | Description                                 |
|--------|---------------------------------------|---------------------------------------------|
| GET    | /api/documents                        | List documents (scoped by user role)        |
| POST   | /api/documents/upload                 | Upload with intake metadata (rate-limited)  |
| POST   | /api/documents/{id}/summarize         | Generate a structured AI summary (staff only) |
| GET    | /api/documents/download/{filename}    | Download a document file (decrypted)        |

### Chat

| Method | Endpoint    | Description                                              |
|--------|-------------|----------------------------------------------------------|
| POST   | /api/chat   | Ask a question about a specific document (RAG chatbot)   |

### Audit Log (Staff/Admin only)

| Method | Endpoint       | Description                                         |
|--------|----------------|-----------------------------------------------------|
| GET    | /api/audit-log | Paginated audit trail with optional action filter   |

### Admin (Admin only)

| Method | Endpoint                          | Description                                   |
|--------|-----------------------------------|-----------------------------------------------|
| GET    | /api/admin/users                  | List all users with roles and status           |
| PATCH  | /api/admin/users/{id}/role        | Change a user's role (client/staff/admin)      |
| PATCH  | /api/admin/users/{id}/status      | Activate or deactivate a user account          |
| GET    | /api/admin/settings/ai            | Get current AI provider configuration (masked keys) |
| POST   | /api/admin/settings/ai            | Update AI provider, API keys, and models       |

---

## How It Works

### Document Upload and Indexing

1. The client clicks "Upload" and fills out the intake form (file, tax year, category, notes).
2. The backend validates the file (extension, MIME type, size), sanitizes the filename.
3. Text is extracted from the file using pypdf (for PDFs), python-docx (for DOCX), or direct read (for TXT/CSV).
4. The extracted text is split into overlapping chunks (default: 1000 chars with 200-char overlap).
5. Each chunk is embedded locally using Sentence Transformers (`all-MiniLM-L6-v2`) — no API key needed.
6. Chunks, embeddings, and metadata are stored in ChromaDB with the document ID and user ID.
7. The file is encrypted at rest using Fernet (if ENCRYPTION_KEY is configured).
8. The document status is updated to "indexed".
9. The upload action is recorded in the audit log.

### Document Summarization (Staff Only)

1. A staff member clicks "Summarize" on a document in the dashboard.
2. The backend verifies staff role, then decrypts the file (if encrypted) to a temp file.
3. The file is sent to the configured AI provider (OpenAI or Anthropic) with a `DocumentSummaryData` Pydantic model for structured output. PII redactions can be added in production
4. The AI returns a validated structured summary including document type, key information, financial figures, dates, entities, and action items.
5. The summary is stored as JSON in the SQLite database and displayed inline in the dashboard.
6. Both staff and clients can view existing summaries; only staff can generate new ones.
7. The action is logged in the audit trail.

### RAG Chatbot

1. The user clicks "Chat" on a specific document, opening an isolated chat panel.
2. When a message is sent, the backend embeds the question locally using Sentence Transformers.
3. ChromaDB is queried for the top 5 most relevant chunks, filtered by document ID and user ID.
4. The retrieved chunks are assembled into a context string and sent to the configured AI provider (OpenAI or Anthropic) along with the user's question.
5. The response is returned to the frontend with source document citations.
6. The chat action is logged in the audit trail.

---

## Graceful Degradation

The portal is designed to work **with or without an AI provider API key**:

| Feature | With API Key Configured | Without API Key |
|---------|------------------------|-----------------|
| Register / Login | ✅ | ✅ |
| Upload documents | ✅ (with embedding + indexing) | ✅ (with embedding + indexing — local model) |
| View / filter documents | ✅ | ✅ |
| Download documents | ✅ | ✅ |
| Document Embedding | ✅ (local, always works) | ✅ (local, always works) |
| AI Summarization | ✅ | ❌ (button disabled, banner shown) |
| RAG Chat | ✅ | ❌ (button disabled, banner shown) |
| Audit Trail | ✅ | ✅ |
| Admin Panel | ✅ | ✅ (can configure API key here) |

The backend health endpoint (`GET /api/health`) returns feature availability flags, and the frontend automatically detects and disables AI buttons with a clear warning banner when AI features are unavailable. Admins see a clickable link to configure the AI provider directly from the warning banner.

**Encryption** is always on — if no `ENCRYPTION_KEY` is set in `.env`, the backend auto-generates a temporary key and logs a warning. Set a persistent key for production use.

---

## Assumptions

1. SQLite is acceptable for the prototype; production would use PostgreSQL.
2. File storage on local disk is acceptable; production would use S3 with SSE-KMS.
3. Self-registration creates client accounts only; staff/admin roles require admin approval.
4. OpenAI's DPA is assumed sufficient; production needs legal review for §7216.
5. Single-tenant architecture (one CPA firm).
6. No email notifications in the prototype.
7. Browser-only access; the UI is responsive but not a native mobile app.
8. English-only interface.
9. Encryption key stored as env var; production would use a secrets manager.