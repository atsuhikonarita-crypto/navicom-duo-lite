import {
  formatCurrency,
  formatDateDisplay,
  formatNumber,
  formatText,
  parseNumber,
} from '../utils/format.js'

// 仕様で定義された材料DB全18フィールドの表示順とフォーマット種別
const MATERIAL_FIELDS = [
  { key: 'rowNumber', label: '行番号', type: 'number' },
  { key: '材料区分', label: '材料区分', type: 'text' },
  { key: '品番', label: '品番', type: 'text' },
  { key: '品名', label: '品名', type: 'text' },
  { key: '用途', label: '用途', type: 'text' },
  { key: '耐候性', label: '耐候性', type: 'text' },
  { key: '使用頻度', label: '使用頻度', type: 'text' },
  { key: '厚み', label: '厚み', type: 'text' },
  { key: '幅', label: '幅', type: 'text' },
  { key: '長さ', label: '長さ', type: 'text' },
  { key: '仕入れ金額', label: '仕入れ金額', type: 'currency' },
  { key: '仕入れ金額(税込)', label: '仕入れ金額（税込）', type: 'currency' },
  { key: '仕入れ単価m', label: '仕入れ単価 / m', type: 'currency' },
  { key: '販売単価', label: '販売単価', type: 'currency' },
  { key: '価格更新', label: '価格更新日', type: 'date' },
  { key: '在庫m', label: '在庫（m）', type: 'meter' },
  { key: '在庫金額', label: '在庫金額', type: 'currency' },
  { key: '備考', label: '備考', type: 'text' },
]

const KNOWN_MATERIAL_KEYS = new Set(MATERIAL_FIELDS.map((f) => f.key))

function formatMaterialField(value, type) {
  if (type === 'currency') return formatCurrency(value)
  if (type === 'meter') return formatNumber(value, 'm')
  if (type === 'number') return formatNumber(value)
  if (type === 'date') return formatDateDisplay(value)
  return formatText(value)
}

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

/**
 * 材料DBの全フィールド詳細表示コンポーネント
 */
export default function MaterialDetailView({ material }) {
  if (!material) return null
  const stock = getStockStatus(material)

  // 想定外の追加列がスプレッドシートにある場合も落とさず表示
  const extraEntries = Object.entries(material).filter(
    ([key, value]) =>
      !KNOWN_MATERIAL_KEYS.has(key) &&
      value !== null &&
      value !== undefined &&
      String(value).trim() !== '',
  )

  return (
    <article
      className="duo-detail-sheet"
      key={`${material.rowNumber}-${material['品番']}`}
    >
      <header className="duo-detail-header">
        <div className="duo-detail-meta-row">
          <span className="duo-item-tag">
            {formatText(material['材料区分'], '未分類')}
          </span>
          <span className={`status-badge status-badge--${stock.variant}`}>
            {stock.label}
          </span>
        </div>

        <h2 className="duo-detail-title">
          {formatText(material['品名'], '（品名未設定）')}
        </h2>
        <p className="duo-detail-lead">
          品番：{formatText(material['品番'])} ／ 用途：{formatText(material['用途'])}
        </p>

        {/* 単価・在庫ハイライト */}
        <div className="amount-highlight-grid">
          <div className="amount-highlight-card amount-highlight-card--primary">
            <span className="amount-highlight-label">販売単価</span>
            <strong className="amount-highlight-value">
              {formatCurrency(material['販売単価'])}
            </strong>
          </div>
          <div className="amount-highlight-card">
            <span className="amount-highlight-label">仕入れ単価 / m</span>
            <strong className="amount-highlight-sub">
              {formatCurrency(material['仕入れ単価m'])}
            </strong>
          </div>
          <div className="amount-highlight-card">
            <span className="amount-highlight-label">在庫金額</span>
            <strong className="amount-highlight-sub">
              {formatCurrency(material['在庫金額'])}
            </strong>
          </div>
        </div>
      </header>

      <section className="duo-detail-specs" aria-label="材料詳細フィールド一覧">
        <h3 className="detail-sub-title detail-sub-title--standalone">全フィールド情報</h3>
        <dl className="duo-spec-list">
          {MATERIAL_FIELDS.map((field) => (
            <div className="duo-spec-row" key={field.key}>
              <dt className="duo-spec-label">{field.label}</dt>
              <dd className="duo-spec-value">
                {formatMaterialField(material[field.key], field.type)}
              </dd>
            </div>
          ))}
          {extraEntries.map(([key, value]) => (
            <div className="duo-spec-row" key={key}>
              <dt className="duo-spec-label">{key}</dt>
              <dd className="duo-spec-value">{formatText(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </article>
  )
}
