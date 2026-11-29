import pytest
import types

from app.cache.service import CacheService, CacheSettings
from app.core.auth import KeyStore
from app.core.rate_limit import RateLimitResult


class AllowAllLimiter:
    async def check(self, key_id: str, limit: int) -> RateLimitResult:
        return RateLimitResult(True, limit, limit, 0)


class UnusedEmbedder:
    dimension = 4

    def encode(self, text):
        raise AssertionError("the embedder must not be used when the cache is disabled")


@pytest.fixture(autouse=True)
def no_real_redis(monkeypatch):
    """Most tests do not need Redis. Real rate limit tests live in test_rate_limit.py."""
    monkeypatch.setattr("app.core.rate_limit.limiter", AllowAllLimiter())


@pytest.fixture(autouse=True)
def cache_off_by_default(monkeypatch):
    """Tests that are not about the cache must not load the embedding model.

    Cache tests install their own service on top of this one.
    """
    service = CacheService(CacheSettings(enabled=False), UnusedEmbedder())
    monkeypatch.setattr("app.api.chat.cache_service", service)
    return service


@pytest.fixture(autouse=True)
def traces(monkeypatch):
    """Collect traces in a list instead of writing them to Postgres."""
    collected = []
    monkeypatch.setattr("app.api.chat.schedule_trace", collected.append)
    return collected


@pytest.fixture
def api_key(tmp_path, monkeypatch):
    """Give each test its own temporary key store and one valid key."""
    store = KeyStore(tmp_path / "keys.json")
    key = store.create("test-key")
    monkeypatch.setattr("app.core.auth.key_store", store)
    return key

class DisabledMlRuntime:
    """Stands in for the learned router in tests that are not about it."""

    settings = types.SimpleNamespace(enabled=False, alias="smart", shadow=False)

    def decide(self, messages):
        raise AssertionError("the learned router must not run in tests that are not about it")


@pytest.fixture(autouse=True)
def ml_router_off(monkeypatch):
    monkeypatch.setattr("app.api.chat.ml_runtime", DisabledMlRuntime())

@pytest.fixture(autouse=True)
def auth_throttle_off(monkeypatch):
    """The brake on wrong keys uses Redis and remembers addresses: tests that send wrong keys must not leave a memory behind."""
    from app.core.auth_throttle import auth_throttle

    monkeypatch.setattr(auth_throttle, "enabled", False)    