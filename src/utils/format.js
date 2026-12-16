/**
 * 業務DBデータの防御的な整形・パース・集計用ユーティリティ
 * 既存スプレッドシートデータに欠損・型揺れ・日付形式の揺れがあっても
 * 例外を発生させず安全に表示できるように設計しています。
 */

/**
 * 数値または数値風の文字列（カンマ・円記号等を含む）を安全に数値へ変換
 * 変換不能・空値の場合は null を返す
 */
export function parseNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null

  const normalized = text
    .replace(/[¥￥円,\s]/g, '')
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/．/g, '.')
    .replace(/－/g, '-')

  if (!normalized || normalized === '-' || normalized === '.') return null
  const num = Number(normalized)
  return Number.isFinite(num) ? num : null
}

/**
 * 金額をカンマ区切り＋円表記に整形（未設定・不正値は「—」）
 */
export function formatCurrency(value, fallback = '—') {
  const num = parseNumber(value)
  if (num === null) return fallback
  return `${Math.round(num).toLocaleString('ja-JP')}円`
}

/**
 * 数値をカンマ区切りで整形し、必要に応じて単位を付与
 */
export function formatNumber(value, unit = '', fallback = '—') {
  const num = parseNumber(value)
  if (num === null) return fallback
  const formatted = Number.isInteger(num)
    ? num.toLocaleString('ja-JP')
    : num.toLocaleString('ja-JP', { maximumFractionDigits: 2 })
  return unit ? `${formatted}${unit}` : formatted
}

/**
 * 文字列を安全に表示用テキストへ変換
 */
export function formatText(value, fallback = '—') {
  if (value === null || value === undefined) return fallback
  const text = String(value).trim()
  return text ? text : fallback
}

/**
 * 2桁ゼロ埋め
 */
function pad2(num) {
  return String(num).padStart(2, '0')
}

/**
 * 日付形式の揺れ（YYYY/MM/DD, YYYY-MM-DD, ISO8601, YYYY年M月D日 等）を吸収して解析
 */
export function parseDateFlexible(value) {
  if (value === null || value === undefined || value === '') return null

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear()
    const month = value.getMonth() + 1
    const day = value.getDate()
    return {
      year,
      month,
      day,
      ym: `${year}-${pad2(month)}`,
      display: `${year}/${pad2(month)}/${pad2(day)}`,
      timestamp: value.getTime(),
    }
  }

  const raw = String(value).trim()
  if (!raw) return null

  // YYYY/M/D, YYYY-M-D, YYYY.M.D, YYYY年M月D日（時刻付きも許容）
  const ymdMatch = raw.match(
    /^(\d{4})[/\-.年](\d{1,2})[/\-.月](\d{1,2})(?:日)?(?:[T\s].*)?$/,
  )
  if (ymdMatch) {
    const year = Number(ymdMatch[1])
    const month = Number(ymdMatch[2])
    const day = Number(ymdMatch[3])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const date = new Date(year, month - 1, day)
      if (!Number.isNaN(date.getTime())) {
        return {
          year,
          month,
          day,
          ym: `${year}-${pad2(month)}`,
          display: `${year}/${pad2(month)}/${pad2(day)}`,
          timestamp: date.getTime(),
        }
      }
    }
  }

  // ISO8601 など Date.parse で解決できる形式
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear()
    const month = parsed.getMonth() + 1
    const day = parsed.getDate()
    return {
      year,
      month,
      day,
      ym: `${year}-${pad2(month)}`,
      display: `${year}/${pad2(month)}/${pad2(day)}`,
      timestamp: parsed.getTime(),
    }
  }

  return null
}

/**
 * 日付を YYYY/MM/DD 形式で安全に表示（解析不能時は元の文字列または「—」）
 */
export function formatDateDisplay(value, fallback = '—') {
  if (value === null || value === undefined) return fallback
  const parsed = parseDateFlexible(value)
  if (parsed) return parsed.display
  const text = String(value).trim()
  return text || fallback
}

/**
 * 年月文字列（YYYY-MM, YYYY/MM, YYYY年M月, YYYYMM など）から YYYY-MM を抽出
 */
export function parseYearMonth(value) {
  if (value === null || value === undefined || value === '') return null
  const parsedFull = parseDateFlexible(value)
  if (parsedFull) return parsedFull.ym

  const raw = String(value).trim()
  const ymMatch = raw.match(/^(\d{4})[/\-.年](\d{1,2})(?:月)?$/)
  if (ymMatch) {
    const year = Number(ymMatch[1])
    const month = Number(ymMatch[2])
    if (month >= 1 && month <= 12) {
      return `${year}-${pad2(month)}`
    }
  }

  const compactMatch = raw.match(/^(\d{4})(\d{2})$/)
  if (compactMatch) {
    const year = Number(compactMatch[1])
    const month = Number(compactMatch[2])
    if (month >= 1 && month <= 12) {
      return `${year}-${pad2(month)}`
    }
  }

  return null
}

/**
 * YYYY-MM を「YYYY年M月」表記へ整形
 */
export function formatYearMonthLabel(ym) {
  if (!ym || typeof ym !== 'string') return '対象月不明'
  const match = ym.match(/^(\d{4})-(\d{2})$/)
  if (!match) return ym
  return `${match[1]}年${Number(match[2])}月`
}

/**
 * Date を input[type="date"] 用の YYYY-MM-DD へ変換
 */
export function toInputDateString(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/**
 * input[type="date"] の YYYY-MM-DD を GAS クエリ用の YYYY/MM/DD へ変換
 */
export function toGasDateQuery(inputDate) {
  if (!inputDate) return ''
  return String(inputDate).trim().replace(/-/g, '/')
}

/**
 * プリセット期間（今月 / 直近1か月 / 直近3か月）の開始日・終了日を生成
 */
export function createDatePreset(preset) {
  const now = new Date()
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let start

  if (preset === 'thisMonth') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
  } else if (preset === '1month') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
  } else {
    // 既定：直近3か月分
    start = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate())
  }

  return {
    startDate: toInputDateString(start),
    endDate: toInputDateString(end),
  }
}

/**
 * 見積レコードから集計対象月（YYYY-MM）を判定
 * 優先順位：orderDate → date → exportMonth
 */
export function getEstimateTargetYearMonth(estimate) {
  if (!estimate || typeof estimate !== 'object') return null
  return (
    parseYearMonth(estimate.orderDate) ||
    parseYearMonth(estimate.date) ||
    parseYearMonth(estimate.exportMonth)
  )
}

/**
 * 見積レコードから売上計算用の金額を取得
 * orderGrandTotal が有効な正の値なら優先し、0や未設定時は grandTotal を参照
 */
export function getEstimateEffectiveAmount(estimate) {
  if (!estimate || typeof estimate !== 'object') return 0
  const orderTotal = parseNumber(estimate.orderGrandTotal)
  if (orderTotal !== null && orderTotal > 0) {
    return orderTotal
  }
  const grandTotal = parseNumber(estimate.grandTotal)
  return grandTotal !== null ? grandTotal : 0
}

/**
 * signs / options / transports 配列を防御的に正規化
 * JSON文字列・配列・単一オブジェクト・nullいずれでも配列で返す
 */
export function normalizeDetailArray(value) {
  if (Array.isArray(value)) return value.filter((item) => item !== null && item !== undefined)
  if (value === null || value === undefined || value === '') return []

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          return parsed.filter((item) => item !== null && item !== undefined)
        }
        if (parsed && typeof parsed === 'object') {
          return [parsed]
        }
      } catch {
        // JSONとして壊れている場合はプレーンテキスト1件として安全に返す
      }
    }
    return [trimmed]
  }

  if (typeof value === 'object') {
    return [value]
  }

  return [String(value)]
}

/**
 * 現在時刻を HH:MM 表記で返す（最終更新時刻表示用）
 */
export function formatTimeStamp(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/**
 * 今月の YYYY-MM 文字列を返す
 */
export function getCurrentYearMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`
}
