import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { mockDashboards } from '../data/mockData';
import type { DashboardPageData, CanvasPanel } from '../types';
import { DashboardCanvas } from '../components/DashboardCanvas';

/** 編集ページ（グリッドキャンバス） */
const EditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = mockDashboards.find(d => d.dashboardId === id);

  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<{ id: string; role: 'user' | 'ai'; content: string }[]>([
    { id: '1', role: 'ai', content: `ダッシュボード「${db?.title}」を編集中です。\n\n追加・削除・レイアウト変更の指示をどうぞ。\n（会話履歴の要約のみ表示しています）` },
  ]);
  const [editTitle, setEditTitle] = useState(db?.title || '');
  const [showTitleEdit, setShowTitleEdit] = useState(false);
  const [canvasPages, setCanvasPages] = useState<DashboardPageData[]>(() => {
    if (!db) return [{ pageId: 'page-1', title: 'ページ 1', panels: [] }];
    const SCALE = 64 / 12;   // 旧 12列グリッド → 64列グリッド
    const GRAPH_H = 15;       // グラフの固定高サ (tile単位)
    const NUMBER_H = 6;       // 数値の固定高サ
    // 旧 y 値 → 新 y 値のマッピング表を構築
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
        graphConfig: { graphPanel: g, params: {}, alertConditions: [] },
      })),
      ...db.numbers.map(n => ({
        id: `n-${n.id}`, type: 'number' as const,
        x: Math.round(n.layout.x * SCALE), y: yMap.get(n.layout.y) ?? 0,
        w: Math.round(n.layout.w * SCALE), h: NUMBER_H,
        numberConfig: { title: n.title, columnKey: '', columnLabel: '', metric: n.metric ?? 'sum', value: n.value, unit: n.unit ?? '' },
      })),
    ];
    return [{ pageId: 'page-1', title: 'ページ 1', panels }];
  });

  if (!db) {
    return (
      <div className="main">
        <p>ダッシュボードが見つかりません</p>
        <button className="btn btn--primary" onClick={() => navigate('/edit')}>戻る</button>
      </div>
    );
  }

  const handleSend = () => {
    if (!chatInput.trim()) return;
    setChatMessages(prev => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user' as const, content: chatInput },
    ]);
    const userMsg = chatInput;
    setChatInput('');
    setTimeout(() => {
      setChatMessages(prev => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'ai' as const, content: `「${userMsg}」を反映しました。プレビューが更新されています。` },
      ]);
    }, 600);
  };

  return (
    <div className="split-layout">
      {/* 左: チャット */}
      <div className="split-layout__left">
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
          <span>✏️ 編集チャット</span>
          <button className="btn btn--secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => navigate('/edit')}>← 戻る</button>
        </div>
        <div className="chat-messages" style={{ flex: 1, overflowY: 'auto' }}>
          {chatMessages.map(msg => (
            <div key={msg.id} className={`chat-bubble chat-bubble--${msg.role === 'user' ? 'user' : 'ai'} fade-in`}>
              {msg.content}
            </div>
          ))}
        </div>
        <div className="chat-input-area">
          <input
            type="text"
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder="編集指示を入力..."
            aria-label="編集チャット入力"
          />
          <button className="btn btn--primary" onClick={handleSend} style={{ borderRadius: 24, padding: '8px 16px' }}>送信</button>
        </div>
      </div>

      {/* 右: グリッドキャンバス */}
      <div className="split-layout__right" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          {showTitleEdit ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                value={editTitle}
                onChange={e => setEditTitle(e.target.value)}
                style={{ fontSize: 16, fontWeight: 700, border: '1px solid var(--primary)', borderRadius: 6, padding: '4px 8px' }}
                aria-label="タイトル編集"
              />
              <button className="btn btn--primary" style={{ padding: '4px 12px' }} onClick={() => setShowTitleEdit(false)}>確定</button>
            </div>
          ) : (
            <h2 style={{ fontSize: 16, fontWeight: 700, cursor: 'pointer', margin: 0 }} onClick={() => setShowTitleEdit(true)}>
              {editTitle} ✏️
            </h2>
          )}
          <button className="btn btn--primary">💾 上書き保存</button>
        </div>
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <DashboardCanvas
            pages={canvasPages}
            onPagesChange={setCanvasPages}
            isEditing={true}
          />
        </div>
      </div>
    </div>
  );
};

export default EditPage;
