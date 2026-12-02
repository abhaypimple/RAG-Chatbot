import os
from dotenv import load_dotenv

from langchain_chroma import Chroma
from langchain_ollama import OllamaEmbeddings
from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from langchain_groq import ChatGroq

load_dotenv()

# ── Config ─────────────────────────────────────────────────────────────────────
PERSIST_DIRECTORY = "db/chroma_db"
EMBED_MODEL       = "bge-m3"

# ── Validate env vars ──────────────────────────────────────────────────────────
if not os.getenv("GROQ_API_KEY"):
    raise EnvironmentError("Missing environment variable: GROQ_API_KEY")

# ── Embedding model ────────────────────────────────────────────────────────────
print("Connecting to embedding engine...")
embedding_model = OllamaEmbeddings(model=EMBED_MODEL)

# ── Connect to existing Chroma DB ─────────────────────────────────────────────
if not os.path.exists(PERSIST_DIRECTORY):
    raise RuntimeError(
        f"Chroma DB not found at '{PERSIST_DIRECTORY}'. "
        "Run ingest.py first to create and populate the database."
    )

print(f"Connecting to Chroma DB at '{PERSIST_DIRECTORY}'...")
db = Chroma(
    persist_directory=PERSIST_DIRECTORY,
    embedding_function=embedding_model,
    collection_metadata={"hnsw:space": "cosine"},
)
print("Connected.\n")

# ── LLM ───────────────────────────────────────────────────────────────────────
model = ChatGroq(
    model_name="llama-3.3-70b-versatile",
    temperature=0.7,
)

# ── Conversation history ───────────────────────────────────────────────────────
chat_history = []

def ask_question(user_question):
    # Step 1: Rewrite question as standalone if there is prior history
    if chat_history:
        rewrite_messages = [
            SystemMessage(content=(
                "Given the chat history, rewrite the new question to be standalone "
                "and searchable. Just return the rewritten question, nothing else."
            )),
        ] + chat_history + [
            HumanMessage(content=f"New question: {user_question}")
        ]
        rewrite_result = model.invoke(rewrite_messages)
        search_question = rewrite_result.content.strip()
    else:
        search_question = user_question

    # Step 2: Retrieve relevant documents from Chroma
    retriever = db.as_retriever(search_kwargs={"k": 5})

    # Alternative: similarity score threshold (uncomment to use)
    # retriever = db.as_retriever(
    #     search_type="similarity_score_threshold",
    #     search_kwargs={
    #         "k": 5,
    #         "score_threshold": 0.3   # Only return chunks with cosine similarity >= 0.3
    #     }
    # )

    docs = retriever.invoke(search_question)

    # Step 3: Build prompt
    combined_input = f"""Based on the following documents, please answer this question: {user_question}

Documents:
{chr(10).join([f"- {doc.page_content}" for doc in docs])}

Please provide a clear, helpful answer using only the information from these documents. \
If you can't find the answer in the documents, say \
"I don't have enough information to answer that question based on the provided documents."
"""

    # Step 4: Generate answer (with full conversation history for context)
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

    # Step 5: Save to conversation history
    chat_history.append(HumanMessage(content=user_question))
    chat_history.append(AIMessage(content=answer))

    print(f"\nAnswer: {answer}")
    return answer


# ── Chat loop ──────────────────────────────────────────────────────────────────
def start_chat():
    print("\nAsk me questions about your documents! Type 'quit' to exit.")

    while True:
        question = input("\nYour question: ").strip()

        if not question:
            continue

        if question.lower() == "quit":
            print("Goodbye!")
            break

        ask_question(question)


if __name__ == "__main__":
    start_chat()


# Synthetic Questions:
# 1. "What was NVIDIA's first graphics accelerator called?"
# 2. "Which company did NVIDIA acquire to enter the mobile processor market?"
# 3. "What was Microsoft's first hardware product release?"
# 4. "How much did Microsoft pay to acquire GitHub?"
# 5. "In what year did Tesla begin production of the Roadster?"
# 6. "Who succeeded Ze'ev Drori as CEO in October 2008?"
# 7. "What was the name of the autonomous spaceport drone ship that achieved the first successful sea landing?"
# 8. "What was the original name of Microsoft before it became Microsoft?"