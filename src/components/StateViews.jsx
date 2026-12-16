import { AlertIcon, RefreshIcon } from './Icons.jsx'

/**
 * ローディング表示（画面が真っ白にならない明確なフィードバック）
 */
export function LoadingState({ message = 'データを読み込んでいます…' }) {
  return (
    <div className="state-box state-box--loading" role="status" aria-live="polite">
      <span className="state-spinner" aria-hidden="true" />
      <p className="state-title">{message}</p>
      <p className="state-desc">GASからの応答を待機しています。そのままお待ちください。</p>
    </div>
  )
}

/**
 * 環境変数未設定・通信エラー表示（再読み込みボタン付き）
 */
export function ErrorState({
  title,
  message,
  unconfigured = false,
  envVar = '',
  onRetry,
  retrying = false,
}) {
  return (
    <div
      className={`state-box ${unconfigured ? 'state-box--notice' : 'state-box--error'}`}
      role="alert"
    >
      <span className="state-icon" aria-hidden="true">
        <AlertIcon size={22} />
      </span>
      <p className="state-title">
        {title || (unconfigured ? `未設定（${envVar}）` : 'データの取得に失敗しました')}
      </p>
      <p className="state-desc">
        {unconfigured
          ? `接続先URLが設定されていません。環境変数 ${envVar} を設定したうえでビルド・再読み込みしてください。`
          : message}
      </p>
      {onRetry && (
        <button
          type="button"
          className="state-retry-btn"
          onClick={onRetry}
          disabled={retrying}
        >
          <RefreshIcon size={15} spinning={retrying} />
          <span>再読み込み</span>
        </button>
      )}
    </div>
  )
}

/**
 * データ0件・検索結果なし表示
 */
export function EmptyState({
  title = '表示できるデータがありません',
  description = '条件を変更するか、「最新を取得」を押してください。',
  actionLabel,
  onAction,
}) {
  return (
    <div className="state-box state-box--empty">
      <p className="state-title">{title}</p>
      <p className="state-desc">{description}</p>
      {actionLabel && onAction && (
        <button type="button" className="state-retry-btn" onClick={onAction}>
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  )
}
