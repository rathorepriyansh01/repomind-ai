import asyncio
import logging
from typing import Any

from app.config import get_settings
from app.services.analyzer import analyze_repository_evidence
from app.services.chunking import chunk_files
from app.services.github_client import GitHubError, collect_repository
from app.services.github_url import parse_repo_url
from app.services.llm import enrich_report
from app.services.local_embeddings import embed_documents
from app.services.retrieval import replace_chunks
from app.services.store import find_cached, save_repository, update_job
from app.db import loads

logger = logging.getLogger(__name__)


async def analyze_repository(url: str, force=False, job_id=None) -> dict[str, Any]:
    async def stage(message):
        if job_id:
            await update_job(job_id, status="running", progress=message)

    parsed = parse_repo_url(url)
    await stage("Fetching public files from GitHub")
    settings = get_settings()
    model = (settings.embedding_model or "BAAI/bge-small-en-v1.5") if settings.embeddings_configured else ""

    async def lookup(full_name, sha):
        cached = await find_cached(full_name, sha, model)
        if cached:
            previous = loads(cached["analysis_json"], {})
            if bool(previous.get("ai_enabled")) == settings.llm_configured and not previous.get("partial"):
                return {"id": cached["id"], "report": previous}
        return None

    payload = await collect_repository(parsed, lookup if job_id and not force else None)
    if "cached" in payload:
        return payload["cached"]
    sha = payload["commit_sha"]

    files = payload["files"]
    await stage("Mapping languages, modules and entry points")
    report = await asyncio.to_thread(analyze_repository_evidence, payload)
    report["partial"] = bool(payload.get("stats", {}).get("failed_files"))
    if settings.llm_configured:
        await stage("Writing a source-grounded summary")
        report = await enrich_report(report, files)

    await stage("Splitting files into searchable passages")
    chunks = chunk_files(files, sha)
    vectors = None
    if chunks and model:
        await stage("Encoding passages locally · first run may download model weights")
        try:
            vectors = await asyncio.to_thread(embed_documents, [c["content"][:4000] for c in chunks])
            if len(vectors) != len(chunks):
                raise ValueError("Incomplete embeddings")
        except Exception as exc:
            logger.warning("Embedding failed: %s", type(exc).__name__)
            vectors = None
            model = ""
            report["limitations"].append("Local model unavailable. Using keyword search.")
    report["search_mode"] = "hybrid" if vectors else "keyword"
    await stage("Saving files and search index")
    repo_id = await save_repository(payload, report, model)
    await replace_chunks(repo_id, chunks, vectors)
    return {"id": repo_id, "report": report, "payload": payload}


async def run_analysis_job(job_id: str, url: str, force: bool = False) -> None:
    try:
        result = await analyze_repository(url, force, job_id)
        await update_job(job_id, status="succeeded", repository_id=result["id"], progress="Complete", error=None)
        return
    except GitHubError as exc:
        message = str(exc)
    except ValueError as exc:
        message = str(exc) if not _valid(url) else "Unable to process repository data."
    except Exception:
        logger.exception("Analysis failed for job %s", job_id)
        message = "Repository analysis failed. Check server logs and retry."
    await update_job(job_id, status="failed", error=message, progress="Failed")


def _valid(url):
    try:
        parse_repo_url(url)
        return True
    except ValueError:
        return False
