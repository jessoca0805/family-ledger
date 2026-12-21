import { PayerId } from './family';

export interface BillItem {
  label: string;
  amount: number;
}

export type BillStatus = 'unpaid' | 'paid';

/** 托嬰中心／保母每月帳單 */
export interface ChildcareBill {
  id: string;
  /** YYYY-MM：帳單所屬月份 */
  month: string;
  providerName: string;
  items: BillItem[];
  /** 政府補助直接折抵的金額（不經過家長帳戶） */
  subsidyOffset: number;
  /** YYYY-MM-DD */
  dueDate: string;
  status: BillStatus;
  paidDate?: string;
  paidBy?: PayerId;
  /** 繳費後在帳本中自動建立的支出，或連到的那筆 */
  transactionId?: string;
  /** true = 連到帳本裡原本就有的那筆（自己記的或匯入的）：帳單改金額、取消已繳、刪除時都不動它 */
  linked?: boolean;
  note: string;
}

export type ChildcareBillDraft = Omit<ChildcareBill, 'id' | 'status' | 'paidDate' | 'paidBy' | 'transactionId' | 'linked'>;

/** 補助類型 id：內建類型或使用者自訂（custom-xxx） */
export type SubsidyKind = string;

export interface SubsidyKindDef {
  id: SubsidyKind;
  label: string;
  icon: string;
  /** 說明文字，自訂類型為空字串 */
  hint: string;
}

/** 補助入帳的銀行帳戶：哪家銀行、誰的戶頭 */
export type AccountOwner = 'dad' | 'mom' | 'baby';

export interface BankAccount {
  id: string;
  /** 銀行名稱，例如：郵局、中國信託 */
  bank: string;
  owner: AccountOwner;
}

export const BANK_SUGGESTIONS = [
  '郵局', '中國信託', '國泰世華', '台灣銀行', '土地銀行', '合作金庫',
  '第一銀行', '華南銀行', '彰化銀行', '玉山銀行', '台新銀行', '富邦銀行',
];

/** 補助類型可選的圖示 */
export const SUBSIDY_ICONS = [
  '🍼', '👶', '🧸', '🏫', '🏠', '🤰', '💰', '💵', '🎁', '💝', '🩺', '📚', '🏛️', '🌱', '⭐', '✨',
];

export type SubsidyStatus = 'planned' | 'applied' | 'approved' | 'received';

/** 需要家長申請、之後入帳的補助或津貼 */
export interface Subsidy {
  id: string;
  kind: SubsidyKind;
  title: string;
  /** YYYY-MM：補助所屬月份（有 startDate 時由它推得） */
  period: string;
  /** YYYY-MM-DD：起始日期（舊資料可能沒有） */
  startDate?: string;
  amount: number;
  /** 入帳帳戶（BankAccount.id） */
  accountId?: string;
  status: SubsidyStatus;
  appliedDate?: string;
  receivedDate?: string;
  receivedBy?: PayerId;
  transactionId?: string;
  note: string;
}

export type SubsidyDraft = Omit<Subsidy, 'id' | 'receivedDate' | 'receivedBy' | 'transactionId'>;

export const billTotal = (bill: Pick<ChildcareBill, 'items'>): number =>
  bill.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

export const billNet = (bill: Pick<ChildcareBill, 'items' | 'subsidyOffset'>): number =>
  Math.max(0, billTotal(bill) - (Number(bill.subsidyOffset) || 0));

export const SUBSIDY_STATUS_STEPS: { id: SubsidyStatus; label: string }[] = [
  { id: 'planned', label: '待申請' },
  { id: 'applied', label: '申請中' },
  { id: 'approved', label: '已核准' },
  { id: 'received', label: '已入帳' },
];

export const SUBSIDY_KINDS: SubsidyKindDef[] = [
  {
    id: 'parenting-allowance',
    label: '育兒津貼',
    icon: '👶',
    hint: '未滿 2 歲、自行照顧者按月申領；與托育補助通常為二擇一。',
  },
  {
    id: 'childcare-subsidy',
    label: '托育補助',
    icon: '🏫',
    hint: '送托公共／準公共托育的補助；若由托嬰中心直接折抵，請記在帳單的「補助折抵」。',
  },
  {
    id: 'birth-grant',
    label: '生育補助',
    icon: '🎁',
    hint: '勞保／國保生育給付、各縣市生育津貼等一次性補助。',
  },
  {
    id: 'parental-leave',
    label: '育嬰留停津貼',
    icon: '🏠',
    hint: '就業保險育嬰留職停薪津貼，按月入帳。',
  },
  { id: 'local-bonus', label: '地方加碼', icon: '🌸', hint: '縣市政府額外加發的育兒或托育補助。' },
  { id: 'other', label: '其他補助', icon: '✨', hint: '其他來源的補助或津貼。' },
];

export const subsidyKindMeta = (kind: SubsidyKind) =>
  SUBSIDY_KINDS.find((k) => k.id === kind) ?? SUBSIDY_KINDS[SUBSIDY_KINDS.length - 1];
