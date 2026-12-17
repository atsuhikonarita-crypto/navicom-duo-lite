# NAVICOM Duo Lite プロジェクト開発ルール

本ルールは「NAVICOM Duo Lite」（iPhone Duo 向けライト版アプリ）の開発・保守・Remote Agents 実行時に毎回遵守すべき必須ルールです。

---

## 1. 言語ルール
- ユーザーへの回答、作業計画、変更サマリー、コード内コメントはすべて自然な日本語で記述すること。
- ただし、ファイルパス・関数名・コンポーネント名・環境変数名・エラーメッセージ原文は改変せず英語（原文）のまま記載すること。

---

## 2. 先祖返り防止（既存機能の保護）
以下の既存機能・設計は、ユーザーから明示的な削除・変更指示がない限り絶対に削除・破壊しないこと。
- 起動時の4桁パスコードロック画面および `localStorage`（`navicom_duo_lite_unlocked`）による解除状態保持・再ロック機能
- iPhone Duo 向けレスポンシブ2ペイン構成（外側縦画面の片手操作 ↔ 内側大画面の2ペイン表示）
- 下部固定の4タブ構成（見積・材料・売上・設定）
- 売上DB GAS（`VITE_GAS_SALES_URL`）の GET 専用「接続状態チェック」機能

---

## 3. 変更の安全確認
- 大きな構造変更や、外部 DB・API への書き込み仕様に関わる変更を行う前には、必ず「変更対象ファイル」と「作業計画」を日本語でユーザーへ提示し、合意を得てから実装を進めること。

---

## 4. 見積履歴DB共有・操作制限（厳守）
- 見積履歴DBは PC版（`navicom-estimate-var2`）とスプレッドシート1本を共有している。
- スマホ版から保存できるステータスは常に **`"見積中"` のみ固定** とすること。
- **「受注確定」「見積中に戻す」「一括書出し」「削除」** の UI・ボタン・処理・POST アクションは絶対に実装しないこと。
- 既存の `"受注確定"` 案件や `orderNumber` 保持済み案件（および書出済案件）は完全閲覧専用とし、編集フォーム・保存ボタンを画面へ表示しないこと。加えて、保存関数内でも二重チェックを行い、`"見積中"` 以外や `orderNumber` 保持済みデータの送信を確実にブロックすること。
- 登録元の自動識別（DB 列追加なし）：
  - スマホ版で新規作成する際の `estimateId` は `EST-M-${Date.now()}` 形式で発番すること。
  - 既存の `"見積中"` 案件（PC版データ含む）を編集・上書きする際は、元の `estimateId` をそのまま維持して同じ行を更新すること。
  - 一覧・詳細画面で `estimateId` が `EST-M-` で始まるものは **「スマホ版」**、それ以外は **「PC版」** として識別バッジを表示すること。
- **本番 GAS への POST テスト送信は絶対に行わないこと。** 動作確認やブラウザ検証にモックを使う場合はリポジトリ外（一時領域等）に分離し、モックコードを本番リポジトリに残さないこと。

---

## 5. 環境変数・セキュリティルール（7変数構成）
- 接続先 URL・API キーはコードへ直書きせず、すべて `import.meta.env.VITE_...` の **静的参照** で記述すること（Vite 本番ビルドでの置換漏れを防ぐため、`import.meta.env[key]` のような動的参照は厳禁）。
- 設定画面等に API キーや URL の生値を表示しないこと（設定済み／未設定の判定のみ表示）。
- 管理対象とする7つの環境変数：
  - **材料DB用 microCMS（GET 専用キー）**
    - `VITE_MICROCMS_SERVICE_DOMAIN`
    - `VITE_MICROCMS_API_KEY`
  - **月次報告用 microCMS（GET 専用キー）**
    - `VITE_MONTHLY_MICROCMS_DOMAIN`
    - `VITE_MONTHLY_MICROCMS_API_KEY`
  - **GAS**
    - `VITE_GAS_ESTIMATE_URL`
    - `VITE_GAS_MATERIAL_URL`
    - `VITE_GAS_SALES_URL`
- 通信ヘッダー（CORS プリフライト対策）：
  - GAS への GET 通信は不要なカスタムヘッダー（`Content-Type` 等）を付けず、素の `fetch(url)` で呼び出すこと。
  - GAS への見積保存 POST 通信は `headers: { 'Content-Type': 'text/plain;charset=utf-8' }` を指定し、`JSON.stringify(payload)` を送信すること。

---

## 6. PC版互換ルール
- PC版（`navicom-estimate-var2`）とデータ互換性・計算一致を保つため、材料取得・3モード計算・`signs` / `options` / `transports` の JSON 構造・在取り計算・LINE出力を以下仕様で厳守すること：
  - **材料・加工方式マスタ取得**：
    - microCMS `materials` は `limit=100` + `offset` のページングループで全件取得する。
    - 区分ID（`item.material?.id`）および GAS `材料区分` 対応：メディア `omepou7g7l4x`、ラミネート `eru4r8x0b`、カッティングシート `55shr_o7gl69`、リタックシート `unyp-908t`、ガラスフィルム `1dno308_j`。
    - 参照単価は microCMS `cost_unit_price`（未定義・`null` のみ `selling_unit_price`）、GAS `仕入れ単価m`（未定義・`null`・空文字のみ `販売単価`）を優先参照する。
    - 加工方式は `GET ${VITE_GAS_MATERIAL_URL}?action=getProcessingMethods`（カスタムヘッダーなし）で動的取得し、失敗時フォールバックは `通常印刷 (800)` / `電飾用印刷 (1600)` とする。
    - 既存復元時は `resolveMaterialId`（ID一致 → 品名＋単価一致 → 品名一致 → 単価一致）で解決し、未一致時も保存値を一時オプションとして保持する。
  - **製作3モードと共通計算式（`ceilToUnit`・`0` 入力保持・二重管理費廃止）**：
    - `'inkjet'`（インクジェット：材料掛け率 `1.2`・10円切上、印刷単価 + `withCut` 時カッティング加工単価 `1000`、シートカット単価 `300`、利益調整費 `1000`、本体 500円単位切上）
    - `'cutting'`（カッティングシート：材料掛け率 `1.2`・10円切上、カッティング加工単価 `1000`、シートカット単価 `300`、カッティング利益調整費 `0`、本体 500円単位切上）
    - `'glassFilm'`（ガラスフィルム：材料掛け率 `1.2`・10円切上、印刷・カット・利益調整は `0` 固定、本体 **50円単位切上**）
    - 管理費は直接原価のみへ `20%`（`sheetAdminFee = sheetRawCost * 0.2`）とし、二重管理費は発生させない。
  - **副資材・オプション・運搬費**：
    - 副資材（`subMaterials`・標準掛け率 `1.2`）：`minUnitPrice = ceilToUnit(unitPrice * rate, 10) + unitPrice * 0.2`、`calculatedUnitPrice = ceilToUnit(minUnitPrice, 100)`、下限割れ判定（`finalUnitPrice < minUnitPrice`）。
    - オプション（標準掛け率 `1.2`）・運搬費（標準掛け率 `1`）：`calculatedUnitPrice = ceilToUnit(unitPrice * rate, 100)`、原価割れ判定（`finalUnitPrice < unitPrice`）。
  - **在取り自動計算（`src/utils/calculateMeters.js`）**：
    - シート物理幅 `1370mm` 固定、左右余白 `30mm`（有効幅 `1340mm`）、サイン間余白 `20mm`、前後余白 `endMargin: 400mm`、長辺2〜10分割比較、`Math.ceil((bestLengthMm + 400) / 100) / 10`（0.1m単位切上）。
  - **保存 `productCategory` および LINE出力・消費税**：
    - 新規 `"見積中"` 保存時は `productCategory: ""`、既存 `"見積中"` 編集時は元の `estimate.category || ""` を保持して送信する。
    - 消費税は `Math.floor(orderGrandTotal * 0.1)`（10% 切り捨て）とし、LINE出力は見送り行除外・ガラスフィルム時の `ガラスフィルム費:` / `シート製作費:` 切替を遵守する。

---

## 7. iPhone Duo UI 基準
- **幅 768px 未満（外側縦画面・片手操作）**：
  - 親指で操作しやすい下部固定の4タブ構成を維持すること。
  - すべてのタップ可能コントロール（ボタン・入力欄・切替スイッチ等）はタップ領域 44px 以上を確保すること。
- **幅 768px 以上（内側大画面・2ペイン表示）**：
  - 左ペインに一覧・入力フォーム、右ペインに詳細・サマリー／プレビューを配置する2ペイン構成にすること。
- **セーフエリア配慮**：
  - `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` 等を活用し、上部ステータスバーおよび下部ホームインジケータ（セーフエリア）との重なりを防ぐこと。

---

## 8. 検証・Git 運用・履歴記録
- `main` ブランチへのプッシュが **Vercel 本番デプロイに直結する** ことを常に前提として行動すること。
- 変更後は必ず `npm run lint` および `npm run build` を実行し、エラー・警告ゼロを確認してからコミット・プッシュすること。
- 変更完了時は `docs/CHANGELOG.md` の先頭へ「日付・変更内容・変更ファイル・確認事項」を簡潔に追記してからコミットすること。
- GAS（Google Apps Script）側のコード変更が必要になった場合は、変更済み前提で進めてはならず、報告内に **対象スプレッドシート名** と **「デプロイを管理 → 新バージョン」で反映する手順** を明記してユーザーへ依頼すること。
