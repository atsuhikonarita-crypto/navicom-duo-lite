import { useMemo, useState } from 'react'
import { getEnvConfigStatus } from '../services/api.js'
import {
  CheckCircleIcon,
  ChevronRightIcon,
  LockIcon,
  RefreshIcon,
  ShieldIcon,
} from './Icons.jsx'

const SETTINGS_ITEMS = [
  {
    id: 'env',
    tag: '接続環境',
    title: 'API接続先と環境変数の設定状況',
    meta: '全7項目・安全制限',
    summary:
      'GAS 3項目・材料用microCMS 2項目・月次報告用microCMS 2項目の設定状態を確認できます。',
  },
  {
    id: 'security',
    tag: 'セキュリティ',
    title: '端末パスコードロック・ログアウト',
    meta: 'localStorage 保存中',
    summary: '端末に保存されたロック解除状態を破棄し、起動時パスコード画面へ戻ります。',
  },
  {
    id: 'display',
    tag: '表示環境',
    title: 'iPhone Duo レスポンシブ仕様',
    meta: '自動切替',
    summary: '外側縦長画面（片手操作）と内側大画面（2ペイン）の切り替え仕様です。',
  },
]

const ENV_GROUP_ORDER = ['gas', 'materialMicroCms', 'monthlyMicroCms']

/**
 * 設定タブ：接続先ステータス確認・売上GAS接続チェック・端末ロック操作
 */
export function useSettingsTabContent({
  onLock,
  salesCheckState,
  onRunSalesCheck,
  isTwoPane,
  onSelectDetailMobile,
}) {
  const [selectedId, setSelectedId] = useState('env')
  const envStatusList = useMemo(() => getEnvConfigStatus(), [])
  const groupedEnvStatus = useMemo(
    () =>
      ENV_GROUP_ORDER.map((groupId) => {
        const entries = envStatusList.filter((entry) => entry.group === groupId)
        return {
          groupId,
          groupLabel: entries[0]?.groupLabel || groupId,
          entries,
        }
      }).filter((group) => group.entries.length > 0),
    [envStatusList],
  )

  const handleSelect = (id) => {
    setSelectedId(id)
    if (!isTwoPane) {
      onSelectDetailMobile()
    }
  }

  const primaryContent = (
    <div className="db-pane-stack">
      <div className="db-pane-top">
        <div>
          <h2 className="duo-section-heading">設定</h2>
          <p className="db-pane-meta">接続環境・セキュリティ・端末表示の確認</p>
        </div>
      </div>

      <div className="duo-item-list" role="list" aria-label="設定項目一覧">
        {SETTINGS_ITEMS.map((item) => {
          const isSelected = item.id === selectedId
          return (
            <button
              key={item.id}
              id={`settings-item-${item.id}`}
              type="button"
              role="listitem"
              className={`duo-item-card${isTwoPane && isSelected ? ' is-selected' : ''}`}
              onClick={() => handleSelect(item.id)}
              aria-current={isTwoPane && isSelected ? 'true' : undefined}
            >
              <div className="duo-item-card-top">
                <span className="duo-item-tag">{item.tag}</span>
                <span className="duo-item-meta">{item.meta}</span>
              </div>
              <h3 className="duo-item-title">{item.title}</h3>
              <p className="duo-item-summary">{item.summary}</p>
              <span className="duo-item-chevron" aria-hidden="true">
                <ChevronRightIcon size={17} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )

  let detailContent = null

  if (selectedId === 'env') {
    detailContent = (
      <article className="duo-detail-sheet" key="settings-env">
        <header className="duo-detail-header">
          <div className="duo-detail-meta-row">
            <span className="duo-item-tag">接続環境（計{envStatusList.length}項目）</span>
            <span className="status-badge status-badge--confirmed">
              見積中のみ保存可（安全制限）
            </span>
          </div>
          <h2 className="duo-detail-title">API接続先と環境変数の設定状況</h2>
          <p className="duo-detail-lead">
            すべての接続先URL・APIキーはビルド時の静的参照（import.meta.env.VITE_...）から読み込まれます。受注確定・書出・削除のPOSTは実装しておらず、キー値そのものも画面表示しません。
          </p>
        </header>

        <section className="duo-detail-specs env-group-stack" aria-label="環境変数チェック一覧">
          {groupedEnvStatus.map((group) => (
            <div className="env-group-block" key={group.groupId}>
              <h3 className="detail-sub-title env-group-heading">
                {group.groupLabel}（{group.entries.length}項目）
              </h3>
              <dl className="duo-spec-list">
                {group.entries.map((entry) => (
                  <div className="duo-spec-row" key={entry.key}>
                    <dt className="duo-spec-label">
                      <strong>{entry.label}</strong>
                      <span className="env-key-caption">{entry.key}</span>
                      <span className="env-purpose-caption">{entry.requiredFor}</span>
                    </dt>
                    <dd className="duo-spec-value">
                      <span
                        className={`status-badge ${
                          entry.configured
                            ? 'status-badge--confirmed'
                            : 'status-badge--muted'
                        }`}
                      >
                        {entry.configured ? '設定済み' : `未設定（${entry.key}）`}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </section>

        <section className="sales-check-box" aria-label="売上DB GAS 接続状態チェック">
          <div className="sales-check-head">
            <div>
              <h3 className="sales-check-title">売上DB GAS 接続状態チェック</h3>
              <p className="sales-check-sub">
                VITE_GAS_SALES_URL に対してGET通信のみ実行し、応答状態を確認します。
              </p>
            </div>
            <button
              id="btn-settings-sales-check"
              type="button"
              className="db-refresh-btn"
              onClick={onRunSalesCheck}
              disabled={salesCheckState.loading}
            >
              <RefreshIcon size={15} spinning={salesCheckState.loading} />
              <span>接続チェック</span>
            </button>
          </div>

          {salesCheckState.result && (
            <div
              className={`sales-check-result sales-check-result--${salesCheckState.result.status}`}
              role="status"
            >
              <p className="sales-check-result-title">
                <CheckCircleIcon size={15} />
                <span>{salesCheckState.result.title}</span>
              </p>
              <p className="sales-check-result-detail">
                {salesCheckState.result.detail}
              </p>
            </div>
          )}
        </section>
      </article>
    )
  } else if (selectedId === 'security') {
    detailContent = (
      <article className="duo-detail-sheet" key="settings-security">
        <header className="duo-detail-header">
          <div className="duo-detail-meta-row">
            <span className="duo-item-tag">セキュリティ</span>
            <span className="status-badge status-badge--confirmed">パスコード認証済み</span>
          </div>
          <h2 className="duo-detail-title">端末パスコードロック・ログアウト</h2>
          <p className="duo-detail-lead">
            認証済み端末の解除状態はブラウザの localStorage に保存され、次回以降の起動時は自動的に開きます。
          </p>
        </header>

        <section className="duo-security-action">
          <div className="duo-security-info">
            <span className="duo-security-icon" aria-hidden="true">
              <ShieldIcon size={20} />
            </span>
            <div>
              <h3 className="duo-security-title">端末の認証状態を解除する</h3>
              <p className="duo-security-text">
                localStorage に保存された解除状態を削除し、起動時4桁パスコードロック画面へ戻ります。
              </p>
            </div>
          </div>
          <button
            id="btn-settings-lock"
            type="button"
            className="duo-danger-btn"
            onClick={onLock}
          >
            <LockIcon size={16} />
            <span>今すぐロックする</span>
          </button>
        </section>
      </article>
    )
  } else {
    detailContent = (
      <article className="duo-detail-sheet" key="settings-display">
        <header className="duo-detail-header">
          <div className="duo-detail-meta-row">
            <span className="duo-item-tag">表示環境</span>
            <span className="status-badge status-badge--confirmed">
              現在：{isTwoPane ? '2ペイン表示' : '片手1ペイン表示'}
            </span>
          </div>
          <h2 className="duo-detail-title">iPhone Duo レスポンシブ仕様</h2>
          <p className="duo-detail-lead">
            画面幅に応じて外側片手レイアウトと内側2ペインレイアウトをシームレスに切り替えます。
          </p>
        </header>

        <section className="duo-detail-specs">
          <dl className="duo-spec-list">
            <div className="duo-spec-row">
              <dt className="duo-spec-label">外側画面（幅 768px 未満）</dt>
              <dd className="duo-spec-value">下部固定ナビ＋カード一覧 ⇔ 詳細画面</dd>
            </div>
            <div className="duo-spec-row">
              <dt className="duo-spec-label">内側大画面（幅 768px 以上）</dt>
              <dd className="duo-spec-value">左ナビ＆一覧ペイン＋右詳細ペイン</dd>
            </div>
            <div className="duo-spec-row">
              <dt className="duo-spec-label">キャッシュ動作</dt>
              <dd className="duo-spec-value">取得済みデータをメモリ保持（タブ切替時の再通信なし）</dd>
            </div>
          </dl>
        </section>
      </article>
    )
  }

  return {
    primaryContent,
    detailContent,
    backLabel: '設定一覧に戻る',
  }
}
