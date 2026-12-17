/**
 * 在取り（シート所要量）自動計算モジュール
 *
 * 幅(mm)・高さ(mm)・枚数・シート幅(mm)・分割許可フラグから
 * 最適な必要メーター数（0.1m単位切り上げ）を算出します。
 */

import { parseNumber } from './format.js'

export const DEFAULT_SHEET_WIDTH_MM = 1370
export const SIDE_MARGIN_MM = 30 // 左右15mm × 2
export const GAP_MARGIN_MM = 20 // 面付け間隔・送り余白
export const END_MARGIN_MM = 200 // 前後余白合計
const MIN_SPLIT_COUNT = 2
const MAX_SPLIT_COUNT = 10

/**
 * 選択中の材料幅配列から最小の正のシート幅(mm)を決定（未設定時は 1370mm）
 */
export function resolveSheetWidthMm(widths = []) {
  const validWidths = widths
    .map((w) => parseNumber(w))
    .filter((w) => w !== null && w > 0)

  if (validWidths.length === 0) return DEFAULT_SHEET_WIDTH_MM
  return Math.min(...validWidths)
}

/**
 * 指定の配置向き（幅方向 spanMm / 送り方向 feedMm）と分割数 splitCount で
 * 必要総長さ(mm)を算出。有効幅に収まらない場合は null を返す。
 */
function evaluateLayout({
  spanMm,
  feedMm,
  count,
  splitCount,
  effectiveWidthMm,
  gapMarginMm,
  endMarginMm,
}) {
  const pieceWidth = spanMm / splitCount
  if (pieceWidth > effectiveWidthMm) return null

  // 1行（シート幅方向）に並べられる最大ピース数
  const cols = Math.max(
    1,
    Math.floor((effectiveWidthMm + gapMarginMm) / (pieceWidth + gapMarginMm)),
  )
  const totalPieces = count * splitCount
  const rows = Math.ceil(totalPieces / cols)
  const totalLengthMm =
    rows * feedMm + Math.max(0, rows - 1) * gapMarginMm + endMarginMm

  return {
    totalLengthMm,
    splitCount,
    cols,
    rows,
    pieceWidth: Math.round(pieceWidth),
  }
}

/**
 * 在取り（必要メーター数）を自動計算する
 *
 * @param {object} params
 * @param {number|string} params.widthMm パネル幅(mm)
 * @param {number|string} params.heightMm パネル高さ(mm)
 * @param {number|string} params.count 枚数
 * @param {number|string} [params.sheetWidthMm] シート幅(mm)（未指定時は 1370mm）
 * @param {boolean} [params.allowSplit=true] 分割許可フラグ（デフォルトON）
 */
export function calculateMeters({
  widthMm,
  heightMm,
  count,
  sheetWidthMm = DEFAULT_SHEET_WIDTH_MM,
  allowSplit = true,
} = {}) {
  const w = parseNumber(widthMm)
  const h = parseNumber(heightMm)
  const qty = parseNumber(count)
  const resolvedSheetWidth = resolveSheetWidthMm([sheetWidthMm])
  const effectiveWidthMm = resolvedSheetWidth - SIDE_MARGIN_MM

  if (!w || w <= 0 || !h || h <= 0 || !qty || qty <= 0 || effectiveWidthMm <= 0) {
    return {
      meters: 0,
      totalLengthMm: 0,
      sheetWidthMm: resolvedSheetWidth,
      effectiveWidthMm: Math.max(0, effectiveWidthMm),
      splitCount: 1,
      rotated: false,
      forcedSplit: false,
      valid: false,
    }
  }

  const normalizedCount = Math.ceil(qty)
  const shortSide = Math.min(w, h)
  const forcedSplit = shortSide > effectiveWidthMm

  // 配置向き（通常：幅をシート幅方向 / 回転：高さをシート幅方向）
  const orientations = [
    { spanMm: w, feedMm: h, rotated: false },
    { spanMm: h, feedMm: w, rotated: true },
  ]

  // 探索する分割数候補を決定
  const splitCandidates = []
  if (forcedSplit) {
    for (let k = MIN_SPLIT_COUNT; k <= MAX_SPLIT_COUNT; k += 1) {
      splitCandidates.push(k)
    }
    // 10分割でも収まらない極大サイズ時のフォールバック
    const minNeeded = Math.ceil(shortSide / effectiveWidthMm)
    if (minNeeded > MAX_SPLIT_COUNT) {
      splitCandidates.push(minNeeded)
    }
  } else {
    splitCandidates.push(1)
    if (allowSplit) {
      for (let k = MIN_SPLIT_COUNT; k <= MAX_SPLIT_COUNT; k += 1) {
        splitCandidates.push(k)
      }
    }
  }

  let best = null

  for (const orientation of orientations) {
    for (const splitCount of splitCandidates) {
      const candidate = evaluateLayout({
        spanMm: orientation.spanMm,
        feedMm: orientation.feedMm,
        count: normalizedCount,
        splitCount,
        effectiveWidthMm,
        gapMarginMm: GAP_MARGIN_MM,
        endMarginMm: END_MARGIN_MM,
      })
      if (!candidate) continue

      if (
        !best ||
        candidate.totalLengthMm < best.totalLengthMm ||
        (candidate.totalLengthMm === best.totalLengthMm &&
          candidate.splitCount < best.splitCount)
      ) {
        best = {
          ...candidate,
          rotated: orientation.rotated,
        }
      }
    }
  }

  if (!best) {
    return {
      meters: 0,
      totalLengthMm: 0,
      sheetWidthMm: resolvedSheetWidth,
      effectiveWidthMm,
      splitCount: 1,
      rotated: false,
      forcedSplit,
      valid: false,
    }
  }

  // m換算し、0.1m単位で切り上げ
  const meters = Math.ceil((best.totalLengthMm / 1000) * 10) / 10

  return {
    meters,
    totalLengthMm: Math.round(best.totalLengthMm),
    sheetWidthMm: resolvedSheetWidth,
    effectiveWidthMm,
    splitCount: best.splitCount,
    cols: best.cols,
    rows: best.rows,
    pieceWidth: best.pieceWidth,
    rotated: best.rotated,
    forcedSplit,
    valid: true,
  }
}
