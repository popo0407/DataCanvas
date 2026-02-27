"""API Gateway + Lambda functions for AI Dashboard system."""
from aws_cdk import (
    Stack,
    Duration,
    CfnOutput,
    RemovalPolicy,
    aws_lambda as lambda_,
    aws_apigateway as apigw,
    aws_iam as iam,
    aws_logs as logs,
)
from constructs import Construct
import os

from .database_stack import DatabaseStack
from .auth_stack import AuthStack


class ApiStack(Stack):
    """Creates API Gateway and all Lambda functions."""

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        env_name: str,
        project_name: str,
        use_mock_data: bool,
        database_stack: DatabaseStack,
        auth_stack: AuthStack,
        **kwargs,
    ) -> None:
        super().__init__(scope, construct_id, **kwargs)

        self.env_name = env_name
        self.project_name = project_name
        backend_root = os.path.join(os.path.dirname(__file__), "../../../backend")

        # ========== Common Layer ==========
        common_layer = lambda_.LayerVersion(
            self,
            "CommonLayer",
            code=lambda_.Code.from_asset(
                backend_root,
                exclude=["functions/**", "tests/**", "local_server.py", "*.txt",
                         "__pycache__", ".pytest_cache"],
            ),
            compatible_runtimes=[lambda_.Runtime.PYTHON_3_12],
            description=f"{project_name}-{env_name} common libraries",
        )

        # ========== IAM Role ==========
        lambda_role = iam.Role(
            self,
            "LambdaExecutionRole",
            assumed_by=iam.ServicePrincipal("lambda.amazonaws.com"),
            managed_policies=[
                iam.ManagedPolicy.from_aws_managed_policy_name(
                    "service-role/AWSLambdaBasicExecutionRole"
                ),
            ],
        )

        # DynamoDB permissions
        for table in [
            database_stack.dashboards_table,
            database_stack.templates_table,
            database_stack.users_table,
            database_stack.shared_links_table,
            database_stack.cooccurrence_table,
            database_stack.chat_history_table,
            database_stack.refresh_logs_table,
        ]:
            table.grant_read_write_data(lambda_role)

        # Bedrock permissions (cross-region Oregon)
        lambda_role.add_to_policy(
            iam.PolicyStatement(
                effect=iam.Effect.ALLOW,
                actions=[
                    "bedrock:InvokeModel",
                    "bedrock:InvokeModelWithResponseStream",
                ],
                resources=[
                    "arn:aws:bedrock:us-west-2::foundation-model/*",
                    f"arn:aws:bedrock:us-west-2:{self.account}:inference-profile/*",
                ],
            )
        )

        # ========== Common environment variables ==========
        common_env = {
            "ENVIRONMENT": env_name,
            "USE_MOCK_DATA": "true" if use_mock_data else "false",
            "DYNAMODB_TABLE_PREFIX": f"{project_name}-{env_name}-",
            "COGNITO_USER_POOL_ID": auth_stack.user_pool.user_pool_id,
            "COGNITO_CLIENT_ID": auth_stack.user_pool_client.user_pool_client_id,
            "BEDROCK_REGION": "us-west-2",
            "LOG_LEVEL": "DEBUG" if env_name == "dev" else "INFO",
        }

        # ========== Lambda Functions ==========
        def create_function(
            name: str,
            folder: str,
            memory: int = 256,
            timeout: int = 30,
            extra_env: dict | None = None,
        ) -> lambda_.Function:
            env = {**common_env, **(extra_env or {})}
            return lambda_.Function(
                self,
                f"{name}Function",
                function_name=f"{project_name}-{env_name}-{folder}",
                runtime=lambda_.Runtime.PYTHON_3_12,
                handler="handler.handler",
                code=lambda_.Code.from_asset(
                    os.path.join(backend_root, "functions", folder)
                ),
                layers=[common_layer],
                role=lambda_role,
                memory_size=memory,
                timeout=Duration.seconds(timeout),
                environment=env,
                log_group=logs.LogGroup(
                    self,
                    f"{name}LogGroup",
                    retention=logs.RetentionDays.ONE_WEEK
                    if env_name == "dev"
                    else logs.RetentionDays.ONE_MONTH,
                    removal_policy=RemovalPolicy.DESTROY
                    if env_name == "dev"
                    else RemovalPolicy.RETAIN,
                ),
            )

        auth_fn = create_function("Auth", "auth", timeout=10)
        dashboards_fn = create_function("Dashboards", "dashboards", timeout=30)
        templates_fn = create_function("Templates", "templates", timeout=10)
        data_query_fn = create_function(
            "DataQuery", "data_query", memory=512, timeout=60
        )
        ai_fn = create_function("AI", "ai", memory=512, timeout=60)
        master_fn = create_function("Master", "master", timeout=10)
        admin_fn = create_function("Admin", "admin", timeout=30)

        # ========== API Gateway ==========
        api = apigw.RestApi(
            self,
            "Api",
            rest_api_name=f"{project_name}-{env_name}-api",
            description=f"AI Dashboard API ({env_name})",
            default_cors_preflight_options=apigw.CorsOptions(
                allow_origins=apigw.Cors.ALL_ORIGINS,
                allow_methods=apigw.Cors.ALL_METHODS,
                allow_headers=["Content-Type", "Authorization"],
            ),
        )

        # Cognito Authorizer
        authorizer = apigw.CognitoUserPoolsAuthorizer(
            self,
            "CognitoAuthorizer",
            cognito_user_pools=[auth_stack.user_pool],
            authorizer_name=f"{project_name}-{env_name}-authorizer",
        )
        auth_method_options = dict(
            authorizer=authorizer,
            authorization_type=apigw.AuthorizationType.COGNITO,
        )
        no_auth = dict(
            authorization_type=apigw.AuthorizationType.NONE,
        )

        api_root = api.root.add_resource("api")

        # ---- /api/auth ----
        auth_res = api_root.add_resource("auth")
        auth_login = auth_res.add_resource("login")
        auth_login.add_method("POST", apigw.LambdaIntegration(auth_fn), **no_auth)
        auth_logout = auth_res.add_resource("logout")
        auth_logout.add_method(
            "POST", apigw.LambdaIntegration(auth_fn), **auth_method_options
        )
        auth_me = auth_res.add_resource("me")
        auth_me.add_method(
            "GET", apigw.LambdaIntegration(auth_fn), **auth_method_options
        )

        # ---- /api/dashboards ----
        dashboards_res = api_root.add_resource("dashboards")
        dashboards_res.add_method(
            "GET", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboards_res.add_method(
            "POST", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboards_mine = dashboards_res.add_resource("mine")
        dashboards_mine.add_method(
            "GET", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboard_id = dashboards_res.add_resource("{id}")
        dashboard_id.add_method(
            "GET", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboard_id.add_method(
            "PUT", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboard_id.add_method(
            "DELETE", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboard_view = dashboard_id.add_resource("view")
        dashboard_view.add_method(
            "POST", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboard_share = dashboard_id.add_resource("share")
        dashboard_share.add_method(
            "POST", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )
        dashboard_dup = dashboard_id.add_resource("duplicate")
        dashboard_dup.add_method(
            "POST", apigw.LambdaIntegration(dashboards_fn), **auth_method_options
        )

        # ---- /api/templates ----
        templates_res = api_root.add_resource("templates")
        templates_res.add_method(
            "GET", apigw.LambdaIntegration(templates_fn), **auth_method_options
        )
        template_id = templates_res.add_resource("{id}")
        template_id.add_method(
            "GET", apigw.LambdaIntegration(templates_fn), **auth_method_options
        )
        template_exec = template_id.add_resource("execute")
        template_exec.add_method(
            "POST", apigw.LambdaIntegration(data_query_fn), **auth_method_options
        )

        # ---- /api/master ----
        master_res = api_root.add_resource("master")
        sta1_res = master_res.add_resource("sta1")
        sta1_res.add_method(
            "GET", apigw.LambdaIntegration(master_fn), **auth_method_options
        )
        sta2_res = master_res.add_resource("sta2")
        sta2_res.add_method(
            "GET", apigw.LambdaIntegration(master_fn), **auth_method_options
        )
        sta3_res = master_res.add_resource("sta3")
        sta3_res.add_method(
            "GET", apigw.LambdaIntegration(master_fn), **auth_method_options
        )
        meas_items = master_res.add_resource("measurement-items")
        meas_items.add_method(
            "GET", apigw.LambdaIntegration(master_fn), **auth_method_options
        )
        master_search = master_res.add_resource("search")
        master_search.add_method(
            "POST", apigw.LambdaIntegration(master_fn), **auth_method_options
        )

        # ---- /api/ai ----
        ai_res = api_root.add_resource("ai")
        ai_suggest = ai_res.add_resource("suggest-templates")
        ai_suggest.add_method(
            "POST", apigw.LambdaIntegration(ai_fn), **auth_method_options
        )
        ai_title = ai_res.add_resource("generate-title")
        ai_title.add_method(
            "POST", apigw.LambdaIntegration(ai_fn), **auth_method_options
        )
        ai_chat = ai_res.add_resource("chat")
        ai_chat.add_method(
            "POST", apigw.LambdaIntegration(ai_fn), **auth_method_options
        )

        # ---- /api/admin ----
        admin_res = api_root.add_resource("admin")
        admin_templates = admin_res.add_resource("templates")
        admin_templates.add_method(
            "GET", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_templates.add_method(
            "POST", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_template_id = admin_templates.add_resource("{id}")
        admin_template_id.add_method(
            "PUT", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_template_id.add_method(
            "DELETE", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_refresh = admin_res.add_resource("auto-refresh")
        admin_refresh.add_method(
            "GET", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_refresh_id = admin_refresh.add_resource("{id}")
        admin_refresh_id.add_method(
            "PUT", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_notif = admin_res.add_resource("notification")
        admin_notif.add_method(
            "POST", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )
        admin_cooc = admin_res.add_resource("cooccurrence")
        admin_cooc.add_method(
            "GET", apigw.LambdaIntegration(admin_fn), **auth_method_options
        )

        # ---- /api/shared/{linkId} (no auth) ----
        shared_res = api_root.add_resource("shared")
        shared_link = shared_res.add_resource("{linkId}")
        shared_link.add_method(
            "GET", apigw.LambdaIntegration(dashboards_fn), **no_auth
        )

        # ========== Outputs ==========
        CfnOutput(self, "ApiUrl", value=api.url, description="API Gateway URL")
