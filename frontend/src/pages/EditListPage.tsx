import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from '../types';
import { mockDashboards } from '../data/mockData';

interface EditListPageProps {
  user: User;
}

const EditListPage: React.FC<EditListPageProps> = ({ user }) => {
  const navigate = useNavigate();

  // 自分が作成したもののみ
  const myDashboards = mockDashboards.filter(db => db.ownerUserId === user.id);

  return (
    <div className="main">
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>
        ✏️ ダッシュボードを編集
      </h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
        自分が作成したダッシュボードのみ編集できます
      </p>

      {myDashboards.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <p style={{ color: 'var(--text-secondary)' }}>編集可能なダッシュボードがありません</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {myDashboards.map(db => (
            <div
              key={db.dashboardId}
              className="card card--clickable fade-in"
              onClick={() => navigate(`/edit/${db.dashboardId}`)}
              role="button"
              tabIndex={0}
              aria-label={`${db.title}を編集`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>
                    {db.title}
                  </h2>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    グラフ数: {db.graphs.length} ｜ 数値パネル: {db.numbers.length} ｜
                    作成日: {new Date(db.createdAt).toLocaleDateString('ja-JP')}
                  </p>
                </div>
                <button className="btn btn--secondary">
                  ✏️ 編集
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default EditListPage;
