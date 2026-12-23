import { BeneficiaryId, PayerId } from './family';

export type TxType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  icon: string;
  type: TxType;
  group: string;
  /** 已刪除：不再出現在選單，但舊帳目仍顯示原本的名稱與圖示 */
  hidden?: boolean;
}

/** 大類（例如：居住、飲食）；底下的分類就是細項 */
export interface CategoryGroup {
  name: string;
  type: TxType;
  /** 固定 id：改名後「只記大類」的舊帳仍找得到。舊資料沒有，用 groupId() 算 */
  id?: string;
  icon?: string;
  /** 已刪除但有帳「只記大類」：不再出現在選單，舊帳仍顯示原本的名稱與圖示 */
  hidden?: boolean;
}

/** 多久繳一次 */
export type RemindEvery = 'month' | 'year' | 'once';

/** 「提醒我下次繳」的設定（跟著帳存起來，由之後的 LINE 通知服務讀取） */
export interface TxReminder {
  every: RemindEvery;
  /** 下次要繳的日期 YYYY-MM-DD */
  next: string;
  /** 提前幾天提醒（0 = 當天） */
  lead: number;
  /** 用 LINE 提醒誰 */
  who: ('dad' | 'mom')[];
}

/** 由其他模組自動產生的帳目會帶來源，避免在記帳頁被誤改 */
export interface TxSource {
  kind: 'childcare-bill' | 'subsidy';
  refId: string;
}

export interface Transaction {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  type: TxType;
  /** 一律存正整數（新台幣元） */
  amount: number;
  categoryId: string;
  payer: PayerId;
  beneficiary: BeneficiaryId;
  note: string;
  source?: TxSource;
  /** 所屬帳本（舊資料沒有，視為預設帳本） */
  bookId?: string;
  /** 從 CSV 匯入時的帳戶名稱；重新匯入時用來分辨不同帳戶裡一模一樣的帳 */
  importAccount?: string;
  /** 提醒我下次繳 */
  reminder?: TxReminder;
  createdAt: string;
}

/** 帳本：例如共同包、寶寶、汽車 */
export interface Book {
  id: string;
  name: string;
  icon: string;
  /** 帳本底色 */
  color: string;
}

/** 預設帳本 id：舊帳目沒有 bookId 時歸在這本 */
export const MAIN_BOOK_ID = 'main';

export const BOOK_COLORS = ['#f3dfa6', '#f6d6cb', '#dbe8f3', '#dcebc9', '#e6dcef', '#f6dfc6'];

export const BOOK_ICONS = [
  '👛', '🍼', '🚗', '🏠', '✈️', '🎁', '📚', '🐶', '💰', '🏦', '🎓', '🩺', '🛒', '🎉', '🌱', '⭐',
];

export const DEFAULT_BOOKS: Book[] = [{ id: MAIN_BOOK_ID, name: '家庭帳本', icon: '👛', color: BOOK_COLORS[0] }];

export type TransactionDraft = Omit<Transaction, 'id' | 'createdAt'>;

export interface CategoryTotal {
  category: Category;
  amount: number;
}

export interface LedgerSummary {
  income: number;
  expense: number;
  balance: number;
  babyExpense: number;
  expenseByCategory: CategoryTotal[];
}
