# 📚 DocuMind AI – Intelligent PDF-Based RAG Application

\<p align="center">   \<b>Upload PDFs. Ask Questions. Get Context-Aware Answers.\</b> \</p>

\<p align="center">   A Retrieval-Augmented Generation (RAG) application that allows users to interact with PDF documents through natural language questions. \</p>

## 🌐 Live Demo

**Frontend:** [https://docu-mindai.vercel.app/](https://docu-mindai.vercel.app/)

**Backend API:** [https://documind-aibackend.onrender.com/](https://documind-aibackend.onrender.com/)

**GitHub Repository:** [https://github.com/darsanipriya-13/DocuMindAi](https://github.com/darsanipriya-13/DocuMindAi)

---

## 📌 About the Project

DocuMind AI is a web-based **Retrieval-Augmented Generation (RAG)** application designed to make information extraction from PDF documents easier and more efficient.

Users can upload PDF files, process and index their content, and ask questions in natural language. The application retrieves relevant document chunks using a hybrid retrieval approach and generates context-aware answers using a Large Language Model (LLM).

Instead of relying only on the LLM's general knowledge, DocuMind AI uses the uploaded document as its primary source of information.

## ✨ Key Features

- 📄 **PDF Upload:** Upload and process PDF documents.
- ✂️ **Document Chunking:** Split PDF content into smaller chunks for efficient retrieval.
- 🔍 **Hybrid Search:** Combines keyword-based BM25 retrieval and semantic vector search.
- 🧠 **Semantic Embeddings:** Uses FastEmbed to generate document embeddings.
- 🗄️ **Vector Database:** Stores and retrieves document chunks using ChromaDB.
- 💬 **AI-Powered Q&A:** Ask natural language questions about uploaded documents.
- ⚡ **LLM Integration:** Generates contextual answers using Groq.
- 📚 **Source References:** Connect answers to relevant document content and source pages.
- 🖥️ **Interactive Interface:** Chat-based document interaction experience.

## 🛠️ Tech Stack

| Component         | Technologies            |
| ----------------- | ----------------------- |
| Frontend          | React, TypeScript, Vite |
| Backend           | Python, FastAPI         |
| LLM               | Groq                    |
| RAG Framework     | LangChain               |
| Embeddings        | FastEmbed               |
| Vector Database   | ChromaDB                |
| Keyword Retrieval | BM25                    |
| Deployment        | Vercel, Render          |

## 🏗️ System Architecture

```text
             User
               |
               v
       React Frontend
               |
               v
         FastAPI Backend
               |
               v
          PDF Upload
               |
               v
       Text Extraction
               |
               v
        Text Chunking
               |
               v
      FastEmbed Embeddings
               |
               v
           ChromaDB
               |
       User Question
               |
               v
        Hybrid Retrieval
          /         \
         /           \
       BM25       Vector Search
         \           /
          \         /
               |
               v
       Relevant Document
             Chunks
               |
               v
           Groq LLM
               |
               v
       Contextual Answer
               |
               v
          React UI
```

## 🔎 How It Works

1. **Upload:** The user uploads a PDF document through the web interface.
2. **Extraction:** The backend extracts text from the PDF.
3. **Chunking:** Extracted text is divided into smaller, manageable chunks.
4. **Embedding:** FastEmbed generates vector representations of the chunks.
5. **Storage:** Document chunks and embeddings are stored in ChromaDB.
6. **Retrieval:** When a question is submitted, BM25 and vector retrieval identify relevant chunks.
7. **Generation:** Retrieved context is passed to the Groq LLM to generate an answer.
8. **Response:** The generated answer is displayed in the frontend with document source references.

## 📂 Project Structure

```text
DocuMindAi/
│
├── PDF_Chunking/
│   ├── api.py
│   ├── pdf_chunking.py
│   ├── hybrid_retriever.py
│   ├── llm.py
│   ├── requirements.txt
│   └── chroma_db/
│
└── DocuMind-AI-frontend/
    ├── src/
    │   ├── App.tsx
    │   └── ...
    ├── public/
    ├── package.json
    └── vite.config.js
```

## ⚙️ Run Locally

### 1. Clone the Repository

```bash
git clone https://github.com/darsanipriya-13/DocuMindAi.git
cd DocuMindAi
```

### 2. Backend Setup

```bash
cd PDF_Chunking
python -m venv .venv
```

Activate the virtual environment:

**Windows:**

```bash
.venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Create a `.env` file in the backend directory:

```env
GROQ_API_KEY=your_groq_api_key
```

Replace the placeholder with your own Groq API key.

### 4. Start the Backend

```bash
uvicorn api:app --reload
```

Backend runs at:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 5. Frontend Setup

Open another terminal:

```bash
cd DocuMind-AI-frontend
npm install
npm run dev
```

Open the local frontend URL displayed in the terminal.

## 🚀 Deployment

| Service  | Platform |
| -------- | -------- |
| Frontend | Vercel   |
| Backend  | Render   |

- Frontend: [https://docu-mindai.vercel.app/](https://docu-mindai.vercel.app/)
- Backend: [https://documind-aibackend.onrender.com/](https://documind-aibackend.onrender.com/)

## 🎯 Project Objective

The main objective of DocuMind AI is to simplify document understanding by combining document processing, hybrid information retrieval, vector databases, and Large Language Models into one interactive application.

## 📈 Future Enhancements

- Support for multiple document formats.
- Improved conversational memory.
- Advanced document comparison.
- More detailed source citations and page navigation.
- Improved retrieval accuracy and response evaluation.

## 👩‍💻 Author

**Darsani Priya**

Computer Science and Engineering Student

- GitHub: [https://github.com/darsanipriya-13](https://github.com/darsanipriya-13)
- LinkedIn: [https://linkedin.com/in/darsanipriya13](https://linkedin.com/in/darsanipriya13)

---

⭐ If you find this project interesting, consider giving the repository a star!

**Built with curiosity, learning, and a passion for Generative AI.**
