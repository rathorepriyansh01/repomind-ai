# RepoMind API

See the root README for installation and deployment. Start from this directory with python -m uvicorn app.main:app --reload. The bundled UI is served at / and OpenAPI at /docs.

POST /api/v1/analyze accepts {"repository_url":"https://github.com/octocat/Hello-World"} or the legacy url key. Poll GET /api/v1/jobs/{job_id}. The state field uses queued, processing, completed or failed. The original status field keeps queued, running, succeeded or failed for compatibility. An invalid URL can fail asynchronously. Fetch GET /api/v1/repositories/{repository_id} once completed.

POST /api/v1/repositories/{repository_id}/chat accepts {"question":"What does the README say?","stream":false}. Supply the returned chat_id on follow-up requests. File citations refer to the indexed commit. GET /api/v1/repositories/{repository_id}/files?path=README opens a file in the indexed sample.
