"""Chat conversation prompt builder and parser.

Uses Sonnet 4.5 for complex reasoning about user intent
when modifying dashboards through conversation.
"""
from __future__ import annotations

import json
from typing import Any

from common.logger import get_logger

logger = get_logger(__name__)


def build_chat_prompt(
    message: str,
    history: list[dict[str, str]],
    context: dict[str, Any],
) -> str:
    """Build a chat prompt for dashboard modification.

    Args:
        message: Current user message.
        history: Previous chat messages [{role, content}].
        context: Current dashboard context (template info, graph settings, etc.).

    Returns:
        Formatted prompt string.
    """
    # Build history text
    history_text = ""
    if history:
        history_lines = []
        for h in history[-10:]:  # Last 10 messages
            role_label = "ユーザー" if h["role"] == "user" else "AI"
            history_lines.append(f"{role_label}: {h['content']}")
        history_text = "\n".join(history_lines)

    # Build context text
    context_text = ""
    if context:
        context_parts = []
        if context.get("templateName"):
            context_parts.append(f"テンプレート: {context['templateName']}")
        if context.get("graphType"):
            context_parts.append(f"グラフ種別: {context['graphType']}")
        if context.get("currentParameters"):
            params = context["currentParameters"]
            context_parts.append(f"現在のパラメータ: {json.dumps(params, ensure_ascii=False)}")
        if context.get("availableColumns"):
            cols = [c.get("displayName", c.get("key", "")) for c in context["availableColumns"]]
            context_parts.append(f"利用可能な列: {', '.join(cols)}")
        context_text = "\n".join(context_parts)

    prompt = f"""あなたは製造業向けダッシュボード構築アシスタントです。
ユーザーとの会話を通じて、ダッシュボードのグラフやパネルを修正・追加します。

【現在のダッシュボード情報】
{context_text if context_text else "（なし）"}

{"【会話履歴】" + chr(10) + history_text if history_text else ""}

【ユーザーのメッセージ】
{message}

以下のJSON形式で回答してください:
```json
{{
  "message": "ユーザーへの返答（日本語）",
  "actions": [
    {{
      "type": "modify_param" | "change_graph_type" | "add_graph" | "remove_graph" | "change_column" | "add_number_panel" | "none",
      "details": {{}}
    }}
  ]
}}
```

typeの説明:
- modify_param: パラメータ変更 → details: {{"paramName": "...", "newValue": "..."}}
- change_graph_type: グラフ種別変更 → details: {{"newType": "bar|line|pie|table"}}
- add_graph: グラフ追加 → details: {{"templateId": "...", "title": "..."}}
- remove_graph: グラフ削除 → details: {{"graphId": "..."}}
- change_column: 表示列変更 → details: {{"columnKey": "..."}}
- add_number_panel: 数値パネル追加 → details: {{"title": "...", "metric": "...", "columnKey": "..."}}
- none: アクション不要（情報提供のみ）

注意:
- 会話の文脈を踏まえて回答してください
- 曖昧な指示の場合は確認の質問をしてください（actions: [{{"type": "none"}}]）
- JSON形式のみで回答してください"""

    return prompt


def parse_chat_response(
    response: str,
    context: dict[str, Any],
) -> dict[str, Any]:
    """Parse the AI chat response into structured format.

    Returns:
        {message: str, actions: list[dict]}
    """
    try:
        # Extract JSON from response
        json_match = _extract_json(response)
        if json_match:
            data = json.loads(json_match)
            return {
                "message": data.get("message", "回答を生成できませんでした。"),
                "actions": data.get("actions", []),
            }
    except (json.JSONDecodeError, KeyError, TypeError) as e:
        logger.warning("Failed to parse AI chat response", extra={"error": str(e)})

    # Fallback: return raw text as message with no actions
    return {
        "message": response.strip() if response.strip() else "申し訳ございません。もう一度お試しください。",
        "actions": [],
    }


def _extract_json(text: str) -> str | None:
    """Extract JSON block from text."""
    import re

    match = re.search(r"```json\s*(.*?)\s*```", text, re.DOTALL)
    if match:
        return match.group(1)

    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        return match.group(0)

    return None
