# 🔬 ResearchAI — AI RAG Platform

A full-stack **Retrieval-Augmented Generation** platform built with **FastAPI**, **React**, and **TypeScript** — featuring hybrid retrieval, real-time LLM streaming, and multi-provider support.

[![Live Demo](https://img.shields.io/badge/Live-Demo-667eea?style=for-the-badge)](https://research-ai-app.vercel.app)

---

## Architecture

```
┌──────────────────────────────────────────────────────┐
│                   React + TypeScript                  │
│  ┌──────────┐  ┌────────────┐  ┌──────────────────┐ │
│  │  Upload   │  │  Chat UI   │  │  ReadableStream  │ │
│  │  Panel    │  │  Panel     │  │  Consumer        │ │
│  └──────────┘  └────────────┘  └──────────────────┘ │
└────────────────────────┬─────────────────────────────┘
                         │ SSE (Server-Sent Events)
┌────────────────────────▼─────────────────────────────┐
│                   FastAPI Backend                      │
│  ┌──────────────────────────────────────────────────┐ │
│  │              9 REST API Endpoints                 │ │
│  └──────────────────────────────────────────────────┘ │
│  ┌──────────┐  ┌───────────┐  ┌──────────────────┐  │
│  │ ChromaDB │  │   BM25    │  │  Hybrid Retriever│  │
│  │ (Dense)  │  │ (Sparse)  │  │  SHA-256 Dedup   │  │
│  │ 15 hits  │  │ 15 hits   │  │  → Top 5         │  │
│  └──────────┘  └───────────┘  └──────────────────┘  │
│  ┌──────────────────────────────────────────────────┐ │
│  │  LLM Providers: OpenAI │ Gemini │ Anthropic      │ │
│  └──────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

## Key Features

- **Hybrid Retrieval Pipeline** — 300-word chunking → 15 dense (ChromaDB) + 15 sparse (BM25) → SHA-256 deduplication → top 5 results
- **Real-time Streaming** — Token-level SSE streaming via TypeScript `ReadableStream`
- **Multi-Provider LLM** — OpenAI GPT-4o-mini, Google Gemini 2.0 Flash, Anthropic Claude Sonnet
- **Citation-Backed Answers** — Every response includes scored source citations
- **PDF & Text Support** — Upload `.pdf`, `.txt`, `.md` documents

## Tech Stack

| Layer     | Technology                          |
| --------- | ----------------------------------- |
| Frontend  | React 19, TypeScript, Vite          |
| Backend   | FastAPI, Python 3.12                |
| Retrieval | ChromaDB (dense), BM25 (sparse)    |
| Embedding | sentence-transformers (MiniLM-L6)   |
| LLMs      | OpenAI, Google Gemini, Anthropic    |
| Deploy    | Vercel (frontend), Render (backend) |

## API Endpoints

| #   | Method   | Endpoint              | Description                |
| --- | -------- | --------------------- | -------------------------- |
| 1   | `POST`   | `/api/upload`         | Upload & chunk a document  |
| 2   | `GET`    | `/api/documents`      | List all documents         |
| 3   | `DELETE` | `/api/documents/{id}` | Delete a document          |
| 4   | `POST`   | `/api/query`          | Query with SSE streaming   |
| 5   | `GET`    | `/api/chunks/{id}`    | Get chunks for a document  |
| 6   | `GET`    | `/api/providers`      | List available LLM providers |
| 7   | `POST`   | `/api/provider`       | Set active LLM provider    |
| 8   | `GET`    | `/api/stats`          | Retrieval stats            |
| 9   | `GET`    | `/api/health`         | Health check               |

## Quick Start

### Backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # add your API keys
uvicorn main:app --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

## Environment Variables

```env
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=AI...
ANTHROPIC_API_KEY=sk-ant-...
```

At least one provider key is required.

## License

MIT
