import { Component, computed, inject, signal } from '@angular/core';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { currentMonth, monthOf } from '../../core/utils/date';
import { PeriodSwitcher } from '../../shared/components/period-switcher';
import { HBarList } from '../../shared/components/hbar-list';
import { Mascot } from '../../shared/components/mascot';
import { TwdPipe } from '../../shared/pipes/twd.pipe';

interface MonthBar {
  month: number;
  income: number;
  expense: number;
  baby: number;
}

@Component({
  selector: 'app-reports-page',
  imports: [PeriodSwitcher, HBarList, Mascot, TwdPipe],
  template: `
    <header class="page-head">
      <h1>報表</h1>
      <app-period-switcher mode="year" [(value)]="year" />
    </header>

    <section class="stat-grid">
      <article class="stat card tone-mint"><small>全年收入</small><b>{{ yearSummary().income | twd }}</b></article>
      <article class="stat card tone-peach"><small>全年支出</small><b>{{ yearSummary().expense | twd }}</b></article>
      <article class="stat card tone-sky"><small>全年結餘</small><b>{{ yearSummary().balance | twd: true }}</b>
        <span class="stat__note">儲蓄率 {{ savingRate() }}%</span></article>
      <article class="stat card tone-pink"><small>🍼 寶寶全年花費</small><b>{{ yearSummary().babyExpense | twd }}</b>
        <span class="stat__note">平均每月 {{ babyAvg() | twd }}</span></article>
    </section>

    <section class="card viz">
      <header class="card__head">
        <h3>每月收支</h3>
        <button type="button" class="chip chip--small" (click)="showTable.set(!showTable())">
          {{ showTable() ? '📊 看圖表' : '📋 看表格' }}
        </button>
      </header>
      @if (!showTable()) {
        <div class="legend" aria-hidden="true">
          <span><i class="swatch swatch--income"></i>收入</span>
          <span><i class="swatch swatch--expense"></i>支出</span>
        </div>
        <div class="colchart" role="img" [attr.aria-label]="year() + ' 年每月收入與支出長條圖，詳細數字請切換表格'">
          <div class="colchart__grid">
            @for (t of ticks(); track t) {
              <div class="colchart__tick" [style.bottom.%]="(t / scaleMax()) * 100"><span>{{ short(t) }}</span></div>
            }
          </div>
          <div class="colchart__cols">
            @for (m of months(); track m.month) {
              <div class="colchart__col" tabindex="0">
                <div class="colchart__bars">
                  <span class="bar bar--income" [style.height.%]="(m.income / scaleMax()) * 100"></span>
                  <span class="bar bar--expense" [style.height.%]="(m.expense / scaleMax()) * 100"></span>
                </div>
                <span class="colchart__label">{{ m.month }}月</span>
                <span class="tooltip" role="tooltip">
                  <b>{{ m.month }} 月</b><br />
                  <i class="swatch swatch--income"></i>收入 {{ m.income | twd }}<br />
                  <i class="swatch swatch--expense"></i>支出 {{ m.expense | twd }}<br />
                  結餘 {{ m.income - m.expense | twd: true }}
                </span>
              </div>
            }
          </div>
        </div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>月份</th><th>收入</th><th>支出</th><th>結餘</th><th>寶寶花費</th></tr></thead>
            <tbody>
              @for (m of months(); track m.month) {
                <tr>
                  <td>{{ m.month }} 月</td><td>{{ m.income | twd }}</td><td>{{ m.expense | twd }}</td>
                  <td>{{ m.income - m.expense | twd: true }}</td><td>{{ m.baby | twd }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    <div class="two-col">
      <section class="card">
        <header class="card__head"><h3>{{ year() }} 年支出分類</h3></header>
        @if (catRows().length) {
          <app-hbar-list [rows]="catRows()" [limit]="10" caption="全年支出分類" />
        } @else { <p class="muted">今年還沒有支出紀錄</p> }
      </section>

      <section class="card settle">
        <header class="card__head">
          <h3>爸媽分攤結算</h3>
        </header>
        <app-period-switcher [(value)]="settleMonth" />
        <p class="muted small">計算「全家」與「寶寶」的開銷中，爸媽各自掏腰包的部分；共同帳戶支付的不列入。約定比例 {{ s().dadName }} {{ s().dadShareRatio }}% ： {{ s().momName }} {{ 100 - s().dadShareRatio }}%</p>
        <div class="settle__people">
          <div class="settle__person">
            <app-mascot kind="dad" [size]="48" [label]="s().dadName" [photo]="s().dadPhoto" />
            <small>{{ s().dadName }}已付</small><b>{{ split().dadPaid | twd }}</b>
            <small class="muted">應負擔 {{ split().dadShould | twd }}</small>
          </div>
          <div class="settle__person">
            <app-mascot kind="mom" [size]="48" [label]="s().momName" [photo]="s().momPhoto" />
            <small>{{ s().momName }}已付</small><b>{{ split().momPaid | twd }}</b>
            <small class="muted">應負擔 {{ split().momShould | twd }}</small>
          </div>
        </div>
        <p class="settle__result">
          @if (split().diff === 0) {
            剛剛好，不用互相轉帳 💕
          } @else if (split().diff > 0) {
            {{ s().momName }}要給{{ s().dadName }} <b>{{ split().diff | twd }}</b>
          } @else {
            {{ s().dadName }}要給{{ s().momName }} <b>{{ -split().diff | twd }}</b>
          }
        </p>
        <p class="muted small">共同帳戶本月支出 {{ split().sharedAccount | twd }}</p>
      </section>
    </div>
  `,
})
export class ReportsPage {
  private readonly ledger = inject(LedgerStore);
  private readonly settings = inject(SettingsStore);

  protected readonly s = this.settings.settings;
  protected readonly year = signal(currentMonth().slice(0, 4));
  protected readonly settleMonth = signal(currentMonth());
  protected readonly showTable = signal(false);

  private readonly yearTx = computed(() => this.ledger.inYear(Number(this.year())));
  protected readonly yearSummary = computed(() => this.ledger.summarize(this.yearTx()));

  protected readonly savingRate = computed(() => {
    const { income, balance } = this.yearSummary();
    return income ? Math.round((balance / income) * 100) : 0;
  });

  protected readonly months = computed<MonthBar[]>(() =>
    Array.from({ length: 12 }, (_, i) => {
      const key = `${this.year()}-${String(i + 1).padStart(2, '0')}`;
      const sum = this.ledger.summarize(this.yearTx().filter((t) => monthOf(t.date) === key));
      return { month: i + 1, income: sum.income, expense: sum.expense, baby: sum.babyExpense };
    }),
  );

  protected readonly babyAvg = computed(() => {
    const active = this.months().filter((m) => m.income || m.expense);
    return active.length ? this.yearSummary().babyExpense / active.length : 0;
  });

  /** 取一個好讀的刻度上限：1/2/5 × 10^n */
  protected readonly scaleMax = computed(() => {
    const max = Math.max(...this.months().flatMap((m) => [m.income, m.expense]), 1);
    const pow = 10 ** Math.floor(Math.log10(max));
    const step = [1, 2, 5, 10].find((f) => f * pow >= max) ?? 10;
    return step * pow;
  });
  protected readonly ticks = computed(() => [0, 0.5, 1].map((f) => this.scaleMax() * f));

  protected readonly catRows = computed(() =>
    this.yearSummary().expenseByCategory.map((c) => ({
      icon: c.category.icon,
      label: c.category.name,
      amount: c.amount,
    })),
  );

  protected readonly split = computed(() => {
    const list = this.ledger
      .inMonth(this.settleMonth())
      .filter((t) => t.type === 'expense' && (t.beneficiary === 'family' || t.beneficiary === 'baby'));
    const dadPaid = list.filter((t) => t.payer === 'dad').reduce((s, t) => s + t.amount, 0);
    const momPaid = list.filter((t) => t.payer === 'mom').reduce((s, t) => s + t.amount, 0);
    const sharedAccount = list.filter((t) => t.payer === 'shared').reduce((s, t) => s + t.amount, 0);
    const total = dadPaid + momPaid;
    const dadShould = Math.round((total * this.s().dadShareRatio) / 100);
    return {
      dadPaid,
      momPaid,
      sharedAccount,
      dadShould,
      momShould: total - dadShould,
      diff: dadPaid - dadShould,
    };
  });

  protected short(n: number): string {
    if (n >= 10000) return `${Math.round((n / 10000) * 10) / 10}萬`;
    return n >= 1000 ? `${Math.round(n / 1000)}千` : String(n);
  }
}
