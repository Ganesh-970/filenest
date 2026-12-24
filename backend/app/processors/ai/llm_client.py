from __future__ import annotations

import httpx

from app.core.config import get_settings


class AINotConfiguredError(RuntimeError):
    """Raised when no LLM provider API key is configured in the environment."""


class AIProviderError(RuntimeError):
    """Raised when the configured LLM provider returns an error."""


def require_ai_config() -> dict[str, str]:
    settings = get_settings()
    info = settings.resolve_ai_provider()
    if not info["configured"]:
        raise AINotConfiguredError(
            "AI Studio requires an LLM API key configured on the backend. "
            "Set OPENAI_API_KEY, GEMINI_API_KEY, or ANTHROPIC_API_KEY in backend/.env and restart the server."
        )
    return {
        "provider": str(info["provider"]),
        "model": str(info["model"]),
    }


async def generate_completion(
    *,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
    max_tokens: int = 2000,
) -> tuple[str, dict[str, str]]:
    """Call the configured LLM provider using httpx. Returns (text, provider_meta)."""
    settings = get_settings()
    cfg = require_ai_config()
    provider = cfg["provider"]
    model = cfg["model"]

    async with httpx.AsyncClient(timeout=90.0) as client:
        if provider == "openai":
            base = settings.openai_base_url.rstrip("/")
            url = f"{base}/chat/completions"
            headers = {
                "Authorization": f"Bearer {settings.openai_api_key.strip()}",
                "Content-Type": "application/json",
            }
            payload = {
                "model": model,
                "temperature": temperature,
                "max_tokens": max_tokens,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            }
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code >= 400:
                detail = _safe_error_text(resp)
                raise AIProviderError(f"OpenAI-compatible API error ({resp.status_code}): {detail}")
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
            return str(text).strip(), cfg

        if provider == "gemini":
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            params = {"key": settings.gemini_api_key.strip()}
            payload = {
                "systemInstruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": {
                    "temperature": temperature,
                    "maxOutputTokens": max_tokens,
                },
            }
            resp = await client.post(url, params=params, json=payload)
            if resp.status_code >= 400:
                detail = _safe_error_text(resp)
                raise AIProviderError(f"Gemini API error ({resp.status_code}): {detail}")
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise AIProviderError("Gemini API returned no completion candidates.")
            parts = candidates[0].get("content", {}).get("parts", [])
            text = "".join(str(p.get("text", "")) for p in parts).strip()
            return text, cfg

        if provider == "anthropic":
            url = "https://api.anthropic.com/v1/messages"
            headers = {
                "x-api-key": settings.anthropic_api_key.strip(),
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            }
            payload = {
                "model": model,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "system": system_prompt,
                "messages": [{"role": "user", "content": user_prompt}],
            }
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code >= 400:
                detail = _safe_error_text(resp)
                raise AIProviderError(f"Anthropic API error ({resp.status_code}): {detail}")
            data = resp.json()
            blocks = data.get("content") or []
            text = "".join(str(b.get("text", "")) for b in blocks if b.get("type") == "text").strip()
            return text, cfg

    raise AINotConfiguredError(f"Unsupported AI provider '{provider}'.")


def _safe_error_text(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        if isinstance(body, dict):
            err = body.get("error")
            if isinstance(err, dict):
                return str(err.get("message") or err)[:240]
            if err:
                return str(err)[:240]
    except Exception:
        pass
    return resp.text[:240]
