# NAVICOM Duo Lite

iPhone Duo の「外側縦長画面（片手操作）」と「内側大画面（2ペイン表示）」の両方に最適化した、既存業務DB（見積履歴・材料DB・売上集計）の**完全閲覧専用（GET通信のみ）**ライト版アプリです。

## 主な機能

1. **起動時4桁パスコードロック画面**
   - 起動時に4桁の数字パスコード（初期コード：`1234`）入力を表示し、4桁目で自動判定
   - 認証済み端末は `localStorage`（`navicom_duo_lite_unlocked`）へ状態を保存
   - ヘッダーおよび「設定」画面からいつでもロック（ログアウト）可能

2. **見積履歴DBタブ（`VITE_GAS_ESTIMATE_URL`）**
   - 期間指定（今月 / 直近1か月 / 直近3か月 / カスタム日付）と「全件取得（クエリなし）」を切り替え可能
   - ステータス絞り込み（すべて / 見積中 / 受注確定）・キーワード検索
   - 金額・納期・書出月・製品コードおよび `signs` / `options` / `transports` 配列の安全な展開表示

3. **材料DBタブ（`VITE_GAS_MATERIAL_URL`）**
   - 品番・品名・用途のキーワード検索、材料区分チップ絞り込み、在庫あり／なし確認
   - タップで全18フィールド（サイズ・仕入/販売単価・在庫m・在庫金額・備考など）をカンマ区切り・円表記で表示

4. **売上集計タブ（`VITE_GAS_ESTIMATE_URL` ＋ 月次報告用 microCMS 任意連携）**
   - `status === "受注確定"` の案件を対象月別に自動集計（月次売上合計・受注件数・平均単価・納入場所別/カテゴリー別内訳・受注案件一覧）
   - `VITE_MONTHLY_MICROCMS_DOMAIN` / `VITE_MONTHLY_MICROCMS_API_KEY` が設定されている場合のみ `year-settings` / `monthly-reports` へ静かにGETを試み、取得できた場合のみ目標額・達成率を併記
   - `VITE_GAS_SALES_URL` は明示ボタン押下時のみGETで接続状態チェックを実施（書き込み・シート生成POSTは一切行いません）

## 環境変数（`.env` / ホスティング環境・計7項目）

PC版（`navicom-estimate-var2`）と命名規則を揃え、すべて静的参照（`import.meta.env.VITE_...`）で読み込みます。

```env
# 既存GAS（閲覧専用GET）
VITE_GAS_MATERIAL_URL=
VITE_GAS_ESTIMATE_URL=
VITE_GAS_SALES_URL=

# 材料用 microCMS（将来の見積・高速取得向け設定枠）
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
