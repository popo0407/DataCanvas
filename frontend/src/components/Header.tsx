import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from '../types';

interface HeaderProps {
  user: User | null;
  onLogout: () => void;
}

const Header: React.FC<HeaderProps> = ({ user, onLogout }) => {
  const navigate = useNavigate();

  return (
    <header className="header" role="banner">
      <div className="header__logo" onClick={() => navigate('/menu')} tabIndex={0} aria-label="トップページへ戻る">
        📊 AI ダッシュボード
      </div>
      <nav className="header__nav" role="navigation" aria-label="メインナビゲーション">
        {user && (
          <>
            <span style={{ fontSize: 14 }}>👤 {user.name}</span>
            {user.role === 'admin' && (
              <button className="header__btn" onClick={() => navigate('/admin')} aria-label="管理者画面">
                ⚙️ 管理者
              </button>
            )}
            <button className="header__btn header__btn--danger" onClick={onLogout} aria-label="ログアウト">
              ログアウト
            </button>
          </>
        )}
      </nav>
    </header>
  );
};

export default Header;
