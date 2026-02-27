"""Dashboard title generation prompt builder and parser.

Uses lightweight AI (Haiku 4.5) to generate natural Japanese
dashboard titles from template names, parameters, and graph titles.
"""
from __future__ import annotations

from typing import Any

from common.logger import get_logger

logger = get_logger(__name__)


def build_generate_title_prompt(
    template_names: list[str],
    parameters: dict[str, Any],
    graph_titles: list[str],
) -> str:
    """Build a prompt for dashboard title generation.

    Args:
        template_names: Names of templates used in the dashboard.
        parameters: Dashboard parameters (dates, factory, line, etc.).
        graph_titles: Titles of individual graphs on the dashboard.

    Returns:
        Formatted prompt string.
    """
    templates_text = "、".join(template_names) if template_names else "未指定"
    graphs_text = "、".join(graph_titles) if graph_titles else "未指定"

    # Extract readable parameter info
    param_parts = []
    if parameters.get("sta_no1"):
        param_parts.append(f"工場: {parameters['sta_no1']}")
    if parameters.get("sta_no2"):
        param_parts.append(f"ライン: {parameters['sta_no2']}")
    if parameters.get("start_date") and parameters.get("end_date"):
        param_parts.append(f"期間: {parameters['start_date']}〜{parameters['end_date']}")
    elif parameters.get("start_date"):
        param_parts.append(f"日付: {parameters['start_date']}")

    params_text = "、".join(param_parts) if param_parts else "未指定"

    prompt = f"""以下の情報から、製造業向けダッシュボードの簡潔な日本語タイトルを1つ生成してください。

【使用テンプレート】{templates_text}
【グラフタイトル】{graphs_text}
【パラメータ】{params_text}

ルール:
- 20〜40文字程度の自然な日本語タイトル
- 工場名、期間、分析内容が分かるようにする
- 「ダッシュボード」という語を含めてよい
- タイトルのみを出力し、説明や引用符は不要"""

    return prompt


def parse_generate_title_response(response: str) -> str:
    """Parse the AI response to extract a title string.

    Returns a cleaned title, falling back to a default if parsing fails.
    """
    # Clean up response
    title = response.strip()

    # Remove any surrounding quotes
    if title.startswith(("「", "『", '"', "'")) and title.endswith(("」", "』", '"', "'")):
        title = title[1:-1]

    # Remove markdown formatting if present
    title = title.replace("**", "").replace("*", "")

    # Take first line only
    title = title.split("\n")[0].strip()

    # Validate reasonable length
    if not title or len(title) < 3:
        title = "無題のダッシュボード"
    elif len(title) > 80:
        title = title[:77] + "..."

    return title
