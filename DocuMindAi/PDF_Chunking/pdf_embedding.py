from pypdf import PdfReader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sentence_transformers import SentenceTransformer
import numpy as np

# STEP 1: Read your PDF
pdf_path = "sample.pdf"

reader = PdfReader(pdf_path)

pdf_text = ""

for page in reader.pages:
    text = page.extract_text()

    if text:
        pdf_text += text + "\n"

print("PDF text extracted successfully!")

# STEP 2: Split PDF text into chunks
splitter = RecursiveCharacterTextSplitter(
    chunk_size=500,
    chunk_overlap=50
)

chunks = splitter.split_text(pdf_text)

print("Total chunks:", len(chunks))

# STEP 3: Load embedding model
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")

# STEP 4: Convert chunks into vectors
vectors = model.encode(chunks)

# STEP 5: Display chunks and vectors
for i, (chunk, vector) in enumerate(zip(chunks, vectors)):
    print(f"\nCHUNK {i+1}:")
    print(chunk)

    print("\nVECTOR:")
    print(vector)

    print("Dimensions:", len(vector))

# STEP 6: Save vectors
np.save("chunk_vectors.npy", vectors)

# Save chunks too
with open("output_chunks.txt", "w", encoding="utf-8") as f:
    for i, chunk in enumerate(chunks, start=1):
        f.write(f"\nCHUNK {i}\n{chunk}\n")

print("\nPDF embedding completed!")
print("Vector shape:", vectors.shape)
