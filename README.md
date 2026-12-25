# AI Research Assistant (RAG Platform)

A minimal, easy-to-read full-stack **Retrieval-Augmented Generation (RAG)** platform built with **React.js, FastAPI, Python, LangChain, FAISS, Hugging Face Embeddings, and Groq API**.

## Features

- **LangChain + Groq API** — Context-grounded Q&A powered by `ChatGroq` (defaults to `openai/gpt-oss-120b` on Groq's free tier; configurable via `GROQ_MODEL`, e.g., to Llama 3 models on Enterprise accounts).
- **Custom Document Chunking** — Overlapping word-based chunker supporting `.pdf`, `.txt`, and `.md` with PDF page tracking.
- **Hugging Face Embeddings + FAISS** — Embeds chunks locally with the Hugging Face `sentence-transformers/all-MiniLM-L6-v2` model via `FastEmbedEmbeddings` (ONNX, free, no API billing/token needed, Vercel-friendly) and indexes them in **FAISS** with L2-normalized cosine relevance scoring.
- **Relevance-Based Retrieval** — Uses `similarity_search_with_relevance_scores` with configurable threshold filtering (`MIN_RELEVANCE_SCORE`).
- **Async Streaming & Source Citations** — Python async generators stream Server-Sent Events (SSE) with real-time tokens and clickable `[Source N]` citations tracing answers back to retrieved chunks.

## Minimal Project Structure

```text
ResearchAssistant/
├── backend/
│   ├── main.py              # FastAPI endpoints & SSE streaming response
│   ├── rag.py               # Chunking, HF embeddings, FAISS store, Groq async generator
│   └── requirements.txt     # Minimal Python dependencies
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js       # Dev proxy /api → localhost:8000
│   └── src/
│       ├── main.jsx
│       ├── App.jsx          # Upload, doc list, streaming chat, source citations
│       └── index.css
├── vercel.json              # Vercel Services config (Vite + FastAPI in one deploy)
├── .env.example
└── README.md
```

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Status, active models, and API key configuration flags |
| `GET` | `/api/documents` | List indexed documents |
| `POST` | `/api/upload` | Upload, chunk, embed, and index `.pdf`, `.txt`, or `.md` |
| `DELETE` | `/api/documents/{id}` | Remove a document from FAISS and memory |
| `POST` | `/api/query` | Retrieve relevant chunks & stream LLM answer via SSE |

## Local Development

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and add your Groq API key:

```env
GROQ_API_KEY=gsk_...
```

### 2. Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate      # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Deploying on Vercel

This repo uses `vercel.json` **Services** to deploy both the React/Vite frontend and the FastAPI backend as a single Vercel project.

Set this **Environment Variable** in your Vercel Project Settings:
- `GROQ_API_KEY` — from https://console.groq.com/keys

> **Note:** Embeddings (`sentence-transformers/all-MiniLM-L6-v2`) run locally via ONNX (`fastembed`), so no Hugging Face billing or paid inference token is required. Uploaded document chunks are also synced in browser `localStorage` and indexed into FAISS on demand when querying, so the app works reliably across Vercel serverless cold starts and multiple instances without an external database.
