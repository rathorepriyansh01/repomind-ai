from app.services import local_embeddings as local
from app.services.retrieval import cosine
from app.security import redact_secrets


def test_encoder(monkeypatch):
    class Output:
        def __init__(self, data):
            self.data = data
        def tolist(self):
            return self.data
    class Model:
        def encode(self, value, **kwargs):
            assert kwargs["normalize_embeddings"]
            return Output([[1., 0.]] * len(value) if isinstance(value, list) else [1., 0.])
    monkeypatch.setattr(local, "get_embedding_model", Model)
    monkeypatch.setattr(local.get_settings(), "local_embeddings", True)
    assert local.embed_documents([]) == []
    assert local.embed_query(" ") is None
    assert cosine(local.embed_documents(["hello"])[0], local.embed_query("hello")) == 1
    assert cosine([], [1]) == 0


def test_hybrid_chat(client, monkeypatch):
    monkeypatch.setattr(local.get_settings(), "local_embeddings", True)
    monkeypatch.setattr(type(local.get_settings()), "embeddings_configured", property(lambda self: True))
    monkeypatch.setattr("app.services.pipeline.embed_documents", lambda texts: [[1,0] if "from fastapi" in t else [0,1] for t in texts])
    monkeypatch.setattr("app.services.retrieval.embed_query", lambda q: [1,0])
    job = client.post("/api/v1/analyze", json={"repository_url":"https://github.com/acme/demo"}).json()
    info = client.get("/api/v1/jobs/" + job["job_id"]).json()
    assert info["state"] == "completed"
    path = "/api/v1/repositories/" + info["repository_id"]
    assert client.get(path).json()["analysis"]["search_mode"] == "hybrid"
    answer = client.post(path+"/chat", json={"question":"xyzzy"}).json()
    assert answer["retrieval_mode"] == "semantic"
    assert answer["citations"][0]["path"] == "app/main.py"
    assert client.post(path+"/chat", json={"question":"  "}).status_code == 422
    assert client.get("/health").status_code == 200


def test_key_redaction():
    key = "gsk_" + "a"*40
    assert key not in redact_secrets(key)[0]
