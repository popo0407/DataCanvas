// ============================================================
// 型定義 - AI活用ダッシュボード自動生成システム
// ============================================================

/** ユーザーロール */
export type UserRole = 'admin' | 'user';

/** ユーザー */
export interface User {
  id: string;
  name: string;
  role: UserRole;
}

/** グラフ種別 */
export type GraphType = 'bar' | 'line' | 'pie' | 'table';

/** メトリクス種別 */
export type MetricType = 'sum' | 'avg' | 'max' | 'min';

/** パラメータ型 */
export type ParameterType = 'date' | 'number' | 'enum' | 'master_ref' | 'search_ref' | 'dependent_ref' | 'time';

/** パラメータUI種別 */
export type ParameterUIType = 'calendar' | 'text' | 'spinner' | 'dropdown' | 'search_select' | 'dynamic_checkbox' | 'time_input';

/** パラメータ定義 */
export interface ParameterDef {
  name: string;
  displayName: string;
  type: ParameterType;
  uiType: ParameterUIType;
  required: boolean;
  defaultValue?: string;
  /** 選択肢（type=enum 時） */
  options?: { value: string; label: string }[];
  masterTable?: string;
  dependsOn?: string;
  /** AIチャットでユーザーへ表示するプロンプト説明 */
  description?: string;
  /** 数値型の最小値 */
  min?: number;
  /** 数値型の最大値 */
  max?: number;
  /** 時刻型のフォーマット例: 'HH:mm' | 'HHmm' */
  timeFormat?: string;
}

/** グラフパネル */
export interface GraphPanel {
  graphId: string;
  title: string;
  type: GraphType;
  templateId: string;
  columnSelection: string;
  layout: { x: number; y: number; w: number; h: number };
  data?: Record<string, unknown>[];
  /** X軸ラベル（日付、工場名など） */
  xAxisLabel?: string;
  /** Y軸ラベル（生産数（個）など） */
  yAxisLabel?: string;
  /** グラフ単位のアラート設定 */
  alertSettings?: AlertSetting[];
  /** グラフ追加時のAI会話履歴 */
  chatHistory?: { role: 'bot' | 'user'; text: string }[];
}

/** 数値パネル */
export interface NumberPanel {
  id: string;
  title: string;
  metric: MetricType;
  targetColumn: string;
  value: number;
  unit?: string;
  layout: { x: number; y: number; w: number; h: number };
}

/** テキストパネル */
export interface TextPanel {
  id: string;
  content: string;
  layout: { x: number; y: number; w: number; h: number };
}

/** アラート設定 */
export interface AlertSetting {
  target: string;
  upperLimit?: number;
  lowerLimit?: number;
}

/** 自動更新設定 */
export interface AutoRefreshSetting {
  enabled: boolean;
  daysOfWeek: string[];
  times: string[];
}

/** ダッシュボード */
export interface Dashboard {
  dashboardId: string;
  title: string;
  ownerUserId: string;
  dataSource: 'snowflake' | 'oracle';
  createdAt: string;
  lastViewedAt: string;
  graphs: GraphPanel[];
  numbers: NumberPanel[];
  texts: TextPanel[];
  alertSettings: AlertSetting[];
  autoRefresh: AutoRefreshSetting;
  parameters: Record<string, string>;
}

/** テンプレート */
export interface Template {
  templateId: string;
  templateName: string;
  businessCategory: string;
  description: string;
  /** SQL文テンプレート（:param_name 形式のプレースホルダー） */
  sqlTemplate?: string;
  availableColumns: { key: string; displayName: string; type: string; unit?: string }[];
  parameterSchema: ParameterDef[];
}

/** チャットメッセージ */
export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  content: string;
  timestamp: string;
  proposals?: DashboardProposal[];
}

/** ダッシュボード提案 */
export interface DashboardProposal {
  id: string;
  title: string;
  description: string;
  templates: string[];
  graphs: GraphPanel[];
  numbers: NumberPanel[];
}

/** パラメータ流用モード */
export type ReuseMode = 'full' | 'partial' | 'new';

// ============================================================
// キャンバスグリッドレイアウト（64×36, 16:9）
// ============================================================

/** キャンバス上のパネル種別 */
export type CanvasPanelType = 'graph' | 'number' | 'text';

/** テキストパネルのスタイル */
export interface CanvasTextStyle {
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  color: string;
  align: 'left' | 'center' | 'right';
  background: string;
}

/** 集計メトリクス
 * - sum: 合計
 * - avg: 平均
 * - max: 最大値
 * - min: 最小値
 * - first_by: 先頭値（ソートカラムの昇順で最初の行の値）
 * - last_by: 末尾値（ソートカラムの昇順で最後の行の値）
 */
export type CanvasMetric = 'sum' | 'avg' | 'max' | 'min' | 'first_by' | 'last_by';

/** 数値パネルの設定 */
export interface CanvasNumberConfig {
  title: string;
  columnKey: string;
  columnLabel: string;
  metric: CanvasMetric;
  /** first_by / last_by 時の並び替え基準カラム */
  sortByColumn?: string;
  value: number;
  unit: string;
}

/** グラフパネルのキャンバス設定（CreatePage で組み立てる GraphEntry を保持） */
export interface CanvasGraphConfig {
  graphPanel: GraphPanel;
  params: Record<string, string | string[]>;
  alertConditions: { columnKey: string; columnLabel: string; unit: string; metric: string; sortByColumn?: string; upperLimit: string; lowerLimit: string }[];
}

/** キャンバス上の1パネル */
export interface CanvasPanel {
  /** react-grid-layout の "i" キーと共通 */
  id: string;
  type: CanvasPanelType;
  /** グリッド座標・サイズ（タイル単位, 64×36 グリッド） */
  x: number;
  y: number;
  w: number;
  h: number;
  /* パネル種別ごとのデータ */
  graphConfig?: CanvasGraphConfig;
  numberConfig?: CanvasNumberConfig;
  textContent?: string;
  textStyle?: CanvasTextStyle;
}

/** ダッシュボード1ページ */
export interface DashboardPageData {
  pageId: string;
  title: string;
  panels: CanvasPanel[];
}

/** グリッド定数 */
export const GRID_COLS = 64;
export const GRID_ROWS = 36;
