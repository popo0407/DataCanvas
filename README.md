# HINT - AI活用ダッシュボード自動生成システム

製造業向けの AI を活用したダッシュボード自動生成システムです。
自然言語入力からテンプレートを選択し、Snowflake/Oracle のデータを可視化するダッシュボードを自動構築します。

## アーキテクチャ

```
Frontend (React 19 + TypeScript + Vite)
        │
        ▼
API Gateway (REST) + Cognito Authorizer
        │
        ├─ Auth Lambda       → Cognito User Pool
        ├─ Dashboards Lambda → DynamoDB
        ├─ Templates Lambda  → DynamoDB
        ├─ Master Lambda     → Static / Snowflake
        ├─ Data Query Lambda → DB Connector Lambda → Snowflake / Oracle
        ├─ AI Lambda         → Amazon Bedrock (us-west-2)
        └─ Admin Lambda      → DynamoDB
```

## 技術スタック

| レイヤ         | 技術                                                          |
| -------------- | ------------------------------------------------------------- |
| フロントエンド | React 19, TypeScript 5.7, Vite 6, recharts, react-grid-layout |
| バックエンド   | Python 3.12, AWS Lambda, FastAPI (ローカル)                   |
| AI             | Amazon Bedrock (Claude Sonnet 4.5 / Haiku 4.5), us-west-2     |
| データベース   | Amazon DynamoDB (7テーブル)                                   |
| 認証           | Amazon Cognito User Pool                                      |
| インフラ       | AWS CDK (Python), CloudFormation                              |
| テスト         | pytest, httpx, pytest-asyncio                                 |

## プロジェクト構成

```
hint/
├── frontend/           # React フロントエンド
│   ├── src/
│   │   ├── components/ # 共通コンポーネント
│   │   ├── pages/      # ページコンポーネント
│   │   ├── types/      # TypeScript 型定義
│   │   └── data/       # モックデータ
│   └── vite.config.ts
├── backend/            # Python バックエンド
│   ├── common/         # 共通モジュール (config, dynamodb, auth, response)
│   ├── functions/      # Lambda 関数
│   │   ├── auth/       # 認証 (Cognito)
│   │   ├── dashboards/ # ダッシュボード CRUD
│   │   ├── templates/  # テンプレート管理
│   │   ├── master/     # マスタデータ
│   │   ├── data_query/  # データクエリ実行
│   │   ├── ai/         # AI 機能 (Bedrock)
│   │   └── admin/      # 管理者機能
│   ├── tests/          # テスト
│   ├── local_server.py # ローカル開発サーバー
│   └── requirements.txt
├── cdk/                # AWS CDK インフラ定義
│   └── lib/stacks/     # CDK スタック (database, auth, api)
└── docs/               # ドキュメント
```

## セットアップ

### フロントエンド

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

### バックエンド（ローカル開発）

```bash
cd backend
pip install -r requirements-dev.txt
cp .env.example .env  # 環境変数を設定

# ローカルサーバー起動
python local_server.py  # http://localhost:8000

# テスト実行
python -m pytest tests/ -v
```

### CDK デプロイ

```bash
cd cdk
pip install -r requirements-cdk.txt
cdk bootstrap
cdk deploy --context environment=dev
```

## 環境変数

| 変数名                    | 説明                                 | デフォルト          |
| ------------------------- | ------------------------------------ | ------------------- |
| `USE_MOCK_DATA`           | true: AI/DBモック使用、false: 実接続 | `true`              |
| `DYNAMODB_TABLE_PREFIX`   | テーブル名プレフィックス             | `hint-dev-`         |
| `AWS_REGION`              | DynamoDB/Cognito リージョン          | `ap-northeast-1`    |
| `BEDROCK_REGION`          | Bedrock リージョン                   | `us-west-2`         |
| `BEDROCK_SONNET_MODEL_ID` | Sonnet 4.5 モデルID                  | (inference profile) |
| `BEDROCK_HAIKU_MODEL_ID`  | Haiku 4.5 モデルID                   | (inference profile) |

## API エンドポイント

| メソッド            | パス                                      | 説明               |
| ------------------- | ----------------------------------------- | ------------------ |
| POST                | `/api/login`                              | ログイン           |
| GET                 | `/api/me`                                 | 現在のユーザー情報 |
| GET                 | `/api/dashboards`                         | ダッシュボード一覧 |
| POST                | `/api/dashboards`                         | ダッシュボード作成 |
| GET                 | `/api/dashboards/{id}`                    | ダッシュボード詳細 |
| PUT                 | `/api/dashboards/{id}`                    | ダッシュボード更新 |
| DELETE              | `/api/dashboards/{id}`                    | ダッシュボード削除 |
| POST                | `/api/dashboards/{id}/duplicate`          | ダッシュボード複製 |
| POST                | `/api/dashboards/{id}/share`              | 共有リンク作成     |
| GET                 | `/api/templates`                          | テンプレート一覧   |
| GET                 | `/api/templates/{id}`                     | テンプレート詳細   |
| GET                 | `/api/master/sta1`                        | 工場マスタ         |
| GET                 | `/api/master/sta2?sta1=X`                 | ラインマスタ       |
| GET                 | `/api/master/sta3`                        | 工程マスタ         |
| GET                 | `/api/master/measurement-items?sta_no3=X` | 測定項目           |
| POST                | `/api/data/query`                         | データクエリ実行   |
| POST                | `/api/data/query/preview`                 | プレビュー実行     |
| POST                | `/api/ai/suggest-templates`               | テンプレート提案   |
| POST                | `/api/ai/generate-title`                  | タイトル生成       |
| POST                | `/api/ai/chat`                            | AIチャット         |
| GET/POST/PUT/DELETE | `/api/admin/*`                            | 管理機能           |

## テスト

```bash
cd backend
python -m pytest tests/ -v         # 全テスト
python -m pytest tests/ --cov      # カバレッジ付き
```

テスト構成:

- `test_common.py` — 共通モジュールのユニットテスト (18件)
- `test_master.py` — マスタデータ Lambda テスト (7件)
- `test_ai_prompts.py` — AI プロンプト構築・解析テスト (10件)
- `test_data_query.py` — モックデータ生成テスト (6件)
- `test_integration_api.py` — FastAPI 統合テスト (6件)
