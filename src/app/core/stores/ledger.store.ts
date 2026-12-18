import { computed, effect, Injectable } from '@angular/core';
import { syncedList, syncedValue } from '../sync/synced-state';
import {
  allCategories,
  categoryById,
  DEFAULT_GROUPS,
  groupedCategories,
  isBabyCategory,
  setCategoryEdits,
  setCategoryGroups,
} from '../data/categories';
import { Category, CategoryGroup, LedgerSummary, TxType, Transaction, TransactionDraft } from '../models/ledger';
import { monthOf, uid } from '../utils/date';

/** 家庭帳本：所有收支的單一來源（托育模組繳費／補助入帳也會寫進來） */
@Injectable({ providedIn: 'root' })
export class LedgerStore {
  private readonly state = syncedList<Transaction>('transactions');

  /** 分類的修改與自訂分類（整份同步） */
  private readonly categoryEdits = syncedValue<Category[]>('category-edits', []);

  /** 所有分類（內建＋自訂，含改名、換圖示） */
  readonly categories = allCategories;

  /** 分類群組與順序（整份同步） */
  private readonly groupState = syncedValue<CategoryGroup[]>('category-groups', DEFAULT_GROUPS);

  constructor() {
    setCategoryEdits(this.categoryEdits());
    setCategoryGroups(this.groupState());
    effect(() => setCategoryEdits(this.categoryEdits()));
    effect(() => setCategoryGroups(this.groupState()));
  }

  /** 記一筆選單用的群組與分類 */
  groupsFor(type: TxType): { name: string; items: Category[] }[] {
    return groupedCategories(type);
  }

  /** 新增群組；同名已存在時回傳 false */
  addGroup(name: string, type: TxType): boolean {
    const n = name.trim();
    if (!n || this.groupState().some((g) => g.type === type && g.name === n)) return false;
    this.groupState.update((list) => [...list, { name: n, type }]);
    setCategoryGroups(this.groupState());
    return true;
  }

  /** 刪除群組：底下分類一起從選單移除，已記的帳不受影響 */
  removeGroup(name: string, type: TxType): void {
    for (const c of groupedCategories(type).find((g) => g.name === name)?.items ?? []) this.removeCategory(c.id);
    this.groupState.update((list) => list.filter((g) => !(g.type === type && g.name === name)));
    setCategoryGroups(this.groupState());
  }

  /** 新增分類，回傳新分類 */
  addCategory(draft: Omit<Category, 'id'>): Category {
    const cat: Category = { ...draft, name: draft.name.trim(), id: `custom-${uid()}` };
    this.categoryEdits.update((list) => [...list, cat]);
    setCategoryEdits(this.categoryEdits());
    return cat;
  }

  /** 修改分類名稱與圖示（內建分類也可以） */
  editCategory(id: string, name: string, icon: string): void {
    const cur = categoryById(id);
    const next: Category = { ...cur, name: name.trim() || cur.name, icon };
    this.categoryEdits.update((list) =>
      list.some((c) => c.id === id) ? list.map((c) => (c.id === id ? next : c)) : [...list, next],
    );
    setCategoryEdits(this.categoryEdits());
  }

  /**
   * 刪除分類：沒用過的自訂分類直接移除；其他的標記為已刪除，
   * 從選單消失，但舊帳目仍顯示原本的名稱與圖示。
   */
  removeCategory(id: string): void {
    const unused = !this.state().some((t) => t.categoryId === id);
    if (id.startsWith('custom-') && unused) {
      this.categoryEdits.update((list) => list.filter((c) => c.id !== id));
    } else {
      const hidden: Category = { ...categoryById(id), hidden: true };
      this.categoryEdits.update((list) =>
        list.some((c) => c.id === id) ? list.map((c) => (c.id === id ? hidden : c)) : [...list, hidden],
      );
    }
    setCategoryEdits(this.categoryEdits());
  }

  /** 新到舊排序 */
  readonly transactions = computed(() =>
    [...this.state()].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    ),
  );

  add(draft: TransactionDraft): Transaction {
    const tx: Transaction = {
      ...draft,
      amount: Math.round(Math.abs(draft.amount)),
      id: uid(),
      createdAt: new Date().toISOString(),
    };
    this.state.update((list) => [...list, tx]);
    return tx;
  }

  /** 一次加入多筆（CSV 匯入），只觸發一次儲存與同步 */
  addMany(drafts: TransactionDraft[]): number {
    const now = new Date().toISOString();
    const txs = drafts.map<Transaction>((d) => ({
      ...d,
      amount: Math.round(Math.abs(d.amount)),
      id: uid(),
      createdAt: now,
    }));
    if (txs.length) this.state.update((list) => [...list, ...txs]);
    return txs.length;
  }

  update(id: string, patch: Partial<TransactionDraft>): void {
    this.state.update((list) =>
      list.map((tx) =>
        tx.id === id
          ? { ...tx, ...patch, amount: Math.round(Math.abs(patch.amount ?? tx.amount)) }
          : tx,
      ),
    );
  }

  remove(id: string): void {
    this.state.update((list) => list.filter((tx) => tx.id !== id));
  }

  replaceAll(list: Transaction[]): void {
    this.state.set(list);
  }

  inMonth(month: string): Transaction[] {
    return this.transactions().filter((tx) => monthOf(tx.date) === month);
  }

  inYear(year: number): Transaction[] {
    const prefix = `${year}-`;
    return this.transactions().filter((tx) => tx.date.startsWith(prefix));
  }

  summarize(list: Transaction[]): LedgerSummary {
    let income = 0;
    let expense = 0;
    let babyExpense = 0;
    const byCat = new Map<string, number>();
    for (const tx of list) {
      if (tx.type === 'income') {
        income += tx.amount;
        continue;
      }
      expense += tx.amount;
      if (isBabyCategory(tx.categoryId) || tx.beneficiary === 'baby') babyExpense += tx.amount;
      byCat.set(tx.categoryId, (byCat.get(tx.categoryId) ?? 0) + tx.amount);
    }
    const expenseByCategory = [...byCat.entries()]
      .map(([id, amount]) => ({ category: categoryById(id), amount }))
      .sort((a, b) => b.amount - a.amount);
    return { income, expense, balance: income - expense, babyExpense, expenseByCategory };
  }
}
