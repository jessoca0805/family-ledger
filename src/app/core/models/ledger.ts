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

/** 分類群組（例如：居住、飲食） */
export interface CategoryGroup {
  name: string;
  type: TxType;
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
  createdAt: string;
}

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
