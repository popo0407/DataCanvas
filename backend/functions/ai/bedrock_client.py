"""Amazon Bedrock client for AI inference.

Uses inference profiles in us-west-2 (Oregon) region.
- Standard: US Claude Sonnet 4.5 (complex reasoning, chat)
- Light: US Claude Haiku 4.5 (fast, simple tasks like title gen / template matching)
"""
from __future__ import annotations

import json
from typing import Any

import boto3

from common.config import get_config
from common.logger import get_logger

logger = get_logger(__name__)


class BedrockClient:
    """Bedrock Runtime client using inference profiles."""

    def __init__(self) -> None:
        cfg = get_config()
        self._client = boto3.client(
            "bedrock-runtime",
            region_name=cfg.bedrock_region,  # us-west-2
        )
        self._models = {
            "standard": cfg.bedrock_sonnet_model_id,  # Sonnet 4.5
            "light": cfg.bedrock_haiku_model_id,       # Haiku 4.5
        }

    def invoke(
        self,
        prompt: str,
        *,
        model_tier: str = "standard",
        max_tokens: int = 2048,
        temperature: float = 0.3,
        system: str | None = None,
    ) -> str:
        """Invoke a Bedrock model using the Converse API.

        Args:
            prompt: The user prompt text.
            model_tier: 'standard' (Sonnet) or 'light' (Haiku).
            max_tokens: Maximum tokens to generate.
            temperature: Sampling temperature.
            system: Optional system prompt.

        Returns:
            The model's text response.
        """
        model_id = self._models.get(model_tier, self._models["standard"])

        messages = [
            {
                "role": "user",
                "content": [{"text": prompt}],
            }
        ]

        kwargs: dict[str, Any] = {
            "modelId": model_id,
            "messages": messages,
            "inferenceConfig": {
                "maxTokens": max_tokens,
                "temperature": temperature,
            },
        }

        if system:
            kwargs["system"] = [{"text": system}]

        logger.info("Bedrock invoke", extra={
            "model": model_id,
            "tier": model_tier,
            "promptLen": len(prompt),
        })

        response = self._client.converse(**kwargs)

        # Extract text from response
        output = response.get("output", {})
        message = output.get("message", {})
        content_blocks = message.get("content", [])

        text_parts = []
        for block in content_blocks:
            if "text" in block:
                text_parts.append(block["text"])

        result = "\n".join(text_parts)

        logger.info("Bedrock response", extra={
            "model": model_id,
            "responseLen": len(result),
            "usage": response.get("usage", {}),
        })

        return result
