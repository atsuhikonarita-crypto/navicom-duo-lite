/**
 * NAVICOM Duo Lite 共通APIクライアント（完全閲覧専用・GET通信のみ）
 *
 * 【安全ルール】
 * - すべての通信は閲覧専用の GET のみ行い、スプレッドシート等を書き換える POST は実装しません。
 * - GAS エンドポイントへの GET は CORS プリフライトを回避するため、
 *   カスタムヘッダーを一切付けずに素の fetch(url) で呼び出します。
 * - 接続先 URL・API キーはすべて import.meta.env.VITE_... から読み込みます。
 */

import { parseNumber, parseYearMonth, toGasDateQuery } from '../utils/format.js'

function trimEnv(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * すべての環境変数を静的参照（import.meta.env.VITE_...）で読み込む
 * ※Viteの本番ビルドで確実に置換されるよう動的キー参照は使用しない
 */
function getEnvValues() {
  return {
    // 既存GAS（変更なし）
    gasMaterialUrl: trimEnv(import.meta.env.VITE_GAS_MATERIAL_URL),
    gasEstimateUrl: trimEnv(import.meta.env.VITE_GAS_ESTIMATE_URL),
    gasSalesUrl: trimEnv(import.meta.env.VITE_GAS_SALES_URL),
    // 材料DB用 microCMS（将来の見積機能・高速取得向け設定枠）
    materialMicroCmsDomain: trimEnv(import.meta.env.VITE_MICROCMS_SERVICE_DOMAIN),
    materialMicroCmsApiKey: trimEnv(import.meta.env.VITE_MICROCMS_API_KEY),
    // 月次報告用 microCMS（売上集計タブの任意連携用）
    monthlyMicroCmsDomain: trimEnv(import.meta.env.VITE_MONTHLY_MICROCMS_DOMAIN),
    monthlyMicroCmsApiKey: trimEnv(import.meta.env.VITE_MONTHLY_MICROCMS_API_KEY),
  }
}

/**
 * 将来の見積機能・材料高速取得に向けた材料用 microCMS 設定有無の判定
 * （現在の材料DBタブ一覧・在庫表示は引き続き VITE_GAS_MATERIAL_URL を参照）
 */
export function isMaterialMicroCmsConfigured() {
  const { materialMicroCmsDomain, materialMicroCmsApiKey } = getEnvValues()
  return Boolean(materialMicroCmsDomain && materialMicroCmsApiKey)
}

/**
 * 設定画面や状態表示向けに、各環境変数の設定有無を返す（計7項目）
 * （セキュリティ上、APIキーやURLの生値は返却しない）
 */
export function getEnvConfigStatus() {
  const env = getEnvValues()
  return [
    {
      group: 'gas',
      groupLabel: 'GAS 接続先（閲覧専用）',
      key: 'VITE_GAS_MATERIAL_URL',
      label: '材料DB（GAS）',
      configured: Boolean(env.gasMaterialUrl),
      requiredFor: '材料DBタブの一覧・在庫（在庫m／在庫金額）表示',
    },
    {
      group: 'gas',
      groupLabel: 'GAS 接続先（閲覧専用）',
      key: 'VITE_GAS_ESTIMATE_URL',
      label: '見積履歴DB（GAS）',
      configured: Boolean(env.gasEstimateUrl),
      requiredFor: '見積履歴タブ・売上集計タブの閲覧',
    },
    {
      group: 'gas',
      groupLabel: 'GAS 接続先（閲覧専用）',
      key: 'VITE_GAS_SALES_URL',
      label: '売上DB（GAS）',
      configured: Boolean(env.gasSalesUrl),
      requiredFor: '接続状態チェック（GETのみ）',
    },
    {
      group: 'materialMicroCms',
      groupLabel: '材料用 microCMS（将来拡張・高速取得用）',
      key: 'VITE_MICROCMS_SERVICE_DOMAIN',
      label: '材料用 microCMS ドメイン',
      configured: Boolean(env.materialMicroCmsDomain),
      requiredFor: '将来の見積・材料高速取得向け設定',
    },
    {
      group: 'materialMicroCms',
      groupLabel: '材料用 microCMS（将来拡張・高速取得用）',
      key: 'VITE_MICROCMS_API_KEY',
      label: '材料用 microCMS APIキー',
      configured: Boolean(env.materialMicroCmsApiKey),
      requiredFor: '将来の見積・材料高速取得向け設定',
    },
    {
      group: 'monthlyMicroCms',
      groupLabel: '月次報告用 microCMS（売上集計 任意連携）',
      key: 'VITE_MONTHLY_MICROCMS_DOMAIN',
      label: '月次報告用 microCMS ドメイン',
      configured: Boolean(env.monthlyMicroCmsDomain),
      requiredFor: '売上集計タブの月次目標・実績連携（任意）',
    },
    {
      group: 'monthlyMicroCms',
      groupLabel: '月次報告用 microCMS（売上集計 任意連携）',
      key: 'VITE_MONTHLY_MICROCMS_API_KEY',
      label: '月次報告用 microCMS APIキー',
      configured: Boolean(env.monthlyMicroCmsApiKey),
      requiredFor: '売上集計タブの月次目標・実績連携（任意）',
    },
  ]
}

/**
 * URL にクエリパラメータを安全に付与する
 */
function buildUrlWithParams(baseUrl, params = {}) {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && String(value).trim() !== '',
  )
  if (entries.length === 0) return baseUrl

  const query = entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
  const separator = baseUrl.includes('?') ? '&' : '?'
  return `${baseUrl}${separator}${query}`
}

/**
 * GAS へカスタムヘッダーなしの GET 通信を行い、JSON レスポンスを安全に解析する
 */
async function fetchGasJson(url, envVarName) {
  let response
  try {
    // CORSプリフライト回避のため、不要なヘッダーやオプションを付けず素の fetch(url) で呼び出す
    response = await fetch(url)
  } catch {
    return {
      ok: false,
      error: `通信に失敗しました。ネットワーク接続または ${envVarName} の公開設定を確認してください。`,
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      error: `サーバーからエラー応答（HTTP ${response.status}）が返されました。`,
    }
  }

  let rawText
  try {
    rawText = await response.text()
  } catch {
    return {
      ok: false,
      error: '応答データの読み取りに失敗しました。',
    }
  }

  let payload
  try {
    payload = JSON.parse(rawText)
  } catch {
    const looksLikeHtml = /<!doctype|<html/i.test(rawText)
    return {
      ok: false,
      error: looksLikeHtml
        ? 'JSON形式ではなくHTML応答が返されました。GASのデプロイ権限（「全員」アクセス可）やURLを確認してください。'
        : '応答データのJSON解析に失敗しました。',
    }
  }

  // 配列直返しにも対応しつつ、標準形式 { status: "success", data: [...] } を優先解釈
  if (Array.isArray(payload)) {
    return { ok: true, data: payload }
  }

  if (payload && typeof payload === 'object') {
    if (payload.status === 'error') {
      return {
        ok: false,
        error: payload.message || 'GAS側でエラーが返されました。',
      }
    }
    if (Array.isArray(payload.data)) {
      return { ok: true, data: payload.data }
    }
    if (payload.status === 'success' && payload.data === undefined) {
      return { ok: true, data: [] }
    }
  }

  return {
    ok: false,
    error: '想定外のレスポンス形式でした（data配列が見つかりません）。',
  }
}

/**
 * 1. 材料DB一覧を取得（GET・クエリなし）
 */
export async function fetchMaterials() {
  const { gasMaterialUrl } = getEnvValues()
  if (!gasMaterialUrl) {
    return {
      ok: false,
      unconfigured: true,
      envVar: 'VITE_GAS_MATERIAL_URL',
      error: '未設定（VITE_GAS_MATERIAL_URL）',
    }
  }

  return fetchGasJson(gasMaterialUrl, 'VITE_GAS_MATERIAL_URL')
}

/**
 * 2. 見積履歴DB一覧を取得（GET・期間指定または全件）
 */
export async function fetchEstimates({ startDate, endDate, fetchAll = false } = {}) {
  const { gasEstimateUrl } = getEnvValues()
  if (!gasEstimateUrl) {
    return {
      ok: false,
      unconfigured: true,
      envVar: 'VITE_GAS_ESTIMATE_URL',
      error: '未設定（VITE_GAS_ESTIMATE_URL）',
    }
  }

  const targetUrl = fetchAll
    ? gasEstimateUrl
    : buildUrlWithParams(gasEstimateUrl, {
        startDate: toGasDateQuery(startDate),
        endDate: toGasDateQuery(endDate),
      })

  return fetchGasJson(targetUrl, 'VITE_GAS_ESTIMATE_URL')
}

/**
 * 3. 売上DB GAS の接続状態チェック（明示ボタン押下時のみ・GET専用）
 * シート生成等の POST は絶対に呼び出さない。
 */
export async function checkSalesGasConnection() {
  const { gasSalesUrl } = getEnvValues()
  if (!gasSalesUrl) {
    return {
      status: 'unconfigured',
      title: '未設定（VITE_GAS_SALES_URL）',
      detail: '環境変数 VITE_GAS_SALES_URL が未設定のため接続チェックを実行できません。',
    }
  }

  let response
  try {
    response = await fetch(gasSalesUrl)
  } catch {
    return {
      status: 'error',
      title: '接続エラー',
      detail:
        'GASへのGET通信がブロックされたか、ネットワークに接続できませんでした（CORS設定・デプロイ状態を確認してください）。',
    }
  }

  let rawText = ''
  try {
    rawText = await response.text()
  } catch {
    return {
      status: 'error',
      title: `応答読み取りエラー（HTTP ${response.status}）`,
      detail: 'サーバー応答の本文を取得できませんでした。',
    }
  }

  // JSONとして解釈できる場合
  try {
    const json = JSON.parse(rawText)
    const summary =
      json?.message ||
      (json?.status ? `status: ${json.status}` : 'JSON応答を受信しました')
    return {
      status: response.ok ? 'ok' : 'notice',
      title: response.ok ? 'GET応答を確認しました' : `応答あり（HTTP ${response.status}）`,
      detail: `${summary}（閲覧専用チェックのためシート書出しは実行していません）`,
    }
  } catch {
    // GAS で doGet が未実装の場合は HTML エラー画面が返るため安全に案内する
    const isDoGetMissing =
      /doGet/i.test(rawText) || /Script function not found/i.test(rawText)
    if (isDoGetMissing) {
      return {
        status: 'notice',
        title: 'エンドポイント到達確認（doGet 未実装）',
        detail:
          'VITE_GAS_SALES_URL には到達できましたが、GET用ハンドラ（doGet）が未実装のため閲覧応答はありません。売上集計は見積履歴DBから正常に算出されます。',
      }
    }

    return {
      status: 'notice',
      title: `応答を確認（HTTP ${response.status}）`,
      detail:
        'JSON以外の応答が返されました（GET未対応または認証が必要な設定の可能性があります）。',
    }
  }
}

/**
 * microCMS の単一エンドポイントへ静かに GET を試みる（任意連携用）
 * 404・権限エラー・通信失敗時は警告を出さず null を返す
 */
async function fetchMicroCmsEndpointSilent(domain, apiKey, endpoint) {
  const url = `https://${encodeURIComponent(domain)}.microcms.io/api/v1/${endpoint}?limit=100`
  try {
    const response = await fetch(url, {
      headers: {
        'X-MICROCMS-API-KEY': apiKey,
      },
    })
    if (!response.ok) return null
    const data = await response.json()
    return data
  } catch {
    return null
  }
}

/**
 * microCMS のレコードから対象月（YYYY-MM）に一致する目標額・実績情報を柔軟に抽出
 */
function extractTargetFromRecords(records, targetYm) {
  if (!Array.isArray(records) || !targetYm) return null
  const [targetYearStr, targetMonthStr] = targetYm.split('-')
  const targetYear = Number(targetYearStr)
  const targetMonth = Number(targetMonthStr)

  const matchRecord = records.find((item) => {
    if (!item || typeof item !== 'object') return false

    // 年月フィールド候補
    const ymCandidates = [
      item.month,
      item.yearMonth,
      item.targetMonth,
      item.reportMonth,
      item.date,
      item.ym,
    ]
    for (const candidate of ymCandidates) {
      if (parseYearMonth(candidate) === targetYm) return true
    }

    // year + month 分割フィールド候補
    const recYear = parseNumber(item.year ?? item.fiscalYear)
    const recMonth = parseNumber(item.monthNumber ?? item.month)
    if (recYear === targetYear && recMonth === targetMonth) return true

    return false
  })

  if (!matchRecord) return null

  const targetAmount =
    parseNumber(
      matchRecord.targetSales ??
        matchRecord.salesTarget ??
        matchRecord.targetAmount ??
        matchRecord.target ??
        matchRecord.goal ??
        matchRecord.budget,
    ) ?? null

  const reportedSales =
    parseNumber(
      matchRecord.actualSales ??
        matchRecord.salesActual ??
        matchRecord.actualAmount ??
        matchRecord.sales,
    ) ?? null

  if (targetAmount === null && reportedSales === null) return null

  return {
    targetAmount,
    reportedSales,
    note: matchRecord.memo || matchRecord.note || matchRecord.comment || '',
  }
}

/**
 * year-settings の構造（年度ごとの月別目標など）から対象月の目標を抽出
 */
function extractTargetFromYearSettings(payload, targetYm) {
  if (!payload || !targetYm) return null
  const records = Array.isArray(payload.contents)
    ? payload.contents
    : Array.isArray(payload)
      ? payload
      : [payload]

  const [targetYearStr, targetMonthStr] = targetYm.split('-')
  const targetYear = Number(targetYearStr)
  const targetMonth = Number(targetMonthStr)

  for (const item of records) {
    if (!item || typeof item !== 'object') continue

    // 配列フィールド（monthlyTargets / months 等）を持つ場合
    const nestedLists = [item.monthlyTargets, item.months, item.targets]
    for (const list of nestedLists) {
      const found = extractTargetFromRecords(list, targetYm)
      if (found) return found
    }

    // 年度が一致し、month1..month12 / m1..m12 などのキーを持つ場合
    const recYear = parseNumber(item.year ?? item.fiscalYear)
    if (recYear === targetYear) {
      const monthVal = parseNumber(
        item[`month${targetMonth}`] ??
          item[`m${targetMonth}`] ??
          item[`target_${targetMonth}`] ??
          item[`target${targetMonth}`],
      )
      if (monthVal !== null) {
        return { targetAmount: monthVal, reportedSales: null, note: '' }
      }
      // 年間目標のみ設定されている場合は月割り参照にせずそのままスキップ
    }
  }

  return null
}

/**
 * 4. 月次報告用 microCMS（year-settings / monthly-reports）の任意連携データ取得
 * VITE_MONTHLY_MICROCMS_DOMAIN と VITE_MONTHLY_MICROCMS_API_KEY が設定済みの場合のみ実行し、
 * 404・権限エラー・未設定時は一切エラー表示せず静かに { available: false } を返す
 */
export async function fetchMicroCmsRawData() {
  const { monthlyMicroCmsDomain, monthlyMicroCmsApiKey } = getEnvValues()
  if (!monthlyMicroCmsDomain || !monthlyMicroCmsApiKey) {
    return { available: false, monthlyPayload: null, yearSettingsPayload: null }
  }

  const [monthlyPayload, yearSettingsPayload] = await Promise.all([
    fetchMicroCmsEndpointSilent(
      monthlyMicroCmsDomain,
      monthlyMicroCmsApiKey,
      'monthly-reports',
    ),
    fetchMicroCmsEndpointSilent(
      monthlyMicroCmsDomain,
      monthlyMicroCmsApiKey,
      'year-settings',
    ),
  ])

  return {
    available: Boolean(monthlyPayload || yearSettingsPayload),
    monthlyPayload,
    yearSettingsPayload,
  }
}

/**
 * メモリ保持済みの microCMS レスポンスから対象月（YYYY-MM）の目標・実績を抽出
 */
export function resolveMicroCmsTargetForMonth(rawData, targetYm) {
  if (!rawData?.available || !targetYm) {
    return { available: false, hasTargetForMonth: false, targetAmount: null, reportedSales: null, note: '' }
  }

  const monthlyRecords = Array.isArray(rawData.monthlyPayload?.contents)
    ? rawData.monthlyPayload.contents
    : Array.isArray(rawData.monthlyPayload)
      ? rawData.monthlyPayload
      : []

  const fromMonthly = extractTargetFromRecords(monthlyRecords, targetYm)
  const fromYear = extractTargetFromYearSettings(rawData.yearSettingsPayload, targetYm)

  const targetAmount = fromMonthly?.targetAmount ?? fromYear?.targetAmount ?? null
  const reportedSales = fromMonthly?.reportedSales ?? null
  const note = fromMonthly?.note || fromYear?.note || ''

  return {
    available: true,
    hasTargetForMonth: targetAmount !== null || reportedSales !== null,
    targetAmount,
    reportedSales,
    note,
  }
}
