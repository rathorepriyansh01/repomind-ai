# Full-page chat update

This build is based on rathorepriyansh01/repomind-ai commit 85ce0b0. Extract it into a new folder. Keep your old database and credentials private. Stop the previous server before launching the update.

1. Copy backend/.env.example to backend/.env. Set GROQ_API_KEY locally to a fresh key. If using the older LLM_API_KEY variable, clear any obsolete value before switching. Never commit backend/.env.
2. Run Start-Windows.bat. Use http://127.0.0.1:8000 and refresh with Ctrl+F5. The compiled React app is included.
3. Open a repository. Use Overview and Files in the sidebar, or start a conversation. Enter sends and Shift+Enter inserts a line. Select a citation to jump to the file. On phones use the menu at the top.
4. To keep previous chat history, stop both servers and copy your existing backend/data directory into the new backend folder before starting it. Use the same embedding model for existing indexes. Reindex creates a new snapshot.

## Troubleshooting

- Source mode means the backend has no configured AI provider. Local answers use repository evidence and may be limited. AI configured indicates settings are present, not that credentials are valid.
- Check http://127.0.0.1:8000/ready and run .\.venv\Scripts\python.exe check_ai.py from backend for a single live test. That command sends a fixed prompt and may consume quota.
- If the provider rejects a key, replace it in the backend environment and restart. If the model is unavailable, check LLM_MODEL. For a rate limit, wait before retrying.
- If the service is offline, check /health. For a separately hosted frontend verify VITE_API_BASE_URL, CORS_ORIGINS and the deployed backend revision. Allow event streams through the proxy and disable buffering for this route.
- Stop cancels the active browser request. The provider may already have started work. Retry may create another history entry. Empty provider streams trigger one non-streaming attempt. A source answer is labelled when synthesis fails.

This remains a single-user application. Protect network deployments with authentication. See README.md for setup and deployment details.
