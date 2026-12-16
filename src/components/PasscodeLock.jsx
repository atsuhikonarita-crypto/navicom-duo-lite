import { useCallback, useEffect, useRef, useState } from 'react'
import { BackspaceIcon, BrandMark, LockIcon } from './Icons.jsx'
import './PasscodeLock.css'

// 初期構築時の正解パスコード（4桁）
const VALID_PASSCODE = '1234'
const PASSCODE_LENGTH = 4

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
]

/**
 * 起動時4桁パスコードロック画面
 * - 数字キーを4桁入力すると自動判定
 * - 片手操作しやすい大型キー配列とキーボード入力の両対応
 */
export default function PasscodeLock({ onUnlock }) {
  const [digits, setDigits] = useState('')
  const [status, setStatus] = useState('idle') // 'idle' | 'error' | 'success'
  const [errorMessage, setErrorMessage] = useState('')
  const timerRef = useRef(null)

  // アンマウント時にタイマーを安全に解放
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  const evaluateCode = useCallback(
    (nextCode) => {
      if (nextCode === VALID_PASSCODE) {
        setStatus('success')
        setErrorMessage('')
        timerRef.current = setTimeout(() => {
          onUnlock()
        }, 200)
        return
      }

      // 不正解時はエラー表示とシェイク演出のあと入力をクリア
      setStatus('error')
      setErrorMessage('パスコードが正しくありません')
      timerRef.current = setTimeout(() => {
        setDigits('')
        setStatus('idle')
      }, 550)
    },
    [onUnlock],
  )

  const handleDigitInput = useCallback(
    (num) => {
      if (status === 'success') return

      // エラー演出中に次の数字が押された場合は即座に新しい入力を開始
      if (status === 'error') {
        if (timerRef.current) {
          clearTimeout(timerRef.current)
        }
        setStatus('idle')
        setErrorMessage('')
        setDigits(num)
        return
      }

      if (digits.length >= PASSCODE_LENGTH) return

      const nextCode = digits + num
      setDigits(nextCode)
      if (errorMessage) {
        setErrorMessage('')
      }

      if (nextCode.length === PASSCODE_LENGTH) {
        evaluateCode(nextCode)
      }
    },
    [digits, errorMessage, evaluateCode, status],
  )

  const handleBackspace = useCallback(() => {
    if (status === 'success') return
    if (status === 'error') {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
      setStatus('idle')
      setDigits('')
      return
    }
    setDigits((prev) => prev.slice(0, -1))
  }, [status])

  const handleClear = useCallback(() => {
    if (status === 'success') return
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }
    setStatus('idle')
    setErrorMessage('')
    setDigits('')
  }, [status])

  // ハードウェアキーボード入力にも対応
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        handleDigitInput(event.key)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        handleBackspace()
      } else if (event.key === 'Escape' || event.key === 'Delete') {
        event.preventDefault()
        handleClear()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleBackspace, handleClear, handleDigitInput])

  return (
    <main className="lock-screen" aria-labelledby="lock-title">
      <section className="lock-panel">
        <header className="lock-header">
          <div className="lock-brand" aria-hidden="true">
            <BrandMark size={40} />
          </div>
          <h1 id="lock-title" className="lock-title">
            NAVICOM Duo Lite
          </h1>
          <p className="lock-subtitle">
            <LockIcon size={15} />
            <span>4桁のパスコードを入力してください</span>
          </p>
        </header>

        {/* パスコード入力インジケーター（4桁） */}
        <div className="lock-indicator-area">
          <div
            className={`lock-dots lock-dots--${status}`}
            role="status"
            aria-label={`パスコード ${digits.length}桁入力済み（全${PASSCODE_LENGTH}桁）`}
          >
            {Array.from({ length: PASSCODE_LENGTH }).map((_, index) => {
              const isFilled = index < digits.length
              return (
                <span
                  key={index}
                  className={`lock-dot${isFilled ? ' is-filled' : ''}`}
                />
              )
            })}
          </div>
          <p
            id="lock-feedback"
            className={`lock-feedback${errorMessage ? ' is-error' : ''}${
              status === 'success' ? ' is-success' : ''
            }`}
            role="alert"
            aria-live="assertive"
          >
            {status === 'success'
              ? '認証しました。ホーム画面を開きます…'
              : errorMessage || '認証済みの端末は次回から自動ログインされます'}
          </p>
        </div>

        {/* 片手操作最適化テンキー */}
        <div className="lock-keypad" role="group" aria-label="数字キーパッド">
          {KEYPAD_ROWS.map((row) =>
            row.map((num) => (
              <button
                key={num}
                id={`passcode-key-${num}`}
                type="button"
                className="keypad-btn"
                onClick={() => handleDigitInput(num)}
                disabled={status === 'success'}
                aria-label={`数字 ${num}`}
              >
                <span className="keypad-digit">{num}</span>
              </button>
            )),
          )}

          <button
            id="passcode-key-clear"
            type="button"
            className="keypad-btn keypad-btn--utility"
            onClick={handleClear}
            disabled={status === 'success' || digits.length === 0}
            aria-label="入力をすべてクリア"
          >
            <span className="keypad-utility-label">クリア</span>
          </button>

          <button
            id="passcode-key-0"
            type="button"
            className="keypad-btn"
            onClick={() => handleDigitInput('0')}
            disabled={status === 'success'}
            aria-label="数字 0"
          >
            <span className="keypad-digit">0</span>
          </button>

          <button
            id="passcode-key-backspace"
            type="button"
            className="keypad-btn keypad-btn--utility"
            onClick={handleBackspace}
            disabled={status === 'success' || digits.length === 0}
            aria-label="1文字削除"
          >
            <BackspaceIcon size={22} />
          </button>
        </div>
      </section>
    </main>
  )
}
