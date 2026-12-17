import { useMemo, useState } from 'react'
import {
  getEstimateOriginLabel,
  isMobileEstimateId,
} from '../utils/estimateCalc.js'
import {
  createDatePreset,
  formatCurrency,
  formatDateDisplay,
  formatText,
  getEstimateEffectiveAmount,
  parseDateFlexible,
} from '../utils/format.js'
import EstimateDetailView from './EstimateDetailView.jsx'
import {
  ChevronRightIcon,
  CloseIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from './Icons.jsx'
import { EmptyState, ErrorState, LoadingState } from './StateViews.jsx'

const STATUS_FILTERS = [
  { id: 'all', label: 'すべて' },
  { id: '見積中', label: '見積中' },
  { id: '受注確定', label: '受注確定' },
]

const DATE_PRESETS = [
  { id: 'thisMonth', label: '今月' },
  { id: '1month', label: '直近1か月' },
  { id: '3months', label: '直近3か月' },
  { id: 'all', label: '全件取得' },
]

/**
 * 見積履歴DBタブ：一覧ペイン（左／外側画面）と詳細ペイン（右／外側詳細画面）を生成
 * - `+ 新規見積` ボタン、一覧・詳細での「スマホ版 / PC版」登録元バッジを表示
 * - 「見積中」案件の詳細から編集画面へ遷移可能（受注確定・書出済は完全閲覧専用）
 */
export function useEstimatesTabContent({
  state,
  query,
  selectedEstimateKey,
  onSelectEstimateKey,
  onChangeQueryAndFetch,
  onRefresh,
  onCreateEstimate,
  onEditEstimate,
  isTwoPane,
  onSelectDetailMobile,
}) {
  const [statusFilter, setStatusFilter] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [draftStart, setDraftStart] = useState(query.startDate)
  const [draftEnd, setDraftEnd] = useState(query.endDate)

  // 日付の新しい順に並べたうえでステータス・キーワードで絞り込み
  const sortedItems = useMemo(() => {
    const items = Array.isArray(state.data) ? state.data : []
    return [...items].sort((a, b) => {
      const timeA =
        parseDateFlexible(a?.updatedAt || a?.orderDate || a?.date)?.timestamp || 0
      const timeB =
        parseDateFlexible(b?.updatedAt || b?.orderDate || b?.date)?.timestamp || 0
      return timeB - timeA
    })
  }, [state.data])

  const statusCounts = useMemo(() => {
    let pending = 0
    let confirmed = 0
    for (const item of sortedItems) {
      if (item?.status === '受注確定') confirmed += 1
      else if (item?.status === '見積中') pending += 1
    }
    return { all: sortedItems.length, 見積中: pending, 受注確定: confirmed }
  }, [sortedItems])

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return sortedItems.filter((item) => {
      if (!item || typeof item !== 'object') return false
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (!q) return true

      const target = [
        item.projectName,
        item.deliveryPlace,
        item.estimateId,
        item.orderNumber,
        item.productCode,
        item.category,
        item.customerCode,
        getEstimateOriginLabel(item.estimateId),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return target.includes(q)
    })
  }, [sortedItems, statusFilter, keyword])

  const resolvedSelectedItem = useMemo(() => {
    if (filteredItems.length === 0) return null
    if (selectedEstimateKey) {
      const found = filteredItems.find(
        (item, idx) => getEstimateKey(item, idx) === selectedEstimateKey,
      )
      if (found) return found
    }
    return filteredItems[0]
  }, [filteredItems, selectedEstimateKey])

  const handlePresetClick = (presetId) => {
    if (presetId === 'all') {
      onChangeQueryAndFetch({
        ...query,
        preset: 'all',
        fetchAll: true,
      })
      return
    }
    const range = createDatePreset(presetId)
    setDraftStart(range.startDate)
    setDraftEnd(range.endDate)
    onChangeQueryAndFetch({
      preset: presetId,
      fetchAll: false,
      startDate: range.startDate,
      endDate: range.endDate,
    })
  }

  const handleApplyCustomRange = (event) => {
    event.preventDefault()
    if (!draftStart || !draftEnd) return
    onChangeQueryAndFetch({
      preset: 'custom',
      fetchAll: false,
      startDate: draftStart,
      endDate: draftEnd,
    })
  }

  const handleCardSelect = (itemKey) => {
    onSelectEstimateKey(itemKey)
    if (!isTwoPane) {
      onSelectDetailMobile()
    }
  }

  const primaryContent = (
    <div className="db-pane-stack">
      {/* ヘッダー＆新規見積＋更新ボタン */}
      <div className="db-pane-top">
        <div>
          <h2 className="duo-section-heading">見積履歴</h2>
          <p className="db-pane-meta">
            {query.fetchAll
              ? '対象：全件取得'
              : `対象：${query.startDate.replace(/-/g, '/')} 〜 ${query.endDate.replace(/-/g, '/')}`}
            {state.lastFetchedAt ? `・更新 ${state.lastFetchedAt}` : ''}
          </p>
        </div>

        <div className="db-pane-actions">
          <button
            id="btn-new-estimate"
            type="button"
            className="db-primary-action-btn"
            onClick={onCreateEstimate}
          >
            <PlusIcon size={16} />
            <span>新規見積</span>
          </button>
          <button
            id="btn-refresh-estimates"
            type="button"
            className="db-refresh-btn"
            onClick={onRefresh}
            disabled={state.loading}
            aria-label="最新の見積履歴を取得"
          >
            <RefreshIcon size={15} spinning={state.loading} />
            <span>更新</span>
          </button>
        </div>
      </div>

      {/* 期間プリセット＆カスタム期間入力 */}
      <div className="filter-panel">
        <div className="chip-row" role="group" aria-label="取得期間プリセット">
          {DATE_PRESETS.map((preset) => {
            const isActive =
              (preset.id === 'all' && query.fetchAll) ||
              (!query.fetchAll && query.preset === preset.id)
            return (
              <button
                key={preset.id}
                id={`estimate-preset-${preset.id}`}
                type="button"
                className={`filter-chip${isActive ? ' is-active' : ''}`}
                onClick={() => handlePresetClick(preset.id)}
                disabled={state.loading}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        {!query.fetchAll && (
          <form className="date-range-form" onSubmit={handleApplyCustomRange}>
            <label className="date-input-group">
              <span>開始</span>
              <input
                id="estimate-start-date"
                type="date"
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value)}
              />
            </label>
            <label className="date-input-group">
              <span>終了</span>
              <input
                id="estimate-end-date"
                type="date"
                value={draftEnd}
                onChange={(e) => setDraftEnd(e.target.value)}
              />
            </label>
            <button
              id="btn-apply-date-range"
              type="submit"
              className="date-apply-btn"
              disabled={state.loading}
            >
              適用
            </button>
          </form>
        )}

        {/* キーワード検索 */}
        <div className="search-input-wrap">
          <span className="search-input-icon" aria-hidden="true">
            <SearchIcon size={16} />
          </span>
          <input
            id="estimate-search-input"
            type="search"
            className="search-input"
            placeholder="物件名・納入場所・見積ID・受注番号で検索"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {keyword && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => setKeyword('')}
              aria-label="検索語をクリア"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        {/* ステータス絞り込みチップ */}
        <div className="chip-row" role="group" aria-label="ステータス絞り込み">
          {STATUS_FILTERS.map((sf) => (
            <button
              key={sf.id}
              id={`estimate-status-${sf.id}`}
              type="button"
              className={`filter-chip${statusFilter === sf.id ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(sf.id)}
            >
              <span>{sf.label}</span>
              <span className="filter-chip-count">{statusCounts[sf.id] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* データ状態表示または一覧カード */}
      {state.loading && !state.loaded ? (
        <LoadingState message="見積履歴を読み込んでいます…" />
      ) : state.error ? (
        <ErrorState
          unconfigured={state.unconfigured}
          envVar={state.envVar}
          message={state.error}
          onRetry={onRefresh}
          retrying={state.loading}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="該当する見積案件がありません"
          description={
            keyword || statusFilter !== 'all'
              ? '検索キーワードやステータス絞り込みを解除すると他の案件が表示されます。'
              : '指定期間内のデータがありません。「+ 新規見積」で作成するか期間を変更してください。'
          }
          actionLabel={
            keyword || statusFilter !== 'all'
              ? '絞り込みを解除'
              : !query.fetchAll
                ? '全件取得を試す'
                : undefined
          }
          onAction={
            keyword || statusFilter !== 'all'
              ? () => {
                  setKeyword('')
                  setStatusFilter('all')
                }
              : !query.fetchAll
                ? () => handlePresetClick('all')
                : undefined
          }
        />
      ) : (
        <div className="duo-item-list" role="list" aria-label="見積履歴一覧">
          <p className="list-count-caption">
            {filteredItems.length}件を表示（全{sortedItems.length}件中）
          </p>
          {filteredItems.map((item, idx) => {
            const key = getEstimateKey(item, idx)
            const isSelected =
              resolvedSelectedItem && getEstimateKey(resolvedSelectedItem, -1) === key
            const isConfirmed = item.status === '受注確定'
            const isMobileOrigin = isMobileEstimateId(item.estimateId)
            const amount = getEstimateEffectiveAmount(item)

            return (
              <button
                key={key}
                id={`estimate-card-${idx}`}
                type="button"
                role="listitem"
                className={`duo-item-card${isTwoPane && isSelected ? ' is-selected' : ''}`}
                onClick={() => handleCardSelect(key)}
                aria-current={isTwoPane && isSelected ? 'true' : undefined}
              >
                <div className="duo-item-card-top">
                  <span
                    className={`status-badge ${
                      isConfirmed ? 'status-badge--confirmed' : 'status-badge--pending'
                    }`}
                  >
                    {formatText(item.status, '未設定')}
                  </span>
                  <span
                    className={`origin-badge ${
                      isMobileOrigin ? 'origin-badge--mobile' : 'origin-badge--pc'
                    }`}
                  >
                    {getEstimateOriginLabel(item.estimateId)}
                  </span>
                  <span className="duo-item-meta">
                    {formatDateDisplay(item.orderDate || item.date)}
                  </span>
                </div>

                <h3 className="duo-item-title">
                  {formatText(item.projectName, '（物件名未設定）')}
                </h3>
                <p className="duo-item-summary">
                  {formatText(item.deliveryPlace, '納入場所未設定')}
                </p>

                <div className="card-bottom-row">
                  <span className="card-code-meta">
                    {item.orderNumber
                      ? `受注 ${item.orderNumber}`
                      : `ID ${formatText(item.estimateId)}`}
                  </span>
                  <strong className="card-amount">{formatCurrency(amount)}</strong>
                </div>

                <span className="duo-item-chevron" aria-hidden="true">
                  <ChevronRightIcon size={17} />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )

  const detailContent = resolvedSelectedItem ? (
    <EstimateDetailView
      estimate={resolvedSelectedItem}
      onEditEstimate={onEditEstimate}
    />
  ) : (
    <div className="duo-detail-sheet">
      <EmptyState
        title="見積案件を選択してください"
        description={
          state.unconfigured
            ? `環境変数 ${state.envVar} が設定されると見積詳細を表示できます。「+ 新規見積」から作成画面の操作確認も可能です。`
            : '左の一覧から案件をタップすると、金額・納期・明細の詳細を表示します。「見積中」の案件はそのまま編集できます。'
        }
      />
    </div>
  )

  return {
    primaryContent,
    detailContent,
    backLabel: '見積一覧に戻る',
  }
}

export function getEstimateKey(item, fallbackIdx) {
  if (!item || typeof item !== 'object') return `est-${fallbackIdx}`
  return (
    String(item.estimateId || '').trim() ||
    `${item.projectName || ''}-${item.date || ''}-${fallbackIdx}`
  )
}
