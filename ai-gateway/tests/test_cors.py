from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
ALLOWED = "http://localhost:5173"


def preflight(origin):
    return client.options(
        "/v1/chat/completions",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )


def test_the_dashboard_may_call_the_gateway():
    response = preflight(ALLOWED)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ALLOWED
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


def test_another_site_may_not():
    response = preflight("https://evil.example")
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_the_browser_may_read_the_headers_that_describe_what_happened():
    response = client.get("/health", headers={"Origin": ALLOWED})
    exposed = response.headers["access-control-expose-headers"]
    for name in ("X-Autopilot-Cache", "X-Autopilot-Model", "X-Autopilot-Route", "X-Request-ID", "Retry-After"):
        assert name in exposed