import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { mockDashboards } from '../data/mockData';
import type { Dashboard, DashboardPageData, CanvasPanel } from '../types';
import { DashboardCanvas } from '../components/DashboardCanvas';

/** ダッシュボード表示ページ */
const DashboardViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = mockDashboards.find(d => d.dashboardId === id);

  const [drillPath, setDrillPath] = useState<string[]>([]);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [showAutoRefreshModal, setShowAutoRefreshModal] = useState(false);

  const canvasPages = useMemo<DashboardPageData[]>(() => {
    if (!db) return [{ pageId: 'page-1', title: 'ページ 1', panels: [] }];
    const SCALE = 64 / 12;   // 旧 12列グリッド → 64列グリッド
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
  }, [db]);

  if (!db) {
    return (
      <div className="main">
        <p>ダッシュボードが見つかりません</p>
        <button className="btn btn--primary" onClick={() => navigate('/dashboards')}>一覧へ戻る</button>
      </div>
    );
  }

  const handleDrillDown = (value: string) => {
    setDrillPath(prev => [...prev, value]);
  };

  const handleDrillBack = (index: number) => {
    setDrillPath(prev => prev.slice(0, index));
  };

  const handleShare = () => {
    const shareLink = `https://dashboard.example.com/shared/${db.dashboardId}?token=abc123`;
    navigator.clipboard.writeText(shareLink).then(() => {
      alert('共有リンクをコピーしました');
    });
  };

  return (
    <div className="main">
      {/* タイトル・操作 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700 }}>{db.title}</h1>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <span className={`badge ${db.dataSource === 'oracle' ? 'badge--red' : 'badge--blue'}`}>
              {db.dataSource === 'oracle' ? 'Oracle（リアルタイム）' : 'Snowflake'}
            </span>
            {db.dataSource === 'oracle' && (
              <span className="alert-indicator alert-indicator--warning">⚠ 直近1日分のみ取得可能</span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn--secondary" onClick={() => setShowAlertModal(true)}>⚠️ アラート</button>
          <button className="btn btn--secondary" onClick={() => setShowAutoRefreshModal(true)}>🔄 自動更新</button>
          <button className="btn btn--primary" onClick={handleShare}>🔗 共有</button>
        </div>
      </div>

      {/* ドリルダウン パンくず */}
      {drillPath.length > 0 && (
        <div className="breadcrumb" role="navigation" aria-label="ドリルダウンパス">
          <span className="breadcrumb__item" onClick={() => handleDrillBack(0)}>全体</span>
          {drillPath.map((p, i) => (
            <React.Fragment key={i}>
              <span className="breadcrumb__sep">›</span>
              <span
                className={i === drillPath.length - 1 ? '' : 'breadcrumb__item'}
                onClick={() => i < drillPath.length - 1 && handleDrillBack(i + 1)}
              >
                {p}
              </span>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* グリッドキャンバス（閲覧モード） */}
      <div style={{ height: 'calc(100vh - 180px)', minHeight: 400 }}>
        <DashboardCanvas
          pages={canvasPages}
          onPagesChange={() => {}}
          isEditing={false}
        />
      </div>



      {/* アラートモーダル */}
      {showAlertModal && (
        <div className="modal-overlay" onClick={() => setShowAlertModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="アラート確認">
            <h2 className="modal__title">⚠️ アラート設定</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
              自動更新時に閾値を超過した場合、メール通知されます
            </p>
            {db.alertSettings.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>アラート設定なし</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr><th>対象</th><th>上限</th><th>下限</th></tr>
                </thead>
                <tbody>
                  {db.alertSettings.map((a, i) => (
                    <tr key={i}>
                      <td>{a.target}</td>
                      <td>{a.upperLimit ?? '—'}</td>
                      <td>{a.lowerLimit ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn--primary" onClick={() => setShowAlertModal(false)}>閉じる</button>
            </div>
          </div>
        </div>
      )}

      {/* 自動更新モーダル */}
      {showAutoRefreshModal && (
        <div className="modal-overlay" onClick={() => setShowAutoRefreshModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="自動更新設定">
            <h2 className="modal__title">🔄 自動更新設定</h2>
            <div className="form-group">
              <label>有効/無効</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`badge ${db.autoRefresh.enabled ? 'badge--green' : 'badge--red'}`}>
                  {db.autoRefresh.enabled ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>
            {db.autoRefresh.enabled && (
              <>
                <div className="form-group">
                  <label>曜日</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
                      <span key={d} className={`badge ${db.autoRefresh.daysOfWeek.includes(d) ? 'badge--blue' : ''}`} style={{ padding: '4px 10px' }}>
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="form-group">
                  <label>時刻</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {db.autoRefresh.times.map(t => (
                      <span key={t} className="badge badge--blue">{t}</span>
                    ))}
                  </div>
                </div>
              </>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn--primary" onClick={() => setShowAutoRefreshModal(false)}>閉じる</button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};

export default DashboardViewPage;
