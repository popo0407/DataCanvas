"""Unit tests for AI Lambda prompts and parsing."""
from __future__ import annotations

import json
import pytest


class TestTemplateSuggestPrompt:
    """Tests for AI template suggestion prompt builder and parser."""

    def test_build_prompt(self):
        from functions.ai.prompts.template_suggest import build_suggest_templates_prompt

        templates = [
            {
                "templateId": "t_daily_production",
                "templateName": "日別生産数",
                "businessCategory": "生産",
                "description": "日別の生産数を集計します",
                "keywords": ["生産", "製造"],
            },
        ]
        cooccurrence = [
            {"templateA": "t_daily_production", "templateB": "t_defect_rate", "count": 42},
        ]

        prompt = build_suggest_templates_prompt("生産数を見たい", templates, cooccurrence)
        assert "生産数を見たい" in prompt
        assert "t_daily_production" in prompt
        assert "42" in prompt

    def test_parse_valid_response(self):
        from functions.ai.prompts.template_suggest import parse_suggest_templates_response

        templates = [
            {"templateId": "t_daily_production", "templateName": "日別生産数"},
            {"templateId": "t_defect_rate", "templateName": "工程別不良率"},
        ]

        ai_response = json.dumps({
            "suggestions": [
                {"templateId": "t_daily_production", "score": 0.95, "reason": "生産数のテンプレートです"},
                {"templateId": "t_defect_rate", "score": 0.70, "reason": "不良率も確認できます"},
            ]
        })

        result = parse_suggest_templates_response(ai_response, templates)
        assert len(result) == 2
        assert result[0]["templateId"] == "t_daily_production"
        assert result[0]["score"] == 0.95

    def test_parse_invalid_response_falls_back(self):
        from functions.ai.prompts.template_suggest import parse_suggest_templates_response

        templates = [
            {"templateId": "t_daily_production", "templateName": "日別生産数",
             "keywords": ["生産"], "description": "生産数集計"},
        ]

        result = parse_suggest_templates_response("not json", templates)
        # Fallback uses keyword matching; "not json" has no keywords so may be empty
        assert isinstance(result, list)

    def test_parse_json_in_markdown_block(self):
        from functions.ai.prompts.template_suggest import parse_suggest_templates_response

        templates = [{"templateId": "t_daily_production", "templateName": "日別生産数"}]

        ai_response = """```json
{
  "suggestions": [
    {"templateId": "t_daily_production", "score": 0.9, "reason": "テスト"}
  ]
}
```"""
        result = parse_suggest_templates_response(ai_response, templates)
        assert len(result) == 1
        assert result[0]["templateId"] == "t_daily_production"


class TestTitleGeneratePrompt:
    """Tests for AI title generation prompt builder and parser."""

    def test_build_prompt(self):
        from functions.ai.prompts.title_generate import build_generate_title_prompt

        prompt = build_generate_title_prompt(
            template_names=["日別生産数", "工程別不良率"],
            parameters={"sta_no1": "A", "start_date": "2026-02-16", "end_date": "2026-02-22"},
            graph_titles=["日別生産数推移", "工程別不良率"],
        )
        assert "日別生産数" in prompt
        assert "工場: A" in prompt

    def test_parse_response_strips_quotes(self):
        from functions.ai.prompts.title_generate import parse_generate_title_response

        assert parse_generate_title_response("「工場A 生産ダッシュボード」") == "工場A 生産ダッシュボード"

    def test_parse_response_fallback(self):
        from functions.ai.prompts.title_generate import parse_generate_title_response

        assert parse_generate_title_response("") == "無題のダッシュボード"


class TestChatPrompt:
    """Tests for AI chat prompt builder and parser."""

    def test_build_prompt(self):
        from functions.ai.prompts.chat_response import build_chat_prompt

        prompt = build_chat_prompt(
            message="グラフの種類を折れ線に変えて",
            history=[{"role": "user", "content": "棒グラフで表示して"}],
            context={"templateName": "日別生産数", "graphType": "bar"},
        )
        assert "折れ線" in prompt
        assert "棒グラフ" in prompt

    def test_parse_valid_response(self):
        from functions.ai.prompts.chat_response import parse_chat_response

        ai_response = json.dumps({
            "message": "グラフの種類を折れ線グラフに変更しました。",
            "actions": [{"type": "change_graph_type", "details": {"newType": "line"}}],
        })

        result = parse_chat_response(ai_response, {})
        assert result["message"] == "グラフの種類を折れ線グラフに変更しました。"
        assert len(result["actions"]) == 1
        assert result["actions"][0]["type"] == "change_graph_type"

    def test_parse_invalid_response_falls_back(self):
        from functions.ai.prompts.chat_response import parse_chat_response

        result = parse_chat_response("これはJSON形式ではありません", {})
        assert "message" in result
        assert result["actions"] == []
