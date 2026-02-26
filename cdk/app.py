#!/usr/bin/env python3
"""CDK Application - AI Dashboard Auto-Generation System."""
import aws_cdk as cdk

from lib.stacks.database_stack import DatabaseStack
from lib.stacks.auth_stack import AuthStack
from lib.stacks.api_stack import ApiStack

app = cdk.App()

env_name: str = app.node.try_get_context("environment") or "dev"
use_mock_data: bool = app.node.try_get_context("useMockData")
if use_mock_data is None:
    use_mock_data = env_name == "dev"

project_name = "hint"

aws_env = cdk.Environment(
    region="ap-northeast-1",
)

# ---------- Database ----------
database_stack = DatabaseStack(
    app,
    f"{project_name}-{env_name}-database",
    env_name=env_name,
    project_name=project_name,
    env=aws_env,
)

# ---------- Auth ----------
auth_stack = AuthStack(
    app,
    f"{project_name}-{env_name}-auth",
    env_name=env_name,
    project_name=project_name,
    env=aws_env,
)

# ---------- API + Lambda ----------
api_stack = ApiStack(
    app,
    f"{project_name}-{env_name}-api",
    env_name=env_name,
    project_name=project_name,
    use_mock_data=use_mock_data,
    database_stack=database_stack,
    auth_stack=auth_stack,
    env=aws_env,
)
api_stack.add_dependency(database_stack)
api_stack.add_dependency(auth_stack)

app.synth()
