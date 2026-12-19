import httpx
import pytest
from app.config import Settings
from app.services.llm import LLMProvider


@pytest.mark.asyncio
async def test_groq_request(monkeypatch):
    provider = LLMProvider()
    provider.settings = Settings(_env_file=None, llm_model="test", llm_api_key="fixture", llm_base_url="https://api.groq.com/openai/v1")
    async def respond(self, url, headers, json):
        assert url == "https://api.groq.com/openai/v1/chat/completions"
        assert headers["Authorization"] == "Bearer fixture"
        assert json["messages"][0]["content"] == "hello"
        return httpx.Response(200, json={"choices": [{"message": {"content": "ok"}}]})
    monkeypatch.setattr(httpx.AsyncClient, "post", respond)
    assert await provider.complete([{"role": "user", "content": "hello"}]) == "ok"


def test_summary_and_chat_with_simulated_provider(client,monkeypatch):
    from app.config import get_settings
    settings=get_settings()
    monkeypatch.setattr(settings,"llm_api_key","fixture")
    monkeypatch.setattr(settings,"llm_base_url","https://api.groq.com/openai/v1")
    monkeypatch.setattr(settings,"llm_model","test")
    calls=[]
    async def simulate(self,messages,**kwargs):
        calls.append(messages[-1]["content"])
        if "File excerpts:" in calls[-1]:
            return '{"summary":"A small FastAPI application."}'
        return "See app/main.py for the health endpoint."
    monkeypatch.setattr(LLMProvider,"complete",simulate)
    job=client.post("/api/v1/analyze",json={"repository_url":"https://github.com/acme/demo"}).json()
    info=client.get("/api/v1/jobs/"+job["job_id"]).json()
    path="/api/v1/repositories/"+info["repository_id"]
    assert client.get(path).json()["summary"]=="A small FastAPI application."
    answer=client.post(path+"/chat",json={"question":"Where is the health endpoint?"}).json()
    assert answer["mode"]=="llm" and answer["citations"]
    assert "FILE app/main.py" in calls[-1]
    assert "supersecretvalue123" not in str(calls)


def test_groq_env_alias(monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.setenv("GROQ_API_KEY","fixture")
    assert Settings(_env_file=None).llm_api_key=="fixture"
