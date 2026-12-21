import { computed, inject, Injectable } from '@angular/core';
import { syncedList, syncedValue } from '../sync/synced-state';
import { LedgerStore } from './ledger.store';
import { SettingsStore } from './settings.store';
import { DAYCARE_CATEGORY_ID, SUBSIDY_CATEGORY_ID } from '../data/categories';
import {
  AccountOwner,
  BankAccount,
  billNet,
  billTotal,
  ChildcareBill,
  ChildcareBillDraft,
  Subsidy,
  SubsidyDraft,
  SubsidyKind,
  SubsidyKindDef,
  SUBSIDY_KINDS,
} from '../models/childcare';
import { PayerId } from '../models/family';
import { Transaction } from '../models/ledger';
import { dayInMonth, shiftMonth, todayStr, uid } from '../utils/date';

export interface ChildcareYearStats {
  gross: number;
  offset: number;
  paid: number;
  /** 補助都是已入帳才記錄，這裡就是補助總額 */
  subsidyReceived: number;
  subsidyCount: number;
  netBurden: number;
  unpaidCount: number;
  unpaidAmount: number;
}

/**
 * 托育模組：托嬰帳單 + 補助津貼。
 * 帳單「已繳」、補助「已入帳」時，會同步在家庭帳本建立對應收支，報表才會一致。
 */
@Injectable({ providedIn: 'root' })
export class ChildcareStore {
  private readonly ledger = inject(LedgerStore);
  private readonly settingsStore = inject(SettingsStore);

  private readonly billState = syncedList<ChildcareBill>('childcare-bills');
  private readonly subsidyState = syncedList<Subsidy>('subsidies');
  private readonly kindState = syncedValue<SubsidyKindDef[]>('subsidy-kinds', SUBSIDY_KINDS);
  private readonly accountState = syncedList<BankAccount>('bank-accounts');

  /** 補助入帳帳戶 */
  readonly accounts = computed(() => this.accountState());

  /** 補助類型（內建＋自訂，可改名） */
  readonly subsidyKinds = computed(() => this.kindState());

  readonly bills = computed(() =>
    [...this.billState()].sort((a, b) => b.month.localeCompare(a.month)),
  );
  readonly subsidies = computed(() =>
    [...this.subsidyState()].sort((a, b) => b.period.localeCompare(a.period)),
  );

  readonly unpaidBills = computed(() => this.bills().filter((b) => b.status === 'unpaid'));

  yearStats(year: number): ChildcareYearStats {
    return this.periodStats(`${year}-`);
  }

  /** 依期間前綴統計：年用 "YYYY-"，月用 "YYYY-MM" */
  periodStats(prefix: string): ChildcareYearStats {
    const bills = this.bills().filter((b) => b.month.startsWith(prefix));
    const subs = this.subsidies().filter((s) => s.period.startsWith(prefix));
    const gross = bills.reduce((s, b) => s + billTotal(b), 0);
    const offset = bills.reduce((s, b) => s + Math.min(b.subsidyOffset, billTotal(b)), 0);
    const paidBills = bills.filter((b) => b.status === 'paid');
    const unpaid = bills.filter((b) => b.status === 'unpaid');
    const paid = paidBills.reduce((s, b) => s + billNet(b), 0);
    const subsidyReceived = subs.reduce((sum, s) => sum + s.amount, 0);
    return {
      gross,
      offset,
      paid,
      subsidyReceived,
      subsidyCount: subs.length,
      netBurden: paid - subsidyReceived,
      unpaidCount: unpaid.length,
      unpaidAmount: unpaid.reduce((s, b) => s + billNet(b), 0),
    };
  }

  // ───────── 托嬰帳單 ─────────

  saveBill(draft: ChildcareBillDraft, id?: string): void {
    if (!id) {
      this.billState.update((list) => [...list, { ...draft, id: uid(), status: 'unpaid' }]);
      return;
    }
    this.billState.update((list) => list.map((b) => (b.id === id ? { ...b, ...draft } : b)));
    const bill = this.billState().find((b) => b.id === id);
    if (bill?.transactionId && !bill.linked) {
      this.ledger.update(bill.transactionId, {
        amount: billNet(bill),
        note: this.billNote(bill),
      });
    }
  }

  /** 依設定中的預設項目建立某月帳單；該月已有帳單則回傳 false */
  createBillFromDefaults(month: string): boolean {
    if (this.billState().some((b) => b.month === month)) return false;
    const dc = this.settingsStore.settings().daycare;
    this.saveBill({
      month,
      providerName: dc.providerName,
      items: dc.defaultItems.map((i) => ({ ...i })),
      subsidyOffset: dc.defaultSubsidyOffset,
      dueDate: dayInMonth(month, dc.dueDay),
      note: '',
    });
    return true;
  }

  /** 繳費：在指定帳本新增一筆托嬰費支出（沒指定 → 設定裡的托嬰帳本） */
  payBill(id: string, paidDate: string, paidBy: PayerId, bookId?: string): void {
    const bill = this.billState().find((b) => b.id === id);
    if (!bill || bill.status === 'paid') return;
    const tx = this.ledger.add({
      date: paidDate,
      type: 'expense',
      amount: billNet(bill),
      categoryId: DAYCARE_CATEGORY_ID,
      payer: paidBy,
      beneficiary: 'baby',
      note: this.billNote(bill),
      source: { kind: 'childcare-bill', refId: bill.id },
      bookId: this.ledger.book(bookId || this.settingsStore.settings().childcareBookId || undefined).id,
    });
    this.patchBill(id, { status: 'paid', paidDate, paidBy, transactionId: tx.id, linked: undefined });
  }

  /** 繳費：帳本裡已經記過了，帳單直接連到那筆，不再新增 */
  linkBill(id: string, txId: string): void {
    const bill = this.billState().find((b) => b.id === id);
    const tx = this.ledger.transactions().find((t) => t.id === txId);
    if (!bill || bill.status === 'paid' || !tx) return;
    this.patchBill(id, { status: 'paid', paidDate: tx.date, paidBy: tx.payer, transactionId: tx.id, linked: true });
  }

  /**
   * 帳本裡可能就是這張帳單的支出：自己記的（不是托育自動產生）、還沒連到別張帳單、
   * 托嬰費分類或備註有托嬰／托育／保母／學費，日期在帳單月份的前後一個月內。
   * 金額越接近的排越前面，一樣接近時日期離繳費期限近的排前面。
   */
  billMatches(id: string): Transaction[] {
    const bill = this.billState().find((b) => b.id === id);
    if (!bill) return [];
    const taken = new Set(this.billState().filter((b) => b.transactionId).map((b) => b.transactionId));
    const from = `${shiftMonth(bill.month, -1)}-01`;
    const to = `${shiftMonth(bill.month, 1)}-31`;
    const net = billNet(bill);
    const days = (d: string) => Math.abs(Date.parse(d) - Date.parse(bill.dueDate || `${bill.month}-01`));
    return this.ledger
      .transactions()
      .filter(
        (t) =>
          t.type === 'expense' &&
          !t.source &&
          !taken.has(t.id) &&
          t.date >= from &&
          t.date <= to &&
          (t.categoryId === DAYCARE_CATEGORY_ID || /托嬰|托育|保母|學費/.test(t.note)),
      )
      .sort((a, b) => Math.abs(a.amount - net) - Math.abs(b.amount - net) || days(a.date) - days(b.date))
      .slice(0, 3);
  }

  /** 繳費視窗預設的帳本：設定選過的 → 自己記托嬰費最多的那本 → 第一本 */
  defaultBillBook(): string {
    const set = this.settingsStore.settings().childcareBookId;
    if (set && this.ledger.books().some((b) => b.id === set)) return set;
    const counts = new Map<string, number>();
    for (const t of this.ledger.transactions()) {
      if (t.categoryId !== DAYCARE_CATEGORY_ID || t.source) continue;
      const book = this.ledger.bookIdOf(t);
      counts.set(book, (counts.get(book) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? top[0] : this.ledger.books()[0].id;
  }

  /** 取消已繳：自動建立的那筆會刪掉；連到的那筆是自己記的，留著 */
  unpayBill(id: string): void {
    const bill = this.billState().find((b) => b.id === id);
    if (!bill) return;
    if (bill.transactionId && !bill.linked) this.ledger.remove(bill.transactionId);
    this.patchBill(id, {
      status: 'unpaid',
      paidDate: undefined,
      paidBy: undefined,
      transactionId: undefined,
      linked: undefined,
    });
  }

  removeBill(id: string): void {
    const bill = this.billState().find((b) => b.id === id);
    if (bill?.transactionId && !bill.linked) this.ledger.remove(bill.transactionId);
    this.billState.update((list) => list.filter((b) => b.id !== id));
  }

  private patchBill(id: string, patch: Partial<ChildcareBill>): void {
    this.billState.update((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  private billNote(bill: ChildcareBill): string {
    const [, m] = bill.month.split('-');
    return `${Number(m)} 月托嬰費${bill.providerName ? `・${bill.providerName}` : ''}`;
  }

  // ───────── 補助津貼 ─────────

  kindMeta(id: SubsidyKind): SubsidyKindDef {
    return (
      this.kindState().find((k) => k.id === id) ??
      SUBSIDY_KINDS.find((k) => k.id === id) ??
      SUBSIDY_KINDS[SUBSIDY_KINDS.length - 1]
    );
  }

  addKind(label: string, icon = '✨'): SubsidyKindDef {
    const kind: SubsidyKindDef = { id: `custom-${uid()}`, label: label.trim(), icon, hint: '' };
    this.kindState.update((list) => [...list, kind]);
    return kind;
  }

  /** 類型改名（可一併換圖示）；原本用舊名稱的補助也一起改名 */
  renameKind(id: SubsidyKind, label: string, icon?: string): void {
    const next = label.trim();
    const meta = this.kindMeta(id);
    const prev = meta.label;
    const nextIcon = icon ?? meta.icon;
    if (!next || (next === prev && nextIcon === meta.icon)) return;
    const list = this.kindState().some((k) => k.id === id) ? this.kindState() : [...this.kindState(), meta];
    this.kindState.set(list.map((k) => (k.id === id ? { ...k, label: next, icon: nextIcon } : k)));
    if (next !== prev) {
      this.subsidyState.update((subs) => subs.map((s) => (s.kind === id && s.title === prev ? { ...s, title: next } : s)));
    }
  }

  // ───────── 入帳帳戶 ─────────

  account(id: string | undefined): BankAccount | undefined {
    return id ? this.accountState().find((a) => a.id === id) : undefined;
  }

  ownerName(owner: AccountOwner): string {
    const st = this.settingsStore.settings();
    return owner === 'dad' ? st.dadName : owner === 'mom' ? st.momName : st.babyName;
  }

  /** 例如「郵局・媽媽」 */
  accountLabel(id: string | undefined): string {
    const a = this.account(id);
    return a ? `${a.bank}・${this.ownerName(a.owner)}` : '';
  }

  addAccount(bank: string, owner: AccountOwner): BankAccount {
    const name = bank.trim();
    const same = this.accountState().find((a) => a.bank === name && a.owner === owner);
    if (same) return same;
    const account: BankAccount = { id: uid(), bank: name, owner };
    this.accountState.update((list) => [...list, account]);
    return account;
  }

  /** 沒有補助在用的帳戶才能刪 */
  canRemoveAccount(id: string): boolean {
    return !this.subsidyState().some((s) => s.accountId === id);
  }

  removeAccount(id: string): void {
    if (this.canRemoveAccount(id)) this.accountState.update((list) => list.filter((a) => a.id !== id));
  }

  /** 只有自訂、且沒有補助在用的類型可以刪 */
  canRemoveKind(id: SubsidyKind): boolean {
    return id.startsWith('custom-') && !this.subsidyState().some((s) => s.kind === id);
  }

  removeKind(id: SubsidyKind): void {
    if (this.canRemoveKind(id)) this.kindState.update((list) => list.filter((k) => k.id !== id));
  }

  saveSubsidy(draft: SubsidyDraft, id?: string): void {
    if (id) {
      this.subsidyState.update((list) => list.map((s) => (s.id === id ? { ...s, ...draft } : s)));
      const sub = this.subsidyState().find((s) => s.id === id);
      if (sub?.transactionId) {
        this.ledger.update(sub.transactionId, { amount: sub.amount, note: this.subsidyNote(sub) });
      }
      return;
    }
    const created: Subsidy = {
      ...draft,
      status: draft.status === 'received' ? 'approved' : draft.status,
      id: uid(),
    };
    this.subsidyState.update((list) => [...list, created]);
  }

  setSubsidyStatus(id: string, status: Exclude<Subsidy['status'], 'received'>): void {
    const sub = this.subsidyState().find((s) => s.id === id);
    if (!sub) return;
    if (sub.transactionId) this.ledger.remove(sub.transactionId);
    this.patchSubsidy(id, {
      status,
      appliedDate: status === 'planned' ? sub.appliedDate : (sub.appliedDate ?? todayStr()),
      transactionId: undefined,
      receivedDate: undefined,
      receivedBy: undefined,
    });
  }

  receiveSubsidy(id: string, receivedDate: string, receivedBy: PayerId): void {
    const sub = this.subsidyState().find((s) => s.id === id);
    if (!sub || sub.status === 'received') return;
    const tx = this.ledger.add({
      date: receivedDate,
      type: 'income',
      amount: sub.amount,
      categoryId: SUBSIDY_CATEGORY_ID,
      payer: receivedBy,
      beneficiary: 'baby',
      note: this.subsidyNote(sub),
      source: { kind: 'subsidy', refId: sub.id },
    });
    this.patchSubsidy(id, { status: 'received', receivedDate, receivedBy, transactionId: tx.id });
  }

  removeSubsidy(id: string): void {
    const sub = this.subsidyState().find((s) => s.id === id);
    if (sub?.transactionId) this.ledger.remove(sub.transactionId);
    this.subsidyState.update((list) => list.filter((s) => s.id !== id));
  }

  private patchSubsidy(id: string, patch: Partial<Subsidy>): void {
    this.subsidyState.update((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  private subsidyNote(sub: Subsidy): string {
    const [, m] = sub.period.split('-');
    return `${sub.title}（${Number(m)} 月）`;
  }
}
