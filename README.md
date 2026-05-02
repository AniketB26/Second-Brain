# 🧠 Second Brain — Personal Knowledge Retrieval System

A full-stack RAG (Retrieval-Augmented Generation) application that lets you upload personal documents and query them using natural language. Powered by vector embeddings and LLMs for accurate, context-aware answers.

![Tech Stack](https://img.shields.io/badge/React-Vite-blue) ![Node.js](https://img.shields.io/badge/Node.js-Express-green) ![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-brightgreen) ![LLM](https://img.shields.io/badge/LLM-Groq%20%7C%20OpenAI-purple)

---

## ✨ Features

- **Document Upload & Processing** — PDF, TXT, Markdown, CSV with automatic text extraction and chunking
- **Vector Embeddings** — OpenAI or HuggingFace embedding models with local FAISS-compatible vector store
- **RAG Query Pipeline** — Natural language queries with context-aware answers strictly from your data
- **Streaming Responses** — Real-time typing effect like ChatGPT using Server-Sent Events
- **Source Citations** — Every answer shows which document chunks were used
- **Multi-User Isolation** — Each user has their own document space and vector index
- **Conversation History** — Full chat history with conversation management
- **JWT + Google OAuth** — Secure authentication with multiple options
- **Configurable LLM** — Switch between Groq Llama 3.3 70B and OpenAI GPT

---

## 🏗️ Architecture

```
User Query → Embedding → Vector Search (FAISS) → Top-K Chunks → LLM (Groq/OpenAI) → Answer
```

```
Frontend (React + Vite)  ←→  Backend (Express.js)  ←→  MongoDB Atlas
                                    ↕
                              Vector Store (Local FAISS-compatible)
                                    ↕
                              LLM API (Groq / OpenAI)
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- MongoDB Atlas account (free tier works)
- API key for Groq or OpenAI

### 1. Clone & Setup Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your credentials
npm install
npm run dev
```

### 2. Setup Frontend

```bash
cd frontend
npm install
npm run dev
```

### 3. Configure Environment

Edit `backend/.env` with your credentials:

| Variable | Description |
|----------|-------------|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Random secret for JWT signing |
| `LLM_PROVIDER` | `groq` or `openai` |
| `GROQ_API_KEY` | Groq API key (if using Groq) |
| `OPENAI_API_KEY` | OpenAI API key (for embeddings + optional LLM) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (optional) |

---

## 📁 Project Structure

```
second-brain/
├── backend/
│   ├── config/          # DB connection, Passport OAuth
│   ├── controllers/     # Auth, Document, Query controllers
│   ├── middleware/       # JWT auth, file upload (Multer)
│   ├── models/          # User, Document, Conversation schemas
│   ├── routes/          # API route definitions
│   ├── services/        # Core services:
│   │   ├── chunkingService.js      # Text splitting with overlap
│   │   ├── embeddingService.js     # OpenAI/HuggingFace embeddings
│   │   ├── fileProcessingService.js # PDF/TXT/CSV extraction
│   │   ├── llmService.js           # Groq/OpenAI with streaming
│   │   └── vectorStoreService.js   # FAISS-compatible vector search
│   ├── server.js        # Express app entry point
│   └── .env.example     # Environment template
├── frontend/
│   └── src/
│       ├── components/  # ChatPanel, Sidebar
│       ├── context/     # AuthContext
│       ├── pages/       # Login, Register, Dashboard
│       ├── services/    # API client with SSE streaming
│       └── index.css    # Complete design system
└── README.md
```

---

## 🔌 API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | JWT login |
| POST | `/api/auth/google/token` | Google OAuth |
| GET | `/api/auth/me` | Current user profile |

### Documents
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/documents/upload` | Upload files (max 5) |
| GET | `/api/documents` | List all documents |
| DELETE | `/api/documents/:id` | Delete document + embeddings |

### Query
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/query` | RAG query (streaming SSE) |
| GET | `/api/query/conversations` | List conversations |
| GET | `/api/query/conversations/:id` | Get conversation |
| DELETE | `/api/query/conversations/:id` | Delete conversation |

---

## ⚙️ Configuration

### Switching LLM Provider

In `backend/.env`:
```env
# Use Groq (fast, free tier available)
LLM_PROVIDER=groq
GROQ_API_KEY=gsk_...

# Or use OpenAI
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

### RAG Tuning

```env
CHUNK_SIZE=1500       # Characters per chunk
CHUNK_OVERLAP=200     # Overlap between chunks
TOP_K_RESULTS=5       # Number of chunks to retrieve
```

---

## 🔐 Security

- JWT authentication with httpOnly cookie support
- Helmet.js security headers
- Rate limiting (auth: 20/15min, queries: 20/min)
- File type validation and size limits (20MB)
- Input sanitization
- Per-user data isolation

---

## 📜 License

MIT
