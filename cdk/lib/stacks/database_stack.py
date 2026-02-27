"""DynamoDB tables for AI Dashboard system."""
from aws_cdk import (
    Stack,
    RemovalPolicy,
    aws_dynamodb as dynamodb,
)
from constructs import Construct


class DatabaseStack(Stack):
    """Creates all DynamoDB tables."""

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        env_name: str,
        project_name: str,
        **kwargs,
    ) -> None:
        super().__init__(scope, construct_id, **kwargs)

        self.env_name = env_name
        self.project_name = project_name
        removal = RemovalPolicy.DESTROY if env_name == "dev" else RemovalPolicy.RETAIN

        # ---- dashboards ----
        self.dashboards_table = dynamodb.Table(
            self,
            "DashboardsTable",
            table_name=f"{project_name}-{env_name}-dashboards",
            partition_key=dynamodb.Attribute(
                name="dashboardId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
            point_in_time_recovery_specification=dynamodb.PointInTimeRecoverySpecification(
                point_in_time_recovery_enabled=env_name == "prod"
            ),
        )
        self.dashboards_table.add_global_secondary_index(
            index_name="OwnerIndex",
            partition_key=dynamodb.Attribute(
                name="ownerUserId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="lastViewedAt", type=dynamodb.AttributeType.STRING
            ),
            projection_type=dynamodb.ProjectionType.ALL,
        )
        self.dashboards_table.add_global_secondary_index(
            index_name="AutoRefreshIndex",
            partition_key=dynamodb.Attribute(
                name="autoRefreshEnabled", type=dynamodb.AttributeType.NUMBER
            ),
            sort_key=dynamodb.Attribute(
                name="dashboardId", type=dynamodb.AttributeType.STRING
            ),
            projection_type=dynamodb.ProjectionType.ALL,
        )

        # ---- templates ----
        self.templates_table = dynamodb.Table(
            self,
            "TemplatesTable",
            table_name=f"{project_name}-{env_name}-templates",
            partition_key=dynamodb.Attribute(
                name="templateId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
        )

        # ---- users ----
        self.users_table = dynamodb.Table(
            self,
            "UsersTable",
            table_name=f"{project_name}-{env_name}-users",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
        )

        # ---- shared-links ----
        self.shared_links_table = dynamodb.Table(
            self,
            "SharedLinksTable",
            table_name=f"{project_name}-{env_name}-shared-links",
            partition_key=dynamodb.Attribute(
                name="linkId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
        )
        self.shared_links_table.add_global_secondary_index(
            index_name="DashboardIndex",
            partition_key=dynamodb.Attribute(
                name="dashboardId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="linkId", type=dynamodb.AttributeType.STRING
            ),
            projection_type=dynamodb.ProjectionType.ALL,
        )

        # ---- cooccurrence ----
        self.cooccurrence_table = dynamodb.Table(
            self,
            "CooccurrenceTable",
            table_name=f"{project_name}-{env_name}-cooccurrence",
            partition_key=dynamodb.Attribute(
                name="templateA", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="templateB", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
        )

        # ---- chat-history ----
        self.chat_history_table = dynamodb.Table(
            self,
            "ChatHistoryTable",
            table_name=f"{project_name}-{env_name}-chat-history",
            partition_key=dynamodb.Attribute(
                name="dashboardId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="graphId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
        )

        # ---- refresh-logs ----
        self.refresh_logs_table = dynamodb.Table(
            self,
            "RefreshLogsTable",
            table_name=f"{project_name}-{env_name}-refresh-logs",
            partition_key=dynamodb.Attribute(
                name="dashboardId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="timestamp", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=removal,
        )
