@echo off
setlocal

REM Create venv if not exists
if not exist faiss_service\.venv (
  python -m venv faiss_service\.venv
)

call faiss_service\.venv\Scripts\activate.bat
pip install --upgrade pip
pip install -r faiss_service\requirements.txt

set PORT=6333
echo Starting FAISS service on port %PORT%
uvicorn faiss_service.app:app --host 0.0.0.0 --port %PORT%

endlocal

