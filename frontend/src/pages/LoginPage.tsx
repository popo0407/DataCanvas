import React, { useState } from 'react';
import type { User } from '../types';
import { mockUsers } from '../data/mockData';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [selectedUser, setSelectedUser] = useState(mockUsers[0].id);
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const user = mockUsers.find(u => u.id === selectedUser);
    if (user) onLogin(user);
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit} aria-label="ログインフォーム">
        <div style={{ fontSize: 48, marginBottom: 16 }}>📊</div>
        <h1 className="login-card__title">AI ダッシュボード</h1>
        <p className="login-card__subtitle">自動生成システムにログイン</p>

        <div className="form-group" style={{ textAlign: 'left' }}>
          <label htmlFor="user-select">ユーザー選択</label>
          <select
            id="user-select"
            value={selectedUser}
            onChange={e => setSelectedUser(e.target.value)}
          >
            {mockUsers.map(u => (
              <option key={u.id} value={u.id}>
                {u.name}（{u.role === 'admin' ? '管理者' : '一般ユーザー'}）
              </option>
            ))}
          </select>
        </div>

        <div className="form-group" style={{ textAlign: 'left' }}>
          <label htmlFor="password">パスワード（モック：任意入力）</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="パスワードを入力"
          />
        </div>

        <button type="submit" className="btn btn--primary btn--lg" style={{ width: '100%', marginTop: 8 }}>
          ログイン
        </button>
      </form>
    </div>
  );
};

export default LoginPage;
