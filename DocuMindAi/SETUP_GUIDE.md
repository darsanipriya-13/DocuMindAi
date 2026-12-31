# DocuMind AI — Setup & Run

## 1. Backend (FastAPI RAG)
`powershell
cd PDF_Chunking
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit .env and set GROQ_API_KEY
uvicorn api:app --host 127.0.0.1 --port 8000 --reload
`

API will run at http://127.0.0.1:8000 (docs at http://127.0.0.1:8000/docs).

## 2. Frontend (React + Vite)
`powershell
cd DocuMind-AI-frontend
npm install
npm run dev -- --port 5173
`

Open http://localhost:5173/ in your browser. Vite proxies /upload, /ask, /documents, and /files to http://127.0.0.1:8000.

## Notes
- .env, 
ode_modules/, .venv/, .venv-1/, __pycache__/, chroma_db/, uploads/ PDFs, and .git/ were excluded from this archive to keep it small and protect secrets/personal documents.
