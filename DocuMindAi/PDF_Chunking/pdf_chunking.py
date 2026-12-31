from functools import lru_cache
import os
import numpy as np
from pypdf import PdfReader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import FastEmbedEmbeddings 
import chromadb

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHROMA_DIR = os.path.join(BASE_DIR, "chroma_db")


@lru_cache(maxsize=1)
def get_embedding_model():
    return FastEmbedEmbeddings(
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    )

# FUNCTION 1: Read PDF and extract text
def extract_pdf_text(pdf_path):

    reader = PdfReader(pdf_path)

    pdf_text = ""

    for page_number, page in enumerate(reader.pages, start=1):
        text = page.extract_text()

        if text:
            pdf_text += f"\n[Page {page_number}]\n{text}\n"

    return pdf_text, len(reader.pages)


# FUNCTION 2: Display extracted text
def display_text(pdf_text):

    print("========== EXTRACTED PDF TEXT ==========")
    print(pdf_text)


# FUNCTION 3: Create chunks
def create_chunks(pdf_text):

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=50
    )

    chunks = splitter.split_text(pdf_text)

    return chunks


# FUNCTION 4: Display chunks
def display_chunks(chunks):

    print("\n========== PDF CHUNKS ==========")

    for i, chunk in enumerate(chunks, start=1):
        print(f"\nCHUNK {i}")
        print(chunk)
        print("-" * 50)


# FUNCTION 5: Save chunks
def save_chunks(chunks):

    with open("output_chunks.txt", "w", encoding="utf-8") as file:

        for i, chunk in enumerate(chunks, start=1):
            file.write(f"\nCHUNK {i}\n")
            file.write(chunk)
            file.write("\n" + "-" * 50 + "\n")

    print("\nChunks saved successfully!")


# FUNCTION 6: Convert chunks into vectors
def create_embeddings(chunks):
    model = get_embedding_model()
    vectors = model.embed_documents(chunks)

    print("\nEmbeddings generated successfully!")

    return np.array(vectors, dtype=np.float32)

# FUNCTION 7: Store vectors in ChromaDB
def store_in_chromadb(chunks, vectors, pdf_path):

    # Create persistent database
    client = chromadb.PersistentClient(
        path=CHROMA_DIR
    )

    # Create or access collection
    collection = client.get_or_create_collection(
        name="pdf_chunks",
        metadata={"hnsw:space": "cosine"}
    )

    # Remove old chunks from this PDF before updating
    collection.delete(
        where={"source": pdf_path}
    )

    # Create unique IDs scoped by source so multiple PDFs do not collide
    ids = [f"{pdf_path}::chunk_{i}" for i in range(len(chunks))]

    # Store chunks, vectors and metadata
    collection.add(
        ids=ids,
        documents=chunks,
        embeddings=vectors.tolist(),
        metadatas=[
            {
                "source": pdf_path,
                "chunk_number": i + 1
            }
            for i in range(len(chunks))
        ]
    )

    print("\nStored successfully in ChromaDB!")

    print("Total vectors stored:", collection.count())

    return collection


def index_pdf(pdf_path, source_name=None):
    """Extract, chunk, embed, and store a PDF in ChromaDB."""
    source = source_name or os.path.basename(pdf_path)
    pdf_text, total_pages = extract_pdf_text(pdf_path)

    if not pdf_text.strip():
        return {
            "pages": total_pages,
            "characters": 0,
            "chunks": 0,
        }

    chunks = create_chunks(pdf_text)
    if not chunks:
        return {
            "pages": total_pages,
            "characters": len(pdf_text),
            "chunks": 0,
        }

    vectors = create_embeddings(chunks)
    store_in_chromadb(chunks, vectors, source)

    return {
        "pages": total_pages,
        "characters": len(pdf_text),
        "chunks": len(chunks),
    }


# FUNCTION 8: Main function
def main():

    pdf_path = "sample.pdf"

    # Step 1: Extract PDF text
    pdf_text, total_pages = extract_pdf_text(pdf_path)

    if not pdf_text.strip():
        print("No text found in PDF!")
        return

    # Step 2: Display extracted text
    display_text(pdf_text)

    # Step 3: Create chunks
    chunks = create_chunks(pdf_text)

    if not chunks:
        print("No chunks created!")
        return

    # Step 4: Display chunks
    display_chunks(chunks)

    # Step 5: Save chunks
    save_chunks(chunks)

    # Step 6: Generate embeddings
    vectors = create_embeddings(chunks)

    # Step 7: Store in ChromaDB
    collection = store_in_chromadb(
        chunks,
        vectors,
        pdf_path
    )

    # Final summary
    print("\n========== FINAL SUMMARY ==========")
    print("Total Pages:", total_pages)
    print("Total Chunks:", len(chunks))
    print("Vector Dimensions:", len(vectors[0]))
    print("Database Records:", collection.count())
    print("Database Location: ./chroma_db")


# Execute program
if __name__ == "__main__":
    main()
