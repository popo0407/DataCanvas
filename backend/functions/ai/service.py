"""AI service – orchestrates Bedrock calls for template suggestion, title generation, and chat."""
from __future__ import annotations

from typing import Any

from common.config import get_config
from common import dynamodb as db
from common.exceptions import ValidationError
from common.logger import get_logger
from functions.ai.bedrock_client import BedrockClient
from functions.ai.mock_ai import MockAIClient
from functions.ai import prompts

logger = get_logger(__name__)

TEMPLATE_TABLE = "templates"
COOCCURRENCE_TABLE = "cooccurrence"
CHAT_HISTORY_TABLE = "chat-history"


class AIService:
    """AI features powered by Amazon Bedrock."""

    def __init__(self) -> None:
        self._cfg = get_config()
        if self._cfg.use_mock_data:
            self._client: BedrockClient | MockAIClient = MockAIClient()
        else:
            self._client = BedrockClient()

    # ------------------------------------------------------------------
    # Template suggestion
    # ------------------------------------------------------------------
    def suggest_templates(self, body: dict, user: dict) -> dict[str, Any]:
        """Suggest templates based on user's natural language input.

        Only template descriptions and keywords are sent to AI (no SQL).
        The AI returns ranked template IDs with explanations.
        """
        user_input = body.get("input", "")
        if not user_input:
            raise ValidationError("input is required")

        # 1. Fetch all templates (descriptions + keywords only)
        templates = db.scan_all(TEMPLATE_TABLE)
        template_summaries = [
            {
                "templateId": t["templateId"],
                "templateName": t["templateName"],
                "businessCategory": t.get("businessCategory", ""),
                "description": t.get("description", ""),
                "keywords": t.get("keywords", []),
            }
            for t in templates
        ]

        # 2. Fetch co-occurrence data for ranking boost
        cooccurrence = db.scan_all(COOCCURRENCE_TABLE)

        # 3. Build prompt and invoke AI
        prompt = prompts.build_suggest_templates_prompt(
            user_input=user_input,
            templates=template_summaries,
            cooccurrence=cooccurrence,
        )

        response = self._client.invoke(
            prompt=prompt,
            model_tier="light",  # Haiku 4.5 — fast, cheap
            max_tokens=1024,
        )

        # 4. Parse AI response
        suggestions = prompts.parse_suggest_templates_response(
            response, template_summaries
        )

        return {"suggestions": suggestions}

    # ------------------------------------------------------------------
    # Title generation
    # ------------------------------------------------------------------
    def generate_title(self, body: dict, user: dict) -> dict[str, Any]:
        """Generate a natural Japanese title for a dashboard.

        Uses lightweight AI (Haiku 4.5) since this is a simple task.
        """
        template_names = body.get("templateNames", [])
        parameters = body.get("parameters", {})
        graph_titles = body.get("graphTitles", [])

        prompt = prompts.build_generate_title_prompt(
            template_names=template_names,
            parameters=parameters,
            graph_titles=graph_titles,
        )

        response = self._client.invoke(
            prompt=prompt,
            model_tier="light",  # Haiku 4.5
            max_tokens=256,
        )

        title = prompts.parse_generate_title_response(response)
        return {"title": title}

    # ------------------------------------------------------------------
    # Chat
    # ------------------------------------------------------------------
    def chat(self, body: dict, user: dict) -> dict[str, Any]:
        """Process a chat message for dashboard modification.

        Uses Sonnet 4.5 for complex reasoning about user intent.
        """
        dashboard_id = body.get("dashboardId", "")
        graph_id = body.get("graphId", "")
        message = body.get("message", "")
        context = body.get("context", {})

        if not message:
            raise ValidationError("message is required")

        # Fetch previous chat history if exists
        history = []
        if dashboard_id and graph_id:
            history_items = db.query_by_pk(
                CHAT_HISTORY_TABLE,
                pk_name="dashboardId",
                pk_value=f"{dashboard_id}#{graph_id}",
                limit=20,
            )
            history = [
                {"role": h["role"], "content": h["content"]}
                for h in history_items
            ]

        prompt = prompts.build_chat_prompt(
            message=message,
            history=history,
            context=context,
        )

        response = self._client.invoke(
            prompt=prompt,
            model_tier="standard",  # Sonnet 4.5 for complex reasoning
            max_tokens=2048,
        )

        result = prompts.parse_chat_response(response, context)

        # Save to chat history
        if dashboard_id and graph_id:
            import uuid
            from datetime import datetime, timezone
            now = datetime.now(timezone.utc).isoformat()

            # Save user message
            db.put_item(CHAT_HISTORY_TABLE, {
                "dashboardId": f"{dashboard_id}#{graph_id}",
                "timestamp": f"{now}#user",
                "role": "user",
                "content": message,
            })
            # Save AI response
            db.put_item(CHAT_HISTORY_TABLE, {
                "dashboardId": f"{dashboard_id}#{graph_id}",
                "timestamp": f"{now}#ai",
                "role": "ai",
                "content": result.get("message", ""),
            })

        return result
