import { useCallback, useMemo, useState } from 'react'
import { saveEstimateToGas } from '../services/api.js'
import {
  buildSaveEstimatePayload,
  calculateEstimateTotals,
  CONSUMPTION_TAX_RATE,
  createEmptyLineItem,
  createEmptySign,
  CUSTOMER_CODE_OPTIONS,
  DEFAULT_OPTION_RATE,
  DEFAULT_TRANSPORT_RATE,
  generateLineText,
  getEstimateOriginLabel,
  isEstimateEditable,
  isMobileEstimateId,
} from '../utils/estimateCalc.js'
import { formatCurrency } from '../utils/format.js'
import {
  AlertIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  CloseIcon,
  CopyIcon,
  PlusIcon,
  RefreshIcon,
  SaveIcon,
  TrashIcon,
} from './Icons.jsx'
import SignEditorCard from './SignEditorCard.jsx'
import './EstimateEditor.css'

/**
 * 外注費・オプションおよび運搬費の共通編集セクション
 */
function LineItemsEditorSection({
  sectionId,
  title,
  addLabel,
  placeholderName,
  items,
  results,
  defaultRate,
  onAdd,
  onChangeItem,
  onRemoveItem,
}) {
  return (
    <section className="editor-section" aria-label={title}>
      <div className="editor-section-head">
        <div>
          <h3 className="editor-section-title">{title}</h3>
          <p className="editor-section-sub">
            標準掛け率 {defaultRate}（単価調整時は調整単価を優先）
          </p>
        </div>
        <button
          id={`btn-add-${sectionId}`}
          type="button"
          className="editor-add-btn"
          onClick={onAdd}
        >
          <PlusIcon size={15} />
          <span>{addLabel}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <p className="editor-empty-hint">
          項目はまだ追加されていません。必要な場合のみ「{addLabel}」から追加してください。
        </p>
      ) : (
        <div className="editor-card-stack">
          {items.map((item, idx) => {
            const calc = results[idx]
            const isBelowCost = calc?.isBelowCost

            return (
              <div
                className={`editor-card editor-card--compact${
                  isBelowCost ? ' editor-card--alert' : ''
                }`}
                key={item.id}
              >
                <div className="editor-card-head">
                  <label className="editor-check-label">
                    <input
                      id={`${sectionId}-${idx}-ordered`}
                      type="checkbox"
                      checked={item.isOrdered !== false}
                      onChange={(e) =>
                        onChangeItem(item.id, { ...item, isOrdered: e.target.checked })
                      }
                    />
                    <span className="editor-card-badge">
                      {title} #{idx + 1}
                    </span>
                    <span className="editor-check-hint">受注対象</span>
                  </label>

                  <div className="editor-card-head-right">
                    <strong
                      className={`editor-card-total${isBelowCost ? ' is-below-cost' : ''}`}
                    >
                      {formatCurrency(calc?.subtotal ?? 0)}
                    </strong>
                    <button
                      id={`${sectionId}-${idx}-remove`}
                      type="button"
                      className="editor-icon-danger-btn"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`${title} ${idx + 1} を削除`}
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                </div>

                <label className="editor-field">
                  <span className="editor-label">項目名</span>
                  <input
                    id={`${sectionId}-${idx}-name`}
                    type="text"
                    className="editor-input"
                    placeholder={placeholderName}
                    value={item.name}
                    onChange={(e) =>
                      onChangeItem(item.id, { ...item, name: e.target.value })
                    }
                  />
                </label>

                <div className="editor-line-nums">
                  <label className="editor-field">
                    <span className="editor-mini-label">原価単価（円）</span>
                    <input
                      id={`${sectionId}-${idx}-unitPrice`}
                      type="number"
                      inputMode="numeric"
                      className="editor-input"
                      placeholder="0"
                      value={item.unitPrice}
                      onChange={(e) =>
                        onChangeItem(item.id, { ...item, unitPrice: e.target.value })
                      }
                    />
                  </label>
                  <label className="editor-field">
                    <span className="editor-mini-label">数量</span>
                    <input
                      id={`${sectionId}-${idx}-quantity`}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      className="editor-input"
                      value={item.quantity}
                      onChange={(e) =>
                        onChangeItem(item.id, { ...item, quantity: e.target.value })
                      }
                    />
                  </label>
                  <label className="editor-field">
                    <span className="editor-mini-label">掛け率</span>
                    <input
                      id={`${sectionId}-${idx}-rate`}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      className="editor-input"
                      value={item.rate}
                      onChange={(e) =>
                        onChangeItem(item.id, { ...item, rate: e.target.value })
                      }
                    />
                  </label>
                  <label className="editor-field">
                    <span className="editor-mini-label">調整単価（空欄可）</span>
                    <input
                      id={`${sectionId}-${idx}-adjustedUnitPrice`}
                      type="number"
                      inputMode="numeric"
                      className={`editor-input${isBelowCost ? ' editor-input--error' : ''}`}
                      placeholder={String(calc?.calculatedUnitPrice ?? 0)}
                      value={item.adjustedUnitPrice}
                      onChange={(e) =>
                        onChangeItem(item.id, {
                          ...item,
                          adjustedUnitPrice: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>

                <div className="line-item-meta-row">
                  <span>計算単価：{formatCurrency(calc?.calculatedUnitPrice ?? 0)}</span>
                  <span>適用単価：{formatCurrency(calc?.finalUnitPrice ?? 0)}</span>
                </div>

                {isBelowCost && (
                  <p className="below-cost-alert" role="alert">
                    <AlertIcon size={15} />
                    <span>
                      原価割れ警告：適用単価（{formatCurrency(calc?.finalUnitPrice ?? 0)}）が原価単価（
                      {formatCurrency(calc?.unitPrice ?? 0)}）を下回っています。
                    </span>
                  </p>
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
 * スマホ版見積作成・編集画面（iPhone Duo 外側1カラム＋下部サマリーバー ⇔ 内側2ペイン）
 * 安全ガードレール：
 * - 保存可能ステータスは常に "見積中" のみ固定
 * - 既存編集時は isEstimateEditable(originalEstimate) を二重チェック
 */
export default function EstimateEditor({
  initialDraft,
  draft: controlledDraft = null,
  onDraftChange = null,
  originalEstimate = null,
  materialCatalog,
  customerSuggestions = [],
  isTabMode = false,
  sideNav = null,
  onCancel,
  onReset,
  onSaved,
  onReloadMaterials,
}) {
  const [localDraft, setLocalDraft] = useState(initialDraft)
  const [validationError, setValidationError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [resetConfirming, setResetConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [copyFeedback, setCopyFeedback] = useState('')

  const draft = controlledDraft || localDraft
  const setDraft = useCallback(
    (updater) => {
      if (onDraftChange) {
        onDraftChange(updater)
      } else {
        setLocalDraft(updater)
      }
    },
    [onDraftChange],
  )

  const totals = useMemo(() => calculateEstimateTotals(draft), [draft])
  const lineShareText = useMemo(
    () => generateLineText(draft, totals),
    [draft, totals],
  )

  // 安全ガードレール：既存編集対象が「見積中」以外ならフォーム自体を表示しない
  if (originalEstimate && !isEstimateEditable(originalEstimate)) {
    return (
      <div className="editor-blocked-view">
        <div className="duo-detail-sheet">
          <p className="below-cost-alert" role="alert">
            <AlertIcon size={18} />
            <span>
              この案件は「{originalEstimate.status || '閲覧専用'}」のため、スマホ版から編集・保存できません。
            </span>
          </p>
          <button
            id="btn-editor-blocked-back"
            type="button"
            className="duo-back-btn"
            onClick={onCancel}
          >
            <ChevronLeftIcon size={18} />
            <span>見積履歴に戻る</span>
          </button>
        </div>
      </div>
    )
  }

  const originLabel = getEstimateOriginLabel(draft.estimateId)
  const isMobileOrigin = isMobileEstimateId(draft.estimateId)
  const customerLabel =
    CUSTOMER_CODE_OPTIONS.find((opt) => opt.code === draft.customerCode)?.label ||
    draft.customerCode

  const handleSignChange = (signId, nextSign) => {
    setDraft((prev) => ({
      ...prev,
      signs: prev.signs.map((s) => (s.id === signId ? nextSign : s)),
    }))
  }

  const handleAddSign = () => {
    setDraft((prev) => ({
      ...prev,
      signs: [...prev.signs, createEmptySign(prev.signs.length + 1)],
    }))
  }

  const handleRemoveSign = (signId) => {
    setDraft((prev) => ({
      ...prev,
      signs: prev.signs.filter((s) => s.id !== signId),
    }))
  }

  const handleAddOption = () => {
    setDraft((prev) => ({
      ...prev,
      options: [...prev.options, createEmptyLineItem(DEFAULT_OPTION_RATE)],
    }))
  }

  const handleChangeOption = (id, nextItem) => {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.map((it) => (it.id === id ? nextItem : it)),
    }))
  }

  const handleRemoveOption = (id) => {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.filter((it) => it.id !== id),
    }))
  }

  const handleAddTransport = () => {
    setDraft((prev) => ({
      ...prev,
      transports: [...prev.transports, createEmptyLineItem(DEFAULT_TRANSPORT_RATE)],
    }))
  }

  const handleChangeTransport = (id, nextItem) => {
    setDraft((prev) => ({
      ...prev,
      transports: prev.transports.map((it) => (it.id === id ? nextItem : it)),
    }))
  }

  const handleRemoveTransport = (id) => {
    setDraft((prev) => ({
      ...prev,
      transports: prev.transports.filter((it) => it.id !== id),
    }))
  }

  const handleCopyLineText = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(lineShareText)
      } else {
        const temp = document.createElement('textarea')
        temp.value = lineShareText
        temp.setAttribute('readonly', '')
        temp.style.position = 'fixed'
        temp.style.opacity = '0'
        document.body.appendChild(temp)
        temp.select()
        document.execCommand('copy')
        document.body.removeChild(temp)
      }
      setCopyFeedback('コピーしました')
      setTimeout(() => setCopyFeedback(''), 2000)
    } catch {
      setCopyFeedback('コピーに失敗しました')
      setTimeout(() => setCopyFeedback(''), 2500)
    }
  }

  const handleOpenConfirm = () => {
    if (!String(draft.projectName || '').trim()) {
      setValidationError('物件名（必須）を入力してください。')
      const input = document.getElementById('editor-project-name')
      if (input) input.focus()
      return
    }
    setValidationError('')
    setSaveError('')
    setConfirmOpen(true)
  }

  const handleConfirmSave = async () => {
    if (saving) return
    setSaving(true)
    setSaveError('')

    const payload = buildSaveEstimatePayload(draft, totals)
    const result = await saveEstimateToGas(payload, originalEstimate)

    setSaving(false)
    if (!result.ok) {
      setSaveError(result.error || '保存に失敗しました。')
      return
    }

    setConfirmOpen(false)
    onSaved({
      ...result.savedPayload,
      grandTotal: result.savedPayload.projectGrandTotal,
      date:
        result.createdAt ||
        originalEstimate?.date ||
        new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
      updatedAt: result.updatedAt,
      orderNumber: '',
      productCode: originalEstimate?.productCode || '',
      category: result.savedPayload.productCategory,
      orderDate: '',
      deliveryDate: originalEstimate?.deliveryDate || '',
      exportMonth: '',
    })
  }

  const orderTaxAmount = Math.floor(totals.orderGrandTotal * CONSUMPTION_TAX_RATE)
  const orderTaxIncluded = totals.orderGrandTotal + orderTaxAmount

  const handleConfirmReset = () => {
    setResetConfirming(false)
    setValidationError('')
    setSaveError('')
    setConfirmOpen(false)
    if (onReset) onReset()
  }

  return (
    <div className={`editor-shell${isTabMode ? ' editor-shell--tab' : ''}`}>
      {/* 左ペイン（外側時は上部1カラム）：入力フォーム全体 */}
      <div className="editor-form-pane">
        {sideNav}

        <div className="editor-topbar">
          {isTabMode ? (
            <div className="editor-topbar-actions">
              {resetConfirming ? (
                <div className="editor-reset-confirm" role="group" aria-label="入力内容のリセット確認">
                  <span className="editor-reset-confirm-label">内容をクリアしますか？</span>
                  <button
                    id="btn-editor-reset-confirm"
                    type="button"
                    className="editor-reset-confirm-btn"
                    onClick={handleConfirmReset}
                    disabled={saving}
                  >
                    クリアする
                  </button>
                  <button
                    id="btn-editor-reset-cancel"
                    type="button"
                    className="editor-reset-cancel-btn"
                    onClick={() => setResetConfirming(false)}
                    disabled={saving}
                  >
                    キャンセル
                  </button>
                </div>
              ) : (
                <button
                  id="btn-editor-reset"
                  type="button"
                  className="editor-reset-btn"
                  onClick={() => setResetConfirming(true)}
                  disabled={saving}
                >
                  <RefreshIcon size={15} />
                  <span>内容をクリア</span>
                </button>
              )}
            </div>
          ) : (
            <button
              id="btn-editor-cancel"
              type="button"
              className="duo-back-btn"
              onClick={onCancel}
              disabled={saving}
            >
              <ChevronLeftIcon size={18} />
              <span>一覧に戻る</span>
            </button>
          )}

          <div className="editor-topbar-badges">
            <span
              className={`origin-badge ${
                isMobileOrigin ? 'origin-badge--mobile' : 'origin-badge--pc'
              }`}
            >
              {originLabel}
            </span>
            <span className="status-badge status-badge--pending">見積中（固定）</span>
          </div>
        </div>

        <header className="editor-title-block">
          <h2 className="editor-main-title">
            {draft.isNew ? '新規見積を作成' : '見積を編集（上書き）'}
          </h2>
          <p className="editor-id-caption">
            ID：{draft.estimateId}
            {!draft.isNew && '（既存IDを維持して更新）'}
          </p>
          <div className="editor-material-source-row">
            <span className="editor-source-label">
              材料参照元：
              {materialCatalog.loading
                ? '読み込み中…'
                : materialCatalog.sourceLabel || '未取得'}
            </span>
            <button
              id="btn-editor-reload-materials"
              type="button"
              className="editor-inline-refresh"
              onClick={onReloadMaterials}
              disabled={materialCatalog.loading}
            >
              <RefreshIcon size={13} spinning={materialCatalog.loading} />
              <span>材料再取得</span>
            </button>
          </div>
          {materialCatalog.warning && (
            <p className="editor-warning-banner" role="status">
              {materialCatalog.warning}
            </p>
          )}
          {validationError && (
            <p className="below-cost-alert" role="alert">
              <AlertIcon size={15} />
              <span>{validationError}</span>
            </p>
          )}
        </header>

        {/* 1. 物件基本情報 */}
        <section className="editor-section" aria-label="物件基本情報">
          <h3 className="editor-section-title">1. 物件基本情報</h3>
          <div className="editor-card">
            <label className="editor-field">
              <span className="editor-label">
                物件名 <em className="required-mark">必須</em>
              </span>
              <input
                id="editor-project-name"
                type="text"
                required
                className={`editor-input${validationError ? ' editor-input--error' : ''}`}
                placeholder="例：駅前店舗 ファサード看板製作"
                value={draft.projectName}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, projectName: e.target.value }))
                  if (validationError) setValidationError('')
                }}
              />
            </label>

            <div className="editor-grid-2">
              <label className="editor-field">
                <span className="editor-label">得意先コード</span>
                <select
                  id="editor-customer-code"
                  className="editor-select"
                  value={draft.customerCode}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, customerCode: e.target.value }))
                  }
                >
                  {CUSTOMER_CODE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                  {!CUSTOMER_CODE_OPTIONS.some((o) => o.code === draft.customerCode) &&
                    draft.customerCode && (
                      <option value={draft.customerCode}>
                        {draft.customerCode}（保存済み）
                      </option>
                    )}
                </select>
              </label>

              <label className="editor-field">
                <span className="editor-label">納入場所 / お客様名</span>
                <input
                  id="editor-delivery-place"
                  type="text"
                  list="customer-delivery-suggestions"
                  className="editor-input"
                  placeholder="候補から選択または自由入力"
                  value={draft.deliveryPlace}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, deliveryPlace: e.target.value }))
                  }
                />
                <datalist id="customer-delivery-suggestions">
                  {customerSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>
            </div>
          </div>
        </section>

        {/* 2. サイン明細 */}
        <section className="editor-section" aria-label="サイン明細">
          <div className="editor-section-head">
            <div>
              <h3 className="editor-section-title">2. サイン明細</h3>
              <p className="editor-section-sub">
                インクジェット / カッティングシート / ガラスフィルム・在取り計算・副資材に対応
              </p>
            </div>
            <button
              id="btn-add-sign"
              type="button"
              className="editor-add-btn"
              onClick={handleAddSign}
            >
              <PlusIcon size={15} />
              <span>サイン追加</span>
            </button>
          </div>

          <div className="editor-card-stack">
            {draft.signs.map((sign, idx) => (
              <SignEditorCard
                key={sign.id}
                index={idx}
                sign={sign}
                calcSummary={totals.signResults[idx]}
                catalog={materialCatalog}
                canRemove={draft.signs.length > 1}
                onChange={(nextSign) => handleSignChange(sign.id, nextSign)}
                onRemove={() => handleRemoveSign(sign.id)}
              />
            ))}
          </div>
        </section>

        {/* 3. 外注費・オプション */}
        <LineItemsEditorSection
          sectionId="option"
          title="3. 外注費・オプション"
          addLabel="オプション追加"
          placeholderName="例：LEDスポットライト、施工立会費"
          items={draft.options}
          results={totals.optionResults}
          defaultRate={DEFAULT_OPTION_RATE}
          onAdd={handleAddOption}
          onChangeItem={handleChangeOption}
          onRemoveItem={handleRemoveOption}
        />

        {/* 4. 運搬費 */}
        <LineItemsEditorSection
          sectionId="transport"
          title="4. 運搬費"
          addLabel="運搬費追加"
          placeholderName="例：現場搬入費、チャーター便"
          items={draft.transports}
          results={totals.transportResults}
          defaultRate={DEFAULT_TRANSPORT_RATE}
          onAdd={handleAddTransport}
          onChangeItem={handleChangeTransport}
          onRemoveItem={handleRemoveTransport}
        />
      </div>

      {/* 右ペイン（外側時はフォーム下部）：サマリー・原価割れ警告・LINEコピー・保存 */}
      <aside className="editor-summary-pane" aria-label="見積サマリーおよびLINE共有">
        <div className="editor-summary-sheet">
          <div className="editor-summary-header">
            <h3 className="editor-section-title">見積サマリー</h3>
            <span className="duo-item-tag">
              区分：{totals.productCategory || '未設定'}
            </span>
          </div>

          {totals.hasBelowCost && (
            <div className="below-cost-alert" role="alert" id="editor-below-cost-banner">
              <AlertIcon size={16} />
              <span>
                原価割れしている明細があります。金額または調整単価をご確認ください。
              </span>
            </div>
          )}

          <div className="editor-kpi-stack">
            <div className="editor-kpi-row editor-kpi-row--accent">
              <span>受注予定額（チェック対象・税抜）</span>
              <strong id="editor-order-grand-total">
                {formatCurrency(totals.orderGrandTotal)}
              </strong>
            </div>
            <div className="editor-kpi-row">
              <span>見積合計（税込・消費税10%切捨 {formatCurrency(orderTaxAmount)}）</span>
              <strong>{formatCurrency(orderTaxIncluded)}</strong>
            </div>
            <div className="editor-kpi-row">
              <span>見積総合計（全明細・税抜）</span>
              <strong id="editor-project-grand-total">
                {formatCurrency(totals.projectGrandTotal)}
              </strong>
            </div>
          </div>

          <dl className="editor-breakdown-list">
            <div className="editor-breakdown-row">
              <dt>サイン小計（全 / 受注対象）</dt>
              <dd>
                {formatCurrency(totals.signsProjectTotal)} /{' '}
                {formatCurrency(totals.signsOrderTotal)}
              </dd>
            </div>
            <div className="editor-breakdown-row">
              <dt>オプション小計（全 / 受注対象）</dt>
              <dd>
                {formatCurrency(totals.optionsProjectTotal)} /{' '}
                {formatCurrency(totals.optionsOrderTotal)}
              </dd>
            </div>
            <div className="editor-breakdown-row">
              <dt>運搬費小計（全 / 受注対象）</dt>
              <dd>
                {formatCurrency(totals.transportsProjectTotal)} /{' '}
                {formatCurrency(totals.transportsOrderTotal)}
              </dd>
            </div>
            <div className="editor-breakdown-row">
              <dt>直接原価合計（受注対象）</dt>
              <dd>{formatCurrency(totals.totalCost)}</dd>
            </div>
            <div className="editor-breakdown-row">
              <dt>管理費合計（20%・受注対象）</dt>
              <dd>{formatCurrency(totals.totalAdminFee)}</dd>
            </div>
            <div className="editor-breakdown-row">
              <dt>推定利益（受注対象）</dt>
              <dd
                className={
                  totals.estimatedProfit < 0 ? 'sign-profit-negative' : undefined
                }
              >
                {formatCurrency(totals.estimatedProfit)}
              </dd>
            </div>
            <div className="editor-breakdown-row">
              <dt>想定加工時間（受注対象）</dt>
              <dd>{totals.estimatedProcessingHours.toFixed(1)} 時間</dd>
            </div>
          </dl>

          {/* LINE送信用テキスト自動生成＆ワンタップコピー */}
          <div className="line-copy-box">
            <div className="line-copy-head">
              <span className="editor-label">LINE送信用テキスト（受注対象明細）</span>
              <button
                id="btn-copy-line-text"
                type="button"
                className="line-copy-btn"
                onClick={handleCopyLineText}
              >
                <CopyIcon size={14} />
                <span>{copyFeedback || 'テキストをコピー'}</span>
              </button>
            </div>
            <textarea
              id="editor-line-preview"
              className="line-preview-textarea"
              readOnly
              rows={9}
              value={lineShareText}
              aria-label="LINE送信用テキストプレビュー"
            />
          </div>

          {/* 2ペイン用保存ボタン */}
          <button
            id="btn-editor-open-confirm-desktop"
            type="button"
            className="editor-save-cta editor-save-cta--desktop"
            onClick={handleOpenConfirm}
            disabled={saving}
          >
            <SaveIcon size={17} />
            <span>確認して「見積中」で保存</span>
          </button>
        </div>
      </aside>

      {/* 外側縦画面（幅 768px 未満）専用の下部固定サマリーバー */}
      <div className="editor-mobile-sticky-bar" aria-label="見積金額サマリーおよび保存バー">
        <div className="editor-mobile-totals">
          <div className="editor-mobile-total-item">
            <span>見積総合計</span>
            <strong>{formatCurrency(totals.projectGrandTotal)}</strong>
          </div>
          <div className="editor-mobile-total-item editor-mobile-total-item--primary">
            <span>受注予定額</span>
            <strong>{formatCurrency(totals.orderGrandTotal)}</strong>
          </div>
        </div>
        <button
          id="btn-editor-open-confirm-mobile"
          type="button"
          className="editor-save-cta editor-save-cta--mobile"
          onClick={handleOpenConfirm}
          disabled={saving}
        >
          <SaveIcon size={16} />
          <span>保存確認</span>
        </button>
      </div>

      {/* 保存前確認モーダル */}
      {confirmOpen && (
        <div
          className="editor-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-save-title"
        >
          <div className="editor-modal-card">
            <header className="editor-modal-head">
              <h3 id="confirm-save-title" className="editor-modal-title">
                保存内容の最終確認
              </h3>
              <button
                type="button"
                className="editor-modal-close"
                onClick={() => !saving && setConfirmOpen(false)}
                disabled={saving}
                aria-label="確認モーダルを閉じる"
              >
                <CloseIcon size={16} />
              </button>
            </header>

            <p className="editor-modal-desc">
              以下の内容で見積履歴DBへ保存します（ステータスは常に「見積中」で保存されます）。
            </p>

            <dl className="duo-spec-list editor-confirm-list">
              <div className="duo-spec-row">
                <dt className="duo-spec-label">物件名</dt>
                <dd className="duo-spec-value">{draft.projectName.trim()}</dd>
              </div>
              <div className="duo-spec-row">
                <dt className="duo-spec-label">得意先</dt>
                <dd className="duo-spec-value">
                  {customerLabel}
                  {draft.deliveryPlace.trim()
                    ? ` ／ ${draft.deliveryPlace.trim()}`
                    : ''}
                </dd>
              </div>
              <div className="duo-spec-row">
                <dt className="duo-spec-label">見積総合計（税抜）</dt>
                <dd className="duo-spec-value">
                  {formatCurrency(totals.projectGrandTotal)}
                </dd>
              </div>
              <div className="duo-spec-row">
                <dt className="duo-spec-label">受注予定額（税抜）</dt>
                <dd className="duo-spec-value">
                  {formatCurrency(totals.orderGrandTotal)}
                </dd>
              </div>
              <div className="duo-spec-row">
                <dt className="duo-spec-label">登録元ID</dt>
                <dd className="duo-spec-value">
                  {draft.estimateId}（{originLabel}）
                </dd>
              </div>
              <div className="duo-spec-row">
                <dt className="duo-spec-label">保存ステータス</dt>
                <dd className="duo-spec-value">
                  <span className="status-badge status-badge--pending">見積中</span>
                </dd>
              </div>
            </dl>

            {totals.hasBelowCost && (
              <p className="below-cost-alert" role="alert">
                <AlertIcon size={15} />
                <span>原価割れしている明細が含まれています。確認のうえ保存してください。</span>
              </p>
            )}

            {saveError && (
              <p className="below-cost-alert" role="alert" id="editor-save-error">
                <AlertIcon size={15} />
                <span>{saveError}</span>
              </p>
            )}

            <div className="editor-modal-actions">
              <button
                id="btn-confirm-cancel"
                type="button"
                className="editor-modal-cancel-btn"
                onClick={() => setConfirmOpen(false)}
                disabled={saving}
              >
                キャンセル
              </button>
              <button
                id="btn-confirm-submit"
                type="button"
                className="editor-modal-submit-btn"
                onClick={handleConfirmSave}
                disabled={saving}
              >
                <CheckCircleIcon size={16} />
                <span>{saving ? '保存中…' : '見積中で保存する'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
