"""Unified AI client supporting OpenAI and Google Gemini."""
import json
from typing import Optional

from app.core.config import get_settings


class AIClient:
    """Abstraction over OpenAI and Gemini APIs."""

    def __init__(self):
        self.settings = get_settings()
        self.provider = self.settings.ai_provider  # "openai" or "gemini"

    async def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.5,
        json_response: bool = True,
    ) -> str:
        """Generate a response from the configured AI provider."""
        if self.provider == "gemini":
            return await self._gemini_generate(system_prompt, user_prompt, temperature)
        elif self.provider == "claude":
            return await self._claude_generate(system_prompt, user_prompt, temperature)
        else:
            return await self._openai_generate(system_prompt, user_prompt, temperature, json_response)

    async def _openai_generate(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        json_response: bool,
    ) -> str:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=self.settings.openai_api_key)
        kwargs: dict = {
            "model": self.settings.openai_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
        }
        if json_response:
            kwargs["response_format"] = {"type": "json_object"}

        response = await client.chat.completions.create(**kwargs)
        return response.choices[0].message.content or "{}"

    async def _claude_generate(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
    ) -> str:
        """Generate using Anthropic Claude API."""
        import httpx

        api_key = self.settings.claude_api_key
        model = self.settings.claude_model

        url = "https://api.anthropic.com/v1/messages"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }

        payload = {
            "model": model,
            "max_tokens": 4096,
            "temperature": temperature,
            "system": system_prompt + "\n\nAlways respond with valid JSON only. No markdown, no explanation outside JSON.",
            "messages": [
                {"role": "user", "content": user_prompt},
            ],
        }

        import asyncio
        for attempt in range(3):
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(url, headers=headers, json=payload)
                if response.status_code == 429:
                    wait_time = (attempt + 1) * 5
                    await asyncio.sleep(wait_time)
                    continue
                response.raise_for_status()
                data = response.json()

            # Extract text from Claude response
            content = data.get("content", [])
            if content:
                return content[0].get("text", "{}")
            return "{}"

        raise Exception("Claude API rate limited after 3 retries. Please try again in a moment.")

    async def _gemini_generate(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
    ) -> str:
        import httpx

        api_key = self.settings.gemini_api_key
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"

        payload = {
            "contents": [
                {"role": "user", "parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}
            ],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }

        # Retry up to 3 times with backoff for rate limits
        import asyncio
        for attempt in range(3):
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(url, json=payload)
                if response.status_code == 429:
                    wait_time = (attempt + 1) * 5  # 5, 10, 15 seconds
                    await asyncio.sleep(wait_time)
                    continue
                response.raise_for_status()
                data = response.json()

            # Extract text from Gemini response
            candidates = data.get("candidates", [])
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                if parts:
                    return parts[0].get("text", "{}")
            return "{}"

        raise Exception("Gemini API rate limited after 3 retries. Please try again in a moment.")

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.5,
    ) -> dict:
        """Generate and parse JSON response."""
        raw = await self.generate(system_prompt, user_prompt, temperature, json_response=True)
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            # Try to extract JSON from the response
            start = raw.find('{')
            end = raw.rfind('}') + 1
            if start >= 0 and end > start:
                return json.loads(raw[start:end])
            return {}
