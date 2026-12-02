from pathlib import Path

import yaml
from dotenv import load_dotenv

# ai-gateway/ ka raasta (settings.py se do folder upar)
BASE_DIR = Path(__file__).resolve().parent.parent

# .env se keys environment mein load ho jati hain
load_dotenv(BASE_DIR / ".env")

DEFAULT_CONFIG_PATH = BASE_DIR / "config" / "providers.yaml"


def _load_yaml(path: Path | None = None) -> dict:
    path = path or DEFAULT_CONFIG_PATH
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


def load_providers_config(path: Path | None = None) -> list[dict]:
    return _load_yaml(path)["providers"]


def load_fallbacks_config(path: Path | None = None) -> dict[str, list[str]]:
    return _load_yaml(path).get("fallbacks") or {}

import os

REDIS_URL = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379/0")

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql+asyncpg://autopilot:autopilot_dev@127.0.0.1:5432/autopilot",
)

PRICING_PATH = BASE_DIR / "config" / "pricing.yaml"


def load_pricing_config(path: Path | None = None) -> dict:
    return _load_yaml(path or PRICING_PATH)

CACHE_CONFIG_PATH = BASE_DIR / "config" / "cache.yaml"


def load_cache_config(path: Path | None = None) -> dict:
    return _load_yaml(path or CACHE_CONFIG_PATH).get("cache") or {}

POLICY_CONFIG_PATH = BASE_DIR / "config" / "policy.yaml"


def load_policy_config(path: Path | None = None) -> dict:
    return _load_yaml(path or POLICY_CONFIG_PATH).get("policy") or {}

ROUTER_CONFIG_PATH = BASE_DIR / "config" / "router.yaml"


def load_router_config(path: Path | None = None) -> dict:
    return _load_yaml(path or ROUTER_CONFIG_PATH).get("router") or {}

# All members together may send this many requests a day (0 switches it off). Administrators and keys
# without an owner are not counted. It protects the free quota of the models behind the platform.
PLATFORM_DAILY_LIMIT = int(os.environ.get("PLATFORM_DAILY_LIMIT", "2000"))

# Limits that protect the memory of the gateway and the free model quota
MAX_BODY_BYTES = int(os.environ.get("MAX_BODY_BYTES", str(1024 * 1024)))
MAX_MESSAGES = int(os.environ.get("MAX_MESSAGES", "50"))
MAX_PROMPT_CHARS = int(os.environ.get("MAX_PROMPT_CHARS", "32000"))
MAX_TOKENS_HARD_CAP = int(os.environ.get("MAX_TOKENS_HARD_CAP", "8192"))

# After this many wrong API keys from one address in the window, that address gets 429 for a while
AUTH_FAILURES_MAX = int(os.environ.get("AUTH_FAILURES_MAX", "20"))
AUTH_FAILURES_WINDOW_SECONDS = int(os.environ.get("AUTH_FAILURES_WINDOW_SECONDS", "600"))

# How many reverse proxies stand in front of the gateway (0 when none). It decides which address counts
# as the address of the client in X-Forwarded-For, and so how the brake on wrong API keys works.
TRUSTED_PROXY_HOPS = int(os.environ.get("TRUSTED_PROXY_HOPS", "0"))