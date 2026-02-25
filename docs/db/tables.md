# テーブル構造一覧

## T3生産実績テーブル（work_production）

| カラム名        | 型      | 説明         |
| --------------- | ------- | ------------ |
| MK_DATE            | date    | 生産日       |
| STA_NO1      | string  | 製作所ID       |
| STA_NO2      | string  | ラインID       |
| STA_NO3      | string  | 行程ID       |
| M_SERIAL         | string  | ワークID |
| OPEFIN_RESULT    | integer | 良否判定（良否：1、不良品:2)    |
| SUB_SERIAL01    | string | 搭載されている部品ロット01    |
| SUB_SERIAL02    | string | 搭載されている部品ロット02    |
| SUB_SERIAL03    | string | 搭載されている部品ロット03    |

## T5品質情報テーブル（work_quality）

| カラム名      | 型     | 説明         |
| ------------- | ------ | ------------ |
| MK_DATE            | date    | 生産日       |
| STA_NO1      | string  | 製作所ID       |
| STA_NO2      | string  | ラインID       |
| STA_NO3      | string  | 行程ID       |
| M_SERIAL         | string  | ワークID |
| OPEFIN_RESULT    | integer | 良否判定（良否：1、不良品:2)    |
| SETDATA01    | float | 設定値01    |
| SETDATA02    | float | 設定値02    |
| SETDATA03    | float | 設定値03    |
| MEASUREDATA01    | float | 測定値01    |
| MEASUREDATA02    | float | 測定値02    |
| MEASUREDATA03    | float | 測定値03    |
| FREEDATA01    | float | 任意の数値01    |
| FREEDATA02    | float | 任意の数値02    |
| FREEDATA03    | float | 任意の数値03    |

## トラブル発生履歴テーブル（trouble_history）

| カラム名     | 型     | 説明           |
| ------------ | ------ | -------------- |
| MK_DATE            | date    | 生産日       |
| STA_NO1      | string  | 製作所ID       |
| STA_NO2      | string  | ラインID       |
| STA_NO3      | string  | 行程ID       |
| M_SERIAL         | string  | ワークID |
| CODE_NO   | string | トラブル識別子 |

## 設備トラブル登録テーブル（equipment_trouble）

| カラム名     | 型     | 説明           |
| ------------ | ------ | -------------- |
| MK_DATE            | date    | 生産日       |
| STA_NO1      | string  | 製作所ID       |
| STA_NO2      | string  | ラインID       |
| STA_NO3      | string  | 行程ID       |
| CODE_NO   | string | トラブル識別子 |
| ACTION  | string | 対応       |
| ACTION  | string | 対応       |

## 各種マスタテーブル（例: M_FACTORY, M_LINE, M_PART, M_PROCESS_MEASUREMENT）

| カラム名  | 型     | 説明         |
| --------- | ------ | ------------ |
| master_id | string | マスタ識別子 |
| name      | string | 名称         |
| ...       | ...    | ...          |
