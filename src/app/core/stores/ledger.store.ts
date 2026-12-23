import { computed, effect, Injectable } from '@angular/core';
import { syncedList, syncedValue } from '../sync/synced-state';
import {
  allCategories,
  BigCategory,
  bigCategoryId,
  categoryById,
  DEFAULT_GROUPS,
  groupedCategories,
  groupId,
  isBabyCategory,
  setCategoryEdits,
  setCategoryGroups,
  setCategoryOrder,
} from '../data/categories';
import {
  Book,
  BOOK_COLORS,
  DEFAULT_BOOKS,
  MAIN_BOOK_ID,
  Category,
  CategoryGroup,
  LedgerSummary,
  TxType, Transaction, TransactionDraft } from '../models/ledger';
import { monthOf, uid } from '../utils/date';

/** 把 id 移到 target（另一個 id，或 ±1 步），回傳新順序與新位置（從 1 算）；沒動回傳 null */
export function reorder(ids: string[], id: string, target: string | number): { list: string[]; pos: number } | null {
  const from = ids.indexOf(id);
  const to = typeof target === 'number' ? from + target : ids.indexOf(target);
  if (from < 0 || to < 0 || to >= ids.length || to === from) return null;
  const list = ids.slice();
  list.splice(to, 0, ...list.splice(from, 1));
  return { list, pos: to + 1 };
}

/** 家庭帳本：所有收支的單一來源（托育模組繳費／補助入帳也會寫進來） */
/** 刪除帳本前的樣子（復原用） */
export interface BooksSnapshot {
  books: Book[];
  /** 被刪的帳本裡原本的帳目（搬走或刪掉的） */
  txs: Transaction[];
}

@Injectable({ providedIn: 'root' })
export class LedgerStore {
  private readonly state = syncedList<Transaction>('transactions');

  /** 分類的修改與自訂分類（整份同步） */
  private readonly categoryEdits = syncedValue<Category[]>('category-edits', []);

  /** 所有分類（內建＋自訂，含改名、換圖示） */
  readonly categories = allCategories;

  /** 帳本清單與順序（整份同步） */
  private readonly bookState = syncedValue<Book[]>('books', DEFAULT_BOOKS);
  readonly books = computed(() => (this.bookState().length ? this.bookState() : DEFAULT_BOOKS));

  /** 帳目所屬帳本 id（舊資料沒有 bookId → 預設帳本；帳本已不存在 → 第一本） */
  bookIdOf(tx: Pick<Transaction, 'bookId'>): string {
    const id = tx.bookId ?? MAIN_BOOK_ID;
    return this.books().some((b) => b.id === id) ? id : this.books()[0].id;
  }

  book(id: string | undefined): Book {
    return this.books().find((b) => b.id === id) ?? this.books()[0];
  }

  /** 篩選某本帳的帳目；'all' 代表全部帳本 */
  inBook(list: Transaction[], bookId: string): Transaction[] {
    return bookId === 'all' ? list : list.filter((t) => this.bookIdOf(t) === bookId);
  }

  addBook(draft: Omit<Book, 'id'>): Book {
    const book: Book = { ...draft, name: draft.name.trim(), id: uid() };
    this.bookState.update((list) => [...(list.length ? list : DEFAULT_BOOKS), book]);
    return book;
  }

  updateBook(id: string, patch: Partial<Omit<Book, 'id'>>): void {
    this.bookState.update((list) =>
      (list.length ? list : DEFAULT_BOOKS).map((b) =>
        b.id === id ? { ...b, ...patch, name: (patch.name ?? b.name).trim() || b.name } : b,
      ),
    );
  }

  /** 調整帳本順序：delta = -1 往前、1 往後 */
  moveBook(id: string, delta: number): void {
    const list = [...this.books()];
    const i = list.findIndex((b) => b.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.bookState.set(list);
  }

  bookCount(id: string): number {
    return this.state().filter((t) => this.bookIdOf(t) === id).length;
  }

  /**
   * 刪除帳本：moveTo 有值 → 帳目搬到那本；null → 帳目一起刪除。
   * 至少要留一本，最後一本不能刪。
   */
  removeBook(id: string, moveTo: string | null): void {
    if (this.books().length <= 1) return;
    const inBook = (t: Transaction) => this.bookIdOf(t) === id;
    if (moveTo) {
      this.state.update((list) => list.map((t) => (inBook(t) ? { ...t, bookId: moveTo } : t)));
    } else {
      this.state.update((list) => list.filter((t) => !inBook(t) || !!t.source));
    }
    this.bookState.set(this.books().filter((b) => b.id !== id));
  }

  /**
   * 一次刪除多本帳本：moveTo 有值 → 帳目搬到那本（不能是被刪的）；null → 帳目一起刪除（托育自動記的帳保留）。
   * 至少要留一本。回傳刪除前的快照，給「復原」用；不能刪時回傳 null。
   */
  removeBooks(ids: string[], moveTo: string | null): BooksSnapshot | null {
    const gone = new Set(ids);
    const before = this.books();
    if (!gone.size || before.every((b) => gone.has(b.id)) || (moveTo && gone.has(moveTo))) return null;
    const inGone = (t: Transaction) => gone.has(this.bookIdOf(t));
    const touched = this.state().filter(inGone);
    if (moveTo) {
      this.state.update((list) => list.map((t) => (inGone(t) ? { ...t, bookId: moveTo } : t)));
    } else {
      this.state.update((list) => list.filter((t) => !inGone(t) || !!t.source));
    }
    this.bookState.set(before.filter((b) => !gone.has(b.id)));
    return { books: before, txs: touched };
  }

  /** 復原 removeBooks：帳本回到原本順序（期間新增的帳本留在後面），帳目回到原本的帳本 */
  restoreBooks(snap: BooksSnapshot): void {
    const ids = new Set(snap.txs.map((t) => t.id));
    this.state.update((list) => [...list.filter((t) => !ids.has(t.id)), ...snap.txs]);
    const known = new Set(snap.books.map((b) => b.id));
    this.bookState.set([...snap.books, ...this.books().filter((b) => !known.has(b.id))]);
  }

  /** 下一本新帳本建議用的顏色（輪流） */
  nextBookColor(): string {
    return BOOK_COLORS[this.books().length % BOOK_COLORS.length];
  }

  /** 大類與順序（整份同步） */
  private readonly groupState = syncedValue<CategoryGroup[]>('category-groups', DEFAULT_GROUPS);
  /** 細項的順序（整份同步） */
  private readonly orderState = syncedValue<string[]>('category-order', []);

  constructor() {
    setCategoryEdits(this.categoryEdits());
    setCategoryGroups(this.groupState());
    setCategoryOrder(this.orderState());
    effect(() => setCategoryEdits(this.categoryEdits()));
    effect(() => setCategoryGroups(this.groupState()));
    effect(() => setCategoryOrder(this.orderState()));
  }

  /** 記一筆選單用的大類與細項 */
  groupsFor(type: TxType): BigCategory[] {
    return groupedCategories(type);
  }

  private setGroups(list: CategoryGroup[]): void {
    this.groupState.set(list);
    setCategoryGroups(list);
  }

  private setEdits(update: (list: Category[]) => Category[]): void {
    this.categoryEdits.update(update);
    setCategoryEdits(this.categoryEdits());
  }

  /** 新增大類，回傳新大類的 id；同名已存在時回傳 ''（刪掉的同名大類會重新出現） */
  addGroup(name: string, type: TxType, icon = '📦'): string {
    const n = name.trim();
    const same = this.groupState().find((g) => g.type === type && g.name === n);
    if (!n || (same && !same.hidden)) return '';
    if (same) {
      this.setGroups(this.groupState().map((g) => (g === same ? { ...g, icon, hidden: undefined } : g)));
      return groupId(same);
    }
    const g: CategoryGroup = { id: `g-${uid()}`, name: n, type, icon };
    this.setGroups([...this.groupState(), g]);
    return g.id!;
  }

  /** 修改大類名稱與圖示；底下的細項跟著搬到新名稱。同名的大類已存在時回傳 false */
  editGroup(id: string, name: string, icon: string): boolean {
    const g = this.groupState().find((x) => groupId(x) === id);
    const n = name.trim() || g?.name || '';
    if (!g || this.groupState().some((x) => x !== g && x.type === g.type && x.name === n && !x.hidden)) return false;
    if (n !== g.name) {
      for (const c of allCategories().filter((c) => c.type === g.type && c.group === g.name)) this.saveEdit({ ...c, group: n });
    }
    // 固定 id 寫進資料，改名後「只記大類」的舊帳仍找得到
    this.setGroups(this.groupState().map((x) => (x === g ? { ...x, id, name: n, icon } : x)));
    return true;
  }

  /** 刪除大類：底下細項一起從選單移除，已記的帳不受影響 */
  removeGroup(id: string): void {
    const g = this.groupState().find((x) => groupId(x) === id);
    if (!g) return;
    for (const c of groupedCategories(g.type).find((x) => x.id === id)?.items ?? []) this.removeCategory(c.id);
    const used = this.state().some((t) => t.categoryId === bigCategoryId(g));
    this.setGroups(
      used
        ? this.groupState().map((x) => (x === g ? { ...x, id, hidden: true } : x))
        : this.groupState().filter((x) => x !== g),
    );
  }

  /**
   * 換大類的順序：target 是放上去的那一個的 id，或用方向鍵時的 ±1。
   * 回傳新的位置（第幾個），沒動就回 0。
   */
  moveGroup(id: string, target: string | number): number {
    const g = this.groupState().find((x) => groupId(x) === id);
    if (!g) return 0;
    const visible = this.groupState().filter((x) => x.type === g.type && !x.hidden);
    const r = reorder(visible.map(groupId), id, target);
    if (!r) return 0;
    const sorted = r.list.map((gid) => visible.find((x) => groupId(x) === gid)!);
    let i = 0;
    this.setGroups(this.groupState().map((x) => (x.type === g.type && !x.hidden ? sorted[i++] : x)));
    return r.pos;
  }

  /** 換細項的順序（同一個大類裡），用法同 moveGroup */
  moveCategory(id: string, target: string | number): number {
    const c = categoryById(id);
    const items = groupedCategories(c.type).find((g) => g.name === c.group)?.items ?? [];
    const r = reorder(items.map((x) => x.id), id, target);
    if (!r) return 0;
    const moved = new Set(r.list);
    this.orderState.set([...this.orderState().filter((x) => !moved.has(x)), ...r.list]);
    setCategoryOrder(this.orderState());
    return r.pos;
  }

  /** 新增分類，回傳新分類 */
  addCategory(draft: Omit<Category, 'id'>): Category {
    const cat: Category = { ...draft, name: draft.name.trim(), id: `custom-${uid()}` };
    this.setEdits((list) => [...list, cat]);
    return cat;
  }

  private saveEdit(next: Category): void {
    this.setEdits((list) =>
      list.some((c) => c.id === next.id) ? list.map((c) => (c.id === next.id ? next : c)) : [...list, next],
    );
  }

  /** 修改分類名稱與圖示（內建分類也可以）；給 group 會搬到那個大類 */
  editCategory(id: string, name: string, icon: string, group?: string): void {
    const cur = categoryById(id);
    this.saveEdit({ ...cur, name: name.trim() || cur.name, icon, group: group || cur.group });
  }

  /**
   * 刪除分類：沒用過的自訂分類直接移除；其他的標記為已刪除，
   * 從選單消失，但舊帳目仍顯示原本的名稱與圖示。
   */
  removeCategory(id: string): void {
    const unused = !this.state().some((t) => t.categoryId === id);
    if (id.startsWith('custom-') && unused) {
      this.setEdits((list) => list.filter((c) => c.id !== id));
    } else {
      this.saveEdit({ ...categoryById(id), hidden: true });
    }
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
  addMany(drafts: TransactionDraft[]): Transaction[] {
    const now = new Date().toISOString();
    const txs = drafts.map<Transaction>((d) => ({
      ...d,
      amount: Math.round(Math.abs(d.amount)),
      id: uid(),
      createdAt: now,
    }));
    if (txs.length) this.state.update((list) => [...list, ...txs]);
    return txs;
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

  /** 把幾筆帳搬到另一本帳本 */
  moveToBook(ids: string[], bookId: string): void {
    const set = new Set(ids);
    this.state.update((list) => list.map((t) => (set.has(t.id) ? { ...t, bookId } : t)));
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
