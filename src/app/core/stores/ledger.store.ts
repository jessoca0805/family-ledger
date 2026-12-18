import { computed, Injectable } from '@angular/core';
import { syncedList } from '../sync/synced-state';
import { CATEGORIES, categoryById, isBabyCategory } from '../data/categories';
import { LedgerSummary, Transaction, TransactionDraft } from '../models/ledger';
import { monthOf, uid } from '../utils/date';

/** 家庭帳本：所有收支的單一來源（托育模組繳費／補助入帳也會寫進來） */
@Injectable({ providedIn: 'root' })
export class LedgerStore {
  private readonly state = syncedList<Transaction>('transactions');

  readonly categories = CATEGORIES;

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
