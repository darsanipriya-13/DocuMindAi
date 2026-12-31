from functools import lru_cache
import os
from langchain_community.retrievers import BM25Retriever
from langchain_classic.retrievers import EnsembleRetriever
from langchain_chroma import Chroma
from langchain_community.embeddings import FastEmbedEmbeddings
from langchain_core.documents import Document

import chromadb

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHROMA_DIR = os.path.join(BASE_DIR, "chroma_db")


@lru_cache(maxsize=1)
def get_embeddings():
    return FastEmbedEmbeddings(
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    )


# FUNCTION 1: Load existing chunks from ChromaDB
def load_chunks(source=None):

    client = chromadb.PersistentClient(
        path=CHROMA_DIR
    )

    collection = client.get_or_create_collection(
        name="pdf_chunks",
        metadata={"hnsw:space": "cosine"}
    )

    data = collection.get(where={"source": source}) if source else collection.get()

    documents = []

    for text, metadata in zip(
        data.get("documents") or [],
        data.get("metadatas") or []
    ):
        documents.append(
            Document(
                page_content=text,
                metadata=metadata or {}
            )
        )

    return documents


# FUNCTION 2: Create BM25 retriever
def create_bm25_retriever(documents):

    bm25_retriever = BM25Retriever.from_documents(
        documents
    )

    bm25_retriever.k = 3

    return bm25_retriever


# FUNCTION 3: Create vector retriever

def create_vector_retriever(source=None):

    embeddings = get_embeddings()

    vector_store = Chroma(
        collection_name="pdf_chunks",
        embedding_function=embeddings,
        persist_directory=CHROMA_DIR
    )

    search_kwargs = {"k": 3}
    if source:
        search_kwargs["filter"] = {"source": source}

    vector_retriever = vector_store.as_retriever(
        search_kwargs=search_kwargs
    )

    return vector_retriever


# FUNCTION 4: Create ensemble retriever

def create_ensemble_retriever(source=None):

    documents = load_chunks(source=source)

    if not documents:
        return None

    bm25_retriever = create_bm25_retriever(documents)

    vector_retriever = create_vector_retriever(source=source)

    print("BM25 Retriever:", type(bm25_retriever))
    print("Vector Retriever:", type(vector_retriever))

    ensemble_retriever = EnsembleRetriever(
        retrievers=[
            bm25_retriever,
            vector_retriever
        ],
        weights=[0.5, 0.5]
    )

    return ensemble_retriever



# FUNCTION 5: Search using hybrid retrieval
def search_documents(question, source=None):

    retriever = create_ensemble_retriever(source=source)

    if retriever is None:
        return []

    results = retriever.invoke(question)

    print("\n========== HYBRID SEARCH RESULTS ==========")

    for i, document in enumerate(results, start=1):

        print(f"\nRESULT {i}")
        print(document.page_content)
        print("-" * 50)

    return results


# MAIN FUNCTION
if __name__ == "__main__":

    question = input("Enter your question: ")

    search_documents(question)
