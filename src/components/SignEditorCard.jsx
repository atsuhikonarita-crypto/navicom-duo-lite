import { useMemo, useState } from 'react'
import { calculateMeters, resolveSheetWidthMm } from '../utils/calculateMeters.js'
import {
  createEmptySubMaterial,
  PRODUCTION_TYPE_OPTIONS,
} from '../utils/estimateCalc.js'
import { formatCurrency, parseNumber } from '../utils/format.js'
import { AlertIcon, CalculatorIcon, PlusIcon, TrashIcon } from './Icons.jsx'

const SAVED_OPTION_VALUE = '__SAVED_CUSTOM__'

/**
 * 選択肢リストから現在の材料値に一致するオプションを探し、
 * 見つからない場合は保存済み値を一時オプションとして保持する（値が0に消えるのを防止）
 */
function resolveSelectOptions(catalogItems, currentName, currentPrice, currentWidth) {
  const list = Array.isArray(catalogItems) ? catalogItems : []
  const priceNum = parseNumber(currentPrice) ?? 0
  const trimmedName = String(currentName || '').trim()

  const exactByName = trimmedName
    ? list.find((item) => item.name === trimmedName)
    : null
  const exactByPrice =
    !exactByName && priceNum > 0
      ? list.find((item) => item.price === priceNum)
      : null

  const matched = exactByName || exactByPrice
  const hasSavedUnmatched = !matched && (trimmedName !== '' || priceNum > 0)

  const selectedValue = matched
    ? matched.id
    : hasSavedUnmatched
      ? SAVED_OPTION_VALUE
      : ''

  return {
    list,
    selectedValue,
    hasSavedUnmatched,
    savedLabel: `保存済み：${trimmedName || '既存単価'}（${formatCurrency(priceNum)}）`,
    matchedWidth: matched?.width || parseNumber(currentWidth) || 0,
  }
}

/**
 * サイン明細1件の編集カード
 * - インクジェット / カッティングシートのモード切替
 * - 材料選択（保存済み値フォールバック保持付き）
 * - 在取り（シート所要量）自動計算パネル
 * - 副資材・基材（subMaterials）追加/削除
 * - 最終調整金額と原価割れ警告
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
  const [panelWidth, setPanelWidth] = useState('')
  const [panelHeight, setPanelHeight] = useState('')
  const [panelCount, setPanelCount] = useState('1')
  const [allowSplit, setAllowSplit] = useState(true)

  const isInkjet = sign.mode !== 'cutting'

  const mediaSelect = useMemo(
    () =>
      resolveSelectOptions(
        catalog.media,
        sign.mediaName,
        sign.mediaPrice,
        sign.mediaWidth,
      ),
    [catalog.media, sign.mediaName, sign.mediaPrice, sign.mediaWidth],
  )

  const lamiSelect = useMemo(
    () =>
      resolveSelectOptions(
        catalog.lami,
        sign.lamiName,
        sign.lamiPrice,
        sign.lamiWidth,
      ),
    [catalog.lami, sign.lamiName, sign.lamiPrice, sign.lamiWidth],
  )

  const cuttingSelect = useMemo(
    () =>
      resolveSelectOptions(
        catalog.cutting,
        sign.cuttingName,
        sign.cuttingPrice,
        sign.cuttingWidth,
      ),
    [catalog.cutting, sign.cuttingName, sign.cuttingPrice, sign.cuttingWidth],
  )

  const retackSelect = useMemo(
    () =>
      resolveSelectOptions(
        catalog.retack,
        sign.retackName,
        sign.retackPrice,
        sign.retackWidth,
      ),
    [catalog.retack, sign.retackName, sign.retackPrice, sign.retackWidth],
  )

  // 選択中材料幅のうち最小の正の値（未設定時は 1370mm）
  const activeSheetWidthMm = useMemo(() => {
    const widths = isInkjet
      ? [
          mediaSelect.matchedWidth,
          lamiSelect.matchedWidth,
          sign.withCut ? retackSelect.matchedWidth : 0,
        ]
      : [cuttingSelect.matchedWidth, retackSelect.matchedWidth]
    return resolveSheetWidthMm(widths)
  }, [
    isInkjet,
    mediaSelect.matchedWidth,
    lamiSelect.matchedWidth,
    retackSelect.matchedWidth,
    cuttingSelect.matchedWidth,
    sign.withCut,
  ])

  const meterPreview = useMemo(
    () =>
      calculateMeters({
        widthMm: panelWidth,
        heightMm: panelHeight,
        count: panelCount,
        sheetWidthMm: activeSheetWidthMm,
        allowSplit,
      }),
    [panelWidth, panelHeight, panelCount, activeSheetWidthMm, allowSplit],
  )

  const handleMaterialChange = (slot, optionId) => {
    const bucket = catalog[slot] || []
    if (optionId === SAVED_OPTION_VALUE) return

    if (!optionId) {
      onChange({
        ...sign,
        [`${slot}Id`]: '',
        [`${slot}Name`]: '',
        [`${slot}Price`]: 0,
        [`${slot}Width`]: 0,
      })
      return
    }

    const picked = bucket.find((item) => item.id === optionId)
    if (!picked) return
    onChange({
      ...sign,
      [`${slot}Id`]: picked.id,
      [`${slot}Name`]: picked.name,
      [`${slot}Price`]: picked.price,
      [`${slot}Width`]: picked.width,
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

  const { calculatedTotal, total, isBelowCost, calcResult } = calcSummary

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
          <strong className={`editor-card-total${isBelowCost ? ' is-below-cost' : ''}`}>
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

      {/* サイン名称 */}
      <label className="editor-field">
        <span className="editor-label">サイン名称（任意）</span>
        <input
          id={`sign-${index}-name`}
          type="text"
          className="editor-input"
          placeholder="例：入口ファサード看板、ガラス切文字"
          value={sign.name}
          onChange={(e) => onChange({ ...sign, name: e.target.value })}
        />
      </label>

      {/* モード切替（インクジェット / カッティング） */}
      <div className="editor-field">
        <span className="editor-label">製作モード</span>
        <div className="editor-mode-toggle" role="radiogroup" aria-label="製作モード">
          <button
            id={`sign-${index}-mode-inkjet`}
            type="button"
            className={`editor-mode-btn${isInkjet ? ' is-active' : ''}`}
            onClick={() => onChange({ ...sign, mode: 'inkjet' })}
          >
            インクジェット
          </button>
          <button
            id={`sign-${index}-mode-cutting`}
            type="button"
            className={`editor-mode-btn${!isInkjet ? ' is-active' : ''}`}
            onClick={() => onChange({ ...sign, mode: 'cutting' })}
          >
            カッティングシート
          </button>
        </div>
      </div>

      {/* モード別：材料選択 */}
      {isInkjet ? (
        <div className="editor-grid-2">
          <label className="editor-field">
            <span className="editor-label">メディア</span>
            <select
              id={`sign-${index}-media`}
              className="editor-select"
              value={mediaSelect.selectedValue}
              onChange={(e) => handleMaterialChange('media', e.target.value)}
            >
              <option value="">選択なし（0円）</option>
              {mediaSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>{mediaSelect.savedLabel}</option>
              )}
              {mediaSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{formatCurrency(item.price)}
                  {item.width > 0 ? ` / ${item.width}mm` : ''}）
                </option>
              ))}
            </select>
          </label>

          <label className="editor-field">
            <span className="editor-label">ラミネート</span>
            <select
              id={`sign-${index}-lami`}
              className="editor-select"
              value={lamiSelect.selectedValue}
              onChange={(e) => handleMaterialChange('lami', e.target.value)}
            >
              <option value="">選択なし（0円）</option>
              {lamiSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>{lamiSelect.savedLabel}</option>
              )}
              {lamiSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{formatCurrency(item.price)}
                  {item.width > 0 ? ` / ${item.width}mm` : ''}）
                </option>
              ))}
            </select>
          </label>

          <label className="editor-field">
            <span className="editor-label">印刷方式</span>
            <select
              id={`sign-${index}-production`}
              className="editor-select"
              value={String(sign.productionType ?? 800)}
              onChange={(e) =>
                onChange({ ...sign, productionType: Number(e.target.value) })
              }
            >
              {PRODUCTION_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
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
              <span>カッティング加工を追加（+1,000円/m）</span>
            </label>
          </div>

          {sign.withCut && (
            <label className="editor-field editor-field--full">
              <span className="editor-label">リタックシート（カッティング加工用）</span>
              <select
                id={`sign-${index}-retack-ij`}
                className="editor-select"
                value={retackSelect.selectedValue}
                onChange={(e) => handleMaterialChange('retack', e.target.value)}
              >
                <option value="">選択なし（0円）</option>
                {retackSelect.hasSavedUnmatched && (
                  <option value={SAVED_OPTION_VALUE}>{retackSelect.savedLabel}</option>
                )}
                {retackSelect.list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}（{formatCurrency(item.price)}
                    {item.width > 0 ? ` / ${item.width}mm` : ''}）
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ) : (
        <div className="editor-grid-2">
          <label className="editor-field">
            <span className="editor-label">カッティングシート</span>
            <select
              id={`sign-${index}-cutting`}
              className="editor-select"
              value={cuttingSelect.selectedValue}
              onChange={(e) => handleMaterialChange('cutting', e.target.value)}
            >
              <option value="">選択なし（0円）</option>
              {cuttingSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>{cuttingSelect.savedLabel}</option>
              )}
              {cuttingSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{formatCurrency(item.price)}
                  {item.width > 0 ? ` / ${item.width}mm` : ''}）
                </option>
              ))}
            </select>
          </label>

          <label className="editor-field">
            <span className="editor-label">リタックシート</span>
            <select
              id={`sign-${index}-retack`}
              className="editor-select"
              value={retackSelect.selectedValue}
              onChange={(e) => handleMaterialChange('retack', e.target.value)}
            >
              <option value="">選択なし（0円）</option>
              {retackSelect.hasSavedUnmatched && (
                <option value={SAVED_OPTION_VALUE}>{retackSelect.savedLabel}</option>
              )}
              {retackSelect.list.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{formatCurrency(item.price)}
                  {item.width > 0 ? ` / ${item.width}mm` : ''}）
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
            <span className="editor-label">使用数量（m・小数可）</span>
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
            <span>在取り計算</span>
          </button>
        </div>

        {showCalcPanel && (
          <div className="meter-calc-panel" aria-label="在取り自動計算パネル">
            <p className="meter-calc-caption">
              シート幅：{activeSheetWidthMm}mm（有効幅 {activeSheetWidthMm - 30}mm ／ 前後余白200mm）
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
              <span>分割貼りを許可（2〜10分割の最適長さを比較）</span>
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
                      {meterPreview.rotated ? '・90度回転' : ''}）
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

      {/* 副資材・基材（subMaterials） */}
      <div className="sub-materials-section">
        <div className="sub-materials-head">
          <span className="editor-label">副資材・基材（プレート・板材など）</span>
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
            {sign.subMaterials.map((sm, smIdx) => (
              <div className="sub-material-row" key={sm.id}>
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
                <div className="sub-material-nums">
                  <label className="editor-field">
                    <span className="editor-mini-label">単価（円）</span>
                    <input
                      id={`sign-${index}-sub-${smIdx}-price`}
                      type="number"
                      inputMode="numeric"
                      className="editor-input"
                      placeholder="0"
                      value={sm.unitPrice}
                      onChange={(e) =>
                        handleUpdateSubMaterial(sm.id, 'unitPrice', e.target.value)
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
                        handleUpdateSubMaterial(sm.id, 'quantity', e.target.value)
                      }
                    />
                  </label>
                  <label className="editor-field">
                    <span className="editor-mini-label">掛け率</span>
                    <input
                      id={`sign-${index}-sub-${smIdx}-rate`}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      className="editor-input"
                      value={sm.rate}
                      onChange={(e) =>
                        handleUpdateSubMaterial(sm.id, 'rate', e.target.value)
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 計算結果サマリーと最終調整金額 */}
      <div className="sign-calc-footer">
        <div className="sign-calc-breakdown">
          <span>システム計算額：{formatCurrency(calculatedTotal)}</span>
          <span>原価下限（minPrice）：{formatCurrency(Math.round(calcResult.minPrice))}</span>
        </div>

        <label className="editor-field">
          <span className="editor-label">最終調整金額（空欄時は計算額を採用）</span>
          <input
            id={`sign-${index}-adjusted`}
            type="number"
            inputMode="numeric"
            className={`editor-input${isBelowCost ? ' editor-input--error' : ''}`}
            placeholder={String(calculatedTotal)}
            value={sign.adjustedTotal}
            onChange={(e) =>
              onChange({ ...sign, adjustedTotal: e.target.value })
            }
          />
        </label>

        {isBelowCost && (
          <p className="below-cost-alert" role="alert">
            <AlertIcon size={15} />
            <span>
              原価割れ警告：調整金額（{formatCurrency(total)}）が原価下限（
              {formatCurrency(Math.round(calcResult.minPrice))}）を下回っています。
            </span>
          </p>
        )}
      </div>
    </section>
  )
}
