import asyncio

from fastapi.testclient import TestClient
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.responses import JSONResponse
from starlette.routing import Route

from app.core.body_limit import BodyLimitMiddleware


def make_app(limit=100):
    calls = []

    async def echo(request):
        calls.append(1)
        body = await request.body()
        return JSONResponse({"size": len(body)})

    app = Starlette(routes=[Route("/echo", echo, methods=["POST"])], middleware=[Middleware(BodyLimitMiddleware, max_bytes=limit)])
    return app, calls


def test_a_body_within_the_limit_passes():
    app, _ = make_app()
    client = TestClient(app)
    assert client.post("/echo", content=b"x" * 100).json() == {"size": 100}  # exactly the limit


def test_a_body_that_declares_too_much_is_refused_before_the_application_sees_it():
    app, calls = make_app()
    response = TestClient(app).post("/echo", content=b"x" * 101)
    assert response.status_code == 413 and "too large" in response.json()["detail"]
    assert calls == []


def run_asgi(app, chunks):
    sent = []
    queue = [{"type": "http.request", "body": c, "more_body": i < len(chunks) - 1} for i, c in enumerate(chunks)]

    async def receive():
        return queue.pop(0)

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http", "method": "POST", "path": "/echo", "headers": [], "query_string": b"",
        "http_version": "1.1", "scheme": "http", "server": ("test", 80), "client": ("c", 1), "root_path": "",
    }
    asyncio.run(app(scope, receive, send))
    return sent


def test_a_body_sent_in_chunks_is_refused_as_soon_as_it_is_too_large():
    app, _ = make_app(limit=100)
    sent = run_asgi(app, [b"x" * 40] * 5)  # 200 bytes, no Content-Length
    assert sent[0]["status"] == 413


def test_chunks_within_the_limit_pass():
    app, _ = make_app(limit=100)
    sent = run_asgi(app, [b"x" * 40, b"x" * 40])
    assert sent[0]["status"] == 200


def test_the_whole_application_refuses_a_huge_body():
    from app.main import app as application

    response = TestClient(application).post(
        "/v1/chat/completions", content=b"x" * (2 * 1024 * 1024), headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 413
    assert "too large" in response.json()["detail"]