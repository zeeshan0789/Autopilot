import asyncio
import logging
from starlette.middleware.cors import CORSMiddleware
from app.settings import CORS_ORIGINS
from contextlib import asynccontextmanager
from app.core.auth_throttle import AuthFailureMiddleware
from app.core.body_limit import BodyLimitMiddleware
from app.settings import MAX_BODY_BYTES

from fastapi import FastAPI

from app.api.chat import router as chat_router
from app.cache.runtime import cache_service
from app.core.rate_limit import limiter
from app.mlrouter.runtime import ml_runtime


logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):

    try:
        await limiter.client.ping()
        logger.info("Redis connected: rate limiting ON")
    except Exception as e:
        logger.warning(
            "Redis not reachable (%s). Rate limiting is OFF (fail open). "
            "Run docker compose up -d and check REDIS_URL.",
            e,
        )


    if cache_service.settings.enabled:
        try:
            await asyncio.to_thread(cache_service.warm_up)
            logger.info("Semantic cache ready (embedding model loaded)")
        except Exception as e:
            logger.warning(
                "Semantic cache warm up failed (%s). Requests will keep failing open.", e
            )
    else:
        logger.info("Semantic cache is disabled in config/cache.yaml")
    yield

    if ml_runtime.settings.enabled:
        try:
            await asyncio.to_thread(ml_runtime.warm_up)
        except Exception as e:
            logger.warning("Learned router warm up failed (%s)", e)
        else:
            if ml_runtime.available:
                logger.info("Learned router ready: model '%s' is routed by it", ml_runtime.settings.alias)
            else:
                logger.warning("Learned router unavailable: model '%s' uses the rule policy", ml_runtime.settings.alias)

app = FastAPI(title="Autopilot Gateway", lifespan=lifespan)

app.add_middleware(AuthFailureMiddleware)
app.add_middleware(BodyLimitMiddleware, max_bytes=MAX_BODY_BYTES)

EXPOSED_HEADERS = [
    "X-Request-ID",
    "X-Autopilot-Cache",
    "X-Autopilot-Provider",
    "X-Autopilot-Model",
    "X-Autopilot-Fallback",
    "X-Autopilot-Route",
    "X-Autopilot-Routed-Model",
    "X-Autopilot-Prompt",
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-Quota-Limit",
    "X-Quota-Remaining",
    "Retry-After",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=EXPOSED_HEADERS,
    max_age=600,
)

app.include_router(chat_router)


@app.get("/health")
def health():
    return {"status": "ok"}