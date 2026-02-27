"""Template suggestion prompt builder and parser.

Sends only template descriptions + keywords to AI (no SQL for security).
Uses co-occurrence data for contextual ranking boost.
"""
from __future__ import annotations

import json
from typing import Any

from common.logger import get_logger

logger = get_logger(__name__)


def build_suggest_templates_prompt(
    user_input: str,
    templates: list[dict[str, Any]],
    cooccurrence: list[dict[str, Any]],
) -> str:
    """Build a prompt for template suggestion.

    Args:
        user_input: User's natural language description of what they want.
        templates: List of {templateId, templateName, businessCategory, description, keywords}.
        cooccurrence: List of {templateA, templateB, count} pairs.

    Returns:
        Formatted prompt string.
    """
    # Format templates for the prompt
    template_list = "\n".join(
        f"- ID: {t['templateId']}\n"
        f"  名前: {t['templateName']}\n"
        f"  カテゴリ: {t.get('businessCategory', '')}\n"
        f"  説明: {t.get('description', '')}\n"
        f"  キーワード: {', '.join(t.get('keywords', []))}"
        for t in templates
    )

    # Format co-occurrence for context
    cooc_text = ""
    if cooccurrence:
        cooc_lines = [
            f"  {c['templateA']} + {c['templateB']} → {c['count']}回"
            for c in cooccurrence[:10]  # Top 10
        ]
        cooc_text = (
            "\n\n【よく一緒に使われるテンプレートの組み合わせ】\n"
            + "\n".join(cooc_lines)
        )

    prompt = f"""あなたは製造業向けダッシュボード構築アシスタントです。
ユーザーの要望に最も適したテンプレートを提案してください。

【利用可能なテンプレート一覧】
{template_list}
{cooc_text}

【ユーザーの要望】
{user_input}

以下のJSON形式で回答してください。最大5件まで、関連度スコア(0.0-1.0)の高い順に並べてください。
```json
{{
  "suggestions": [
    {{
      "templateId": "テンプレートID",
      "score": 0.95,
      "reason": "このテンプレートを推薦する理由（日本語、1-2文）"
    }}
  ]
}}
```

注意事項:
- ユーザーの要望と直接関連するテンプレートを優先してください
- よく一緒に使われる組み合わせがある場合は、その情報も考慮してください
- スコアが0.5未満のテンプレートは含めないでください
- 必ずJSON形式のみで回答してください"""

    return prompt


def parse_suggest_templates_response(
    response: str,
    templates: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Parse the AI response into a structured suggestion list.

    Falls back to keyword matching if AI response is malformed.
    """
    try:
        # Try to extract JSON from response
        json_match = _extract_json(response)
        if json_match:
            data = json.loads(json_match)
            suggestions = data.get("suggestions", [])

            # Validate template IDs
            valid_ids = {t["templateId"] for t in templates}
            validated = [
                s for s in suggestions
                if s.get("templateId") in valid_ids
            ]

            if validated:
                return validated

    except (json.JSONDecodeError, KeyError, TypeError) as e:
        logger.warning("Failed to parse AI suggest response", extra={"error": str(e)})

    # Fallback: simple keyword matching
    logger.info("Using fallback keyword matching for template suggestion")
    return _fallback_keyword_match(response, templates)


def _extract_json(text: str) -> str | None:
    """Extract JSON block from text (handles ```json``` wrapper)."""
    # Try ```json...``` block
    import re
    match = re.search(r"```json\s*(.*?)\s*```", text, re.DOTALL)
    if match:
        return match.group(1)

    # Try raw JSON object
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        return match.group(0)

    return None


def _fallback_keyword_match(
    user_input: str,
    templates: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Simple keyword matching fallback."""
    input_lower = user_input.lower()
    results = []

    for t in templates:
        score = 0.0
        keywords = t.get("keywords", [])
        description = t.get("description", "").lower()
        name = t.get("templateName", "").lower()

        for kw in keywords:
            if kw.lower() in input_lower:
                score += 0.3

        if any(word in description for word in input_lower.split()):
            score += 0.2

        if any(word in name for word in input_lower.split()):
            score += 0.2

        score = min(score, 1.0)

        if score >= 0.2:
            results.append({
                "templateId": t["templateId"],
                "score": round(score, 2),
                "reason": f"キーワードマッチ: {t['templateName']}",
            })

    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:5]
