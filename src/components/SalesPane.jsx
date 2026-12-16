import { useMemo, useState } from 'react'
import { resolveMicroCmsTargetForMonth } from '../services/api.js'
import {
  formatCurrency,
  formatDateDisplay,
  formatText,
  formatYearMonthLabel,
  getCurrentYearMonth,
  getEstimateEffectiveAmount,
  getEstimateTargetYearMonth,
  parseDateFlexible,
} from '../utils/format.js'
import EstimateDetailView from './EstimateDetailView.jsx'
import {
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RefreshIcon,
} from './Icons.jsx'
import { EmptyState, ErrorState, LoadingState } from './StateViews.jsx'

function shiftYearMonth(ym, deltaMonths) {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/)
  if (!match) return getCurrentYearMonth()
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + deltaMonths, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function getOrderKey(item, fallbackIdx) {
  if (!item || typeof item !== 'object') return `sales-${fallbackIdx}`
  return (
    String(item.estimateId || '').trim() ||
    `${item.orderNumber || ''}-${item.projectName || ''}-${fallbackIdx}`
  )
}

/**
 * 売上集計タブ：
 * 見積履歴DBの「受注確定」案件を対象月別に自動集計し、
 * microCMS任意目標連携・内訳・受注一覧・詳細確認を提供する
 */
export function useSalesTabContent({
  estimateState,
  estimateQuery,
  microCmsState,
  salesCheckState,
  onRefreshEstimates,
  onFetchAllEstimates,
  onRunSalesCheck,
  isTwoPane,
  onSelectDetailMobile,
}) {
  const [selectedMonth, setSelectedMonth] = useState(null)
  const [breakdownMode, setBreakdownMode] = useState('deliveryPlace') // 'deliveryPlace' | 'category'
  const [selectedOrderKey, setSelectedOrderKey] = useState(null)

  const currentYm = useMemo(() => getCurrentYearMonth(), [])

  // ステータス === "受注確定" の案件のみ抽出
  const confirmedOrders = useMemo(() => {
    const raw = Array.isArray(estimateState.data) ? estimateState.data : []
    return raw.filter((item) => item && item.status === '受注確定')
  }, [estimateState.data])

  // データ内に存在する対象月一覧（新しい順）
  const availableMonths = useMemo(() => {
    const monthSet = new Set([currentYm])
    for (const order of confirmedOrders) {
      const ym = getEstimateTargetYearMonth(order)
      if (ym) monthSet.add(ym)
    }
    return Array.from(monthSet).sort((a, b) => (a < b ? 1 : -1))
  }, [confirmedOrders, currentYm])

  // 初期表示月：今月に受注があれば今月、なければ最新の受注がある月
  const activeMonth = useMemo(() => {
    if (selectedMonth) return selectedMonth
    const hasCurrentMonthOrders = confirmedOrders.some(
      (o) => getEstimateTargetYearMonth(o) === currentYm,
    )
    if (hasCurrentMonthOrders) return currentYm
    const firstWithData = availableMonths.find((ym) =>
      confirmedOrders.some((o) => getEstimateTargetYearMonth(o) === ym),
    )
    return firstWithData || currentYm
  }, [selectedMonth, confirmedOrders, currentYm, availableMonths])

  // 対象月の受注案件リスト（日付降順）
  const monthlyOrders = useMemo(() => {
    return confirmedOrders
      .filter((order) => getEstimateTargetYearMonth(order) === activeMonth)
      .sort((a, b) => {
        const tA =
          parseDateFlexible(a.orderDate || a.date || a.updatedAt)?.timestamp || 0
        const tB =
          parseDateFlexible(b.orderDate || b.date || b.updatedAt)?.timestamp || 0
        return tB - tA
      })
  }, [confirmedOrders, activeMonth])

  // KPI・内訳集計
  const summary = useMemo(() => {
    let totalSales = 0
    const byPlaceMap = new Map()
    const byCategoryMap = new Map()

    for (const order of monthlyOrders) {
      const amount = getEstimateEffectiveAmount(order)
      totalSales += amount

      const place = formatText(order.deliveryPlace, '納入場所未設定')
      const prevPlace = byPlaceMap.get(place) || { label: place, amount: 0, count: 0 }
      prevPlace.amount += amount
      prevPlace.count += 1
      byPlaceMap.set(place, prevPlace)

      const cat = formatText(order.category, 'カテゴリー未設定')
      const prevCat = byCategoryMap.get(cat) || { label: cat, amount: 0, count: 0 }
      prevCat.amount += amount
      prevCat.count += 1
      byCategoryMap.set(cat, prevCat)
    }

    const count = monthlyOrders.length
    const average = count > 0 ? Math.round(totalSales / count) : 0

    const sortDesc = (map) =>
      Array.from(map.values()).sort((a, b) => b.amount - a.amount)

    return {
      totalSales,
      count,
      average,
      byDeliveryPlace: sortDesc(byPlaceMap),
      byCategory: sortDesc(byCategoryMap),
    }
  }, [monthlyOrders])

  // microCMS任意目標（取得成功かつ該当月の設定がある場合のみ表示）
  const microCmsTarget = useMemo(
    () => resolveMicroCmsTargetForMonth(microCmsState.data, activeMonth),
    [microCmsState.data, activeMonth],
  )

  const achievementRate =
    microCmsTarget.hasTargetForMonth &&
    microCmsTarget.targetAmount &&
    microCmsTarget.targetAmount > 0
      ? Math.round((summary.totalSales / microCmsTarget.targetAmount) * 1000) / 10
      : null

  const resolvedSelectedOrder = useMemo(() => {
    if (monthlyOrders.length === 0) return null
    if (selectedOrderKey) {
      const found = monthlyOrders.find(
        (order, idx) => getOrderKey(order, idx) === selectedOrderKey,
      )
      if (found) return found
    }
    return monthlyOrders[0]
  }, [monthlyOrders, selectedOrderKey])

  const breakdownRows =
    breakdownMode === 'deliveryPlace'
      ? summary.byDeliveryPlace
      : summary.byCategory

  const handleSelectOrder = (key) => {
    setSelectedOrderKey(key)
    if (!isTwoPane) {
      onSelectDetailMobile()
    }
  }

  const primaryContent = (
    <div className="db-pane-stack">
      <div className="db-pane-top">
        <div>
          <h2 className="duo-section-heading">売上集計</h2>
          <p className="db-pane-meta">
            受注確定案件の月次集計
            {estimateState.lastFetchedAt
              ? `・更新 ${estimateState.lastFetchedAt}`
              : ''}
          </p>
        </div>
        <button
          id="btn-refresh-sales"
          type="button"
          className="db-refresh-btn"
          onClick={onRefreshEstimates}
          disabled={estimateState.loading}
        >
          <RefreshIcon size={15} spinning={estimateState.loading} />
          <span>最新を取得</span>
        </button>
      </div>

      {/* 対象月セレクタと取得範囲コントロール */}
      <div className="filter-panel">
        <div className="month-switcher" role="group" aria-label="対象月の切り替え">
          <button
            id="btn-sales-prev-month"
            type="button"
            className="month-step-btn"
            onClick={() => setSelectedMonth(shiftYearMonth(activeMonth, -1))}
            aria-label="前月を表示"
          >
            <ChevronLeftIcon size={18} />
          </button>

          <select
            id="sales-month-select"
            className="month-select"
            aria-label="集計対象月を選択"
            value={activeMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            {!availableMonths.includes(activeMonth) && (
              <option value={activeMonth}>
                {formatYearMonthLabel(activeMonth)}
              </option>
            )}
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatYearMonthLabel(ym)}
              </option>
            ))}
          </select>

          <button
            id="btn-sales-next-month"
            type="button"
            className="month-step-btn"
            onClick={() => setSelectedMonth(shiftYearMonth(activeMonth, 1))}
            aria-label="翌月を表示"
          >
            <ChevronRightIcon size={18} />
          </button>
        </div>

        <div className="sales-scope-row">
          <span className="sales-scope-text">
            {estimateQuery.fetchAll
              ? '集計元：見積履歴（全件）'
              : `集計元：${estimateQuery.startDate.replace(/-/g, '/')} 〜 ${estimateQuery.endDate.replace(/-/g, '/')}`}
          </span>
          {!estimateQuery.fetchAll && (
            <button
              id="btn-sales-fetch-all"
              type="button"
              className="sales-scope-link"
              onClick={onFetchAllEstimates}
              disabled={estimateState.loading}
            >
              全件で集計する
            </button>
          )}
        </div>
      </div>

      {/* ローディング / エラー / ダッシュボード本体 */}
      {estimateState.loading && !estimateState.loaded ? (
        <LoadingState message="売上集計用の見積データを読み込んでいます…" />
      ) : estimateState.error ? (
        <ErrorState
          unconfigured={estimateState.unconfigured}
          envVar={estimateState.envVar}
          message={estimateState.error}
          onRetry={onRefreshEstimates}
          retrying={estimateState.loading}
        />
      ) : (
        <>
          {/* KPI サマリー */}
          <section className="sales-kpi-grid" aria-label="月次売上サマリー">
            <div className="sales-kpi-card sales-kpi-card--hero">
              <span className="sales-kpi-label">
                {formatYearMonthLabel(activeMonth)} 売上合計
              </span>
              <strong className="sales-kpi-value" id="sales-total-value">
                {formatCurrency(summary.totalSales)}
              </strong>
            </div>

            <div className="sales-kpi-card">
              <span className="sales-kpi-label">受注件数</span>
              <strong className="sales-kpi-sub-value" id="sales-count-value">
                {summary.count.toLocaleString('ja-JP')}件
              </strong>
            </div>

            <div className="sales-kpi-card">
              <span className="sales-kpi-label">平均単価</span>
              <strong className="sales-kpi-sub-value" id="sales-avg-value">
                {summary.count > 0 ? formatCurrency(summary.average) : '—'}
              </strong>
            </div>
          </section>

          {/* microCMS任意連携：目標値が取得できた場合のみ静かに併記 */}
          {microCmsTarget.hasTargetForMonth && (
            <section
              className="microcms-target-card"
              aria-label="月次目標と達成率"
            >
              <div className="microcms-target-head">
                <span className="microcms-target-title">月次目標（microCMS連携）</span>
                {achievementRate !== null && (
                  <strong className="microcms-target-rate">
                    達成率 {achievementRate}%
                  </strong>
                )}
              </div>

              <div className="microcms-target-metrics">
                {microCmsTarget.targetAmount !== null && (
                  <div>
                    <span className="microcms-metric-label">目標売上</span>
                    <strong className="microcms-metric-value">
                      {formatCurrency(microCmsTarget.targetAmount)}
                    </strong>
                  </div>
                )}
                {microCmsTarget.targetAmount !== null && (
                  <div>
                    <span className="microcms-metric-label">目標比</span>
                    <strong className="microcms-metric-value">
                      {summary.totalSales - microCmsTarget.targetAmount >= 0 ? '+' : ''}
                      {formatCurrency(summary.totalSales - microCmsTarget.targetAmount)}
                    </strong>
                  </div>
                )}
              </div>

              {achievementRate !== null && (
                <div className="progress-track" aria-hidden="true">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.min(100, Math.max(0, achievementRate))}%` }}
                  />
                </div>
              )}

              {microCmsTarget.note && (
                <p className="microcms-target-note">{microCmsTarget.note}</p>
              )}
            </section>
          )}

          {/* 納入場所別・カテゴリー別内訳 */}
          <section className="breakdown-panel" aria-label="売上内訳">
            <div className="breakdown-header">
              <h3 className="detail-sub-title">内訳</h3>
              <div className="segmented-toggle" role="tablist">
                <button
                  id="btn-breakdown-place"
                  type="button"
                  role="tab"
                  aria-selected={breakdownMode === 'deliveryPlace'}
                  className={`segmented-btn${
                    breakdownMode === 'deliveryPlace' ? ' is-active' : ''
                  }`}
                  onClick={() => setBreakdownMode('deliveryPlace')}
                >
                  納入場所別
                </button>
                <button
                  id="btn-breakdown-category"
                  type="button"
                  role="tab"
                  aria-selected={breakdownMode === 'category'}
                  className={`segmented-btn${
                    breakdownMode === 'category' ? ' is-active' : ''
                  }`}
                  onClick={() => setBreakdownMode('category')}
                >
                  カテゴリー別
                </button>
              </div>
            </div>

            {breakdownRows.length === 0 ? (
              <p className="detail-sub-empty">
                {formatYearMonthLabel(activeMonth)}の受注確定案件はありません。
              </p>
            ) : (
              <ul className="breakdown-list">
                {breakdownRows.map((row) => {
                  const ratio =
                    summary.totalSales > 0
                      ? Math.round((row.amount / summary.totalSales) * 100)
                      : 0
                  return (
                    <li className="breakdown-item" key={row.label}>
                      <div className="breakdown-row-top">
                        <span className="breakdown-label">{row.label}</span>
                        <span className="breakdown-values">
                          <strong>{formatCurrency(row.amount)}</strong>
                          <span className="breakdown-meta">
                            （{row.count}件 / {ratio}%）
                          </span>
                        </span>
                      </div>
                      <div className="breakdown-bar-track" aria-hidden="true">
                        <div
                          className="breakdown-bar-fill"
                          style={{ width: `${Math.max(3, ratio)}%` }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* 対象月の受注案件一覧 */}
          <section className="sales-orders-section" aria-label="対象月の受注案件一覧">
            <div className="detail-sub-header">
              <h3 className="detail-sub-title">
                {formatYearMonthLabel(activeMonth)}の受注案件
              </h3>
              <span className="detail-sub-count">{monthlyOrders.length}件</span>
            </div>

            {monthlyOrders.length === 0 ? (
              <EmptyState
                title={`${formatYearMonthLabel(activeMonth)}の受注案件はありません`}
                description="別の対象月を選択するか、「全件で集計する」で取得期間を広げてください。"
              />
            ) : (
              <div className="duo-item-list" role="list">
                {monthlyOrders.map((order, idx) => {
                  const key = getOrderKey(order, idx)
                  const isSelected =
                    resolvedSelectedOrder &&
                    getOrderKey(resolvedSelectedOrder, -1) === key
                  const amount = getEstimateEffectiveAmount(order)

                  return (
                    <button
                      key={key}
                      id={`sales-order-card-${idx}`}
                      type="button"
                      role="listitem"
                      className={`duo-item-card${
                        isTwoPane && isSelected ? ' is-selected' : ''
                      }`}
                      onClick={() => handleSelectOrder(key)}
                      aria-current={isTwoPane && isSelected ? 'true' : undefined}
                    >
                      <div className="duo-item-card-top">
                        <span className="status-badge status-badge--confirmed">
                          受注確定
                        </span>
                        <span className="duo-item-meta">
                          {formatDateDisplay(order.orderDate || order.date)}
                        </span>
                      </div>
                      <h4 className="duo-item-title">
                        {formatText(order.projectName, '（物件名未設定）')}
                      </h4>
                      <p className="duo-item-summary">
                        {formatText(order.deliveryPlace)}
                        {order.category ? ` ／ ${order.category}` : ''}
                      </p>
                      <div className="card-bottom-row">
                        <span className="card-code-meta">
                          {order.orderNumber
                            ? `受注 ${order.orderNumber}`
                            : `ID ${formatText(order.estimateId)}`}
                        </span>
                        <strong className="card-amount">
                          {formatCurrency(amount)}
                        </strong>
                      </div>
                      <span className="duo-item-chevron" aria-hidden="true">
                        <ChevronRightIcon size={17} />
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* 売上DB GAS（VITE_GAS_SALES_URL）の安全な接続状態チェック（GETのみ） */}
      <section className="sales-check-box" aria-label="売上DB GAS 接続状態チェック">
        <div className="sales-check-head">
          <div>
            <h3 className="sales-check-title">売上DB GAS 接続状態チェック</h3>
            <p className="sales-check-sub">
              VITE_GAS_SALES_URL へ閲覧用 GET のみ実行します（シート生成 POST は実行しません）。
            </p>
          </div>
          <button
            id="btn-sales-gas-check"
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
    </div>
  )

  const detailContent = resolvedSelectedOrder ? (
    <EstimateDetailView estimate={resolvedSelectedOrder} />
  ) : (
    <div className="duo-detail-sheet">
      <EmptyState
        title="受注案件の詳細パネル"
        description={
          estimateState.unconfigured
            ? `環境変数 ${estimateState.envVar} が設定されると受注案件の詳細を表示できます。`
            : `${formatYearMonthLabel(activeMonth)}の受注案件を選択すると、金額・納期・明細の詳細を表示します。`
        }
      />
    </div>
  )

  return {
    primaryContent,
    detailContent,
    backLabel: '売上集計に戻る',
  }
}
