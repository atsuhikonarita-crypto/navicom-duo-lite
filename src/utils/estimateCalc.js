/**
 * PC版（navicom-estimate-var2）互換 見積計算・登録元識別・安全ガードレール・LINEテキスト生成ユーティリティ
 */

import {
  formatCurrency,
  normalizeDetailArray,
  parseNumber,
} from './format.js'

// PC版互換の計算定数
export const CUT_COST_RATE = 300
export const CUTTING_ADD_RATE = 1000
export const PROFIT_ADJUST_RATE = 1000
export const ADMIN_FEE_RATE = 0.2
export const DEFAULT_SUB_MATERIAL_RATE = 1.2
export const DEFAULT_OPTION_RATE = 1.2
export const DEFAULT_TRANSPORT_RATE = 1.0
export const CONSUMPTION_TAX_RATE = 0.1

// 得意先コード選択肢（PC版互換）
export const CUSTOMER_CODE_OPTIONS = [
  { code: 'N1999', label: 'N1999（新規・その他）' },
  { code: 'A1020', label: 'A1020（愛知トヨタ）' },
  { code: 'N1025', label: 'N1025（NaritaMFG.,Inc）' },
]

// インクジェット印刷方式
export const PRODUCTION_TYPE_OPTIONS = [
  { value: 800, label: '通常印刷（800円/m）' },
  { value: 1600, label: '電飾用印刷（1,600円/m）' },
]

let uidCounter = 0

export function createRowId(prefix = 'row') {
  uidCounter += 1
  return `${prefix}-${Date.now()}-${uidCounter}`
}

/**
 * スマホ版新規見積の estimateId を発番（DB列追加なしで登録元を識別）
 */
export function createMobileEstimateId() {
  return `EST-M-${Date.now()}`
}

/**
 * estimateId からスマホ版登録かどうかを自動判定
 */
export function isMobileEstimateId(estimateId) {
  return String(estimateId ?? '').trim().startsWith('EST-M-')
}

/**
 * 登録元ラベル（スマホ版 / PC版）を返す
 */
export function getEstimateOriginLabel(estimateId) {
  return isMobileEstimateId(estimateId) ? 'スマホ版' : 'PC版'
}

/**
 * 既存見積レコードがスマホ版から編集可能かどうかを厳格判定
 * - status === "見積中" のみ編集可
 * - orderNumber（受注番号）や exportMonth（書出月）が設定済みなら完全閲覧専用としてブロック
 */
export function isEstimateEditable(estimate) {
  if (!estimate || typeof estimate !== 'object') return false
  if (estimate.status !== '見積中') return false
  if (String(estimate.orderNumber ?? '').trim() !== '') return false
  if (String(estimate.exportMonth ?? '').trim() !== '') return false
  return true
}

/**
 * 空の副資材行を生成
 */
export function createEmptySubMaterial() {
  return {
    id: createRowId('sub'),
    name: '',
    unitPrice: '',
    quantity: 1,
    rate: DEFAULT_SUB_MATERIAL_RATE,
  }
}

/**
 * 空のサイン明細行を生成
 */
export function createEmptySign() {
  return {
    id: createRowId('sign'),
    name: '',
    mode: 'inkjet', // 'inkjet' | 'cutting'
    mediaId: '',
    mediaName: '',
    mediaPrice: 0,
    mediaWidth: 0,
    lamiId: '',
    lamiName: '',
    lamiPrice: 0,
    lamiWidth: 0,
    cuttingId: '',
    cuttingName: '',
    cuttingPrice: 0,
    cuttingWidth: 0,
    retackId: '',
    retackName: '',
    retackPrice: 0,
    retackWidth: 0,
    productionType: 800,
    withCut: false,
    meters: '',
    subMaterials: [],
    adjustedTotal: '',
    isOrdered: true,
  }
}

/**
 * 空のオプション・運搬費行を生成
 */
export function createEmptyLineItem(defaultRate = DEFAULT_OPTION_RATE) {
  return {
    id: createRowId('item'),
    name: '',
    unitPrice: '',
    quantity: 1,
    rate: defaultRate,
    adjustedUnitPrice: '',
    isOrdered: true,
  }
}

/**
 * 新規見積用の初期ドラフトを生成
 */
export function createEmptyEstimateDraft() {
  return {
    estimateId: createMobileEstimateId(),
    isNew: true,
    projectName: '',
    customerCode: 'N1999',
    deliveryPlace: '',
    signs: [createEmptySign()],
    options: [],
    transports: [],
    status: '見積中',
  }
}

/**
 * サイン1件の計算（PC版完全互換）
 */
export function calculateSign(sign) {
  const mode = sign?.mode === 'cutting' ? 'cutting' : 'inkjet'
  const withCut = Boolean(sign?.withCut)
  const m = Math.max(0, parseNumber(sign?.meters) ?? 0)

  const mediaPrice = parseNumber(sign?.mediaPrice) ?? 0
  const lamiPrice = parseNumber(sign?.lamiPrice) ?? 0
  const cuttingPrice = parseNumber(sign?.cuttingPrice) ?? 0
  const retackPrice = parseNumber(sign?.retackPrice) ?? 0
  const productionType = parseNumber(sign?.productionType) ?? 800

  const subMaterials = Array.isArray(sign?.subMaterials) ? sign.subMaterials : []
  const subMaterialsTotal = subMaterials.reduce((sum, sm) => {
    const unitPrice = parseNumber(sm?.unitPrice) ?? 0
    const quantity = parseNumber(sm?.quantity) ?? 0
    const rate =
      sm?.rate !== '' && sm?.rate !== undefined && sm?.rate !== null
        ? parseNumber(sm.rate) ?? DEFAULT_SUB_MATERIAL_RATE
        : DEFAULT_SUB_MATERIAL_RATE
    return sum + unitPrice * quantity * rate
  }, 0)

  let materialCost = 0
  let productionCost = 0
  let cutCost = 0
  let profitAdjust = 0
  let baseTotal = 0
  let adminFee = 0
  let minPrice = 0
  let calculatedTotal = 0

  if (m > 0 || subMaterialsTotal > 0) {
    if (mode === 'inkjet') {
      materialCost = (mediaPrice + lamiPrice + (withCut ? retackPrice : 0)) * m
      productionCost = productionType * m
      cutCost = (CUT_COST_RATE + (withCut ? CUTTING_ADD_RATE : 0)) * m
      profitAdjust = withCut ? 0 : PROFIT_ADJUST_RATE * m
    } else {
      materialCost = (cuttingPrice + retackPrice) * m
      productionCost = 0
      cutCost = (CUT_COST_RATE + CUTTING_ADD_RATE) * m
      profitAdjust = 0
    }

    baseTotal = materialCost + productionCost + cutCost + subMaterialsTotal
    adminFee = baseTotal * ADMIN_FEE_RATE
    minPrice = baseTotal + adminFee
    calculatedTotal = Math.ceil((minPrice + profitAdjust) / 1000) * 1000
  }

  const hasAdjusted =
    sign?.adjustedTotal !== undefined &&
    sign?.adjustedTotal !== null &&
    String(sign.adjustedTotal).trim() !== ''
  const adjustedNum = hasAdjusted ? parseNumber(sign.adjustedTotal) : null
  const total = adjustedNum !== null ? adjustedNum : calculatedTotal

  const isBelowCost = total < minPrice

  return {
    calculatedTotal,
    total,
    isBelowCost,
    calcResult: {
      materialCost,
      productionCost,
      cutCost,
      subMaterialsTotal,
      adminFee,
      profitAdjust,
      minPrice,
    },
  }
}

/**
 * オプション・運搬費1行の計算（単価調整方式・PC版完全互換）
 */
export function calculateLineItem(item, defaultRate = DEFAULT_OPTION_RATE) {
  const unitPrice = parseNumber(item?.unitPrice) ?? 0
  const quantity = parseNumber(item?.quantity) ?? 0
  const rate =
    item?.rate !== '' && item?.rate !== undefined && item?.rate !== null
      ? parseNumber(item.rate) ?? defaultRate
      : defaultRate

  const calculatedUnitPrice = Math.round(unitPrice * rate)
  const hasAdjusted =
    item?.adjustedUnitPrice !== undefined &&
    item?.adjustedUnitPrice !== null &&
    String(item.adjustedUnitPrice).trim() !== ''
  const adjustedNum = hasAdjusted ? parseNumber(item.adjustedUnitPrice) : null
  const finalUnitPrice = adjustedNum !== null ? adjustedNum : calculatedUnitPrice

  const isBelowCost = finalUnitPrice < unitPrice
  const subtotal = finalUnitPrice * quantity
  const rawCost = unitPrice * quantity

  return {
    unitPrice,
    quantity,
    rate,
    calculatedUnitPrice,
    finalUnitPrice,
    subtotal,
    rawCost,
    isBelowCost,
  }
}

/**
 * 見積ドラフト全体の集計（見積総合計・受注予定額・原価割れ判定・製品区分）
 */
export function calculateEstimateTotals(draft) {
  const signs = Array.isArray(draft?.signs) ? draft.signs : []
  const options = Array.isArray(draft?.options) ? draft.options : []
  const transports = Array.isArray(draft?.transports) ? draft.transports : []

  const signResults = signs.map((sign) => ({
    sign,
    ...calculateSign(sign),
  }))

  const optionResults = options.map((opt) => ({
    item: opt,
    ...calculateLineItem(opt, DEFAULT_OPTION_RATE),
  }))

  const transportResults = transports.map((tr) => ({
    item: tr,
    ...calculateLineItem(tr, DEFAULT_TRANSPORT_RATE),
  }))

  const signsProjectTotal = signResults.reduce((sum, r) => sum + r.total, 0)
  const optionsProjectTotal = optionResults.reduce((sum, r) => sum + r.subtotal, 0)
  const transportsProjectTotal = transportResults.reduce((sum, r) => sum + r.subtotal, 0)

  const signsOrderTotal = signResults.reduce(
    (sum, r) => (r.sign.isOrdered !== false ? sum + r.total : sum),
    0,
  )
  const optionsOrderTotal = optionResults.reduce(
    (sum, r) => (r.item.isOrdered !== false ? sum + r.subtotal : sum),
    0,
  )
  const transportsOrderTotal = transportResults.reduce(
    (sum, r) => (r.item.isOrdered !== false ? sum + r.subtotal : sum),
    0,
  )

  const projectGrandTotal =
    signsProjectTotal + optionsProjectTotal + transportsProjectTotal
  const orderGrandTotal =
    signsOrderTotal + optionsOrderTotal + transportsOrderTotal

  const hasBelowCost =
    signResults.some((r) => r.isBelowCost) ||
    optionResults.some((r) => r.isBelowCost) ||
    transportResults.some((r) => r.isBelowCost)

  const productCategory =
    signs.length > 0 && signs.every((s) => s.mode === 'cutting')
      ? 'CUTTING'
      : 'IJ'

  return {
    signResults,
    optionResults,
    transportResults,
    signsProjectTotal,
    optionsProjectTotal,
    transportsProjectTotal,
    signsOrderTotal,
    optionsOrderTotal,
    transportsOrderTotal,
    projectGrandTotal,
    orderGrandTotal,
    hasBelowCost,
    productCategory,
  }
}

/**
 * LINE送信用テキストをリアルタイム生成（orderGrandTotal 対象の明細のみ）
 */
export function generateLineShareText(draft, totals) {
  const lines = []
  const projectName = String(draft?.projectName || '').trim() || '（物件名未入力）'
  const deliveryPlace = String(draft?.deliveryPlace || '').trim()

  lines.push('【お見積り内容】')
  lines.push(`物件名：${projectName}`)
  if (deliveryPlace) {
    lines.push(`納入先：${deliveryPlace}`)
  }
  lines.push('')

  const orderedSigns = totals.signResults.filter((r) => r.sign.isOrdered !== false)
  const orderedOptions = totals.optionResults.filter((r) => r.item.isOrdered !== false)
  const orderedTransports = totals.transportResults.filter(
    (r) => r.item.isOrdered !== false,
  )

  if (orderedSigns.length > 0) {
    lines.push('■ サイン明細')
    orderedSigns.forEach((r, idx) => {
      const modeLabel =
        r.sign.mode === 'cutting'
          ? 'カッティング'
          : r.sign.withCut
            ? 'インクジェット＋カット'
            : 'インクジェット'
      const title = String(r.sign.name || '').trim() || `サイン${idx + 1}（${modeLabel}）`
      const metersNum = parseNumber(r.sign.meters)
      const meterSuffix = metersNum ? ` / ${metersNum}m` : ''
      lines.push(`・${title}${meterSuffix}：${formatCurrency(r.total)}`)
    })
    lines.push('')
  }

  if (orderedOptions.length > 0) {
    lines.push('■ 外注費・オプション')
    orderedOptions.forEach((r, idx) => {
      const name = String(r.item.name || '').trim() || `オプション${idx + 1}`
      lines.push(
        `・${name}（${formatCurrency(r.finalUnitPrice)} × ${r.quantity}）：${formatCurrency(r.subtotal)}`,
      )
    })
    lines.push('')
  }

  if (orderedTransports.length > 0) {
    lines.push('■ 運搬費')
    orderedTransports.forEach((r, idx) => {
      const name = String(r.item.name || '').trim() || `運搬費${idx + 1}`
      lines.push(
        `・${name}（${formatCurrency(r.finalUnitPrice)} × ${r.quantity}）：${formatCurrency(r.subtotal)}`,
      )
    })
    lines.push('')
  }

  const subtotal = totals.orderGrandTotal
  const tax = Math.floor(subtotal * CONSUMPTION_TAX_RATE)
  const taxIncluded = subtotal + tax

  lines.push('----------------')
  lines.push(`小計（税抜）：${formatCurrency(subtotal)}`)
  lines.push(`消費税（10%）：${formatCurrency(tax)}`)
  lines.push(`合計（税込）：${formatCurrency(taxIncluded)}`)

  return lines.join('\n')
}

/**
 * PC版 doPost 互換の保存ペイロードを構築（ステータスは常に "見積中" 固定）
 */
export function buildSaveEstimatePayload(draft, totals) {
  const signs = totals.signResults.map(({ sign, calculatedTotal, total, calcResult }) => ({
    id: sign.id,
    name: String(sign.name || '').trim(),
    mode: sign.mode === 'cutting' ? 'cutting' : 'inkjet',
    withCut: Boolean(sign.withCut),
    mediaName: String(sign.mediaName || '').trim(),
    lamiName: String(sign.lamiName || '').trim(),
    cuttingName: String(sign.cuttingName || '').trim(),
    retackName: String(sign.retackName || '').trim(),
    mediaPrice: parseNumber(sign.mediaPrice) ?? 0,
    lamiPrice: parseNumber(sign.lamiPrice) ?? 0,
    cuttingPrice: parseNumber(sign.cuttingPrice) ?? 0,
    retackPrice: parseNumber(sign.retackPrice) ?? 0,
    productionType: parseNumber(sign.productionType) ?? 800,
    meters: parseNumber(sign.meters) ?? 0,
    subMaterials: (Array.isArray(sign.subMaterials) ? sign.subMaterials : []).map((sm) => ({
      id: sm.id || createRowId('sub'),
      name: String(sm.name || '').trim(),
      unitPrice: parseNumber(sm.unitPrice) ?? 0,
      quantity: parseNumber(sm.quantity) ?? 0,
      rate:
        sm.rate !== '' && sm.rate !== undefined && sm.rate !== null
          ? parseNumber(sm.rate) ?? DEFAULT_SUB_MATERIAL_RATE
          : DEFAULT_SUB_MATERIAL_RATE,
    })),
    adjustedTotal:
      sign.adjustedTotal !== '' &&
      sign.adjustedTotal !== undefined &&
      sign.adjustedTotal !== null
        ? parseNumber(sign.adjustedTotal) ?? ''
        : '',
    isOrdered: sign.isOrdered !== false,
    calculatedTotal,
    total,
    calcResult,
  }))

  const options = totals.optionResults.map(
    ({ item, unitPrice, quantity, rate, calculatedUnitPrice, finalUnitPrice, subtotal, rawCost }) => ({
      id: item.id,
      name: String(item.name || '').trim(),
      unitPrice,
      quantity,
      rate,
      adjustedUnitPrice:
        item.adjustedUnitPrice !== '' &&
        item.adjustedUnitPrice !== undefined &&
        item.adjustedUnitPrice !== null
          ? parseNumber(item.adjustedUnitPrice) ?? ''
          : '',
      calculatedUnitPrice,
      finalUnitPrice,
      subtotal,
      rawCost,
      isOrdered: item.isOrdered !== false,
    }),
  )

  const transports = totals.transportResults.map(
    ({ item, unitPrice, quantity, rate, calculatedUnitPrice, finalUnitPrice, subtotal, rawCost }) => ({
      id: item.id,
      name: String(item.name || '').trim(),
      unitPrice,
      quantity,
      rate,
      adjustedUnitPrice:
        item.adjustedUnitPrice !== '' &&
        item.adjustedUnitPrice !== undefined &&
        item.adjustedUnitPrice !== null
          ? parseNumber(item.adjustedUnitPrice) ?? ''
          : '',
      calculatedUnitPrice,
      finalUnitPrice,
      subtotal,
      rawCost,
      isOrdered: item.isOrdered !== false,
    }),
  )

  return {
    estimateId: String(draft.estimateId || '').trim() || createMobileEstimateId(),
    projectName: String(draft.projectName || '').trim(),
    customerCode: String(draft.customerCode || '').trim() || 'N1999',
    deliveryPlace: String(draft.deliveryPlace || '').trim(),
    projectGrandTotal: totals.projectGrandTotal,
    orderGrandTotal: totals.orderGrandTotal,
    signs,
    options,
    transports,
    // 安全ガードレール：スマホ版から保存できるステータスは常に "見積中" 固定
    status: '見積中',
    productCategory: totals.productCategory,
  }
}

/**
 * 既存の見積履歴レコード（PC版・スマホ版）をエディタ用ドラフトへ安全に復元
 * 元の estimateId はそのまま維持し、欠損フィールドも防御的に補完する
 */
export function normalizeEstimateToDraft(estimate) {
  const rawSigns = normalizeDetailArray(estimate?.signs)
  const rawOptions = normalizeDetailArray(estimate?.options)
  const rawTransports = normalizeDetailArray(estimate?.transports)

  const signs = rawSigns
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, idx) => {
      const mode = entry.mode === 'cutting' ? 'cutting' : 'inkjet'
      const subMaterials = normalizeDetailArray(entry.subMaterials)
        .filter((sm) => sm && typeof sm === 'object')
        .map((sm, smIdx) => ({
          id: sm.id || createRowId(`sub-${idx}-${smIdx}`),
          name: String(sm.name || sm.itemName || '').trim(),
          unitPrice:
            sm.unitPrice !== undefined && sm.unitPrice !== null ? sm.unitPrice : '',
          quantity:
            sm.quantity !== undefined && sm.quantity !== null ? sm.quantity : 1,
          rate:
            sm.rate !== undefined && sm.rate !== null && sm.rate !== ''
              ? sm.rate
              : DEFAULT_SUB_MATERIAL_RATE,
        }))

      const rawMediaPrice =
        parseNumber(entry.mediaPrice ?? entry.selectedMediaPrice) ?? 0
      const rawLamiPrice =
        parseNumber(entry.lamiPrice ?? entry.selectedLamiPrice) ?? 0
      const rawCuttingPrice =
        parseNumber(entry.cuttingPrice ?? entry.selectedCuttingPrice) ?? 0
      const rawRetackPrice =
        parseNumber(entry.retackPrice ?? entry.selectedRetackPrice) ?? 0

      return {
        id: entry.id || createRowId(`sign-${idx}`),
        name: String(entry.name || entry.title || entry.signName || '').trim(),
        mode,
        mediaId: '',
        mediaName: String(entry.mediaName || '').trim(),
        mediaPrice: rawMediaPrice,
        mediaWidth: parseNumber(entry.mediaWidth) ?? 0,
        lamiId: '',
        lamiName: String(entry.lamiName || '').trim(),
        lamiPrice: rawLamiPrice,
        lamiWidth: parseNumber(entry.lamiWidth) ?? 0,
        cuttingId: '',
        cuttingName: String(entry.cuttingName || '').trim(),
        cuttingPrice: rawCuttingPrice,
        cuttingWidth: parseNumber(entry.cuttingWidth) ?? 0,
        retackId: '',
        retackName: String(entry.retackName || '').trim(),
        retackPrice: rawRetackPrice,
        retackWidth: parseNumber(entry.retackWidth) ?? 0,
        productionType: parseNumber(entry.productionType) ?? 800,
        withCut: Boolean(entry.withCut),
        meters:
          entry.meters !== undefined && entry.meters !== null && entry.meters !== ''
            ? entry.meters
            : '',
        subMaterials,
        adjustedTotal:
          entry.adjustedTotal !== undefined &&
          entry.adjustedTotal !== null &&
          entry.adjustedTotal !== ''
            ? entry.adjustedTotal
            : '',
        isOrdered: entry.isOrdered !== false,
      }
    })

  const mapLineItem = (entry, idx, defaultRate) => {
    if (typeof entry !== 'object' || entry === null) {
      return {
        id: createRowId(`item-${idx}`),
        name: String(entry ?? '').trim(),
        unitPrice: '',
        quantity: 1,
        rate: defaultRate,
        adjustedUnitPrice: '',
        isOrdered: true,
      }
    }
    return {
      id: entry.id || createRowId(`item-${idx}`),
      name: String(entry.name || entry.description || entry.title || '').trim(),
      unitPrice:
        entry.unitPrice !== undefined && entry.unitPrice !== null
          ? entry.unitPrice
          : entry.price ?? entry.amount ?? '',
      quantity:
        entry.quantity !== undefined && entry.quantity !== null
          ? entry.quantity
          : entry.qty ?? 1,
      rate:
        entry.rate !== undefined && entry.rate !== null && entry.rate !== ''
          ? entry.rate
          : defaultRate,
      adjustedUnitPrice:
        entry.adjustedUnitPrice !== undefined &&
        entry.adjustedUnitPrice !== null &&
        entry.adjustedUnitPrice !== ''
          ? entry.adjustedUnitPrice
          : '',
      isOrdered: entry.isOrdered !== false,
    }
  }

  return {
    estimateId: String(estimate?.estimateId || '').trim() || createMobileEstimateId(),
    isNew: false,
    projectName: String(estimate?.projectName || '').trim(),
    customerCode: String(estimate?.customerCode || '').trim() || 'N1999',
    deliveryPlace: String(estimate?.deliveryPlace || '').trim(),
    signs: signs.length > 0 ? signs : [createEmptySign()],
    options: rawOptions.map((item, idx) =>
      mapLineItem(item, idx, DEFAULT_OPTION_RATE),
    ),
    transports: rawTransports.map((item, idx) =>
      mapLineItem(item, idx, DEFAULT_TRANSPORT_RATE),
    ),
    status: '見積中',
  }
}
