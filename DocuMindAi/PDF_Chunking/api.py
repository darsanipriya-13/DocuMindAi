import os
import re
import shutil
import chromadb
from fastapi import UploadFile, File, HTTPException
from fastapi import FastAPI
from fastapi.responses import FileResponse
from pydantic import BaseModel

from hybrid_retriever import CHROMA_DIR, search_documents
from llm import generate_answer
from pdf_chunking import index_pdf
from fastapi.middleware.cors import CORSMiddleware


# Create FastAPI application
app = FastAPI(
    title="PDF RAG Chatbot API",
    description="Ask questions from your PDF document",
    version="1.0"
)

# Create uploads folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _resolve_pdf_path(filename: str) -> str | None:
    safe_name = os.path.basename(filename)
    if not safe_name or not safe_name.lower().endswith(".pdf"):
        return None
    for directory in (UPLOAD_DIR, BASE_DIR):
        dir_real = os.path.realpath(directory)
        candidate = os.path.realpath(os.path.join(directory, safe_name))
        if os.path.commonpath([dir_real, candidate]) == dir_real and os.path.isfile(candidate):
            return candidate
    return None


def _extract_page_number(text: str) -> int | None:
    match = re.search(r"\[Page\s+(\d+)\]", text)
    return int(match.group(1)) if match else None


def _make_excerpt(text: str, limit: int = 220) -> str:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[:limit].rstrip() + "..."


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request model
class QuestionRequest(BaseModel):
    question: str
    source: str | None = None


# GET endpoint
@app.get("/")
def home():
    return {
        "message": "PDF RAG Chatbot API is running!"
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/files/{filename}")
def get_pdf_file(filename: str):
    file_path = _resolve_pdf_path(filename)
    if not file_path:
        raise HTTPException(status_code=404, detail="Document not found")
    safe_name = os.path.basename(file_path)
    return FileResponse(
        path=file_path,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{safe_name}"'},
    )


@app.get("/documents")
def list_documents():
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    collection = client.get_or_create_collection(
        name="pdf_chunks",
        metadata={"hnsw:space": "cosine"}
    )
    data = collection.get(include=["metadatas"])
    counts: dict[str, int] = {}
    for meta in data.get("metadatas") or []:
        source = (meta or {}).get("source")
        if source:
            counts[source] = counts.get(source, 0) + 1

    documents = []
    for name, chunk_count in counts.items():
        file_path = _resolve_pdf_path(name)
        size_bytes = os.path.getsize(file_path) if file_path else 0
        documents.append({
            "name": name,
            "chunks": chunk_count,
            "size_bytes": size_bytes,
            "status": "Ready",
        })

    return {"documents": documents}


# POST endpoint
@app.post("/upload")
async def upload_pdf(file: UploadFile = File(...)):

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed"
        )

    safe_filename = os.path.basename(file.filename)
    file_path = os.path.join(UPLOAD_DIR, safe_filename)

    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        stats = index_pdf(file_path, source_name=safe_filename)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to index PDF: {exc}"
        ) from exc

    if stats["chunks"] == 0:
        raise HTTPException(
            status_code=400,
            detail="No extractable text found in this PDF."
        )

    return {
        "filename": safe_filename,
        "message": "PDF uploaded and indexed successfully",
        "pages": stats["pages"],
        "characters": stats["characters"],
        "chunks": stats["chunks"],
    }


@app.post("/ask")
def ask_question(request: QuestionRequest):

    question = request.question.strip()
    if not question:
        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty"
        )

    try:
        documents = search_documents(question, source=request.source)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to search indexed documents: {exc}"
        ) from exc

    if not documents:
        return {
            "question": question,
            "answer": "No relevant information found in the indexed PDFs. Please upload a PDF first.",
            "sources": []
        }

    context = "\n\n".join(
        document.page_content
        for document in documents
    )

    try:
        answer = generate_answer(context, question)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"LLM request failed: {exc}"
        ) from exc

    sources = [
        {
            "document": doc.metadata.get("source"),
            "page": _extract_page_number(doc.page_content),
            "chunk": doc.metadata.get("chunk_number"),
            "excerpt": _make_excerpt(doc.page_content),
        }
        for doc in documents
    ]

    return {
        "question": question,
        "answer": answer,
        "sources": sources
    }