import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import {
  billNet,
  billTotal,
  ChildcareBill,
  Subsidy,
  SUBSIDY_STATUS_STEPS,
} from '../../core/models/childcare';
import { DAYCARE_TYPE_LABEL, PayerId } from '../../core/models/family';
import { babyAgeText, currentMonth, monthLabel, todayStr } from '../../core/utils/date';
import { PeriodSwitcher } from '../../shared/components/period-switcher';
import { Mascot } from '../../shared/components/mascot';
import { Modal } from '../../shared/components/modal';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { BillForm } from './bill-form';
import { SubsidyForm } from './subsidy-form';

type Tab = 'bills' | 'subsidies';

interface SettleDialog {
  mode: 'bill' | 'subsidy';
  id: string;
  title: string;
  amount: number;
}

@Component({
  selector: 'app-childcare-page',
  imports: [PeriodSwitcher, Mascot, Modal, TwdPipe, BillForm, SubsidyForm],
  template: `
    <section class="hero card hero--childcare">
      <app-mascot kind="baby" [size]="72" [label]="s().babyName" [photo]="s().babyPhoto" />
      <div class="hero__text">
        <p class="hero__hello">{{ s().babyName }}的托育小本本</p>
        <p class="muted">
          {{ s().daycare.providerName || '尚未設定托嬰中心' }}・{{ typeLabel() }}
          @if (s().babyBirthday) { ・{{ age() }} }
        </p>
      </div>
    </section>

    <header class="page-head toggle-head">
      <h1>托育費用與補助</h1>
      <div class="page-head__actions">
        @if (view() === 'month') {
          <app-period-switcher mode="month" [(value)]="month" />
        } @else {
          <app-period-switcher mode="year" [(value)]="year" />
        }
        <div class="segmented view-toggle" role="group" aria-label="檢視範圍">
          <button type="button" [class.on]="view() === 'year'" [attr.aria-pressed]="view() === 'year'" (click)="view.set('year')">年</button>
          <button type="button" [class.on]="view() === 'month'" [attr.aria-pressed]="view() === 'month'" (click)="view.set('month')">月</button>
        </div>
      </div>
    </header>

    <section class="stat-grid">
      <article class="stat card tone-peach">
        <small>托育總費用</small><b>{{ stats().gross | twd }}</b>
        <span class="stat__note">補助折抵 {{ stats().offset | twd }}</span>
      </article>
      <article class="stat card tone-butter">
        <small>實際繳費</small><b>{{ stats().paid | twd }}</b>
        @if (stats().unpaidCount) {
          <span class="stat__note">還有 {{ stats().unpaidCount }} 張待繳 {{ stats().unpaidAmount | twd }}</span>
        } @else { <span class="stat__note">都繳清了 👏</span> }
      </article>
      <article class="stat card tone-mint">
        <small>補助已入帳</small><b>{{ stats().subsidyReceived | twd }}</b>
        <span class="stat__note">待入帳 {{ stats().subsidyPending | twd }}</span>
      </article>
      <article class="stat card tone-pink">
        <small>扣除補助後負擔</small><b>{{ stats().netBurden | twd }}</b>
        <span class="stat__note">
          {{ stats().netBurden < 0 ? '補助入帳比繳費還多 🎉' : '＝ 實際繳費 − 補助入帳' }}
        </span>
      </article>
    </section>

    <div class="tabs" role="tablist">
      <button type="button" role="tab" [class.on]="tab() === 'bills'" [attr.aria-selected]="tab() === 'bills'" (click)="tab.set('bills')">🏫 托嬰帳單</button>
      <button type="button" role="tab" [class.on]="tab() === 'subsidies'" [attr.aria-selected]="tab() === 'subsidies'" (click)="tab.set('subsidies')">🎁 補助津貼</button>
    </div>

    @if (tab() === 'bills') {
      <div class="toolbar">
        <button type="button" class="btn btn--primary" (click)="quickBill()">⚡ 建立本月帳單</button>
        <button type="button" class="btn btn--ghost" (click)="billEditor.set({})">＋ 自訂帳單</button>
      </div>

      @for (bill of yearBills(); track bill.id) {
        <article class="card bill" [class.bill--paid]="bill.status === 'paid'">
          <header class="bill__head">
            <div>
              <h3>{{ monthNo(bill.month) }} 月托嬰費</h3>
              <span class="muted">{{ bill.providerName || '—' }}</span>
            </div>
            @if (bill.status === 'paid') {
              <span class="badge badge--ok">✓ 已繳・{{ settings.payerLabel(bill.paidBy) }}</span>
            } @else {
              <span class="badge badge--warn">待繳・{{ bill.dueDate.slice(5).replace('-', '/') }} 前</span>
            }
          </header>
          <ul class="bill__items">
            @for (item of bill.items; track $index) {
              <li><span>{{ item.label }}</span><span>{{ item.amount | twd }}</span></li>
            }
            @if (bill.subsidyOffset) {
              <li class="bill__offset"><span>政府補助折抵</span><span>−{{ bill.subsidyOffset | twd }}</span></li>
            }
            <li class="bill__total"><span>家長應繳</span><b>{{ net(bill) | twd }}</b></li>
          </ul>
          @if (bill.note) { <p class="muted">📝 {{ bill.note }}</p> }
          <footer class="bill__actions">
            @if (bill.status === 'unpaid') {
              <button type="button" class="btn btn--primary btn--small" (click)="openSettle('bill', bill)">繳費</button>
            } @else {
              <span class="muted">{{ bill.paidDate }} 已記入帳本</span>
              <button type="button" class="btn btn--ghost btn--small" (click)="undoBill(bill)">取消已繳</button>
            }
            <span class="spacer"></span>
            <button type="button" class="btn btn--ghost btn--small" (click)="billEditor.set({ bill })">編輯</button>
            <button type="button" class="btn btn--ghost btn--small danger" (click)="deleteBill(bill)">刪除</button>
          </footer>
        </article>
      } @empty {
        <div class="empty card">
          <app-mascot kind="baby" [size]="80" label="寶寶" />
          <p>{{ periodLabel() }}還沒有托嬰帳單<br /><small class="muted">先到「設定」填好托嬰中心與每月費用，之後一鍵建立 ✨</small></p>
        </div>
      }
    } @else {
      <div class="toolbar">
        <button type="button" class="btn btn--primary" (click)="subsidyEditor.set({})">＋ 新增補助／津貼</button>
      </div>

      @for (sub of yearSubsidies(); track sub.id) {
        <article class="card subsidy">
          <header class="bill__head">
            <div class="subsidy__title">
              <span class="tx-row__icon tone-mint">{{ kindIcon(sub) }}</span>
              <div>
                <h3>{{ sub.title }}</h3>
                <span class="muted">{{ sub.startDate ? sub.startDate.replaceAll('-', '/') + ' 起' : monthNo(sub.period) + ' 月份' }}</span>
              </div>
            </div>
            <b class="subsidy__amount">{{ sub.amount | twd }}</b>
          </header>
          <ol class="steps" aria-label="申請進度">
            @for (step of steps; track step.id; let i = $index) {
              <li [class.done]="i <= stepIndex(sub)" [class.current]="i === stepIndex(sub)">{{ step.label }}</li>
            }
          </ol>
          @if (sub.note) { <p class="muted">📝 {{ sub.note }}</p> }
          <footer class="bill__actions">
            @switch (sub.status) {
              @case ('planned') { <button type="button" class="btn btn--ghost btn--small" (click)="advance(sub, 'applied')">已送件</button> }
              @case ('applied') { <button type="button" class="btn btn--ghost btn--small" (click)="advance(sub, 'approved')">已核准</button> }
            }
            @if (sub.status !== 'received') {
              <button type="button" class="btn btn--primary btn--small" (click)="openSettle('subsidy', sub)">入帳</button>
            } @else {
              <span class="muted">{{ sub.receivedDate }} 由{{ settings.payerLabel(sub.receivedBy) }}收到</span>
              <button type="button" class="btn btn--ghost btn--small" (click)="advance(sub, 'approved')">取消入帳</button>
            }
            <span class="spacer"></span>
            <button type="button" class="btn btn--ghost btn--small" (click)="subsidyEditor.set({ subsidy: sub })">編輯</button>
            <button type="button" class="btn btn--ghost btn--small danger" (click)="deleteSubsidy(sub)">刪除</button>
          </footer>
        </article>
      } @empty {
        <div class="empty card">
          <app-mascot kind="mom" [size]="80" label="媽媽" />
          <p>{{ periodLabel() }}還沒有追蹤中的補助<br /><small class="muted">育兒津貼、生育補助、育嬰留停津貼都可以記在這裡</small></p>
        </div>
      }
    }

    @if (billEditor(); as e) {
      <app-bill-form [bill]="e.bill" (closed)="billEditor.set(null)" />
    }
    @if (subsidyEditor(); as e) {
      <app-subsidy-form [subsidy]="e.subsidy" (closed)="subsidyEditor.set(null)" />
    }
    @if (settle(); as d) {
      <app-modal [title]="d.mode === 'bill' ? '登記繳費' : '登記入帳'" (closed)="settle.set(null)">
        <div class="form">
          <p class="settle-summary">{{ d.title }}<b>{{ d.amount | twd }}</b></p>
          <label class="field">
            <span>{{ d.mode === 'bill' ? '繳費日期' : '入帳日期' }}</span>
            <input type="date" [value]="settleDate()" (input)="settleDate.set($any($event.target).value)" />
          </label>
          <fieldset class="field">
            <legend>{{ d.mode === 'bill' ? '誰付的' : '匯入誰的帳戶' }}</legend>
            <div class="chip-row">
              @for (p of settings.payerOptions(); track p.id) {
                <button type="button" class="chip" [class.on]="settlePayer() === p.id" (click)="settlePayer.set(p.id)">{{ p.label }}</button>
              }
            </div>
          </fieldset>
          <p class="hint">會自動在記帳本新增一筆{{ d.mode === 'bill' ? '「托嬰費」支出' : '「育兒補助」收入' }}。</p>
          <div class="form-actions">
            <span class="spacer"></span>
            <button type="button" class="btn btn--ghost" (click)="settle.set(null)">取消</button>
            <button type="button" class="btn btn--primary" (click)="confirmSettle(d)">確認</button>
          </div>
        </div>
      </app-modal>
    }
  `,
})
export class ChildcarePage {
  /** 由 query param ?tab=subsidies 帶入（withComponentInputBinding） */
  readonly tabParam = input<string>(undefined, { alias: 'tab' });

  private readonly store = inject(ChildcareStore);
  protected readonly settings = inject(SettingsStore);
  private readonly ui = inject(UiService);

  protected readonly s = this.settings.settings;
  protected readonly steps = SUBSIDY_STATUS_STEPS;
  protected readonly tab = linkedSignal<Tab>(() =>
    this.tabParam() === 'subsidies' ? 'subsidies' : 'bills',
  );
  protected readonly view = signal<'month' | 'year'>('year');
  protected readonly month = signal(currentMonth());
  protected readonly year = signal(currentMonth().slice(0, 4));
  /** 目前期間的前綴：年 "YYYY-"、月 "YYYY-MM" */
  private readonly prefix = computed(() => (this.view() === 'month' ? this.month() : `${this.year()}-`));
  protected readonly periodLabel = computed(() =>
    this.view() === 'month' ? monthLabel(this.month()) : `${this.year()} 年`,
  );

  protected readonly billEditor = signal<{ bill?: ChildcareBill } | null>(null);
  protected readonly subsidyEditor = signal<{ subsidy?: Subsidy } | null>(null);
  protected readonly settle = signal<SettleDialog | null>(null);
  protected readonly settleDate = signal(todayStr());
  protected readonly settlePayer = signal<PayerId>('shared');

  protected readonly typeLabel = computed(() => DAYCARE_TYPE_LABEL[this.s().daycare.type]);
  protected readonly age = computed(() => babyAgeText(this.s().babyBirthday));
  protected readonly stats = computed(() => this.store.periodStats(this.prefix()));
  protected readonly yearBills = computed(() =>
    this.store.bills().filter((b) => b.month.startsWith(this.prefix())),
  );
  protected readonly yearSubsidies = computed(() =>
    this.store.subsidies().filter((s) => s.period.startsWith(this.prefix())),
  );

  protected net = billNet;

  protected monthNo(month: string): number {
    return Number(month.slice(5));
  }

  protected kindIcon(sub: Subsidy): string {
    return this.store.kindMeta(sub.kind).icon;
  }

  protected stepIndex(sub: Subsidy): number {
    return SUBSIDY_STATUS_STEPS.findIndex((s) => s.id === sub.status);
  }

  protected quickBill(): void {
    const month = currentMonth();
    if (!this.store.createBillFromDefaults(month)) {
      this.ui.notify('本月帳單已經建立過囉 📋');
      return;
    }
    this.year.set(month.slice(0, 4));
    this.month.set(month);
    this.ui.notify('已依預設建立本月帳單 ✨');
  }

  protected openSettle(mode: 'bill' | 'subsidy', item: ChildcareBill | Subsidy): void {
    this.settleDate.set(todayStr());
    this.settlePayer.set(mode === 'bill' ? 'shared' : 'mom');
    if (mode === 'bill') {
      const b = item as ChildcareBill;
      this.settle.set({ mode, id: b.id, title: `${this.monthNo(b.month)} 月托嬰費`, amount: billNet(b) });
    } else {
      const s = item as Subsidy;
      this.settle.set({ mode, id: s.id, title: s.title, amount: s.amount });
    }
  }

  protected confirmSettle(d: SettleDialog): void {
    if (d.mode === 'bill') {
      this.store.payBill(d.id, this.settleDate(), this.settlePayer());
      this.ui.notify('繳費完成，已記入帳本 🧾');
    } else {
      this.store.receiveSubsidy(d.id, this.settleDate(), this.settlePayer());
      this.ui.notify('補助入帳囉！🎉');
    }
    this.settle.set(null);
  }

  protected undoBill(bill: ChildcareBill): void {
    if (confirm('取消已繳，並刪除帳本中對應的支出？')) this.store.unpayBill(bill.id);
  }

  protected deleteBill(bill: ChildcareBill): void {
    const extra = bill.status === 'paid' ? '（帳本中的支出也會一併刪除）' : '';
    if (confirm(`確定刪除 ${this.monthNo(bill.month)} 月帳單？${extra}`)) this.store.removeBill(bill.id);
  }

  protected advance(sub: Subsidy, status: 'applied' | 'approved'): void {
    if (sub.status === 'received' && !confirm('取消入帳，並刪除帳本中對應的收入？')) return;
    this.store.setSubsidyStatus(sub.id, status);
  }

  protected deleteSubsidy(sub: Subsidy): void {
    if (confirm(`確定刪除「${sub.title}」？`)) this.store.removeSubsidy(sub.id);
  }

  protected total = billTotal;
}
