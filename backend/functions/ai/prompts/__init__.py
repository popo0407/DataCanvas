"""Prompt builders and response parsers for AI features.

Design principles:
  - Only template descriptions/keywords are sent to AI (no SQL)
  - Co-occurrence data is used to boost frequently paired templates
  - Responses are structured JSON for reliable parsing
"""
from __future__ import annotations

import json
import re
from typing import Any

from common.logger import get_logger

logger = get_logger(__name__)

# Re-export all functions from sub-modules
from functions.ai.prompts.template_suggest import (
    build_suggest_templates_prompt,
    parse_suggest_templates_response,
)
from functions.ai.prompts.title_generate import (
    build_generate_title_prompt,
    parse_generate_title_response,
)
from functions.ai.prompts.chat_response import (
    build_chat_prompt,
    parse_chat_response,
)

__all__ = [
    "build_suggest_templates_prompt",
    "parse_suggest_templates_response",
    "build_generate_title_prompt",
    "parse_generate_title_response",
    "build_chat_prompt",
    "parse_chat_response",
]
