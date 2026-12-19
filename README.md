# RepoMind AI

Analyze a public GitHub repository, inspect selected source files and ask questions with line citations. The React build is included. The backend never runs repository code.

## Full-page repository chat

Open a repository to start a conversation. Use the sidebar to switch chats, review the overview or browse files. On mobile, open the menu in the top left.

- Press Enter to send or Shift+Enter for a new line. Answers appear as they stream. Stop and Retry are available for interrupted requests.
- Ask in English or Hinglish. Try “Ye project kya karta hai?” or “Where does the application start?”
- Click a citation to see the highlighted lines in the indexed file. Select Back to chat to continue.
- If the provider returns no text, RepoMind can retry without streaming. When AI is unavailable, it labels local answers and explains the problem.

See [chat setup and troubleshooting](CHAT-UPDATE.md) for API key, rate limit and deployment checks.

## Windows quick start

1. Extract the entire ZIP to a writable folder. Use 64-bit Python 3.12 with pip and internet access.
2. For AI summaries and chat, copy backend/.env.example to backend/.env and set GROQ_API_KEY to a fresh key from https://console.groq.com/keys. Revoke previously exposed keys. Leave the field blank to work in source mode. Never put a secret in a VITE variable.
3. Double-click Start-Windows.bat. Choose Y for local semantic search or N for the smaller keyword-only installation. The launcher creates backend/.venv and opens http://127.0.0.1:8000. Leave the terminal open. Use Ctrl+C to stop.
4. Try https://github.com/octocat/Hello-World and click Analyze. Ask “What does the README say?” Click the citation to view the file. Use Reindex after changing provider settings or the embedding model. Restart the backend after editing .env.

The initial ML install downloads PyTorch and Sentence Transformers. The first analysis downloads BAAI/bge-small-en-v1.5 from Hugging Face. Weights and Python packages aren't bundled. The app can use keyword search if the model cannot load. Check the search badge in the chat panel. Source mode shows static analysis and relevant excerpts. Generated answers require an available AI provider and can contain mistakes.

## Manual setup

Run from the extracted folder in PowerShell. Skip the copy if you already have a configured .env.

~~~powershell
cd backend
py -3.12 -m venv .venv
if (!(Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements-ml.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
~~~

On Linux or macOS use python3.12 -m venv .venv and source .venv/bin/activate. Run the same pip and uvicorn modules with python. Skip the CPU index command on macOS. For lightweight setup skip both ML installation commands. Only the backend is needed for the packaged UI.

## Verify the installation

From backend with the virtual environment active, run the following.

~~~sh
python -m pip install -r requirements-dev.txt
python -m pytest -q
python check_ai.py
~~~

The last command is optional. It sends a single fixed test prompt to the configured provider and may use quota. The offline tests simulate external services. Open /health for liveness, /ready for configuration and database status, and /docs for the API. Configuration flags indicate settings or installed libraries. They do not verify API credentials or downloaded weights.

## Frontend development

Use Node 22 or newer. In frontend run npm ci and npm run dev. Open http://127.0.0.1:5173 while the backend is running. For a separate deployment, set VITE_API_BASE_URL at build time to the HTTPS backend origin, run npm run build and publish dist. Set CORS_ORIGINS on the backend to the exact frontend origin without a trailing slash. Separate multiple origins with commas.

To refresh the included UI after editing React, run these PowerShell commands from frontend. The web folder is generated output.

~~~powershell
npm ci
$env:VITE_API_BASE_URL="/"
npm run build -- --outDir ../backend/web --emptyOutDir
Remove-Item Env:VITE_API_BASE_URL
~~~

## Render

The included render.yaml uses the bundled UI and keyword retrieval to reduce memory use. Use Python 3.12, root directory backend, and a single Uvicorn process. Set GROQ_API_KEY in the service environment. GITHUB_TOKEN is optional for higher API limits. Use public read-only access. The default LLM_MODEL is openai/gpt-oss-120b. Change it if unavailable to your account.

~~~sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT
~~~

For semantic retrieval on a machine with sufficient RAM and disk, install CPU torch followed by requirements-ml.txt as in manual setup and set LOCAL_EMBEDDINGS=true. For persistence, mount a writable disk and set DATABASE_PATH to a path on it, for example /var/data/repomind.db. Otherwise service replacement may erase the index and chat history. In-process jobs interrupted by restarts must be retried.

## Access, privacy and limits

This is a single-user workspace. Anyone who can reach the API can read repositories, view or delete conversations and consume provider quota. Keep it local or place the whole service behind authenticated access before network use. CORS alone does not protect the API. Use one process with SQLite. Public multi-user hosting needs authentication, per-user data isolation and a durable task queue.

Selected files, questions and answers are stored locally in SQLite. With AI enabled, selected source excerpts, questions and recent chat context go to the configured provider. Secret filtering is best effort. Use public repositories only and never paste credentials into chat. The default sample is bounded to 35 eligible tree files plus an optional README, 120 KB per file and about 250,000 source characters. Large repositories may be partially indexed. If GitHub rate limits are reached, wait or set GITHUB_TOKEN. For a model download problem, set LOCAL_EMBEDDINGS=false and restart. Reindex after restoring access.

## What changed

The chat update builds on commit 85ce0b0. The React source and the compiled interface in backend/web are included together. The backend supports streamed and JSON responses, follow-up questions and local source answers.

All 45 backend tests passed. Chromium checks covered desktop and mobile layouts, chat history, source navigation and recovery from a simulated server error. Groq responses were simulated. Live Groq, Windows and Render still need environment-specific verification.
