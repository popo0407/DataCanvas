// ============================================================
// CreatePage.tsx - ダッシュボード作成 & 会話型フロー構築
// ============================================================
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import type { GraphPanel } from '../types';
import type { DashboardPageData, CanvasPanel } from '../types';
import { GRID_COLS } from '../types';
import { DashboardCanvas } from '../components/DashboardCanvas';
import {
  mockTemplates, masterSta1, masterSta2, masterSta3,
  genTemplateData, getDefaultGraphType, mockDashboards,
} from '../data/mockData';
import type { MockTemplate } from '../data/mockData';

// ─────────────────────────────────────────────
// 型定義
// ─────────────────────────────────────────────

/** SQLクエリに渡すパラメータ (MK_DATE・STA_NOなど) */
type GraphParams = Record<string, string | string[]>;

/** 集計メトリクス */
type AlertMetric = 'sum' | 'avg' | 'max' | 'min' | 'first_by' | 'last_by';

/** アラート条件 (カラム単位で設定) */
interface AlertCondition {
  columnKey: string;
  columnLabel: string;
  unit: string;
  /** 判定する集計値の種類 */
  metric: AlertMetric;
  /** first_by / last_by 時の並び替え基準カラム */
  sortByColumn: string;
  upperLimit: string;
  lowerLimit: string;
}

/** ユーザーが動的に追加する数値パネル */
interface NumberPanelEntry {
  id: string;
  title: string;
  columnKey: string;
  columnLabel: string;
  metric: AlertMetric;
  /** first_by / last_by 時の並び替え基準カラム */
  sortByColumn?: string;
  value: number;
  unit: string;
}

/** グラフと集計関連データ */
interface GraphEntry {
  graph: GraphPanel;
  chatLog: ChatBubble[];
  params: GraphParams;
  alertConditions: AlertCondition[];
  numberPanels: NumberPanelEntry[];
}

/** 設定モーダルのタブ */
type SettingsTab = 'params' | 'alert' | 'numbers' | 'copy' | 'json';

/** 設定モーダルの状態 */
interface SettingsModalState {
  graphIdx: number;
  tab: SettingsTab;
  editParams: GraphParams;
  editAlerts: AlertCondition[];
  newPanelCol: string;
  newPanelMetric: AlertMetric;
  newPanelSortByColumn: string;
  newPanelTitle: string;
  copyStart: string;
  copyEnd: string;
}

interface ChatBubble {
  id: number;
  role: 'bot' | 'user';
  text: string;
}

type FlowStep = 'want' | 'period' | 'sta1' | 'sta2' | 'sta3' | 'templates' | 'graph_title' | 'graph_added' | 'continuation' | 'post_graph_prompt';
type PeriodMode = 'relative' | 'custom' | 'shift';

const RELATIVE_OPTIONS = [
  { label: '過去1時間', value: 'past_1h' },
  { label: '過去6時間', value: 'past_6h' },
  { label: '過去1日', value: 'past_1d' },
  { label: '過去7日', value: 'past_7d' },
  { label: '過去1ヶ月', value: 'past_1m' },
];

const PIE_COLORS = ['#22c55e', '#ef4444', '#3b82f6', '#f59e0b'];

/** 相対期間値から日本語ラベルを返す (past_3d → "直近7日") */
function getRelLabel(val: string): string {
  const preset = RELATIVE_OPTIONS.find(o => o.value === val);
  if (preset) return preset.label;
  const md = val.match(/^past_(\d+)d$/);
  if (md) return `直近${md[1]}日`;
  const mh = val.match(/^past_(\d+)h$/);
  if (mh) return `直近${mh[1]}時間`;
  const mm = val.match(/^past_(\d+)m$/);
  if (mm) return `直近${mm[1]}ヶ月`;
  return val;
}

/** シフト相対のラベル */
function getShiftLabel(days: string, time: string): string {
  return `始業${time}基準 / 前${days}日分`;
}
const METRIC_LABELS: Record<string, string> = {
  sum: '合計', 
  avg: '平均', 
  max: '最大', 
  min: '最小',
  first_by: '先頭値（ソート昇順の最初）', 
  last_by: '末尾値（ソート昇順の最後）',
};

// ─────────────────────────────────────────────
// ヘルパ関数
// ─────────────────────────────────────────────

function generateDashboardTitle(graphs: GraphEntry[]): string {
  const categories = [...new Set(graphs.map(e => {
    const tpl = mockTemplates.find(t => t.templateId === e.graph.templateId);
    return tpl?.businessCategory ?? '生産';
  }))];
  const factories = graphs
    .map(e => {
      const sta1 = e.params['sta_no1'];
      if (!sta1 || (Array.isArray(sta1) && sta1.length === 0)) return null;
      const val = Array.isArray(sta1) ? sta1[0] : sta1;
      return masterSta1.find(s => s.value === val)?.label ?? null;
    })
    .filter((v): v is string => v !== null);
  const uniqFactories = [...new Set(factories)];
  const factory = uniqFactories[0] ?? '工場';
  const cat = categories.join('・');
  const now = new Date();
  const ymd = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
  return `${factory} ${cat}ダッシュボード (${ymd})`;
}

function calcValue(
  data: Record<string, unknown>[],
  col: string,
  metric: AlertMetric,
  sortByColumn?: string,
): number {
  if (metric === 'first_by' || metric === 'last_by') {
    const sortKey = sortByColumn || col;
    const sorted = [...data].sort((a, b) => Number(a[sortKey] ?? 0) - Number(b[sortKey] ?? 0));
    const row = metric === 'first_by' ? sorted[0] : sorted[sorted.length - 1];
    return row ? +Number(row[col] ?? 0).toFixed(2) : 0;
  }
  const nums = data.map(r => Number(r[col] ?? 0)).filter(n => !isNaN(n));
  if (nums.length === 0) return 0;
  if (metric === 'sum') return +nums.reduce((a, b) => a + b, 0).toFixed(2);
  if (metric === 'avg') return +(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2);
  if (metric === 'max') return Math.max(...nums);
  return Math.min(...nums);
}

function paramToLabel(name: string, val: string | string[]): string {
  if (!val || (Array.isArray(val) && val.length === 0)) return '';
  if (name === 'sta_no1') {
    const v = Array.isArray(val) ? val[0] : val;
    return masterSta1.find(s => s.value === v)?.label ?? v;
  }
  if (name === 'sta_no2') {
    const arr = Array.isArray(val) ? val : [val];
    const all = Object.values(masterSta2).flat();
    return arr.map(v => all.find(s => s.value === v)?.label ?? v).join(', ');
  }
  if (name === 'sta_no3') {
    const arr = Array.isArray(val) ? val : [val];
    return arr.map(v => masterSta3.find(s => s.value === v)?.label ?? v).join(', ');
  }
  return Array.isArray(val) ? val.join(', ') : String(val);
}

// ─────────────────────────────────────────────
// ミニグラフレビューコンポーネント
// ─────────────────────────────────────────────
function MiniGraph({ templateId }: { templateId: string }) {
  const data = genTemplateData(templateId);
  const gtype = getDefaultGraphType(templateId);
  const xKey = ('date' in (data[0] as object)) ? 'date' : ('工場' in (data[0] as object)) ? '工場' : 'ライン';
  const xAxisLabel = xKey === 'date' ? '日付' : xKey === '工場' ? '工場' : 'ライン';
  
  if (gtype === 'pie') {
    const pdata = data as { name: string; value: number }[];
    return (
      <ResponsiveContainer width="100%" height={120}>
        <PieChart>
          <Pie data={pdata} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={45}>
            {pdata.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    );
  }
  const keys = Object.keys(data[0] as object).filter(k => k !== 'date' && k !== '工場' && k !== 'ライン');
  if (gtype === 'line') {
    return (
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={data as Record<string, unknown>[]}>
          <XAxis dataKey={xKey} tick={{ fontSize: 18 }} label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 18 }} />
          <YAxis tick={{ fontSize: 18 }} />
          <Tooltip />
          {keys.map((k, i) => (
            <Line key={k} dataKey={k} stroke={['#3b82f6', '#22c55e', '#f59e0b'][i % 3]} dot={false} strokeWidth={2} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={120}>
      <BarChart data={data as Record<string, unknown>[]}>
        <XAxis dataKey={xKey} tick={{ fontSize: 18 }} label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 18 }} />
        <YAxis tick={{ fontSize: 18 }} />
        <Tooltip />
        {keys.map((k, i) => (
          <Bar key={k} dataKey={k} fill={['#3b82f6', '#22c55e', '#f59e0b', '#ef4444'][i % 4]} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─────────────────────────────────────────────
// 追加済みグラフ描画コンポーネント
// ─────────────────────────────────────────────
function AddedGraph({ graph }: { graph: GraphPanel }) {
  const data = graph.data as Record<string, unknown>[];
  const keys = Object.keys(data[0] || {}).filter(k => k !== 'date' && k !== '工場');
  const xKey = Object.keys(data[0] || {}).find(k => k === 'date' || k === '工場' || k === 'name') || 'date';
  const xAxisLabel = graph.xAxisLabel || xKey;
  const yAxisLabel = graph.yAxisLabel || '';
  
  if (graph.type === 'pie') {
    const pdata = data as { name: string; value: number }[];
    return (
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={pdata} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
            {pdata.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    );
  }
  if (graph.type === 'line') {
    return (
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data}>
          <XAxis 
            dataKey={xKey} 
            tick={{ fontSize: 22 }} 
            label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 20 }}
          />
          <YAxis 
            tick={{ fontSize: 22 }}
            label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 20 }}
          />
          <Tooltip />
          <Legend />
          {keys.map((k, i) => (
            <Line key={k} dataKey={k} stroke={['#3b82f6', '#22c55e', '#f59e0b'][i % 3]} strokeWidth={2} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <XAxis 
          dataKey={xKey} 
          tick={{ fontSize: 22 }}
          label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 20 }}
        />
        <YAxis 
          tick={{ fontSize: 22 }}
          label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 20 }}
        />
        <Tooltip />
        <Legend />
        {keys.map((k, i) => (
          <Bar key={k} dataKey={k} fill={['#3b82f6', '#22c55e', '#f59e0b', '#ef4444'][i % 4]} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─────────────────────────────────────────────
// 設定モーダル & タブ
// ─────────────────────────────────────────────
function SettingsModal({
  modal,
  entries,
  canvasPages,
  onClose,
  onSave,
  onAddPanel,
  onDeletePanel,
  onCopy,
}: {
  modal: SettingsModalState;
  entries: GraphEntry[];
  canvasPages: DashboardPageData[];
  onClose: () => void;
  onSave: (updated: Pick<SettingsModalState, 'editParams' | 'editAlerts'>) => void;
  onAddPanel: (panel: Omit<NumberPanelEntry, 'id' | 'value'>) => void;
  onDeletePanel: (panelId: string) => void;
  onCopy: (params: GraphParams, title: string) => void;
}) {
  const entry = entries[modal.graphIdx];
  if (!entry) return null;
  const tpl = mockTemplates.find(t => t.templateId === entry.graph.templateId)!;

  const [tab, setTab] = useState<SettingsTab>(modal.tab);
  const [editParams, setEditParams] = useState<GraphParams>(modal.editParams);
  const [editAlerts, setEditAlerts] = useState<AlertCondition[]>(modal.editAlerts);
  const [newPanelCol, setNewPanelCol] = useState(
    modal.newPanelCol || tpl.availableColumns[0]?.key || ''
  );
  const [newPanelMetric, setNewPanelMetric] = useState<AlertMetric>(modal.newPanelMetric);
  const [newPanelSortByColumn, setNewPanelSortByColumn] = useState(modal.newPanelSortByColumn);
  const [newPanelTitle, setNewPanelTitle] = useState(modal.newPanelTitle);
  const [copyStart, setCopyStart] = useState(modal.copyStart);
  const [copyEnd, setCopyEnd] = useState(modal.copyEnd);

  // 期間ピッカー状態（start_dateを持つテンプレート用）
  const hasPeriodParam = tpl.parameterSchema.some(p => p.name === 'start_date');
  const [editPeriodMode, setEditPeriodMode] = useState<PeriodMode>(
    (modal.editParams.period_mode as PeriodMode | undefined) ?? 'relative'
  );
  const [editRelCustomInput, setEditRelCustomInput] = useState('');
  const [editRelCustomUnit, setEditRelCustomUnit] = useState<'h' | 'd' | 'm'>('d');
  const [copyParams, setCopyParams] = useState<GraphParams>({ ...entry.params });
  const [copyTitle, setCopyTitle] = useState(`${entry.graph.title}（コピー）`);

  const TABS: { key: SettingsTab; label: string; icon: string }[] = [
    { key: 'params',  label: 'パラメータ変更', icon: '🔧' },
    { key: 'alert',   label: 'アラート設定',   icon: '⚠️' },
    { key: 'numbers', label: '数値パネル追加',  icon: '🔢' },
    { key: 'copy',    label: 'グラフコピー',    icon: '📋' },
    { key: 'json',    label: 'JSON表示',        icon: '{}' },
  ];

  const updateAlert = (idx: number, field: keyof AlertCondition, val: string) => {
    setEditAlerts(prev => prev.map((a, i) => (i === idx ? { ...a, [field]: val } : a)));
  };

  const toggleMultiParam = (name: string, val: string) => {
    setEditParams(prev => {
      const cur = (prev[name] as string[] | undefined) ?? [];
      const next = cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val];
      return { ...prev, [name]: next };
    });
  };

  const handleParamChange = (name: string, val: string) => {
    if (name === 'sta_no1') {
      setEditParams(prev => ({ ...prev, sta_no1: val, sta_no2: [], sta_no3: [] }));
    } else {
      setEditParams(prev => ({ ...prev, [name]: val }));
    }
  };

  const handleSave = () => {
    onSave({ editParams, editAlerts });
    onClose();
  };

  const handleCopyParamChange = (name: string, val: string) => {
    if (name === 'sta_no1') {
      setCopyParams(prev => ({ ...prev, sta_no1: val, sta_no2: [], sta_no3: [] }));
    } else {
      setCopyParams(prev => ({ ...prev, [name]: val }));
    }
  };

  const toggleCopyMultiParam = (name: string, v: string) => {
    setCopyParams(prev => {
      const cur = (prev[name] as string[] | undefined) ?? [];
      const next = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v];
      return { ...prev, [name]: next };
    });
  };

  /** ps を渡すとコピー用パラメータ状態で描画、省略時は editParams を使用 */
  const renderParamField = (
    param: MockTemplate['parameterSchema'][0],
    ps?: { params: GraphParams; changeParam: (n: string, v: string) => void; toggleMulti: (n: string, v: string) => void },
  ) => {
    const params   = ps?.params      ?? editParams;
    const changeFn = ps?.changeParam ?? handleParamChange;
    const toggleFn = ps?.toggleMulti ?? toggleMultiParam;
    const val = params[param.name];
    if (param.uiType === 'calendar') {
      return (
        <input
          type="date"
          style={inputStyle}
          value={(val as string) ?? ''}
          onChange={e => changeFn(param.name, e.target.value)}
        />
      );
    }
    if (param.uiType === 'dropdown' && param.name === 'sta_no1') {
      return (
        <select
          style={inputStyle}
          value={(val as string) ?? ''}
          onChange={e => changeFn(param.name, e.target.value)}
        >
          <option value="">-- 選択してください --</option>
          {masterSta1.map(s => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      );
    }
    if (param.uiType === 'dropdown' && param.name === 'sta_no2') {
      const sta1Val = (params['sta_no1'] as string) ?? '';
      const options = masterSta2[sta1Val] ?? [];
      const selected = (params['sta_no2'] as string[]) ?? [];
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              style={selected.includes(o.value) ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
              onClick={() => toggleFn('sta_no2', o.value)}
            >
              {o.label}
            </button>
          ))}
          {options.length === 0 && (
            <span style={{ fontSize: 12, color: '#94a3b8' }}>工場をまず選択してください</span>
          )}
        </div>
      );
    }
    if (param.uiType === 'dropdown' && param.name === 'sta_no3') {
      const selected = (params['sta_no3'] as string[]) ?? [];
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {masterSta3.map(o => (
            <button
              key={o.value}
              type="button"
              style={selected.includes(o.value) ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
              onClick={() => toggleFn('sta_no3', o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    }
    if (param.uiType === 'dynamic_checkbox') {
      const selected = (params[param.name] as string[]) ?? [];
      const options = ['測定ページ01', '測定ページ02', '測定ページ03'];
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {options.map(o => (
            <button
              key={o}
              type="button"
              style={selected.includes(o) ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
              onClick={() => toggleFn(param.name, o)}
            >
              {o}
            </button>
          ))}
        </div>
      );
    }
    // enum: options 付き dropdown
    if (param.uiType === 'dropdown' && param.options && param.options.length > 0) {
      return (
        <select
          style={inputStyle}
          value={(val as string) ?? (param.defaultValue ?? '')}
          onChange={e => changeFn(param.name, e.target.value)}
        >
          {!param.required && <option value="">-- 選択してください --</option>}
          {param.options.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      );
    }
    // time_input
    if (param.uiType === 'time_input') {
      const fmt = (param as unknown as { timeFormat?: string }).timeFormat ?? 'HH:mm';
      return fmt === 'HHmm' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="text"
            maxLength={4}
            style={{ ...inputStyle, width: 80 }}
            placeholder="例: 0830"
            value={(val as string) ?? (param.defaultValue ?? '')}
            onChange={e => changeFn(param.name, e.target.value)}
          />
          <span style={{ fontSize: 11, color: '#94a3b8' }}>HHmm 形式</span>
        </div>
      ) : (
        <input
          type="time"
          style={inputStyle}
          value={(val as string) ?? (param.defaultValue ?? '')}
          onChange={e => changeFn(param.name, e.target.value)}
        />
      );
    }
    // search_select（自由入力で候補絞り込み）
    if (param.uiType === 'search_select') {
      return (
        <input
          type="text"
          style={inputStyle}
          placeholder={`${param.displayName}を入力（部分一致で検索）`}
          value={(val as string) ?? ''}
          onChange={e => changeFn(param.name, e.target.value)}
        />
      );
    }
    // 汎用 dropdown（options なし・master_ref など）
    if (param.uiType === 'dropdown') {
      return (
        <input
          type="text"
          style={inputStyle}
          placeholder={`${param.displayName}を入力`}
          value={(val as string) ?? ''}
          onChange={e => changeFn(param.name, e.target.value)}
        />
      );
    }
    return (
      <input
        type="text"
        style={inputStyle}
        value={(val as string) ?? ''}
        onChange={e => changeFn(param.name, e.target.value)}
      />
    );
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div
        style={{ ...styles.modal, width: 900 }}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-label="グラフ設定"
      >
        {/* ヘッダー */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#1e293b' }}>グラフ設定</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{entry.graph.title}</div>
          </div>
          <button
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: '#94a3b8' }}
            onClick={onClose}
            aria-label="閉じる"
          >
            x
          </button>
        </div>

        {/* タブバー */}
        <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: '1px solid #e2e8f0', overflowX: 'auto' }}>
          {TABS.map(t => (
            <button
              key={t.key}
              type="button"
              style={{
                padding: '8px 12px',
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
                background: 'none',
                whiteSpace: 'nowrap',
                borderBottom: tab === t.key ? '2px solid #3b82f6' : '2px solid transparent',
                color: tab === t.key ? '#3b82f6' : '#64748b',
              }}
              onClick={() => setTab(t.key)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* タブコンテンツ */}
        <div style={{ minHeight: 260, maxHeight: 400, overflowY: 'auto' }}>

          {/* パラメータ変更 */}
          {tab === 'params' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                SQLクエリに渡すパラメータを変更します。変更後は「保存」でグラフに反映されます。
              </p>

              {/* 期間ピッカー (start_dateを持つテンプレートのみ表示) */}
              {hasPeriodParam && (
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 10 }}>期間設定</div>

                  {/* モード切り替え */}
                  <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
                    {(['relative', 'custom', 'shift'] as PeriodMode[]).map(m => (
                      <button
                        key={m}
                        type="button"
                        style={editPeriodMode === m ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
                        onClick={() => {
                          setEditPeriodMode(m);
                          setEditParams(prev => ({ ...prev, period_mode: m }));
                        }}
                      >
                        {m === 'relative' ? '相対期間' : m === 'custom' ? '期間指定' : 'シフト相対'}
                      </button>
                    ))}
                  </div>

                  {/* 相対期間 */}
                  {editPeriodMode === 'relative' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {/* 直近N + 単位 + 適用 */}
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>直近</span>
                        <input
                          type="number"
                          min="1"
                          style={{ ...inputStyle, width: 70 }}
                          placeholder="N"
                          value={editRelCustomInput}
                          onChange={e => setEditRelCustomInput(e.target.value)}
                        />
                        {/* 単位切り替え */}
                        {(['h', 'd', 'm'] as const).map(u => (
                          <button
                            key={u}
                            type="button"
                            style={editRelCustomUnit === u ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
                            onClick={() => setEditRelCustomUnit(u)}
                          >
                            {u === 'h' ? '時間' : u === 'd' ? '日' : '月'}
                          </button>
                        ))}
                        <button
                          type="button"
                          style={{ ...btnChipSm, ...(editRelCustomInput ? {} : { opacity: 0.4 }) }}
                          disabled={!editRelCustomInput}
                          onClick={() => {
                            const v = `past_${editRelCustomInput}${editRelCustomUnit}`;
                            setEditParams(prev => ({ ...prev, start_date: v, end_date: '' }));
                          }}
                        >
                          適用
                        </button>
                      </div>
                      {(editParams.start_date as string) && (
                        <div style={{ fontSize: 11, color: '#3b82f6' }}>
                          選択中: {getRelLabel(editParams.start_date as string)}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 期間指定 */}
                  {editPeriodMode === 'custom' && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>開始日</div>
                        <input
                          type="date"
                          style={inputStyle}
                          value={(editParams.start_date as string) ?? ''}
                          onChange={e => setEditParams(prev => ({ ...prev, start_date: e.target.value }))}
                        />
                      </div>
                      <span style={{ color: '#94a3b8', alignSelf: 'flex-end', marginBottom: 4 }}>〜</span>
                      <div>
                        <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>終了日</div>
                        <input
                          type="date"
                          style={inputStyle}
                          value={(editParams.end_date as string) ?? ''}
                          onChange={e => setEditParams(prev => ({ ...prev, end_date: e.target.value }))}
                        />
                      </div>
                    </div>
                  )}

                  {/* シフト相対 */}
                  {editPeriodMode === 'shift' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                        開始時刻基準で「前N日の開始時刻〜直近の開始時刻まで」のデータを取得します。
                      </p>
                      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>開始時刻</div>
                          <input
                            type="time"
                            style={inputStyle}
                            value={(editParams.shift_start_time as string) ?? '08:30'}
                            onChange={e => setEditParams(prev => ({ ...prev, shift_start_time: e.target.value }))}
                          />
                        </div>
                        <div>
                          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>直近N日分</div>
                          <input
                            type="number"
                            min="1"
                            style={{ ...inputStyle, width: 80 }}
                            value={(editParams.shift_days as string) ?? '1'}
                            onChange={e => setEditParams(prev => ({ ...prev, shift_days: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', background: '#f8fafc', borderRadius: 6, padding: '6px 10px' }}>
                        例: 開始08:30・1日前 → 前日08:30〜本日08:30
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* その他パラメータ (start_date / end_date は期間ピッカーで管理するため除外！) */}
              {tpl.parameterSchema
                .filter(p => hasPeriodParam ? !['start_date', 'end_date'].includes(p.name) : true)
                .map(param => (
                <div key={param.name}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
                    {param.displayName}
                    {param.required && <span style={{ color: '#ef4444', marginLeft: 4 }}>*</span>}
                    <code style={{ fontSize: 10, color: '#94a3b8', marginLeft: 8, background: '#f1f5f9', padding: '1px 5px', borderRadius: 3 }}>
                      {param.name}
                    </code>
                  </div>
                  {renderParamField(param)}
                </div>
              ))}
            </div>
          )}

          {/* アラート設定*/}
          {tab === 'alert' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                監視するカラムを選択し、上限・下限を設定します。自動更新時に違反した場合にメール通知されます。
              </p>
              {tpl.availableColumns.map(col => {
                const alertIdx = editAlerts.findIndex(a => a.columnKey === col.key);
                const alert = alertIdx >= 0 ? editAlerts[alertIdx] : null;
                const isEnabled = alert !== null;
                return (
                  <div key={col.key} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{col.displayName}</span>
                        {col.unit && (
                          <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 6 }}>({col.unit})</span>
                        )}
                        <code style={{ fontSize: 10, color: '#94a3b8', marginLeft: 8, background: '#f1f5f9', padding: '1px 5px', borderRadius: 3 }}>
                          {col.key}
                        </code>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={isEnabled}
                          onChange={e => {
                            if (e.target.checked) {
                              setEditAlerts(prev => [
                                ...prev,
                                {
                                  columnKey: col.key,
                                  columnLabel: col.displayName,
                                  unit: col.unit ?? '',
                                  metric: 'sum' as AlertMetric,
                                  sortByColumn: '',
                                  upperLimit: '',
                                  lowerLimit: '',
                                },
                              ]);
                            } else {
                              setEditAlerts(prev => prev.filter(a => a.columnKey !== col.key));
                            }
                          }}
                        />
                        <span style={{ fontSize: 12, color: '#475569' }}>アラート有効</span>
                      </label>
                    </div>
                    {isEnabled && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {/* 集計方法 */}
                        <div>
                          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>集計方法</div>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            {(['sum', 'avg', 'max', 'min', 'first_by', 'last_by'] as const).map(m => (
                              <button
                                key={m}
                                type="button"
                                style={(alert!.metric ?? 'sum') === m ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
                                onClick={() => updateAlert(alertIdx, 'metric', m)}
                              >
                                {METRIC_LABELS[m]}
                              </button>
                            ))}
                          </div>
                          {(alert!.metric === 'first_by' || alert!.metric === 'last_by') && (
                            <div style={{ marginTop: 6 }}>
                              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>並び替え基準カラム</div>
                              <select
                                style={inputStyle}
                                value={alert!.sortByColumn}
                                onChange={e => updateAlert(alertIdx, 'sortByColumn', e.target.value)}
                              >
                                {tpl.availableColumns.map(c => (
                                  <option key={c.key} value={c.key}>{c.displayName}</option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                        {/* 上限・下限 */}
                        <div style={{ display: 'flex', gap: 10 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>上限値</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <input
                                type="number"
                                style={inputStyle}
                                placeholder="例: 5.0"
                                value={alert!.upperLimit}
                                onChange={e => updateAlert(alertIdx, 'upperLimit', e.target.value)}
                              />
                              <span style={{ fontSize: 11, color: '#94a3b8' }}>{col.unit}</span>
                            </div>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>下限値</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <input
                                type="number"
                                style={inputStyle}
                                placeholder="例: 0.5"
                                value={alert!.lowerLimit}
                                onChange={e => updateAlert(alertIdx, 'lowerLimit', e.target.value)}
                              />
                              <span style={{ fontSize: 11, color: '#94a3b8' }}>{col.unit}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 数値パネル追加 */}
          {tab === 'numbers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                グラフのデータから集計した数値パネルを追加します。集計対象カラムと方法を選択してください。
              </p>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 10 }}>新しい数値パネルを追加</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>対象カラム</div>
                    <select
                      style={inputStyle}
                      value={newPanelCol}
                      onChange={e => {
                        const key = e.target.value;
                        setNewPanelCol(key);
                        const col = tpl.availableColumns.find(c => c.key === key);
                        setNewPanelTitle(col ? `${col.displayName} (${METRIC_LABELS[newPanelMetric]})` : '');
                      }}
                    >
                      {tpl.availableColumns.map(c => (
                        <option key={c.key} value={c.key}>
                          {c.displayName}{c.unit ? `(${c.unit})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>集計方法</div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {(['sum', 'avg', 'max', 'min', 'first_by', 'last_by'] as const).map(m => (
                        <button
                          key={m}
                          type="button"
                          style={newPanelMetric === m ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
                          onClick={() => {
                            setNewPanelMetric(m);
                            const col = tpl.availableColumns.find(c => c.key === newPanelCol);
                            setNewPanelTitle(col ? `${col.displayName} (${METRIC_LABELS[m]})` : '');
                          }}
                        >
                          {METRIC_LABELS[m]}
                        </button>
                      ))}
                    </div>
                    {(newPanelMetric === 'first_by' || newPanelMetric === 'last_by') && (
                      <div style={{ marginTop: 2 }}>
                        <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>並び替え基準カラム</div>
                        <select
                          style={inputStyle}
                          value={newPanelSortByColumn}
                          onChange={e => setNewPanelSortByColumn(e.target.value)}
                        >
                          {tpl.availableColumns.map(c => (
                            <option key={c.key} value={c.key}>{c.displayName}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>表示タイトル</div>
                    <input
                      type="text"
                      style={inputStyle}
                      value={newPanelTitle}
                      onChange={e => setNewPanelTitle(e.target.value)}
                      placeholder="例: 合計生産数"
                    />
                  </div>
                  <button
                    type="button"
                    style={{ ...btnPrimary, opacity: newPanelCol && newPanelTitle.trim() ? 1 : 0.5 }}
                    disabled={!newPanelCol || !newPanelTitle.trim()}
                    onClick={() => {
                      const col = tpl.availableColumns.find(c => c.key === newPanelCol)!;
                      onAddPanel({
                        title: newPanelTitle.trim(),
                        columnKey: newPanelCol,
                        columnLabel: col.displayName,
                        metric: newPanelMetric,
                        sortByColumn: (newPanelMetric === 'first_by' || newPanelMetric === 'last_by') ? newPanelSortByColumn : undefined,
                        unit: col.unit ?? '',
                      });
                      setNewPanelTitle('');
                      setNewPanelSortByColumn('');
                    }}
                  >
                    + 追加する
                  </button>
                </div>
              </div>
              {entry.numberPanels.length > 0 ? (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 8 }}>追加済みパネル</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {entry.numberPanels.map(p => (
                      <div
                        key={p.id}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', borderRadius: 8, padding: '10px 14px', border: '1px solid #e2e8f0' }}
                      >
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{p.title}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>{p.columnLabel} / {METRIC_LABELS[p.metric]}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontSize: 18, fontWeight: 700, color: '#1e293b' }}>
                            {p.value.toLocaleString()}
                            <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 3 }}>{p.unit}</span>
                          </span>
                          <button
                            type="button"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: 14 }}
                            onClick={() => onDeletePanel(p.id)}
                            aria-label="パネルを削除"
                          >
                            del
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 13, padding: '20px 0' }}>
                  数値パネルはまだ追加されていません
                </div>
              )}
            </div>
          )}

          {/* グラフコピー */}
          {tab === 'copy' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                コピー先のパラメータを変更してから新しいグラフとして追加します。
              </p>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>新しいグラフのタイトル</div>
                <input
                  type="text"
                  style={inputStyle}
                  value={copyTitle}
                  onChange={e => setCopyTitle(e.target.value)}
                  placeholder="グラフタイトルを入力"
                />
              </div>
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 12 }}>コピー先のパラメータ</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {tpl.parameterSchema.map(param => {
                    const copyPs = {
                      params: copyParams,
                      changeParam: handleCopyParamChange,
                      toggleMulti: toggleCopyMultiParam,
                    };
                    return (
                      <div key={param.name}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6 }}>
                          {param.displayName}
                          {param.required && <span style={{ color: '#ef4444', marginLeft: 4 }}>*</span>}
                          <code style={{ fontSize: 10, color: '#94a3b8', marginLeft: 8, background: '#f1f5f9', padding: '1px 5px', borderRadius: 3 }}>
                            {param.name}
                          </code>
                        </div>
                        {renderParamField(param, copyPs)}
                      </div>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                style={{ ...btnSuccess, opacity: copyTitle.trim() ? 1 : 0.5 }}
                disabled={!copyTitle.trim()}
                onClick={() => {
                  onCopy(copyParams, copyTitle.trim());
                  onClose();
                }}
              >
                このパラメータでグラフをコピー
              </button>
            </div>
          )}

          {/* JSON表示 */}
          {tab === 'json' && (
            <div>
              <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 8px' }}>
                グラフ設計書 JSON です。実データは含まず、ダッシュボード表示時にバックエンドから取得します。
              </p>
              <pre style={{
                background: '#0f172a',
                color: '#e2e8f0',
                borderRadius: 10,
                padding: 16,
                fontSize: 11,
                lineHeight: 1.6,
                overflow: 'auto',
                maxHeight: 360,
                fontFamily: 'Consolas, Monaco, monospace',
                margin: 0,
              }}>
                {(() => {
                  // 実データ・旧レイアウトを除外してグラフ設計書を生成
                  const { data: _data, layout: _oldLayout, ...graphSpec } = entry.graph;
                  // キャンバス上の現在のレイアウト情報を取得
                  const canvasPanel = canvasPages
                    .flatMap(p => p.panels)
                    .find(p => p.graphConfig?.graphPanel.graphId === entry.graph.graphId);
                  const layout = canvasPanel
                    ? { x: canvasPanel.x, y: canvasPanel.y, w: canvasPanel.w, h: canvasPanel.h }
                    : null;
                  return JSON.stringify(
                    { graph: graphSpec, params: entry.params, alertConditions: entry.alertConditions, numberPanels: entry.numberPanels.map(({ value: _v, ...p }) => p), layout },
                    null,
                    2
                  );
                })()}
              </pre>
            </div>
          )}
        </div>

        {/* フッター (パラメータ・アラートタブのみ保存ボタン表示) */}
        {(tab === 'params' || tab === 'alert') && (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
            <button type="button" style={btnSecondary} onClick={onClose}>キャンセル</button>
            <button type="button" style={btnPrimary} onClick={handleSave}>保存</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// 既存ダッシュボード → CanvasPages 変換（EditモードのPreload用）
function buildCanvasPagesFromDb(db: typeof mockDashboards[number]): DashboardPageData[] {
  const SCALE = GRID_COLS / 12; // 旧12列 → 64列
  const GRAPH_H = 15;
  const NUMBER_H = 6;
  const allOld = [
    ...db.graphs.map(g => ({ kind: 'graph' as const, oldY: g.layout.y })),
    ...db.numbers.map(n => ({ kind: 'number' as const, oldY: n.layout.y })),
  ];
  const uniqueYs = [...new Set(allOld.map(i => i.oldY))].sort((a, b) => a - b);
  const yMap = new Map<number, number>();
  let newY = 0;
  for (const oy of uniqueYs) {
    yMap.set(oy, newY);
    const hasGraph = allOld.some(i => i.oldY === oy && i.kind === 'graph');
    newY += hasGraph ? GRAPH_H : NUMBER_H;
  }
  const panels: CanvasPanel[] = [
    ...db.graphs.map(g => ({
      id: `g-${g.graphId}`, type: 'graph' as const,
      x: Math.round(g.layout.x * SCALE), y: yMap.get(g.layout.y) ?? 0,
      w: Math.round(g.layout.w * SCALE), h: GRAPH_H,
      graphConfig: { graphPanel: g, params: db.parameters as GraphParams, alertConditions: [] },
    })),
    ...db.numbers.map(n => ({
      id: `n-${n.id}`, type: 'number' as const,
      x: Math.round(n.layout.x * SCALE), y: yMap.get(n.layout.y) ?? 0,
      w: Math.round(n.layout.w * SCALE), h: NUMBER_H,
      numberConfig: { title: n.title, columnKey: n.targetColumn, columnLabel: n.title, metric: n.metric as AlertMetric, value: n.value, unit: n.unit ?? '' },
    })),
  ];
  return [{ pageId: 'page-1', title: 'ページ 1', panels }];
}

// メインコンポーネント
// ─────────────────────────────────────────────
export default function CreatePage() {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id: string }>();
  const existingDb = editId ? mockDashboards.find(d => d.dashboardId === editId) ?? null : null;

  // フロー制御
  const [step, setStep] = useState<FlowStep>(() => existingDb ? 'graph_added' : 'want');
  const [chatLog, setChatLog] = useState<ChatBubble[]>([]);
  const chatIdRef = useRef(0);

  // 入力状態（現在ビルド中のグラフ用）
  const [wantText, setWantText] = useState('');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('relative');
  const [relPeriod, setRelPeriod] = useState('');
  const [relCustomInput, setRelCustomInput] = useState('');
  const [relCustomUnit, setRelCustomUnit] = useState<'h' | 'd' | 'm'>('d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [shiftDays, setShiftDays] = useState('1');
  const [shiftStartTime, setShiftStartTime] = useState('08:30');
  const [selectedSta1, setSelectedSta1] = useState('');
  const [selectedSta2, setSelectedSta2] = useState<string[]>([]);
  const [selectedSta3, setSelectedSta3] = useState<string[]>([]);
  const [candidates, setCandidates] = useState<MockTemplate[]>([]);
  const [chosenTemplate, setChosenTemplate] = useState<MockTemplate | null>(null);
  const [graphTitle, setGraphTitle] = useState('');

  // 確定済みグラフ一覧
  const [addedGraphs, setAddedGraphs] = useState<GraphEntry[]>(() => {
    if (!existingDb) return [];
    return existingDb.graphs.map(g => ({
      graph: g,
      chatLog: [],
      params: existingDb.parameters as GraphParams,
      alertConditions: (existingDb.alertSettings ?? []).map(s => ({
        columnKey: s.target,
        columnLabel: s.target,
        unit: '',
        metric: 'avg' as AlertMetric,
        sortByColumn: '',
        upperLimit: s.upperLimit?.toString() ?? '',
        lowerLimit: s.lowerLimit?.toString() ?? '',
      })),
      numberPanels: existingDb.numbers
        .filter(n => n.targetColumn === g.columnSelection)
        .map(n => ({
          id: n.id,
          title: n.title,
          columnKey: n.targetColumn,
          columnLabel: n.title,
          metric: n.metric as AlertMetric,
          sortByColumn: '',
          value: n.value,
          unit: n.unit ?? '',
        })),
    }));
  });

  // 保存状態
  const [generatedTitle, setGeneratedTitle] = useState(() => existingDb?.title ?? '');
  const [isSaved, setIsSaved] = useState(() => !!existingDb);

  // 設定モーダル
  const [settingsModal, setSettingsModal] = useState<SettingsModalState | null>(null);
  const [continuationGraphIdx, setContinuationGraphIdx] = useState<number | null>(null);

  // post_graph_prompt サブステップ（チャットベース設定フロー）
  const [postGraphSubStep, setPostGraphSubStep] = useState<
    'alert_col' | 'alert_upper' | 'alert_lower' | 'alert_more' |
    'number_col' | 'number_metric' | 'number_more'
  >('alert_col');
  const [alertChatCol, setAlertChatCol] = useState<{ key: string; displayName: string; unit?: string } | null>(null);
  const [alertChatUpper, setAlertChatUpper] = useState('');
  const [alertChatInput, setAlertChatInput] = useState('');
  const [numberChatCol, setNumberChatCol] = useState<{ key: string; displayName: string; unit?: string } | null>(null);

  // ヘッダーボタン用モーダル
  const [showAutoRefreshModal, setShowAutoRefreshModal] = useState(false);
  const [showAlertListModal, setShowAlertListModal] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [autoRefreshDays, setAutoRefreshDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [autoRefreshTimes, setAutoRefreshTimes] = useState<string[]>(['08:00']);

  // キャンバスページ履歴
  const [canvasPages, setCanvasPages] = useState<DashboardPageData[]>(() =>
    existingDb ? buildCanvasPagesFromDb(existingDb) : [{ pageId: 'page-1', title: 'ページ 1', panels: [] }]
  );
  const [pendingPanel, setPendingPanel] = useState<Omit<CanvasPanel, 'id' | 'x' | 'y'> | null>(null);

  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatLog]);

  const newBubbleId = () => {
    chatIdRef.current += 1;
    return chatIdRef.current;
  };

  const botSay = (text: string) => {
    setChatLog(prev => [...prev, { id: newBubbleId(), role: 'bot', text }]);
  };
  const userSay = (text: string) => {
    setChatLog(prev => [...prev, { id: newBubbleId(), role: 'user', text }]);
  };

  // 初回挨拶
  useEffect(() => {
    if (existingDb) {
      botSay(`「${existingDb.title}」を編集中です。\nヘッダーのボタンからグラフ追加・保存・アラート設定ができます。\n各グラフパネルの「AIと対話」でチャット設定も可能です。`);
    } else {
      botSay('ダッシュボードを作成します。どんなグラフを追加したいですか？\n例：「工場Aのライン別日別生産数が見たい」');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Esc でプレビューを閉じる
  useEffect(() => {
    if (!showPreview) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPreview(false);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showPreview]);

  // フロー
  const handleWantSubmit = () => {
    if (!wantText.trim()) return;
    userSay(wantText);
    botSay('どの期間のデータを表示しますか？');
    setStep('period');
  };

  const handlePeriodSubmit = () => {
    let label = '';
    if (periodMode === 'relative' && relPeriod) {
      label = getRelLabel(relPeriod);
    } else if (periodMode === 'custom' && startDate && endDate) {
      label = `${startDate} - ${endDate}`;
    } else if (periodMode === 'shift' && shiftDays && shiftStartTime) {
      label = getShiftLabel(shiftDays, shiftStartTime);
    } else return;
    userSay(`期間: ${label}`);
    botSay('対象の工場を選択してください。');
    setStep('sta1');
  };

  const handleSta1Select = (val: string) => {
    setSelectedSta1(val);
    setSelectedSta2([]);
    setSelectedSta3([]);
    const label = masterSta1.find(s => s.value === val)?.label ?? val;
    userSay(`工場: ${label}`);
    botSay(`${label}のラインを選択してください(複数選択可)。`);
    setStep('sta2');
  };

  const toggleSta2 = (val: string) =>
    setSelectedSta2(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);

  const handleSta2Submit = () => {
    if (selectedSta2.length === 0) return;
    const lines = masterSta2[selectedSta1] ?? [];
    const labels = selectedSta2.map(v => lines.find(l => l.value === v)?.label ?? v).join(', ');
    userSay(`ライン: ${labels}`);
    botSay('絞り込む工程があれば選択してください(任意:複数選択可)。不要なら「スキップ」してください。');
    setStep('sta3');
  };

  const toggleSta3 = (val: string) =>
    setSelectedSta3(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);

  const handleSta3Submit = (skip = false) => {
    if (skip || selectedSta3.length === 0) {
      userSay('（工程は絞り込みなし）');
    } else {
      const labels = selectedSta3.map(v => masterSta3.find(p => p.value === v)?.label ?? v).join(', ');
      userSay(`工場 ${labels}`);
    }
    const kw = wantText.toLowerCase();
    const matched = mockTemplates.filter(t => t.keywords.some(k => kw.includes(k.toLowerCase())));
    const cands = matched.length > 0 ? matched.slice(0, 3) : mockTemplates.slice(0, 3);
    setCandidates(cands);
    botSay(`以下のテンプレートが候補です！ ${cands.length}件です。グラフを選んでください。`);
    setStep('templates');
  };

  const handleTemplateSelect = (tpl: MockTemplate) => {
    setChosenTemplate(tpl);
    setGraphTitle(tpl.templateName);
    userSay(`「${tpl.templateName}」を選択`);
    botSay('グラフのタイトルを入力してください(そのままでも可)。');
    setStep('graph_title');
  };

  const handleGraphTitleSubmit = () => {
    if (!chosenTemplate) return;
    const title = graphTitle.trim() || chosenTemplate.templateName;
    userSay(`タイトル: 「${title}」`);

    const data = genTemplateData(chosenTemplate.templateId);
    const gtype = getDefaultGraphType(chosenTemplate.templateId);

    const params: GraphParams = {
      start_date: periodMode === 'custom' ? startDate : periodMode === 'relative' ? relPeriod : '',
      end_date: periodMode === 'custom' ? endDate : '',
      period_mode: periodMode,
      shift_days: periodMode === 'shift' ? shiftDays : '',
      shift_start_time: periodMode === 'shift' ? shiftStartTime : '',
      sta_no1: selectedSta1,
      sta_no2: selectedSta2,
      sta_no3: selectedSta3,
    };

    // 軸ラベルをテンプレートから決定
    const xAxisLabel = 'date' in genTemplateData(chosenTemplate.templateId)[0] ? '日付' : 
                       '工場' in genTemplateData(chosenTemplate.templateId)[0] ? '工場' : 'ライン';
    const firstColumn = chosenTemplate.availableColumns[0];
    const yAxisLabel = firstColumn ? `${firstColumn.displayName}${firstColumn.unit ? `（${firstColumn.unit}）` : ''}` : '';

    const newGraph: GraphPanel = {
      graphId: `g-${Date.now()}`,
      title,
      type: gtype,
      templateId: chosenTemplate.templateId,
      columnSelection: chosenTemplate.availableColumns[0]?.key ?? '',
      layout: { x: 0, y: addedGraphs.length * 4, w: 12, h: 4 },
      data,
      xAxisLabel,
      yAxisLabel,
    };

    const chatSnapshot = [
      ...chatLog,
      { id: newBubbleId(), role: 'user' as const, text: `タイトル: 「${title}」` },
    ];

    setAddedGraphs(prev => [
      ...prev,
      { graph: newGraph, chatLog: chatSnapshot, params, alertConditions: [], numberPanels: [] },
    ]);

    // キャンバスに配置余地を探して自動配置
    setPendingPanel({
      type: 'graph',
      w: 16,
      h: 12,
      graphConfig: {
        graphPanel: newGraph,
        params,
        alertConditions: [],
      },
    });

    botSay(
      `グラフ「${title}」を追加しました！🎉\n\n` +
      `⚠️ アラートを設定しますか？\n対象カラムを選んでください。`
    );
    setContinuationGraphIdx(addedGraphs.length);
    setPostGraphSubStep('alert_col');
    setStep('post_graph_prompt');
  };

  const handleAddAnotherGraph = () => {
    setChatLog([]);
    setWantText('');
    setPeriodMode('relative');
    setRelPeriod('');
    setStartDate('');
    setEndDate('');
    setSelectedSta1('');
    setSelectedSta2([]);
    setSelectedSta3([]);
    setCandidates([]);
    setChosenTemplate(null);
    setGraphTitle('');
    setStep('want');
    setTimeout(() => {
      botSay(`グラフ${addedGraphs.length + 1}枚目の追加です。どんなグラフを追加しますか？`);
    }, 50);
  };

  const handleSaveDashboard = () => {
    const title = generateDashboardTitle(addedGraphs);
    setGeneratedTitle(title);
    setIsSaved(true);
  };

  // ---- チャットベースのアラート設定ハンドラ ----
  const handleAlertUpperSubmit = () => {
    const val = alertChatInput.trim();
    if (!val) return;
    userSay(`上限: ${val}${alertChatCol?.unit ? ` ${alertChatCol.unit}` : ''}`);
    setAlertChatUpper(val);
    setAlertChatInput('');
    botSay(`「${alertChatCol?.displayName}」の下限値を入力してください。\n不要なら「なし」を押してください。`);
    setPostGraphSubStep('alert_lower');
  };

  const applyAlertChat = (lowerVal: string) => {
    if (!alertChatCol || continuationGraphIdx === null) return;
    if (lowerVal) userSay(`下限: ${lowerVal}${alertChatCol.unit ? ` ${alertChatCol.unit}` : ''}`);
    const newAlert: AlertCondition = {
      columnKey: alertChatCol.key,
      columnLabel: alertChatCol.displayName,
      unit: alertChatCol.unit ?? '',
      metric: 'sum',
      sortByColumn: '',
      upperLimit: alertChatUpper,
      lowerLimit: lowerVal,
    };
    const graphId = addedGraphs[continuationGraphIdx]?.graph.graphId;
    setAddedGraphs(prev =>
      prev.map((entry, i) => {
        if (i !== continuationGraphIdx) return entry;
        const others = entry.alertConditions.filter(a => a.columnKey !== alertChatCol.key);
        return { ...entry, alertConditions: [...others, newAlert] };
      })
    );
    if (graphId) {
      setCanvasPages(prev =>
        prev.map(pg => ({
          ...pg,
          panels: pg.panels.map(p => {
            if (p.type !== 'graph' || p.graphConfig?.graphPanel.graphId !== graphId) return p;
            const others = (p.graphConfig.alertConditions ?? []).filter(a => a.columnKey !== alertChatCol.key);
            return { ...p, graphConfig: { ...p.graphConfig, alertConditions: [...others, newAlert] } };
          }),
        }))
      );
    }
    const summary = [alertChatUpper ? `上限 ${alertChatUpper}` : '', lowerVal ? `下限 ${lowerVal}` : ''].filter(Boolean).join(' / ');
    botSay(`「${alertChatCol.displayName}」のアラートを設定しました！（${summary || '上限・下限なし'}）\n\n他のカラムにもアラートを設定しますか？`);
    setAlertChatUpper('');
    setAlertChatInput('');
    setPostGraphSubStep('alert_more');
  };

  const openSettings = (idx: number, tab: SettingsTab = 'params') => {
    const entry = addedGraphs[idx];
    if (!entry) return;
    const tpl = mockTemplates.find(t => t.templateId === entry.graph.templateId);
    setSettingsModal({
      graphIdx: idx,
      tab,
      editParams: { ...entry.params },
      editAlerts: entry.alertConditions.map(a => ({ ...a })),
      newPanelCol: tpl?.availableColumns[0]?.key ?? '',
      newPanelMetric: 'sum',
      newPanelSortByColumn: '',
      newPanelTitle: '',
      copyStart: '',
      copyEnd: '',
    });
  };

  const handleSettingsSave = (updated: Pick<SettingsModalState, 'editParams' | 'editAlerts'>) => {
    if (settingsModal === null) return;
    const idx = settingsModal.graphIdx;
    setAddedGraphs(prev =>
      prev.map((entry, i) => {
        if (i !== idx) return entry;
        return {
          ...entry,
          params: updated.editParams,
          alertConditions: updated.editAlerts.filter(a => a.upperLimit || a.lowerLimit),
        };
      })
    );
    // キャンバスパネルの graphConfig.params も同期する
    const graphId = addedGraphs[idx]?.graph.graphId;
    if (graphId) {
      setCanvasPages(prev =>
        prev.map(pg => ({
          ...pg,
          panels: pg.panels.map(p =>
            p.type === 'graph' && p.graphConfig?.graphPanel.graphId === graphId
              ? { ...p, graphConfig: { ...p.graphConfig!, params: updated.editParams, alertConditions: updated.editAlerts.filter(a => a.upperLimit || a.lowerLimit) } }
              : p
          ),
        }))
      );
    }
  };

  const handleAddPanel = (graphIdx: number, panel: Omit<NumberPanelEntry, 'id' | 'value'>) => {
    setAddedGraphs(prev =>
      prev.map((entry, i) => {
        if (i !== graphIdx) return entry;
        const data = (entry.graph.data as Record<string, unknown>[]) ?? [];
        const value = calcValue(data, panel.columnKey, panel.metric, panel.sortByColumn);
        // キャンバスへ自動配置
        setPendingPanel({
          type: 'number',
          w: 8,
          h: 6,
          numberConfig: {
            title: panel.title,
            columnKey: panel.columnKey,
            columnLabel: panel.columnLabel,
            metric: panel.metric,
            sortByColumn: panel.sortByColumn,
            value,
            unit: panel.unit,
          },
        });
        return {
          ...entry,
          numberPanels: [...entry.numberPanels, { id: `np-${Date.now()}`, ...panel, value }],
        };
      })
    );
  };

  const handleDeletePanel = (graphIdx: number, panelId: string) => {
    setAddedGraphs(prev =>
      prev.map((entry, i) => {
        if (i !== graphIdx) return entry;
        return { ...entry, numberPanels: entry.numberPanels.filter(p => p.id !== panelId) };
      })
    );
  };

  /**
   * グラフコピー: パラメータ変更済みの新グラフを追加
   * バックエンド接続後は API を呼び出した実データで上書きします
   */
  const handleCopy = (graphIdx: number, params: GraphParams, title: string) => {
    const srcEntry = addedGraphs[graphIdx];
    if (!srcEntry) return;
    const data = genTemplateData(srcEntry.graph.templateId);
    const gtype = getDefaultGraphType(srcEntry.graph.templateId);
    const newGraph: GraphPanel = {
      graphId: `g-${Date.now()}`,
      title,
      type: gtype,
      templateId: srcEntry.graph.templateId,
      columnSelection: srcEntry.graph.columnSelection,
      layout: { x: 0, y: addedGraphs.length * 4, w: 12, h: 4 },
      data,
    };
    setAddedGraphs(prev => [
      ...prev,
      { graph: newGraph, chatLog: [], params, alertConditions: [], numberPanels: [] },
    ]);
    // キャンバスに自動配置
    setPendingPanel({
      type: 'graph',
      w: 16,
      h: 12,
      graphConfig: {
        graphPanel: newGraph,
        params,
        alertConditions: [],
      },
    });
    botSay(`グラフ「${title}」をコピーして追加しました。右パネルの設定ボタンからアラート設定などを定義できます。`);
    setStep('graph_added');
  };

  /**
   * AI会話続行モード: 持つグラフの履歴を左チャットに復元して continuation step へ進む
   * 現在はスクリプトガイド。バックエンドLLM接続後にフリーなAI応答に置き換え可能
   */
  const handleContinueChat = (graphIdx: number) => {
    const entry = addedGraphs[graphIdx];
    if (!entry) return;
    setContinuationGraphIdx(graphIdx);
    const nextId = chatIdRef.current + 1;
    chatIdRef.current = nextId;
    setChatLog([
      ...entry.chatLog,
      {
        id: nextId,
        role: 'bot' as const,
        text: `「${entry.graph.title}」について続けてご相談いただけます。\n何をしますか？`,
      },
    ]);
    setStep('continuation');
  };

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 56px)', background: '#f1f5f9' }}>

      {/* 左: チャットパネル */}
      <div style={{ width: '400px', minWidth: '340px', display: 'flex', flexDirection: 'column', borderRight: '1px solid #e2e8f0', background: '#fff' }}>

        <div style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
            {(step === 'graph_added' || step === 'continuation' || step === 'post_graph_prompt')
              ? `グラフ${addedGraphs.length}枚目を設定中`
              : `グラフ${addedGraphs.length + 1}枚目を追加中`}
          </div>
          {addedGraphs.length > 0 && (
            <div style={{ fontSize: 11, color: isSaved ? '#16a34a' : '#94a3b8', fontWeight: isSaved ? 600 : 400 }}>
              {isSaved ? '✓ 保存済み' : `${addedGraphs.length}件`}
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {chatLog.map(b => (
            <div key={b.id} style={{ display: 'flex', justifyContent: b.role === 'user' ? 'flex-end' : 'flex-start' }}>
              <div style={{
                maxWidth: '85%',
                padding: '10px 14px',
                borderRadius: b.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                background: b.role === 'user' ? '#3b82f6' : '#f1f5f9',
                color: b.role === 'user' ? '#fff' : '#1e293b',
                fontSize: '13px',
                lineHeight: '1.6',
                whiteSpace: 'pre-wrap',
              }}>
                {b.text}
              </div>
            </div>
          ))}
          <div ref={chatBottomRef} />
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', padding: '12px', background: '#f8fafc' }}>

          {step === 'want' && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                style={inputStyle}
                placeholder="見たいグラフを説明してください..."
                value={wantText}
                onChange={e => setWantText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleWantSubmit()}
                autoFocus
              />
              <button style={btnPrimary} onClick={handleWantSubmit} disabled={!wantText.trim()}>
                送信
              </button>
            </div>
          )}

          {step === 'period' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* モードボタン */}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button style={periodMode === 'relative' ? btnPrimary : btnSecondary} onClick={() => setPeriodMode('relative')}>
                  相対期間
                </button>
                <button style={periodMode === 'custom' ? btnPrimary : btnSecondary} onClick={() => setPeriodMode('custom')}>
                  期間指定
                </button>
                <button style={periodMode === 'shift' ? btnPrimary : btnSecondary} onClick={() => setPeriodMode('shift')}>
                  シフト相対
                </button>
              </div>

              {/* 相対期間 */}
              {periodMode === 'relative' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {/* 直近N + 単位 + 適用 */}
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, color: '#475569', whiteSpace: 'nowrap' }}>直近</span>
                    <input
                      type="number"
                      min="1"
                      style={{ ...inputStyle, width: 70 }}
                      placeholder="N"
                      value={relCustomInput}
                      onChange={e => setRelCustomInput(e.target.value)}
                    />
                    {/* 単位切り替え */}
                    {(['h', 'd', 'm'] as const).map(u => (
                      <button
                        key={u}
                        type="button"
                        style={relCustomUnit === u ? btnPrimary : btnSecondary}
                        onClick={() => setRelCustomUnit(u)}
                      >
                        {u === 'h' ? '時間' : u === 'd' ? '日' : '月'}
                      </button>
                    ))}
                    <button
                      style={relCustomInput ? btnPrimary : { ...btnSecondary, opacity: 0.5 }}
                      disabled={!relCustomInput}
                      onClick={() => setRelPeriod(`past_${relCustomInput}${relCustomUnit}`)}
                    >
                      適用
                    </button>
                  </div>
                  {relPeriod && <span style={{ fontSize: 12, color: '#3b82f6' }}>選択中: {getRelLabel(relPeriod)}</span>}
                </div>
              )}

              {/* 期間指定 */}
              {periodMode === 'custom' && (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input type="date" style={inputStyle} value={startDate} onChange={e => setStartDate(e.target.value)} />
                  <span style={{ color: '#64748b' }}>-</span>
                  <input type="date" style={inputStyle} value={endDate} onChange={e => setEndDate(e.target.value)} />
                </div>
              )}

              {/* シフト相対 */}
              {periodMode === 'shift' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                    開始時刻基準で「前N日の開始時刻〜直近の開始時刻まで」のデータを取得します。
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>開始時刻</div>
                      <input type="time" style={inputStyle} value={shiftStartTime} onChange={e => setShiftStartTime(e.target.value)} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>直近N日分</div>
                      <input type="number" min="1" style={{ ...inputStyle, width: 80 }} value={shiftDays} onChange={e => setShiftDays(e.target.value)} />
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', background: '#f1f5f9', borderRadius: 6, padding: '6px 10px' }}>
                    例: 開始${shiftStartTime || '08:30'} ・ ${shiftDays || 1}日前 → 前日${shiftStartTime || '08:30'}〜本日${shiftStartTime || '08:30'}
                  </div>
                </div>
              )}

              <button
                style={btnPrimary}
                onClick={handlePeriodSubmit}
                disabled={
                  periodMode === 'relative' ? !relPeriod :
                  periodMode === 'custom' ? !startDate || !endDate :
                  !shiftDays || !shiftStartTime
                }
              >
                次へ
              </button>
            </div>
          )}

          {step === 'sta1' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {masterSta1.map(s => (
                <button key={s.value} style={btnChip} onClick={() => handleSta1Select(s.value)}>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {step === 'sta2' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {(masterSta2[selectedSta1] ?? []).map(l => (
                  <button
                    key={l.value}
                    style={selectedSta2.includes(l.value) ? btnPrimary : btnChip}
                    onClick={() => toggleSta2(l.value)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <button style={btnPrimary} onClick={handleSta2Submit} disabled={selectedSta2.length === 0}>
                次へ ({selectedSta2.length}件選択中)
              </button>
            </div>
          )}

          {step === 'sta3' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {masterSta3.map(p => (
                  <button
                    key={p.value}
                    style={selectedSta3.includes(p.value) ? btnPrimary : btnChip}
                    onClick={() => toggleSta3(p.value)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button style={btnSecondary} onClick={() => handleSta3Submit(true)}>スキップ</button>
                <button style={btnPrimary} onClick={() => handleSta3Submit(false)}>
                  次へ ({selectedSta3.length}件選択中)
                </button>
              </div>
            </div>
          )}

          {step === 'templates' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '340px', overflowY: 'auto' }}>
              {candidates.map(tpl => (
                <div key={tpl.templateId} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px', background: '#fff' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '2px', color: '#1e293b' }}>
                    {tpl.templateName}
                    <span style={{ marginLeft: '6px', fontSize: '11px', color: '#64748b', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                      {tpl.businessCategory}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '6px' }}>{tpl.description}</div>
                  <MiniGraph templateId={tpl.templateId} />
                  <button
                    style={{ ...btnPrimary, width: '100%', marginTop: '8px' }}
                    onClick={() => handleTemplateSelect(tpl)}
                  >
                    このテンプレートを使用
                  </button>
                </div>
              ))}
            </div>
          )}

          {step === 'graph_title' && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                style={inputStyle}
                value={graphTitle}
                autoFocus
                onChange={e => setGraphTitle(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleGraphTitleSubmit()}
              />
              <button style={btnPrimary} onClick={handleGraphTitleSubmit}>追加</button>
            </div>
          )}

          {step === 'continuation' && continuationGraphIdx !== null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(
                [
                  { label: '⚠️アラート設定を変更する', tab: 'alert' as SettingsTab },
                  { label: '🔧 パラメータを変更する',     tab: 'params' as SettingsTab },
                  { label: '🔢 数値パネルを追加する',  tab: 'numbers' as SettingsTab },
                  { label: '📋 グラフをコピーする',    tab: 'copy' as SettingsTab },
                ] as const
              ).map(item => (
                <button
                  key={item.tab}
                  style={{ ...btnChip, textAlign: 'left' as const }}
                  onClick={() => {
                    openSettings(continuationGraphIdx, item.tab);
                    setStep('graph_added');
                  }}
                >
                  {item.label}
                </button>
              ))}
              <button
                style={{ ...btnSecondary, fontSize: '12px' }}
                onClick={() => { setContinuationGraphIdx(null); setStep('graph_added'); }}
              >
                キャンセル
              </button>
            </div>
          )}

          {step === 'post_graph_prompt' && continuationGraphIdx !== null && (() => {
            const _entry = addedGraphs[continuationGraphIdx];
            const _tpl = _entry ? mockTemplates.find(t => t.templateId === _entry.graph.templateId) : null;
            const _cols = _tpl?.availableColumns ?? [];
            const _usedKeys = _entry?.alertConditions.map(a => a.columnKey) ?? [];
            const _remCols = _cols.filter(c => !_usedKeys.includes(c.key));
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>

                {/* アラート: カラム選択 */}
                {postGraphSubStep === 'alert_col' && (
                  <>
                    {_remCols.length === 0 ? (
                      <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>設定可能なカラムがありません。</p>
                    ) : (
                      _remCols.map(col => (
                        <button key={col.key} style={{ ...btnChip, textAlign: 'left' as const }}
                          onClick={() => {
                            setAlertChatCol(col);
                            setAlertChatInput('');
                            userSay(`${col.displayName} にアラートを設定`);
                            botSay(`「${col.displayName}」の上限値を入力してください。\n不要なら「なし」を押してください。`);
                            setPostGraphSubStep('alert_upper');
                          }}>
                          ⚠️ {col.displayName}{col.unit ? `（${col.unit}）` : ''}
                        </button>
                      ))
                    )}
                    <button style={{ ...btnSecondary, fontSize: '12px' }}
                      onClick={() => {
                        userSay('アラートはスキップ');
                        botSay('🔢 数値パネルを追加しますか？\n表示したいカラムを選んでください。');
                        setPostGraphSubStep('number_col');
                      }}>
                      スキップ → 数値パネルへ
                    </button>
                  </>
                )}

                {/* アラート: 上限値入力 */}
                {postGraphSubStep === 'alert_upper' && (
                  <>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input type="number" style={{ ...inputStyle, flex: 1 }}
                        placeholder={`上限値${alertChatCol?.unit ? ` (${alertChatCol.unit})` : ''}`}
                        value={alertChatInput}
                        onChange={e => setAlertChatInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAlertUpperSubmit()}
                        autoFocus
                      />
                      <button style={btnPrimary} onClick={handleAlertUpperSubmit}>設定</button>
                    </div>
                    <button style={{ ...btnSecondary, fontSize: '12px' }}
                      onClick={() => {
                        setAlertChatUpper('');
                        setAlertChatInput('');
                        botSay(`「${alertChatCol?.displayName}」の下限値を入力してください。\n不要なら「なし」を押してください。`);
                        setPostGraphSubStep('alert_lower');
                      }}>
                      なし（上限は設定しない）
                    </button>
                  </>
                )}

                {/* アラート: 下限値入力 */}
                {postGraphSubStep === 'alert_lower' && (
                  <>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input type="number" style={{ ...inputStyle, flex: 1 }}
                        placeholder={`下限値${alertChatCol?.unit ? ` (${alertChatCol.unit})` : ''}`}
                        value={alertChatInput}
                        onChange={e => setAlertChatInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && applyAlertChat(alertChatInput.trim())}
                        autoFocus
                      />
                      <button style={btnPrimary} onClick={() => applyAlertChat(alertChatInput.trim())}>設定</button>
                    </div>
                    <button style={{ ...btnSecondary, fontSize: '12px' }}
                      onClick={() => applyAlertChat('')}>
                      なし（下限は設定しない）
                    </button>
                  </>
                )}

                {/* アラート: 追加設定or完了 */}
                {postGraphSubStep === 'alert_more' && (
                  <>
                    {_remCols.map(col => (
                      <button key={col.key} style={{ ...btnChip, textAlign: 'left' as const }}
                        onClick={() => {
                          setAlertChatCol(col);
                          setAlertChatInput('');
                          userSay(`${col.displayName} にも設定`);
                          botSay(`「${col.displayName}」の上限値を入力してください。`);
                          setPostGraphSubStep('alert_upper');
                        }}>
                        ⚠️ {col.displayName}
                      </button>
                    ))}
                    <button style={{ ...btnPrimary, width: '100%' }}
                      onClick={() => {
                        botSay('🔢 数値パネルを追加しますか？\n表示したいカラムを選んでください。');
                        setPostGraphSubStep('number_col');
                      }}>
                      アラート完了 → 数値パネルへ
                    </button>
                  </>
                )}

                {/* 数値パネル: カラム選択 */}
                {postGraphSubStep === 'number_col' && (
                  <>
                    {_cols.map(col => (
                      <button key={col.key} style={{ ...btnChip, textAlign: 'left' as const }}
                        onClick={() => {
                          setNumberChatCol(col);
                          userSay(`${col.displayName} を数値パネルに追加`);
                          botSay(`「${col.displayName}」の集計方法を選んでください。`);
                          setPostGraphSubStep('number_metric');
                        }}>
                        🔢 {col.displayName}{col.unit ? `（${col.unit}）` : ''}
                      </button>
                    ))}
                    <button style={{ ...btnSecondary, fontSize: '12px' }}
                      onClick={() => {
                        userSay('数値パネルはスキップ');
                        botSay('設定完了です！\nヘッダーの「グラフ追加」か「保存」ボタンを使ってください。');
                        setStep('graph_added');
                      }}>
                      スキップ（設定完了）
                    </button>
                  </>
                )}

                {/* 数値パネル: 集計方法選択 */}
                {postGraphSubStep === 'number_metric' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {(['sum', 'avg', 'max', 'min', 'count'] as AlertMetric[]).map(m => {
                      const label = { sum: '合計', avg: '平均', max: '最大値', min: '最小値', count: '件数', first_by: '', last_by: '' }[m];
                      return (
                        <button key={m} style={{ ...btnChip, textAlign: 'left' as const }}
                          onClick={() => {
                            if (!numberChatCol || continuationGraphIdx === null) return;
                            userSay(`集計: ${label}`);
                            handleAddPanel(continuationGraphIdx, {
                              columnKey: numberChatCol.key,
                              columnLabel: numberChatCol.displayName,
                              metric: m,
                              sortByColumn: '',
                              title: `${numberChatCol.displayName}（${label}）`,
                              unit: numberChatCol.unit ?? '',
                            });
                            botSay(`「${numberChatCol.displayName}（${label}）」パネルを追加しました！\nもう1つ追加しますか？`);
                            setPostGraphSubStep('number_more');
                          }}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 数値パネル: 追加 or 完了 */}
                {postGraphSubStep === 'number_more' && (
                  <>
                    <button style={{ ...btnPrimary, width: '100%' }}
                      onClick={() => {
                        botSay('🔢 次のカラムを選んでください。');
                        setPostGraphSubStep('number_col');
                      }}>
                      🔢 もう1つ追加する
                    </button>
                    <button style={{ ...btnSecondary, width: '100%' }}
                      onClick={() => {
                        botSay('設定完了です！\nヘッダーの「グラフ追加」か「保存」ボタンを使ってください。');
                        setStep('graph_added');
                      }}>
                      完了
                    </button>
                  </>
                )}
              </div>
            );
          })()}

          {step === 'graph_added' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                ヘッダーの「グラフ追加」か「保存」ボタンを使ってください。
              </p>
              <button
                style={{ ...btnChip, textAlign: 'left' as const }}
                onClick={() => {
                  if (addedGraphs.length > 0) {
                    const idx = addedGraphs.length - 1;
                    setContinuationGraphIdx(idx);
                    setPostGraphSubStep('alert_col');
                    setStep('post_graph_prompt');
                    botSay(`「${addedGraphs[idx].graph.title}」の設定を続けます。\n⚠️ アラートを設定しますか？\n対象カラムを選んでください。`);
                  }
                }}
              >
                ⚙️ 直前のグラフの設定を続ける
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 右: グリッドキャンバス */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {addedGraphs.length > 0 && (
          <div style={{ background: '#f0fdf4', padding: '8px 16px', borderBottom: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600 }}>
                {isSaved ? `保存済み / グラフ ${addedGraphs.length}件` : `作成中 / グラフ ${addedGraphs.length}件`}
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b' }}>
                {isSaved ? generatedTitle : '保存するとタイトルが自動生成されます'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', flexShrink: 0 }}>
              <button style={headerBtnSt} onClick={handleAddAnotherGraph}>+ グラフ追加</button>
              <button
                style={{ ...headerBtnSt, background: '#22c55e', color: '#fff', borderColor: '#16a34a' }}
                onClick={handleSaveDashboard}
                disabled={addedGraphs.length === 0}
              >
                {isSaved ? '💾 再保存' : '💾 保存'}
              </button>
              <button style={headerBtnSt} onClick={() => setShowAlertListModal(true)}>⚠️ アラート一覧</button>
              <button style={headerBtnSt} onClick={() => setShowAutoRefreshModal(true)}>🔄 自動更新設定</button>
              <button
                style={{ ...headerBtnSt, background: '#3b82f6', color: '#fff', borderColor: '#2563eb' }}
                onClick={() => {
                  setShowPreview(true);
                  document.documentElement.requestFullscreen().catch(() => {});
                }}
              >
                👁️ プレビュー
              </button>
            </div>
          </div>
        )}
        <DashboardCanvas
          pages={canvasPages}
          onPagesChange={setCanvasPages}
          isEditing={true}
          pendingPanel={pendingPanel ?? undefined}
          onPanelConsumed={() => setPendingPanel(null)}
          onEditGraph={graphId => {
            const idx = addedGraphs.findIndex(e => e.graph.graphId === graphId);
            if (idx >= 0) openSettings(idx);
          }}
          onAIChat={graphId => {
            const idx = addedGraphs.findIndex(e => e.graph.graphId === graphId);
            if (idx >= 0) handleContinueChat(idx);
          }}
        />
      </div>

      {/* 設定モーダル */}
      {settingsModal !== null && (
        <SettingsModal
          modal={settingsModal}
          entries={addedGraphs}
          canvasPages={canvasPages}
          onClose={() => setSettingsModal(null)}
          onSave={handleSettingsSave}
          onAddPanel={panel => handleAddPanel(settingsModal.graphIdx, panel)}
          onDeletePanel={panelId => handleDeletePanel(settingsModal.graphIdx, panelId)}
          onCopy={(params, title) => handleCopy(settingsModal.graphIdx, params, title)}
        />
      )}

      {/* 自動更新設定モーダル */}
      {showAutoRefreshModal && (
        <div style={styles.overlay} onClick={() => setShowAutoRefreshModal(false)}>
          <div style={{ ...styles.modal, width: 500 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>🔄 自動更新設定</div>
              <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: '#94a3b8' }} onClick={() => setShowAutoRefreshModal(false)}>×</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 8 }}>更新する曜日</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).map(d => (
                    <button
                      key={d}
                      type="button"
                      style={autoRefreshDays.includes(d) ? { ...btnChipSm, ...btnChipSmActive } : btnChipSm}
                      onClick={() => setAutoRefreshDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])}
                    >
                      {({ Mon: '月', Tue: '火', Wed: '水', Thu: '木', Fri: '金', Sat: '土', Sun: '日' } as Record<string, string>)[d]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 8 }}>
                  更新時刻（複数設定可）
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {autoRefreshTimes.map((t, i) => (
                    <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        type="time"
                        style={{ ...inputStyle, flex: 'none', width: 120 }}
                        value={t}
                        onChange={e => setAutoRefreshTimes(prev => prev.map((v, j) => j === i ? e.target.value : v))}
                      />
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: 14 }}
                        onClick={() => setAutoRefreshTimes(prev => prev.filter((_, j) => j !== i))}
                      >✕</button>
                    </div>
                  ))}
                  <button
                    type="button"
                    style={{ ...btnChipSm, width: 'fit-content' }}
                    onClick={() => setAutoRefreshTimes(prev => [...prev, '08:00'])}
                  >
                    + 時刻を追加
                  </button>
                </div>
              </div>
              <div style={{ background: '#f8fafc', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: '#64748b' }}>
                設定中: {autoRefreshDays.length}曜日 / {autoRefreshTimes.length}回/日
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
              <button type="button" style={btnSecondary} onClick={() => setShowAutoRefreshModal(false)}>キャンセル</button>
              <button type="button" style={btnPrimary} onClick={() => { setShowAutoRefreshModal(false); botSay(`自動更新を設定しました。\n${autoRefreshDays.join('/')} に ${autoRefreshTimes.join(', ')} で更新します。`); }}>保存</button>
            </div>
          </div>
        </div>
      )}

      {/* アラート設定一覧モーダル */}
      {showAlertListModal && (
        <div style={styles.overlay} onClick={() => setShowAlertListModal(false)}>
          <div style={{ ...styles.modal, width: 600 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>⚠️ アラート設定一覧</div>
              <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: '#94a3b8' }} onClick={() => setShowAlertListModal(false)}>×</button>
            </div>
            <div style={{ maxHeight: 400, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {addedGraphs.every(e => e.alertConditions.length === 0) ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 13, padding: '32px 0' }}>
                  アラートが設定されていません。<br />グラフの「手動で設定」→「アラート設定」から設定できます。
                </div>
              ) : (
                addedGraphs.map((entry, gi) =>
                  entry.alertConditions.length === 0 ? null : (
                    <div key={gi} style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
                      <div style={{ background: '#f8fafc', padding: '8px 14px', fontSize: 12, fontWeight: 700, color: '#1e293b', borderBottom: '1px solid #e2e8f0' }}>
                        📊 {entry.graph.title}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                        {entry.alertConditions.map((a, ai) => (
                          <div key={ai} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', borderBottom: ai < entry.alertConditions.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                            <div style={{ flex: 1 }}>
                              <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{a.columnLabel}</span>
                              <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 6 }}>({METRIC_LABELS[a.metric]})</span>
                            </div>
                            {a.upperLimit && (
                              <div style={{ fontSize: 12, color: '#ef4444', background: '#fff1f2', padding: '2px 8px', borderRadius: 4 }}>
                                上限: {a.upperLimit} {a.unit}
                              </div>
                            )}
                            {a.lowerLimit && (
                              <div style={{ fontSize: 12, color: '#f59e0b', background: '#fffbeb', padding: '2px 8px', borderRadius: 4 }}>
                                下限: {a.lowerLimit} {a.unit}
                              </div>
                            )}
                            <button
                              type="button"
                              style={{ ...btnChipSm, fontSize: 11 }}
                              onClick={() => { openSettings(gi, 'alert'); setShowAlertListModal(false); }}
                            >
                              編集
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
              <button type="button" style={btnSecondary} onClick={() => setShowAlertListModal(false)}>閉じる</button>
            </div>
          </div>
        </div>
      )}

      {/* プレビュー（全画面）: アプリヘッダーを覆い、キャンバスのみ表示 */}
      {showPreview && (
        <div style={{ position: 'fixed', inset: 0, background: '#f1f5f9', zIndex: 9999 }}>
          <DashboardCanvas
            pages={canvasPages}
            isEditing={false}
          />
          {/* 右上フロート閉じるボタン */}
          <button
            style={{
              position: 'fixed', top: 12, right: 16, zIndex: 10000,
              background: 'rgba(15,23,42,0.6)', color: '#fff',
              border: 'none', borderRadius: 8,
              padding: '6px 14px', cursor: 'pointer',
              fontSize: 13, fontWeight: 600,
            }}
            onClick={() => {
              setShowPreview(false);
              if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            }}
          >
            × 閉じる (Esc)
          </button>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// スタイル定数
// ─────────────────────────────────────────────
const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: '8px 12px',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  fontSize: '13px',
  outline: 'none',
  background: '#fff',
};

const btnBase: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: '8px',
  border: 'none',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: '13px',
  whiteSpace: 'nowrap',
};

const btnPrimary: React.CSSProperties = { ...btnBase, background: '#3b82f6', color: '#fff' };
const btnSecondary: React.CSSProperties = { ...btnBase, background: '#e2e8f0', color: '#1e293b' };
const btnSuccess: React.CSSProperties = { ...btnBase, background: '#22c55e', color: '#fff' };
const btnChip: React.CSSProperties = { ...btnBase, background: '#f1f5f9', color: '#334155', padding: '6px 12px', fontWeight: 500 };
const btnChipSm: React.CSSProperties = { padding: '5px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 500, background: '#f1f5f9', color: '#334155' };
const btnChipSmActive: React.CSSProperties = { background: '#3b82f6', color: '#fff' };
const headerBtnSt: React.CSSProperties = { padding: '5px 12px', borderRadius: '7px', border: '1px solid #d1fae5', cursor: 'pointer', fontSize: 12, fontWeight: 600, background: '#fff', color: '#166534' };

const styles = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0,0,0,0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 300,
  },
  modal: {
    background: '#fff',
    borderRadius: '16px',
    padding: '24px',
    maxWidth: '94vw',
    boxShadow: '0 24px 64px rgba(0,0,0,0.22)',
    maxHeight: '90vh',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column' as const,
  },
};
