// ============================================================
// ダミーデータ - AI活用ダッシュボード自動生成システム モック
// ============================================================
import type {
  User, Dashboard, Template, ChatMessage, GraphPanel, NumberPanel, DashboardProposal
} from '../types';

// ============================================================
// マスタ階層データ（STA_NO1 → STA_NO2 → STA_NO3）
// ============================================================
export const masterSta1 = [
  { value: 'A', label: '工場A' },
  { value: 'B', label: '工場B' },
  { value: 'C', label: '工場C' },
];

export const masterSta2: Record<string, { value: string; label: string }[]> = {
  A: [
    { value: 'A-L1', label: 'ラインA-1' },
    { value: 'A-L2', label: 'ラインA-2' },
    { value: 'A-L3', label: 'ラインA-3' },
  ],
  B: [
    { value: 'B-L1', label: 'ラインB-1' },
    { value: 'B-L2', label: 'ラインB-2' },
  ],
  C: [
    { value: 'C-L1', label: 'ラインC-1' },
    { value: 'C-L2', label: 'ラインC-2' },
    { value: 'C-L3', label: 'ラインC-3' },
    { value: 'C-L4', label: 'ラインC-4' },
  ],
};

export const masterSta3 = [
  { value: 'P1', label: '工程1（投入）' },
  { value: 'P2', label: '工程2（加工）' },
  { value: 'P3', label: '工程3（検査）' },
  { value: 'P4', label: '工程4（組付）' },
  { value: 'P5', label: '工程5（完成）' },
];

// ============================================================
// テンプレートカード定義型
// ============================================================
export interface TemplateCard {
  key: string;
  title: string;
  metric: 'sum' | 'avg' | 'max' | 'min';
  targetColumn: string;
  unit?: string;
  description: string;
}

export interface MockTemplate extends Template {
  availableCards: TemplateCard[];
  keywords: string[];
}

// ============================================================
// ユーザー
// ============================================================
export const mockUsers: User[] = [
  { id: 'u001', name: '山田太郎', role: 'admin' },
  { id: 'u002', name: '佐藤花子', role: 'user' },
];

// ============================================================
// テンプレート一覧（グラフ + カード定義を内包）
// ============================================================
export const mockTemplates: MockTemplate[] = [
  // ─── 1. 日別生産数 ───
  {
    templateId: 't_daily_production',
    templateName: '日別生産数',
    businessCategory: '生産',
    description: '指定期間・工場・ラインの日別の生産数・良品数・不良数を集計します。機種ごとのフィルタも可能です。',
    keywords: ['生産', '生産数', '製造', '本数', '個数', '出来高'],
    sqlTemplate: `SELECT
  MK_DATE,
  MODEL_NO,
  SUM(TOTAL_COUNT)  AS total_count,
  SUM(TOTAL_GOOD)   AS total_good,
  SUM(TOTAL_DEFECT) AS total_defect
FROM PRODUCTION_DAILY
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  {{#sta_no3}}AND STA_NO3 = :sta_no3{{/sta_no3}}
  {{#model_no}}AND MODEL_NO LIKE '%' || :model_no || '%'{{/model_no}}
GROUP BY MK_DATE, MODEL_NO
ORDER BY MK_DATE`,
    availableColumns: [
      { key: 'total_count', displayName: '生産数', type: 'number', unit: '個' },
      { key: 'total_good', displayName: '良品数', type: 'number', unit: '個' },
      { key: 'total_defect', displayName: '不良数', type: 'number', unit: '個' },
    ],
    availableCards: [
      { key: 'total_count_sum', title: '合計生産数', metric: 'sum', targetColumn: 'total_count', unit: '個', description: '期間内の総生産数' },
      { key: 'total_good_sum', title: '合計良品数', metric: 'sum', targetColumn: 'total_good', unit: '個', description: '期間内の総良品数' },
      { key: 'total_defect_sum', title: '合計不良数', metric: 'sum', targetColumn: 'total_defect', unit: '個', description: '期間内の総不良数' },
      { key: 'total_defect_max', title: '最大不良数/日', metric: 'max', targetColumn: 'total_defect', unit: '個', description: '1日あたりの最大不良数' },
    ],
    parameterSchema: [
      {
        name: 'start_date', displayName: '開始日', type: 'date', uiType: 'calendar', required: true,
        description: '集計したい期間の開始日を選んでください。',
      },
      {
        name: 'end_date', displayName: '終了日', type: 'date', uiType: 'calendar', required: true,
        description: '集計したい期間の終了日を選んでください（開始日以降の日付を指定してください）。',
      },
      {
        name: 'sta_no1', displayName: '工場', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA1',
        description: '集計対象の工場を選択してください。',
      },
      {
        name: 'sta_no2', displayName: 'ライン', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA2', dependsOn: 'sta_no1',
        description: '集計対象のラインを選択してください（工場を先に選ぶと絞り込まれます）。',
      },
      {
        name: 'sta_no3', displayName: '工程', type: 'master_ref', uiType: 'dropdown', required: false,
        masterTable: 'MST_STA3',
        description: '特定の工程に絞り込む場合は選択してください。未選択の場合は全工程を集計します。',
      },
      {
        name: 'model_no', displayName: '機種', type: 'search_ref', uiType: 'search_select', required: false,
        description: '機種名の一部を入力して絞り込めます。未入力の場合は全機種が対象です。',
      },
    ],
  },
  // ─── 2. 工程別不良率 ───
  {
    templateId: 't_defect_rate',
    templateName: '工程別不良率',
    businessCategory: '品質',
    description: '工程ごとの不良率・不良数・総数を集計します。勤務帯別の比較も可能です。',
    keywords: ['不良', '不良率', '品質', '良否', 'NG', '歩留まり'],
    sqlTemplate: `SELECT
  STA_NO3,
  SHIFT,
  AVG(DEFECT_RATE) AS defect_rate,
  SUM(DEFECT_COUNT) AS defect_count,
  SUM(TOTAL_COUNT)  AS total_count
FROM QUALITY_SUMMARY
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  {{#sta_no3}}AND STA_NO3 = :sta_no3{{/sta_no3}}
  {{#shift}}AND SHIFT = :shift{{/shift}}
GROUP BY STA_NO3, SHIFT
ORDER BY STA_NO3`,
    availableColumns: [
      { key: 'defect_rate', displayName: '不良率', type: 'number', unit: '%' },
      { key: 'defect_count', displayName: '不良数', type: 'number', unit: '個' },
      { key: 'total_count', displayName: '総数', type: 'number', unit: '個' },
    ],
    availableCards: [
      { key: 'defect_rate_avg', title: '平均不良率', metric: 'avg', targetColumn: 'defect_rate', unit: '%', description: '工程全体の平均不良率' },
      { key: 'defect_rate_max', title: '最大不良率', metric: 'max', targetColumn: 'defect_rate', unit: '%', description: '最も不良率が高い工程の値' },
      { key: 'defect_count_sum', title: '合計不良数', metric: 'sum', targetColumn: 'defect_count', unit: '個', description: '期間内の総不良数' },
    ],
    parameterSchema: [
      {
        name: 'start_date', displayName: '開始日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の開始日を選択してください。',
      },
      {
        name: 'end_date', displayName: '終了日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の終了日を選択してください。',
      },
      {
        name: 'sta_no1', displayName: '工場', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA1',
        description: '集計対象の工場を選択してください。',
      },
      {
        name: 'sta_no2', displayName: 'ライン', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA2', dependsOn: 'sta_no1',
        description: '集計対象のラインを選択してください。',
      },
      {
        name: 'sta_no3', displayName: '工程', type: 'master_ref', uiType: 'dropdown', required: false,
        masterTable: 'MST_STA3',
        description: '特定の工程に絞り込む場合に選択してください。未選択の場合は全工程を表示します。',
      },
      {
        name: 'shift', displayName: '勤務帯', type: 'enum', uiType: 'dropdown', required: false,
        options: [
          { value: 'D', label: '昼勤' },
          { value: 'N', label: '夜勤' },
          { value: 'ALL', label: '全日' },
        ],
        defaultValue: 'ALL',
        description: '勤務帯を選択してください。「全日」を選ぶと昼夜合算で集計します。',
      },
    ],
  },
  // ─── 3. トラブル件数 ───
  {
    templateId: 't_trouble_count',
    templateName: 'トラブル件数',
    businessCategory: '設備',
    description: '設備トラブル発生件数をコード別・日別に集計します。勤務帯の切り替わり時刻を設定することで夜勤またぎのデータを正しく集計できます。',
    keywords: ['トラブル', '設備', '停止', '故障', 'アラーム', '異常'],
    sqlTemplate: `SELECT
  MK_DATE,
  SHIFT,
  TROUBLE_CODE,
  COUNT(*) AS trouble_count
FROM TROUBLE_LOG
WHERE OCC_DATETIME >= TO_DATE(:start_date || ' ' || :shift_start_time, 'YYYY-MM-DD HH24MI')
  AND OCC_DATETIME <  TO_DATE(:end_date,   'YYYY-MM-DD') + 1
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  {{#sta_no3}}AND STA_NO3 = :sta_no3{{/sta_no3}}
  {{#shift}}AND SHIFT = :shift{{/shift}}
GROUP BY MK_DATE, SHIFT, TROUBLE_CODE
ORDER BY MK_DATE, TROUBLE_CODE`,
    availableColumns: [
      { key: 'trouble_count', displayName: 'トラブル件数', type: 'number', unit: '件' },
    ],
    availableCards: [
      { key: 'trouble_count_sum', title: '合計トラブル件数', metric: 'sum', targetColumn: 'trouble_count', unit: '件', description: '期間内の総トラブル件数' },
      { key: 'trouble_count_max', title: '最大件数/日', metric: 'max', targetColumn: 'trouble_count', unit: '件', description: '1日の最大トラブル件数' },
      { key: 'trouble_count_avg', title: '平均件数/日', metric: 'avg', targetColumn: 'trouble_count', unit: '件', description: '1日あたりの平均トラブル件数' },
    ],
    parameterSchema: [
      {
        name: 'start_date', displayName: '開始日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の開始日を選択してください。',
      },
      {
        name: 'end_date', displayName: '終了日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の終了日を選択してください。',
      },
      {
        name: 'sta_no1', displayName: '工場', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA1',
        description: '集計対象の工場を選択してください。',
      },
      {
        name: 'sta_no2', displayName: 'ライン', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA2', dependsOn: 'sta_no1',
        description: '集計対象のラインを選択してください。',
      },
      {
        name: 'sta_no3', displayName: '工程', type: 'master_ref', uiType: 'dropdown', required: false,
        masterTable: 'MST_STA3',
        description: '工程を絞り込む場合に選択してください。',
      },
      {
        name: 'shift', displayName: '勤務帯', type: 'enum', uiType: 'dropdown', required: false,
        options: [
          { value: 'D', label: '昼勤' },
          { value: 'N', label: '夜勤' },
          { value: 'ALL', label: '全日' },
        ],
        defaultValue: 'ALL',
        description: '勤務帯を選択してください。「全日」の場合は昼夜合算で集計します。',
      },
      {
        name: 'shift_start_time', displayName: '昼勤開始時刻', type: 'time', uiType: 'time_input', required: false,
        defaultValue: '0830',
        timeFormat: 'HHmm',
        description: '昼勤の開始時刻を「HHmm」形式で入力してください（例: 0830）。夜勤はこの時刻以前として扱います。',
      },
    ],
  },
  // ─── 4. 工程別測定データ ───
  {
    templateId: 't_quality_measurement',
    templateName: '工程別測定データ',
    businessCategory: '品質',
    description: '工程ごとの設定値と測定値を比較・可視化します。工程を選択すると、その工程で使われる測定項目が動的に取得されます。',
    keywords: ['測定', '計測', '寸法', '設定値', '実測', 'データ', '工程測定'],
    sqlTemplate: `SELECT
  MK_DATE,
  ITEM_CODE,
  ITEM_NAME,
  AVG(MEAS_VALUE) AS avg_m1,
  AVG(SET_VALUE)  AS avg_s1,
  MAX(MEAS_VALUE) AS max_m1,
  MIN(MEAS_VALUE) AS min_m1
FROM QUALITY_MEAS
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  AND STA_NO3 = :sta_no3
  {{#item_codes}}AND ITEM_CODE IN (:item_codes){{/item_codes}}
GROUP BY MK_DATE, ITEM_CODE, ITEM_NAME
ORDER BY MK_DATE, ITEM_CODE`,
    availableColumns: [
      { key: 'avg_m1', displayName: '測定値(平均)', type: 'number' },
      { key: 'avg_s1', displayName: '設定値(平均)', type: 'number' },
      { key: 'max_m1', displayName: '測定値(最大)', type: 'number' },
      { key: 'min_m1', displayName: '測定値(最小)', type: 'number' },
    ],
    availableCards: [
      { key: 'avg_m1_avg', title: '測定値 平均', metric: 'avg', targetColumn: 'avg_m1', description: '測定値の期間平均' },
      { key: 'max_m1_max', title: '測定値 最大', metric: 'max', targetColumn: 'max_m1', description: '測定値の最大値' },
    ],
    parameterSchema: [
      {
        name: 'start_date', displayName: '開始日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の開始日を選択してください。',
      },
      {
        name: 'end_date', displayName: '終了日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の終了日を選択してください。',
      },
      {
        name: 'sta_no1', displayName: '工場', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA1',
        description: '集計対象の工場を選択してください。',
      },
      {
        name: 'sta_no2', displayName: 'ライン', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA2', dependsOn: 'sta_no1',
        description: '集計対象のラインを選択してください。',
      },
      {
        name: 'sta_no3', displayName: '工程', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA3',
        description: '測定項目を取得するために工程の選択が必須です。',
      },
      {
        name: 'item_codes', displayName: '測定項目', type: 'dependent_ref', uiType: 'dynamic_checkbox', required: false,
        dependsOn: 'sta_no3',
        description: '表示したい測定項目にチェックを入れてください。工程を選択すると選択肢が自動で絞り込まれます（DBから動的取得）。',
      },
    ],
  },
  // ─── 5. 良品/不良品 比率 ───
  {
    templateId: 't_quality_ratio',
    templateName: '良品/不良品 比率',
    businessCategory: '品質',
    description: '良品と不良品の個数比率を円グラフ・棒グラフで可視化します。勤務帯別に集計することも可能です。',
    keywords: ['比率', '割合', '良品', '不良品', '円グラフ', 'パイ', '品質判定'],
    sqlTemplate: `SELECT
  SHIFT,
  SUM(GOOD_COUNT)   AS good_count,
  SUM(DEFECT_COUNT) AS defect_count
FROM QUALITY_RATIO
WHERE MK_DATE BETWEEN :start_date AND :end_date
  AND STA_NO1 = :sta_no1
  AND STA_NO2 = :sta_no2
  {{#sta_no3}}AND STA_NO3 = :sta_no3{{/sta_no3}}
  {{#shift}}AND SHIFT = :shift{{/shift}}
GROUP BY SHIFT`,
    availableColumns: [
      { key: 'good_count', displayName: '良品数', type: 'number', unit: '個' },
      { key: 'defect_count', displayName: '不良品数', type: 'number', unit: '個' },
    ],
    availableCards: [
      { key: 'good_count_sum', title: '合計良品数', metric: 'sum', targetColumn: 'good_count', unit: '個', description: '期間内の総良品数' },
      { key: 'defect_count_sum', title: '合計不良品数', metric: 'sum', targetColumn: 'defect_count', unit: '個', description: '期間内の総不良品数' },
    ],
    parameterSchema: [
      {
        name: 'start_date', displayName: '開始日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の開始日を選択してください。',
      },
      {
        name: 'end_date', displayName: '終了日', type: 'date', uiType: 'calendar', required: true,
        description: '集計期間の終了日を選択してください。',
      },
      {
        name: 'sta_no1', displayName: '工場', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA1',
        description: '集計対象の工場を選択してください。',
      },
      {
        name: 'sta_no2', displayName: 'ライン', type: 'master_ref', uiType: 'dropdown', required: true,
        masterTable: 'MST_STA2', dependsOn: 'sta_no1',
        description: '集計対象のラインを選択してください。',
      },
      {
        name: 'sta_no3', displayName: '工程', type: 'master_ref', uiType: 'dropdown', required: false,
        masterTable: 'MST_STA3',
        description: '特定の工程に絞り込む場合に選択してください。',
      },
      {
        name: 'shift', displayName: '勤務帯', type: 'enum', uiType: 'dropdown', required: false,
        options: [
          { value: 'D', label: '昼勤' },
          { value: 'N', label: '夜勤' },
          { value: 'ALL', label: '全日' },
        ],
        defaultValue: 'ALL',
        description: '勤務帯を選択してください。「全日」の場合は昼夜合算で集計します。',
      },
    ],
  },
];

// ============================================================
// チャートダミーデータ生成
// ============================================================
export function genDailyData(days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(2026, 1, 16 + i);
    return {
      date: `${d.getMonth() + 1}/${d.getDate()}`,
      生産数: Math.floor(800 + Math.random() * 400),
      良品数: Math.floor(750 + Math.random() * 350),
      不良数: Math.floor(5 + Math.random() * 30),
    };
  });
}

export function genProcessData() {
  return [
    { 工程: '工程1', 不良率: 1.2, 不良数: 12, 総数: 1000 },
    { 工程: '工程2', 不良率: 2.8, 不良数: 28, 総数: 1000 },
    { 工程: '工程3', 不良率: 0.5, 不良数: 5, 総数: 1000 },
    { 工程: '工程4', 不良率: 3.1, 不良数: 31, 総数: 1000 },
    { 工程: '工程5', 不良率: 1.7, 不良数: 17, 総数: 1000 },
  ];
}

export function genTroubleData(days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(2026, 1, 16 + i);
    return {
      date: `${d.getMonth() + 1}/${d.getDate()}`,
      トラブル件数: Math.floor(Math.random() * 5),
    };
  });
}

export function genQualityRatioData() {
  return [{ name: '良品', value: 9320 }, { name: '不良品', value: 680 }];
}

export function genMeasurementData(days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(2026, 1, 16 + i);
    return {
      date: `${d.getMonth() + 1}/${d.getDate()}`,
      '測定値01': +(10 + Math.random() * 2).toFixed(2),
      '設定値01': 11.0,
      '測定値02': +(20 + Math.random() * 3).toFixed(2),
      '設定値02': 21.5,
    };
  });
}

export function genTemplateData(templateId: string): Record<string, unknown>[] {
  switch (templateId) {
    case 't_daily_production': return genDailyData();
    case 't_defect_rate': return genProcessData();
    case 't_trouble_count': return genTroubleData();
    case 't_quality_measurement': return genMeasurementData();
    case 't_quality_ratio': return genQualityRatioData();
    default: return genDailyData();
  }
}

export function getDefaultGraphType(templateId: string): 'bar' | 'line' | 'pie' {
  if (templateId === 't_trouble_count') return 'line';
  if (templateId === 't_quality_ratio') return 'pie';
  return 'bar';
}

// ============================================================
// ダッシュボード（一覧用サンプル）
// ============================================================
export const mockDashboards: Dashboard[] = [
  {  dashboardId: 'db001',
    title: '工場A 2月第3週 生産実績ダッシュボード',
    ownerUserId: 'u001',
    dataSource: 'snowflake',
    createdAt: '2026-02-20T09:00:00',
    lastViewedAt: '2026-02-23T08:00:00',
    parameters: { start_date: '2026-02-16', end_date: '2026-02-22', sta_no1: 'A', sta_no2: '2' },
    graphs: [
      {
        graphId: 'g001', title: '日別生産数推移', type: 'bar', templateId: 't_daily_production',
        columnSelection: 'production_count',
        layout: { x: 0, y: 0, w: 6, h: 4 },
        data: genDailyData(7),
      },
      {
        graphId: 'g002', title: '工程別不良率', type: 'bar', templateId: 't_defect_rate',
        columnSelection: 'defect_rate',
        layout: { x: 6, y: 0, w: 6, h: 4 },
        data: genProcessData(),
      },
      {
        graphId: 'g003', title: 'トラブル件数推移', type: 'line', templateId: 't_trouble_count',
        columnSelection: 'trouble_count',
        layout: { x: 0, y: 4, w: 6, h: 4 },
        data: genTroubleData(),
      },
      {
        graphId: 'g004', title: '良品/不良品 比率', type: 'pie', templateId: 't_quality_ratio',
        columnSelection: 'good_count',
        layout: { x: 6, y: 4, w: 6, h: 4 },
        data: genQualityRatioData(),
      },
    ],
    numbers: [
      { id: 'n001', title: '合計生産数', metric: 'sum', targetColumn: 'production_count', value: 7842, unit: '個', layout: { x: 0, y: 8, w: 3, h: 2 } },
      { id: 'n002', title: '平均不良率', metric: 'avg', targetColumn: 'defect_rate', value: 1.86, unit: '%', layout: { x: 3, y: 8, w: 3, h: 2 } },
      { id: 'n003', title: '最大トラブル件数', metric: 'max', targetColumn: 'trouble_count', value: 4, unit: '件', layout: { x: 6, y: 8, w: 3, h: 2 } },
      { id: 'n004', title: '平均稼働率', metric: 'avg', targetColumn: 'operation_rate', value: 91.6, unit: '%', layout: { x: 9, y: 8, w: 3, h: 2 } },
    ],
    texts: [],
    alertSettings: [
      { target: 'defect_rate', upperLimit: 3.0 },
      { target: 'operation_rate', lowerLimit: 85.0 },
    ],
    autoRefresh: { enabled: true, daysOfWeek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], times: ['08:00', '13:00'] },
  },
  {
    dashboardId: 'db002',
    title: '品質トレンド分析（2月）',
    ownerUserId: 'u001',
    dataSource: 'snowflake',
    createdAt: '2026-02-18T10:00:00',
    lastViewedAt: '2026-02-22T16:00:00',
    parameters: { start_date: '2026-02-01', end_date: '2026-02-22', sta_no1: 'A' },
    graphs: [
      {
        graphId: 'g010', title: '不良率トレンド', type: 'line', templateId: 't_defect_rate',
        columnSelection: 'defect_rate',
        layout: { x: 0, y: 0, w: 12, h: 4 },
        data: genDailyData(22).map((d, i) => ({ date: d.date, 不良率: +(1 + Math.random() * 3).toFixed(1) })),
      },
    ],
    numbers: [
      { id: 'n010', title: '月間平均不良率', metric: 'avg', targetColumn: 'defect_rate', value: 2.1, unit: '%', layout: { x: 0, y: 4, w: 4, h: 2 } },
    ],
    texts: [],
    alertSettings: [],
    autoRefresh: { enabled: false, daysOfWeek: [], times: [] },
  },
  {
    dashboardId: 'db003',
    title: '工場B リアルタイム監視',
    ownerUserId: 'u002',
    dataSource: 'oracle',
    createdAt: '2026-02-22T14:00:00',
    lastViewedAt: '2026-02-23T07:30:00',
    parameters: { start_date: '2026-02-23', end_date: '2026-02-23', sta_no1: 'B' },
    graphs: [
      {
        graphId: 'g020', title: '本日の生産数', type: 'bar', templateId: 't_daily_production',
        columnSelection: 'production_count',
        layout: { x: 0, y: 0, w: 6, h: 4 },
        data: [
          { date: '8:00', 生産数: 120 }, { date: '9:00', 生産数: 145 },
          { date: '10:00', 生産数: 132 }, { date: '11:00', 生産数: 158 },
          { date: '12:00', 生産数: 60 }, { date: '13:00', 生産数: 140 },
        ],
      },
    ],
    numbers: [
      { id: 'n020', title: '本日生産数', metric: 'sum', targetColumn: 'production_count', value: 755, unit: '個', layout: { x: 0, y: 4, w: 6, h: 2 } },
    ],
    texts: [],
    alertSettings: [],
    autoRefresh: { enabled: true, daysOfWeek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], times: ['08:00', '10:00', '12:00', '14:00', '16:00'] },
  },
];

// --- AI チャットシミュレーション ---
const proposal1: DashboardProposal = {
  id: 'prop1',
  title: '生産実績ダッシュボード案A',
  description: '日別生産数 + 工程別不良率 + トラブル件数の3グラフ構成',
  templates: ['t_daily_production', 't_defect_rate', 't_trouble_count'],
  graphs: [
    { graphId: 'pg1', title: '日別生産数', type: 'bar', templateId: 't_daily_production', columnSelection: 'production_count', layout: { x: 0, y: 0, w: 6, h: 4 }, data: genDailyData(7) },
    { graphId: 'pg2', title: '工程別不良率', type: 'bar', templateId: 't_defect_rate', columnSelection: 'defect_rate', layout: { x: 6, y: 0, w: 6, h: 4 }, data: genProcessData() },
    { graphId: 'pg3', title: 'トラブル件数推移', type: 'line', templateId: 't_trouble_count', columnSelection: 'trouble_count', layout: { x: 0, y: 4, w: 12, h: 4 }, data: genTroubleData() },
  ],
  numbers: [
    { id: 'pn1', title: '合計生産数', metric: 'sum', targetColumn: 'production_count', value: 7842, unit: '個', layout: { x: 0, y: 8, w: 4, h: 2 } },
    { id: 'pn2', title: '平均不良率', metric: 'avg', targetColumn: 'defect_rate', value: 1.86, unit: '%', layout: { x: 4, y: 8, w: 4, h: 2 } },
  ],
};

const proposal2: DashboardProposal = {
  id: 'prop2',
  title: '生産実績ダッシュボード案B',
  description: '生産数 + トラブル件数の2グラフ構成（シンプル版）',
  templates: ['t_daily_production', 't_trouble_count'],
  graphs: [
    { graphId: 'pg4', title: '日別生産数', type: 'bar', templateId: 't_daily_production', columnSelection: 'production_count', layout: { x: 0, y: 0, w: 12, h: 4 }, data: genDailyData(7) },
    { graphId: 'pg5', title: 'トラブル件数', type: 'line', templateId: 't_trouble_count', columnSelection: 'trouble_count', layout: { x: 0, y: 4, w: 12, h: 4 }, data: genTroubleData() },
  ],
  numbers: [
    { id: 'pn3', title: '合計生産数', metric: 'sum', targetColumn: 'production_count', value: 7842, unit: '個', layout: { x: 0, y: 8, w: 6, h: 2 } },
  ],
};

export const mockChatFlow: ChatMessage[] = [
  { id: 'c1', role: 'user', content: '昨日の工場Aライン2の生産実績を見たい', timestamp: '2026-02-23T08:01:00' },
  {
    id: 'c2', role: 'ai', timestamp: '2026-02-23T08:01:05',
    content: '工場Aライン2の生産実績ダッシュボードを2案ご用意しました。右側のタブから案を選択してください。\n\n- **案A**: 日別生産数 + 工程別不良率 + 稼働率（3グラフ構成）\n- **案B**: 日別生産数 + トラブル件数（シンプル版）',
    proposals: [proposal1, proposal2],
  },
  { id: 'c3', role: 'user', content: '案Aでお願い。あと同じ期間でトラブル件数も追加して', timestamp: '2026-02-23T08:02:00' },
  {
    id: 'c4', role: 'ai', timestamp: '2026-02-23T08:02:03',
    content: '案Aをベースに、トラブル件数グラフを追加しました。\n\n【パラメータ確認】\n✅ 前のグラフと同じ条件で取得\n- 期間: 2/22\n- 工場: A\n- ライン: 2\n\nダッシュボードのプレビューが更新されています。',
  },
  { id: 'c5', role: 'user', content: 'いい感じ！保存して', timestamp: '2026-02-23T08:03:00' },
  {
    id: 'c6', role: 'ai', timestamp: '2026-02-23T08:03:02',
    content: 'ダッシュボード「工場A 2月第3週 生産実績ダッシュボード」として保存しました。\n\nタイトルは変更できます。展開する場合は「展開」ボタンからどうぞ。',
  },
];

// --- 共起データ（成長ロジック） ---
export const mockCooccurrence = [
  { templateA: 't_daily_production', templateB: 't_defect_rate', count: 42 },
  { templateA: 't_daily_production', templateB: 't_operation_rate', count: 38 },
  { templateA: 't_defect_rate', templateB: 't_trouble_count', count: 25 },
  { templateA: 't_daily_production', templateB: 't_trouble_count', count: 20 },
];
