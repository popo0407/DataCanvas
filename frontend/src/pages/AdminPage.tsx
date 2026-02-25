import React, { useState } from 'react';
import { mockTemplates, mockDashboards, mockCooccurrence } from '../data/mockData';
import type { MockTemplate } from '../data/mockData';
import type { ParameterDef, ParameterType, ParameterUIType } from '../types';

// ─────────────────────────────────────────────────────────────────
// テンプレート編集モーダル
// ─────────────────────────────────────────────────────────────────

type EditParam = ParameterDef & { _key: string };

interface EditState {
  templateName: string;
  businessCategory: string;
  description: string;
  sqlTemplate: string;
  keywords: string;
  params: EditParam[];
}

const PARAM_TYPES: { value: ParameterType; label: string }[] = [
  { value: 'date',          label: '日付' },
  { value: 'number',        label: '数値' },
  { value: 'enum',          label: '選択肢' },
  { value: 'time',          label: '時刻' },
  { value: 'master_ref',    label: 'マスタ参照' },
  { value: 'search_ref',    label: '検索選択（自由入力）' },
  { value: 'dependent_ref', label: '動的取得' },
];

const SUGGESTED_UI: Record<ParameterType, ParameterUIType> = {
  date:          'calendar',
  number:        'spinner',
  enum:          'dropdown',
  time:          'time_input',
  master_ref:    'dropdown',
  search_ref:    'search_select',
  dependent_ref: 'dynamic_checkbox',
};

const UI_TYPES: { value: ParameterUIType; label: string }[] = [
  { value: 'calendar',          label: 'カレンダー' },
  { value: 'text',              label: 'テキスト入力' },
  { value: 'spinner',           label: 'スピナー' },
  { value: 'dropdown',          label: 'ドロップダウン' },
  { value: 'search_select',     label: '検索セレクト' },
  { value: 'dynamic_checkbox',  label: '動的チェックボックス' },
  { value: 'time_input',        label: '時刻入力' },
];

const TYPE_BADGE: Record<ParameterType, string> = {
  date:          'badge--blue',
  number:        'badge--blue',
  enum:          'badge--green',
  time:          'badge--green',
  master_ref:    'badge--blue',
  search_ref:    'badge--blue',
  dependent_ref: 'badge--red',
};

function toEditState(t: MockTemplate): EditState {
  return {
    templateName:     t.templateName,
    businessCategory: t.businessCategory,
    description:      t.description,
    sqlTemplate:      t.sqlTemplate || '',
    keywords:         t.keywords.join(', '),
    params: t.parameterSchema.map((p, i) => ({ ...p, _key: `${p.name}_${i}` })),
  };
}

const TemplateEditModal: React.FC<{ template: MockTemplate; onClose: () => void }> = ({ template, onClose }) => {
  const [tab, setTab]                 = useState<'basic' | 'params'>('basic');
  const [form, setForm]               = useState<EditState>(() => toEditState(template));
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [newOptVal, setNewOptVal]     = useState('');
  const [newOptLabel, setNewOptLabel] = useState('');

  const setParam = (idx: number, patch: Partial<EditParam>) =>
    setForm(f => ({ ...f, params: f.params.map((p, i) => i === idx ? { ...p, ...patch } : p) }));

  const addOption = (idx: number) => {
    if (!newOptVal.trim()) return;
    const cur = form.params[idx].options || [];
    setParam(idx, { options: [...cur, { value: newOptVal.trim(), label: newOptLabel.trim() || newOptVal.trim() }] });
    setNewOptVal(''); setNewOptLabel('');
  };

  const removeOption = (pi: number, oi: number) =>
    setParam(pi, { options: (form.params[pi].options || []).filter((_, j) => j !== oi) });

  const addParam = () => {
    const np: EditParam = { _key: `new_${Date.now()}`, name: '', displayName: '', type: 'date', uiType: 'calendar', required: false, description: '' };
    setForm(f => ({ ...f, params: [...f.params, np] }));
    setExpandedIdx(form.params.length);
  };

  const removeParam = (idx: number) => {
    setForm(f => ({ ...f, params: f.params.filter((_, i) => i !== idx) }));
    setExpandedIdx(null);
  };

  const rowStyle: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 };
  const fgStyle:  React.CSSProperties = { margin: 0 };
  const lblStyle: React.CSSProperties = { fontSize: 12 };
  const inpStyle: React.CSSProperties = { fontSize: 13 };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ maxWidth: 800, width: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-label="テンプレート編集"
      >
        {/* ヘッダー */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 className="modal__title" style={{ margin: 0 }}>✏️ テンプレート編集</h2>
          <code style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{template.templateId}</code>
        </div>

        {/* タブ */}
        <div className="tabs" style={{ marginBottom: 20 }}>
          <button className={`tab ${tab === 'basic'  ? 'tab--active' : ''}`} onClick={() => setTab('basic')}>基本情報</button>
          <button className={`tab ${tab === 'params' ? 'tab--active' : ''}`} onClick={() => setTab('params')}>
            パラメータ設定&nbsp;
            <span className="badge badge--blue" style={{ fontSize: 11, padding: '1px 6px' }}>{form.params.length}</span>
          </button>
        </div>

        {/* スクロール可能な本文 */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {/* ─── 基本情報タブ ─── */}
          {tab === 'basic' && (
            <div>
              <div style={rowStyle}>
                <div className="form-group" style={fgStyle}>
                  <label>テンプレート名 <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input type="text" value={form.templateName}
                    onChange={e => setForm(f => ({ ...f, templateName: e.target.value }))} />
                </div>
                <div className="form-group" style={fgStyle}>
                  <label>カテゴリ <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <select value={form.businessCategory}
                    onChange={e => setForm(f => ({ ...f, businessCategory: e.target.value }))}>
                    <option value="">選択してください</option>
                    {['生産', '品質', '設備', '稼働', '物流', 'その他'].map(c =>
                      <option key={c} value={c}>{c}</option>
                    )}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>AI向け説明</label>
                <textarea rows={3} value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="AIがテンプレートを選定する際に参照する説明文。用途・集計内容・特記事項を記述してください。" />
              </div>
              <div className="form-group">
                <label>
                  検索キーワード
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 400, marginLeft: 6 }}>（カンマ区切り）</span>
                </label>
                <input type="text" value={form.keywords}
                  onChange={e => setForm(f => ({ ...f, keywords: e.target.value }))}
                  placeholder="例: 生産, 生産数, 製造" />
              </div>
              <div className="form-group">
                <label>SQL テンプレート</label>
                <textarea rows={13} value={form.sqlTemplate}
                  onChange={e => setForm(f => ({ ...f, sqlTemplate: e.target.value }))}
                  placeholder={'SELECT ...\nFROM ...\nWHERE date BETWEEN :start_date AND :end_date'}
                  style={{ fontFamily: 'monospace', fontSize: 12 }} />
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                  パラメータは <code>:param_name</code> 形式で記述します。
                  省略可能な条件は <code>{'{{#param}}'}条件{'{{/param}}'}</code> で囲みます。
                </p>
              </div>
            </div>
          )}

          {/* ─── パラメータ設定タブ ─── */}
          {tab === 'params' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                  パラメータはAIとのチャット時にユーザーへの入力プロンプトとして使用されます。
                </p>
                <button className="btn btn--primary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={addParam}>
                  ＋ パラメータ追加
                </button>
              </div>

              {form.params.length === 0 && (
                <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>
                  パラメータがありません。「＋ パラメータ追加」で追加してください。
                </div>
              )}

              {form.params.map((param, idx) => {
                const isOpen = expandedIdx === idx;
                return (
                  <div key={param._key} className="card" style={{ marginBottom: 8, padding: 0, overflow: 'hidden' }}>
                    {/* アコーディオンヘッダー */}
                    <div
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '10px 16px', cursor: 'pointer',
                        background: isOpen ? 'var(--primary-light)' : 'transparent',
                      }}
                      onClick={() => setExpandedIdx(isOpen ? null : idx)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 20 }}>#{idx + 1}</span>
                        <strong style={{ fontSize: 14 }}>{param.displayName || '(未設定)'}</strong>
                        {param.name && <code style={{ fontSize: 11 }}>{param.name}</code>}
                        <span className={`badge ${TYPE_BADGE[param.type]}`}>
                          {PARAM_TYPES.find(t => t.value === param.type)?.label}
                        </span>
                        {param.required && <span className="badge badge--red" style={{ fontSize: 10 }}>必須</span>}
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                        <button className="btn btn--danger" style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={e => { e.stopPropagation(); removeParam(idx); }}>削除</button>
                        <span>{isOpen ? '▲' : '▼'}</span>
                      </div>
                    </div>

                    {/* アコーディオン本体 */}
                    {isOpen && (
                      <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
                        {/* 基本フィールド */}
                        <div style={rowStyle}>
                          <div className="form-group" style={fgStyle}>
                            <label style={lblStyle}>パラメータ名（英数字）</label>
                            <input type="text" value={param.name} placeholder="例: start_date"
                              onChange={e => setParam(idx, { name: e.target.value })} style={inpStyle} />
                          </div>
                          <div className="form-group" style={fgStyle}>
                            <label style={lblStyle}>表示名</label>
                            <input type="text" value={param.displayName} placeholder="例: 開始日"
                              onChange={e => setParam(idx, { displayName: e.target.value })} style={inpStyle} />
                          </div>
                          <div className="form-group" style={fgStyle}>
                            <label style={lblStyle}>型</label>
                            <select value={param.type} style={inpStyle}
                              onChange={e => {
                                const t = e.target.value as ParameterType;
                                setParam(idx, { type: t, uiType: SUGGESTED_UI[t] });
                              }}>
                              {PARAM_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                            </select>
                          </div>
                          <div className="form-group" style={fgStyle}>
                            <label style={lblStyle}>UI 種別</label>
                            <select value={param.uiType} style={inpStyle}
                              onChange={e => setParam(idx, { uiType: e.target.value as ParameterUIType })}>
                              {UI_TYPES.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
                            </select>
                          </div>
                        </div>
                        <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', marginBottom: 12 }}>
                          <input type="checkbox" checked={param.required}
                            onChange={e => setParam(idx, { required: e.target.checked })} />
                          必須
                        </label>
                        <div className="form-group" style={{ marginBottom: 16 }}>
                          <label style={lblStyle}>AI 説明文</label>
                          <textarea rows={2} value={param.description || ''}
                            onChange={e => setParam(idx, { description: e.target.value })}
                            placeholder="AIチャットでユーザーにこのパラメータを入力させる際に表示する案内文"
                            style={{ fontSize: 13 }} />
                        </div>

                        {/* ─ 型別 設定値セクション ─ */}
                        {param.type === 'enum' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>
                              選択肢の設定
                            </div>
                            {(param.options || []).length === 0
                              ? <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 8px' }}>選択肢がありません</p>
                              : (param.options || []).map((opt, oi) => (
                                <div key={oi} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                                  <code style={{ fontSize: 11, background: 'var(--bg)', padding: '2px 6px', borderRadius: 3, minWidth: 50 }}>{opt.value}</code>
                                  <span style={{ fontSize: 13, flex: 1 }}>{opt.label}</span>
                                  <button className="btn btn--danger" style={{ padding: '1px 7px', fontSize: 11 }}
                                    onClick={() => removeOption(idx, oi)}>✕</button>
                                </div>
                              ))
                            }
                            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                              <input type="text" placeholder="値（例: D）" value={newOptVal}
                                onChange={e => setNewOptVal(e.target.value)}
                                style={{ fontSize: 12, flex: 1, padding: '4px 8px' }} />
                              <input type="text" placeholder="ラベル（例: 昼勤）" value={newOptLabel}
                                onChange={e => setNewOptLabel(e.target.value)}
                                style={{ fontSize: 12, flex: 1, padding: '4px 8px' }}
                                onKeyDown={e => e.key === 'Enter' && addOption(idx)} />
                              <button className="btn btn--secondary" style={{ padding: '4px 10px', fontSize: 12 }}
                                onClick={() => addOption(idx)}>追加</button>
                            </div>
                            <div className="form-group" style={{ margin: '10px 0 0' }}>
                              <label style={lblStyle}>デフォルト値</label>
                              <input type="text" value={param.defaultValue || ''} placeholder="例: ALL"
                                onChange={e => setParam(idx, { defaultValue: e.target.value })} style={{ fontSize: 12 }} />
                            </div>
                          </div>
                        )}

                        {param.type === 'time' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>時刻の設定</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>フォーマット</label>
                                <select value={param.timeFormat || 'HH:mm'} style={{ fontSize: 12 }}
                                  onChange={e => setParam(idx, { timeFormat: e.target.value })}>
                                  <option value="HH:mm">HH:mm（例: 08:30）</option>
                                  <option value="HHmm">HHmm（例: 0830）</option>
                                </select>
                              </div>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>デフォルト値</label>
                                <input type="text" value={param.defaultValue || ''} placeholder="例: 0830"
                                  onChange={e => setParam(idx, { defaultValue: e.target.value })} style={{ fontSize: 12 }} />
                              </div>
                            </div>
                          </div>
                        )}

                        {param.type === 'number' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>数値の設定</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>最小値</label>
                                <input type="number" value={param.min ?? ''}
                                  onChange={e => setParam(idx, { min: e.target.value ? Number(e.target.value) : undefined })} style={{ fontSize: 12 }} />
                              </div>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>最大値</label>
                                <input type="number" value={param.max ?? ''}
                                  onChange={e => setParam(idx, { max: e.target.value ? Number(e.target.value) : undefined })} style={{ fontSize: 12 }} />
                              </div>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>デフォルト値</label>
                                <input type="number" value={param.defaultValue ?? ''}
                                  onChange={e => setParam(idx, { defaultValue: e.target.value })} style={{ fontSize: 12 }} />
                              </div>
                            </div>
                          </div>
                        )}

                        {param.type === 'master_ref' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>マスタ参照の設定</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>参照マスタテーブル</label>
                                <input type="text" value={param.masterTable || ''} placeholder="例: MST_STA1"
                                  onChange={e => setParam(idx, { masterTable: e.target.value })} style={{ fontSize: 12 }} />
                              </div>
                              <div className="form-group" style={fgStyle}>
                                <label style={lblStyle}>依存パラメータ</label>
                                <select value={param.dependsOn || ''} style={{ fontSize: 12 }}
                                  onChange={e => setParam(idx, { dependsOn: e.target.value || undefined })}>
                                  <option value="">（なし）</option>
                                  {form.params.filter((_, i) => i !== idx).map(p => (
                                    <option key={p.name} value={p.name}>{p.displayName || p.name}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                        )}

                        {param.type === 'dependent_ref' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>動的取得の設定</div>
                            <div className="form-group" style={fgStyle}>
                              <label style={lblStyle}>依存パラメータ（この値が変わると選択肢を再取得）</label>
                              <select value={param.dependsOn || ''} style={{ fontSize: 12 }}
                                onChange={e => setParam(idx, { dependsOn: e.target.value || undefined })}>
                                <option value="">（なし）</option>
                                {form.params.filter((_, i) => i !== idx).map(p => (
                                  <option key={p.name} value={p.name}>{p.displayName || p.name}</option>
                                ))}
                              </select>
                            </div>
                            <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6, marginBottom: 0 }}>
                              ※ 依存パラメータの値が確定したとき、DBから選択肢を動的に取得します
                            </p>
                          </div>
                        )}

                        {param.type === 'search_ref' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--text-secondary)' }}>
                              検索選択（自由入力）
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                              ユーザーがテキストを入力して候補を絞り込む検索セレクトUIを使用します。機種名などの自由入力に適しています。
                            </p>
                          </div>
                        )}

                        {param.type === 'date' && (
                          <div style={{ background: 'var(--bg-secondary)', borderRadius: 6, padding: 12 }}>
                            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 8px' }}>
                              カレンダーピッカーで日付を選択します。デフォルト値は「YYYY-MM-DD」形式で入力してください。
                            </p>
                            <div className="form-group" style={fgStyle}>
                              <label style={lblStyle}>デフォルト値</label>
                              <input type="text" value={param.defaultValue || ''} placeholder="例: 2026-01-01"
                                onChange={e => setParam(idx, { defaultValue: e.target.value })} style={{ fontSize: 12 }} />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* フッター */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)', flexShrink: 0 }}>
          <button className="btn btn--secondary" onClick={onClose}>キャンセル</button>
          <button className="btn btn--primary" onClick={onClose}>保存</button>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────

/** 管理者画面 */
const AdminPage: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'templates' | 'auto-update' | 'cooccurrence'>('templates');
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MockTemplate | null>(null);
  const [newTemplate, setNewTemplate] = useState<Partial<{ templateName: string; businessCategory: string; description: string }>>({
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
                    <button className="btn btn--secondary" style={{ padding: '4px 10px', fontSize: 12, marginRight: 4 }} onClick={() => setEditingTemplate(t as MockTemplate)}>編集</button>
                    <button className="btn btn--danger" style={{ padding: '4px 10px', fontSize: 12 }}>削除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

      {/* テンプレート編集モーダル */}
      {editingTemplate && (
        <TemplateEditModal
          template={editingTemplate}
          onClose={() => setEditingTemplate(null)}
        />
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
