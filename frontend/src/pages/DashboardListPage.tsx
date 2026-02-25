import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from '../types';
import { mockDashboards } from '../data/mockData';

interface DashboardListPageProps {
  user: User;
}

const DashboardListPage: React.FC<DashboardListPageProps> = ({ user }) => {
  const navigate = useNavigate();

  // 自分が作成 + 共有されたもの（モックでは全部表示）、最近閲覧順
  const dashboards = [...mockDashboards].sort(
    (a, b) => new Date(b.lastViewedAt).getTime() - new Date(a.lastViewedAt).getTime()
  );

  return (
    <div className="main">
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>
        📋 ダッシュボード一覧
      </h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
        最近閲覧した順に表示されます
      </p>

      <div style={{ display: 'grid', gap: 16 }}>
        {dashboards.map(db => (
          <div
            key={db.dashboardId}
            className="card card--clickable fade-in"
            onClick={() => navigate(`/dashboard/${db.dashboardId}`)}
            role="button"
            tabIndex={0}
            aria-label={`${db.title}を開く`}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>
                  {db.title}
                </h2>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  グラフ数: {db.graphs.length} ｜ 数値パネル: {db.numbers.length}
                </p>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                  最終閲覧: {new Date(db.lastViewedAt).toLocaleString('ja-JP')}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className={`badge ${db.dataSource === 'oracle' ? 'badge--red' : 'badge--blue'}`}>
                  {db.dataSource === 'oracle' ? '🔴 Oracle（リアルタイム）' : '🔵 Snowflake'}
                </span>
                {db.autoRefresh.enabled && (
                  <span className="badge badge--green">🔄 自動更新ON</span>
                )}
                {db.alertSettings.length > 0 && (
                  <span className="badge badge--yellow">⚠️ アラート設定あり</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DashboardListPage;
