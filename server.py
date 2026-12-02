"""
FastAPI server for the RAG Chatbot — bridges the React frontend with
the LangChain retrieval pipeline defined in 02-retrievalPipeline.py.

Requirements (add to your existing ones):
    pip install fastapi uvicorn python-multipart

Run:
    uvicorn server:app --reload --port 8000
"""

import os
from typing import Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from dotenv import load_dotenv

from langchain_chroma import Chroma
from langchain_ollama import OllamaEmbeddings
from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from langchain_groq import ChatGroq

load_dotenv()

# ── Config ────────────────────────────────────────────────────────────────────
PERSIST_DIRECTORY = "db/chroma_db"
EMBED_MODEL       = "bge-m3"

# ── Validate env ──────────────────────────────────────────────────────────────
if not os.getenv("GROQ_API_KEY"):
    raise EnvironmentError("Missing environment variable: GROQ_API_KEY")

# ── Embedding model ───────────────────────────────────────────────────────────
print("Connecting to embedding engine...")
embedding_model = OllamaEmbeddings(model=EMBED_MODEL)

# ── Chroma DB ─────────────────────────────────────────────────────────────────
if not os.path.exists(PERSIST_DIRECTORY):
    raise RuntimeError(
        f"Chroma DB not found at '{PERSIST_DIRECTORY}'. "
        "Run 01-ingestionPipeline.py first."
    )

print(f"Connecting to Chroma DB at '{PERSIST_DIRECTORY}'...")
db = Chroma(
    persist_directory=PERSIST_DIRECTORY,
    embedding_function=embedding_model,
    collection_metadata={"hnsw:space": "cosine"},
)
print("Connected.")

# ── LLM ──────────────────────────────────────────────────────────────────────
model = ChatGroq(
    model_name="llama-3.3-70b-versatile",
    temperature=0.7,
)

# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(title="RAG Chatbot API", version="1.0.0")

allowed_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# ── In-memory session store ───────────────────────────────────────────────────
# Maps session_id → list of LangChain message objects
sessions: dict[str, list] = {}

# ── Schemas ───────────────────────────────────────────────────────────────────
class ChatRequest(BaseModel):
    session_id: str
    question: str

class ChatResponse(BaseModel):
    answer: str
    sources: list[dict]
    session_id: str

class ClearRequest(BaseModel):
    session_id: str

# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    total = db._collection.count()
    return {"status": "ok", "vectors_in_db": total}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    chat_history = sessions.setdefault(req.session_id, [])

    # Step 1: Rewrite question to be standalone if history exists
    if chat_history:
        rewrite_messages = [
            SystemMessage(content=(
                "Given the chat history, rewrite the new question to be standalone "
                "and searchable. Return only the rewritten question, nothing else."
            )),
        ] + chat_history + [
            HumanMessage(content=f"New question: {req.question}")
        ]
        rewrite_result = model.invoke(rewrite_messages)
        search_question = rewrite_result.content.strip()
    else:
        search_question = req.question

    # Step 2: Retrieve relevant documents
    retriever = db.as_retriever(search_kwargs={"k": 5})
    docs = retriever.invoke(search_question)

    # Step 3: Build sources metadata for the frontend
    sources = []
    for doc in docs:
        sources.append({
            "doc_name":    doc.metadata.get("doc_name", "unknown"),
            "chunk_index": doc.metadata.get("chunk_index", 0),
            "total_chunks":doc.metadata.get("total_chunks", 0),
            "chunk_size":  doc.metadata.get("chunk_size", len(doc.page_content)),
            "preview":     doc.page_content[:200],
        })

    # Step 4: Build prompt
    combined_input = (
        f"Based on the following documents, please answer this question: {req.question}\n\n"
        f"Documents:\n"
        + "\n".join([f"- {doc.page_content}" for doc in docs])
        + "\n\nProvide a clear, helpful answer using only the information from these documents. "
        "If you can't find the answer, say "
        "\"I don't have enough information to answer that question based on the provided documents.\""
    )

    # Step 5: Generate answer
    messages = [
        SystemMessage(content=(
            "You are a helpful assistant that answers questions based on "
            "provided documents and conversation history."
        )),
    ] + chat_history + [
        HumanMessage(content=combined_input)
    ]

    result = model.invoke(messages)
    answer = result.content

    # Step 6: Persist history
    chat_history.append(HumanMessage(content=req.question))
    chat_history.append(AIMessage(content=answer))

    return ChatResponse(answer=answer, sources=sources, session_id=req.session_id)


@app.post("/clear")
def clear_history(req: ClearRequest):
    sessions.pop(req.session_id, None)
    return {"status": "cleared", "session_id": req.session_id}


@app.get("/sessions/{session_id}/history")
def get_history(session_id: str):
    history = sessions.get(session_id, [])
    messages = []
    for msg in history:
        if isinstance(msg, HumanMessage):
            messages.append({"role": "user", "content": msg.content})
        elif isinstance(msg, AIMessage):
            messages.append({"role": "assistant", "content": msg.content})
    return {"session_id": session_id, "messages": messages}
