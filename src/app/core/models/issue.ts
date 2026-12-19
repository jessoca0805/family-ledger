/** 測試時記下的問題，之後依紀錄優化 */
export type IssueKind = 'bug' | 'ux' | 'idea';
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

export const ISSUE_KINDS: { id: IssueKind; label: string }[] = [
  { id: 'bug', label: '壞掉了' },
  { id: 'ux', label: '不好用' },
  { id: 'idea', label: '想要有' },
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
