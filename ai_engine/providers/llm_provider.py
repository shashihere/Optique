"""LLM provider abstraction and OpenRouter primary/fallback implementation."""
from __future__ import annotations

import logging
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

import httpx

logger = logging.getLogger(__name__)


@dataclass
class LLMResponse:
    """Structured response returned by any LLM provider."""

    content: str
    model_used: str
    latency_ms: float
    fallback_used: bool = False
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    rate_limited: bool = False
    error: str | None = None


class LLMProvider(ABC):
    """Provider interface decoupling chat logic from specific LLM APIs."""

    @abstractmethod
    async def generate(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        """Generate an assistant completion."""
        raise NotImplementedError


class OpenRouterProvider(LLMProvider):
    """OpenRouter OpenAI-compatible provider with fallback model & grounded degraded mode."""

    def __init__(
        self,
        api_key: str,
        primary_model: str,
        fallback_model: str,
        base_url: str = "https://openrouter.ai/api/v1",
        timeout_seconds: float = 25.0,
    ) -> None:
        self.api_key = api_key.strip()
        self.primary_model = primary_model
        self.fallback_model = fallback_model
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds

    async def _call_model(
        self,
        client: httpx.AsyncClient,
        model: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None,
        temperature: float,
    ) -> tuple[int, dict[str, Any]]:
        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": 900,
            "reasoning": {"enabled": False},
        }
        if tools:
            payload["tools"] = tools
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://lensly.local",
            "X-Title": "Lensly AI Eyewear Stylist",
        }
        resp = await client.post(
            f"{self.base_url}/chat/completions",
            headers=headers,
            json=payload,
        )
        if resp.status_code == 400:
            payload.pop("reasoning", None)
            resp = await client.post(
                f"{self.base_url}/chat/completions",
                headers=headers,
                json=payload,
            )
        data = resp.json() if resp.content else {}
        return resp.status_code, data

    async def generate(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> LLMResponse:
        start = time.perf_counter()
        if not self.api_key:
            return LLMResponse(
                content="",
                model_used="grounded-local-fallback",
                latency_ms=(time.perf_counter() - start) * 1000,
                fallback_used=True,
                error="OPENROUTER_API_KEY not configured",
            )

        models_to_try = [self.primary_model]
        if self.fallback_model and self.fallback_model != self.primary_model:
            models_to_try.append(self.fallback_model)

        last_err: str | None = None
        saw_rate_limit = False

        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            for idx, model in enumerate(models_to_try):
                try:
                    status_code, data = await self._call_model(client, model, messages, tools, temperature)
                    if status_code == 200 and data.get("choices"):
                        choice = data["choices"][0]["message"]
                        content = (choice.get("content") or "").strip()
                        tool_calls = choice.get("tool_calls") or []
                        if content or tool_calls:
                            return LLMResponse(
                                content=content,
                                model_used=data.get("model") or model,
                                latency_ms=(time.perf_counter() - start) * 1000,
                                fallback_used=idx > 0,
                                tool_calls=tool_calls,
                            )
                        last_err = f"Empty completion from {model}"
                        logger.warning(last_err)
                        continue
                    if status_code == 429:
                        saw_rate_limit = True
                        last_err = f"Rate limit (429) on {model}"
                        logger.warning(last_err)
                        continue
                    last_err = f"HTTP {status_code} from {model}: {data.get('error', '')}"
                    logger.warning(last_err)
                except Exception as exc:
                    last_err = f"OpenRouter request error on {model}: {exc}"
                    logger.warning(last_err)

        return LLMResponse(
            content="",
            model_used="grounded-local-fallback",
            latency_ms=(time.perf_counter() - start) * 1000,
            fallback_used=True,
            rate_limited=saw_rate_limit,
            error=last_err,
        )
