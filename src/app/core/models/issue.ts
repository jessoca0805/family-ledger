/** 測試時記下的問題，之後依紀錄優化 */
export type IssueKind = 'bug' | 'ux' | 'idea' | 'confused' | 'look';
export type IssueStatus = 'open' | 'doing' | 'fixed';
export type IssuePage = 'home' | 'transactions' | 'childcare' | 'reports' | 'settings';
export type Reporter = 'dad' | 'mom';

export interface Issue {
  id: string;
  title: string;
  kind: IssueKind;
  /** 問題出現在哪一頁；空字串 = 沒指定 */
  page: IssuePage | '';
  detail: string;
  /** 縮小過的 JPEG data URL */
  shots: string[];
  status: IssueStatus;
  by?: Reporter;
  createdAt: string;
  /** 第一次標成處理中的時間（「經過」裡的開始處理） */
  startedAt?: string;
  /** 標成修好了的時間＝完成日 */
  fixedAt?: string;
}

export interface Todo {
  id: string;
  text: string;
  /** 從哪個問題拆出來的；沒有 = 自己加的待辦 */
  issueId?: string;
  done: boolean;
  createdAt: string;
  doneAt?: string;
}

export interface IssueKindMeta {
  id: IssueKind;
  label: string;
  icon: string;
  /** 選類型時的說明 */
  hint: string;
  /** 選了這個類型後，標題框的例子 */
  example: string;
}

/** 順序也是「依類型排序」的順序 */
export const ISSUE_KINDS: IssueKindMeta[] = [
  { id: 'bug', label: '壞掉了', icon: '🐞', hint: '按了沒反應、數字算錯、畫面跑掉', example: '例如：按儲存後沒有存進去' },
  { id: 'ux', label: '不好用', icon: '😣', hint: '要按好幾次、按鈕太小、找不到', example: '例如：分類按鈕太小，常常按錯' },
  { id: 'idea', label: '想要有', icon: '💡', hint: '希望多一個功能或設定', example: '例如：想要設定每月預算' },
  { id: 'confused', label: '看不懂', icon: '❓', hint: '不知道這是什麼、要怎麼用', example: '例如：不知道「補助折抵」要填什麼' },
  { id: 'look', label: '想更好看', icon: '✨', hint: '顏色、字體、排版、圖示', example: '例如：帳本標籤顏色太淡' },
];

export const ISSUE_STATUSES: { id: IssueStatus; label: string }[] = [
  { id: 'open', label: '還沒處理' },
  { id: 'doing', label: '處理中' },
  { id: 'fixed', label: '修好了' },
];

export const ISSUE_PAGES: { id: IssuePage; icon: string; label: string }[] = [
  { id: 'home', icon: '🏡', label: '首頁' },
  { id: 'transactions', icon: '📒', label: '記帳' },
  { id: 'childcare', icon: '🍼', label: '托育' },
  { id: 'reports', icon: '📊', label: '報表' },
  { id: 'settings', icon: '⚙️', label: '設定' },
];

export const MAX_SHOTS = 3;
