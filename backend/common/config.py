"""Application configuration loaded from environment variables."""
from __future__ import annotations

import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Config:
    """Immutable application configuration."""

    environment: str = field(default_factory=lambda: os.environ.get("ENVIRONMENT", "dev"))
    use_mock_data: bool = field(
        default_factory=lambda: os.environ.get("USE_MOCK_DATA", "true").lower() == "true"
    )
    dynamodb_table_prefix: str = field(
        default_factory=lambda: os.environ.get("DYNAMODB_TABLE_PREFIX", "hint-dev-")
    )
    cognito_user_pool_id: str = field(
        default_factory=lambda: os.environ.get("COGNITO_USER_POOL_ID", "")
    )
    cognito_client_id: str = field(
        default_factory=lambda: os.environ.get("COGNITO_CLIENT_ID", "")
    )
    bedrock_region: str = field(
        default_factory=lambda: os.environ.get("BEDROCK_REGION", "us-west-2")
    )
    bedrock_sonnet_model_id: str = field(
        default_factory=lambda: os.environ.get(
            "BEDROCK_SONNET_MODEL_ID",
            "us.anthropic.claude-sonnet-4-5-20250514-v1:0",
        )
    )
    bedrock_haiku_model_id: str = field(
        default_factory=lambda: os.environ.get(
            "BEDROCK_HAIKU_MODEL_ID",
            "us.anthropic.claude-haiku-4-5-20250514-v1:0",
        )
    )
    log_level: str = field(
        default_factory=lambda: os.environ.get("LOG_LEVEL", "DEBUG")
    )
    db_connector_lambda_arn: str = field(
        default_factory=lambda: os.environ.get("DB_CONNECTOR_LAMBDA_ARN", "")
    )
    aws_region: str = field(
        default_factory=lambda: os.environ.get("AWS_REGION", "ap-northeast-1")
    )

    def table_name(self, name: str) -> str:
        """Return full DynamoDB table name with prefix."""
        return f"{self.dynamodb_table_prefix}{name}"


# Singleton
_config: Config | None = None


def get_config() -> Config:
    """Return the singleton Config instance."""
    global _config
    if _config is None:
        _config = Config()
    return _config


def reset_config() -> None:
    """Reset config (for testing)."""
    global _config
    _config = None
