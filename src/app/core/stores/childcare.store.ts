import { computed, inject, Injectable } from '@angular/core';
import { persistedSignal } from '../services/storage.service';
import { LedgerStore } from './ledger.store';
import { SettingsStore } from './settings.store';
import { DAYCARE_CATEGORY_ID, SUBSIDY_CATEGORY_ID } from '../data/categories';
import {
  billNet,
  billTotal,
  ChildcareBill,
  ChildcareBillDraft,
  Subsidy,
  SubsidyDraft,
} from '../models/childcare';
import { PayerId } from '../models/family';
import { dayInMonth, shiftMonth, todayStr, uid } from '../utils/date';

export interface ChildcareYearStats {
  gross: number;
  offset: number;
  paid: number;
  subsidyReceived: number;
  subsidyPending: number;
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

  private readonly billState = persistedSignal<ChildcareBill[]>('childcare-bills', []);
  private readonly subsidyState = persistedSignal<Subsidy[]>('subsidies', []);

  readonly bills = computed(() =>
    [...this.billState()].sort((a, b) => b.month.localeCompare(a.month)),
  );
  readonly subsidies = computed(() =>
    [...this.subsidyState()].sort((a, b) => b.period.localeCompare(a.period)),
  );

  readonly unpaidBills = computed(() => this.bills().filter((b) => b.status === 'unpaid'));
  readonly pendingSubsidies = computed(() =>
    this.subsidies().filter((s) => s.status !== 'received'),
  );

  yearStats(year: number): ChildcareYearStats {
    const prefix = `${year}-`;
    const bills = this.bills().filter((b) => b.month.startsWith(prefix));
    const subs = this.subsidies().filter((s) => s.period.startsWith(prefix));
    const gross = bills.reduce((s, b) => s + billTotal(b), 0);
    const offset = bills.reduce((s, b) => s + Math.min(b.subsidyOffset, billTotal(b)), 0);
    const paidBills = bills.filter((b) => b.status === 'paid');
    const unpaid = bills.filter((b) => b.status === 'unpaid');
    const paid = paidBills.reduce((s, b) => s + billNet(b), 0);
    const subsidyReceived = subs
      .filter((s) => s.status === 'received')
      .reduce((sum, s) => sum + s.amount, 0);
    const subsidyPending = subs
      .filter((s) => s.status !== 'received')
      .reduce((sum, s) => sum + s.amount, 0);
    return {
      gross,
      offset,
      paid,
      subsidyReceived,
      subsidyPending,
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
    if (bill?.transactionId) {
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

  payBill(id: string, paidDate: string, paidBy: PayerId): void {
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
    });
    this.patchBill(id, { status: 'paid', paidDate, paidBy, transactionId: tx.id });
  }

  unpayBill(id: string): void {
    const bill = this.billState().find((b) => b.id === id);
    if (!bill) return;
    if (bill.transactionId) this.ledger.remove(bill.transactionId);
    this.patchBill(id, {
      status: 'unpaid',
      paidDate: undefined,
      paidBy: undefined,
      transactionId: undefined,
    });
  }

  removeBill(id: string): void {
    const bill = this.billState().find((b) => b.id === id);
    if (bill?.transactionId) this.ledger.remove(bill.transactionId);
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

  /** 新增時可一次建立連續 repeatMonths 個月（例如每月的育兒津貼） */
  saveSubsidy(draft: SubsidyDraft, id?: string, repeatMonths = 1): void {
    if (id) {
      this.subsidyState.update((list) => list.map((s) => (s.id === id ? { ...s, ...draft } : s)));
      const sub = this.subsidyState().find((s) => s.id === id);
      if (sub?.transactionId) {
        this.ledger.update(sub.transactionId, { amount: sub.amount, note: this.subsidyNote(sub) });
      }
      return;
    }
    const count = Math.max(1, Math.min(24, Math.floor(repeatMonths)));
    const created: Subsidy[] = Array.from({ length: count }, (_, i) => ({
      ...draft,
      status: draft.status === 'received' ? 'approved' : draft.status,
      id: uid(),
      period: shiftMonth(draft.period, i),
    }));
    this.subsidyState.update((list) => [...list, ...created]);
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
