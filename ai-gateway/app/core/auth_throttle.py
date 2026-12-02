"""A brake on wrong API keys. Every 401 on /v1/ counts against the address of the client in Redis. After too
many in the window the address gets 429 at once, without a database lookup, so that someone who tries
millions of keys cannot keep the database busy. If Redis is down the brake lets requests through."""

import logging

from redis import asyncio as aioredis
from redis.exceptions import RedisError
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.settings import AUTH_FAILURES_MAX, AUTH_FAILURES_WINDOW_SECONDS, REDIS_URL, TRUSTED_PROXY_HOPS

logger = logging.getLogger("autopilot.auth_throttle")


def client_ip(request, hops: int = 0) -> str:
    """The address of the client. Each of the `hops` trusted proxies adds the address it saw to the end of
    X-Forwarded-For, so the entry that many places from the right is the real client. Entries further to the
    left were written by the client itself and are never trusted."""
    peer = request.client.host if request.client else "unknown"
    if hops <= 0:
        return peer
    header = request.headers.get("x-forwarded-for", "")
    entries = [part.strip() for part in header.split(",") if part.strip()]
    if len(entries) < hops:
        return peer
    return entries[-hops]

class AuthThrottle:
    def __init__(self, client, max_failures: int = AUTH_FAILURES_MAX, window_seconds: int = AUTH_FAILURES_WINDOW_SECONDS, enabled: bool = True):
        self.client = client
        self.max_failures = max_failures
        self.window_seconds = window_seconds
        self.enabled = enabled

    @staticmethod
    def _key(ip: str) -> str:
        return f"authfail:{ip}"

    async def blocked_for(self, ip: str) -> int:
        """The seconds that this address must wait, 0 when it is not blocked."""
        if not self.enabled:
            return 0
        try:
            raw = await self.client.get(self._key(ip))
            if raw is None or int(raw) < self.max_failures:
                return 0
            ttl = await self.client.ttl(self._key(ip))
        except (RedisError, OSError, ValueError) as e:
            logger.warning("auth throttle: Redis unavailable (%s), request allowed", e)
            return 0
        return ttl if ttl and ttl > 0 else self.window_seconds

    async def record_failure(self, ip: str) -> None:
        if not self.enabled:
            return
        try:
            await self.client.incr(self._key(ip))
            await self.client.expire(self._key(ip), self.window_seconds)  # the window restarts at every failure
        except (RedisError, OSError) as e:
            logger.warning("auth throttle: Redis unavailable (%s), failure not counted", e)


auth_throttle = AuthThrottle(aioredis.from_url(REDIS_URL, socket_connect_timeout=1, socket_timeout=1))


class AuthFailureMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        if not request.url.path.startswith("/v1/"):
            return await call_next(request)

        ip = client_ip(request, TRUSTED_PROXY_HOPS)
        wait = await auth_throttle.blocked_for(ip)
        if wait:
            return JSONResponse(
                {"detail": "too many wrong API keys from this address, try again later"},
                status_code=429,
                headers={"Retry-After": str(wait)},
            )

        response = await call_next(request)
        if response.status_code == 401:
            await auth_throttle.record_failure(ip)
        return response