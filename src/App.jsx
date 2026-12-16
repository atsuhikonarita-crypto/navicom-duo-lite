import { useCallback, useState } from 'react'
import DuoShell from './components/DuoShell.jsx'
import PasscodeLock from './components/PasscodeLock.jsx'

// 端末の認証状態をブラウザへ永続化する localStorage キー
const UNLOCK_STORAGE_KEY = 'navicom_duo_lite_unlocked'

function readUnlockState() {
  try {
    return window.localStorage.getItem(UNLOCK_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * NAVICOM Duo Lite ルートコンポーネント
 * - 初回起動時は4桁パスコードロック画面を表示
 * - 一度認証した端末は localStorage により次回以降スキップ
 * - ヘッダー等のロックボタンでいつでも再ロック可能
 */
export default function App() {
  const [isUnlocked, setIsUnlocked] = useState(readUnlockState)

  const handleUnlock = useCallback(() => {
    try {
      window.localStorage.setItem(UNLOCK_STORAGE_KEY, 'true')
    } catch {
      // プライベートブラウズ等で保存できない場合もメモリ上では解除を継続
    }
    setIsUnlocked(true)
  }, [])

  const handleLock = useCallback(() => {
    try {
      window.localStorage.removeItem(UNLOCK_STORAGE_KEY)
    } catch {
      // ストレージ操作不可時でも安全にロック画面へ遷移
    }
    setIsUnlocked(false)
  }, [])

  if (!isUnlocked) {
    return <PasscodeLock onUnlock={handleUnlock} />
  }

  return <DuoShell onLock={handleLock} />
}
