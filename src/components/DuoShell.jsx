import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { MENU_SECTIONS } from '../data/navigation.js'
import {
  checkSalesGasConnection,
  fetchCustomerSuggestions,
  fetchEstimateMaterialCatalog,
  fetchEstimates,
  fetchMaterials,
  fetchMicroCmsRawData,
} from '../services/api.js'
import {
  createEmptyEstimateDraft,
  DEFAULT_PROCESSING_METHODS,
  isEstimateEditable,
  normalizeEstimateToDraft,
} from '../utils/estimateCalc.js'
import { createDatePreset, formatTimeStamp } from '../utils/format.js'
import EstimateEditor from './EstimateEditor.jsx'
import { getEstimateKey, useEstimatesTabContent } from './EstimatesPane.jsx'
import {
  BrandMark,
  CheckCircleIcon,
  ChevronLeftIcon,
  CloseIcon,
  LockIcon,
  MenuIcon,
} from './Icons.jsx'
import { useMaterialsTabContent } from './MaterialsPane.jsx'
import { useSalesTabContent } from './SalesPane.jsx'
import { useSettingsTabContent } from './SettingsPane.jsx'
import './DuoShell.css'

// iPhone Duo内側大画面（2ペイン）と外側画面（片手1ペイン）の切り替え幅
const TWO_PANE_QUERY = '(min-width: 768px)'

function subscribeTwoPane(onStoreChange) {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {}
  }
  const mediaQuery = window.matchMedia(TWO_PANE_QUERY)
  mediaQuery.addEventListener('change', onStoreChange)
  return () => mediaQuery.removeEventListener('change', onStoreChange)
}

function getTwoPaneSnapshot() {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false
  }
  return window.matchMedia(TWO_PANE_QUERY).matches
}

const INITIAL_RESOURCE_STATE = {
  data: [],
  loading: false,
  loaded: false,
  error: null,
  unconfigured: false,
  envVar: '',
  lastFetchedAt: '',
}

const INITIAL_MATERIAL_CATALOG = {
  media: [],
  lami: [],
  cutting: [],
  retack: [],
  glassFilm: [],
  processingMethods: DEFAULT_PROCESSING_METHODS,
  source: '',
  sourceLabel: '',
  warning: '',
  loading: false,
  loaded: false,
}

/**
 * 認証通過後の「NAVICOM Duo Lite」トップ画面シェル
 * - 外側画面（< 768px）：上部ヘッダー＋カード一覧⇔詳細画面（新規見積はフォーム＋サマリー）＋下部片手5タブメニューバー
 * - 内側大画面（>= 768px）：左業務メニュー＆一覧／フォームペイン＋右詳細／サマリーペインの常時2ペイン表示
 * - 「新規見積」は業務メニュー独立項目として提供し、既存「見積中」案件の編集は見積履歴詳細から遷移（ステータスは見積中固定）
 */
export default function DuoShell({ onLock }) {
  const [activeSectionId, setActiveSectionId] = useState('estimates')
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const [selectedEstimateKey, setSelectedEstimateKey] = useState(null)
  const [newEstimateDraft, setNewEstimateDraft] = useState(null)
  const [editorSession, setEditorSession] = useState(null) // null | { initialDraft, originalEstimate }（既存「見積中」編集用）
  const [saveNotice, setSaveNotice] = useState('')

  const isTwoPane = useSyncExternalStore(
    subscribeTwoPane,
    getTwoPaneSnapshot,
    () => false,
  )

  // 見積履歴DB（初期期間：直近3か月）
  const [estimateQuery, setEstimateQuery] = useState(() => ({
    preset: '3months',
    fetchAll: false,
    ...createDatePreset('3months'),
  }))
  const [estimateState, setEstimateState] = useState(INITIAL_RESOURCE_STATE)

  // 材料DB（在庫表示用GASデータ）
  const [materialState, setMaterialState] = useState(INITIAL_RESOURCE_STATE)

  // 見積エディタ用の材料選択肢（microCMS優先＋GASフォールバック）
  const [estimateMaterialCatalog, setEstimateMaterialCatalog] = useState(
    INITIAL_MATERIAL_CATALOG,
  )

  // 得意先（納入場所）サジェスト候補
  const [customerSuggestions, setCustomerSuggestions] = useState([])

  // microCMS任意連携（月次目標用・静かにメモリキャッシュ）
  const [microCmsState, setMicroCmsState] = useState({
    data: null,
    loaded: false,
  })

  // 売上DB GAS 接続チェック（明示ボタン押下時のみGET実行）
  const [salesCheckState, setSalesCheckState] = useState({
    loading: false,
    result: null,
  })

  // 重複リクエスト防止・最新リクエスト識別用Ref
  const estimateReqIdRef = useRef(0)
  const materialReqIdRef = useRef(0)
  const estimateFetchedRef = useRef(false)
  const materialFetchedRef = useRef(false)
  const microCmsFetchedRef = useRef(false)
  const catalogFetchedRef = useRef(false)
  const noticeTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    }
  }, [])

  const showSaveNotice = useCallback((message) => {
    setSaveNotice(message)
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = setTimeout(() => {
      setSaveNotice('')
    }, 4500)
  }, [])

  const loadEstimates = useCallback(async (queryParams) => {
    const reqId = ++estimateReqIdRef.current
    estimateFetchedRef.current = true
    setEstimateState((prev) => ({
      ...prev,
      loading: true,
      error: null,
      unconfigured: false,
    }))

    const result = await fetchEstimates(queryParams)
    if (reqId !== estimateReqIdRef.current) return

    if (result.ok) {
      setEstimateState({
        data: result.data,
        loading: false,
        loaded: true,
        error: null,
        unconfigured: false,
        envVar: '',
        lastFetchedAt: formatTimeStamp(),
      })
    } else {
      setEstimateState((prev) => ({
        ...prev,
        loading: false,
        error: result.error,
        unconfigured: Boolean(result.unconfigured),
        envVar: result.envVar || '',
      }))
    }
  }, [])

  const loadMaterials = useCallback(async () => {
    const reqId = ++materialReqIdRef.current
    materialFetchedRef.current = true
    setMaterialState((prev) => ({
      ...prev,
      loading: true,
      error: null,
      unconfigured: false,
    }))

    const result = await fetchMaterials()
    if (reqId !== materialReqIdRef.current) return

    if (result.ok) {
      setMaterialState({
        data: result.data,
        loading: false,
        loaded: true,
        error: null,
        unconfigured: false,
        envVar: '',
        lastFetchedAt: formatTimeStamp(),
      })
    } else {
      setMaterialState((prev) => ({
        ...prev,
        loading: false,
        error: result.error,
        unconfigured: Boolean(result.unconfigured),
        envVar: result.envVar || '',
      }))
    }
  }, [])

  const loadMicroCmsSilent = useCallback(async () => {
    microCmsFetchedRef.current = true
    const raw = await fetchMicroCmsRawData()
    setMicroCmsState({ data: raw, loaded: true })
  }, [])

  // 見積エディタ用の材料マスタ（microCMS優先＋GASフォールバック）と得意先候補を準備
  const loadEstimateMaterialCatalog = useCallback(async () => {
    catalogFetchedRef.current = true
    setEstimateMaterialCatalog((prev) => ({ ...prev, loading: true }))
    const catalog = await fetchEstimateMaterialCatalog(materialState.data)
    setEstimateMaterialCatalog({
      ...catalog,
      loading: false,
      loaded: true,
    })
  }, [materialState.data])

  const loadCustomerSuggestionsForEditor = useCallback(async () => {
    const list = await fetchCustomerSuggestions(estimateState.data)
    setCustomerSuggestions(list)
  }, [estimateState.data])

  // 初期表示時（見積履歴タブ）のデータ読み込みを1度だけ非同期実行
  useEffect(() => {
    if (estimateFetchedRef.current) return undefined
    const timer = setTimeout(() => {
      if (!estimateFetchedRef.current) {
        loadEstimates(estimateQuery)
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [estimateQuery, loadEstimates])

  // タブ切り替え時：未取得のデータのみ初回ロードし、取得済みはメモリキャッシュを利用
  const handleSelectSection = useCallback(
    (sectionId) => {
      setActiveSectionId(sectionId)
      setMobileDetailOpen(false)
      setEditorSession(null)

      if (sectionId === 'new-estimate') {
        setNewEstimateDraft((prev) => prev || createEmptyEstimateDraft())
        if (!catalogFetchedRef.current) {
          loadEstimateMaterialCatalog()
        }
        loadCustomerSuggestionsForEditor()
      }
      if (sectionId === 'materials' && !materialFetchedRef.current) {
        loadMaterials()
      }
      if (sectionId === 'estimates' && !estimateFetchedRef.current) {
        loadEstimates(estimateQuery)
      }
      if (sectionId === 'sales') {
        if (!estimateFetchedRef.current) {
          loadEstimates(estimateQuery)
        }
        if (!microCmsFetchedRef.current) {
          loadMicroCmsSilent()
        }
      }
    },
    [
      estimateQuery,
      loadCustomerSuggestionsForEditor,
      loadEstimateMaterialCatalog,
      loadEstimates,
      loadMaterials,
      loadMicroCmsSilent,
    ],
  )

  const handleChangeEstimateQueryAndFetch = useCallback(
    (nextQuery) => {
      setEstimateQuery(nextQuery)
      loadEstimates(nextQuery)
    },
    [loadEstimates],
  )

  const handleRefreshEstimates = useCallback(() => {
    loadEstimates(estimateQuery)
    if (activeSectionId === 'sales') {
      loadMicroCmsSilent()
    }
  }, [activeSectionId, estimateQuery, loadEstimates, loadMicroCmsSilent])

  const handleFetchAllEstimates = useCallback(() => {
    const nextQuery = {
      ...estimateQuery,
      preset: 'all',
      fetchAll: true,
    }
    setEstimateQuery(nextQuery)
    loadEstimates(nextQuery)
  }, [estimateQuery, loadEstimates])

  const handleRunSalesCheck = useCallback(async () => {
    setSalesCheckState((prev) => ({ ...prev, loading: true }))
    const result = await checkSalesGasConnection()
    setSalesCheckState({ loading: false, result })
  }, [])

  // 新規見積ドラフトを白紙へリセット（新しい EST-M-${Date.now()} を発番）
  const handleResetNewEstimate = useCallback(() => {
    setNewEstimateDraft(createEmptyEstimateDraft())
  }, [])

  // 既存の「見積中」案件を編集する（元の estimateId をそのまま維持）
  const handleEditEstimate = useCallback(
    (estimate) => {
      if (!isEstimateEditable(estimate)) return
      const initialDraft = normalizeEstimateToDraft(estimate)
      setEditorSession({
        initialDraft,
        originalEstimate: estimate,
      })
      if (!catalogFetchedRef.current) {
        loadEstimateMaterialCatalog()
      }
      loadCustomerSuggestionsForEditor()
    },
    [loadCustomerSuggestionsForEditor, loadEstimateMaterialCatalog],
  )

  // 保存成功時：一覧キャッシュを更新し重複保存を防止、該当見積を選択して見積履歴へ遷移
  const handleEstimateSaved = useCallback(
    (savedRecord) => {
      const wasExistingEdit = Boolean(editorSession)

      setEstimateState((prev) => {
        const currentList = Array.isArray(prev.data) ? prev.data : []
        const existingIndex = currentList.findIndex(
          (item) =>
            item &&
            String(item.estimateId || '').trim() ===
              String(savedRecord.estimateId || '').trim(),
        )
        const nextList =
          existingIndex >= 0
            ? currentList.map((item, idx) =>
                idx === existingIndex ? { ...item, ...savedRecord } : item,
              )
            : [savedRecord, ...currentList]

        return {
          ...prev,
          data: nextList,
          loaded: true,
          error: null,
          unconfigured: false,
          lastFetchedAt: formatTimeStamp(),
        }
      })

      const savedKey = getEstimateKey(savedRecord, 0)
      setSelectedEstimateKey(savedKey)
      setEditorSession(null)
      if (!wasExistingEdit) {
        // 新規見積保存後は次回開始時に新しい EST-M ID を発番するため下書きをクリア
        setNewEstimateDraft(null)
      }
      setActiveSectionId('estimates')
      setMobileDetailOpen(false)
      showSaveNotice(
        `見積「${savedRecord.projectName}」（${savedRecord.estimateId}）を見積中で保存しました。`,
      )
    },
    [editorSession, showSaveNotice],
  )

  const openMobileDetail = useCallback(() => {
    setMobileDetailOpen(true)
  }, [])

  // 各タブの一覧ペイン＆詳細ペイン構成を取得
  const estimatesView = useEstimatesTabContent({
    state: estimateState,
    query: estimateQuery,
    selectedEstimateKey,
    onSelectEstimateKey: setSelectedEstimateKey,
    onChangeQueryAndFetch: handleChangeEstimateQueryAndFetch,
    onRefresh: handleRefreshEstimates,
    onEditEstimate: handleEditEstimate,
    isTwoPane,
    onSelectDetailMobile: openMobileDetail,
  })

  const materialsView = useMaterialsTabContent({
    state: materialState,
    onRefresh: loadMaterials,
    isTwoPane,
    onSelectDetailMobile: openMobileDetail,
  })

  const salesView = useSalesTabContent({
    estimateState,
    estimateQuery,
    microCmsState,
    salesCheckState,
    onRefreshEstimates: handleRefreshEstimates,
    onFetchAllEstimates: handleFetchAllEstimates,
    onRunSalesCheck: handleRunSalesCheck,
    isTwoPane,
    onSelectDetailMobile: openMobileDetail,
  })

  const settingsView = useSettingsTabContent({
    onLock,
    salesCheckState,
    onRunSalesCheck: handleRunSalesCheck,
    isTwoPane,
    onSelectDetailMobile: openMobileDetail,
  })

  const activeSection =
    MENU_SECTIONS.find((section) => section.id === activeSectionId) ||
    MENU_SECTIONS[1] ||
    MENU_SECTIONS[0]

  const isNewEstimateTab = !editorSession && activeSectionId === 'new-estimate'

  const activeView =
    activeSectionId === 'materials'
      ? materialsView
      : activeSectionId === 'sales'
        ? salesView
        : activeSectionId === 'settings'
          ? settingsView
          : estimatesView

  const headerModeLabel = editorSession
    ? '見積編集（見積中）'
    : isNewEstimateTab
      ? '新規見積作成（見積中）'
      : isTwoPane
        ? '2ペイン表示'
        : activeSection.label

  // 内側2ペイン専用の主要業務メニュー（5項目共通）
  const sideNavElement = (
    <nav className="duo-side-nav" aria-label="主要メニュー">
      <p className="duo-pane-caption">業務メニュー</p>
      <ul className="duo-side-nav-list">
        {MENU_SECTIONS.map((section) => {
          const isActive = section.id === activeSection.id
          const isFeatured = section.id === 'new-estimate'
          return (
            <li
              key={section.id}
              className={isFeatured ? 'duo-side-nav-item--featured' : undefined}
            >
              <button
                id={`side-nav-${section.id}`}
                type="button"
                className={`duo-side-nav-btn${isFeatured ? ' duo-side-nav-btn--featured' : ''}${
                  isActive ? ' is-active' : ''
                }`}
                onClick={() => handleSelectSection(section.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="duo-side-nav-icon">
                  <MenuIcon name={section.id} size={19} />
                </span>
                <span className="duo-side-nav-text">
                  <span className="duo-side-nav-label">{section.label}</span>
                  <span className="duo-side-nav-sub">{section.subtitle}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )

  return (
    <div className="duo-app">
      {/* 共通トップヘッダー（外側・内側・エディタ中も右上にロックボタンを固定配置） */}
      <header className="duo-header">
        <div className="duo-header-brand">
          <span className="duo-header-mark" aria-hidden="true">
            <BrandMark size={30} />
          </span>
          <div className="duo-header-titles">
            <h1 className="duo-header-title">NAVICOM Duo Lite</h1>
            <span className="duo-header-mode">{headerModeLabel}</span>
          </div>
        </div>

        <button
          id="btn-lock-app"
          type="button"
          className="duo-lock-btn"
          onClick={onLock}
          aria-label="アプリをロックしてログアウトする"
        >
          <LockIcon size={16} />
          <span>ロックする</span>
        </button>
      </header>

      {/* 保存完了トースト通知 */}
      {saveNotice && (
        <div className="duo-toast-bar" role="status" aria-live="polite" id="duo-save-notice">
          <span className="duo-toast-content">
            <CheckCircleIcon size={16} />
            <span>{saveNotice}</span>
          </span>
          <button
            type="button"
            className="duo-toast-close"
            onClick={() => setSaveNotice('')}
            aria-label="通知を閉じる"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {/* 既存「見積中」編集モード vs 5メニューワークスペース（新規見積含む） */}
      {editorSession ? (
        <EstimateEditor
          key={editorSession.initialDraft.estimateId}
          initialDraft={editorSession.initialDraft}
          originalEstimate={editorSession.originalEstimate}
          materialCatalog={estimateMaterialCatalog}
          customerSuggestions={customerSuggestions}
          onCancel={() => setEditorSession(null)}
          onSaved={handleEstimateSaved}
          onReloadMaterials={loadEstimateMaterialCatalog}
        />
      ) : (
        <>
          {isNewEstimateTab && newEstimateDraft ? (
            <EstimateEditor
              key={newEstimateDraft.estimateId}
              initialDraft={newEstimateDraft}
              draft={newEstimateDraft}
              onDraftChange={setNewEstimateDraft}
              originalEstimate={null}
              materialCatalog={estimateMaterialCatalog}
              customerSuggestions={customerSuggestions}
              isTabMode
              sideNav={sideNavElement}
              onReset={handleResetNewEstimate}
              onSaved={handleEstimateSaved}
              onReloadMaterials={loadEstimateMaterialCatalog}
            />
          ) : (
            /* メイン領域：幅768px以上で2ペイン、未満で片手1ペイン表示 */
            <div className="duo-workspace">
              {/* 左ペイン（2ペイン時は常時表示、片手時は詳細を開いていない時に一覧を表示） */}
              <aside
                className={`duo-primary-pane${
                  !isTwoPane && mobileDetailOpen ? ' is-hidden-mobile' : ''
                }`}
                aria-label="メニューおよび一覧"
              >
                {sideNavElement}

                {/* 選択中タブの一覧・検索・集計コンテンツ */}
                <section className="duo-section-list-area">
                  {activeView.primaryContent}
                </section>
              </aside>

              {/* 右ペイン（2ペイン時は常時表示、片手時は項目選択時に詳細表示） */}
              <main
                className={`duo-detail-pane${
                  !isTwoPane && !mobileDetailOpen ? ' is-hidden-mobile' : ''
                }`}
                aria-live="polite"
              >
                {!isTwoPane && mobileDetailOpen && (
                  <div className="duo-mobile-back-bar">
                    <button
                      id="btn-mobile-back"
                      type="button"
                      className="duo-back-btn"
                      onClick={() => setMobileDetailOpen(false)}
                    >
                      <ChevronLeftIcon size={18} />
                      <span>{activeView.backLabel}</span>
                    </button>
                  </div>
                )}

                {activeView.detailContent}
              </main>
            </div>
          )}

          {/* 外側縦長画面（片手操作）専用の下部固定メニューバー（5タブ構成） */}
          <nav className="duo-bottom-nav" aria-label="下部主要メニュー">
            {MENU_SECTIONS.map((section) => {
              const isActive = section.id === activeSection.id
              return (
                <button
                  key={section.id}
                  id={`bottom-nav-${section.id}`}
                  type="button"
                  className={`duo-bottom-nav-btn${isActive ? ' is-active' : ''}`}
                  onClick={() => handleSelectSection(section.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="duo-bottom-nav-icon">
                    <MenuIcon name={section.id} size={21} />
                  </span>
                  <span className="duo-bottom-nav-label">
                    {section.shortLabel}
                  </span>
                </button>
              )
            })}
          </nav>
        </>
      )}
    </div>
  )
}
