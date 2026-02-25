import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import type { User } from './types';
import Header from './components/Header';
import LoginPage from './pages/LoginPage';
import MenuPage from './pages/MenuPage';
import DashboardListPage from './pages/DashboardListPage';
import DashboardViewPage from './pages/DashboardViewPage';
import CreatePage from './pages/CreatePage';
import EditListPage from './pages/EditListPage';
import EditPage from './pages/EditPage';
import AdminPage from './pages/AdminPage';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);

  const handleLogin = (u: User) => {
    setUser(u);
  };

  const handleLogout = () => {
    setUser(null);
  };

  if (!user) {
    return (
      <BrowserRouter>
        <LoginPage onLogin={handleLogin} />
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter>
      <Header user={user} onLogout={handleLogout} />
      <div style={{ paddingTop: '56px' }}>
        <Routes>
          <Route path="/menu" element={<MenuPage user={user} />} />
          <Route path="/dashboards" element={<DashboardListPage user={user} />} />
          <Route path="/dashboard/:id" element={<DashboardViewPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/edit" element={<EditListPage user={user} />} />
          <Route path="/edit/:id" element={<EditPage />} />
          {user.role === 'admin' && (
            <Route path="/admin" element={<AdminPage />} />
          )}
          <Route path="*" element={<Navigate to="/menu" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
};

export default App;
