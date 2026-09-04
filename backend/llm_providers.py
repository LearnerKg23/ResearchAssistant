from google import genai
from google.genai import types
import openai
import anthropic
from config import settings
from typing import AsyncGenerator

_active_provider: str = "gemini"

SYSTEM_PROMPT = (
    "You are a research assistant. Answer based ONLY on the provided context.\n"
    "Rules:\n"
    "1. Cite sources using [Source N] notation\n"
    "2. If context is insufficient, say so clearly\n"
    "3. Be thorough yet concise"
)


def get_active_provider() -> str:
    return _active_provider


def set_active_provider(provider: str):
    global _active_provider
    _active_provider = provider


def get_available_providers() -> list[str]:
    providers = []
    if settings.openai_api_key:
        providers.append("openai")
    if settings.gemini_api_key:
        providers.append("gemini")
    if settings.anthropic_api_key:
        providers.append("anthropic")
    return providers or ["gemini"]


async def _stream_openai(prompt: str, context: str) -> AsyncGenerator[str, None]:
    client = openai.AsyncOpenAI(api_key=settings.openai_api_key)
    stream = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": f"{SYSTEM_PROMPT}\n\nContext:\n{context}"},
            {"role": "user", "content": prompt},
        ],
        stream=True,
    )
    async for chunk in stream:
        if chunk.choices[0].delta.content:
            yield chunk.choices[0].delta.content


async def _stream_gemini(prompt: str, context: str) -> AsyncGenerator[str, None]:
    client = genai.Client(api_key=settings.gemini_api_key)
    stream = await client.aio.interactions.create(
        model="gemini-3.7-flash",
        input=f"Context:\n{context}\n\nQuestion: {prompt}",
        system_instruction=SYSTEM_PROMPT,
        stream=True
    )
    async for event in stream:
        if event.event_type == "step.delta" and event.delta.type == "text":
            yield event.delta.text


async def _stream_anthropic(prompt: str, context: str) -> AsyncGenerator[str, None]:
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    async with client.messages.stream(
        model="claude-sonnet-4-20250514",
        max_tokens=1024,
        system=f"{SYSTEM_PROMPT}\n\nContext:\n{context}",
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


_PROVIDERS = {
    "openai": _stream_openai,
    "gemini": _stream_gemini,
    "anthropic": _stream_anthropic,
}


async def stream_response(
    prompt: str, context: str
) -> AsyncGenerator[str, None]:
    fn = _PROVIDERS.get(_active_provider, _stream_gemini)
    async for token in fn(prompt, context):
        yield token
