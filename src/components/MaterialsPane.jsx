import { useMemo, useState } from 'react'
import {
  formatCurrency,
  formatNumber,
  formatText,
  parseNumber,
} from '../utils/format.js'
import {
  ChevronRightIcon,
  CloseIcon,
  RefreshIcon,
  SearchIcon,
} from './Icons.jsx'
import MaterialDetailView from './MaterialDetailView.jsx'
import { EmptyState, ErrorState, LoadingState } from './StateViews.jsx'

function getStockStatus(item) {
  const stockNum = parseNumber(item?.['在庫m'])
  if (stockNum === null) return { label: '在庫未登録', variant: 'muted', inStock: false }
  if (stockNum > 0) {
    return {
      label: `在庫あり (${formatNumber(stockNum, 'm')})`,
      variant: 'confirmed',
      inStock: true,
    }
  }
  return { label: '在庫なし (0m)', variant: 'danger', inStock: false }
}

function getMaterialKey(item, fallbackIdx) {
  if (!item || typeof item !== 'object') return `mat-${fallbackIdx}`
  return `${item.rowNumber ?? fallbackIdx}-${item['品番'] || item['品名'] || ''}`
}

/**
 * 材料DBタブ：一覧ペイン（左／外側画面）と全フィールド詳細ペイン（右／外側詳細画面）
 */
export function useMaterialsTabContent({
  state,
  onRefresh,
  isTwoPane,
  onSelectDetailMobile,
}) {
  const [keyword, setKeyword] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all') // 'all' | 'inStock' | 'outOfStock'
  const [selectedKey, setSelectedKey] = useState(null)

  const items = useMemo(
    () => (Array.isArray(state.data) ? state.data : []),
    [state.data],
  )

  // データから材料区分チップ一覧を自動抽出
  const categories = useMemo(() => {
    const set = new Set()
    for (const item of items) {
      const cat = String(item?.['材料区分'] ?? '').trim()
      if (cat) set.add(cat)
    }
    return Array.from(set)
  }, [items])

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return items.filter((item) => {
      if (!item || typeof item !== 'object') return false
      if (categoryFilter !== 'all' && String(item['材料区分'] ?? '').trim() !== categoryFilter) {
        return false
      }
      if (stockFilter !== 'all') {
        const stock = getStockStatus(item)
        if (stockFilter === 'inStock' && !stock.inStock) return false
        if (stockFilter === 'outOfStock' && stock.inStock) return false
      }
      if (!q) return true

      const target = [
        item['品番'],
        item['品名'],
        item['用途'],
        item['材料区分'],
        item['備考'],
        item['耐候性'],
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return target.includes(q)
    })
  }, [items, keyword, categoryFilter, stockFilter])

  const resolvedSelected = useMemo(() => {
    if (filteredItems.length === 0) return null
    if (selectedKey) {
      const found = filteredItems.find(
        (item, idx) => getMaterialKey(item, idx) === selectedKey,
      )
      if (found) return found
    }
    return filteredItems[0]
  }, [filteredItems, selectedKey])

  const handleCardSelect = (key) => {
    setSelectedKey(key)
    if (!isTwoPane) {
      onSelectDetailMobile()
    }
  }

  const primaryContent = (
    <div className="db-pane-stack">
      <div className="db-pane-top">
        <div>
          <h2 className="duo-section-heading">材料DB</h2>
          <p className="db-pane-meta">
            登録材料の単価・サイズ・在庫確認
            {state.lastFetchedAt ? `・更新 ${state.lastFetchedAt}` : ''}
          </p>
        </div>
        <button
          id="btn-refresh-materials"
          type="button"
          className="db-refresh-btn"
          onClick={onRefresh}
          disabled={state.loading}
        >
          <RefreshIcon size={15} spinning={state.loading} />
          <span>最新を取得</span>
        </button>
      </div>

      {/* 検索・材料区分・在庫フィルタ */}
      <div className="filter-panel">
        <div className="search-input-wrap">
          <span className="search-input-icon" aria-hidden="true">
            <SearchIcon size={16} />
          </span>
          <input
            id="material-search-input"
            type="search"
            className="search-input"
            placeholder="品番・品名・用途で検索"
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

        {/* 材料区分チップ */}
        <div className="chip-row chip-row--scroll" role="group" aria-label="材料区分で絞り込み">
          <button
            id="material-category-all"
            type="button"
            className={`filter-chip${categoryFilter === 'all' ? ' is-active' : ''}`}
            onClick={() => setCategoryFilter('all')}
          >
            すべての区分
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`filter-chip${categoryFilter === cat ? ' is-active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* 在庫有無フィルタ */}
        <div className="chip-row" role="group" aria-label="在庫状況で絞り込み">
          {[
            { id: 'all', label: '在庫：すべて' },
            { id: 'inStock', label: '在庫ありのみ' },
            { id: 'outOfStock', label: '在庫なし・未登録' },
          ].map((opt) => (
            <button
              key={opt.id}
              id={`material-stock-${opt.id}`}
              type="button"
              className={`filter-chip${stockFilter === opt.id ? ' is-active' : ''}`}
              onClick={() => setStockFilter(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {state.loading && !state.loaded ? (
        <LoadingState message="材料DBを読み込んでいます…" />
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
          title="該当する材料が見つかりません"
          description="キーワードや材料区分・在庫条件を変更してお試しください。"
          actionLabel={
            keyword || categoryFilter !== 'all' || stockFilter !== 'all'
              ? '条件をリセット'
              : undefined
          }
          onAction={
            keyword || categoryFilter !== 'all' || stockFilter !== 'all'
              ? () => {
                  setKeyword('')
                  setCategoryFilter('all')
                  setStockFilter('all')
                }
              : undefined
          }
        />
      ) : (
        <div className="duo-item-list" role="list" aria-label="材料一覧">
          <p className="list-count-caption">
            {filteredItems.length}件を表示（全{items.length}件中）
          </p>
          {filteredItems.map((item, idx) => {
            const key = getMaterialKey(item, idx)
            const isSelected =
              resolvedSelected && getMaterialKey(resolvedSelected, -1) === key
            const stock = getStockStatus(item)

            return (
              <button
                key={key}
                id={`material-card-${idx}`}
                type="button"
                role="listitem"
                className={`duo-item-card${isTwoPane && isSelected ? ' is-selected' : ''}`}
                onClick={() => handleCardSelect(key)}
                aria-current={isTwoPane && isSelected ? 'true' : undefined}
              >
                <div className="duo-item-card-top">
                  <span className="duo-item-tag">
                    {formatText(item['材料区分'], '未分類')}
                  </span>
                  <span className={`status-badge status-badge--${stock.variant}`}>
                    {stock.label}
                  </span>
                </div>

                <h3 className="duo-item-title">
                  {formatText(item['品名'], '（品名未設定）')}
                </h3>
                <p className="duo-item-summary">
                  品番：{formatText(item['品番'])}
                  {item['用途'] ? ` ／ ${item['用途']}` : ''}
                </p>

                <div className="card-bottom-row">
                  <span className="card-code-meta">
                    仕入単価m：{formatCurrency(item['仕入れ単価m'])}
                  </span>
                  <strong className="card-amount">
                    販売 {formatCurrency(item['販売単価'])}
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
    </div>
  )

  const detailContent = resolvedSelected ? (
    <MaterialDetailView material={resolvedSelected} />
  ) : (
    <div className="duo-detail-sheet">
      <EmptyState
        title="材料を選択してください"
        description={
          state.unconfigured
            ? `環境変数 ${state.envVar} が設定されると材料詳細を表示できます。`
            : '左の一覧から材料をタップすると、全フィールド（サイズ・仕入/販売単価・在庫金額・備考）を表示します。'
        }
      />
    </div>
  )

  return {
    primaryContent,
    detailContent,
    backLabel: '材料一覧に戻る',
  }
}
