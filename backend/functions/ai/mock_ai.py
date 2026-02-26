"""Mock AI client for local development without Bedrock.

Returns plausible canned responses for each AI feature,
allowing frontend integration testing without real AI calls.
"""
from __future__ import annotations

import json

from common.logger import get_logger

logger = get_logger(__name__)

# Pre-built responses per prompt category
_MOCK_SUGGEST_RESPONSE = json.dumps({
    "suggestions": [
        {"templateId": "t_daily_production", "score": 0.95, "reason": "生産数に関するテンプレートです。日別の生産実績を確認できます。"},
        {"templateId": "t_defect_rate", "score": 0.80, "reason": "品質管理に関連して、工程別不良率も確認することをお勧めします。"},
        {"templateId": "t_trouble_count", "score": 0.60, "reason": "設備トラブルの件数推移も合わせて確認できます。"},
    ]
})

_MOCK_TITLE = "工場A 2月第3週 生産実績ダッシュボード"

_MOCK_CHAT_RESPONSE = json.dumps({
    "message": "グラフの表示期間を変更しました。他に修正したい点はありますか？",
    "actions": [],
})


class MockAIClient:
    """Drop-in replacement for BedrockClient that returns canned responses."""

    def invoke(
        self,
        prompt: str,
        *,
        model_tier: str = "standard",
        max_tokens: int = 2048,
        temperature: float = 0.3,
        system: str | None = None,
    ) -> str:
        """Return a mock response based on prompt content."""
        logger.info("MockAI invoke", extra={
            "tier": model_tier,
            "promptLen": len(prompt),
        })

        prompt_lower = prompt.lower()

        # Detect prompt type by markers
        if "テンプレート" in prompt_lower and ("提案" in prompt_lower or "suggest" in prompt_lower):
            return _MOCK_SUGGEST_RESPONSE

        if "タイトル" in prompt_lower and ("生成" in prompt_lower or "generate" in prompt_lower):
            return _MOCK_TITLE

        # Default: chat response
        return _MOCK_CHAT_RESPONSE
