// ============================================================
// CreatePage.tsx - ダッシュボード作成 & 会話型フロー構築
// ============================================================
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import type { GraphPanel } from '../types';
import type { DashboardPageData, CanvasPanel } from '../types';
import { DashboardCanvas } from '../components/DashboardCanvas';
import {
  mockTemplates, masterSta1, masterSta2, masterSta3,
  genTemplateData, getDefaultGraphType,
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
type SettingsTab = 'params' | 'alert' | 'numbers' | 'copy' | 'chat' | 'json';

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

type FlowStep = 'want' | 'period' | 'sta1' | 'sta2' | 'sta3' | 'templates' | 'graph_title' | 'graph_added' | 'continuation';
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
          <XAxis dataKey={xKey} tick={{ fontSize: 9 }} label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 9 }} />
          <YAxis tick={{ fontSize: 9 }} />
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
        <XAxis dataKey={xKey} tick={{ fontSize: 9 }} label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 9 }} />
        <YAxis tick={{ fontSize: 9 }} />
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
            tick={{ fontSize: 11 }} 
            label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 10 }}
          />
          <YAxis 
            tick={{ fontSize: 11 }}
            label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 10 }}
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
          tick={{ fontSize: 11 }}
          label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -5, fontSize: 10 }}
        />
        <YAxis 
          tick={{ fontSize: 11 }}
          label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 10 }}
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
  onContinueChat,
}: {
  modal: SettingsModalState;
  entries: GraphEntry[];
  canvasPages: DashboardPageData[];
  onClose: () => void;
  onSave: (updated: Pick<SettingsModalState, 'editParams' | 'editAlerts'>) => void;
  onAddPanel: (panel: Omit<NumberPanelEntry, 'id' | 'value'>) => void;
  onDeletePanel: (panelId: string) => void;
  onCopy: (params: GraphParams, title: string) => void;
  onContinueChat: () => void;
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
    { key: 'chat',    label: 'AI会話を確認',    icon: '💬' },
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

          {/* AI会話を確認 */}
          {tab === 'chat' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                このグラフを追加したときの会話履歴です。
                <br />「続けて相談」を押すと左のチャットに履歴が復元され、アラート設定やパラメータ変更などをガイド付きで続けられます。
                <br /><span style={{ color: '#94a3b8' }}>(現在はスクリプトガイド。バックエンドLLM接続後にフリーなAI会話に置き換え可能)</span>
              </p>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc', maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {entry.chatLog.length === 0 ? (
                  <div style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center' }}>会話履歴がありません</div>
                ) : (
                  entry.chatLog.map(b => (
                    <div key={b.id} style={{ display: 'flex', justifyContent: b.role === 'user' ? 'flex-end' : 'flex-start' }}>
                      <div style={{
                        maxWidth: '85%',
                        padding: '8px 12px',
                        borderRadius: b.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                        background: b.role === 'user' ? '#3b82f6' : '#fff',
                        color: b.role === 'user' ? '#fff' : '#1e293b',
                        border: b.role === 'user' ? 'none' : '1px solid #e2e8f0',
                        fontSize: 12,
                        lineHeight: 1.6,
                        whiteSpace: 'pre-wrap',
                      }}>
                        {b.text}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <button
                type="button"
                style={{ ...btnPrimary, width: '100%' }}
                onClick={() => {
                  onContinueChat();
                  onClose();
                }}
              >
                このグラフについて続けて相談を申します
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
// メインコンポーネント
// ─────────────────────────────────────────────
export default function CreatePage() {
  const navigate = useNavigate();

  // フロー制御
  const [step, setStep] = useState<FlowStep>('want');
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
  const [addedGraphs, setAddedGraphs] = useState<GraphEntry[]>([]);

  // 保存状態
  const [generatedTitle, setGeneratedTitle] = useState('');
  const [isSaved, setIsSaved] = useState(false);

  // 設定モーダル
  const [settingsModal, setSettingsModal] = useState<SettingsModalState | null>(null);
  const [continuationGraphIdx, setContinuationGraphIdx] = useState<number | null>(null);

  // キャンバスページ履歴
  const [canvasPages, setCanvasPages] = useState<DashboardPageData[]>([
    { pageId: 'page-1', title: 'ページ 1', panels: [] },
  ]);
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
    botSay('ダッシュボードを作成します。どんなグラフを追加したいですか？\n例：「工場Aのライン別日別生産数が見たい」');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      `グラフ「${title}」を追加しました。\n\n` +
      `右パネルの設定ボタンからパラメータ変更・アラート設定・数値パネル追加ができます。\n` +
      `別のグラフを追加する場合は下のボタンを押してください。`
    );
    setStep('graph_added');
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
    userSay('ダッシュボードを保存します');
    const numPanelCount = addedGraphs.reduce((sum, e) => sum + e.numberPanels.length, 0);
    const alertCount = addedGraphs.reduce(
      (sum, e) => sum + e.alertConditions.filter(a => a.upperLimit || a.lowerLimit).length,
      0
    );
    botSay(
      `ダッシュボード「${title}」を保存しました。\n` +
      `グラフ ${addedGraphs.length} 件  数値パネル: ${numPanelCount} 件  アラート設定 ${alertCount} 件\n\n` +
      `タイトルはグラフと業務カテゴリを基にAIが自動生成しました。`
    );
    setIsSaved(true);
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
            {isSaved
              ? '保存完了'
              : (step === 'graph_added' || step === 'continuation')
              ? `グラフ${addedGraphs.length}枚追加済み`
              : `グラフ${addedGraphs.length + 1}枚目を追加中`}
          </div>
          {!isSaved && addedGraphs.length > 0 && (
            <div style={{ fontSize: 11, color: '#94a3b8' }}>{addedGraphs.length}件追加済み</div>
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

          {step === 'continuation' && continuationGraphIdx !== null && !isSaved && (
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

          {step === 'graph_added' && !isSaved && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button style={{ ...btnPrimary, width: '100%' }} onClick={handleAddAnotherGraph}>
                + 別のグラフを追加する
              </button>
              <button
                style={{ ...btnSuccess, width: '100%' }}
                onClick={handleSaveDashboard}
                disabled={addedGraphs.length === 0}
              >
                ダッシュボードを保存します
              </button>
            </div>
          )}

          {isSaved && (
            <button style={{ ...btnSuccess, width: '100%' }} onClick={() => navigate('/dashboards')}>
              ダッシュボード一覧へ
            </button>
          )}
        </div>
      </div>

      {/* 右: グリッドキャンバス */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {isSaved && generatedTitle && (
          <div style={{ background: '#f0fdf4', padding: '10px 16px', borderBottom: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
            <div>
              <div style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600 }}>AI自動生成タイトル</div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#1e293b' }}>{generatedTitle}</div>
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
              onContinueChat={() => handleContinueChat(settingsModal.graphIdx)}
        />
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
