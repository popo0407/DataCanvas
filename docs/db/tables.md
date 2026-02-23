# テーブル構造一覧

## ワーク生産実績テーブル（work_production）
| カラム名         | 型       | 説明           |
|-----------------|----------|----------------|
| work_id         | string   | ワーク識別子   |
| process_id      | string   | 工程ID         |
| date            | date     | 生産日         |
| defect_count    | integer  | 不良数         |
| good_count      | integer  | 良品数         |
| operation_hours | float    | 稼働時間       |
| scheduled_hours | float    | 計画稼働時間   |

## ワーク品質情報テーブル（work_quality）
| カラム名         | 型       | 説明           |
|-----------------|----------|----------------|
| work_id         | string   | ワーク識別子   |
| process_id      | string   | 工程ID         |
| date            | date     | 品質検査日     |
| quality_level   | string   | 良否判定       |
| measurement_1   | float    | 測定値1        |
| measurement_2   | float    | 測定値2        |

## トラブル発生履歴テーブル（trouble_history）
| カラム名         | 型       | 説明           |
|-----------------|----------|----------------|
| trouble_id      | string   | トラブル識別子 |
| work_id         | string   | ワーク識別子   |
| process_id      | string   | 工程ID         |
| date            | date     | 発生日         |
| trouble_type    | string   | トラブル種別   |
| description     | string   | 詳細説明       |

## 設備トラブル登録テーブル（equipment_trouble）
| カラム名         | 型       | 説明           |
|-----------------|----------|----------------|
| equipment_id    | string   | 設備ID         |
| trouble_id      | string   | トラブル識別子 |
| date            | date     | 登録日         |
| description     | string   | 詳細説明       |

## 各種マスタテーブル（例: M_FACTORY, M_LINE, M_PART, M_PROCESS_MEASUREMENT）
| カラム名         | 型       | 説明           |
|-----------------|----------|----------------|
| master_id       | string   | マスタ識別子   |
| name            | string   | 名称           |
| ...             | ...      | ...            |

