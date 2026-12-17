import { useMemo, useState } from 'react'
import {
  calculateMeters,
  EFFECTIVE_WIDTH_MM,
  END_MARGIN_MM,
  GAP_MARGIN_MM,
  SHEET_WIDTH_MM,
} from '../utils/calculateMeters.js'
import {
  createEmptySubMaterial,
  DEFAULT_PROCESSING_METHODS,
  normalizeSignMode,
  resolveMaterialId,
  SIGN_MODES,
} from '../utils/estimateCalc.js'
import { formatCurrency, parseNumber } from '../utils/format.js'
import {
  AlertIcon,
  CalculatorIcon,
  LayersIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
} from './Icons.jsx'

const SAVED_OPTION_VALUE = '__SAVED_CUSTOM__'
const SAVED_PROC_VALUE = '__SAVED_PROC__'

const MATERIAL_FIELD_MAP = {
  media: {
    idKey: 'selectedMediaId',
    priceKey: 'selectedMediaPrice',
    nameKey: 'mediaName',
  },
  lami: {
    idKey: 'selectedLamiId',
    priceKey: 'selectedLamiPrice',
    nameKey: 'lamiName',
  },
  cutting: {
    idKey: 'selectedCuttingId',
    priceKey: 'selectedCuttingPrice',
    nameKey: 'cuttingName',
  },
  retack: {
    idKey: 'selectedRetackId',
    priceKey: 'selectedRetackPrice',
    nameKey: 'retackName',
  },
  glassFilm: {
    idKey: 'selectedGlassFilmId',
    priceKey: 'selectedGlassFilmPrice',
    nameKey: 'glassFilmName',
  },
}

/**
 * resolveMaterialId（ID一致 → 品名＋単価一致 → 品名一致 → 単価一致）で選択肢を解決し、
 * マスタに存在しない既存保存値も 0 / 空へ消えないよう一時オプションとして保持する
 */
function buildMaterialSelectState(catalogItems, savedId, savedName, savedPrice) {
  const list = Array.isArray(catalogItems) ? catalogItems : []
  const trimmedId = String(savedId || '').trim()
  const trimmedName = String(savedName || '').trim()
  const priceNum = parseNumber(savedPrice) ?? 0

  const resolvedId = resolveMaterialId(trimmedId, trimmedName, priceNum, list)
  const hasSavedUnmatched =
    !resolvedId && (trimmedId !== '' || trimmedName !== '' || priceNum > 0)

  const selectedValue = resolvedId
    ? resolvedId
    : hasSavedUnmatched
      ? SAVED_OPTION_VALUE
      : ''

  return {
    list,
    selectedValue,
    hasSavedUnmatched,
    savedLabel: `保存済み：${trimmedName || '名称未設定'} - ${priceNum.toLocaleString()}円/m`,
  }
}

/**
 * 加工方式（印刷方式）の選択肢を解決し、既存保存値が見つからない場合も一時オプションとして保持
 */
function buildProcessingMethodState(methods, savedName, savedPrice) {
  const list =
    Array.isArray(methods) && methods.length > 0
      ? methods
      : DEFAULT_PROCESSING_METHODS
  const trimmedName = String(savedName || '').trim()
  const priceNum = parseNumber(savedPrice) ?? DEFAULT_PROCESSING_METHODS[0].price

  let matchedIdx = -1
  if (trimmedName) {
    matchedIdx = list.findIndex(
      (m) => m.name === trimmedName && Number(m.price) === priceNum,
    )
    if (matchedIdx < 0) {
      matchedIdx = list.findIndex((m) => m.name === trimmedName)
    }
  }
  if (matchedIdx < 0) {
    matchedIdx = list.findIndex((m) => Number(m.price) === priceNum)
  }

  return {
    list,
    selectedValue: matchedIdx >= 0 ? String(matchedIdx) : SAVED_PROC_VALUE,
    hasSavedUnmatched: matchedIdx < 0,
    savedLabel: `保存済み：${trimmedName || '加工方式'}（${priceNum.toLocaleString()}円/m）`,
  }
}

function formatOptionLabel(item) {
  if (item.displayName) return item.displayName
  const name = item.name || '名称未設定'
  const price = Number(item.price || 0)
  return `${name} - ${price.toLocaleString()}円/m`
}

function formatSignedYen(value) {
  const rounded = Math.round(Number(value) || 0)
  const prefix = rounded < 0 ? '-¥' : '¥'
  return `${prefix}${Math.abs(rounded).toLocaleString()}`
}

/**
 * サイン明細1件の編集カード（PC版 3モード完全一致）
 * - インクジェット / カッティングシート / ガラスフィルムの3モード切替
 * - ガラスフィルム専用表示（印刷・カット・利益調整非表示／レイヤーアイコン／専用見出し＆内訳）
 * - 材料選択（resolveMaterialId による復元＋一時オプション保持）
 * - 単価・掛け率の個別調整（0入力を意図的入力として保持）
 * - 在取り自動計算（1370mm固定・有効幅1340mm・前後余白400mm）
 * - 副資材・オプション（調整単価・下限単価警告付き）
 */
export default function SignEditorCard({
  index,
  sign,
  calcSummary,
  catalog,
  canRemove,
  onChange,
  onRemove,
}) {
  const [showCalcPanel, setShowCalcPanel] = useState(false)
  const [showRatePanel, setShowRatePanel] = useState(false)
  const [panelWidth, setPanelWidth] = useState('')
  const [panelHeight, setPanelHeight] = useState('')
  const [panelCount, setPanelCount] = useState('1')
  const [allowSplit, setAllowSplit] = useState(true)

  const currentMode = normalizeSignMode(sign.mode)
  const isInkjet = currentMode === 'inkjet'
  const isCutting = currentMode === 'cutting'
  const isGlassFilm = currentMode === 'glassFilm'

  const mediaSelect = useMemo(
    () =>
      buildMaterialSelectState(
        catalog.media,
        sign.selectedMediaId,
        sign.mediaName,
        sign.selectedMediaPrice,
      ),
    [catalog.media, sign.selectedMediaId, sign.mediaName, sign.selectedMediaPrice],
  )

  const lamiSelect = useMemo(
    () =>
      buildMaterialSelectState(
        catalog.lami,
        sign.selectedLamiId,
        sign.lamiName,
        sign.selectedLamiPrice,
      ),
    [catalog.lami, sign.selectedLamiId, sign.lamiName, sign.selectedLamiPrice],
  )

  const cuttingSelect = useMemo(
    () =>
      buildMaterialSelectState(
        catalog.cutting,
        sign.selectedCuttingId,
        sign.cuttingName,
        sign.selectedCuttingPrice,
      ),
    [
      catalog.cutting,
      sign.selectedCuttingId,
      sign.cuttingName,
      sign.selectedCuttingPrice,
    ],
  )

  const retackSelect = useMemo(
    () =>
      buildMaterialSelectState(
        catalog.retack,
        sign.selectedRetackId,
        sign.retackName,
        sign.selectedRetackPrice,
      ),
    [
      catalog.retack,
      sign.selectedRetackId,
      sign.retackName,
      sign.selectedRetackPrice,
    ],
  )

  const glassFilmSelect = useMemo(
    () =>
      buildMaterialSelectState(
        catalog.glassFilm,
        sign.selectedGlassFilmId,
        sign.glassFilmName,
        sign.selectedGlassFilmPrice,
      ),
    [
      catalog.glassFilm,
      sign.selectedGlassFilmId,
      sign.glassFilmName,
      sign.selectedGlassFilmPrice,
    ],
  )

  const processingMethodState = useMemo(
    () =>
      buildProcessingMethodState(
        catalog.processingMethods,
        sign.productionTypeName,
        sign.productionType,
      ),
    [catalog.processingMethods, sign.productionTypeName, sign.productionType],
  )

  const meterPreview = useMemo(
    () =>
      calculateMeters({
        widthMm: panelWidth,
        heightMm: panelHeight,
        count: panelCount,
        allowSplit,
      }),
    [panelWidth, panelHeight, panelCount, allowSplit],
  )

  const handleMaterialChange = (slot, optionId) => {
    const fieldMap = MATERIAL_FIELD_MAP[slot]
    const bucket = catalog[slot] || []
    if (!fieldMap || optionId === SAVED_OPTION_VALUE) return

    if (!optionId) {
      onChange({
        ...sign,
        [fieldMap.idKey]: '',
        [fieldMap.nameKey]: '',
        [fieldMap.priceKey]: 0,
      })
      return
    }

    const picked = bucket.find((item) => item.id === optionId)
    if (!picked) return
    onChange({
      ...sign,
      [fieldMap.idKey]: picked.id,
      [fieldMap.nameKey]: picked.name,
      [fieldMap.priceKey]: picked.price,
    })
  }

  const handleProcessingMethodChange = (value) => {
    if (value === SAVED_PROC_VALUE) return
    const idx = Number(value)
    const picked = processingMethodState.list[idx]
    if (!picked) return
    onChange({
      ...sign,
      productionType: picked.price,
      productionTypeName: picked.name,
    })
  }

  const handleApplyCalculatedMeters = () => {
    if (!meterPreview.valid) return
    onChange({
      ...sign,
      meters: String(meterPreview.meters),
    })
    setShowCalcPanel(false)
  }

  const handleAddSubMaterial = () => {
    onChange({
      ...sign,
      subMaterials: [...(sign.subMaterials || []), createEmptySubMaterial()],
    })
  }

  const handleUpdateSubMaterial = (subId, field, value) => {
    onChange({
      ...sign,
      subMaterials: (sign.subMaterials || []).map((sm) =>
        sm.id === subId ? { ...sm, [field]: value } : sm,
      ),
    })
  }

  const handleRemoveSubMaterial = (subId) => {
    onChange({
      ...sign,
      subMaterials: (sign.subMaterials || []).filter((sm) => sm.id !== subId),
    })
  }

  const {
    total,
    isSheetBelowCost,
    isBelowCost,
    sheetEstimatedProfit,
    subMaterialsEstimatedProfit,
    subMaterialResults,
    calcResult,
  } = calcSummary

  // モード別表示ラベル・バッジ・仕様テキスト
  const sectionHeading = isGlassFilm ? '① ガラスフィルム' : '① シート製作'
  const prodDisplayName =
    String(sign.productionTypeName || '').trim() ||
    DEFAULT_PROCESSING_METHODS[0].name
  const modeBadgeText = isGlassFilm
    ? 'ガラスフィルム'
    : isCutting
      ? 'カッティングシート'
      : `${prodDisplayName}${sign.withCut ? '＋カット' : ''}`

  const specSummaryText = isGlassFilm
    ? `${sign.glassFilmName || 'フィルムなし'} × ${sign.meters || 0}m`
    : isCutting
      ? `${sign.cuttingName || 'カッティングなし'}${sign.retackName ? ` / ${sign.retackName}` : ''} × ${sign.meters || 0}m`
      : `${sign.mediaName || 'メディアなし'}${sign.lamiName ? ` / ${sign.lamiName}` : ''} × ${sign.meters || 0}m`

  const profitLabel = isGlassFilm
    ? '推定利益（フィルム分）'
    : '推定利益（シート分）'
  const totalBarPartLabel = isGlassFilm ? 'フィルム' : 'シート'

  return (
    <section
      className={`editor-card${isBelowCost ? ' editor-card--alert' : ''}`}
      aria-label={`サイン明細 ${index + 1}`}
    >
      {/* サインヘッダー（受注対象チェック・番号・削除） */}
      <div className="editor-card-head">
        <label className="editor-check-label">
          <input
            id={`sign-${index}-ordered`}
            type="checkbox"
            checked={sign.isOrdered !== false}
            onChange={(e) => onChange({ ...sign, isOrdered: e.target.checked })}
          />
          <span className="editor-card-badge">サイン #{index + 1}</span>
          <span className="editor-check-hint">受注対象</span>
        </label>

        <div className="editor-card-head-right">
          <strong
            className={`editor-card-total${isBelowCost ? ' is-below-cost' : ''}`}
          >
            {formatCurrency(total)}
          </strong>
          {canRemove && (
            <button
              id={`sign-${index}-remove`}
              type="button"
              className="editor-icon-danger-btn"
              onClick={onRemove}
              aria-label={`サイン ${index + 1} を削除`}
            >
              <TrashIcon size={15} />
            </button>
          )}
        </div>
      </div>

      {/* ① モード見出し＆バッジ・仕様テキスト */}
      <div
        className={`sign-mode-banner${isGlassFilm ? ' sign-mode-banner--glass' : ''}`}
      >
        <div className="sign-mode-banner-top">
          <span className="sign-mode-heading">
            {isGlassFilm ? <LayersIcon size={16} /> : <PrinterIcon size={16} />}
            <span>{sectionHeading}</span>
          </span>
          <span
            className={`sign-mode-pill${isGlassFilm ? ' sign-mode-pill--glass' : ''}`}
          >
            {modeBadgeText}
          </span>
        </div>
        <p className="sign-mode-spec">{specSummaryText}</p>
      </div>

      {/* サイン名称 */}
      <label className="editor-field">
        <span className="editor-label">サイン名称</span>
        <input
          id={`sign-${index}-name`}
          type="text"
          className="editor-input"
          placeholder={`サイン${index + 1}`}
          value={sign.signName ?? ''}
          onChange={(e) => onChange({ ...sign, signName: e.target.value })}
        />
      </label>

      {/* 製作モード切替（横スクロールしない3分割タブ） */}
      <div className="editor-field">
        <span className="editor-label">製作モード</span>
        <div
          className="editor-mode-toggle editor-mode-toggle--3"
          role="radiogroup"
          aria-label="製作モード"
        >
          {SIGN_MODES.map((m) => (
            <button
              key={m.id}
              id={`sign-${index}-mode-${m.id}`}
              type="button"
              role="radio"
              aria-checked={currentMode === m.id}
              className={`editor-mode-btn${currentMode === m.id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...sign, mode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* モード別：材料選択 */}
      {isGlassFilm ? (
        <div className="editor-grid-2">
          <label className="editor-field editor-field--full">
            <span className="editor-label">ガラスフィルム（仕入れ単価）</span>
            <select
              id={`sign-${index}-glassFilm`}
              className="editor-select"
              value={glassFilmSelect.selectedValue}
              onChange={(e) => handleMaterialChange('glassFilm', e.target.value)}
            >
              <option value="">なし</option>
              {glassFilmSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>
                  {glassFilmSelect.savedLabel}
                </option>
              )}
              {glassFilmSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatOptionLabel(item)}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : isInkjet ? (
        <div className="editor-grid-2">
          <label className="editor-field">
            <span className="editor-label">メディア（仕入れ単価）</span>
            <select
              id={`sign-${index}-media`}
              className="editor-select"
              value={mediaSelect.selectedValue}
              onChange={(e) => handleMaterialChange('media', e.target.value)}
            >
              <option value="">なし</option>
              {mediaSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>
                  {mediaSelect.savedLabel}
                </option>
              )}
              {mediaSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatOptionLabel(item)}
                </option>
              ))}
            </select>
          </label>

          <label className="editor-field">
            <span className="editor-label">ラミネート（仕入れ単価）</span>
            <select
              id={`sign-${index}-lami`}
              className="editor-select"
              value={lamiSelect.selectedValue}
              onChange={(e) => handleMaterialChange('lami', e.target.value)}
            >
              <option value="">なし</option>
              {lamiSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>{lamiSelect.savedLabel}</option>
              )}
              {lamiSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatOptionLabel(item)}
                </option>
              ))}
            </select>
          </label>

          <label className="editor-field">
            <span className="editor-label">印刷方式</span>
            <select
              id={`sign-${index}-production`}
              className="editor-select"
              value={processingMethodState.selectedValue}
              onChange={(e) => handleProcessingMethodChange(e.target.value)}
            >
              {processingMethodState.hasSavedUnmatched && (
                <option value={SAVED_PROC_VALUE}>
                  {processingMethodState.savedLabel}
                </option>
              )}
              {processingMethodState.list.map((method, mIdx) => (
                <option key={`${method.name}-${mIdx}`} value={String(mIdx)}>
                  {method.name}（{Number(method.price).toLocaleString()}円/m）
                </option>
              ))}
            </select>
          </label>

          <div className="editor-field editor-field--checkbox-box">
            <label className="editor-switch-row">
              <input
                id={`sign-${index}-with-cut`}
                type="checkbox"
                checked={Boolean(sign.withCut)}
                onChange={(e) =>
                  onChange({ ...sign, withCut: e.target.checked })
                }
              />
              <span>カッティング加工を追加</span>
            </label>
          </div>

          {sign.withCut && (
            <label className="editor-field editor-field--full">
              <span className="editor-label">
                リタックシート（カッティング加工用）
              </span>
              <select
                id={`sign-${index}-retack-ij`}
                className="editor-select"
                value={retackSelect.selectedValue}
                onChange={(e) => handleMaterialChange('retack', e.target.value)}
              >
                <option value="">なし</option>
                {retackSelect.hasSavedUnmatched && (
                  <option value={SAVED_OPTION_VALUE}>
                    {retackSelect.savedLabel}
                  </option>
                )}
                {retackSelect.list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {formatOptionLabel(item)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ) : (
        <div className="editor-grid-2">
          <label className="editor-field">
            <span className="editor-label">カッティングシート（仕入れ単価）</span>
            <select
              id={`sign-${index}-cutting`}
              className="editor-select"
              value={cuttingSelect.selectedValue}
              onChange={(e) => handleMaterialChange('cutting', e.target.value)}
            >
              <option value="">なし</option>
              {cuttingSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>
                  {cuttingSelect.savedLabel}
                </option>
              )}
              {cuttingSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatOptionLabel(item)}
                </option>
              ))}
            </select>
          </label>

          <label className="editor-field">
            <span className="editor-label">リタックシート（仕入れ単価）</span>
            <select
              id={`sign-${index}-retack`}
              className="editor-select"
              value={retackSelect.selectedValue}
              onChange={(e) => handleMaterialChange('retack', e.target.value)}
            >
              <option value="">なし</option>
              {retackSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>
                  {retackSelect.savedLabel}
                </option>
              )}
              {retackSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatOptionLabel(item)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* 使用数量（m）＋ 在取り自動計算パネル */}
      <div className="editor-meters-block">
        <div className="editor-meters-row">
          <label className="editor-field editor-field--grow">
            <span className="editor-label">使用数量（m）</span>
            <input
              id={`sign-${index}-meters`}
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              className="editor-input"
              placeholder="例：2.5"
              value={sign.meters}
              onChange={(e) => onChange({ ...sign, meters: e.target.value })}
            />
          </label>

          <button
            id={`sign-${index}-toggle-calc`}
            type="button"
            className={`editor-calc-toggle-btn${showCalcPanel ? ' is-open' : ''}`}
            onClick={() => setShowCalcPanel((prev) => !prev)}
          >
            <CalculatorIcon size={16} />
            <span>在取り自動計算</span>
          </button>
        </div>

        {showCalcPanel && (
          <div className="meter-calc-panel" aria-label="在取り自動計算パネル">
            <p className="meter-calc-caption">
              シート幅：{SHEET_WIDTH_MM}mm固定（有効幅 {EFFECTIVE_WIDTH_MM}mm ／
              サイン間 {GAP_MARGIN_MM}mm ／ 前後余白 {END_MARGIN_MM}mm）
            </p>
            <div className="meter-calc-inputs">
              <label className="editor-field">
                <span className="editor-label">幅（mm）</span>
                <input
                  id={`sign-${index}-calc-width`}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  className="editor-input"
                  placeholder="例：1800"
                  value={panelWidth}
                  onChange={(e) => setPanelWidth(e.target.value)}
                />
              </label>
              <label className="editor-field">
                <span className="editor-label">高さ（mm）</span>
                <input
                  id={`sign-${index}-calc-height`}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  className="editor-input"
                  placeholder="例：900"
                  value={panelHeight}
                  onChange={(e) => setPanelHeight(e.target.value)}
                />
              </label>
              <label className="editor-field">
                <span className="editor-label">枚数</span>
                <input
                  id={`sign-${index}-calc-count`}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  className="editor-input"
                  value={panelCount}
                  onChange={(e) => setPanelCount(e.target.value)}
                />
              </label>
            </div>

            <label className="editor-switch-row meter-calc-split">
              <input
                id={`sign-${index}-calc-split`}
                type="checkbox"
                checked={allowSplit}
                onChange={(e) => setAllowSplit(e.target.checked)}
              />
              <span>分割貼りを許可（長辺2〜10分割の最適長さを比較）</span>
            </label>

            <div className="meter-calc-footer">
              <div className="meter-calc-result">
                {meterPreview.valid ? (
                  <>
                    <strong>必要数量：{meterPreview.meters} m</strong>
                    <span>
                      （{meterPreview.forcedSplit ? '強制分割 ' : ''}
                      {meterPreview.splitCount > 1
                        ? `${meterPreview.splitCount}分割`
                        : '無分割'}
                      {meterPreview.rotated ? '・回転' : ''}）
                    </span>
                  </>
                ) : (
                  <span>幅・高さ・枚数を入力すると必要mを自動算出します</span>
                )}
              </div>

              <button
                id={`sign-${index}-calc-apply`}
                type="button"
                className="editor-primary-mini-btn"
                disabled={!meterPreview.valid}
                onClick={handleApplyCalculatedMeters}
              >
                数量に反映
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 材料掛け率（glassFilm は直接表示、inkjet/cutting は折りたたみ詳細枠で全単価調整可） */}
      {isGlassFilm ? (
        <label className="editor-field">
          <span className="editor-label">材料掛け率（倍）</span>
          <div className="editor-unit-input-wrap">
            <input
              id={`sign-${index}-material-rate`}
              type="number"
              inputMode="decimal"
              min="1.0"
              step="0.05"
              className="editor-input"
              value={sign.materialRate}
              onChange={(e) =>
                onChange({ ...sign, materialRate: e.target.value })
              }
            />
            <span className="editor-unit-suffix">倍</span>
          </div>
        </label>
      ) : (
        <div className="rate-adjust-block">
          <button
            id={`sign-${index}-toggle-rates`}
            type="button"
            className="rate-adjust-toggle"
            aria-expanded={showRatePanel}
            onClick={() => setShowRatePanel((prev) => !prev)}
          >
            <span>単価・掛け率の個別調整</span>
            <span className="rate-adjust-summary">
              掛け率 {sign.materialRate === '' ? '1.2' : sign.materialRate}倍 ／
              カット {sign.cutCostRate === '' ? '300' : sign.cutCostRate}円
              {showRatePanel ? ' ▲' : ' ▼'}
            </span>
          </button>

          {showRatePanel && (
            <div className="rate-adjust-grid">
              <label className="editor-field">
                <span className="editor-mini-label">材料掛け率（倍）</span>
                <input
                  id={`sign-${index}-material-rate`}
                  type="number"
                  inputMode="decimal"
                  min="1.0"
                  step="0.05"
                  className="editor-input"
                  value={sign.materialRate}
                  onChange={(e) =>
                    onChange({ ...sign, materialRate: e.target.value })
                  }
                />
              </label>

              <label className="editor-field">
                <span className="editor-mini-label">シートカット単価（円/m）</span>
                <input
                  id={`sign-${index}-cut-cost-rate`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="50"
                  className="editor-input"
                  value={sign.cutCostRate}
                  onChange={(e) =>
                    onChange({ ...sign, cutCostRate: e.target.value })
                  }
                />
              </label>

              {(isCutting || sign.withCut) && (
                <label className="editor-field">
                  <span className="editor-mini-label">
                    カッティング加工単価（円/m）
                  </span>
                  <input
                    id={`sign-${index}-cutting-process-rate`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="100"
                    className="editor-input"
                    value={sign.cuttingProcessRate}
                    onChange={(e) =>
                      onChange({ ...sign, cuttingProcessRate: e.target.value })
                    }
                  />
                </label>
              )}

              {isInkjet && (
                <label className="editor-field">
                  <span className="editor-mini-label">
                    インクジェット利益調整費（円/m）
                  </span>
                  <input
                    id={`sign-${index}-profit-adjust-rate`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="100"
                    className="editor-input"
                    value={sign.profitAdjustRate}
                    onChange={(e) =>
                      onChange({ ...sign, profitAdjustRate: e.target.value })
                    }
                  />
                </label>
              )}

              {isCutting && (
                <label className="editor-field">
                  <span className="editor-mini-label">
                    カッティング利益調整費（円/m）
                  </span>
                  <input
                    id={`sign-${index}-cutting-profit-adjust-rate`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="100"
                    className="editor-input"
                    value={sign.cuttingProfitAdjustRate}
                    onChange={(e) =>
                      onChange({
                        ...sign,
                        cuttingProfitAdjustRate: e.target.value,
                      })
                    }
                  />
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {/* 副資材・オプション（subMaterials） */}
      <div className="sub-materials-section">
        <div className="sub-materials-head">
          <span className="editor-label">副資材・オプション（板材・部材など）</span>
          <button
            id={`sign-${index}-add-sub`}
            type="button"
            className="editor-ghost-add-btn"
            onClick={handleAddSubMaterial}
          >
            <PlusIcon size={14} />
            <span>副資材を追加</span>
          </button>
        </div>

        {(sign.subMaterials || []).length > 0 && (
          <div className="sub-materials-list">
            {sign.subMaterials.map((sm, smIdx) => {
              const subCalc = subMaterialResults?.[smIdx]
              const subBelowMin = Boolean(subCalc?.isBelowMin)
              return (
                <div
                  className={`sub-material-row${
                    subBelowMin ? ' sub-material-row--alert' : ''
                  }`}
                  key={sm.id}
                >
                  <div className="sub-material-top">
                    <input
                      id={`sign-${index}-sub-${smIdx}-name`}
                      type="text"
                      className="editor-input"
                      placeholder="品名（例：アルミ複合板 3mm）"
                      value={sm.name}
                      onChange={(e) =>
                        handleUpdateSubMaterial(sm.id, 'name', e.target.value)
                      }
                    />
                    <button
                      type="button"
                      className="editor-icon-danger-btn"
                      onClick={() => handleRemoveSubMaterial(sm.id)}
                      aria-label={`副資材 ${smIdx + 1} を削除`}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>

                  <div className="sub-material-nums sub-material-nums--4">
                    <label className="editor-field">
                      <span className="editor-mini-label">仕入単価（円）</span>
                      <input
                        id={`sign-${index}-sub-${smIdx}-price`}
                        type="number"
                        inputMode="numeric"
                        className="editor-input"
                        placeholder="0"
                        value={sm.unitPrice}
                        onChange={(e) =>
                          handleUpdateSubMaterial(
                            sm.id,
                            'unitPrice',
                            e.target.value,
                          )
                        }
                      />
                    </label>
                    <label className="editor-field">
                      <span className="editor-mini-label">数量</span>
                      <input
                        id={`sign-${index}-sub-${smIdx}-qty`}
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        className="editor-input"
                        value={sm.quantity}
                        onChange={(e) =>
                          handleUpdateSubMaterial(
                            sm.id,
                            'quantity',
                            e.target.value,
                          )
                        }
                      />
                    </label>
                    <label className="editor-field">
                      <span className="editor-mini-label">掛け率</span>
                      <input
                        id={`sign-${index}-sub-${smIdx}-rate`}
                        type="number"
                        inputMode="decimal"
                        step="0.05"
                        className="editor-input"
                        value={sm.rate}
                        onChange={(e) =>
                          handleUpdateSubMaterial(sm.id, 'rate', e.target.value)
                        }
                      />
                    </label>
                    <label className="editor-field">
                      <span className="editor-mini-label">調整単価</span>
                      <input
                        id={`sign-${index}-sub-${smIdx}-adjusted`}
                        type="number"
                        inputMode="numeric"
                        className={`editor-input${
                          subBelowMin ? ' editor-input--error' : ''
                        }`}
                        placeholder={String(subCalc?.calculatedUnitPrice ?? 0)}
                        value={sm.adjustedUnitPrice ?? ''}
                        onChange={(e) =>
                          handleUpdateSubMaterial(
                            sm.id,
                            'adjustedUnitPrice',
                            e.target.value,
                          )
                        }
                      />
                    </label>
                  </div>

                  <div className="line-item-meta-row">
                    <span>
                      計算単価：¥
                      {(subCalc?.calculatedUnitPrice ?? 0).toLocaleString()}
                    </span>
                    <span>
                      小計：¥{(subCalc?.subtotal ?? 0).toLocaleString()}
                    </span>
                  </div>

                  {subBelowMin && (
                    <p className="below-cost-alert" role="alert">
                      <AlertIcon size={14} />
                      <span>
                        下限割れ警告：適用単価（¥
                        {(subCalc?.finalUnitPrice ?? 0).toLocaleString()}
                        ）が最低単価（¥
                        {Math.round(subCalc?.minUnitPrice ?? 0).toLocaleString()}
                        ）を下回っています。
                      </span>
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 本体計算内訳・推定利益・最終調整額・サイン合計バー */}
      <div className="sign-calc-footer">
        <div className="sign-calc-breakdown">
          <span>
            システム計算額（{totalBarPartLabel}）：¥
            {Math.round(calcResult.sheetCalculatedTotal).toLocaleString()}
          </span>
          <span>
            原価下限：¥{Math.round(calcResult.sheetMinPrice).toLocaleString()}
          </span>
        </div>

        <div className="sign-profit-row">
          <span
            className={
              sheetEstimatedProfit < 0 ? 'sign-profit-negative' : undefined
            }
          >
            {profitLabel}：{formatSignedYen(sheetEstimatedProfit)}
          </span>
          {(sign.subMaterials || []).length > 0 && (
            <span
              className={
                subMaterialsEstimatedProfit < 0
                  ? 'sign-profit-negative'
                  : undefined
              }
            >
              推定利益（副資材分）：
              {formatSignedYen(subMaterialsEstimatedProfit)}
            </span>
          )}
        </div>

        <label className="editor-field">
          <span className="editor-label">
            最終調整額（空欄時は{totalBarPartLabel}計算額を採用）
          </span>
          <input
            id={`sign-${index}-adjusted`}
            type="number"
            inputMode="numeric"
            className={`editor-input${
              isSheetBelowCost ? ' editor-input--error' : ''
            }`}
            placeholder={String(calcResult.sheetCalculatedTotal)}
            value={sign.adjustedTotal}
            onChange={(e) =>
              onChange({ ...sign, adjustedTotal: e.target.value })
            }
          />
        </label>

        {isSheetBelowCost && (
          <p className="below-cost-alert" role="alert">
            <AlertIcon size={15} />
            <span>
              原価割れ警告：{totalBarPartLabel}調整額（¥
              {Math.round(calcResult.sheetFinalTotal).toLocaleString()}
              ）が原価下限（¥
              {Math.round(calcResult.sheetMinPrice).toLocaleString()}
              ）を下回っています。
            </span>
          </p>
        )}

        {/* サイン合計バー */}
        <div className="sign-total-bar">
          <span className="sign-total-bar-breakdown">
            ({totalBarPartLabel} ¥
            {Math.round(calcResult.sheetFinalTotal).toLocaleString()} ＋ 副資材 ¥
            {Math.round(calcResult.subMaterialsTotal).toLocaleString()})
          </span>
          <strong className="sign-total-bar-amount">
            ¥{Math.round(total).toLocaleString()}
          </strong>
        </div>
      </div>
    </section>
  )
}
