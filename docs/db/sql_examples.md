# SQL例（テンプレート用）

---

## テンプレート 1: 日別生産数（t_daily_production）

```sql
SELECT MK_DATE, STA_NO1, STA_NO2, STA_NO3,
       COUNT(*) AS total_count,
       SUM(CASE WHEN OPEFIN_RESULT = 1 THEN 1 ELSE 0 END) AS total_good,
       SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) AS total_defect
FROM work_production
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY MK_DATE, STA_NO1, STA_NO2, STA_NO3
ORDER BY MK_DATE;
```

**パラメータ:**

- `:start_date` — 開始日付 (YYYY-MM-DD)
- `:end_date` — 終了日付 (YYYY-MM-DD)
- `:sta_no1` — 工場ID
- `:sta_no2` — ライン（複数の場合は IN 句へ展開）
- `:sta_no3` — 工程ID（任意）

### カード（数値パネル）定義

| キー | タイトル | 集計方法 | 対象カラム | 単位 | 説明 |
|---|---|---|---|---|---|
| `total_count_sum` | 合計生産数 | SUM | total_count | 個 | 期間内の総生産数 |
| `total_good_sum` | 合計良品数 | SUM | total_good | 個 | 期間内の総良品数 |
| `total_defect_sum` | 合計不良数 | SUM | total_defect | 個 | 期間内の総不良数 |
| `total_defect_max` | 最大不良数/日 | MAX | total_defect | 個 | 1日あたりの最大不良数 |

---

## テンプレート 2: 工程別不良率（t_defect_rate）

```sql
SELECT STA_NO1, STA_NO2, STA_NO3,
       COUNT(*) AS total_count,
       SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) AS defect_count,
       ROUND(
         100.0 * SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) / COUNT(*), 2
       ) AS defect_rate
FROM work_production
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
GROUP BY STA_NO1, STA_NO2, STA_NO3
ORDER BY defect_rate DESC;
```

**パラメータ:**

- `:start_date` — 開始日付 (YYYY-MM-DD)
- `:end_date` — 終了日付 (YYYY-MM-DD)
- `:sta_no1` — 工場ID
- `:sta_no2` — ライン（複数の場合は IN 句）
- `:sta_no3` — 工程ID（任意）

### カード（数値パネル）定義

| キー | タイトル | 集計方法 | 対象カラム | 単位 | 説明 |
|---|---|---|---|---|---|
| `defect_rate_avg` | 平均不良率 | AVG | defect_rate | % | 工程全体の平均不良率 |
| `defect_rate_max` | 最大不良率 | MAX | defect_rate | % | 最も不良率が高い工程の値 |
| `defect_count_sum` | 合計不良数 | SUM | defect_count | 個 | 期間内の総不良数 |

---

## テンプレート 3: トラブル件数（t_trouble_count）

```sql
SELECT MK_DATE, STA_NO1, STA_NO2, STA_NO3,
       COUNT(*) AS trouble_count
FROM trouble_history
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND (:sta_no3 IS NULL OR STA_NO3 = :sta_no3)
GROUP BY MK_DATE, STA_NO1, STA_NO2, STA_NO3
ORDER BY MK_DATE;
```

**パラメータ:**

- `:start_date` — 開始日付 (YYYY-MM-DD)
- `:end_date` — 終了日付 (YYYY-MM-DD)
- `:sta_no1` — 工場ID
- `:sta_no2` — ライン（複数の場合は IN 句）
- `:sta_no3` — 工程ID（任意）

### カード（数値パネル）定義

| キー | タイトル | 集計方法 | 対象カラム | 単位 | 説明 |
|---|---|---|---|---|---|
| `trouble_count_sum` | 合計トラブル件数 | SUM | trouble_count | 件 | 期間内の総トラブル件数 |
| `trouble_count_max` | 最大件数/日 | MAX | trouble_count | 件 | 1日の最大トラブル件数 |
| `trouble_count_avg` | 平均件数/日 | AVG | trouble_count | 件 | 1日あたりの平均トラブル件数 |

---

## テンプレート 4: 工程別測定データ（t_quality_measurement）

```sql
SELECT STA_NO1, STA_NO2, STA_NO3,
       AVG(MEASUREDATA01) AS avg_m1,
       AVG(MEASUREDATA02) AS avg_m2,
       AVG(SETDATA01) AS avg_s1,
       AVG(SETDATA02) AS avg_s2
FROM work_quality
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY STA_NO1, STA_NO2, STA_NO3
ORDER BY STA_NO1, STA_NO2, STA_NO3;
```

**パラメータ:**

- `:start_date` — 開始日付 (YYYY-MM-DD)
- `:end_date` — 終了日付 (YYYY-MM-DD)
- `:sta_no1` — 工場ID
- `:sta_no2` — ライン
- `:sta_no3` — 工程ID（必須）
- `:measurement_items` — 測定項目（任意、dynamic_checkbox により動的展開）

### カード（数値パネル）定義

| キー | タイトル | 集計方法 | 対象カラム | 単位 | 説明 |
|---|---|---|---|---|---|
| `avg_m1_avg` | 測定値01 平均 | AVG | avg_m1 | - | 測定値01の期間平均 |
| `avg_m2_avg` | 測定値02 平均 | AVG | avg_m2 | - | 測定値02の期間平均 |
| `avg_m1_max` | 測定値01 最大 | MAX | avg_m1 | - | 測定値01の最大値 |

---

## テンプレート 5: 良品/不良品 比率（t_quality_ratio）

```sql
SELECT
  SUM(CASE WHEN OPEFIN_RESULT = 1 THEN 1 ELSE 0 END) AS good_count,
  SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) AS defect_count
FROM work_quality
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND (:sta_no3 IS NULL OR STA_NO3 = :sta_no3);
```

**パラメータ:**

- `:start_date` — 開始日付 (YYYY-MM-DD)
- `:end_date` — 終了日付 (YYYY-MM-DD)
- `:sta_no1` — 工場ID
- `:sta_no2` — ライン（複数の場合は IN 句）
- `:sta_no3` — 工程ID（任意）

### カード（数値パネル）定義

| キー | タイトル | 集計方法 | 対象カラム | 単位 | 説明 |
|---|---|---|---|---|---|
| `good_count_sum` | 合計良品数 | SUM | good_count | 個 | 期間内の総良品数 |
| `defect_count_sum` | 合計不良品数 | SUM | defect_count | 個 | 期間内の総不良品数 |

---

## その他のSQL（補助用途）

### 工程のリアルタイムデータ取得

```sql
SELECT M_SERIAL, STA_NO1, STA_NO2, STA_NO3, OPEFIN_RESULT,
       SUB_SERIAL01, SUB_SERIAL02, SUB_SERIAL03
FROM work_production
WHERE MK_DATE = :target_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
ORDER BY M_SERIAL DESC;
```

### 搭載部品トレーサビリティ検索

```sql
SELECT M_SERIAL, MK_DATE, STA_NO1, STA_NO2, STA_NO3,
       OPEFIN_RESULT, SUB_SERIAL01, SUB_SERIAL02, SUB_SERIAL03
FROM work_production
WHERE (SUB_SERIAL01 = :sub_serial
   OR SUB_SERIAL02 = :sub_serial
   OR SUB_SERIAL03 = :sub_serial)
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
ORDER BY MK_DATE DESC;
```

**パラメータ:**

- `:sub_serial` — 検索対象の部品ロット


```sql
SELECT MK_DATE, STA_NO1, STA_NO2, STA_NO3, COUNT(*) AS total_count,
       SUM(CASE WHEN OPEFIN_RESULT = 1 THEN 1 ELSE 0 END) AS total_good,
       SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) AS total_defect
FROM work_production
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY MK_DATE, STA_NO1, STA_NO2, STA_NO3
ORDER BY MK_DATE;
```

**パラメータ:**

- `:start_date` - 開始日付 (YYYY-MM-DD)
- `:end_date` - 終了日付 (YYYY-MM-DD)
- `:sta_no3` - 行程ID

---

## 工程別不良率

```sql
SELECT STA_NO1, STA_NO2, STA_NO3,
       COUNT(*) AS total_count,
       SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) AS defect_count,
       ROUND(100.0 * SUM(CASE WHEN OPEFIN_RESULT = 2 THEN 1 ELSE 0 END) / COUNT(*), 2) AS defect_rate
FROM work_production
WHERE MK_DATE = :target_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY STA_NO1, STA_NO2, STA_NO3
ORDER BY defect_rate DESC;
```

**パラメータ:**

- `:target_date` - 対象日付 (YYYY-MM-DD)

---

## 品質判定別集計

```sql
SELECT OPEFIN_RESULT, COUNT(*) AS count,
       CASE WHEN OPEFIN_RESULT = 1 THEN '良品' WHEN OPEFIN_RESULT = 2 THEN '不良品' ELSE '不明' END AS status
FROM work_quality
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY OPEFIN_RESULT
ORDER BY OPEFIN_RESULT;
```

**パラメータ:**

- `:start_date` - 開始日付 (YYYY-MM-DD)
- `:end_date` - 終了日付 (YYYY-MM-DD)

---

## トラブル件数集計

```sql
SELECT CODE_NO, COUNT(*) AS trouble_count, STA_NO1, STA_NO2, STA_NO3
FROM trouble_history
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY CODE_NO, STA_NO1, STA_NO2, STA_NO3
ORDER BY trouble_count DESC;
```

**パラメータ:**

- `:start_date` - 開始日付 (YYYY-MM-DD)
- `:end_date` - 終了日付 (YYYY-MM-DD)

---

## 工程ごとの測定値集計

```sql
SELECT STA_NO1, STA_NO2, STA_NO3,
       AVG(MEASUREDATA01) AS avg_m1, AVG(MEASUREDATA02) AS avg_m2, AVG(MEASUREDATA03) AS avg_m3,
       AVG(SETDATA01) AS avg_s1, AVG(SETDATA02) AS avg_s2, AVG(SETDATA03) AS avg_s3
FROM work_quality
WHERE MK_DATE = :target_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
GROUP BY STA_NO1, STA_NO2, STA_NO3
ORDER BY STA_NO1, STA_NO2, STA_NO3;
```

**パラメータ:**

- `:target_date` - 対象日付 (YYYY-MM-DD)

---

## 工程のリアルタイムデータ取得

```sql
SELECT M_SERIAL, STA_NO1, STA_NO2, STA_NO3, OPEFIN_RESULT,
       SUB_SERIAL01, SUB_SERIAL02, SUB_SERIAL03
FROM work_production
WHERE MK_DATE = :target_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
ORDER BY M_SERIAL DESC;
```

**パラメータ:**

- `:target_date` - 対象日付 (YYYY-MM-DD)
- `:sta_no3` - 行程ID

---

## 搭載部品トレーサビリティ検査

```sql
SELECT M_SERIAL, MK_DATE, STA_NO1, STA_NO2, STA_NO3,
       OPEFIN_RESULT, SUB_SERIAL01, SUB_SERIAL02, SUB_SERIAL03
FROM work_production
WHERE (SUB_SERIAL01 = :sub_serial
   OR SUB_SERIAL02 = :sub_serial
   OR SUB_SERIAL03 = :sub_serial)
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
ORDER BY MK_DATE DESC;
```

**パラメータ:**

- `:sub_serial` - 検索対象の部品ロット
