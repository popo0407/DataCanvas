import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from '../types';

interface MenuPageProps {
  user: User;
}

const MenuPage: React.FC<MenuPageProps> = ({ user }) => {
  const navigate = useNavigate();

  return (
    <div className="main">
      <div style={{ textAlign: 'center', marginBottom: 40 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>
          ようこそ、{user.name} さん
        </h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          ダッシュボードの閲覧・作成・編集を行えます
        </p>
      </div>

      <div className="menu-grid" role="navigation" aria-label="メインメニュー">
        <div
          className="menu-card"
          onClick={() => navigate('/dashboards')}
          tabIndex={0}
          role="button"
          aria-label="ダッシュボードを見る"
        >
          <div className="menu-card__icon">👁️</div>
          <div className="menu-card__title">見る</div>
          <div className="menu-card__desc">
            作成済み・共有されたダッシュボードを<br />閲覧します
          </div>
        </div>

        <div
          className="menu-card"
          onClick={() => navigate('/create')}
          tabIndex={0}
          role="button"
          aria-label="新しいダッシュボードを作る"
        >
          <div className="menu-card__icon">✨</div>
          <div className="menu-card__title">新しく作る</div>
          <div className="menu-card__desc">
            AIと対話しながら<br />新しいダッシュボードを作成します
          </div>
        </div>

        <div
          className="menu-card"
          onClick={() => navigate('/edit')}
          tabIndex={0}
          role="button"
          aria-label="ダッシュボードを編集する"
        >
          <div className="menu-card__icon">✏️</div>
          <div className="menu-card__title">編集する</div>
          <div className="menu-card__desc">
            自分が作成したダッシュボードを<br />修正・更新します
          </div>
        </div>
      </div>
    </div>
  );
};

export default MenuPage;
