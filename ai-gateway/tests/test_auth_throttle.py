import asyncio

from redis.exceptions import RedisError
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.testclient import TestClient

from app.core.auth_throttle import AuthFailureMiddleware, AuthThrottle


class FakeRedis:
    def __init__(self):
        self.values, self.ttls, self.down = {}, {}, False

    def _check(self):
        if self.down:
            raise RedisError("down")

    async def get(self, key):
        self._check()
        return self.values.get(key)

    async def incr(self, key):
        self._check()
        self.values[key] = self.values.get(key, 0) + 1
        return self.values[key]

    async def expire(self, key, seconds):
        self._check()
        self.ttls[key] = seconds
        return True

    async def ttl(self, key):
        self._check()
        return self.ttls.get(key, -1)


def run(coro):
    return asyncio.run(coro)


def test_an_address_is_blocked_after_too_many_failures():
    throttle = AuthThrottle(FakeRedis(), max_failures=3, window_seconds=60)
    for _ in range(2):
        run(throttle.record_failure("1.2.3.4"))
    assert run(throttle.blocked_for("1.2.3.4")) == 0
    run(throttle.record_failure("1.2.3.4"))
    assert run(throttle.blocked_for("1.2.3.4")) == 60


def test_every_address_has_its_own_count():
    throttle = AuthThrottle(FakeRedis(), max_failures=1, window_seconds=60)
    run(throttle.record_failure("1.1.1.1"))
    assert run(throttle.blocked_for("1.1.1.1")) == 60
    assert run(throttle.blocked_for("2.2.2.2")) == 0


def test_redis_down_lets_requests_through():
    fake = FakeRedis()
    throttle = AuthThrottle(fake, max_failures=1, window_seconds=60)
    run(throttle.record_failure("1.1.1.1"))
    fake.down = True
    assert run(throttle.blocked_for("1.1.1.1")) == 0
    run(throttle.record_failure("1.1.1.1"))  # does not raise


def test_a_switched_off_brake_does_nothing():
    fake = FakeRedis()
    throttle = AuthThrottle(fake, max_failures=1, window_seconds=60, enabled=False)
    run(throttle.record_failure("1.1.1.1"))
    assert fake.values == {} and run(throttle.blocked_for("1.1.1.1")) == 0


def make_client(monkeypatch, max_failures=3):
    monkeypatch.setattr("app.core.auth_throttle.auth_throttle", AuthThrottle(FakeRedis(), max_failures=max_failures, window_seconds=60))
    hits = []

    async def check(request):
        hits.append(1)
        if request.headers.get("x-fail"):
            return JSONResponse({"detail": "bad key"}, status_code=401)
        return JSONResponse({"ok": True})

    async def other(request):
        return JSONResponse({"detail": "nope"}, status_code=401)

    app = Starlette(
        routes=[Route("/v1/check", check), Route("/other", other)],
        middleware=[Middleware(AuthFailureMiddleware)],
    )
    return TestClient(app), hits


def test_wrong_keys_lead_to_429_without_reaching_the_application(monkeypatch):
    client, hits = make_client(monkeypatch)
    for _ in range(3):
        assert client.get("/v1/check", headers={"X-Fail": "1"}).status_code == 401
    blocked = client.get("/v1/check")  # even a good request from the same address
    assert blocked.status_code == 429 and blocked.headers["retry-after"] == "60"
    assert len(hits) == 3


def test_good_requests_are_not_counted(monkeypatch):
    client, _ = make_client(monkeypatch, max_failures=2)
    for _ in range(5):
        assert client.get("/v1/check").status_code == 200
    assert client.get("/v1/check", headers={"X-Fail": "1"}).status_code == 401
    assert client.get("/v1/check").status_code == 200


def test_only_the_gateway_routes_are_watched(monkeypatch):
    client, _ = make_client(monkeypatch, max_failures=2)
    for _ in range(5):
        assert client.get("/other").status_code == 401
    assert client.get("/v1/check").status_code == 200