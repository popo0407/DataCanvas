"""Structured logger configuration."""
from __future__ import annotations

import json
import logging
import sys
from typing import Any

from common.config import get_config


class JsonFormatter(logging.Formatter):
    """Output structured JSON logs for CloudWatch."""

    def format(self, record: logging.LogRecord) -> str:
        log_entry: dict[str, Any] = {
            "level": record.levelname,
            "message": record.getMessage(),
            "logger": record.name,
            "timestamp": self.formatTime(record),
        }
        if record.exc_info and record.exc_info[0] is not None:
            log_entry["exception"] = self.formatException(record.exc_info)
        # Extra fields
        for key in ("request_id", "user_id", "action"):
            val = getattr(record, key, None)
            if val is not None:
                log_entry[key] = val
        return json.dumps(log_entry, ensure_ascii=False)


def get_logger(name: str) -> logging.Logger:
    """Create or retrieve a named logger with JSON formatting."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonFormatter())
        logger.addHandler(handler)
    cfg = get_config()
    logger.setLevel(getattr(logging, cfg.log_level.upper(), logging.DEBUG))
    return logger
