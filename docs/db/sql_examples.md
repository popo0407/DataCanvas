# SQL例（テンプレート用）

## 日別生産数取得
```sql
SELECT date, SUM(good_count) AS total_good, SUM(defect_count) AS total_defect
FROM work_production
WHERE date BETWEEN '2026-02-01' AND '2026-02-28'
  AND process_id = '3'
GROUP BY date;
```

## 工程別不良率
```sql
SELECT process_id, AVG(defect_count) AS avg_defect
FROM work_production
WHERE date = '2026-02-22'
GROUP BY process_id;
```

## 品質判定別集計
```sql
SELECT quality_level, COUNT(*) AS count
FROM work_quality
WHERE date BETWEEN '2026-02-01' AND '2026-02-28'
GROUP BY quality_level;
```

## トラブル件数集計
```sql
SELECT trouble_type, COUNT(*) AS trouble_count
FROM trouble_history
WHERE date BETWEEN '2026-02-01' AND '2026-02-28'
GROUP BY trouble_type;
```

## 工程ごとの測定値集計
```sql
SELECT process_id, AVG(measurement_1) AS avg_m1, AVG(measurement_2) AS avg_m2
FROM work_quality
WHERE date = '2026-02-22'
GROUP BY process_id;
```

