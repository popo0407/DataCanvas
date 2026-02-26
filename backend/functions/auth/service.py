"""Auth service - Cognito authentication logic."""
from __future__ import annotations

from typing import Any

import boto3

from common.config import get_config
from common.dynamodb import get_item
from common.exceptions import UnauthorizedError, NotFoundError
from common.logger import get_logger

logger = get_logger(__name__)


class AuthService:
    """Handles authentication via Cognito and user data retrieval."""

    def __init__(self) -> None:
        self._cognito_client = None

    @property
    def cognito_client(self):
        if self._cognito_client is None:
            cfg = get_config()
            self._cognito_client = boto3.client(
                "cognito-idp", region_name=cfg.aws_region
            )
        return self._cognito_client

    def login(self, username: str, password: str) -> dict[str, Any]:
        """Authenticate user via Cognito and return tokens + user info."""
        cfg = get_config()

        if not username or not password:
            raise UnauthorizedError("Username and password are required")

        try:
            resp = self.cognito_client.initiate_auth(
                ClientId=cfg.cognito_client_id,
                AuthFlow="USER_PASSWORD_AUTH",
                AuthParameters={
                    "USERNAME": username,
                    "PASSWORD": password,
                },
            )
        except self.cognito_client.exceptions.NotAuthorizedException:
            raise UnauthorizedError("Invalid username or password")
        except self.cognito_client.exceptions.UserNotFoundException:
            raise UnauthorizedError("Invalid username or password")
        except Exception as e:
            logger.error(f"Cognito auth error: {e}")
            raise UnauthorizedError("Authentication failed")

        auth_result = resp.get("AuthenticationResult", {})
        id_token = auth_result.get("IdToken", "")
        access_token = auth_result.get("AccessToken", "")
        refresh_token = auth_result.get("RefreshToken", "")

        # Get user info from Cognito
        user_info = self.cognito_client.get_user(AccessToken=access_token)
        user_attrs = {
            attr["Name"]: attr["Value"]
            for attr in user_info.get("UserAttributes", [])
        }

        user_id = user_attrs.get("sub", "")
        role = user_attrs.get("custom:role", "user")
        display_name = user_attrs.get("name", username)

        # Also check our users table for additional info
        user_record = get_item("users", {"userId": user_id})
        if user_record:
            display_name = user_record.get("name", display_name)

        return {
            "idToken": id_token,
            "accessToken": access_token,
            "refreshToken": refresh_token,
            "user": {
                "id": user_id,
                "name": display_name,
                "role": role,
            },
        }

    def get_current_user(self, user_id: str) -> dict[str, Any]:
        """Get current user information."""
        user_record = get_item("users", {"userId": user_id})
        if user_record:
            return {
                "id": user_record["userId"],
                "name": user_record.get("name", ""),
                "role": user_record.get("role", "user"),
            }
        # Fallback: return basic info from Cognito claims
        return {
            "id": user_id,
            "name": "",
            "role": "user",
        }
