import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.auth import ApiKeyInfo
from app.core.limits import enforce_request_limits
from app.core.quota import QuotaResult
from app.main import app
from app.schemas.openai import ChatCompletionRequest

client = TestClient(app)

LEGACY = ApiKeyInfo(key_id="cccccccc", name="old", rate_limit_per_min=60)
OWNED = ApiKeyInfo(key_id="aaaaaaaa", name="a", rate_limit_per_min=60, user_id=1, daily_request_limit=100, max_tokens_cap=100)


class FakeKeys:
    def __init__(self, infos):
        self.infos = infos

    async def authenticate(self, key):
        return self.infos.get(key)


class FakeQuota:
    async def consume(self, user_id, limit):
        return QuotaResult(True, limit, limit - 1, 3600)

    async def consume_platform(self, limit):
        return QuotaResult(True, limit, limit - 1, 3600)


@pytest.fixture(autouse=True)
def small_limits_and_fake_keys(monkeypatch):
    monkeypatch.setattr("app.core.limits.MAX_MESSAGES", 3)
    monkeypatch.setattr("app.core.limits.MAX_PROMPT_CHARS", 50)
    monkeypatch.setattr("app.core.limits.MAX_TOKENS_HARD_CAP", 1000)
    monkeypatch.setattr("app.core.auth.key_store", FakeKeys({"ap-old": LEGACY, "ap-owned": OWNED}))
    monkeypatch.setattr("app.core.rate_limit.quota_limiter", FakeQuota())


def request_of(messages=1, characters=2, **extra):
    body = [{"role": "user", "content": "x" * characters} for _ in range(messages)]
    return ChatCompletionRequest(model="mock", messages=body, **extra)


def refused(request, key=LEGACY):
    with pytest.raises(HTTPException) as caught:
        enforce_request_limits(request, key)
    return caught.value


def test_a_request_within_the_limits_passes():
    enforce_request_limits(request_of(messages=3, characters=16, max_tokens=1000), LEGACY)


def test_too_many_messages_are_refused():
    error = refused(request_of(messages=4))
    assert error.status_code == 400 and "at most 3" in error.detail


def test_too_many_characters_in_all_are_refused():
    enforce_request_limits(request_of(messages=2, characters=25), LEGACY)  # exactly 50
    assert refused(request_of(messages=2, characters=26)).status_code == 413


def test_the_cap_of_the_service_applies_to_every_key():
    enforce_request_limits(request_of(max_tokens=1000), LEGACY)
    error = refused(request_of(max_tokens=1001))
    assert error.status_code == 400 and "this service" in error.detail and "1000" in error.detail


def test_the_limit_of_the_account_is_checked_first():
    error = refused(request_of(max_tokens=101), OWNED)
    assert "this account" in error.detail and "100" in error.detail
    assert "this account" in refused(request_of(max_tokens=5000), OWNED).detail
    enforce_request_limits(request_of(max_tokens=100), OWNED)
    enforce_request_limits(request_of(), OWNED)  # no max_tokens at all is fine


def post(key, messages=None, **extra):
    body = {"model": "mock", "messages": messages or [{"role": "user", "content": "hi"}], **extra}
    return client.post("/v1/chat/completions", json=body, headers={"Authorization": f"Bearer {key}"})


def test_the_limits_are_enforced_on_the_endpoint():
    assert post("ap-old", [{"role": "user", "content": "a"}] * 4).status_code == 400
    assert post("ap-old", [{"role": "user", "content": "x" * 51}]).status_code == 413
    assert post("ap-old", max_tokens=1001).status_code == 400
    assert post("ap-old", max_tokens=1000).status_code == 200
    over = post("ap-owned", max_tokens=101)
    assert over.status_code == 400 and "this account" in over.json()["detail"]
    assert post("ap-owned", max_tokens=100).status_code == 200