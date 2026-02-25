import React, { useState } from 'react';
import { mockTemplates, mockDashboards, mockCooccurrence } from '../data/mockData';
import type { Template } from '../types';

/** 管理者画面 */
const AdminPage: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'templates' | 'auto-update' | 'cooccurrence'>('templates');
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [newTemplate, setNewTemplate] = useState<Partial<Template>>({
    templateName: '',
    businessCategory: '',
    description: '',
  });

  // 自動更新中のダッシュボード
  const autoRefreshDashboards = mockDashboards.filter(d => d.autoRefresh.enabled);

  return (
    <div className="main">
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>⚙️ 管理者画面</h1>

      {/* セクション切り替え */}
      <div className="tabs">
        <button
          className={`tab ${activeSection === 'templates' ? 'tab--active' : ''}`}
          onClick={() => setActiveSection('templates')}
        >
          📋 テンプレート管理
        </button>
        <button
          className={`tab ${activeSection === 'auto-update' ? 'tab--active' : ''}`}
          onClick={() => setActiveSection('auto-update')}
        >
          🔄 自動更新管理
        </button>
        <button
          className={`tab ${activeSection === 'cooccurrence' ? 'tab--active' : ''}`}
          onClick={() => setActiveSection('cooccurrence')}
        >
          📊 共起学習データ
        </button>
      </div>

      {/* テンプレート管理 */}
      {activeSection === 'templates' && (
        <div className="fade-in">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <p style={{ color: 'var(--text-secondary)' }}>
              登録済み: {mockTemplates.length}件 ｜ SQL＋グラフテンプレートの登録・管理
            </p>
            <button className="btn btn--primary" onClick={() => setShowAddTemplate(true)}>＋ テンプレート追加</button>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>テンプレート名</th>
                <th>カテゴリ</th>
                <th>説明</th>
                <th>カラム数</th>
                <th>パラメータ数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {mockTemplates.map(t => (
                <tr key={t.templateId}>
                  <td><code style={{ fontSize: 12 }}>{t.templateId}</code></td>
                  <td style={{ fontWeight: 500 }}>{t.templateName}</td>
                  <td><span className="badge badge--blue">{t.businessCategory}</span></td>
                  <td style={{ fontSize: 13, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.description}
                  </td>
                  <td>{t.availableColumns.length}</td>
                  <td>{t.parameterSchema.length}</td>
                  <td>
                    <button className="btn btn--secondary" style={{ padding: '4px 10px', fontSize: 12, marginRight: 4 }}>編集</button>
                    <button className="btn btn--danger" style={{ padding: '4px 10px', fontSize: 12 }}>削除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* テンプレート詳細展開 */}
          <div style={{ marginTop: 24 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>📋 テンプレート詳細例: {mockTemplates[0].templateName}</h3>
            <div className="card">
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>利用可能カラム</h4>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                {mockTemplates[0].availableColumns.map(col => (
                  <span key={col.key} className="badge badge--blue">
                    {col.displayName} ({col.key}) {col.unit && `[${col.unit}]`}
                  </span>
                ))}
              </div>
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>パラメータスキーマ</h4>
              <table className="data-table" style={{ fontSize: 13 }}>
                <thead>
                  <tr><th>名前</th><th>表示名</th><th>型</th><th>UI</th><th>必須</th></tr>
                </thead>
                <tbody>
                  {mockTemplates[0].parameterSchema.map(p => (
                    <tr key={p.name}>
                      <td>{p.name}</td>
                      <td>{p.displayName}</td>
                      <td><span className="badge badge--blue">{p.type}</span></td>
                      <td>{p.uiType}</td>
                      <td>{p.required ? '✅' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 自動更新管理 */}
      {activeSection === 'auto-update' && (
        <div className="fade-in">
          <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>
            自動更新設定中ダッシュボード: {autoRefreshDashboards.length}件 / 最大50件
          </p>
          <table className="data-table">
            <thead>
              <tr>
                <th>ダッシュボード名</th>
                <th>所有者</th>
                <th>データ源</th>
                <th>更新曜日</th>
                <th>更新時刻</th>
                <th>ステータス</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {autoRefreshDashboards.map(d => (
                <tr key={d.dashboardId}>
                  <td style={{ fontWeight: 500 }}>{d.title}</td>
                  <td>{d.ownerUserId}</td>
                  <td><span className={`badge ${d.dataSource === 'oracle' ? 'badge--red' : 'badge--blue'}`}>{d.dataSource}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                      {d.autoRefresh.daysOfWeek.map(day => (
                        <span key={day} className="badge badge--blue" style={{ fontSize: 11 }}>{day}</span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                      {d.autoRefresh.times.map(t => (
                        <span key={t} className="badge badge--green" style={{ fontSize: 11 }}>{t}</span>
                      ))}
                    </div>
                  </td>
                  <td><span className="badge badge--green">正常</span></td>
                  <td>
                    <button className="btn btn--secondary" style={{ padding: '4px 10px', fontSize: 12, marginRight: 4 }}>編集</button>
                    <button className="btn btn--danger" style={{ padding: '4px 10px', fontSize: 12 }}>停止</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="card" style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>📧 更新失敗時通知設定</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              SNS経由で指定メールアドレスへ通知します
            </p>
            <div className="form-group">
              <label>通知先メールアドレス</label>
              <input type="email" defaultValue="admin@example.com" />
            </div>
            <button className="btn btn--primary">設定を保存</button>
          </div>
        </div>
      )}

      {/* 共起データ */}
      {activeSection === 'cooccurrence' && (
        <div className="fade-in">
          <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>
            ダッシュボード内でのグラフテンプレート共起パターン（AI提案精度向上に活用）
          </p>
          <table className="data-table">
            <thead>
              <tr><th>テンプレートA</th><th>テンプレートB</th><th>同時出現回数</th><th>推薦度</th></tr>
            </thead>
            <tbody>
              {mockCooccurrence.map((c, i) => {
                const tA = mockTemplates.find(t => t.templateId === c.templateA);
                const tB = mockTemplates.find(t => t.templateId === c.templateB);
                return (
                  <tr key={i}>
                    <td>{tA?.templateName || c.templateA}</td>
                    <td>{tB?.templateName || c.templateB}</td>
                    <td style={{ fontWeight: 600 }}>{c.count}</td>
                    <td>
                      <div style={{ background: 'var(--primary-light)', borderRadius: 4, height: 20, width: 120, position: 'relative' }}>
                        <div style={{
                          background: 'var(--primary)',
                          borderRadius: 4,
                          height: '100%',
                          width: `${Math.min(100, (c.count / 50) * 100)}%`,
                        }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* テンプレート追加モーダル */}
      {showAddTemplate && (
        <div className="modal-overlay" onClick={() => setShowAddTemplate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="テンプレート追加">
            <h2 className="modal__title">＋ テンプレート追加</h2>
            <div className="form-group">
              <label>テンプレート名</label>
              <input
                type="text"
                value={newTemplate.templateName}
                onChange={e => setNewTemplate({ ...newTemplate, templateName: e.target.value })}
                placeholder="例: 日別生産数"
              />
            </div>
            <div className="form-group">
              <label>カテゴリ</label>
              <select
                value={newTemplate.businessCategory}
                onChange={e => setNewTemplate({ ...newTemplate, businessCategory: e.target.value })}
              >
                <option value="">選択してください</option>
                <option value="生産">生産</option>
                <option value="品質">品質</option>
                <option value="設備">設備</option>
                <option value="稼働">稼働</option>
              </select>
            </div>
            <div className="form-group">
              <label>AI向け説明</label>
              <textarea
                rows={3}
                value={newTemplate.description}
                onChange={e => setNewTemplate({ ...newTemplate, description: e.target.value })}
                placeholder="AIがテンプレート選定時に参照する説明文"
              />
            </div>
            <div className="form-group">
              <label>SQL テンプレート</label>
              <textarea
                rows={4}
                placeholder="SELECT ... FROM ... WHERE date = ? AND sta_no1 = ?"
                style={{ fontFamily: 'monospace', fontSize: 12 }}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn--secondary" onClick={() => setShowAddTemplate(false)}>キャンセル</button>
              <button className="btn btn--primary" onClick={() => setShowAddTemplate(false)}>登録</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
