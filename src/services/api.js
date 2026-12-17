/**
 * NAVICOM Duo Lite 共通APIクライアント
 *
 * 【安全ルール】
 * - 書き込みを伴う通信は「見積作成・編集保存（status: "見積中" 固定）」のみ許可し、
 *   受注確定・見積中に戻す・一括書出し・削除・売上一覧シート生成は一切実装しません。
 * - GAS エンドポイントへの GET は CORS プリフライトを回避するため、
 *   カスタムヘッダーを一切付けずに素の fetch(url) で呼び出します。
 * - GAS への見積保存 POST はプリフライト回避のため
 *   Content-Type: text/plain;charset=utf-8 で送信します。
 * - 接続先 URL・API キーはすべて静的参照 import.meta.env.VITE_... から読み込みます。
 */

import { isEstimateEditable } from '../utils/estimateCalc.js'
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
      groupLabel: 'GAS 接続先（見積中のみ保存可）',
      key: 'VITE_GAS_MATERIAL_URL',
      label: '材料DB（GAS）',
      configured: Boolean(env.gasMaterialUrl),
      requiredFor: '材料DBタブの在庫表示・見積作成の材料フォールバック',
    },
    {
      group: 'gas',
      groupLabel: 'GAS 接続先（見積中のみ保存可）',
      key: 'VITE_GAS_ESTIMATE_URL',
      label: '見積履歴DB（GAS）',
      configured: Boolean(env.gasEstimateUrl),
      requiredFor: '見積履歴閲覧・売上集計・見積中のみ新規/編集保存',
    },
    {
      group: 'gas',
      groupLabel: 'GAS 接続先（見積中のみ保存可）',
      key: 'VITE_GAS_SALES_URL',
      label: '売上DB（GAS）',
      configured: Boolean(env.gasSalesUrl),
      requiredFor: '接続状態チェック（GETのみ・POSTなし）',
    },
    {
      group: 'materialMicroCms',
      groupLabel: '材料用 microCMS（見積作成の材料マスタ優先取得）',
      key: 'VITE_MICROCMS_SERVICE_DOMAIN',
      label: '材料用 microCMS ドメイン',
      configured: Boolean(env.materialMicroCmsDomain),
      requiredFor: '見積作成時の材料選択肢取得（未設定時はGASフォールバック）',
    },
    {
      group: 'materialMicroCms',
      groupLabel: '材料用 microCMS（見積作成の材料マスタ優先取得）',
      key: 'VITE_MICROCMS_API_KEY',
      label: '材料用 microCMS APIキー',
      configured: Boolean(env.materialMicroCmsApiKey),
      requiredFor: '見積作成時の材料選択肢取得（未設定時はGASフォールバック）',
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

// =========================================================
// 5. 見積作成・編集用：材料マスタ・加工方式取得（microCMS優先 ＋ GASフォールバック）
// =========================================================

export const MICROCMS_MATERIAL_IDS = {
  media: 'omepou7g7l4x',
  lami: 'eru4r8x0b',
  cutting: '55shr_o7gl69',
  retack: 'unyp-908t',
  glassFilm: '1dno308_j',
}

export const DEFAULT_PROCESSING_METHODS = [
  { name: '通常印刷', price: 800 },
  { name: '電飾用印刷', price: 1600 },
]

function classifyGasMaterialCategory(categoryText) {
  const text = String(categoryText ?? '').trim()
  if (!text) return null
  if (text.includes('ガラスフィルム')) return 'glassFilm'
  if (text.includes('メディア')) return 'media'
  if (text.includes('ラミネート') || text.includes('ラミ')) return 'lami'
  if (text.includes('カッティングシート') || text.includes('カッティング')) return 'cutting'
  if (text.includes('リタックシート') || text.includes('リタック')) return 'retack'
  return null
}

function formatMaterialOptionLabel(name, unitCost) {
  return `${name || '名称未設定'} - ${Number(unitCost || 0).toLocaleString()}円/m`
}

export function buildCatalogFromGas(gasMaterials = []) {
  const catalog = { media: [], lami: [], cutting: [], retack: [], glassFilm: [] }
  if (!Array.isArray(gasMaterials)) return catalog

  gasMaterials.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return
    const bucket = classifyGasMaterialCategory(item['材料区分'])
    if (!bucket) return

    const name = String(item['品名'] || item['品番'] || '').trim() || '名称未設定'
    const rawCost = item['仕入れ単価m']
    const hasCost =
      rawCost !== undefined && rawCost !== null && String(rawCost).trim() !== ''
    const unitCost = parseNumber(hasCost ? rawCost : item['販売単価']) ?? 0

    catalog[bucket].push({
      id: `gas-${bucket}-${item.rowNumber ?? idx}`,
      name,
      price: unitCost,
      displayName: formatMaterialOptionLabel(name, unitCost),
      width: parseNumber(item['幅']) ?? 0,
    })
  })

  return catalog
}

export function buildCatalogFromMicroCms(contents = []) {
  const catalog = { media: [], lami: [], cutting: [], retack: [], glassFilm: [] }
  if (!Array.isArray(contents)) return catalog

  contents.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return
    const matId = item.material?.id
    let bucket = null
    if (matId === MICROCMS_MATERIAL_IDS.media) bucket = 'media'
    else if (matId === MICROCMS_MATERIAL_IDS.lami) bucket = 'lami'
    else if (matId === MICROCMS_MATERIAL_IDS.cutting) bucket = 'cutting'
    else if (matId === MICROCMS_MATERIAL_IDS.retack) bucket = 'retack'
    else if (matId === MICROCMS_MATERIAL_IDS.glassFilm) bucket = 'glassFilm'
    if (!bucket) return

    const name = String(item.item_name || item.item_code || '').trim() || '名称未設定'
    // 仕入れ単価（cost_unit_price）を優先し、未定義・null のみ販売単価へフォールバック
    const rawCost =
      item.cost_unit_price !== undefined && item.cost_unit_price !== null
        ? item.cost_unit_price
        : item.selling_unit_price
    const unitCost = parseNumber(rawCost) ?? 0

    catalog[bucket].push({
      id: item.id || `cms-${bucket}-${idx}`,
      name,
      price: unitCost,
      displayName: formatMaterialOptionLabel(name, unitCost),
      width: parseNumber(item.width) ?? 0,
    })
  })

  return catalog
}

function countCatalogItems(catalog) {
  return (
    catalog.media.length +
    catalog.lami.length +
    catalog.cutting.length +
    catalog.retack.length +
    catalog.glassFilm.length
  )
}

/**
 * microCMS の materials を limit=100 + offset のページングループで全件取得
 */
async function fetchMicroCmsMaterialsAll(domain, apiKey) {
  const limit = 100
  const maxPages = 50
  let offset = 0
  const allContents = []

  for (let page = 0; page < maxPages; page += 1) {
    const url = `https://${encodeURIComponent(domain)}.microcms.io/api/v1/materials?limit=${limit}&offset=${offset}`
    let response
    try {
      response = await fetch(url, {
        headers: {
          'X-MICROCMS-API-KEY': apiKey,
        },
      })
    } catch {
      break
    }

    if (!response.ok) break

    let data
    try {
      data = await response.json()
    } catch {
      break
    }

    const contents = Array.isArray(data?.contents) ? data.contents : []
    allContents.push(...contents)

    const totalCount = parseNumber(data?.totalCount)
    if (contents.length < limit) break
    if (totalCount !== null && allContents.length >= totalCount) break

    offset += limit
  }

  return allContents
}

/**
 * GAS から加工方式（印刷方式）リストを動的取得（カスタムヘッダーなしGET）
 * 未設定・取得失敗・空レスポンス時はデフォルト2方式へフォールバック
 */
export async function fetchProcessingMethods() {
  const { gasMaterialUrl } = getEnvValues()
  if (!gasMaterialUrl) {
    return DEFAULT_PROCESSING_METHODS.map((m) => ({ ...m }))
  }

  try {
    const url = buildUrlWithParams(gasMaterialUrl, {
      action: 'getProcessingMethods',
    })
    // CORSプリフライト回避のためカスタムヘッダーなしで呼び出す
    const response = await fetch(url)
    if (!response.ok) {
      return DEFAULT_PROCESSING_METHODS.map((m) => ({ ...m }))
    }

    const rawText = await response.text()
    const parsed = JSON.parse(rawText)
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.data)
        ? parsed.data
        : Array.isArray(parsed?.methods)
          ? parsed.methods
          : []

    const mapped = rawList
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null
        const name = String(entry['加工方式'] ?? entry.name ?? '').trim()
        const price = parseNumber(entry['金額/m'] ?? entry.price)
        if (!name || price === null || price < 0) return null
        return { name, price }
      })
      .filter(Boolean)

    return mapped.length > 0
      ? mapped
      : DEFAULT_PROCESSING_METHODS.map((m) => ({ ...m }))
  } catch {
    return DEFAULT_PROCESSING_METHODS.map((m) => ({ ...m }))
  }
}

/**
 * 見積エディタ用の材料選択肢・加工方式を取得（microCMS優先 → GASフォールバック）
 */
export async function fetchEstimateMaterialCatalog(cachedGasMaterials = []) {
  const { materialMicroCmsDomain, materialMicroCmsApiKey } = getEnvValues()
  const processingMethodsPromise = fetchProcessingMethods()

  // 1) microCMS（材料用）が設定されていればページング全件取得を優先
  if (materialMicroCmsDomain && materialMicroCmsApiKey) {
    const [contents, processingMethods] = await Promise.all([
      fetchMicroCmsMaterialsAll(materialMicroCmsDomain, materialMicroCmsApiKey),
      processingMethodsPromise,
    ])
    const cmsCatalog = buildCatalogFromMicroCms(contents)
    if (countCatalogItems(cmsCatalog) > 0) {
      return {
        ...cmsCatalog,
        processingMethods,
        source: 'microcms',
        sourceLabel: 'microCMS（材料マスタ）',
        warning: '',
      }
    }
  }

  // 2) フォールバック：取得済みGAS材料一覧、未取得ならGASからGET
  let gasList = Array.isArray(cachedGasMaterials) ? cachedGasMaterials : []
  if (gasList.length === 0) {
    const gasRes = await fetchMaterials()
    if (gasRes.ok && Array.isArray(gasRes.data)) {
      gasList = gasRes.data
    }
  }

  const processingMethods = await processingMethodsPromise
  const gasCatalog = buildCatalogFromGas(gasList)
  if (countCatalogItems(gasCatalog) > 0) {
    return {
      ...gasCatalog,
      processingMethods,
      source: 'gas',
      sourceLabel: 'GAS 材料DB（フォールバック）',
      warning: '',
    }
  }

  return {
    media: [],
    lami: [],
    cutting: [],
    retack: [],
    glassFilm: [],
    processingMethods,
    source: 'empty',
    sourceLabel: '未取得',
    warning:
      '材料リストを取得できませんでした。環境変数（microCMS または VITE_GAS_MATERIAL_URL）を確認してください。',
  }
}

// =========================================================
// 6. 得意先（納入場所）候補の取得（見積履歴＋GAS getCustomers任意統合）
// =========================================================

export async function fetchCustomerSuggestions(cachedEstimates = []) {
  const set = new Set()

  if (Array.isArray(cachedEstimates)) {
    for (const est of cachedEstimates) {
      const place = String(est?.deliveryPlace ?? '').trim()
      if (place) set.add(place)
    }
  }

  const { gasEstimateUrl } = getEnvValues()
  if (gasEstimateUrl) {
    try {
      const url = buildUrlWithParams(gasEstimateUrl, { action: 'getCustomers' })
      const response = await fetch(url)
      if (response.ok) {
        const text = await response.text()
        const json = JSON.parse(text)
        const list = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json?.customers)
              ? json.customers
              : []
        for (const entry of list) {
          if (typeof entry === 'string') {
            const v = entry.trim()
            if (v) set.add(v)
          } else if (entry && typeof entry === 'object') {
            const v = String(
              entry.deliveryPlace || entry.name || entry.customerName || '',
            ).trim()
            if (v) set.add(v)
          }
        }
      }
    } catch {
      // 未対応・エラー時は静かにスキップし、見積履歴由来の候補を使用
    }
  }

  return Array.from(set).sort((a, b) => a.localeCompare(b, 'ja'))
}

// =========================================================
// 7. 見積の安全保存（PC版 doPost 互換・ステータス "見積中" 固定・二重チェック）
// =========================================================

export async function saveEstimateToGas(payload, originalEstimate = null) {
  // 【安全ガードレール 二重チェック】
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: '保存データが不正です。' }
  }

  if (payload.status !== '見積中') {
    return {
      ok: false,
      blocked: true,
      error: '安全制限：スマホ版から保存できるステータスは「見積中」のみです。',
    }
  }

  // 既存案件の上書き時は「見積中」かつ受注番号・書出月なしを二重確認
  if (originalEstimate) {
    if (!isEstimateEditable(originalEstimate)) {
      return {
        ok: false,
        blocked: true,
        error:
          '安全制限：「見積中」以外の案件、または受注番号・書出月が登録済みの案件は上書き保存できません。',
      }
    }
  }

  // ペイロード側に orderNumber が混入していた場合も拒否
  if (String(payload.orderNumber ?? '').trim() !== '') {
    return {
      ok: false,
      blocked: true,
      error: '安全制限：受注番号が設定済みのデータはスマホ版から送信できません。',
    }
  }

  const projectName = String(payload.projectName ?? '').trim()
  if (!projectName) {
    return { ok: false, error: '物件名を入力してください。' }
  }

  const { gasEstimateUrl } = getEnvValues()
  if (!gasEstimateUrl) {
    return {
      ok: false,
      unconfigured: true,
      envVar: 'VITE_GAS_ESTIMATE_URL',
      error: '未設定（VITE_GAS_ESTIMATE_URL）のため保存できません。',
    }
  }

  // ホワイトリスト形式でPC版 doPost 互換ペイロードを確定（statusは必ず "見積中" 固定）
  const safePayload = {
    estimateId: String(payload.estimateId || '').trim(),
    projectName,
    customerCode: String(payload.customerCode || '').trim() || 'N1999',
    deliveryPlace: String(payload.deliveryPlace || '').trim(),
    projectGrandTotal: Number(payload.projectGrandTotal) || 0,
    orderGrandTotal: Number(payload.orderGrandTotal) || 0,
    signs: Array.isArray(payload.signs) ? payload.signs : [],
    options: Array.isArray(payload.options) ? payload.options : [],
    transports: Array.isArray(payload.transports) ? payload.transports : [],
    status: '見積中',
    // 新規 "見積中" 保存時は ""、既存 "見積中" 編集時は元の estimate.category || "" をそのまま保持
    productCategory: String(payload.productCategory ?? '').trim(),
  }

  let response
  try {
    // CORSプリフライト回避のため Content-Type: text/plain;charset=utf-8 を指定
    response = await fetch(gasEstimateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(safePayload),
    })
  } catch {
    return {
      ok: false,
      error: '保存通信に失敗しました。ネットワーク接続またはGAS公開設定を確認してください。',
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      error: `保存サーバーからエラー応答（HTTP ${response.status}）が返されました。`,
    }
  }

  let rawText = ''
  try {
    rawText = await response.text()
  } catch {
    return { ok: false, error: '保存応答の読み取りに失敗しました。' }
  }

  let resultJson = null
  try {
    resultJson = JSON.parse(rawText)
  } catch {
    const looksLikeHtml = /<!doctype|<html/i.test(rawText)
    return {
      ok: false,
      error: looksLikeHtml
        ? 'GASからHTML応答が返されました。デプロイ権限やdoPost設定を確認してください。'
        : '保存応答のJSON解析に失敗しました。',
    }
  }

  if (resultJson?.status === 'error') {
    return {
      ok: false,
      error: resultJson.message || 'GAS側で保存エラーが返されました。',
    }
  }

  const savedId =
    resultJson?.estimateId ||
    resultJson?.data?.estimateId ||
    safePayload.estimateId
  const createdAt =
    resultJson?.createdAt ||
    resultJson?.data?.createdAt ||
    resultJson?.date ||
    ''
  const updatedAt =
    resultJson?.updatedAt ||
    resultJson?.data?.updatedAt ||
    new Date().toISOString()

  return {
    ok: true,
    estimateId: savedId,
    createdAt,
    updatedAt,
    savedPayload: {
      ...safePayload,
      estimateId: savedId,
    },
  }
}

