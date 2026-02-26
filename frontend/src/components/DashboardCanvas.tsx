// ============================================================
// DashboardCanvas.tsx
// 64×36 タイルグリッド (16:9) ダッシュボードキャンバス
// グラフ・数値・テキストパネルをドラッグ&リサイズで自由配置
// ============================================================
import { useState, useRef, useEffect, useCallback } from 'react';
import ReactGridLayout, { type Layout, type LayoutItem } from 'react-grid-layout';

// 他のパネルが動かないコンパクター（フリーフォーム配置、重なり禁止・衝突時スナップバック）
const freeformCompactor = {
  type: null,
  allowOverlap: false,
  preventCollision: true,
  compact: (layout: Layout): Layout => layout,
};
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import type {
  DashboardPageData,
  CanvasPanel,
  CanvasPanelType,
  CanvasTextStyle,
  CanvasNumberConfig,
} from '../types';
import { GRID_COLS, GRID_ROWS } from '../types';

// ─── 定数 ─────────────────────────────────────────────
const PIE_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
const METRIC_LABELS: Record<string, string> = {
  sum: '合計', avg: '平均', max: '最大', min: '最小',
  first_by: '先頭値（ソート昇順の最初）', last_by: '末尾値（ソート昇順の最後）',
};

const DEFAULT_TEXT_STYLE: CanvasTextStyle = {
  fontSize: 16,
  fontWeight: 'normal',
  color: '#1e293b',
  align: 'left',
  background: 'transparent',
};

// ─── パネル内グラフ描画 ────────────────────────────────
function PanelGraph({ panel }: { panel: CanvasPanel }) {
  const cfg = panel.graphConfig;
  if (!cfg) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#94a3b8', fontSize: 12 }}>
        グラフデータなし
      </div>
    );
  }
  const gp = cfg.graphPanel;
  const data = (gp.data ?? []) as Record<string, unknown>[];
  if (data.length === 0) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#94a3b8', fontSize: 12 }}>
        データなし
      </div>
    );
  }
  const xKey = (['date', '工程', 'ライン', 'name'] as const).find(k => k in data[0]) ?? Object.keys(data[0])[0];
  const xAxisLabel = gp.xAxisLabel || xKey;
  const yAxisLabel = gp.yAxisLabel || '';
  const dataKeys = Object.keys(data[0]).filter(k => k !== xKey);

  if (gp.type === 'pie') {
    const pdata = data as { name: string; value: number }[];
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={pdata} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="40%">
            {pdata.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
          </Pie>
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 24 }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }
  if (gp.type === 'line') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
          <XAxis 
            dataKey={xKey} 
            tick={{ fontSize: 24 }}
            label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -3, fontSize: 22 }}
          />
          <YAxis 
            tick={{ fontSize: 24 }} 
            width={56}
            label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 20 }}
          />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 24 }} />
          {dataKeys.map((k, i) => (
            <Line key={k} dataKey={k} stroke={PIE_COLORS[i % PIE_COLORS.length]} strokeWidth={2} dot={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
        <XAxis 
          dataKey={xKey} 
          tick={{ fontSize: 24 }}
          label={{ value: xAxisLabel, position: 'insideBottomRight', offset: -3, fontSize: 22 }}
        />
        <YAxis 
          tick={{ fontSize: 24 }} 
          width={56}
          label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', fontSize: 20 }}
        />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 24 }} />
        {dataKeys.map((k, i) => (
          <Bar key={k} dataKey={k} fill={PIE_COLORS[i % PIE_COLORS.length]} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── 数値パネル ────────────────────────────────────────
function PanelNumber({ config, tileH }: { config: CanvasNumberConfig; tileH: number }) {
  const valueFontSize = Math.max(12, Math.min(tileH * 1.4, 48));
  const labelFontSize = Math.max(12, Math.min(tileH * 0.5, 18));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 4 }}>
      <div style={{ fontSize: labelFontSize, color: '#64748b', fontWeight: 600, textAlign: 'center' }}>{config.title}</div>
      <div style={{ fontSize: valueFontSize, fontWeight: 700, color: '#1e293b', lineHeight: 1 }}>
        {config.value.toLocaleString()}
        {config.unit && (
          <span style={{ fontSize: Math.max(9, valueFontSize * 0.45), color: '#94a3b8', marginLeft: 4 }}>{config.unit}</span>
        )}
      </div>
      <div style={{ fontSize: Math.max(8, labelFontSize * 0.85), color: '#cbd5e1' }}>
        {config.columnLabel} / {METRIC_LABELS[config.metric]}
      </div>
    </div>
  );
}

// ─── テキストパネル ────────────────────────────────────
function PanelText({ content, style }: { content: string; style: CanvasTextStyle }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      height: '100%',
      padding: '4px 8px',
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      color: style.color,
      textAlign: style.align,
      background: style.background,
      wordBreak: 'break-word',
      whiteSpace: 'pre-wrap',
    }}>
      {content || <span style={{ color: '#cbd5e1' }}>テキストを入力…</span>}
    </div>
  );
}

// ─── テキスト編集ダイアログ ────────────────────────────
interface TextEditDialogProps {
  initial: { content: string; style: CanvasTextStyle };
  onConfirm: (content: string, style: CanvasTextStyle) => void;
  onCancel: () => void;
}
function TextEditDialog({ initial, onConfirm, onCancel }: TextEditDialogProps) {
  const [content, setContent] = useState(initial.content);
  const [style, setStyle] = useState<CanvasTextStyle>(initial.style);
  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={dialogStyle} onClick={e => e.stopPropagation()}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>テキストパネルを編集</div>
        <textarea
          style={{ ...inputSt, height: 80, resize: 'vertical', fontFamily: 'inherit' }}
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="表示するテキストを入力"
          autoFocus
        />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          <div>
            <div style={labelSt}>文字サイズ</div>
            <input
              type="number" min={8} max={96}
              style={{ ...inputSt, width: 70 }}
              value={style.fontSize}
              onChange={e => setStyle(s => ({ ...s, fontSize: Number(e.target.value) }))}
            />
          </div>
          <div>
            <div style={labelSt}>文字色</div>
            <input type="color" value={style.color} onChange={e => setStyle(s => ({ ...s, color: e.target.value }))}
              style={{ width: 50, height: 32, border: '1px solid #e2e8f0', borderRadius: 6, cursor: 'pointer' }} />
          </div>
          <div>
            <div style={labelSt}>背景色</div>
            <input type="color"
              value={style.background === 'transparent' ? '#ffffff' : style.background}
              onChange={e => setStyle(s => ({ ...s, background: e.target.value }))}
              style={{ width: 50, height: 32, border: '1px solid #e2e8f0', borderRadius: 6, cursor: 'pointer' }} />
          </div>
          <div>
            <div style={labelSt}>太字</div>
            <button
              type="button"
              style={{ ...chipSt, ...(style.fontWeight === 'bold' ? chipActiveSt : {}) }}
              onClick={() => setStyle(s => ({ ...s, fontWeight: s.fontWeight === 'bold' ? 'normal' : 'bold' }))}
            >B</button>
          </div>
          <div>
            <div style={labelSt}>寄せ</div>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['left', 'center', 'right'] as const).map(a => (
                <button key={a} type="button"
                  style={{ ...chipSt, ...(style.align === a ? chipActiveSt : {}) }}
                  onClick={() => setStyle(s => ({ ...s, align: a }))}>
                  {a === 'left' ? '←' : a === 'center' ? '↔' : '→'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" style={btnSecondarySt} onClick={onCancel}>キャンセル</button>
          <button type="button" style={btnPrimarySt} onClick={() => onConfirm(content, style)}>確定</button>
        </div>
      </div>
    </div>
  );
}


// ─── DashboardCanvas メインコンポーネント ──────────────
export interface DashboardCanvasProps {
  pages: DashboardPageData[];
  onPagesChange?: (pages: DashboardPageData[]) => void;
  isEditing?: boolean;
  activePageIdx?: number;
  onActivePageChange?: (idx: number) => void;
  /** CreatePage から渡された「追加するパネル」。追加後は onPanelConsumed で通知する */
  pendingPanel?: Omit<CanvasPanel, 'id' | 'x' | 'y'> | null;
  onPanelConsumed?: () => void;
  /** グラフパネルの「手動で設定」ボタン押下時に呼び出す（graphId を渡す） */
  onEditGraph?: (graphId: string) => void;
  /** グラフパネルの「AIと対話して設定」ボタン押下時に呼び出す（graphId を渡す） */
  onAIChat?: (graphId: string) => void;
}

export function DashboardCanvas({
  pages,
  onPagesChange,
  isEditing = false,
  activePageIdx: ctrlActiveIdx,
  onActivePageChange,
  pendingPanel,
  onPanelConsumed,
  onEditGraph,
  onAIChat,
}: DashboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(800);
  const [canvasAreaHeight, setCanvasAreaHeight] = useState(800);
  const [internalActiveIdx, setInternalActiveIdx] = useState(0);
  const [textDialog, setTextDialog] = useState<{ panelId: string | null; mode: 'add' | 'edit' } | null>(null);
  const [hoveredSide, setHoveredSide] = useState<'left' | 'right' | null>(null);

  const activeIdx = ctrlActiveIdx ?? internalActiveIdx;
  const setActiveIdx = useCallback(
    (i: number) => {
      setInternalActiveIdx(i);
      onActivePageChange?.(i);
    },
    [onActivePageChange],
  );

  const goPrev = useCallback(() => {
    if (pages.length <= 1) return;
    setActiveIdx((activeIdx - 1 + pages.length) % pages.length);
  }, [activeIdx, pages.length, setActiveIdx]);

  const goNext = useCallback(() => {
    if (pages.length <= 1) return;
    setActiveIdx((activeIdx + 1) % pages.length);
  }, [activeIdx, pages.length, setActiveIdx]);

  // 閲覧モード: 左右キーボードでページ切り替え
  useEffect(() => {
    if (isEditing) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isEditing, goPrev, goNext]);

  const activePage: DashboardPageData | undefined = pages[activeIdx];

  // コンテナ幅を監視してグリッドサイズを算出
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        setCanvasWidth(e.contentRect.width);
      }
    });
    ro.observe(containerRef.current);
    setCanvasWidth(containerRef.current.offsetWidth);
    return () => ro.disconnect();
  }, []);

  // 閲覧モード: スクロールエリアの高さを監視してtileSizeを縦方向にも合わせる
  useEffect(() => {
    if (!scrollAreaRef.current) return;
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        setCanvasAreaHeight(e.contentRect.height);
      }
    });
    ro.observe(scrollAreaRef.current);
    setCanvasAreaHeight(scrollAreaRef.current.offsetHeight);
    return () => ro.disconnect();
  }, []);

  // pendingPanel を先頭の空き位置に自動配置
  useEffect(() => {
    if (!pendingPanel || !activePage) return;
    const occupied = new Set(
      activePage.panels.flatMap(p =>
        Array.from({ length: p.h }, (_, dy) =>
          Array.from({ length: p.w }, (_, dx) => `${p.x + dx},${p.y + dy}`)
        ).flat()
      )
    );

    const pw = pendingPanel.w ?? 16;
    const ph = pendingPanel.h ?? 12;
    let placed = false;
    outer: for (let row = 0; row <= GRID_ROWS - ph; row++) {
      for (let col = 0; col <= GRID_COLS - pw; col++) {
        let fits = true;
        for (let dy = 0; dy < ph && fits; dy++) {
          for (let dx = 0; dx < pw && fits; dx++) {
            if (occupied.has(`${col + dx},${row + dy}`)) fits = false;
          }
        }
        if (fits) {
          const newPanel: CanvasPanel = {
            ...pendingPanel,
            id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            x: col,
            y: row,
          };
          updatePage(activeIdx, pg => ({ ...pg, panels: [...pg.panels, newPanel] }));
          placed = true;
          break outer;
        }
      }
    }
    if (!placed) {
      const newPanel: CanvasPanel = {
        ...pendingPanel,
        id: `p-${Date.now()}`,
        x: 0,
        y: 0,
      };
      updatePage(activeIdx, pg => ({ ...pg, panels: [...pg.panels, newPanel] }));
    }
    onPanelConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPanel]);

  // 縦横どちらも収まる小さい方のtileSizeを採用（編集・閲覧ともスクロールなし）
  const tileSizeByWidth = canvasWidth / GRID_COLS;
  const tileSizeByHeight = Math.max((canvasAreaHeight - 24) / GRID_ROWS, 8); // 24=padding
  const tileSize = Math.min(tileSizeByWidth, tileSizeByHeight);
  const canvasHeight = tileSize * GRID_ROWS;

  // ─── ページ操作 ─────────────────────────────────────
  const updatePage = (idx: number, fn: (p: DashboardPageData) => DashboardPageData) => {
    const next = pages.map((p, i) => (i === idx ? fn(p) : p));
    onPagesChange?.(next);
  };

  const addPage = () => {
    const newPage: DashboardPageData = {
      pageId: `page-${Date.now()}`,
      title: `ページ${pages.length + 1}`,
      panels: [],
    };
    onPagesChange?.([...pages, newPage]);
    setActiveIdx(pages.length);
  };

  const deletePage = (idx: number) => {
    if (pages.length <= 1) return;
    const next = pages.filter((_, i) => i !== idx);
    onPagesChange?.(next);
    setActiveIdx(Math.min(idx, next.length - 1));
  };

  const renamePage = (idx: number, title: string) => {
    updatePage(idx, p => ({ ...p, title }));
  };

  // ─── パネル操作 ─────────────────────────────────────
  const deletePanel = (panelId: string) => {
    updatePage(activeIdx, pg => ({ ...pg, panels: pg.panels.filter(p => p.id !== panelId) }));
  };

  const updatePanelLayout = (layout: Layout) => {
    if (!activePage) return;
    updatePage(activeIdx, pg => ({
      ...pg,
      panels: pg.panels.map(p => {
        const li = layout.find(l => l.i === p.id);
        if (!li) return p;
        return { ...p, x: li.x, y: li.y, w: li.w, h: li.h };
      }),
    }));
  };

  const addTextPanel = () => {
    setTextDialog({ panelId: null, mode: 'add' });
  };

  const handleTextConfirm = (content: string, style: CanvasTextStyle) => {
    if (!textDialog) return;
    if (textDialog.mode === 'add') {
      const newPanel: Omit<CanvasPanel, 'id' | 'x' | 'y'> = {
        type: 'text',
        w: 16,
        h: 4,
        textContent: content,
        textStyle: style,
      };
      onPanelConsumed; // noop
      const id = `p-${Date.now()}`;
      updatePage(activeIdx, pg => ({
        ...pg,
        panels: [...pg.panels, { ...newPanel, id, x: 0, y: 0 }],
      }));
    } else if (textDialog.panelId) {
      updatePage(activeIdx, pg => ({
        ...pg,
        panels: pg.panels.map(p =>
          p.id === textDialog.panelId
            ? { ...p, textContent: content, textStyle: style }
            : p
        ),
      }));
    }
    setTextDialog(null);
  };

  // ─── レイアウトへ変換 ────────────────────────────────
  const toLayout = (panels: CanvasPanel[]): LayoutItem[] =>
    panels.map(p => ({
      i: p.id,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      minW: 2,
      minH: 2,
    }));

  // ─── レンダリング ────────────────────────────────────
  const renderPanelContent = (p: CanvasPanel) => {
    if (p.type === 'graph') return <PanelGraph panel={p} />;
    if (p.type === 'number') {
      return p.numberConfig
        ? <PanelNumber config={p.numberConfig} tileH={tileSize * p.h} />
        : <div style={{ color: '#94a3b8', fontSize: 11, textAlign: 'center', paddingTop: 8 }}>設定なし</div>;
    }
    if (p.type === 'text') {
      return <PanelText content={p.textContent ?? ''} style={p.textStyle ?? DEFAULT_TEXT_STYLE} />;
    }
    return null;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#f1f5f9' }}>

      {/* ページタブバー: 編集モードのみ表示 */}
      {isEditing && (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 0,
        background: '#fff', borderBottom: '1px solid #e2e8f0',
        padding: '0 8px', overflowX: 'auto', flexShrink: 0,
      }}>
        {pages.map((pg, i) => (
          <div key={pg.pageId} style={{ display: 'flex', alignItems: 'center' }}>
            {isEditing && i === activeIdx
              ? (
                <input
                  style={{
                    border: 'none', outline: 'none', background: 'none',
                    fontWeight: 600, fontSize: 12, color: '#1e293b',
                    padding: '8px 10px', cursor: 'text', minWidth: 60,
                    borderBottom: '2px solid #3b82f6',
                  }}
                  value={pg.title}
                  onChange={e => renamePage(i, e.target.value)}
                />
              )
              : (
                <button
                  type="button"
                  style={{
                    border: 'none', background: 'none', cursor: 'pointer',
                    padding: '8px 12px', fontSize: 12, fontWeight: 600,
                    color: i === activeIdx ? '#3b82f6' : '#64748b',
                    borderBottom: i === activeIdx ? '2px solid #3b82f6' : '2px solid transparent',
                    whiteSpace: 'nowrap',
                  }}
                  onClick={() => setActiveIdx(i)}
                >
                  {pg.title}
                </button>
              )
            }
            {isEditing && pages.length > 1 && (
              <button
                type="button"
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 12, padding: '0 4px' }}
                onClick={() => deletePage(i)}
                aria-label={`${pg.title}を削除`}
              >
                ×
              </button>
            )}
          </div>
        ))}
        {isEditing && (
          <button
            type="button"
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#3b82f6', fontWeight: 700, fontSize: 18, padding: '4px 10px' }}
            onClick={addPage}
            aria-label="ページを追加"
          >
            +
          </button>
        )}

        {/* 編集ツールバー（右端） */}
        {isEditing && (
          <div style={{ display: 'flex', gap: 6, marginLeft: 'auto', padding: '4px 0' }}>
            <button type="button" style={toolbarBtnSt} onClick={addTextPanel}>
              T テキスト追加
            </button>
          </div>
        )}
      </div>
      )} {/* end isEditing tab bar */}

      {/* キャンバスエリア（閲覧時は左右ホバー矢印付き） */}
      <div
        ref={scrollAreaRef}
        style={{ flex: 1, overflow: 'hidden', padding: 12, position: 'relative' }}
      >
        {/* 左ホバー矢印 */}
        {!isEditing && pages.length > 1 && (
          <div
            onMouseEnter={() => setHoveredSide('left')}
            onMouseLeave={() => setHoveredSide(null)}
            style={{
              position: 'absolute', left: 0, top: 0, bottom: 0, width: 72,
              zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'flex-start',
              paddingLeft: 8,
            }}
          >
            {hoveredSide === 'left' && (
              <button
                onClick={goPrev}
                style={{
                  background: 'rgba(15,23,42,0.55)', color: '#fff', border: 'none',
                  borderRadius: '50%', width: 44, height: 44, fontSize: 22,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.3)', flexShrink: 0,
                }}
              >‹</button>
            )}
          </div>
        )}
        {/* 右ホバー矢印 */}
        {!isEditing && pages.length > 1 && (
          <div
            onMouseEnter={() => setHoveredSide('right')}
            onMouseLeave={() => setHoveredSide(null)}
            style={{
              position: 'absolute', right: 0, top: 0, bottom: 0, width: 72,
              zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
              paddingRight: 8,
            }}
          >
            {hoveredSide === 'right' && (
              <button
                onClick={goNext}
                style={{
                  background: 'rgba(15,23,42,0.55)', color: '#fff', border: 'none',
                  borderRadius: '50%', width: 44, height: 44, fontSize: 22,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.3)', flexShrink: 0,
                }}
              >›</button>
            )}
          </div>
        )}
        <div
          ref={containerRef}
          style={{ position: 'relative', width: '100%', maxWidth: '100%' }}
        >
          {/* グリッド背景 */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: canvasHeight,
              backgroundImage: isEditing
                ? `linear-gradient(to right, #e2e8f0 1px, transparent 1px),
                   linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)`
                : 'none',
              backgroundSize: `${tileSize}px ${tileSize}px`,
              backgroundOrigin: 'padding-box',
              backgroundColor: '#fff',
              borderRadius: 8,
              boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />

          {/* ReactGridLayout */}
          {activePage && canvasWidth > 0 && (
            <ReactGridLayout
              width={canvasWidth}
              gridConfig={{ cols: GRID_COLS, rowHeight: tileSize, maxRows: GRID_ROWS, margin: [0, 0] as [number,number], containerPadding: [0, 0] as [number,number] }}
              dragConfig={{ enabled: isEditing, handle: '.panel-drag-handle' }}
              resizeConfig={{ enabled: isEditing, handles: ['se', 'sw', 'ne', 'nw', 'e', 'w', 's', 'n'] as const }}
              compactor={freeformCompactor}
              layout={toLayout(activePage.panels)}
              onLayoutChange={updatePanelLayout}
              style={{
                position: 'relative',
                zIndex: 1,
                minHeight: canvasHeight,
              }}
            >
              {activePage.panels.map(p => (
                <div
                  key={p.id}
                  style={{
                    background: '#fff',
                    borderRadius: 6,
                    border: isEditing ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                    boxShadow: isEditing ? '0 0 0 1px #93c5fd' : '0 1px 4px rgba(0,0,0,0.06)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  {/* パネルヘッダー（編集時のみ） */}
                  {isEditing && (
                    <div
                      className="panel-drag-handle"
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '2px 6px', background: '#eff6ff', cursor: 'grab', flexShrink: 0,
                        borderBottom: '1px solid #bfdbfe', userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: 9, color: '#3b82f6', fontWeight: 700 }}>
                        {p.type === 'graph' ? '📊' : p.type === 'number' ? '🔢' : '📝'}{' '}
                        {p.type === 'graph'
                          ? (p.graphConfig?.graphPanel.title ?? 'グラフ')
                          : p.type === 'number'
                          ? (p.numberConfig?.title ?? '数値')
                          : 'テキスト'}
                      </span>
                      <div style={{ display: 'flex', gap: 2 }}>
                        {p.type === 'graph' && (onEditGraph || onAIChat) && (
                          <>
                            {onEditGraph && (
                              <button
                                type="button"
                                style={panelActionBtnSt}
                                onClick={() => onEditGraph(p.graphConfig!.graphPanel.graphId)}
                                aria-label="手動で設定"
                              >
                                🔧 手動で設定
                              </button>
                            )}
                            {onAIChat && (
                              <button
                                type="button"
                                style={{ ...panelActionBtnSt, background: '#f0fdf4', color: '#16a34a', borderColor: '#bbf7d0' }}
                                onClick={() => onAIChat(p.graphConfig!.graphPanel.graphId)}
                                aria-label="AIと対話して設定"
                              >
                                🤖 AIと対話
                              </button>
                            )}
                          </>
                        )}
                        {p.type === 'text' && (
                          <button
                            type="button"
                            style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b', fontSize: 10, padding: '0 2px' }}
                            onClick={() => setTextDialog({ panelId: p.id, mode: 'edit' })}
                            aria-label="テキストを編集"
                          >
                            ✏️
                          </button>
                        )}
                        <button
                          type="button"
                          style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#ef4444', fontSize: 12, padding: '0 2px' }}
                          onClick={() => deletePanel(p.id)}
                          aria-label="パネルを削除"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  )}
                  {/* パネルコンテンツ */}
                  <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
                    {/* 閲覧時はグラフタイトルを表示 */}
                    {!isEditing && p.type === 'graph' && p.graphConfig && (
                      <div style={{ fontSize: 22, fontWeight: 600, color: '#475569', padding: '4px 8px 2px', textAlign: 'center', flexShrink: 0 }}>
                        {p.graphConfig.graphPanel.title}
                      </div>
                    )}
                    {/* グラフは flex:1 ラッパーで高さを確定させてから渡す（凡例クリップ防止） */}
                    <div style={{ flex: 1, minHeight: 0 }}>
                      {renderPanelContent(p)}
                    </div>
                  </div>
                </div>
              ))}
            </ReactGridLayout>
          )}

          {/* 空キャンバスのプレースホルダー */}
          {activePage && activePage.panels.length === 0 && (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              color: '#94a3b8', pointerEvents: 'none', height: canvasHeight,
            }}>
              {isEditing
                ? <>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>📐</div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>左のチャットでグラフを追加するか</div>
                    <div style={{ fontSize: 12 }}>上のボタンで数値・テキストパネルを追加してください</div>
                  </>
                : <>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>📊</div>
                    <div style={{ fontSize: 14 }}>パネルがありません</div>
                  </>
              }
            </div>
          )}
        </div>
      </div>

      {/* ダイアログ */}
      {textDialog && (
        <TextEditDialog
          initial={
            textDialog.mode === 'edit' && textDialog.panelId
              ? {
                  content: activePage?.panels.find(p => p.id === textDialog.panelId)?.textContent ?? '',
                  style: activePage?.panels.find(p => p.id === textDialog.panelId)?.textStyle ?? DEFAULT_TEXT_STYLE,
                }
              : { content: '', style: DEFAULT_TEXT_STYLE }
          }
          onConfirm={handleTextConfirm}
          onCancel={() => setTextDialog(null)}
        />
      )}
    </div>
  );
}

// ─── スタイル定数 ──────────────────────────────────────
const overlayStyle: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 500,
};
const dialogStyle: React.CSSProperties = {
  background: '#fff', borderRadius: 14, padding: 24,
  width: 400, maxWidth: '94vw', boxShadow: '0 16px 48px rgba(0,0,0,0.2)',
};
const inputSt: React.CSSProperties = {
  width: '100%', padding: '8px 10px', border: '1px solid #e2e8f0',
  borderRadius: 7, fontSize: 13, outline: 'none', background: '#fff', boxSizing: 'border-box',
};
const labelSt: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 4 };
const chipSt: React.CSSProperties = {
  padding: '5px 10px', borderRadius: 6, border: '1px solid #e2e8f0',
  background: '#f8fafc', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#475569',
};
const chipActiveSt: React.CSSProperties = { background: '#3b82f6', color: '#fff', borderColor: '#3b82f6' };
const btnPrimarySt: React.CSSProperties = {
  padding: '8px 18px', borderRadius: 8, border: 'none',
  background: '#3b82f6', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
};
const btnSecondarySt: React.CSSProperties = {
  padding: '8px 18px', borderRadius: 8, border: 'none',
  background: '#e2e8f0', color: '#1e293b', fontWeight: 600, fontSize: 13, cursor: 'pointer',
};
const toolbarBtnSt: React.CSSProperties = {
  padding: '5px 10px', borderRadius: 7, border: '1px solid #e2e8f0',
  background: '#f8fafc', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: '#1e293b',
  whiteSpace: 'nowrap',
};
const panelActionBtnSt: React.CSSProperties = {
  padding: '1px 6px', borderRadius: 4, border: '1px solid #bfdbfe',
  background: '#eff6ff', cursor: 'pointer', fontSize: 9, fontWeight: 600,
  color: '#2563eb', whiteSpace: 'nowrap',
};
