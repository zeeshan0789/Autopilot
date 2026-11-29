"""Limits on the size of a request, for every key. A request with a huge prompt, thousands of messages
or a huge max_tokens is refused before any model is called."""

from fastapi import HTTPException

from app.settings import MAX_MESSAGES, MAX_PROMPT_CHARS, MAX_TOKENS_HARD_CAP


def enforce_request_limits(request, api_key) -> None:
    if len(request.messages) > MAX_MESSAGES:
        raise HTTPException(status_code=400, detail=f"too many messages (at most {MAX_MESSAGES})")

    characters = sum(len(m.content or "") for m in request.messages)
    if characters > MAX_PROMPT_CHARS:
        raise HTTPException(
            status_code=413,
            detail=f"the messages are too long (at most {MAX_PROMPT_CHARS} characters in all)",
        )

    if request.max_tokens is not None:
        # The limit of the account first: it is the more specific one
        if api_key.max_tokens_cap and request.max_tokens > api_key.max_tokens_cap:
            raise HTTPException(
                status_code=400,
                detail=f"max_tokens is above the limit of this account ({api_key.max_tokens_cap})",
            )
        if request.max_tokens > MAX_TOKENS_HARD_CAP:
            raise HTTPException(
                status_code=400,
                detail=f"max_tokens is above the limit of this service ({MAX_TOKENS_HARD_CAP})",
            )