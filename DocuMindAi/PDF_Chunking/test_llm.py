
from pypdf import PdfReader
from llm import generate_answer


# STEP 1: Read PDF
pdf_path = "sample.pdf"

reader = PdfReader(pdf_path)

pdf_text = ""

for page in reader.pages:
    text = page.extract_text()

    if text:
        pdf_text += text + "\n"


# STEP 2: Get question from user
question = input("Ask a question about your PDF: ")


# STEP 3: Send PDF content and question to Groq
answer = generate_answer(
    context=pdf_text,
    question=question
)


# STEP 4: Display answer
print("\n========== GROQ LLM ANSWER ==========")
print(answer)
