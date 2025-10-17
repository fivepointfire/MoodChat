@echo off
setlocal

REM Create venv if not exists
if not exist faiss_service\.venv (
  python -m venv faiss_service\.venv
)

call faiss_service\.venv\Scripts\activate.bat
REM Ensure pip is available and up to date, then install requirements
python -m ensurepip --upgrade
python -m pip install --upgrade pip
python -m pip install -r faiss_service\requirements.txt

set PORT=6333
echo Starting FAISS service on port %PORT%
uvicorn faiss_service.app:app --host 0.0.0.0 --port %PORT%

endlocal

