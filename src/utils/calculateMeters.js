/**
 * 在取り（シート所要量）自動計算モジュール（PC版 navicom-estimate-var2 完全一致仕様）
 *
 * - シート物理幅：1370mm 固定
 * - 左右余白：30mm（有効幅 1340mm）
 * - サイン間余白：20mm
 * - 前後余白：400mm
 * - 枚数初期値：1 / allowSplit 初期値：true
 * - 結果：Math.ceil((bestLengthMm + 400) / 100) / 10（0.1m単位切り上げ）
 */

import { parseNumber } from './format.js'

export const SHEET_WIDTH_MM = 1370
export const DEFAULT_SHEET_WIDTH_MM = SHEET_WIDTH_MM
export const SIDE_MARGIN_MM = 30
export const EFFECTIVE_WIDTH_MM = SHEET_WIDTH_MM - SIDE_MARGIN_MM // 1340mm
export const GAP_MARGIN_MM = 20
export const END_MARGIN_MM = 400
const MIN_SPLIT_COUNT = 2
const MAX_SPLIT_COUNT = 10

/**
 * 既存参照との互換用ヘルパー（PC版仕様では物理幅 1370mm 固定）
 */
export function resolveSheetWidthMm() {
  return SHEET_WIDTH_MM
}

/**
 * 指定の幅方向サイズ・送り方向サイズ・総ピース数でシート送り長さ(mm)を算出
 */
function calcFeedLength({ spanMm, feedMm, totalPieces, effectiveWidthMm }) {
  if (spanMm > effectiveWidthMm) return null
  const cols = Math.max(
    1,
    Math.floor((effectiveWidthMm + GAP_MARGIN_MM) / (spanMm + GAP_MARGIN_MM)),
  )
  const rows = Math.ceil(totalPieces / cols)
  const lengthMm = rows * feedMm + Math.max(0, rows - 1) * GAP_MARGIN_MM
  return {
    lengthMm,
    cols,
    rows,
    pieceWidth: Math.round(spanMm),
  }
}

/**
 * 在取り（必要メーター数）を自動計算する
 *
 * @param {object} params
 * @param {number|string} params.widthMm パネル幅(mm)
 * @param {number|string} params.heightMm パネル高さ(mm)
 * @param {number|string} [params.count=1] 枚数（初期値 1）
 * @param {boolean} [params.allowSplit=true] 分割許可フラグ（初期値 true）
 */
export function calculateMeters({
  widthMm,
  heightMm,
  count = 1,
  allowSplit = true,
} = {}) {
  const w = parseNumber(widthMm)
  const h = parseNumber(heightMm)
  const rawQty = parseNumber(count)
  const qty = rawQty !== null ? Math.ceil(rawQty) : 1

  const sheetWidthMm = SHEET_WIDTH_MM
  const effectiveWidthMm = EFFECTIVE_WIDTH_MM

  if (!w || w <= 0 || !h || h <= 0 || !qty || qty <= 0) {
    return {
      meters: 0,
      bestLengthMm: 0,
      totalLengthMm: 0,
      sheetWidthMm,
      effectiveWidthMm,
      endMarginMm: END_MARGIN_MM,
      splitCount: 1,
      cols: 0,
      rows: 0,
      pieceWidth: 0,
      rotated: false,
      forcedSplit: false,
      valid: false,
    }
  }

  const shortSide = Math.min(w, h)
  const longSide = Math.max(w, h)
  const forcedSplit = shortSide > effectiveWidthMm

  let best = null

  if (forcedSplit) {
    // 短辺が有効幅を超える場合は強制分割（1列配置）
    const splitCount = Math.ceil(shortSide / effectiveWidthMm)
    const rows = qty * splitCount
    const lengthMm = rows * longSide + Math.max(0, rows - 1) * GAP_MARGIN_MM
    best = {
      lengthMm,
      splitCount,
      cols: 1,
      rows,
      pieceWidth: Math.round(shortSide / splitCount),
      rotated: false,
    }
  } else {
    const candidates = []

    // 候補1：短辺を幅方向（無分割）
    const shortInWidth = calcFeedLength({
      spanMm: shortSide,
      feedMm: longSide,
      totalPieces: qty,
      effectiveWidthMm,
    })
    if (shortInWidth) {
      candidates.push({
        ...shortInWidth,
        splitCount: 1,
        rotated: false,
      })
    }

    // 候補2：長辺を幅方向（有効幅に収まる場合・無分割）
    if (longSide <= effectiveWidthMm) {
      const longInWidth = calcFeedLength({
        spanMm: longSide,
        feedMm: shortSide,
        totalPieces: qty,
        effectiveWidthMm,
      })
      if (longInWidth) {
        candidates.push({
          ...longInWidth,
          splitCount: 1,
          rotated: true,
        })
      }
    }

    // 候補3：allowSplit === true かつ 長辺・短辺ともに無分割で収まるケース以外のときのみ
    // 長辺 2〜10 分割（回転あり／なし）を比較して最小長を採用
    if (allowSplit === true && !(longSide <= effectiveWidthMm && shortSide <= effectiveWidthMm)) {
      for (let splitCount = MIN_SPLIT_COUNT; splitCount <= MAX_SPLIT_COUNT; splitCount += 1) {
        const piece = longSide / splitCount
        const totalPieces = qty * splitCount

        // 回転なし：長辺分割片（piece）をシート幅方向、短辺（shortSide）を送り方向
        if (piece <= effectiveWidthMm) {
          const nonRotated = calcFeedLength({
            spanMm: piece,
            feedMm: shortSide,
            totalPieces,
            effectiveWidthMm,
          })
          if (nonRotated) {
            candidates.push({
              ...nonRotated,
              splitCount,
              rotated: false,
            })
          }
        }

        // 回転あり：短辺（shortSide）をシート幅方向、長辺分割片（piece）を送り方向
        const rotated = calcFeedLength({
          spanMm: shortSide,
          feedMm: piece,
          totalPieces,
          effectiveWidthMm,
        })
        if (rotated) {
          candidates.push({
            ...rotated,
            splitCount,
            rotated: true,
          })
        }
      }
    }

    for (const candidate of candidates) {
      if (
        !best ||
        candidate.lengthMm < best.lengthMm - 1e-6 ||
        (Math.abs(candidate.lengthMm - best.lengthMm) <= 1e-6 &&
          candidate.splitCount < best.splitCount)
      ) {
        best = candidate
      }
    }
  }

  if (!best) {
    return {
      meters: 0,
      bestLengthMm: 0,
      totalLengthMm: 0,
      sheetWidthMm,
      effectiveWidthMm,
      endMarginMm: END_MARGIN_MM,
      splitCount: 1,
      cols: 0,
      rows: 0,
      pieceWidth: 0,
      rotated: false,
      forcedSplit,
      valid: false,
    }
  }

  // 浮動小数点誤差を丸めてから前後余白 400mm を加算し、0.1m 単位で切り上げ
  const cleanBestLengthMm = Math.round(best.lengthMm * 1e6) / 1e6
  const meters = Math.ceil((cleanBestLengthMm + END_MARGIN_MM) / 100) / 10

  return {
    meters,
    bestLengthMm: Math.round(cleanBestLengthMm),
    totalLengthMm: Math.round(cleanBestLengthMm + END_MARGIN_MM),
    sheetWidthMm,
    effectiveWidthMm,
    endMarginMm: END_MARGIN_MM,
    splitCount: best.splitCount,
    cols: best.cols,
    rows: best.rows,
    pieceWidth: best.pieceWidth,
    rotated: best.rotated,
    forcedSplit,
    valid: true,
  }
}
