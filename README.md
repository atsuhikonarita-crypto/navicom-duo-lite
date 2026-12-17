# NAVICOM Duo Lite

iPhone Duo の「外側縦長画面（片手操作）」と「内側大画面（2ペイン表示）」の両方に最適化した、PC版（`navicom-estimate-var2`）と見積履歴DBを1本共有する軽量モバイル業務アプリです。

## 主な機能

1. **起動時4桁パスコードロック画面**
   - 起動時に4桁の数字パスコード（初期コード：`1234`）入力を表示し、4桁目で自動判定
   - 認証済み端末は `localStorage`（`navicom_duo_lite_unlocked`）へ状態を保存
   - ヘッダーおよび「設定」画面からいつでもロック（ログアウト）可能

2. **見積履歴DB・スマホ版見積作成／編集（`VITE_GAS_ESTIMATE_URL`）**
   - **安全ガードレール**：スマホ版から保存できるステータスは常に `"見積中"` のみ固定。受注確定・見積中に戻す・一括書出し・削除は実装していません。
   - **編集制限**：`status === "見積中"`（かつ受注番号・書出月なし）の案件のみ編集・上書き保存可能。それ以外は完全閲覧専用。
   - **登録元識別**：スマホ版新規作成時は `EST-M-${Date.now()}` を発番し、一覧・詳細で「スマホ版 / PC版」バッジを表示。既存PC版「見積中」の編集時は元の `estimateId` を維持。
   - **PC版互換計算**：インクジェット（通常／電飾・カッティング加工追加）・カッティングシート単体・副資材・在取り自動計算（`src/utils/calculateMeters.js`）・オプション（標準1.2）・運搬費（標準1.0）・原価割れ警告・LINE送信用テキスト自動生成＆コピー・保存前確認モーダルを搭載。
   - **材料マスタ取得**：`VITE_MICROCMS_SERVICE_DOMAIN` / `VITE_MICROCMS_API_KEY` から優先GET取得し、未設定または失敗時は `VITE_GAS_MATERIAL_URL` へ自動フォールバック。

3. **材料DBタブ（`VITE_GAS_MATERIAL_URL`）**
   - 品番・品名・用途のキーワード検索、材料区分チップ絞り込み、在庫あり／なし確認
   - タップで全18フィールド（サイズ・仕入/販売単価・在庫m・在庫金額・備考など）をカンマ区切り・円表記で表示

4. **売上集計タブ（`VITE_GAS_ESTIMATE_URL` ＋ 月次報告用 microCMS 任意連携）**
   - `status === "受注確定"` の案件を対象月別に自動集計（月次売上合計・受注件数・平均単価・納入場所別/カテゴリー別内訳・受注案件一覧）
   - `VITE_MONTHLY_MICROCMS_DOMAIN` / `VITE_MONTHLY_MICROCMS_API_KEY` が設定されている場合のみ `year-settings` / `monthly-reports` へ静かにGETを試み、取得できた場合のみ目標額・達成率を併記
   - `VITE_GAS_SALES_URL` は明示ボタン押下時のみGETで接続状態チェックを実施

## 環境変数（`.env` / ホスティング環境・計7項目）

すべて静的参照（`import.meta.env.VITE_...`）で読み込みます。

```env
# 既存GAS
VITE_GAS_MATERIAL_URL=
VITE_GAS_ESTIMATE_URL=
VITE_GAS_SALES_URL=

# 材料用 microCMS（見積作成時の材料マスタ優先取得用）
VITE_MICROCMS_SERVICE_DOMAIN=
VITE_MICROCMS_API_KEY=

# 月次報告用 microCMS（売上集計タブの任意連携用）
VITE_MONTHLY_MICROCMS_DOMAIN=
VITE_MONTHLY_MICROCMS_API_KEY=
```

## 開発コマンド

```bash
npm install
npm run dev
npm run lint
npm run build
```
