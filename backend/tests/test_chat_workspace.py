import json
from app.services.llm import LLMProvider
from app.config import get_settings
from tests.test_api import analyze_ok


def frames(response):
    assert response.status_code == 200
    events = [json.loads(line[5:]) for line in response.text.splitlines() if line.startswith("data:")]
    assert events[0]["stage"]
    assert events[-1]["done"]
    return events


def test_hinglish_and_history(client):
    path = "/api/v1/repositories/" + analyze_ok(client)
    events = frames(client.post(path+"/chat",json={"question":"ye project kya karta hai", "stream":True}))
    answer = "".join(e.get("delta","") for e in events)
    assert "FastAPI" in answer
    last = events[-1]
    assert last["mode"] == "fallback" and last["citations"]
    chat=client.get(path+"/chats/"+last["chat_id"]).json()
    assert chat["messages"][-1]["content"] == answer


def test_start_and_dependencies(client):
    path = "/api/v1/repositories/" + analyze_ok(client) + "/chat"
    start = client.post(path,json={"question":"Where does the application start?"}).json()
    assert "app/main.py" in start["answer"]
    deps = client.post(path,json={"question":"Which dependencies are used?"}).json()
    assert "httpx" in deps["answer"] and "react" in deps["answer"]


def test_stream_and_followup(client,monkeypatch):
    path = "/api/v1/repositories/" + analyze_ok(client) + "/chat"
    monkeypatch.setattr(type(get_settings()),"llm_configured",property(lambda s:True))
    seen=[]
    async def fake(self,messages):
        seen.append(messages)
        yield "Endpoint "
        yield "in app/main.py"
    monkeypatch.setattr(LLMProvider,"stream",fake)
    events=frames(client.post(path,json={"question":"Explain health endpoint","stream":True}))
    assert events[-1]["mode"]=="llm"
    assert events[-1]["citations"][0]["path"]=="app/main.py"
    frames(client.post(path,json={"question":"where is it?","chat_id":events[-1]["chat_id"],"stream":True}))
    assert seen[-1][1]["content"]=="Explain health endpoint"
    assert "app/main.py" in seen[-1][-1]["content"]


def test_provider_denied(client,monkeypatch):
    path = "/api/v1/repositories/" + analyze_ok(client) + "/chat"
    monkeypatch.setattr(type(get_settings()),"llm_configured",property(lambda s:True))
    async def fake(self,messages):
        self.failed(401)
        yield ""
    monkeypatch.setattr(LLMProvider,"stream",fake)
    events=frames(client.post(path,json={"question":"What does the README say?","stream":True}))
    assert "rejected" in events[-1]["uncertainty"]
    assert events[-1]["mode"]=="fallback"


def test_empty_stream_recovers(client, monkeypatch):
    path = "/api/v1/repositories/" + analyze_ok(client) + "/chat"
    monkeypatch.setattr(type(get_settings()), "llm_configured", property(lambda s: True))

    async def empty(self, messages):
        yield ""

    async def complete(self, messages):
        return "Recovered with a single completion."

    monkeypatch.setattr(LLMProvider, "stream", empty)
    monkeypatch.setattr(LLMProvider, "complete", complete)
    events = frames(client.post(path, json={"question":"what is this?", "stream":True}))
    assert events[-1]["mode"] == "llm"
    assert "Recovered" in events[-2]["delta"]
