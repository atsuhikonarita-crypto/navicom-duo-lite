import { useState, useSyncExternalStore } from 'react'
import { MENU_SECTIONS } from '../data/navigation.js'
import {
  BrandMark,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LockIcon,
  MenuIcon,
  ShieldIcon,
} from './Icons.jsx'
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

/**
 * 認証通過後の「NAVICOM Duo Lite」トップ画面シェル
 * - 外側画面（< 768px）：上部ヘッダー＋1ペイン表示＋下部片手メニューバー
 * - 内側大画面（>= 768px）：左ナビ＆項目リスト＋右詳細ペインの2ペイン構成
 */
export default function DuoShell({ onLock }) {
  const [activeSectionId, setActiveSectionId] = useState(MENU_SECTIONS[0].id)
  const [selectedItemBySection, setSelectedItemBySection] = useState(() =>
    Object.fromEntries(
      MENU_SECTIONS.map((section) => [section.id, section.items[0].id]),
    ),
  )
  // モバイル（片手1ペイン）時のみ「一覧」と「詳細」の遷移状態を管理
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const isTwoPane = useSyncExternalStore(
    subscribeTwoPane,
    getTwoPaneSnapshot,
    () => false,
  )

  const activeSection =
    MENU_SECTIONS.find((section) => section.id === activeSectionId) ||
    MENU_SECTIONS[0]

  const activeItemId =
    selectedItemBySection[activeSection.id] || activeSection.items[0].id

  const activeItem =
    activeSection.items.find((item) => item.id === activeItemId) ||
    activeSection.items[0]

  const handleSelectSection = (sectionId) => {
    setActiveSectionId(sectionId)
    setMobileDetailOpen(false)
  }

  const handleSelectItem = (itemId) => {
    setSelectedItemBySection((prev) => ({
      ...prev,
      [activeSection.id]: itemId,
    }))
    if (!isTwoPane) {
      setMobileDetailOpen(true)
    }
  }

  return (
    <div className="duo-app">
      {/* 共通トップヘッダー（外側・内側どちらでも右上にロックボタンを固定配置） */}
      <header className="duo-header">
        <div className="duo-header-brand">
          <span className="duo-header-mark" aria-hidden="true">
            <BrandMark size={30} />
          </span>
          <div className="duo-header-titles">
            <h1 className="duo-header-title">NAVICOM Duo Lite</h1>
            <span className="duo-header-mode">
              {isTwoPane ? '2ペイン表示' : activeSection.label}
            </span>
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

      {/* メイン領域：幅768px以上で2ペイン、未満で1ペイン表示 */}
      <div className="duo-workspace">
        {/* 左ペイン（2ペイン時は常時表示、片手時は詳細を開いていない時に一覧を表示） */}
        <aside
          className={`duo-primary-pane${
            !isTwoPane && mobileDetailOpen ? ' is-hidden-mobile' : ''
          }`}
          aria-label="メニューおよび項目一覧"
        >
          {/* 内側2ペイン専用の主要メニューナビゲーション */}
          <nav className="duo-side-nav" aria-label="主要メニュー">
            <p className="duo-pane-caption">メニュー</p>
            <ul className="duo-side-nav-list">
              {MENU_SECTIONS.map((section) => {
                const isActive = section.id === activeSection.id
                return (
                  <li key={section.id}>
                    <button
                      id={`side-nav-${section.id}`}
                      type="button"
                      className={`duo-side-nav-btn${isActive ? ' is-active' : ''}`}
                      onClick={() => handleSelectSection(section.id)}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <span className="duo-side-nav-icon">
                        <MenuIcon name={section.id} size={19} />
                      </span>
                      <span className="duo-side-nav-text">
                        <span className="duo-side-nav-label">
                          {section.label}
                        </span>
                        <span className="duo-side-nav-sub">
                          {section.subtitle}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          {/* 選択中セクションの概要と項目リスト */}
          <section
            className="duo-section-list-area"
            aria-labelledby="section-list-heading"
          >
            <div className="duo-section-intro">
              <div className="duo-section-heading-row">
                <h2 id="section-list-heading" className="duo-section-heading">
                  {activeSection.label}
                </h2>
                <span className="duo-sync-label">{activeSection.syncSource}</span>
              </div>
              <p className="duo-section-desc">{activeSection.description}</p>
            </div>

            <div className="duo-item-list" role="list">
              {activeSection.items.map((item) => {
                const isSelected = item.id === activeItem.id
                return (
                  <button
                    key={item.id}
                    id={`item-card-${item.id}`}
                    type="button"
                    role="listitem"
                    className={`duo-item-card${
                      isTwoPane && isSelected ? ' is-selected' : ''
                    }`}
                    onClick={() => handleSelectItem(item.id)}
                    aria-current={
                      isTwoPane && isSelected ? 'true' : undefined
                    }
                  >
                    <div className="duo-item-card-top">
                      <span className="duo-item-tag">{item.tag}</span>
                      <span className="duo-item-meta">{item.meta}</span>
                    </div>
                    <h3 className="duo-item-title">{item.title}</h3>
                    <p className="duo-item-summary">{item.summary}</p>
                    <span className="duo-item-chevron" aria-hidden="true">
                      <ChevronRightIcon size={17} />
                    </span>
                  </button>
                )
              })}
            </div>

            {/* ホーム画面の片手クイックショートカット */}
            {activeSection.id === 'home' && (
              <div className="duo-quick-grid" aria-label="クイックメニュー">
                {MENU_SECTIONS.filter((s) => s.id !== 'home').map((section) => (
                  <button
                    key={section.id}
                    id={`quick-jump-${section.id}`}
                    type="button"
                    className="duo-quick-btn"
                    onClick={() => handleSelectSection(section.id)}
                  >
                    <span className="duo-quick-icon">
                      <MenuIcon name={section.id} size={18} />
                    </span>
                    <span className="duo-quick-label">{section.label}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>

        {/* 右ペイン（2ペイン時は常時表示、片手時は項目選択時に表示） */}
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
                <span>{activeSection.label}一覧に戻る</span>
              </button>
            </div>
          )}

          <article className="duo-detail-sheet" key={activeItem.id}>
            <header className="duo-detail-header">
              <div className="duo-detail-meta-row">
                <span className="duo-detail-category">
                  {activeSection.label} / {activeItem.tag}
                </span>
                <span className="duo-detail-status">
                  <CheckCircleIcon size={14} />
                  <span>{activeItem.meta}</span>
                </span>
              </div>
              <h2 className="duo-detail-title">{activeItem.title}</h2>
              <p className="duo-detail-lead">{activeItem.summary}</p>
            </header>

            <section className="duo-detail-specs" aria-label="項目詳細">
              <dl className="duo-spec-list">
                {activeItem.details.map((row) => (
                  <div className="duo-spec-row" key={row.label}>
                    <dt className="duo-spec-label">{row.label}</dt>
                    <dd className="duo-spec-value">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="duo-detail-note-box" aria-label="補足案内">
              <h3 className="duo-detail-note-title">画面構成メモ</h3>
              <p className="duo-detail-note-body">{activeItem.notes}</p>
            </section>

            {/* 設定セクションの詳細には明示的な端末ロック操作も配置 */}
            {activeSection.id === 'settings' && (
              <section className="duo-security-action">
                <div className="duo-security-info">
                  <span className="duo-security-icon" aria-hidden="true">
                    <ShieldIcon size={20} />
                  </span>
                  <div>
                    <h3 className="duo-security-title">
                      端末の認証状態を解除する
                    </h3>
                    <p className="duo-security-text">
                      localStorage に保存された解除状態を削除し、起動時パスコード画面へ戻ります。
                    </p>
                  </div>
                </div>
                <button
                  id="btn-settings-lock"
                  type="button"
                  className="duo-danger-btn"
                  onClick={onLock}
                >
                  <LockIcon size={16} />
                  <span>今すぐロックする</span>
                </button>
              </section>
            )}
          </article>
        </main>
      </div>

      {/* 外側縦長画面（片手操作）専用の下部主要メニューバー */}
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
              <span className="duo-bottom-nav-label">{section.shortLabel}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
