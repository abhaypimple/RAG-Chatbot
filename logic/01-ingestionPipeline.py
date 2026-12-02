import os
import time
import shutil
from collections import defaultdict
from tqdm import tqdm
from langchain_community.document_loaders import TextLoader, DirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEndpointEmbeddings
from langchain_chroma import Chroma

from dotenv import load_dotenv

load_dotenv()

DOCS_PATH = "docs"
PERSIST_DIRECTORY = "db/chroma_db"
EMBED_MODEL = "BAAI/bge-m3"
BATCH_SIZE = 50


def loadDocuments(docs_path="docs"):
    print(f"Loading Documents From '{docs_path}'...")

    if not os.path.exists(docs_path):
        raise FileNotFoundError(
            f"The directory '{docs_path}' does not exist. "
            "Please create it and add your company files."
        )

    loader = DirectoryLoader(
        path=docs_path,
        glob="*.txt",
        loader_cls=TextLoader
    )
    documents = loader.load()

    if len(documents) == 0:
        raise FileNotFoundError(
            f"No .txt files found in '{docs_path}'. "
            "Please add your company documents."
        )

    print(f"Loaded {len(documents)} document(s).")
    return documents


def splitDocuments(documents, chunk_overlap=100):
    print("Splitting documents into chunks...")

    textSplitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=chunk_overlap,
        length_function=len,
        separators=["\n\n", "\n", ". ", " ", ""],   # sentence-aware splitting
        is_separator_regex=False,
    )
    chunks = textSplitter.split_documents(documents)

    # enrich every chunk with useful metadata
    by_source = defaultdict(list)
    for chunk in chunks:
        by_source[chunk.metadata["source"]].append(chunk)

    enriched = []
    for source, source_chunks in by_source.items():
        total = len(source_chunks)
        for i, chunk in enumerate(source_chunks):
            chunk.metadata.update({
                "chunk_index":  i,
                "total_chunks": total,
                "chunk_size":   len(chunk.page_content),
                "doc_name":     os.path.basename(source),
            })
            enriched.append(chunk)

    print(f"Total chunks created: {len(enriched)}")

    # Preview first 3 chunks
    print("\n--- Sample Chunks ---")
    for i, chunk in enumerate(enriched[:3]):
        print(f"Chunk {i+1}: len={chunk.metadata['chunk_size']} | "
              f"{chunk.metadata['doc_name']} "
              f"({chunk.metadata['chunk_index']+1}/{chunk.metadata['total_chunks']})")
        print(f"{chunk.page_content[:150].strip()!r}\n")

    return enriched


def createVectorStore(chunks, persist_directory="db/chroma_db"):
    if not chunks:
        print("Error: No chunks available to embed.")
        return None

    # Wipe old DB
    if os.path.exists(persist_directory):
        print(f"Removing old vector store at '{persist_directory}'...")
        shutil.rmtree(persist_directory)

    print("Connecting to embedding engine...")
    embeddingModel = HuggingFaceEndpointEmbeddings(
        model=EMBED_MODEL,
        huggingfacehub_api_token=os.getenv("HUGGINGFACEHUB_API_TOKEN"),
    )

    batches = [chunks[i:i + BATCH_SIZE] for i in range(0, len(chunks), BATCH_SIZE)]
    print(f"\n{len(chunks)} chunks → {len(batches)} batches of {BATCH_SIZE}")

    print("Initializing Database Storage Engine...")
    vectorStore = Chroma.from_documents(
        documents=batches[0],
        embedding=embeddingModel,
        persist_directory=persist_directory,
        collection_metadata={"hnsw:space": "cosine"}
    )

    print("\n--- Starting Live Vector Processing Pipeline ---")
    for batch in tqdm(batches[1:], desc="Embedding Chunks Live", unit="batch", leave=True):
        retries = 3
        while retries > 0:
            try:
                vectorStore.add_documents(documents=batch)
                break
            except Exception as batch_err:
                retries -= 1
                if retries == 0:
                    print(f"\n[ERROR] Core failed processing batch: {batch_err}")
                    raise batch_err
                time.sleep(3)

    print("\n--- Processing Finished Successfully ---")
    print(f"Vector store created and saved to '{persist_directory}'")
    return vectorStore


def validateStore(vectorStore):
    """
      1. COUNT — total vectors stored in Chroma. If 0, ingestion failed silently.
      2. SIZE  — avg/min/max chunk character lengths across a 20-chunk sample.
                 Warns if chunks are too large (>800) or too small (<100).
    """
    print("\n--- Post-Ingest Validation ---")

    # Step 1: vector count
    total = vectorStore._collection.count()
    print(f"  Total vectors stored : {total}")
    if total == 0:
        print("  ERROR: 0 vectors — ingestion failed silently. Check your docs/ folder.")
        return

    # Step 2: chunk size stats
    sample = vectorStore._collection.peek(min(total, 20))
    sizes  = [len(d) for d in sample["documents"]]
    avg    = sum(sizes) // len(sizes)
    print(f"  Avg chunk size       : {avg} chars")
    print(f"  Min / Max            : {min(sizes)} / {max(sizes)} chars")

    if avg > 800:
        print("WARNING: avg chunk size is large — consider reducing chunk_size further.")
    elif avg < 100:
        print("WARNING: avg chunk size is very small — chunks may lack enough context.")
    else:
        print("Validation passed — chunk sizes look healthy.")


def main():
    docs_path = "docs"
    persist_directory = "db/chroma_db"

    # Validate API token is present
    if not os.getenv("HUGGINGFACEHUB_API_TOKEN"):
        print("ERROR: HUGGINGFACEHUB_API_TOKEN is not set in your .env file.")
        return

    # 1. Load documents
    try:
        documents = loadDocuments(docs_path)
    except Exception as e:
        print(f"Error loading files: {e}")
        return

    # 2. Split + enrich metadata
    chunks = splitDocuments(documents)

    # 3. Embed and store in batches
    vectorStore = createVectorStore(chunks, persist_directory)

    # 4. Validate immediately after ingestion
    if vectorStore:
        validateStore(vectorStore)


if __name__ == "__main__":
    main()