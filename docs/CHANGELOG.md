# NAVICOM Duo Lite 変更履歴（CHANGELOG）

変更完了時は、最新の履歴を本ファイルの先頭へ追記します。

---

## 2026-12-17 — 初期構築〜スマホ版見積作成・編集機能およびプロジェクトルール整備

### 変更内容
- **アプリ初期構築・パスコードロック**：起動時の4桁パスコードロック画面（初期コード `1234`・自動判定・`localStorage` による端末解除保持・ヘッダー／設定からの再ロック）と、iPhone Duo 外側片手操作（下部固定4タブ）↔ 内側大画面2ペイン表示のレスポンシブ土台を構築。
- **既存業務3DBの閲覧機能（GET 専用）**：見積履歴DB（期間指定・全件取得・ステータス絞込・キーワード検索・`signs`/`options`/`transports` 展開）、材料DB（キーワード検索・材料区分チップ・在庫確認・全18フィールド詳細）、売上集計（`受注確定` 案件の対象月別集計・納入場所別／カテゴリー別内訳・売上DB GAS の GET 接続状態チェック）を実装。
- **microCMS 環境変数の4変数分離・全7変数の静的参照化**：PC版（`navicom-estimate-var2`）に合わせて材料用（`VITE_MICROCMS_SERVICE_DOMAIN` / `VITE_MICROCMS_API_KEY`）と月次報告用（`VITE_MONTHLY_MICROCMS_DOMAIN` / `VITE_MONTHLY_MICROCMS_API_KEY`）に分離し、GAS 3変数を含む計7項目をすべて `import.meta.env.VITE_...` の静的参照へ統一。設定タブに3グループ・7項目の設定状況一覧を表示。
- **スマホ版見積作成・編集機能（PC版見積履歴DB共有）**：ステータス `"見積中"` 固定・`"受注確定"`／`orderNumber` 保持済み案件の編集ブロック（UI 非表示＋保存関数二重チェック）・`EST-M-${Date.now()}` による「スマホ版 / PC版」登録元識別・microCMS 優先＋GAS フォールバックの材料取得・PC版互換計算（インクジェット／カッティング／副資材／オプション／運搬費／原価割れ警告／在取り自動計算）・LINE 送信用テキスト生成＆コピー・確認モーダル・`text/plain;charset=utf-8` による安全保存を実装。
- **プロジェクトルール・履歴管理の整備**：`.agent/rules/duo-lite-rules.md`、`GEMINI.md`、`docs/CHANGELOG.md` を作成。

### 主な構成ファイル
- ルール・ドキュメント：`.agent/rules/duo-lite-rules.md`, `GEMINI.md`, `docs/CHANGELOG.md`, `README.md`
- 認証・シェル：`src/App.jsx`, `src/components/PasscodeLock.jsx`, `src/components/DuoShell.jsx`, `src/components/DuoShell.css`, `src/data/navigation.js`
- 業務閲覧・設定：`src/components/EstimatesPane.jsx`, `src/components/EstimateDetailView.jsx`, `src/components/MaterialsPane.jsx`, `src/components/MaterialDetailView.jsx`, `src/components/SalesPane.jsx`, `src/components/SettingsPane.jsx`, `src/components/StateViews.jsx`
- 見積作成・編集：`src/components/EstimateEditor.jsx`, `src/components/EstimateEditor.css`, `src/components/SignEditorCard.jsx`
- API・計算・整形：`src/services/api.js`, `src/utils/estimateCalc.js`, `src/utils/calculateMeters.js`, `src/utils/format.js`

### 確認事項
- `src/` 配下の既存アプリコードは本ルール整備では未変更（直前ビルド・リントともエラー／警告 0 件確認済み）。
- 今後の変更時は `.agent/rules/duo-lite-rules.md` に従い、`npm run lint`・`npm run build` 確認および本ファイル先頭への履歴追記を行うこと。
