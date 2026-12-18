import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { LedgerStore } from '../../core/stores/ledger.store';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { UiService } from '../../core/services/ui.service';
import { billNet } from '../../core/models/childcare';
import { dayInMonth, monthOf, todayStr, weekdayLabel } from '../../core/utils/date';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { TxRow } from '../transactions/tx-row';

interface CalDay {
  date: string;
  day: number;
  expense: number;
  income: number;
  count: number;
  due: boolean;
}

/** 短金額：1234 → 1.2k、12345 → 1.2萬 */
const shortAmount = (n: number): string => {
  if (n >= 10_000) return `${+(n / 10_000).toFixed(1)}萬`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
};

@Component({
  selector: 'app-month-calendar',
  imports: [TwdPipe, TxRow],
  template: `
    <section class="card calendar">
      <header class="card__head"><h3>📅 日曆</h3></header>
      <div class="calendar__grid" role="grid" aria-label="本月日曆">
        @for (w of weekdays; track w) {
          <span class="calendar__wd" role="columnheader">{{ w }}</span>
        }
        @for (_ of blanks(); track $index) {
          <span class="calendar__blank"></span>
        }
        @for (d of days(); track d.date) {
          <button
            type="button"
            class="calendar__day"
            [class.is-today]="d.date === today"
            [class.is-selected]="d.date === selected()"
            [class.has-tx]="d.count > 0"
            (click)="selected.set(d.date)"
            [attr.aria-label]="ariaLabel(d)"
            [attr.aria-pressed]="d.date === selected()"
          >
            <span class="calendar__num">{{ d.day }}</span>
            @if (d.expense) { <span class="calendar__exp">{{ short(d.expense) }}</span> }
            <span class="calendar__dots">
              @if (d.income) { <i class="dot dot--income" title="有收入"></i> }
              @if (d.due) { <i class="dot dot--due" title="托嬰費到期"></i> }
            </span>
          </button>
        }
      </div>
      <p class="calendar__legend muted">
        <span><i class="dot dot--income"></i> 有收入</span>
        <span><i class="dot dot--due"></i> 托嬰費到期</span>
      </p>

      @if (selectedDay(); as d) {
        <div class="calendar__detail">
          <header class="calendar__detail-head">
            <span class="day-date">{{ d.date.slice(5).replace('-', '/') }}<small>（{{ weekday(d.date) }}）</small></span>
            @if (d.expense) { <span class="day-total">支出 <span class="amt-expense">{{ d.expense | twd }}</span></span> }
            @if (d.income) { <span class="muted">收入 {{ d.income | twd }}</span> }
            <button type="button" class="btn btn--small" (click)="addOn(d.date)">＋ 記這天</button>
          </header>
          @for (bill of dueBills(); track bill.id) {
            <p class="calendar__due"><span class="badge badge--warn">待繳</span> 托嬰費 <b>{{ net(bill) | twd }}</b> 今天到期</p>
          }
          @for (tx of dayTx(); track tx.id) {
            <app-tx-row [tx]="tx" />
          } @empty {
            @if (!dueBills().length) { <p class="muted">這天沒有紀錄</p> }
          }
        </div>
      }
    </section>
  `,
})
export class MonthCalendar {
  private readonly ledger = inject(LedgerStore);
  private readonly childcare = inject(ChildcareStore);
  private readonly ui = inject(UiService);

  readonly month = input.required<string>();

  protected readonly weekdays = [...'日一二三四五六'];
  protected readonly today = todayStr();
  protected readonly short = shortAmount;
  protected readonly weekday = weekdayLabel;
  protected readonly net = billNet;

  /** 換月份時：當月選今天，其他月份選 1 號 */
  protected readonly selected = linkedSignal(() =>
    monthOf(this.today) === this.month() ? this.today : dayInMonth(this.month(), 1),
  );

  private readonly monthTx = computed(() => this.ledger.inMonth(this.month()));

  protected readonly blanks = computed(() =>
    Array.from({ length: new Date(`${dayInMonth(this.month(), 1)}T00:00:00`).getDay() }),
  );

  protected readonly days = computed<CalDay[]>(() => {
    const month = this.month();
    const last = Number(dayInMonth(month, 31).slice(8));
    const map = new Map<string, CalDay>();
    for (let day = 1; day <= last; day++) {
      const date = dayInMonth(month, day);
      map.set(date, { date, day, expense: 0, income: 0, count: 0, due: false });
    }
    for (const tx of this.monthTx()) {
      const d = map.get(tx.date);
      if (!d) continue;
      d.count++;
      if (tx.type === 'expense') d.expense += tx.amount;
      else d.income += tx.amount;
    }
    for (const bill of this.childcare.unpaidBills()) {
      const d = map.get(bill.dueDate);
      if (d) d.due = true;
    }
    return [...map.values()];
  });

  protected readonly selectedDay = computed(() => this.days().find((d) => d.date === this.selected()));
  protected readonly dayTx = computed(() => this.monthTx().filter((t) => t.date === this.selected()));
  protected readonly dueBills = computed(() =>
    this.childcare.unpaidBills().filter((b) => b.dueDate === this.selected()),
  );

  protected ariaLabel(d: CalDay): string {
    const parts = [`${d.day} 日`];
    if (d.expense) parts.push(`支出 ${d.expense} 元`);
    if (d.income) parts.push(`收入 ${d.income} 元`);
    if (d.due) parts.push('托嬰費到期');
    return parts.join('，');
  }

  protected addOn(date: string): void {
    this.ui.openTxEditor({ preset: { date } });
  }
}
