/**
 * PC版（navicom-estimate-var2）最新仕様完全一致：
 * 見積計算（インクジェット／カッティング／ガラスフィルム）・材料ID解決・
 * 副資材／オプション／運搬費計算・安全ガードレール・LINE出力ユーティリティ
 */

import { normalizeDetailArray, parseNumber } from './format.js'

// PC版最新計算定数（0入力は意図的入力として保持するため、未定義・空文字時のみ適用）
export const DEFAULT_MATERIAL_RATE = 1.2
export const DEFAULT_CUT_COST_RATE = 300
export const DEFAULT_CUTTING_PROCESS_RATE = 1000
export const DEFAULT_PROFIT_ADJUST_RATE = 1000
export const DEFAULT_CUTTING_PROFIT_ADJUST_RATE = 0
export const ADMIN_FEE_RATE = 0.2
export const DEFAULT_SUB_MATERIAL_RATE = 1.2
export const DEFAULT_OPTION_RATE = 1.2
export const DEFAULT_TRANSPORT_RATE = 1
export const CONSUMPTION_TAX_RATE = 0.1
export const PROCESSING_HOURLY_RATE = 5000

// 得意先コード選択肢（PC版互換）
export const CUSTOMER_CODE_OPTIONS = [
  { code: 'N1999', label: 'N1999（新規・その他）' },
  { code: 'A1020', label: 'A1020（愛知トヨタ）' },
  { code: 'N1025', label: 'N1025（NaritaMFG.,Inc）' },
]

// 加工方式フォールバック一覧（GAS getProcessingMethods 失敗時）
export const DEFAULT_PROCESSING_METHODS = [
  { name: '通常印刷', price: 800 },
  { name: '電飾用印刷', price: 1600 },
]

// 製作モード定義（3モード）
export const SIGN_MODES = [
  { id: 'inkjet', label: 'インクジェット' },
  { id: 'cutting', label: 'カッティングシート' },
  { id: 'glassFilm', label: 'ガラスフィルム' },
]

let uidCounter = 0

export function createRowId(prefix = 'row') {
  uidCounter += 1
  return `${prefix}-${Date.now()}-${uidCounter}`
}

/**
 * 共通切り上げ関数（浮動小数点誤差を丸めてから unit 単位で切り上げ）
 */
export function ceilToUnit(value, unit) {
  if (!value || value <= 0) return 0
  const clean = Math.round(value * 1e6) / 1e6
  return Math.ceil(clean / unit) * unit
}

/**
 * undefined / null / "" のみデフォルト値を採用し、0 の意図的入力は 0 のまま保持
 */
export function resolveNumericOrDefault(value, defaultValue) {
  if (value === undefined || value === null) return defaultValue
  if (typeof value === 'string' && value.trim() === '') return defaultValue
  const parsed = parseNumber(value)
  return parsed !== null ? parsed : defaultValue
}

/**
 * 手入力値が存在するかどうかを判定（0 は入力あり、undefined / null / "" は未入力）
 */
export function hasManualInput(value) {
  if (value === undefined || value === null) return false
  if (typeof value === 'string') return value.trim() !== ''
  return true
}

/**
 * 製作モードを正規化（未設定時は 'inkjet'）
 */
export function normalizeSignMode(mode) {
  if (mode === 'cutting') return 'cutting'
  if (mode === 'glassFilm') return 'glassFilm'
  return 'inkjet'
}

/**
 * 既存データ復元時の材料ID解決
 * 解決順序：ID一致 → 品名＋単価一致 → 品名一致 → 単価一致
 */
export function resolveMaterialId(savedId, savedName, savedPrice, list) {
  const items = Array.isArray(list) ? list : []
  if (items.length === 0) return ''

  const idStr = String(savedId ?? '').trim()
  const nameStr = String(savedName ?? '').trim()
  const priceNum = parseNumber(savedPrice)

  // 1. ID一致
  if (idStr) {
    const byId = items.find((item) => String(item?.id ?? '') === idStr)
    if (byId) return byId.id
  }

  // 2. 品名＋単価一致
  if (nameStr && priceNum !== null) {
    const byNameAndPrice = items.find(
      (item) => item?.name === nameStr && Number(item?.price) === priceNum,
    )
    if (byNameAndPrice) return byNameAndPrice.id
  }

  // 3. 品名一致
  if (nameStr) {
    const byName = items.find((item) => item?.name === nameStr)
    if (byName) return byName.id
  }

  // 4. 単価一致（正の単価のみ対象）
  if (priceNum !== null && priceNum > 0) {
    const byPrice = items.find((item) => Number(item?.price) === priceNum)
    if (byPrice) return byPrice.id
  }

  return ''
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
    adjustedUnitPrice: '',
  }
}

/**
 * 空のサイン明細行を生成（PC版全フィールド互換）
 */
export function createEmptySign(index = 1) {
  return {
    id: createRowId('sign'),
    signName: `サイン${index}`,
    mode: 'inkjet', // 'inkjet' | 'cutting' | 'glassFilm'
    withCut: false,
    selectedMediaId: '',
    selectedMediaPrice: 0,
    mediaName: '',
    selectedLamiId: '',
    selectedLamiPrice: 0,
    lamiName: '',
    selectedCuttingId: '',
    selectedCuttingPrice: 0,
    cuttingName: '',
    selectedRetackId: '',
    selectedRetackPrice: 0,
    retackName: '',
    selectedGlassFilmId: '',
    selectedGlassFilmPrice: 0,
    glassFilmName: '',
    productionType: DEFAULT_PROCESSING_METHODS[0].price,
    productionTypeName: DEFAULT_PROCESSING_METHODS[0].name,
    materialRate: DEFAULT_MATERIAL_RATE,
    cutCostRate: DEFAULT_CUT_COST_RATE,
    profitAdjustRate: DEFAULT_PROFIT_ADJUST_RATE,
    cuttingProfitAdjustRate: DEFAULT_CUTTING_PROFIT_ADJUST_RATE,
    cuttingProcessRate: DEFAULT_CUTTING_PROCESS_RATE,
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
    signs: [createEmptySign(1)],
    options: [],
    transports: [],
    status: '見積中',
    // 新規 "見積中" 保存時は "" 固定
    productCategory: '',
  }
}

/**
 * 副資材・基材 1行の計算（PC版完全一致）
 */
export function calculateSubMaterial(sub) {
  const unitPrice = resolveNumericOrDefault(sub?.unitPrice, 0)
  const qty = resolveNumericOrDefault(sub?.quantity, 0)
  const rate = resolveNumericOrDefault(sub?.rate, DEFAULT_SUB_MATERIAL_RATE)

  const rawCost = unitPrice * qty
  const adminFee = rawCost * ADMIN_FEE_RATE
  const minUnitPrice = ceilToUnit(unitPrice * rate, 10) + unitPrice * ADMIN_FEE_RATE
  const calculatedUnitPrice = ceilToUnit(minUnitPrice, 100)

  const hasAdjusted = hasManualInput(sub?.adjustedUnitPrice)
  const adjustedNum = hasAdjusted ? parseNumber(sub?.adjustedUnitPrice) : null
  const finalUnitPrice = adjustedNum !== null ? adjustedNum : calculatedUnitPrice

  const subtotal = Math.round(finalUnitPrice * qty)
  const minSubtotal = minUnitPrice * qty
  const isBelowMin = unitPrice > 0 && finalUnitPrice < minUnitPrice

  return {
    id: sub?.id || '',
    name: String(sub?.name || '').trim(),
    unitPrice,
    quantity: qty,
    rate,
    rawCost,
    adminFee,
    minUnitPrice,
    calculatedUnitPrice,
    finalUnitPrice,
    subtotal,
    minSubtotal,
    isBelowMin,
  }
}

/**
 * 副資材行がLINE出力上の「有効副資材」か判定
 */
function isValidSubMaterialForLine(sub) {
  const name = String(sub?.name || '').trim()
  const unitPrice = parseNumber(sub?.unitPrice) ?? 0
  const adjustedUnitPrice = parseNumber(sub?.adjustedUnitPrice) ?? 0
  return name !== '' || unitPrice > 0 || adjustedUnitPrice > 0
}

/**
 * サイン1件の計算（PC版 3モード完全一致：inkjet / cutting / glassFilm）
 */
export function calculateSign(sign) {
  const currentMode = normalizeSignMode(sign?.mode)
  const withCut = Boolean(sign?.withCut)
  const m = Math.max(0, Number(parseNumber(sign?.meters) ?? 0))

  // 0入力を意図的入力として保持するレート解決
  const materialRate = resolveNumericOrDefault(sign?.materialRate, DEFAULT_MATERIAL_RATE)
  const cutCostRate = resolveNumericOrDefault(sign?.cutCostRate, DEFAULT_CUT_COST_RATE)
  const cuttingProcessRate = resolveNumericOrDefault(
    sign?.cuttingProcessRate,
    DEFAULT_CUTTING_PROCESS_RATE,
  )
  const profitAdjustRate = resolveNumericOrDefault(
    sign?.profitAdjustRate,
    DEFAULT_PROFIT_ADJUST_RATE,
  )
  const cuttingProfitAdjustRate = resolveNumericOrDefault(
    sign?.cuttingProfitAdjustRate,
    DEFAULT_CUTTING_PROFIT_ADJUST_RATE,
  )
  const unitProdCost = resolveNumericOrDefault(
    sign?.productionType,
    DEFAULT_PROCESSING_METHODS[0].price,
  )

  const mediaRaw = resolveNumericOrDefault(
    sign?.selectedMediaPrice ?? sign?.mediaPrice,
    0,
  )
  const lamiRaw = resolveNumericOrDefault(
    sign?.selectedLamiPrice ?? sign?.lamiPrice,
    0,
  )
  const cuttingRaw = resolveNumericOrDefault(
    sign?.selectedCuttingPrice ?? sign?.cuttingPrice,
    0,
  )
  const retackRaw = resolveNumericOrDefault(
    sign?.selectedRetackPrice ?? sign?.retackPrice,
    0,
  )
  const glassFilmRaw = resolveNumericOrDefault(
    sign?.selectedGlassFilmPrice ?? sign?.glassFilmPrice,
    0,
  )

  // 1. シート／フィルム本体計算
  let materialCost = 0
  let materialSellingTotal = 0
  let productionCost = 0
  let cutCost = 0
  let profitAdjust = 0

  if (currentMode === 'inkjet') {
    materialCost = (mediaRaw + lamiRaw + (withCut ? retackRaw : 0)) * m
    materialSellingTotal =
      (ceilToUnit(mediaRaw * materialRate, 10) +
        ceilToUnit(lamiRaw * materialRate, 10) +
        (withCut ? ceilToUnit(retackRaw * materialRate, 10) : 0)) *
      m
    productionCost = (unitProdCost + (withCut ? cuttingProcessRate : 0)) * m
    cutCost = cutCostRate * m
    profitAdjust = profitAdjustRate * m
  } else if (currentMode === 'cutting') {
    materialCost = (cuttingRaw + retackRaw) * m
    materialSellingTotal =
      (ceilToUnit(cuttingRaw * materialRate, 10) +
        ceilToUnit(retackRaw * materialRate, 10)) *
      m
    productionCost = cuttingProcessRate * m
    cutCost = cutCostRate * m
    profitAdjust = cuttingProfitAdjustRate * m
  } else {
    // glassFilm：印刷・カット・利益調整は0固定
    materialCost = glassFilmRaw * m
    materialSellingTotal = ceilToUnit(glassFilmRaw * materialRate, 10) * m
    productionCost = 0
    cutCost = 0
    profitAdjust = 0
  }

  // 本体共通（二重管理費の廃止：直接原価のみに20%）
  const sheetRawCost = materialCost + productionCost + cutCost
  const sheetAdminFee = sheetRawCost * ADMIN_FEE_RATE
  const sheetMinPrice =
    materialSellingTotal + productionCost + cutCost + sheetAdminFee + profitAdjust
  const sheetCalculatedTotal = ceilToUnit(
    sheetMinPrice,
    currentMode === 'glassFilm' ? 50 : 500,
  )

  const hasAdjusted = hasManualInput(sign?.adjustedTotal)
  const adjustedNum = hasAdjusted ? parseNumber(sign?.adjustedTotal) : null
  const sheetFinalTotal =
    adjustedNum !== null ? Math.round(adjustedNum) : sheetCalculatedTotal

  // 2. 副資材・基材（行ごと算出）
  const rawSubs = Array.isArray(sign?.subMaterials) ? sign.subMaterials : []
  const subMaterialResults = rawSubs.map((sub) => calculateSubMaterial(sub))

  const subMaterialsRawCost = subMaterialResults.reduce((sum, r) => sum + r.rawCost, 0)
  const subMaterialsAdminFee = subMaterialResults.reduce((sum, r) => sum + r.adminFee, 0)
  const subMaterialsMinPrice = subMaterialResults.reduce((sum, r) => sum + r.minSubtotal, 0)
  const subMaterialsTotal = subMaterialResults.reduce((sum, r) => sum + r.subtotal, 0)

  // 3. サイン全体合算・利益・警告
  const adminFee = sheetAdminFee + subMaterialsAdminFee
  const minPrice = sheetMinPrice + subMaterialsMinPrice
  const calculatedTotal = sheetCalculatedTotal + subMaterialsTotal
  const total = sheetFinalTotal + subMaterialsTotal

  const isSheetBelowCost = sheetMinPrice > 0 && sheetFinalTotal < sheetMinPrice
  const hasSubBelowMin = subMaterialResults.some((r) => r.isBelowMin)
  const isBelowCost = isSheetBelowCost || hasSubBelowMin

  const sheetEstimatedProfit = sheetFinalTotal - (sheetRawCost + sheetAdminFee)
  const subMaterialsEstimatedProfit =
    subMaterialsTotal - (subMaterialsRawCost + subMaterialsAdminFee)

  return {
    mode: currentMode,
    calculatedTotal,
    total,
    isSheetBelowCost,
    hasSubBelowMin,
    isBelowCost,
    sheetEstimatedProfit,
    subMaterialsEstimatedProfit,
    subMaterialResults,
    calcResult: {
      materialCost,
      materialSellingTotal,
      productionCost,
      cutCost,
      subMaterialsTotal,
      subMaterialsRawCost,
      adminFee,
      profitAdjust,
      minPrice,
      sheetRawCost,
      sheetAdminFee,
      sheetMinPrice,
      sheetCalculatedTotal,
      sheetFinalTotal,
      subMaterialsAdminFee,
      subMaterialsMinPrice,
    },
  }
}

/**
 * オプション・運搬費1行の計算（単価調整方式・PC版最新仕様完全一致）
 */
export function calculateLineItem(item, defaultRate = DEFAULT_OPTION_RATE) {
  const unitPrice = resolveNumericOrDefault(item?.unitPrice, 0)
  const quantity = resolveNumericOrDefault(item?.quantity, 0)
  const rate = resolveNumericOrDefault(item?.rate, defaultRate)

  const calculatedUnitPrice = ceilToUnit(unitPrice * rate, 100)
  const hasAdjusted = hasManualInput(item?.adjustedUnitPrice)
  const adjustedNum = hasAdjusted ? parseNumber(item?.adjustedUnitPrice) : null
  const finalUnitPrice = adjustedNum !== null ? adjustedNum : calculatedUnitPrice

  const rawCost = unitPrice * quantity
  const subtotal = Math.round(finalUnitPrice * quantity)
  const isBelowCost = unitPrice > 0 && finalUnitPrice < unitPrice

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
 * 見積ドラフト全体の集計（PC版最新仕様完全一致）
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

  // 物件全体（見送り含む）
  const signsProjectTotal = Math.round(
    signResults.reduce((sum, r) => sum + r.total, 0),
  )
  const optionsProjectTotal = Math.round(
    optionResults.reduce((sum, r) => sum + r.subtotal, 0),
  )
  const transportsProjectTotal = Math.round(
    transportResults.reduce((sum, r) => sum + r.subtotal, 0),
  )
  const projectGrandTotal = Math.round(
    signsProjectTotal + optionsProjectTotal + transportsProjectTotal,
  )

  // 受注対象（isOrdered !== false）のみ
  const orderedSigns = signResults.filter((r) => r.sign.isOrdered !== false)
  const orderedOptions = optionResults.filter((r) => r.item.isOrdered !== false)
  const orderedTransports = transportResults.filter((r) => r.item.isOrdered !== false)

  const signsOrderTotal = Math.round(
    orderedSigns.reduce((sum, r) => sum + r.total, 0),
  )
  const optionsOrderTotal = Math.round(
    orderedOptions.reduce((sum, r) => sum + r.subtotal, 0),
  )
  const transportsOrderTotal = Math.round(
    orderedTransports.reduce((sum, r) => sum + r.subtotal, 0),
  )
  const orderGrandTotal = Math.round(
    signsOrderTotal + optionsOrderTotal + transportsOrderTotal,
  )

  // 直接原価合計・管理費合計・推定利益・想定加工時間（すべて受注対象のみ）
  const totalCost =
    orderedSigns.reduce(
      (sum, r) => sum + r.calcResult.sheetRawCost + r.calcResult.subMaterialsRawCost,
      0,
    ) +
    orderedOptions.reduce((sum, r) => sum + r.rawCost, 0) +
    orderedTransports.reduce((sum, r) => sum + r.rawCost, 0)

  const totalAdminFee = orderedSigns.reduce((sum, r) => sum + r.calcResult.adminFee, 0)
  const totalProductionCost = orderedSigns.reduce(
    (sum, r) => sum + r.calcResult.productionCost,
    0,
  )
  const totalCutCost = orderedSigns.reduce((sum, r) => sum + r.calcResult.cutCost, 0)

  const estimatedProfit = orderGrandTotal - (totalCost + totalAdminFee)
  const estimatedProcessingHours =
    (totalProductionCost + totalCutCost) / PROCESSING_HOURLY_RATE

  const hasBelowCost =
    signResults.some((r) => r.isBelowCost) ||
    optionResults.some((r) => r.isBelowCost) ||
    transportResults.some((r) => r.isBelowCost)

  // 新規 "見積中" 保存時は ""、既存 "見積中" 編集時は元の estimate.category || "" を保持
  const productCategory = draft?.isNew
    ? ''
    : String(draft?.productCategory || '').trim()

  return {
    signResults,
    optionResults,
    transportResults,
    signsTotal: signsProjectTotal,
    signsProjectTotal,
    optionsProjectTotal,
    transportsProjectTotal,
    signsOrderTotal,
    optionsOrderTotal,
    transportsOrderTotal,
    projectGrandTotal,
    orderGrandTotal,
    totalCost,
    totalAdminFee,
    totalProductionCost,
    totalCutCost,
    estimatedProfit,
    estimatedProcessingHours,
    hasBelowCost,
    productCategory,
  }
}

/**
 * LINE送信用テキストをリアルタイム生成（PC版最新仕様完全一致）
 */
export function generateLineText(draft, totals) {
  const projectName = String(draft?.projectName || '').trim()
  const deliveryPlace = String(draft?.deliveryPlace || '').trim()
  const orderGrandTotal = Math.round(totals?.orderGrandTotal || 0)

  if (orderGrandTotal === 0 && !projectName) {
    return ''
  }

  const lines = []
  lines.push('【お見積り】')
  if (projectName) {
    lines.push(`物件名：${projectName}`)
  }
  if (deliveryPlace) {
    lines.push(`納入先：${deliveryPlace}`)
  }
  lines.push('')

  const orderedSigns = (totals?.signResults || []).filter(
    (r) => r.sign.isOrdered !== false,
  )
  const orderedOptions = (totals?.optionResults || []).filter(
    (r) => r.item.isOrdered !== false,
  )
  const orderedTransports = (totals?.transportResults || []).filter(
    (r) => r.item.isOrdered !== false,
  )

  orderedSigns.forEach((r) => {
    const sign = r.sign
    const currentMode = normalizeSignMode(sign.mode)
    const signTitle = String(sign.signName || sign.name || '').trim() || '名称未設定'
    const metersDisplay = sign.meters || 0

    lines.push(`【${signTitle}】`)

    if (currentMode === 'glassFilm') {
      lines.push(`${sign.glassFilmName || 'フィルムなし'} (数量: ${metersDisplay}m)`)
    } else if (currentMode === 'cutting') {
      const matParts = [
        sign.cuttingName || 'シートなし',
        sign.retackName ? `リタック: ${sign.retackName}` : '',
      ].filter(Boolean)
      lines.push(`${matParts.join(' / ')} (数量: ${metersDisplay}m)`)
    } else {
      const prodLabel =
        String(sign.productionTypeName || '').trim() ||
        (Number(sign.productionType) === 1600 ? '電飾用印刷' : '通常印刷')
      const matParts = [
        sign.mediaName || 'メディアなし',
        sign.lamiName ? `ラミ: ${sign.lamiName}` : '',
        sign.withCut && sign.retackName ? `リタック: ${sign.retackName}` : '',
      ].filter(Boolean)
      lines.push(
        `${matParts.join(' / ')} [${prodLabel}${sign.withCut ? '＋カット' : ''}] (数量: ${metersDisplay}m)`,
      )
    }

    const rawSubs = Array.isArray(sign.subMaterials) ? sign.subMaterials : []
    const validSubs = rawSubs
      .map((sub, idx) => ({
        raw: sub,
        calc: r.subMaterialResults?.[idx] || calculateSubMaterial(sub),
      }))
      .filter(({ raw }) => isValidSubMaterialForLine(raw))

    if (validSubs.length === 0) {
      lines.push(`金額: ¥${Math.round(r.total || 0).toLocaleString()}`)
    } else {
      const subsTotal = validSubs.reduce((sum, item) => sum + item.calc.subtotal, 0)
      const sheetAmount =
        r.calcResult?.sheetFinalTotal ?? Math.max(0, (r.total || 0) - subsTotal)
      const sheetFeeLabel =
        currentMode === 'glassFilm' ? 'ガラスフィルム費' : 'シート製作費'
      lines.push(`${sheetFeeLabel}: ¥${Math.round(sheetAmount).toLocaleString()}`)
      validSubs.forEach(({ raw, calc }) => {
        const subName = String(raw.name || '').trim() || '副資材'
        lines.push(
          `・${subName}（単価: ¥${Math.round(calc.finalUnitPrice).toLocaleString()} / 数量: ${calc.quantity}）: ¥${Math.round(calc.subtotal).toLocaleString()}`,
        )
      })
      lines.push(`小計: ¥${Math.round(r.total || 0).toLocaleString()}`)
    }
    lines.push('')
  })

  orderedOptions.forEach((r, idx) => {
    const name = String(r.item.name || '').trim() || `オプション${idx + 1}`
    lines.push(`【${name}】`)
    lines.push(
      `単価: ¥${Math.round(r.finalUnitPrice).toLocaleString()} / 数量: ${r.quantity} / 金額: ¥${Math.round(r.subtotal).toLocaleString()}`,
    )
    lines.push('')
  })

  orderedTransports.forEach((r, idx) => {
    const name = String(r.item.name || '').trim() || `運搬費${idx + 1}`
    lines.push(`【${name}】`)
    lines.push(
      `単価: ¥${Math.round(r.finalUnitPrice).toLocaleString()} / 数量: ${r.quantity} / 金額: ¥${Math.round(r.subtotal).toLocaleString()}`,
    )
    lines.push('')
  })

  const tax = Math.floor(orderGrandTotal * CONSUMPTION_TAX_RATE)
  const taxIncluded = orderGrandTotal + tax

  lines.push('----------------')
  lines.push(`小計（税抜）：¥${orderGrandTotal.toLocaleString()}`)
  lines.push(`消費税：¥${tax.toLocaleString()}`)
  lines.push(`見積合計：¥${taxIncluded.toLocaleString()}`)

  return lines.join('\n')
}

// 既存コード参照互換エイリアス
export const generateLineShareText = generateLineText

/**
 * PC版 doPost 互換の保存ペイロードを構築（ステータスは常に "見積中" 固定）
 */
export function buildSaveEstimatePayload(draft, totals) {
  const signs = totals.signResults.map(
    ({ sign, mode, calculatedTotal, total, calcResult, subMaterialResults }) => {
      const materialRate = resolveNumericOrDefault(
        sign.materialRate,
        DEFAULT_MATERIAL_RATE,
      )
      const cutCostRate = resolveNumericOrDefault(
        sign.cutCostRate,
        DEFAULT_CUT_COST_RATE,
      )
      const profitAdjustRate = resolveNumericOrDefault(
        sign.profitAdjustRate,
        DEFAULT_PROFIT_ADJUST_RATE,
      )
      const cuttingProfitAdjustRate = resolveNumericOrDefault(
        sign.cuttingProfitAdjustRate,
        DEFAULT_CUTTING_PROFIT_ADJUST_RATE,
      )
      const cuttingProcessRate = resolveNumericOrDefault(
        sign.cuttingProcessRate,
        DEFAULT_CUTTING_PROCESS_RATE,
      )
      const productionType = resolveNumericOrDefault(
        sign.productionType,
        DEFAULT_PROCESSING_METHODS[0].price,
      )

      const subMaterials = (Array.isArray(sign.subMaterials)
        ? sign.subMaterials
        : []
      ).map((sm, idx) => {
        const subCalc = subMaterialResults?.[idx] || calculateSubMaterial(sm)
        const hasAdj = hasManualInput(sm.adjustedUnitPrice)
        const adjParsed = hasAdj ? parseNumber(sm.adjustedUnitPrice) : null
        return {
          id: sm.id || createRowId('sub'),
          name: String(sm.name || '').trim(),
          unitPrice: subCalc.unitPrice,
          quantity: subCalc.quantity,
          rate: subCalc.rate,
          adjustedUnitPrice: adjParsed !== null ? adjParsed : '',
          calculatedUnitPrice: subCalc.calculatedUnitPrice,
          finalUnitPrice: subCalc.finalUnitPrice,
          subtotal: subCalc.subtotal,
          rawCost: subCalc.rawCost,
          adminFee: subCalc.adminFee,
          minUnitPrice: subCalc.minUnitPrice,
          minSubtotal: subCalc.minSubtotal,
        }
      })

      const hasAdjTotal = hasManualInput(sign.adjustedTotal)
      const adjTotalParsed = hasAdjTotal ? parseNumber(sign.adjustedTotal) : null

      return {
        id: sign.id,
        signName: String(sign.signName || sign.name || '').trim(),
        mode,
        withCut: Boolean(sign.withCut),
        selectedMediaId: String(sign.selectedMediaId || '').trim(),
        selectedMediaPrice: resolveNumericOrDefault(sign.selectedMediaPrice, 0),
        mediaName: String(sign.mediaName || '').trim(),
        selectedLamiId: String(sign.selectedLamiId || '').trim(),
        selectedLamiPrice: resolveNumericOrDefault(sign.selectedLamiPrice, 0),
        lamiName: String(sign.lamiName || '').trim(),
        selectedCuttingId: String(sign.selectedCuttingId || '').trim(),
        selectedCuttingPrice: resolveNumericOrDefault(sign.selectedCuttingPrice, 0),
        cuttingName: String(sign.cuttingName || '').trim(),
        selectedRetackId: String(sign.selectedRetackId || '').trim(),
        selectedRetackPrice: resolveNumericOrDefault(sign.selectedRetackPrice, 0),
        retackName: String(sign.retackName || '').trim(),
        selectedGlassFilmId: String(sign.selectedGlassFilmId || '').trim(),
        selectedGlassFilmPrice: resolveNumericOrDefault(
          sign.selectedGlassFilmPrice,
          0,
        ),
        glassFilmName: String(sign.glassFilmName || '').trim(),
        productionType,
        productionTypeName:
          String(sign.productionTypeName || '').trim() ||
          DEFAULT_PROCESSING_METHODS[0].name,
        materialRate,
        cutCostRate,
        profitAdjustRate,
        cuttingProfitAdjustRate,
        cuttingProcessRate,
        meters: resolveNumericOrDefault(sign.meters, 0),
        subMaterials,
        calculatedTotal,
        total,
        adjustedTotal: adjTotalParsed !== null ? Math.round(adjTotalParsed) : '',
        isOrdered: sign.isOrdered !== false,
        calcResult: {
          materialCost: calcResult.materialCost,
          materialSellingTotal: calcResult.materialSellingTotal,
          productionCost: calcResult.productionCost,
          cutCost: calcResult.cutCost,
          subMaterialsTotal: calcResult.subMaterialsTotal,
          subMaterialsRawCost: calcResult.subMaterialsRawCost,
          adminFee: calcResult.adminFee,
          profitAdjust: calcResult.profitAdjust,
          minPrice: calcResult.minPrice,
          sheetRawCost: calcResult.sheetRawCost,
          sheetAdminFee: calcResult.sheetAdminFee,
          sheetMinPrice: calcResult.sheetMinPrice,
          sheetCalculatedTotal: calcResult.sheetCalculatedTotal,
          sheetFinalTotal: calcResult.sheetFinalTotal,
          subMaterialsAdminFee: calcResult.subMaterialsAdminFee,
          subMaterialsMinPrice: calcResult.subMaterialsMinPrice,
        },
      }
    },
  )

  const options = totals.optionResults.map(
    ({
      item,
      unitPrice,
      quantity,
      rate,
      calculatedUnitPrice,
      finalUnitPrice,
      subtotal,
      rawCost,
    }) => {
      const hasAdj = hasManualInput(item.adjustedUnitPrice)
      const adjParsed = hasAdj ? parseNumber(item.adjustedUnitPrice) : null
      return {
        id: item.id,
        name: String(item.name || '').trim(),
        unitPrice,
        quantity,
        rate,
        adjustedUnitPrice: adjParsed !== null ? adjParsed : '',
        calculatedUnitPrice,
        finalUnitPrice,
        subtotal,
        rawCost,
        isOrdered: item.isOrdered !== false,
      }
    },
  )

  const transports = totals.transportResults.map(
    ({
      item,
      unitPrice,
      quantity,
      rate,
      calculatedUnitPrice,
      finalUnitPrice,
      subtotal,
      rawCost,
    }) => {
      const hasAdj = hasManualInput(item.adjustedUnitPrice)
      const adjParsed = hasAdj ? parseNumber(item.adjustedUnitPrice) : null
      return {
        id: item.id,
        name: String(item.name || '').trim(),
        unitPrice,
        quantity,
        rate,
        adjustedUnitPrice: adjParsed !== null ? adjParsed : '',
        calculatedUnitPrice,
        finalUnitPrice,
        subtotal,
        rawCost,
        isOrdered: item.isOrdered !== false,
      }
    },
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
    // 新規 "見積中" 保存時は ""、既存 "見積中" 編集時は元の estimate.category || "" を保持
    productCategory: draft.isNew ? '' : String(draft.productCategory || '').trim(),
  }
}

/**
 * 既存の見積履歴レコード（PC版・スマホ版）をエディタ用ドラフトへ安全に復元
 * 元の estimateId および category はそのまま維持し、欠損フィールドも防御的に補完する
 */
export function normalizeEstimateToDraft(estimate) {
  const rawSigns = normalizeDetailArray(estimate?.signs)
  const rawOptions = normalizeDetailArray(estimate?.options)
  const rawTransports = normalizeDetailArray(estimate?.transports)

  const signs = rawSigns
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, idx) => {
      const mode = normalizeSignMode(entry.mode)
      const subMaterials = normalizeDetailArray(entry.subMaterials)
        .filter((sm) => sm && typeof sm === 'object')
        .map((sm, smIdx) => ({
          id: sm.id || createRowId(`sub-${idx}-${smIdx}`),
          name: String(sm.name || sm.itemName || '').trim(),
          unitPrice: hasManualInput(sm.unitPrice) ? sm.unitPrice : '',
          quantity: hasManualInput(sm.quantity) ? sm.quantity : 1,
          rate: hasManualInput(sm.rate) ? sm.rate : DEFAULT_SUB_MATERIAL_RATE,
          adjustedUnitPrice: hasManualInput(sm.adjustedUnitPrice)
            ? sm.adjustedUnitPrice
            : '',
        }))

      const productionType = resolveNumericOrDefault(
        entry.productionType,
        DEFAULT_PROCESSING_METHODS[0].price,
      )
      const fallbackProdName =
        DEFAULT_PROCESSING_METHODS.find((m) => m.price === productionType)?.name ||
        DEFAULT_PROCESSING_METHODS[0].name

      return {
        id: entry.id || createRowId(`sign-${idx}`),
        signName:
          String(entry.signName || entry.name || entry.title || '').trim() ||
          `サイン${idx + 1}`,
        mode,
        withCut: Boolean(entry.withCut),
        selectedMediaId: String(entry.selectedMediaId ?? entry.mediaId ?? '').trim(),
        selectedMediaPrice: resolveNumericOrDefault(
          entry.selectedMediaPrice ?? entry.mediaPrice,
          0,
        ),
        mediaName: String(entry.mediaName || '').trim(),
        selectedLamiId: String(entry.selectedLamiId ?? entry.lamiId ?? '').trim(),
        selectedLamiPrice: resolveNumericOrDefault(
          entry.selectedLamiPrice ?? entry.lamiPrice,
          0,
        ),
        lamiName: String(entry.lamiName || '').trim(),
        selectedCuttingId: String(
          entry.selectedCuttingId ?? entry.cuttingId ?? '',
        ).trim(),
        selectedCuttingPrice: resolveNumericOrDefault(
          entry.selectedCuttingPrice ?? entry.cuttingPrice,
          0,
        ),
        cuttingName: String(entry.cuttingName || '').trim(),
        selectedRetackId: String(
          entry.selectedRetackId ?? entry.retackId ?? '',
        ).trim(),
        selectedRetackPrice: resolveNumericOrDefault(
          entry.selectedRetackPrice ?? entry.retackPrice,
          0,
        ),
        retackName: String(entry.retackName || '').trim(),
        selectedGlassFilmId: String(
          entry.selectedGlassFilmId ?? entry.glassFilmId ?? '',
        ).trim(),
        selectedGlassFilmPrice: resolveNumericOrDefault(
          entry.selectedGlassFilmPrice ?? entry.glassFilmPrice,
          0,
        ),
        glassFilmName: String(entry.glassFilmName || '').trim(),
        productionType,
        productionTypeName:
          String(entry.productionTypeName || '').trim() || fallbackProdName,
        materialRate: hasManualInput(entry.materialRate)
          ? entry.materialRate
          : DEFAULT_MATERIAL_RATE,
        cutCostRate: hasManualInput(entry.cutCostRate)
          ? entry.cutCostRate
          : DEFAULT_CUT_COST_RATE,
        profitAdjustRate: hasManualInput(entry.profitAdjustRate)
          ? entry.profitAdjustRate
          : DEFAULT_PROFIT_ADJUST_RATE,
        cuttingProfitAdjustRate: hasManualInput(entry.cuttingProfitAdjustRate)
          ? entry.cuttingProfitAdjustRate
          : DEFAULT_CUTTING_PROFIT_ADJUST_RATE,
        cuttingProcessRate: hasManualInput(entry.cuttingProcessRate)
          ? entry.cuttingProcessRate
          : DEFAULT_CUTTING_PROCESS_RATE,
        meters: hasManualInput(entry.meters) ? entry.meters : '',
        subMaterials,
        adjustedTotal: hasManualInput(entry.adjustedTotal)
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
      unitPrice: hasManualInput(entry.unitPrice)
        ? entry.unitPrice
        : entry.price ?? entry.amount ?? '',
      quantity: hasManualInput(entry.quantity)
        ? entry.quantity
        : entry.qty ?? 1,
      rate: hasManualInput(entry.rate) ? entry.rate : defaultRate,
      adjustedUnitPrice: hasManualInput(entry.adjustedUnitPrice)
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
    signs: signs.length > 0 ? signs : [createEmptySign(1)],
    options: rawOptions.map((item, idx) =>
      mapLineItem(item, idx, DEFAULT_OPTION_RATE),
    ),
    transports: rawTransports.map((item, idx) =>
      mapLineItem(item, idx, DEFAULT_TRANSPORT_RATE),
    ),
    status: '見積中',
    // 既存 "見積中" 編集時は元の estimate.category || "" をそのまま保持
    productCategory: String(estimate?.category || '').trim(),
  }
}
