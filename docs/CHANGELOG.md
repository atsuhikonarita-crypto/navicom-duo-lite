# NAVICOM Duo Lite 変更履歴（CHANGELOG）

変更完了時は、最新の履歴を本ファイルの先頭へ追記します。

---

## 2026-12-18 — 「新規見積」を業務メニュー・下部ナビの独立同階層項目へ分離

### 変更内容
- **業務メニュー・下部固定ナビの5項目化（同階層独立）**：
  - `src/data/navigation.js` の `MENU_SECTIONS` に `新規見積`（`id: 'new-estimate'`・下部タブ略称 `新規`）を `見積履歴`（略称 `履歴`）・`材料DB`・`売上集計`・`設定` と同階層で独立追加し、`src/components/Icons.jsx` に `NewEstimateIcon` を追加。
  - 内側大画面（幅 768px 以上）では「新規見積」タブ表示中も左ペイン上部に「業務メニュー（5項目）」を常時表示（768〜1023px は上部全幅＋2×2、1024px 以上の新規見積タブ内は横5列コンパクト配置）し、左ペインにフォーム・右ペインにサマリー／LINE出力／保存ボタンを2ペイン表示。
  - 外側縦画面（幅 768px 未満）では下部固定ナビを5タブ構成（タップ領域 44px 以上・セーフエリア維持）へ拡張し、「新規見積」タブ時は下部固定サマリーバーを下部ナビ直上へ重なりなく配置。
- **見積履歴からの新規見積ボタン分離と下書き保持**：
  - `src/components/EstimatesPane.jsx` ヘッダー内の `+ 新規見積` ボタンを削除し、空状態案内文言を「新規見積」メニュー案内へ更新（既存「見積中」案件詳細からの編集導線・安全ガードレールは従来どおり維持）。
  - 「新規見積」タブの入力途中ドラフト（`newEstimateDraft`）を `DuoShell` で保持し、他タブ（材料DB・見積履歴等）へ切り替えて戻っても入力内容を維持。インライン2段階確認付きの「内容をクリア」ボタンおよび保存完了時の自動初期化（次回新規作成時に新しい `EST-M-${Date.now()}` 発番）を実装。
- **ルール同期**：`.agent/rules/duo-lite-rules.md` のタブ構成記述を5タブ構成へ更新。

### 変更ファイル
- ナビ・アイコン：`src/data/navigation.js`, `src/components/Icons.jsx`
- 画面シェル・見積UI：`src/components/DuoShell.jsx`, `src/components/DuoShell.css`, `src/components/EstimatesPane.jsx`, `src/components/EstimateEditor.jsx`, `src/components/EstimateEditor.css`
- ルール・履歴：`.agent/rules/duo-lite-rules.md`, `docs/CHANGELOG.md`

### 確認事項
- `npm run lint`（0 warnings / 0 errors）・`npm run build` 成功を確認済み。
- ローカルプレビュー上で 1200×800・820×900・390×844 の各幅を検証し、5項目業務メニュー表示・見積履歴内旧ボタン非表示・タブ往復時の下書き保持・内容クリア時のID再発番・モバイル5タブ（高さ 53px）と下部固定サマリーバーの非重なり・コンソールエラーゼロを確認済み（本番GASへのテストPOSTは未実行）。

---

## 2026-12-17 — ガラスフィルム見積モード追加・PC版最新計算仕様への完全統一

### 変更内容
- **材料・加工方式マスタ取得の最新化**：
  - microCMS `materials` を `limit=100` + `offset` のページングループで全件取得に対応し、`ガラスフィルム`（`1dno308_j` / `"ガラスフィルム"`）区分を追加。
  - 参照単価を microCMS `cost_unit_price` / GAS `仕入れ単価m` 優先へ統一（未定義・`null`（GASは空文字含む）のみ販売単価へフォールバック）し、選択肢表示名を `${品名} - ${単価}円/m` へ統一。
  - `GET ${VITE_GAS_MATERIAL_URL}?action=getProcessingMethods`（カスタムヘッダーなし）による加工方式の動的取得（失敗時 `通常印刷 800` / `電飾用印刷 1600` フォールバック）および `productionTypeName` 保存を実装。
  - 既存データ復元用の `resolveMaterialId`（ID一致 → 品名＋単価一致 → 品名一致 → 単価一致）および未一致時の一時オプション保持を実装。
- **製作3モードUI（ガラスフィルム追加）**：
  - 製作モードを横スクロールしない3分割タブ（`インクジェット` / `カッティングシート` / `ガラスフィルム`・44px以上タップ領域）へ拡張。
  - `glassFilm` 選択時の専用フォーム（印刷・カット・利益調整・他材料を非表示／0固定）、レイヤー系インラインSVG（`LayersIcon`）、見出し `① ガラスフィルム`、バッジ・仕様テキスト・`推定利益（フィルム分）`・サイン合計バー内訳 `(フィルム ¥... ＋ 副資材 ¥...)` の切替を実装。
  - `inkjet` / `cutting` 側でも材料掛け率・シートカット単価・カッティング加工単価・利益調整費を手入力調整（`0` 入力保持）できるよう折りたたみ調整枠を追加。
- **計算ロジック・在取り・保存JSON・LINE出力をPC版最新仕様へ完全統一**：
  - `ceilToUnit` 導入、二重管理費廃止（直接原価のみ20%）、本体切り上げ単位の統一（`glassFilm` 50円 / 他モード 500円）、副資材（行ごと10円+20%→100円切上・調整単価・下限割れ警告）、オプション／運搬費（100円切上）、物件サマリーKPI（直接原価・管理費・推定利益・想定加工時間・消費税10%切り捨て）を実装。
  - 在取り自動計算（`src/utils/calculateMeters.js`）をシート幅 `1370mm` 固定・有効幅 `1340mm`・サイン間 `20mm`・前後余白 `400mm`・長辺2〜10分割比較・0.1m単位切上へ統一。
  - 保存JSONのサイン全フィールド・`calcResult` 16項目、`productCategory`（新規 `""` / 既存編集時は元 `category` 保持）、LINE送信用テキスト（`generateLineText`：副資材有無切替・`ガラスフィルム費:`/`シート製作費:`・消費税10%切捨）を統一。
- **ルール整備**：`.agent/rules/duo-lite-rules.md` に最新3モード・計算仕様・材料ID・`endMargin: 400`・消費税切り捨て仕様を追記。

### 変更ファイル
- API：`src/services/api.js`
- 計算・在取り：`src/utils/estimateCalc.js`, `src/utils/calculateMeters.js`
- UI・スタイル：`src/components/DuoShell.jsx`, `src/components/EstimateEditor.jsx`, `src/components/SignEditorCard.jsx`, `src/components/EstimateEditor.css`, `src/components/Icons.jsx`, `src/components/EstimateDetailView.jsx`
- ドキュメント：`.agent/rules/duo-lite-rules.md`, `docs/CHANGELOG.md`

### 確認事項
- リポジトリ外検証スクリプトで 3モード（ガラスフィルム・インクジェット通常/カット付・カッティング）・副資材・オプション・運搬費・在取り計算・LINE出力・`resolveMaterialId`・`"見積中"` 以外編集/保存ブロックの単体検証を実施し全項目合格（本番GASへのテストPOSTは未実行）。
- `npm run lint`（0 warnings / 0 errors）・`npm run build` 成功を確認済み。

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
