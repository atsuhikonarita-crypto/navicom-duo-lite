/**
 * NAVICOM Duo Lite ナビゲーション定義（5メニュー構成）
 */

export const MENU_SECTIONS = [
  {
    id: 'new-estimate',
    label: '新規見積',
    shortLabel: '新規',
    subtitle: '見積作成・在取り計算・LINE出力',
  },
  {
    id: 'estimates',
    label: '見積履歴',
    shortLabel: '履歴',
    subtitle: '案件検索・ステータス・明細確認',
  },
  {
    id: 'materials',
    label: '材料DB',
    shortLabel: '材料',
    subtitle: '品番検索・区分絞込・単価と在庫',
  },
  {
    id: 'sales',
    label: '売上集計',
    shortLabel: '売上',
    subtitle: '月次受注合計・内訳ダッシュボード',
  },
  {
    id: 'settings',
    label: '設定',
    shortLabel: '設定',
    subtitle: '接続環境・チェック・端末ロック',
  },
]
