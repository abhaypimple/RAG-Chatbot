# RAG Chatbot

A Retrieval-Augmented Generation chatbot that answers questions from a local document set (`.txt` files) using semantic search and an LLM, with a FastAPI backend and a React chat UI.

## Features

- **Document ingestion pipeline** — loads `.txt` files, splits them into overlapping chunks, embeds them, and stores them in a persistent Chroma vector store
- **Conversational retrieval** — rewrites follow-up questions into standalone queries using chat history, retrieves top-k relevant chunks, and generates grounded answers
- **Source attribution** — every answer returns the source documents and chunk indices used to generate it
- **FastAPI backend** — session-based chat history, health check, and clear-history endpoints
- **React frontend** — chat interface with expandable source citations, connection status, and suggested questions
- **CLI mode** — a terminal-based chat loop for testing the retrieval pipeline without the UI
- **Standalone core** — the whole RAG pipeline (ingest + chat) runs from just two files, no frontend or web server required

## Architecture

```
docs/*.txt
    │
    ▼
01-ingestionPipeline.py   (load → chunk → embed → store in Chroma)
    │
    ▼
db/chroma_db/             (persistent vector store)
    │
    ▼
server.py (FastAPI)  ◄──►  ChatApp.jsx (React)
    │
    ▼
02-retrievalPipeline.py logic (rewrite → retrieve → generate) / CLI chat
```

## Tech Stack

| Layer | Technology |
|---|---|
| Vector store | Chroma |
| Embeddings | HuggingFace Inference API (`BAAI/bge-m3`) for ingestion, Ollama (`bge-m3`) for retrieval/serving |
| LLM | Groq — `llama-3.3-70b-versatile` |
| Orchestration | LangChain |
| Backend | FastAPI |
| Frontend | React (Vite) |

> **Note:** Ingestion uses the HuggingFace embedding endpoint while retrieval/serving uses a local Ollama embedding model. Make sure both point to the same model (`bge-m3`) so vector spaces match — see [Known Issues](#known-issues).

## Project Structure

```
.
├── 01-ingestionPipeline.py     # Loads, chunks, embeds and stores documents
├── 02-retrievalPipeline.py     # CLI chat loop against the vector store
├── server.py                   # FastAPI backend for the web UI
├── ChatApp.jsx                 # React chat component
├── main.jsx                    # React app entry point
├── requirements.txt            # Python dependencies
├── docs/                       # Your source .txt documents (create this)
└── db/chroma_db/               # Generated vector store (created by ingestion)
```

## Using Just the Core Pipeline (No Frontend / No Server)

The RAG functionality is fully self-contained in two files — `01-ingestionPipeline.py` and `02-retrievalPipeline.py`. You don't need `server.py`, `ChatApp.jsx`, `main.jsx`, Node.js, or npm at all if you just want to chat with your documents from the terminal.

**What you need:**
- Only these two files, plus `requirements.txt` and a `docs/` folder of `.txt` files
- Python + the dependencies in `requirements.txt`
- Ollama running locally (for embeddings) and a Groq API key (for the LLM) — see [Prerequisites](#prerequisites)

**Steps:**

```bash
pip install -r requirements.txt

# .env file with GROQ_API_KEY and HUGGINGFACEHUB_API_TOKEN
mkdir docs
cp your_files/*.txt docs/

python 01-ingestionPipeline.py    # builds db/chroma_db/
python 02-retrievalPipeline.py    # starts an interactive terminal chat
```

That's it — `02-retrievalPipeline.py` gives you the same retrieval, question-rewriting, and conversation-history behavior as the web app, just printed to your terminal instead of rendered in a chat UI. This is the fastest way to test a new document set or debug retrieval quality without standing up FastAPI or React at all.

## Prerequisites

- Python 3.10+
- Node.js 18+
- [Ollama](https://ollama.com) installed locally with the `bge-m3` model pulled:
  ```bash
  ollama pull bge-m3
  ```
- A [Groq API key](https://console.groq.com)
- A [HuggingFace API token](https://huggingface.co/settings/tokens) with Inference API access

## Setup

### 1. Clone and install Python dependencies

```bash
git clone <your-repo-url>
cd <your-repo-name>
pip install -r requirements.txt
pip install fastapi uvicorn python-multipart
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
HUGGINGFACEHUB_API_TOKEN=your_huggingface_token
GROQ_API_KEY=your_groq_api_key
```

### 3. Add your documents

Create a `docs/` folder and add your `.txt` files:

```bash
mkdir docs
cp your_files/*.txt docs/
```

### 4. Run ingestion

Builds the Chroma vector store from your documents:

```bash
python 01-ingestionPipeline.py
```

This will chunk your documents, embed them in batches, and validate the resulting store (vector count and chunk size stats).

### 5. Start the backend

```bash
uvicorn server:app --reload --port 8000
```

Verify it's running:

```bash
curl http://localhost:8000/health
```

### 6. Start the frontend

```bash
npm install
npm run dev
```

Open the printed local URL in your browser. The app expects the API at `http://localhost:8000` (see `API_BASE` in `ChatApp.jsx`).

### Alternative: CLI chat (no frontend needed)

```bash
python 02-retrievalPipeline.py
```

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Returns server status and total vectors indexed |
| `POST` | `/chat` | Send `{ session_id, question }`, returns `{ answer, sources, session_id }` |
| `POST` | `/clear` | Clear a session's chat history — `{ session_id }` |
| `GET` | `/sessions/{session_id}/history` | Retrieve a session's message history |

## Sample Questions

The default document set (Google, Microsoft, Nvidia, SpaceX, Tesla) supports questions like:

- What was NVIDIA's first graphics accelerator called?
- Which company did NVIDIA acquire to enter the mobile processor market?
- How much did Microsoft pay to acquire GitHub?
- In what year did Tesla begin production of the Roadster?
- What was the name of the drone ship that achieved the first successful sea landing?



