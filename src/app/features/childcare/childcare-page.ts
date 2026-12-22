import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { DatePicker } from '../../shared/components/date-picker';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { EmojiIcon } from '../../shared/components/emoji-icon';
import {
  billNet,
  billTotal,
  ChildcareBill,
  Subsidy,
} from '../../core/models/childcare';
import { DAYCARE_TYPE_LABEL, PayerId } from '../../core/models/family';
import { Transaction } from '../../core/models/ledger';
import { LedgerStore } from '../../core/stores/ledger.store';
import { babyAgeText, currentMonth, monthLabel, todayStr, weekdayLabel } from '../../core/utils/date';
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
  /** 帳本裡可能已經記過的那幾筆（只有帳單） */
  matches: Transaction[];
}

@Component({
  selector: 'app-childcare-page',
  imports: [EmojiIcon, PeriodSwitcher, Mascot, Modal, TwdPipe, BillForm, SubsidyForm, DatePicker],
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
        <small>補助入帳</small><b>{{ stats().subsidyReceived | twd }}</b>
        <span class="stat__note">共 {{ stats().subsidyCount }} 筆</span>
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
              <span class="muted">{{ bill.paidDate }} {{ bill.linked ? '已連到帳本裡的那筆' : '已記入帳本' }}</span>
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

      @for (day of subsidyDays(); track day.date) {
        <section class="card day-group">
          <header class="day-group__head">
            <span class="day-date">{{ day.date.slice(5).replace('-', '/') }}<small>（{{ weekday(day.date) }}）</small></span>
            <span class="day-total">入帳 <span class="amt-income">{{ day.total | twd }}</span></span>
          </header>
          @for (sub of day.items; track sub.id) {
            <button type="button" class="tx-row" (click)="subsidyEditor.set({ subsidy: sub })">
              <span class="tx-row__icon tone-mint"><app-emoji [icon]="kindIcon(sub)" /></span>
              <span class="tx-row__main">
                <span class="tx-row__title">{{ sub.title }}</span>
                <span class="tx-row__meta">{{ subsidyMeta(sub) }}</span>
              </span>
              <span class="tx-row__amount income">{{ sub.amount | twd: true }}</span>
            </button>
          }
        </section>
      } @empty {
        <div class="empty card">
          <app-mascot kind="mom" [size]="80" label="媽媽" />
          <p>{{ periodLabel() }}還沒有補助紀錄<br /><small class="muted">育兒津貼、生育補助、育嬰留停津貼都可以記在這裡</small></p>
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
          @if (d.matches.length) {
            <fieldset class="field">
              <legend>帳本裡好像已經記過了</legend>
              <div class="settle-matches" role="radiogroup" aria-label="要用帳本裡的哪一筆">
                @for (t of d.matches; track t.id) {
                  <button type="button" role="radio" class="settle-match" [class.on]="settleChoice() === t.id"
                    [attr.aria-checked]="settleChoice() === t.id" (click)="settleChoice.set(t.id)">
                    <span class="settle-match__text">
                      <b>用這筆</b>
                      <span class="muted small">{{ shortDate(t.date) }}・{{ bookLabel(t) }}・{{ settings.payerLabel(t.payer) }}付</span>
                      @if (t.note) { <span class="settle-match__note">{{ t.note }}</span> }
                    </span>
                    <b class="settle-match__amount">{{ t.amount | twd }}</b>
                  </button>
                }
                <button type="button" role="radio" class="settle-match" [class.on]="settleChoice() === 'new'"
                  [attr.aria-checked]="settleChoice() === 'new'" (click)="settleChoice.set('new')">
                  <span class="settle-match__text"><b>不是，另外新增一筆</b></span>
                </button>
              </div>
            </fieldset>
          }
          @if (d.mode === 'subsidy' || settleChoice() === 'new') {
            <div class="field">
              <span>{{ d.mode === 'bill' ? '繳費日期' : '入帳日期' }}</span>
              <app-date-picker [(value)]="settleDate" [label]="d.mode === 'bill' ? '繳費日期' : '入帳日期'" />
            </div>
            <fieldset class="field">
              <legend>{{ d.mode === 'bill' ? '誰付的' : '匯入誰的帳戶' }}</legend>
              <div class="chip-row">
                @for (p of settings.payerOptions(); track p.id) {
                  <button type="button" class="chip" [class.on]="settlePayer() === p.id" (click)="settlePayer.set(p.id)">{{ p.label }}</button>
                }
              </div>
            </fieldset>
            @if (d.mode === 'bill' && ledger.books().length > 1) {
              <fieldset class="field">
                <legend>記到哪本帳本</legend>
                <div class="chip-row" role="radiogroup" aria-label="記到哪本帳本">
                  @for (b of ledger.books(); track b.id) {
                    <button type="button" class="chip" role="radio" [class.on]="settleBook() === b.id" [attr.aria-checked]="settleBook() === b.id"
                      [style.--book-color]="b.color" (click)="settleBook.set(b.id)"><app-emoji [icon]="b.icon" /> {{ b.name }}</button>
                  }
                </div>
              </fieldset>
            }
            @if (d.mode === 'bill') {
              <p class="hint">會在「{{ ledger.book(settleBook()).name }}」新增一筆「托嬰費」支出，下次繳費也會預設記到這本。</p>
            } @else {
              <p class="hint">會自動在記帳本新增一筆「育兒補助」收入。</p>
            }
          } @else if (chosenMatch(d); as t) {
            <p class="hint">
              不會再新增，帳單會標成已繳，連到帳本裡 {{ shortDate(t.date) }} 那筆。
              @if (t.amount !== d.amount) { <br />⚠️ 那筆是 {{ t.amount | twd }}，和帳單的 {{ d.amount | twd }} 不一樣，確認是同一筆再選。 }
            </p>
          }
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

  protected readonly store = inject(ChildcareStore);
  protected readonly settings = inject(SettingsStore);
  private readonly ui = inject(UiService);

  protected readonly s = this.settings.settings;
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
  /** 帳單繳費：'new' = 新增一筆；否則是要連過去的那筆 id */
  protected readonly settleChoice = signal<string>('new');
  protected readonly settleBook = signal('');
  protected readonly ledger = inject(LedgerStore);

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

  /** 補助依入帳日期分組，和記帳頁一樣一天一張卡 */
  protected readonly subsidyDays = computed(() => {
    const map = new Map<string, Subsidy[]>();
    for (const sub of this.yearSubsidies()) {
      const date = sub.startDate ?? `${sub.period}-01`;
      map.set(date, [...(map.get(date) ?? []), sub]);
    }
    return [...map.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, items]) => ({ date, items, total: items.reduce((sum, s) => sum + s.amount, 0) }));
  });

  protected weekday = weekdayLabel;

  /** 例如「郵局・寶寶的戶頭・備註」；名稱已在標題，不重複 */
  protected subsidyMeta(sub: Subsidy): string {
    const acct = this.store.accountLabel(sub.accountId);
    return [acct && `${acct}的戶頭`, sub.note].filter(Boolean).join('・') || '補助津貼';
  }

  protected kindIcon(sub: Subsidy): string {
    return this.store.kindMeta(sub.kind).icon;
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
    const owner = mode === 'subsidy' ? this.store.account((item as Subsidy).accountId)?.owner : undefined;
    this.settlePayer.set(mode === 'bill' ? 'shared' : owner === 'dad' ? 'dad' : 'mom');
    if (mode === 'bill') {
      const b = item as ChildcareBill;
      const amount = billNet(b);
      const matches = this.store.billMatches(b.id);
      // 金額一樣的那筆八成就是了，先幫忙選好；不一樣就預設新增，讓人自己決定
      this.settleChoice.set(matches[0]?.amount === amount ? matches[0].id : 'new');
      this.settleBook.set(this.store.defaultBillBook());
      this.settle.set({ mode, id: b.id, title: `${this.monthNo(b.month)} 月托嬰費`, amount, matches });
    } else {
      const s = item as Subsidy;
      this.settle.set({ mode, id: s.id, title: s.title, amount: s.amount, matches: [] });
    }
  }

  protected chosenMatch(d: SettleDialog): Transaction | undefined {
    return d.matches.find((t) => t.id === this.settleChoice());
  }

  protected bookLabel(t: Transaction): string {
    const b = this.ledger.book(this.ledger.bookIdOf(t));
    return `${b.icon} ${b.name}`;
  }

  protected shortDate(date: string): string {
    return date.slice(5).replace('-', '/');
  }

  protected confirmSettle(d: SettleDialog): void {
    if (d.mode === 'bill') {
      const match = this.chosenMatch(d);
      if (match) {
        this.store.linkBill(d.id, match.id);
        this.ui.notify('已連到帳本裡的那筆，不會重複記 🔗');
      } else {
        const book = this.settleBook();
        this.store.payBill(d.id, this.settleDate(), this.settlePayer(), book);
        // 記住這次選的帳本，下次繳費預設記到這本
        if (book !== this.s().childcareBookId) this.settings.update({ childcareBookId: book });
        this.ui.notify(`繳費完成，已記入「${this.ledger.book(book).name}」🧾`);
      }
    } else {
      this.store.receiveSubsidy(d.id, this.settleDate(), this.settlePayer());
      this.ui.notify('補助入帳囉！🎉');
    }
    this.settle.set(null);
  }

  protected undoBill(bill: ChildcareBill): void {
    const msg = bill.linked ? '取消已繳？（帳本裡原本那筆會留著）' : '取消已繳，並刪除帳本中對應的支出？';
    if (confirm(msg)) this.store.unpayBill(bill.id);
  }

  protected deleteBill(bill: ChildcareBill): void {
    const extra =
      bill.status !== 'paid' ? '' : bill.linked ? '（帳本裡原本那筆會留著）' : '（帳本中的支出也會一併刪除）';
    if (confirm(`確定刪除 ${this.monthNo(bill.month)} 月帳單？${extra}`)) this.store.removeBill(bill.id);
  }

  protected advance(sub: Subsidy, status: 'applied' | 'approved'): void {
    if (sub.status === 'received' && !confirm('取消入帳，並刪除帳本中對應的收入？')) return;
    this.store.setSubsidyStatus(sub.id, status);
  }

  protected total = billTotal;
}
