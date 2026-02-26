# 振り返り記録

## 2025-07-18: バックエンド初期構築

### 概要

フロントエンドモック完了後、要件定義・フロントエンド実装の完全把握に基づき、
AWS CDK + Lambda + DynamoDB によるバックエンド全体を新規構築した。

### 実施内容

1. **アーキテクチャ計画**: 要件定義・フロントエンド・AWS/バックエンドスキルを総合分析し、
   `docs/backend-architecture-plan.md` を作成
2. **ユーザーフィードバック反映**:
   - DynamoDB/Bedrock は実AWS接続（moto不使用）
   - Snowflake/Oracle のみモック対象
   - Bedrock: Oregon (us-west-2), inference profiles, Claude Haiku 4.5 / Sonnet 4.5
   - コメント要約機能はスコープ外
   - テンプレート提案時はSQL送信せず、説明文・キーワードのみ送信
3. **CDK スタック構築** (3スタック): database, auth, api
4. **共通モジュール** (7ファイル): config, logger, exceptions, response, dynamodb, auth_utils, models
5. **Lambda 関数** (7関数): auth, dashboards, templates, master, data_query, ai, admin
6. **ローカル開発サーバー**: FastAPI + uvicorn (port 8000)
7. **テスト**: 47件全パス

### 問題点と対応

| 問題                                          | 原因                                                 | 対応                                      |
| --------------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| `lambda_handler` vs `handler` 命名不一致      | 初期実装時の命名揺れ                                 | 全ハンドラを `handler` に統一、CDK も修正 |
| `DynamoDBRepository` クラス vs モジュール関数 | 設計変更途中の不整合                                 | モジュールレベル関数に統一                |
| `error()` 関数の引数順序                      | `(message, status_code)` vs `(status_code, message)` | `(status_code, message)` に統一           |
| `require_admin` が event/user 両対応未対応    | 設計時の考慮不足                                     | 両方受け付けるよう修正                    |
| `get_path_param` に `required=False` 未対応   | オプショナルパスパラメータの考慮漏れ                 | `required` パラメータ追加                 |

### 再発防止策

- Lambda handler の命名規約を `handler` に統一する（`lambda_handler` は使わない）
- DynamoDB アクセスはモジュールレベル関数 (`common.dynamodb`) を標準パターンとする
- API レスポンスの `error()` は常に `(status_code, message)` 順とする
- 複数ファイルにまたがるインターフェース変更は grep で整合性を確認する

### 成果物

- CDK: 3スタック（database_stack, auth_stack, api_stack）
- Backend: 7 Lambda関数 + 7共通モジュール + ローカルサーバー
- Tests: 47件（ユニット41件 + 統合6件）全パス
