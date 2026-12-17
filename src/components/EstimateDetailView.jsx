import {
  getEstimateOriginLabel,
  isEstimateEditable,
  isMobileEstimateId,
} from '../utils/estimateCalc.js'
import {
  formatCurrency,
  formatDateDisplay,
  formatNumber,
  formatText,
  getEstimateEffectiveAmount,
  normalizeDetailArray,
  parseNumber,
} from '../utils/format.js'
import { EditIcon } from './Icons.jsx'

// 明細配列内の一般的なキー名を分かりやすい日本語ラベルへマッピング
const ITEM_KEY_LABELS = {
  name: '名称',
  title: '名称',
  itemName: '品名',
  signName: 'サイン名',
  mode: '製作モード',
  withCut: 'カッティング加工',
  mediaName: 'メディア',
  selectedMediaPrice: 'メディア単価',
  lamiName: 'ラミネート',
  selectedLamiPrice: 'ラミ単価',
  cuttingName: 'カッティングシート',
  selectedCuttingPrice: 'カッティング単価',
  retackName: 'リタックシート',
  selectedRetackPrice: 'リタック単価',
  glassFilmName: 'ガラスフィルム',
  selectedGlassFilmPrice: 'フィルム単価',
  productionTypeName: '印刷方式',
  productionType: '印刷単価',
  materialRate: '材料掛け率',
  cutCostRate: 'シートカット単価',
  cuttingProcessRate: 'カッティング加工単価',
  profitAdjustRate: 'IJ利益調整費',
  cuttingProfitAdjustRate: 'カット利益調整費',
  meters: '使用数量(m)',
  calculatedTotal: '計算額',
  adjustedTotal: '調整額',
  isOrdered: '受注対象',
  type: '種別',
  spec: '仕様',
  material: '材料',
  size: 'サイズ',
  width: '幅',
  height: '高さ',
  w: '幅',
  h: '高さ',
  quantity: '数量',
  qty: '数量',
  count: '数量',
  unit: '単位',
  unitPrice: '単価',
  rate: '掛け率',
  adjustedUnitPrice: '調整単価',
  finalUnitPrice: '適用単価',
  price: '金額',
  amount: '金額',
  subtotal: '小計',
  total: '合計',
  cost: '金額',
  note: '備考',
  memo: '備考',
  remarks: '備考',
  description: '内容',
}

const CURRENCY_KEY_PATTERN = /(price|amount|total|subtotal|cost|fee|金額|単価|合計|小計)/i

function formatDetailFieldValue(key, rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return '—'
  if (typeof rawValue === 'boolean') return rawValue ? 'あり' : 'なし'
  if (typeof rawValue === 'object') {
    try {
      return JSON.stringify(rawValue)
    } catch {
      return '—'
    }
  }
  if (CURRENCY_KEY_PATTERN.test(key)) {
    const num = parseNumber(rawValue)
    if (num !== null) return formatCurrency(num)
  }
  if (typeof rawValue === 'number') {
    return formatNumber(rawValue)
  }
  return String(rawValue).trim() || '—'
}

/**
 * signs / options / transports の各明細配列を防御的に表示するサブコンポーネント
 */
function DetailArraySection({ title, rawArray, emptyText = '登録なし' }) {
  const items = normalizeDetailArray(rawArray)

  return (
    <section className="detail-sub-section" aria-label={title}>
      <div className="detail-sub-header">
        <h3 className="detail-sub-title">{title}</h3>
        <span className="detail-sub-count">{items.length}件</span>
      </div>

      {items.length === 0 ? (
        <p className="detail-sub-empty">{emptyText}</p>
      ) : (
        <div className="detail-array-list">
          {items.map((entry, index) => {
            if (typeof entry !== 'object' || entry === null) {
              return (
                <div className="detail-array-card" key={`${title}-${index}`}>
                  <div className="detail-array-card-head">
                    <span className="detail-array-index">#{index + 1}</span>
                    <span className="detail-array-title">{formatText(entry)}</span>
                  </div>
                </div>
              )
            }

            const entries = Object.entries(entry).filter(
              ([, v]) => v !== null && v !== undefined && String(v).trim() !== '',
            )
            const heading =
              entry.name ||
              entry.title ||
              entry.signName ||
              entry.itemName ||
              entry.type ||
              entry.description ||
              `明細 #${index + 1}`

            const amountVal =
              entry.subtotal ?? entry.total ?? entry.amount ?? entry.price ?? entry.cost
            const formattedAmount =
              amountVal !== undefined && parseNumber(amountVal) !== null
                ? formatCurrency(amountVal)
                : null

            return (
              <div className="detail-array-card" key={`${title}-${index}`}>
                <div className="detail-array-card-head">
                  <div className="detail-array-head-left">
                    <span className="detail-array-index">#{index + 1}</span>
                    <span className="detail-array-title">{formatText(heading)}</span>
                  </div>
                  {formattedAmount && (
                    <span className="detail-array-amount">{formattedAmount}</span>
                  )}
                </div>

                {entries.length > 0 && (
                  <dl className="detail-array-grid">
                    {entries.map(([key, value]) => (
                      <div className="detail-array-kv" key={key}>
                        <dt>{ITEM_KEY_LABELS[key] || key}</dt>
                        <dd>{formatDetailFieldValue(key, value)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

/**
 * 見積履歴・売上集計の双方で利用する見積詳細パネル
 * - onEditEstimate が渡され、かつ status === "見積中"（受注番号・書出月なし）の場合のみ編集ボタンを表示
 * - それ以外（受注確定・書出済など）は完全閲覧専用
 */
export default function EstimateDetailView({ estimate, onEditEstimate }) {
  if (!estimate) return null

  const isConfirmed = estimate.status === '受注確定'
  const editable = Boolean(onEditEstimate) && isEstimateEditable(estimate)
  const isMobileOrigin = isMobileEstimateId(estimate.estimateId)
  const originLabel = getEstimateOriginLabel(estimate.estimateId)
  const effectiveAmount = getEstimateEffectiveAmount(estimate)
  const orderTotalNum = parseNumber(estimate.orderGrandTotal)
  const grandTotalNum = parseNumber(estimate.grandTotal ?? estimate.projectGrandTotal)

  const basicRows = [
    { label: '見積ID', value: formatText(estimate.estimateId) },
    { label: '登録元', value: originLabel },
    { label: '受注番号', value: formatText(estimate.orderNumber) },
    { label: 'ステータス', value: formatText(estimate.status) },
    { label: '納入場所（お客様）', value: formatText(estimate.deliveryPlace) },
    { label: '顧客コード', value: formatText(estimate.customerCode) },
    { label: 'カテゴリー', value: formatText(estimate.category) },
    { label: '製品コード', value: formatText(estimate.productCode) },
    { label: '見積日', value: formatDateDisplay(estimate.date) },
    { label: '受注日', value: formatDateDisplay(estimate.orderDate) },
    { label: '納期', value: formatDateDisplay(estimate.deliveryDate) },
    { label: '書出月', value: formatText(estimate.exportMonth) },
    { label: '最終更新', value: formatDateDisplay(estimate.updatedAt) },
  ]

  return (
    <article className="duo-detail-sheet" key={estimate.estimateId || estimate.projectName}>
      <header className="duo-detail-header">
        <div className="duo-detail-meta-row">
          <div className="detail-badge-group">
            <span
              className={`status-badge ${
                isConfirmed ? 'status-badge--confirmed' : 'status-badge--pending'
              }`}
            >
              {formatText(estimate.status, 'ステータス未設定')}
            </span>
            <span
              className={`origin-badge ${
                isMobileOrigin ? 'origin-badge--mobile' : 'origin-badge--pc'
              }`}
            >
              {originLabel}
            </span>
          </div>
          <span className="duo-detail-code">
            ID: {formatText(estimate.estimateId)}
          </span>
        </div>

        <h2 className="duo-detail-title">
          {formatText(estimate.projectName, '（物件名未設定）')}
        </h2>
        <p className="duo-detail-lead">
          納入場所：{formatText(estimate.deliveryPlace)}
        </p>

        {/* 「見積中」案件のみ編集ボタンを表示（受注確定・書出済は完全閲覧専用） */}
        {editable ? (
          <div className="detail-action-row">
            <button
              id="btn-edit-estimate"
              type="button"
              className="detail-edit-btn"
              onClick={() => onEditEstimate(estimate)}
            >
              <EditIcon size={16} />
              <span>この見積を編集</span>
            </button>
          </div>
        ) : (
          onEditEstimate && (
            <p className="detail-readonly-note">
              閲覧専用（「見積中」以外の案件・受注番号/書出月設定済みの案件は編集できません）
            </p>
          )
        )}

        {/* 金額ハイライト */}
        <div className="amount-highlight-grid">
          <div className="amount-highlight-card amount-highlight-card--primary">
            <span className="amount-highlight-label">
              {orderTotalNum !== null && orderTotalNum > 0 ? '受注金額' : '見積金額'}
            </span>
            <strong className="amount-highlight-value">
              {formatCurrency(effectiveAmount)}
            </strong>
          </div>
          <div className="amount-highlight-card">
            <span className="amount-highlight-label">見積合計（grandTotal）</span>
            <strong className="amount-highlight-sub">
              {grandTotalNum !== null ? formatCurrency(grandTotalNum) : '—'}
            </strong>
          </div>
          <div className="amount-highlight-card">
            <span className="amount-highlight-label">受注合計（orderGrandTotal）</span>
            <strong className="amount-highlight-sub">
              {orderTotalNum !== null && orderTotalNum > 0
                ? formatCurrency(orderTotalNum)
                : '—'}
            </strong>
          </div>
        </div>
      </header>

      {/* 基本情報テーブル */}
      <section className="duo-detail-specs" aria-label="案件基本情報">
        <h3 className="detail-sub-title detail-sub-title--standalone">案件情報</h3>
        <dl className="duo-spec-list">
          {basicRows.map((row) => (
            <div className="duo-spec-row" key={row.label}>
              <dt className="duo-spec-label">{row.label}</dt>
              <dd className="duo-spec-value">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 明細配列（signs / options / transports）の安全な展開表示 */}
      <DetailArraySection title="サイン明細（signs）" rawArray={estimate.signs} />
      <DetailArraySection title="オプション明細（options）" rawArray={estimate.options} />
      <DetailArraySection title="運搬・諸経費（transports）" rawArray={estimate.transports} />
    </article>
  )
}
